import { GoogleAuth } from 'google-auth-library';
import type { AiProviderConfig } from '../../shared/types';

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
  let currentEvent: string | undefined;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        currentEvent = undefined;
        continue;
      }
      if (line.startsWith('event:')) {
        currentEvent = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        const payload = line.slice(5).trim();
        if (payload && payload !== '[DONE]') {
          onEvent(payload, currentEvent);
        }
      }
    }
  }
}

async function callOpenAI(
  config: AiProviderConfig,
  messages: ChatMessage[],
  cb?: StreamCallbacks,
): Promise<AiCompletionResult> {
  const base = (config.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...parseCustomHeaders(config.customHeadersJson),
  };
  if (config.apiKey) headers['Authorization'] = `Bearer ${config.apiKey}`;

  const body: Record<string, unknown> = {
    model: config.model,
    messages,
    temperature: config.temperature,
    top_p: config.topP,
    max_tokens: config.maxTokens,
    stream: Boolean(config.stream && cb),
  };
  if (config.reasoningEffort && config.reasoningEffort !== 'none') {
    body.reasoning_effort = config.reasoningEffort;
  }

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errTxt = await res.text().catch(() => '');
    throw new Error(`OpenAI 兼容接口错误 (${res.status}): ${errTxt.slice(0, 500)}`);
  }

  let text = '';
  let thought = '';
  let finishReason: string | undefined;
  if (config.stream && cb) {
    await consumeSse(res, payload => {
      try {
        const json = JSON.parse(payload);
        const choice = json.choices?.[0];
        if (choice?.finish_reason) finishReason = String(choice.finish_reason);
        const delta = choice?.delta;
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
      } catch {
        // ignore partial keepalive json
      }
    });
  } else {
    const json = (await res.json()) as any;
    const choice = json.choices?.[0];
    if (choice?.finish_reason) finishReason = String(choice.finish_reason);
    const msg = choice?.message;
    thought = msg?.reasoning_content || msg?.reasoning || '';
    text = msg?.content || '';
    if (thought && cb?.onThought) cb.onThought(thought);
    if (text && cb) cb.onText(text);
  }
  return { text, thought, finishReason };
}

function buildGeminiBody(config: AiProviderConfig, messages: ChatMessage[]) {
  const { systemText, turns } = splitAndNormalize(messages);
  const contents = turns.map(t => ({
    role: t.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: t.content }],
  }));

  const generationConfig: Record<string, unknown> = {
    temperature: config.temperature,
    topP: config.topP,
    maxOutputTokens: config.maxTokens,
  };
  if (config.reasoningEffort === 'none') {
    const ml = (config.model || '').toLowerCase();
    if (ml.includes('gemini-3')) {
      generationConfig.thinkingConfig = { thinkingLevel: 'MINIMAL' };
    } else if (ml.includes('2.5-flash')) {
      generationConfig.thinkingConfig = { thinkingBudget: 0 };
    }
  } else if (config.thinkingBudget > 0) {
    generationConfig.thinkingConfig = {
      thinkingBudget: config.thinkingBudget,
      includeThoughts: true,
    };
  }

  const body: Record<string, unknown> = {
    contents,
    generationConfig,
  };
  if (systemText) {
    body.systemInstruction = { parts: [{ text: systemText }] };
  }
  if (config.disableSafetyFilters) {
    body.safetySettings = [
      { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'OFF' },
      { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'OFF' },
      { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'OFF' },
      { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'OFF' },
      { category: 'HARM_CATEGORY_CIVIC_INTEGRITY', threshold: 'OFF' },
    ];
  }
  return body;
}

async function consumeGeminiResponse(
  res: Response,
  stream: boolean,
  cb?: StreamCallbacks,
): Promise<AiCompletionResult> {
  let text = '';
  let thought = '';
  let finishReason: string | undefined;

  const handleParts = (parts: any[] | undefined) => {
    if (!Array.isArray(parts)) return;
    for (const part of parts) {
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
  return { text, thought, finishReason };
}

async function callGoogleNative(
  config: AiProviderConfig,
  messages: ChatMessage[],
  cb?: StreamCallbacks,
): Promise<AiCompletionResult> {
  const base = (config.baseUrl || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '');
  const stream = Boolean(config.stream && cb);
  const action = stream ? 'streamGenerateContent?alt=sse' : 'generateContent';
  const modelName = config.model.replace(/^models\//, '');
  const url = `${base}/v1beta/models/${encodeURIComponent(modelName)}:${action}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...parseCustomHeaders(config.customHeadersJson),
  };
  if (config.apiKey) headers['x-goog-api-key'] = config.apiKey;

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(buildGeminiBody(config, messages)),
  });
  if (!res.ok) {
    const errTxt = await res.text().catch(() => '');
    throw new Error(`Google 原生接口错误 (${res.status}): ${errTxt.slice(0, 500)}`);
  }
  return consumeGeminiResponse(res, stream, cb);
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

    const body = buildClaudeBody(config, messages, stream);
    body.anthropic_version = 'vertex-2023-10-16';
    delete body.model;

    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      throw new Error(`Vertex Claude 接口错误 (${res.status}) [${url}]: ${errTxt.slice(0, 500)}`);
    }
    return consumeClaudeResponse(res, stream, cb);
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
    body: JSON.stringify(buildGeminiBody(config, messages)),
  });
  if (!res.ok) {
    const errTxt = await res.text().catch(() => '');
    const safeUrl = url.replace(/key=[^&]+/, 'key=***');
    throw new Error(`Vertex Gemini 接口错误 (${res.status}) [${safeUrl}]: ${errTxt.slice(0, 500)}`);
  }
  return consumeGeminiResponse(res, stream, cb);
}

function buildClaudeBody(config: AiProviderConfig, messages: ChatMessage[], stream: boolean) {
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
): Promise<AiCompletionResult> {
  let text = '';
  let thought = '';
  let finishReason: string | undefined;

  if (stream && cb) {
    await consumeSse(res, payload => {
      try {
        const json = JSON.parse(payload);
        if (json.type === 'message_delta' && json.delta?.stop_reason) {
          finishReason = String(json.delta.stop_reason);
        }
        if (json.type === 'content_block_delta') {
          if (json.delta?.type === 'thinking_delta' && json.delta.thinking) {
            thought += json.delta.thinking;
            cb.onThought?.(json.delta.thinking);
          } else if (json.delta?.type === 'text_delta' && json.delta.text) {
            text += json.delta.text;
            cb.onText(json.delta.text);
          }
        }
      } catch {
        // ignore ping
      }
    });
  } else {
    const json = (await res.json()) as any;
    if (json.stop_reason) finishReason = String(json.stop_reason);
    for (const blk of json.content || []) {
      if (blk.type === 'thinking' && blk.thinking) {
        thought += blk.thinking;
        cb?.onThought?.(blk.thinking);
      } else if (blk.type === 'text' && blk.text) {
        text += blk.text;
        cb?.onText(blk.text);
      }
    }
  }
  return { text, thought, finishReason };
}

async function callClaudeNative(
  config: AiProviderConfig,
  messages: ChatMessage[],
  cb?: StreamCallbacks,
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
    body: JSON.stringify(buildClaudeBody(config, messages, stream)),
  });
  if (!res.ok) {
    const errTxt = await res.text().catch(() => '');
    throw new Error(`Claude 原生接口错误 (${res.status}): ${errTxt.slice(0, 500)}`);
  }
  return consumeClaudeResponse(res, stream, cb);
}

export async function generateWithAi(
  config: AiProviderConfig,
  messages: ChatMessage[],
  cb?: StreamCallbacks,
): Promise<AiCompletionResult> {
  if (!config.model?.trim()) {
    throw new Error('请先在 AI 设置中填写模型名称（Model）。');
  }
  switch (config.provider) {
    case 'openai':
      return callOpenAI(config, messages, cb);
    case 'google':
      return callGoogleNative(config, messages, cb);
    case 'vertex':
      return callVertexNative(config, messages, cb);
    case 'claude':
      return callClaudeNative(config, messages, cb);
    default:
      throw new Error(`不支持的 AI 接口类型: ${String(config.provider)}`);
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
    const base = (config.baseUrl || 'https://api.openai.com/v1')
      .replace(/\/chat\/completions\/?$/, '')
      .replace(/\/+$/, '');
    const url = `${base}/models`;
    const headers: Record<string, string> = { ...customHeaders };
    if (config.apiKey) headers['Authorization'] = `Bearer ${config.apiKey.trim()}`;
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`获取 OpenAI 兼容模型列表失败 (${res.status}): ${txt.slice(0, 300)}`);
    }
    const json = (await res.json()) as any;
    const rawList: string[] = Array.isArray(json?.data)
      ? json.data.map((m: any) => String(m?.id || '')).filter(Boolean)
      : Array.isArray(json?.models)
        ? json.models.map((m: any) => String(m?.id || m?.name || '')).filter(Boolean)
        : [];
    const unique = Array.from(new Set(rawList)).sort((a, b) => a.localeCompare(b));
    return { models: unique, source: 'remote', note: `已从 ${url} 实时拉取 ${unique.length} 个模型` };
  }

  if (config.provider === 'google') {
    const base = (config.baseUrl || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '');
    const url = `${base}/v1beta/models?pageSize=200`;
    const headers: Record<string, string> = { ...customHeaders };
    if (config.apiKey) headers['x-goog-api-key'] = config.apiKey.trim();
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
