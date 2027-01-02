import { GoogleAuth } from 'google-auth-library';
import type { AiProviderConfig } from '../../shared/types';
import { classifyAiError, estimatePromptTokens, recordModelTrace } from './diagnostics';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface StreamCallbacks {
  onThought?: (delta: string) => void;
  onText: (delta: string) => void;
}

export interface AiCompletionResult {
  text: string;
  thought: string;
  finishReason?: string;
  usedToolCall?: boolean;
}

export interface AiToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface AiToolCallFieldHint {
  name: string;
  wrapTag?: string;
}

export interface AiCompletionOptions {
  tools?: AiToolDefinition[];
  toolChoice?: 'auto' | 'any' | 'none';
  expectedToolName?: string;
  toolFields?: AiToolCallFieldHint[];
}

/**
 * Decode structured ToolCall arguments across Gemini functionCall.args, Claude tool_use.input, and OpenAI JSON strings.
 */
export function extractToolCallArguments(
  rawArgs: unknown,
  fields: AiToolCallFieldHint[] = [],
): string {
  const effectiveFields: AiToolCallFieldHint[] =
    Array.isArray(fields) && fields.length > 0
      ? fields
      : [
          { name: 'thought_and_context', wrapTag: '' },
          { name: 'display_stream', wrapTag: '' },
          { name: 'thought', wrapTag: 'thinking' },
          { name: 'content', wrapTag: '' },
        ];

  const assembleFromObj = (parsed: Record<string, any>): string => {
    if (parsed.display_stream !== undefined && parsed.display_stream !== null) {
      const streamVal = String(parsed.display_stream);
      const thoughtVal = parsed.thought || parsed.reasoning || '';
      if (thoughtVal) {
        const strThought = String(thoughtVal).trim();
        const wrapped = strThought.startsWith('<think') ? strThought : `<thinking>${strThought}</thinking>`;
        return `${wrapped}\n\n${streamVal}`;
      }
      return streamVal;
    }

    let assembled = '';
    let matchedAny = false;
    for (const f of effectiveFields) {
      const val = parsed[f.name];
      if (val !== undefined && val !== null) {
        matchedAny = true;
        const strVal = typeof val === 'string' ? val : JSON.stringify(val);
        const tag = f.wrapTag ? f.wrapTag.trim() : '';
        if (tag) {
          const tv = strVal.trim();
          if (tv.startsWith(`<${tag}>`) || (tag === 'thinking' && tv.startsWith('<think'))) {
            assembled += (assembled ? '\n\n' : '') + strVal;
          } else {
            assembled += `<${tag}>${strVal}</${tag}>\n\n`;
          }
        } else {
          assembled += (assembled ? '\n\n' : '') + strVal;
        }
      }
    }
    if (matchedAny && assembled.trim()) return assembled.trim();

    const fallbackVal = parsed.display_stream || parsed.content || parsed.reply || parsed.text || parsed.answer || '';
    const thoughtVal = parsed.thought || parsed.reasoning || '';
    if (thoughtVal && fallbackVal) {
      const strThought = String(thoughtVal).trim();
      const wrapped = strThought.startsWith('<think') ? strThought : `<thinking>${strThought}</thinking>`;
      return `${wrapped}\n\n${String(fallbackVal)}`;
    }
    if (fallbackVal) return String(fallbackVal);
    if (thoughtVal) return String(thoughtVal);
    // Last resort: join all string values
    const strValues = Object.values(parsed).filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
    return strValues.join('\n\n').trim();
  };

  if (rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs)) {
    return assembleFromObj(rawArgs as Record<string, any>);
  }
  if (typeof rawArgs !== 'string') return '';
  const trimmed = rawArgs.trim();
  if (!trimmed) return '';

  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return assembleFromObj(parsed);
    }
  } catch {
    // Fallback regex extraction for truncated JSON tool_call arguments
  }

  const candidateFields = [...effectiveFields];
  if (!candidateFields.some(f => f.name === 'display_stream')) candidateFields.push({ name: 'display_stream', wrapTag: '' });
  if (!candidateFields.some(f => f.name === 'content')) candidateFields.push({ name: 'content', wrapTag: '' });

  let salvaged = '';
  for (const f of candidateFields) {
    const closedRe = new RegExp(`"${f.name}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`);
    const unclosedRe = new RegExp(`"${f.name}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)$`);
    const m = trimmed.match(closedRe) || trimmed.match(unclosedRe);
    if (m) {
      let val = m[1];
      try {
        val = JSON.parse(`"${m[1]}"`);
      } catch {
        val = m[1].replace(/\\n/g, '\n').replace(/\\"/g, '"');
      }
      const tag = f.wrapTag ? f.wrapTag.trim() : '';
      salvaged += tag ? `<${tag}>${val}</${tag}>\n\n` : `${salvaged ? '\n\n' : ''}${val}`;
    }
  }
  if (salvaged.trim()) return salvaged.trim();
  return trimmed.startsWith('{') ? '' : trimmed;
}

function isMatchingSyntheticTool(name: string | undefined, expectedToolName?: string, totalCalls = 1): boolean {
  if (!name) return false;
  if (!expectedToolName) return true;
  return (
    name === expectedToolName ||
    totalCalls === 1 ||
    name.startsWith('emit_scene_') ||
    name.startsWith('agw_emit_') ||
    name.startsWith('dispatch_stream_payload')
  );
}

function parseCustomHeaders(jsonStr: string): Record<string, string> {
  try {
    const parsed = JSON.parse(jsonStr || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string') out[k] = v;
      }
      return out;
    }
  } catch {
    // ignore invalid custom header json
  }
  return {};
}

/**
 * Split leading system messages into `systemText`, while preserving the exact
 * chronological position of mid-conversation and post-history `system` prompts
 * (e.g. worldbook, game state, builtin dice, CoT / status / jailbreak blocks
 * placed AFTER chat history in SillyTavern presets) by converting them to
 * `user` turns and coalescing consecutive same-role messages for Gemini/Claude.
 */
export function splitAndNormalize(messages: ChatMessage[]) {
  const systemParts: string[] = [];
  const turns: { role: 'user' | 'assistant'; content: string }[] = [];
  let seenNonSystem = false;

  for (const m of messages) {
    if (!m.content || !m.content.trim()) continue;
    if (m.role === 'system' && !seenNonSystem) {
      systemParts.push(m.content);
    } else {
      seenNonSystem = true;
      const effectiveRole: 'user' | 'assistant' = m.role === 'assistant' ? 'assistant' : 'user';
      const prev = turns[turns.length - 1];
      if (prev && prev.role === effectiveRole) {
        prev.content += '\n\n' + m.content;
      } else {
        turns.push({ role: effectiveRole, content: m.content });
      }
    }
  }

  if (turns.length === 0) {
    turns.push({ role: 'user', content: '请开始故事。' });
  } else if (turns[0].role !== 'user') {
    turns.unshift({ role: 'user', content: '（继续当前场景）' });
  }

  return { systemText: systemParts.join('\n\n'), turns };
}

async function consumeSse(
  res: Response,
  onEvent: (dataLine: string, eventType?: string) => void,
) {
  if (!res.body) throw new Error('Response body is empty');
  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let rawWholeBody = '';
  let sawSseData = false;
  let currentEvent: string | undefined;

  const processLine = (rawLine: string) => {
    const line = rawLine.trim();
    if (!line) {
      currentEvent = undefined;
      return;
    }
    if (line.startsWith('event:')) {
      currentEvent = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      sawSseData = true;
      const payload = line.slice(5).trim();
      if (payload && payload !== '[DONE]') {
        onEvent(payload, currentEvent);
      }
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value, { stream: true });
    if (!sawSseData && rawWholeBody.length < 512 * 1024) {
      rawWholeBody += chunk;
    }
    buffer += chunk;
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      processLine(rawLine);
    }
  }
  const tail = decoder.decode();
  if (tail) {
    buffer += tail;
    if (!sawSseData && rawWholeBody.length < 512 * 1024) rawWholeBody += tail;
  }
  if (buffer.trim()) {
    for (const rawLine of buffer.split(/\r?\n/)) {
      processLine(rawLine);
    }
  }
  // Fallback for pseudo-streaming PG reverse proxies that return a plain JSON body even when `stream: true`
  if (!sawSseData) {
    const trimmed = rawWholeBody.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      onEvent(trimmed, undefined);
    }
  }
}

function buildOpenAiEndpointCandidates(rawBaseUrl?: string, suffix: '/chat/completions' | '/models' = '/chat/completions'): string[] {
  const cleaned = (rawBaseUrl || 'https://api.openai.com/v1').trim().replace(/\/+$/, '');
  if (suffix === '/chat/completions' && /\/chat\/completions$/i.test(cleaned)) {
    return [cleaned];
  }
  const stripped = cleaned.replace(/\/chat\/completions$/i, '').replace(/\/models$/i, '').replace(/\/+$/, '');
  if (/\/(v\d+[a-z0-9]*|openai)$/i.test(stripped)) {
    return [`${stripped}${suffix}`];
  }
  // Many PG (Playground) reverse proxies like AIStudio2API give users `http://127.0.0.1:2048` without `/v1`:
  // Try `/v1/...` first, and transparently fall back to root `...` on HTTP 404!
  return [`${stripped}/v1${suffix}`, `${stripped}${suffix}`];
}

function clampSafeMaxTokensForModel(model: string | undefined, requested: number | undefined, thinkingBudget = 0): number {
  let out = Math.max(256, Math.round(Number(requested) || 8192));
  const ml = String(model || '').toLowerCase();
  // Gemini 2.5 / 3 models & PG reverse proxies strictly reject maxOutputTokens > 65536 with HTTP 400
  if (ml.includes('gemini') && out > 65536) {
    out = 65536;
  }
  if (thinkingBudget > 0 && out <= thinkingBudget) {
    out = Math.min(65536, thinkingBudget + 1024);
  }
  return out;
}

function normalizeGoogleNativeBaseUrl(rawBaseUrl?: string): { base: string; isCustomProxy: boolean } {
  const raw = (rawBaseUrl || '').trim();
  const isCustomProxy = Boolean(raw && !/generativelanguage\.googleapis\.com/i.test(raw));
  const base = (raw || 'https://generativelanguage.googleapis.com')
    .replace(/\/+$/, '')
    .replace(/\/v1beta\/models$/i, '')
    .replace(/\/v1\/models$/i, '')
    .replace(/\/v1beta$/i, '')
    .replace(/\/v1$/i, '')
    .replace(/\/+$/, '');
  return { base, isCustomProxy };
}

async function callOpenAI(
  config: AiProviderConfig,
  messages: ChatMessage[],
  cb?: StreamCallbacks,
  options?: AiCompletionOptions,
): Promise<AiCompletionResult> {
  const urlCandidates = buildOpenAiEndpointCandidates(config.baseUrl, '/chat/completions');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...parseCustomHeaders(config.customHeadersJson),
  };
  const cleanKey = (config.apiKey || '').trim();
  if (cleanKey) headers['Authorization'] = `Bearer ${cleanKey}`;

  const safeMaxTokens = clampSafeMaxTokensForModel(
    config.model,
    config.maxTokens,
    config.reasoningEffort !== 'none' ? config.thinkingBudget : 0,
  );
  const body: Record<string, unknown> = {
    model: config.model.trim(),
    messages,
    temperature: config.temperature,
    top_p: config.topP,
    max_tokens: safeMaxTokens,
    stream: Boolean(config.stream && cb),
  };
  if (config.reasoningEffort && config.reasoningEffort !== 'none') {
    body.reasoning_effort = config.reasoningEffort;
  }
  if (options?.tools && options.tools.length > 0) {
    body.tools = options.tools.map(t => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters,
      },
    }));
    if (options.toolChoice === 'any' && options.tools.length === 1) {
      body.tool_choice = { type: 'function', function: { name: options.tools[0].name } };
    } else {
      body.tool_choice = options.toolChoice === 'any' ? 'required' : options.toolChoice || 'auto';
    }
  }

  let targetUrl = urlCandidates[0];
  let res = await fetch(targetUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  if (res.status === 404 && urlCandidates.length > 1) {
    targetUrl = urlCandidates[1];
    res = await fetch(targetUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
  }
  // Many PG (Playground) & custom OpenAI reverse proxies reject `reasoning_effort` with HTTP 400/422: auto-strip & retry once
  if ((res.status === 400 || res.status === 422) && 'reasoning_effort' in body) {
    const firstErr = await res.text().catch(() => '');
    const strippedBody = { ...body };
    delete strippedBody.reasoning_effort;
    const retryRes = await fetch(targetUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(strippedBody),
    });
    if (retryRes.ok) {
      res = retryRes;
    } else {
      const retryErrTxt = await retryRes.text().catch(() => firstErr);
      throw new Error(`OpenAI 兼容接口错误 (${retryRes.status}): ${(retryErrTxt || firstErr).slice(0, 500)}`);
    }
  }
  if (!res.ok) {
    const errTxt = await res.text().catch(() => '');
    throw new Error(`OpenAI 兼容接口错误 (${res.status}): ${errTxt.slice(0, 500)}`);
  }

  let text = '';
  let thought = '';
  let finishReason: string | undefined;
  let usedToolCall = false;
  if (config.stream && cb) {
    const toolArgBufs: Record<number, { name: string; args: string }> = {};
    await consumeSse(res, payload => {
      try {
        const json = JSON.parse(payload);
        const choice = json.choices?.[0];
        if (choice?.finish_reason) finishReason = String(choice.finish_reason);
        const delta = choice?.delta || choice?.message;
        if (!delta) return;
        const rDelta = delta.reasoning_content || delta.reasoning;
        if (typeof rDelta === 'string' && rDelta) {
          thought += rDelta;
          cb.onThought?.(rDelta);
        }
        if (typeof delta.content === 'string' && delta.content) {
          text += delta.content;
          cb.onText(delta.content);
        }
        const toolList = Array.isArray(delta.tool_calls) ? delta.tool_calls : [];
        if (toolList.length > 0) {
          for (let i = 0; i < toolList.length; i++) {
            const tc = toolList[i];
            const idx = Number(tc.index ?? i);
            if (!toolArgBufs[idx]) toolArgBufs[idx] = { name: '', args: '' };
            if (tc.function?.name) toolArgBufs[idx].name += tc.function.name;
            if (tc.function?.arguments) toolArgBufs[idx].args += tc.function.arguments;
          }
        }
      } catch {
        // ignore partial keepalive json
      }
    });
    const collected = Object.values(toolArgBufs);
    if (collected.length > 0) {
      const parts: string[] = [];
      for (const tc of collected) {
        if (isMatchingSyntheticTool(tc.name, options?.expectedToolName, collected.length)) {
          const decoded = extractToolCallArguments(tc.args, options?.toolFields);
          if (decoded) parts.push(decoded);
        }
      }
      if (parts.length > 0) {
        usedToolCall = true;
        text = parts.join('\n\n');
        cb.onText(text);
      }
    }
  } else {
    const json = (await res.json()) as any;
    const choice = json.choices?.[0];
    if (choice?.finish_reason) finishReason = String(choice.finish_reason);
    const msg = choice?.message;
    thought = msg?.reasoning_content || msg?.reasoning || '';
    text = msg?.content || '';
    const toolCalls = Array.isArray(msg?.tool_calls) ? msg.tool_calls : [];
    if (toolCalls.length > 0) {
      const parts: string[] = [];
      for (const tc of toolCalls) {
        const fn = tc?.function;
        if (fn && isMatchingSyntheticTool(fn.name, options?.expectedToolName, toolCalls.length)) {
          const decoded = extractToolCallArguments(fn.arguments, options?.toolFields);
          if (decoded) parts.push(decoded);
        }
      }
      if (parts.length > 0) {
        usedToolCall = true;
        text = parts.join('\n\n');
      }
    }
    if (thought && cb?.onThought) cb.onThought(thought);
    if (text && cb) cb.onText(text);
  }
  return { text, thought, finishReason, usedToolCall };
}

function buildGeminiBody(
  config: AiProviderConfig,
  messages: ChatMessage[],
  options?: AiCompletionOptions,
  compatFallback = false,
) {
  const { systemText, turns } = splitAndNormalize(messages);
  const contents = turns.map(t => ({
    role: t.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: t.content }],
  }));

  const activeThinkingBudget = config.reasoningEffort !== 'none' ? Math.max(0, Number(config.thinkingBudget) || 0) : 0;
  const safeMaxOutputTokens = clampSafeMaxTokensForModel(`gemini-${config.model}`, config.maxTokens, activeThinkingBudget);

  const generationConfig: Record<string, unknown> = {
    temperature: config.temperature,
    topP: config.topP,
    maxOutputTokens: safeMaxOutputTokens,
  };
  if (!compatFallback) {
    if (config.reasoningEffort === 'none') {
      const ml = (config.model || '').toLowerCase();
      if (ml.includes('gemini-3')) {
        generationConfig.thinkingConfig = { thinkingLevel: 'MINIMAL' };
      } else if (ml.includes('2.5-flash')) {
        generationConfig.thinkingConfig = { thinkingBudget: 0 };
      }
    } else if (activeThinkingBudget > 0) {
      generationConfig.thinkingConfig = {
        thinkingBudget: activeThinkingBudget,
        includeThoughts: true,
      };
    }
  }

  const body: Record<string, unknown> = {
    contents,
    generationConfig,
  };
  if (systemText) {
    body.systemInstruction = { parts: [{ text: systemText }] };
  }
  if (options?.tools && options.tools.length > 0) {
    body.tools = [
      {
        functionDeclarations: options.tools.map(t => ({
          name: t.name,
          description: t.description,
          parameters: t.parameters,
        })),
      },
    ];
    if (options.toolChoice === 'any') {
      body.toolConfig = {
        functionCallingConfig: {
          mode: 'ANY',
          allowedFunctionNames: options.tools.map(t => t.name),
        },
      };
    }
  }
  if (config.disableSafetyFilters) {
    const safetyThreshold = compatFallback ? 'BLOCK_NONE' : 'OFF';
    body.safetySettings = [
      { category: 'HARM_CATEGORY_HARASSMENT', threshold: safetyThreshold },
      { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: safetyThreshold },
      { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: safetyThreshold },
      { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: safetyThreshold },
      ...(compatFallback ? [] : [{ category: 'HARM_CATEGORY_CIVIC_INTEGRITY', threshold: safetyThreshold }]),
    ];
  }
  return body;
}

async function consumeGeminiResponse(
  res: Response,
  stream: boolean,
  cb?: StreamCallbacks,
  options?: AiCompletionOptions,
): Promise<AiCompletionResult> {
  let text = '';
  let thought = '';
  let finishReason: string | undefined;
  const toolParts: string[] = [];

  const handleParts = (parts: any[] | undefined) => {
    if (!Array.isArray(parts)) return;
    for (const part of parts) {
      if (part?.functionCall) {
        const fnName = String(part.functionCall.name || '');
        if (isMatchingSyntheticTool(fnName, options?.expectedToolName, 1)) {
          const decoded = extractToolCallArguments(part.functionCall.args || {}, options?.toolFields);
          if (decoded) {
            toolParts.push(decoded);
            cb?.onText(decoded);
          }
        }
        continue;
      }
      if (typeof part?.text !== 'string' || !part.text) continue;
      if (part.thought) {
        thought += part.text;
        cb?.onThought?.(part.text);
      } else {
        text += part.text;
        cb?.onText(part.text);
      }
    }
  };

  const inspectMeta = (json: any) => {
    const cand = json?.candidates?.[0];
    if (cand?.finishReason) finishReason = String(cand.finishReason);
    if (json?.promptFeedback?.blockReason) {
      finishReason = `PROMPT_BLOCKED:${json.promptFeedback.blockReason}`;
    }
  };

  if (stream && cb) {
    await consumeSse(res, payload => {
      try {
        const json = JSON.parse(payload);
        inspectMeta(json);
        handleParts(json.candidates?.[0]?.content?.parts);
      } catch {
        // ignore keepalive
      }
    });
  } else {
    const json = (await res.json()) as any;
    inspectMeta(json);
    handleParts(json.candidates?.[0]?.content?.parts);
  }
  const usedToolCall = toolParts.length > 0;
  const finalText = usedToolCall ? toolParts.join('\n\n') : text;
  return { text: finalText, thought, finishReason, usedToolCall };
}

async function callGoogleNative(
  config: AiProviderConfig,
  messages: ChatMessage[],
  cb?: StreamCallbacks,
  options?: AiCompletionOptions,
): Promise<AiCompletionResult> {
  const { base, isCustomProxy } = normalizeGoogleNativeBaseUrl(config.baseUrl);
  const stream = Boolean(config.stream && cb);
  const cleanKey = (config.apiKey || '').trim();
  const keyParam = isCustomProxy && cleanKey ? `key=${encodeURIComponent(cleanKey)}` : '';
  const action = stream
    ? `streamGenerateContent?alt=sse${keyParam ? `&${keyParam}` : ''}`
    : `generateContent${keyParam ? `?${keyParam}` : ''}`;
  const modelName = config.model.trim().replace(/^models\//, '');
  const url = `${base}/v1beta/models/${encodeURIComponent(modelName)}:${action}`;

  const customHeaders = parseCustomHeaders(config.customHeadersJson);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...customHeaders,
  };
  if (cleanKey) {
    headers['x-goog-api-key'] = cleanKey;
    if (isCustomProxy && !customHeaders['Authorization'] && !customHeaders['authorization']) {
      headers['Authorization'] = `Bearer ${cleanKey}`;
    }
  }

  let res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(buildGeminiBody(config, messages, options, false)),
  });
  // Auto-fallback for PG / Gemini reverse proxies that reject `threshold: 'OFF'` or `thinkingConfig` with HTTP 400
  if (res.status === 400 && (config.disableSafetyFilters || config.thinkingBudget > 0 || config.reasoningEffort === 'none')) {
    const firstErr = await res.text().catch(() => '');
    const retryRes = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(buildGeminiBody(config, messages, options, true)),
    });
    if (retryRes.ok) {
      res = retryRes;
    } else {
      const retryErr = await retryRes.text().catch(() => firstErr);
      throw new Error(`Google 原生接口错误 (${retryRes.status}): ${(retryErr || firstErr).slice(0, 500)}`);
    }
  }
  if (!res.ok) {
    const errTxt = await res.text().catch(() => '');
    throw new Error(`Google 原生接口错误 (${res.status}): ${errTxt.slice(0, 500)}`);
  }
  return consumeGeminiResponse(res, stream, cb, options);
}

async function getVertexAuthHeaders(config: AiProviderConfig): Promise<{
  headers: Record<string, string>;
  queryKey: string;
  resolvedProjectId: string;
}> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...parseCustomHeaders(config.customHeadersJson),
  };
  let resolvedProjectId = (config.vertexProjectId || '').trim();

  if (config.vertexAuthMode === 'apiKey') {
    // Express Mode: pass key via query string (matching SillyTavern's proven Express flow)
    return {
      headers,
      queryKey: config.apiKey ? `key=${encodeURIComponent(config.apiKey.trim())}` : '',
      resolvedProjectId,
    };
  }
  if (config.vertexAuthMode === 'accessToken') {
    headers['Authorization'] = `Bearer ${(config.apiKey || '').trim()}`;
    return { headers, queryKey: '', resolvedProjectId };
  }
  // serviceAccountJson: auto-extract project_id from Service Account JSON if field was left blank!
  let creds: any;
  try {
    creds = JSON.parse(config.vertexServiceAccountJson || '{}');
  } catch (e: any) {
    throw new Error(`Vertex Service Account JSON 格式无效：${e?.message || e}`);
  }
  if (!resolvedProjectId && typeof creds?.project_id === 'string') {
    resolvedProjectId = creds.project_id.trim();
  }
  if (!creds?.client_email || !creds?.private_key) {
    throw new Error('Vertex Service Account JSON 缺少 client_email 或 private_key 字段。');
  }
  if (!resolvedProjectId) {
    throw new Error('无法确定 GCP Project ID：请在 Service Account JSON 中包含 project_id 或手动填写 GCP Project ID。');
  }
  const auth = new GoogleAuth({
    credentials: creds,
    scopes: ['https://www.googleapis.com/auth/cloud-platform'],
  });
  const client = await auth.getClient();
  const tokenRes = await client.getAccessToken();
  const token = typeof tokenRes === 'string' ? tokenRes : tokenRes?.token;
  if (!token) throw new Error('Vertex Service Account 获取 Access Token 失败');
  headers['Authorization'] = `Bearer ${token}`;
  return { headers, queryKey: '', resolvedProjectId };
}

async function callVertexNative(
  config: AiProviderConfig,
  messages: ChatMessage[],
  cb?: StreamCallbacks,
  options?: AiCompletionOptions,
): Promise<AiCompletionResult> {
  const loc = (config.vertexLocation || 'global').trim() || 'global';
  const stream = Boolean(config.stream && cb);
  const { headers, queryKey, resolvedProjectId } = await getVertexAuthHeaders(config);
  const project = resolvedProjectId;

  const defaultHost = loc === 'global'
    ? 'https://aiplatform.googleapis.com'
    : `https://${loc}-aiplatform.googleapis.com`;
  const baseHost = (config.baseUrl || defaultHost).replace(/\/+$/, '');
  const cleanModel = config.model.trim().replace(/^models\//, '');

  if (config.vertexModelFamily === 'claude') {
    const action = stream ? 'streamRawPredict' : 'rawPredict';
    if (!project && !config.baseUrl) {
      throw new Error('Vertex Claude 需要提供有效的 GCP Project ID（或从 Service Account JSON 自动读取）。');
    }
    const url = project
      ? `${baseHost}/v1/projects/${encodeURIComponent(project)}/locations/${encodeURIComponent(loc)}/publishers/anthropic/models/${encodeURIComponent(cleanModel)}:${action}`
      : `${baseHost}/v1/publishers/anthropic/models/${encodeURIComponent(cleanModel)}:${action}`;

    const body = buildClaudeBody(config, messages, stream, options);
    body.anthropic_version = 'vertex-2023-10-16';
    delete body.model;

    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      throw new Error(`Vertex Claude 接口错误 (${res.status}) [${url}]: ${errTxt.slice(0, 500)}`);
    }
    return consumeClaudeResponse(res, stream, cb, options);
  }

  // Vertex Gemini
  const action = stream ? 'streamGenerateContent' : 'generateContent';
  const params = [stream ? 'alt=sse' : '', queryKey].filter(Boolean).join('&');
  const qs = params ? `?${params}` : '';

  const pathPrefix = project
    ? `/v1/projects/${encodeURIComponent(project)}/locations/${encodeURIComponent(loc)}/publishers/google/models/${encodeURIComponent(cleanModel)}:${action}`
    : `/v1/publishers/google/models/${encodeURIComponent(cleanModel)}:${action}`;
  const url = `${baseHost}${pathPrefix}${qs}`;

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(buildGeminiBody(config, messages, options)),
  });
  if (!res.ok) {
    const errTxt = await res.text().catch(() => '');
    const safeUrl = url.replace(/key=[^&]+/, 'key=***');
    throw new Error(`Vertex Gemini 接口错误 (${res.status}) [${safeUrl}]: ${errTxt.slice(0, 500)}`);
  }
  return consumeGeminiResponse(res, stream, cb, options);
}

function buildClaudeBody(
  config: AiProviderConfig,
  messages: ChatMessage[],
  stream: boolean,
  options?: AiCompletionOptions,
) {
  const { systemText, turns } = splitAndNormalize(messages);
  const useThinking = config.reasoningEffort !== 'none' && config.thinkingBudget >= 1024;

  const body: Record<string, unknown> = {
    model: config.model,
    max_tokens: Math.max(config.maxTokens, useThinking ? config.thinkingBudget + 2048 : 1024),
    messages: turns.map(t => ({ role: t.role, content: t.content })),
    stream,
  };

  if (systemText) {
    body.system = config.enablePromptCache
      ? [{ type: 'text', text: systemText, cache_control: { type: 'ephemeral' } }]
      : systemText;
  }

  if (options?.tools && options.tools.length > 0) {
    body.tools = options.tools.map(t => ({
      name: t.name,
      description: t.description,
      input_schema: t.parameters,
    }));
    if (options.toolChoice === 'any' && !useThinking) {
      body.tool_choice =
        options.tools.length === 1
          ? { type: 'tool', name: options.tools[0].name }
          : { type: 'any' };
    }
  }

  if (useThinking) {
    body.thinking = { type: 'enabled', budget_tokens: config.thinkingBudget };
    body.temperature = 1;
  } else {
    body.temperature = Math.min(1, Math.max(0, config.temperature));
  }
  return body;
}

async function consumeClaudeResponse(
  res: Response,
  stream: boolean,
  cb?: StreamCallbacks,
  options?: AiCompletionOptions,
): Promise<AiCompletionResult> {
  let text = '';
  let thought = '';
  let finishReason: string | undefined;
  const toolParts: string[] = [];

  if (stream && cb) {
    let activeToolName = '';
    let activeToolJson = '';
    await consumeSse(res, payload => {
      try {
        const json = JSON.parse(payload);
        if (json.type === 'message_delta' && json.delta?.stop_reason) {
          finishReason = String(json.delta.stop_reason);
        }
        if (json.type === 'content_block_start' && json.content_block?.type === 'tool_use') {
          activeToolName = String(json.content_block.name || '');
          activeToolJson = '';
        }
        if (json.type === 'content_block_delta') {
          if (json.delta?.type === 'thinking_delta' && json.delta.thinking) {
            thought += json.delta.thinking;
            cb.onThought?.(json.delta.thinking);
          } else if (json.delta?.type === 'text_delta' && json.delta.text) {
            text += json.delta.text;
            cb.onText(json.delta.text);
          } else if (json.delta?.type === 'input_json_delta' && json.delta.partial_json) {
            activeToolJson += json.delta.partial_json;
          }
        }
        if (json.type === 'content_block_stop' && activeToolName) {
          if (isMatchingSyntheticTool(activeToolName, options?.expectedToolName, 1)) {
            const decoded = extractToolCallArguments(activeToolJson, options?.toolFields);
            if (decoded) {
              toolParts.push(decoded);
              cb.onText(decoded);
            }
          }
          activeToolName = '';
          activeToolJson = '';
        }
      } catch {
        // ignore ping
      }
    });
  } else {
    const json = (await res.json()) as any;
    if (json.stop_reason) finishReason = String(json.stop_reason);
    const blocks = Array.isArray(json.content) ? json.content : [];
    const toolUseBlocks = blocks.filter((b: any) => b?.type === 'tool_use');
    for (const blk of blocks) {
      if (blk.type === 'thinking' && blk.thinking) {
        thought += blk.thinking;
        cb?.onThought?.(blk.thinking);
      } else if (blk.type === 'text' && blk.text) {
        text += blk.text;
        cb?.onText(blk.text);
      } else if (blk.type === 'tool_use') {
        if (isMatchingSyntheticTool(blk.name, options?.expectedToolName, toolUseBlocks.length)) {
          const decoded = extractToolCallArguments(blk.input || {}, options?.toolFields);
          if (decoded) {
            toolParts.push(decoded);
            cb?.onText(decoded);
          }
        }
      }
    }
  }
  const usedToolCall = toolParts.length > 0;
  return { text: usedToolCall ? toolParts.join('\n\n') : text, thought, finishReason, usedToolCall };
}

async function callClaudeNative(
  config: AiProviderConfig,
  messages: ChatMessage[],
  cb?: StreamCallbacks,
  options?: AiCompletionOptions,
): Promise<AiCompletionResult> {
  const base = (config.baseUrl || 'https://api.anthropic.com').replace(/\/+$/, '');
  const url = base.endsWith('/v1/messages') ? base : `${base}/v1/messages`;
  const stream = Boolean(config.stream && cb);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'anthropic-version': config.anthropicVersion || '2023-06-01',
    ...parseCustomHeaders(config.customHeadersJson),
  };
  if (config.apiKey) headers['x-api-key'] = config.apiKey;
  if (config.enablePromptCache) {
    headers['anthropic-beta'] = 'prompt-caching-2024-07-31';
  }

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(buildClaudeBody(config, messages, stream, options)),
  });
  if (!res.ok) {
    const errTxt = await res.text().catch(() => '');
    throw new Error(`Claude 原生接口错误 (${res.status}): ${errTxt.slice(0, 500)}`);
  }
  return consumeClaudeResponse(res, stream, cb, options);
}

async function dispatchProvider(
  config: AiProviderConfig,
  messages: ChatMessage[],
  cb?: StreamCallbacks,
  options?: AiCompletionOptions,
): Promise<AiCompletionResult> {
  switch (config.provider) {
    case 'openai':
      return callOpenAI(config, messages, cb, options);
    case 'google':
      return callGoogleNative(config, messages, cb, options);
    case 'vertex':
      return callVertexNative(config, messages, cb, options);
    case 'claude':
      return callClaudeNative(config, messages, cb, options);
    default:
      throw new Error(`不支持的 AI 接口类型: ${String(config.provider)}`);
  }
}

export async function generateWithAi(
  config: AiProviderConfig,
  messages: ChatMessage[],
  cb?: StreamCallbacks,
  options?: AiCompletionOptions,
): Promise<AiCompletionResult> {
  if (!config.model?.trim()) {
    throw new Error('请先在 AI 设置中填写模型名称（Model）。');
  }

  const startedMs = Date.now();
  const startedAt = new Date(startedMs).toISOString();
  const estPromptTokens = messages.reduce((sum, m) => sum + estimatePromptTokens(m.content || ''), 0);

  let emittedTextChars = 0;
  let emittedThoughtChars = 0;
  let firstThoughtMs: number | undefined;
  let firstContentMs: number | undefined;

  const trackedCb: StreamCallbacks | undefined = cb
    ? {
        onThought: cb.onThought
          ? delta => {
              if (delta && firstThoughtMs === undefined) firstThoughtMs = Date.now() - startedMs;
              emittedThoughtChars += (delta || '').length;
              cb.onThought!(delta);
            }
          : undefined,
        onText: delta => {
          if (delta && firstContentMs === undefined) firstContentMs = Date.now() - startedMs;
          emittedTextChars += (delta || '').length;
          cb.onText(delta);
        },
      }
    : undefined;

  const validateAndRecordSuccess = (res: AiCompletionResult): AiCompletionResult => {
    const finalText = (res.text || '').trim();
    const finalThought = (res.thought || '').trim();
    if (!finalText && finalThought.length >= 40) {
      const err = new Error(
        `ASSISTANT_FINAL_CONTENT_MISSING_AFTER_REASONING: 模型已完成 ${finalThought.length} 字思考但未输出正文内容（finishReason: ${res.finishReason || 'unknown'}）。请调大 maxTokens 或降低 Thinking Budget 后重试。`,
      );
      recordModelTrace({
        id: `tr_${startedMs}_${Math.random().toString(36).slice(2, 6)}`,
        startedAt,
        provider: config.provider,
        model: config.model,
        stream: Boolean(config.stream),
        ok: false,
        durationMs: Date.now() - startedMs,
        firstThoughtMs,
        firstContentMs,
        thoughtChars: finalThought.length,
        textChars: 0,
        estPromptTokens,
        finishReason: res.finishReason,
        errorCategory: 'empty_after_reasoning',
        errorMessage: err.message,
      });
      throw err;
    }

    recordModelTrace({
      id: `tr_${startedMs}_${Math.random().toString(36).slice(2, 6)}`,
      startedAt,
      provider: config.provider,
      model: config.model,
      stream: Boolean(config.stream),
      ok: true,
      durationMs: Date.now() - startedMs,
      firstThoughtMs,
      firstContentMs: firstContentMs ?? Date.now() - startedMs,
      thoughtChars: Math.max(emittedThoughtChars, finalThought.length),
      textChars: Math.max(emittedTextChars, finalText.length),
      estPromptTokens,
      finishReason: res.finishReason || 'STOP',
    });
    return res;
  };

  try {
    let res = await dispatchProvider(config, messages, trackedCb, options);
    // Auto-recover once if a reasoning model (e.g. DeepSeek-R1/V4-Pro, Gemini Thinking) exhausted maxTokens inside thinking
    const isLengthTruncated = /^(length|max_tokens)$/i.test(String(res.finishReason || ''));
    if (!(res.text || '').trim() && (res.thought || '').trim().length >= 40 && isLengthTruncated && emittedTextChars === 0 && (config.maxTokens || 4096) < 65536) {
      const boostedMaxTokens = Math.min(65536, Math.max((config.maxTokens || 4096) * 2, 16384));
      console.warn(
        `[AI] Reasoning exhausted maxTokens (${config.maxTokens} -> finishReason=${res.finishReason}); auto-retrying once with maxTokens=${boostedMaxTokens}...`,
      );
      const retryCfg: AiProviderConfig = {
        ...config,
        maxTokens: boostedMaxTokens,
        reasoningEffort: config.reasoningEffort === 'high' || config.reasoningEffort === 'medium' ? 'low' : config.reasoningEffort,
        thinkingBudget: config.thinkingBudget > 1024 ? 1024 : config.thinkingBudget,
      };
      res = await dispatchProvider(retryCfg, messages, trackedCb, options);
    }
    return validateAndRecordSuccess(res);
  } catch (err) {
    const isMobileStandalone = Boolean((globalThis as any).__POKEMON_RPG_IS_MOBILE_STANDALONE__);
    const nativeFetch = (globalThis as any).__POKEMON_RPG_NATIVE_FETCH__ as
      | ((url: string, init?: RequestInit) => Promise<Response>)
      | undefined;

    if (
      isMobileStandalone &&
      config.stream &&
      emittedTextChars < 40 &&
      !(err instanceof Error && err.message.includes('ASSISTANT_FINAL_CONTENT_MISSING_AFTER_REASONING'))
    ) {
      console.warn(
        '[AI] Mobile streaming interrupted early; retrying once with non-streaming native HTTP:',
        err instanceof Error ? err.message : String(err),
      );
      const prevFetch = globalThis.fetch;
      const shouldSwapFetch = typeof nativeFetch === 'function';
      if (shouldSwapFetch) {
        globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
          const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
          if (/^https?:\/\//i.test(urlStr)) {
            return nativeFetch!(urlStr, init);
          }
          return prevFetch(input as any, init);
        }) as typeof fetch;
      }
      try {
        const retryConfig: AiProviderConfig = { ...config, stream: false };
        const res = await dispatchProvider(retryConfig, messages, undefined, options);
        if (res.thought && cb?.onThought) cb.onThought(res.thought);
        if (res.text && cb?.onText) cb.onText(res.text);
        return validateAndRecordSuccess(res);
      } catch (retryErr) {
        const classified = classifyAiError(retryErr);
        recordModelTrace({
          id: `tr_${startedMs}_${Math.random().toString(36).slice(2, 6)}`,
          startedAt,
          provider: config.provider,
          model: config.model,
          stream: false,
          ok: false,
          durationMs: Date.now() - startedMs,
          firstThoughtMs,
          firstContentMs,
          thoughtChars: emittedThoughtChars,
          textChars: emittedTextChars,
          estPromptTokens,
          errorCategory: classified.category,
          errorMessage: classified.userMessageCn,
        });
        throw new Error(classified.userMessageCn);
      } finally {
        if (shouldSwapFetch) {
          globalThis.fetch = prevFetch;
        }
      }
    }

    if (!(err instanceof Error && err.message.includes('ASSISTANT_FINAL_CONTENT_MISSING_AFTER_REASONING'))) {
      const classified = classifyAiError(err);
      recordModelTrace({
        id: `tr_${startedMs}_${Math.random().toString(36).slice(2, 6)}`,
        startedAt,
        provider: config.provider,
        model: config.model,
        stream: Boolean(config.stream),
        ok: false,
        durationMs: Date.now() - startedMs,
        firstThoughtMs,
        firstContentMs,
        thoughtChars: emittedThoughtChars,
        textChars: emittedTextChars,
        estPromptTokens,
        errorCategory: classified.category,
        errorMessage: classified.userMessageCn,
      });
    }
    throw err;
  }
}

export interface FetchedModelsResult {
  models: string[];
  source: 'remote' | 'catalog_fallback';
  note?: string;
}

const VERTEX_GEMINI_CATALOG = [
  'gemini-3-flash-preview',
  'gemini-3-pro-preview',
  'gemini-2.5-pro',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash',
];

const VERTEX_CLAUDE_CATALOG = [
  'claude-opus-4-1@20250805',
  'claude-sonnet-4@20250514',
  'claude-3-7-sonnet@20250219',
  'claude-3-5-sonnet-v2@20241022',
  'claude-3-5-haiku@20241022',
];

const CLAUDE_CATALOG = [
  'claude-opus-4-1-20250805',
  'claude-sonnet-4-20250514',
  'claude-3-7-sonnet-20250219',
  'claude-3-5-sonnet-20241022',
  'claude-3-5-haiku-20241022',
];

/** Actively fetch available model IDs from the configured provider endpoint */
export async function fetchProviderModels(config: AiProviderConfig): Promise<FetchedModelsResult> {
  const customHeaders = parseCustomHeaders(config.customHeadersJson);

  if (config.provider === 'openai') {
    const urlCandidates = buildOpenAiEndpointCandidates(config.baseUrl, '/models');
    const headers: Record<string, string> = { ...customHeaders };
    const cleanKey = (config.apiKey || '').trim();
    if (cleanKey) headers['Authorization'] = `Bearer ${cleanKey}`;
    let usedUrl = urlCandidates[0];
    let res = await fetch(usedUrl, { headers, signal: AbortSignal.timeout(15000) });
    if (res.status === 404 && urlCandidates.length > 1) {
      usedUrl = urlCandidates[1];
      res = await fetch(usedUrl, { headers, signal: AbortSignal.timeout(15000) });
    }
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`获取 OpenAI 兼容模型列表失败 (${res.status}): ${txt.slice(0, 300)}`);
    }
    const json = (await res.json()) as any;
    const rawList: string[] = Array.isArray(json?.data)
      ? json.data.map((m: any) => String(m?.id || '')).filter(Boolean)
      : Array.isArray(json?.models)
        ? json.models.map((m: any) => String(m?.id || m?.name || '').replace(/^models\//, '')).filter(Boolean)
        : [];
    const unique = Array.from(new Set(rawList)).sort((a, b) => a.localeCompare(b));
    return { models: unique, source: 'remote', note: `已从 ${usedUrl} 实时拉取 ${unique.length} 个模型` };
  }

  if (config.provider === 'google') {
    const { base, isCustomProxy } = normalizeGoogleNativeBaseUrl(config.baseUrl);
    const cleanKey = (config.apiKey || '').trim();
    const qsKey = isCustomProxy && cleanKey ? `&key=${encodeURIComponent(cleanKey)}` : '';
    const url = `${base}/v1beta/models?pageSize=200${qsKey}`;
    const headers: Record<string, string> = { ...customHeaders };
    if (cleanKey) {
      headers['x-goog-api-key'] = cleanKey;
      if (isCustomProxy && !customHeaders['Authorization'] && !customHeaders['authorization']) {
        headers['Authorization'] = `Bearer ${cleanKey}`;
      }
    }
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`获取 Google 原生模型列表失败 (${res.status}): ${txt.slice(0, 300)}`);
    }
    const json = (await res.json()) as any;
    const rawList: string[] = (Array.isArray(json?.models) ? json.models : [])
      .filter((m: any) => !Array.isArray(m.supportedGenerationMethods) || m.supportedGenerationMethods.includes('generateContent'))
      .map((m: any) => String(m?.name || '').replace(/^models\//, ''))
      .filter(Boolean);
    const unique = Array.from(new Set(rawList)).sort((a, b) => b.localeCompare(a));
    return { models: unique, source: 'remote', note: `已从 Google Gemini API 实时拉取 ${unique.length} 个对话模型` };
  }

  if (config.provider === 'claude') {
    const base = (config.baseUrl || 'https://api.anthropic.com')
      .replace(/\/v1\/messages\/?$/, '')
      .replace(/\/+$/, '');
    const url = `${base}/v1/models?limit=100`;
    const headers: Record<string, string> = {
      'anthropic-version': config.anthropicVersion || '2023-06-01',
      ...customHeaders,
    };
    if (config.apiKey) headers['x-api-key'] = config.apiKey.trim();
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
      if (res.ok) {
        const json = (await res.json()) as any;
        const list = (Array.isArray(json?.data) ? json.data : [])
          .map((m: any) => String(m?.id || ''))
          .filter(Boolean);
        if (list.length > 0) {
          return { models: Array.from(new Set(list)), source: 'remote', note: `已从 Anthropic 接口拉取 ${list.length} 个模型` };
        }
      }
    } catch {
      // fall through to curated catalog
    }
    return {
      models: CLAUDE_CATALOG,
      source: 'catalog_fallback',
      note: '当前 Claude 端点未开放 /v1/models，已载入官方常用 Claude 模型清单（仍可手动输入任意模型名）',
    };
  }

  // Vertex AI Native: try official publisher list endpoint first, merge with curated Vertex catalog
  const loc = (config.vertexLocation || 'global').trim() || 'global';
  const publisher = config.vertexModelFamily === 'claude' ? 'anthropic' : 'google';
  const catalog = config.vertexModelFamily === 'claude' ? VERTEX_CLAUDE_CATALOG : VERTEX_GEMINI_CATALOG;

  try {
    const { headers, queryKey } = await getVertexAuthHeaders(config);
    const defaultHost = loc === 'global'
      ? 'https://aiplatform.googleapis.com'
      : `https://${loc}-aiplatform.googleapis.com`;
    const baseHost = (config.baseUrl || defaultHost).replace(/\/+$/, '');
    const qs = queryKey ? `?${queryKey}&pageSize=100` : '?pageSize=100';
    const url = `${baseHost}/v1beta1/publishers/${publisher}/models${qs}`;
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(12000) });
    if (res.ok) {
      const json = (await res.json()) as any;
      const remoteIds: string[] = (Array.isArray(json?.publisherModels) ? json.publisherModels : [])
        .map((m: any) => String(m?.name || '').split('/').pop() || '')
        .filter((id: string) => id && (publisher === 'google' ? id.includes('gemini') : id.includes('claude')));
      if (remoteIds.length > 0) {
        const merged = Array.from(new Set([...catalog, ...remoteIds]));
        return {
          models: merged,
          source: 'remote',
          note: `已验证 Vertex 凭证并拉取 ${remoteIds.length} 个云端模型 + 合并推荐列表`,
        };
      }
    }
  } catch (err: any) {
    // Still verify SA JSON parse errors explicitly
    if (String(err?.message || '').includes('Service Account')) {
      throw err;
    }
  }

  return {
    models: catalog,
    source: 'catalog_fallback',
    note: `Vertex ${publisher} Publisher 列表受区域限制，已提供该家族官方可用模型清单（支持直接手填任意模型名）`,
  };
}
