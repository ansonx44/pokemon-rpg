import type { ModelTraceRecord } from '../../shared/types';
import { APP_VERSION } from '../../shared/version';

const MAX_TRACES = 40;
const recentTraces: ModelTraceRecord[] = [];

export function recordModelTrace(entry: ModelTraceRecord): void {
  recentTraces.unshift(entry);
  if (recentTraces.length > MAX_TRACES) {
    recentTraces.length = MAX_TRACES;
  }
}

export function getRecentModelTraces(): ModelTraceRecord[] {
  return [...recentTraces];
}

export function clearModelTraces(): void {
  recentTraces.length = 0;
}

/**
 * Rough token estimator (aligned for CJK + English mixed RPG prompts).
 * CJK characters ~1.45 tokens, ASCII words/punctuation ~0.28 tokens/char.
 */
export function estimatePromptTokens(text: string): number {
  if (!text) return 0;
  let cjk = 0;
  let other = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (
      (code >= 0x4e00 && code <= 0x9fff) ||
      (code >= 0x3000 && code <= 0x30ff) ||
      (code >= 0xff00 && code <= 0xffef)
    ) {
      cjk++;
    } else {
      other++;
    }
  }
  return Math.ceil(cjk * 1.45 + other * 0.28);
}

/**
 * Scrub all API keys, bearer tokens, private keys, and query secrets before exporting diagnostics.
 */
export function redactSensitiveText(input: string): string {
  return String(input || '')
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[REDACTED_PRIVATE_KEY]')
    .replace(/\b(sk-[a-zA-Z0-9_-]{8,}|AIza[a-zA-Z0-9_-]{16,}|pst-[a-zA-Z0-9_-]{8,}|ya29\.[a-zA-Z0-9._-]{12,})\b/g, '[REDACTED_KEY]')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1[REDACTED_TOKEN]')
    .replace(/([?&](?:key|api_key|apikey|token|access_token)=)[^&\s"'`]+/gi, '$1[REDACTED]')
    .replace(/("(?:apiKey|naiApiKey|customApiKey|private_key|authorization|x-api-key)"\s*:\s*")[^"]+"/gi, '$1[REDACTED]"');
}

export interface ClassifiedAiError {
  category:
    | 'quota'
    | 'auth'
    | 'rate_limit'
    | 'first_byte_timeout'
    | 'idle_timeout'
    | 'empty_after_reasoning'
    | 'filtered'
    | 'network'
    | 'provider_error';
  userMessageCn: string;
}

export function classifyAiError(err: unknown): ClassifiedAiError {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();

  if (lower.includes('assistant_final_content_missing_after_reasoning') || lower.includes('思考耗尽')) {
    return {
      category: 'empty_after_reasoning',
      userMessageCn:
        '思考模型耗尽输出额度思考完毕但未输出正文（ASSISTANT_FINAL_CONTENT_MISSING_AFTER_REASONING）。请调大 maxTokens 或适当降低 Thinking Budget 后重试。',
    };
  }
  if (lower.includes('first_byte_timeout') || lower.includes('首字响应超时')) {
    return {
      category: 'first_byte_timeout',
      userMessageCn: '上游模型首字节响应超时（FIRST_BYTE_TIMEOUT），请检查代理线路或模型负载后重试。',
    };
  }
  if (lower.includes('idle_timeout') || lower.includes('流式空闲超时') || lower.includes('aborted') || lower.includes('timeout')) {
    return {
      category: 'idle_timeout',
      userMessageCn: '流式传输中途长时间无新数据或超时断开（IDLE_TIMEOUT），建议重试或关闭流式改用整包返回。',
    };
  }
  if (/insufficient_quota|exceeded your current quota|额度不足|余额不足|\b402\b/.test(lower)) {
    return {
      category: 'quota',
      userMessageCn: '接口额度或余额不足（402 / insufficient_quota），请检查账号余额。',
    };
  }
  if (/\b401\b|\b403\b|invalid.*key|unauthorized|permission_denied|unauthenticated|authentication/.test(lower)) {
    return {
      category: 'auth',
      userMessageCn: 'API Key / Vertex 凭证鉴权失败（401 / 403），请核对密钥或服务账号权限。',
    };
  }
  if (/\b429\b|rate.?limit|too many requests|resource_exhausted/.test(lower)) {
    return {
      category: 'rate_limit',
      userMessageCn: '触发上游接口频控限流（429），请稍等数秒后重试。',
    };
  }
  if (/safety|prohibited|content_filter|recitation|blocked/.test(lower)) {
    return {
      category: 'filtered',
      userMessageCn: '回复被上游安全过滤器拦截（PROHIBITED / SAFETY），可尝试开启工具调用通道或切换模型。',
    };
  }
  if (/fetch failed|econnreset|etimedout|enotfound|network|socket/.test(lower)) {
    return {
      category: 'network',
      userMessageCn: '网络连接中断或代理节点不可达，请检查网络或代理地址。',
    };
  }
  return {
    category: 'provider_error',
    userMessageCn: redactSensitiveText(raw.slice(0, 360)),
  };
}

export function buildRedactedDiagnosticsMarkdown(opts: {
  activeProvider: string;
  activeModel: string;
  memoryRecallMode: string;
  contextTokenBudget: number;
  storageHealth: {
    healthyCount: number;
    corruptedFiles: { fileName: string; error: string; sizeBytes: number }[];
    backupCount: number;
  };
}): string {
  const lines: string[] = [
    `# 宝可梦RPG 脱敏诊断报告（v${APP_VERSION}）`,
    '',
    `- 生成时间：${new Date().toISOString()}`,
    `- 运行平台：${typeof process !== 'undefined' && process.platform ? process.platform : 'mobile-webview'}`,
    `- 当前主模型：\`${opts.activeProvider}/${opts.activeModel}\``,
    `- 长线记忆模式：\`${opts.memoryRecallMode}\`（Token 预算上限：${opts.contextTokenBudget > 0 ? opts.contextTokenBudget : '自动'}）`,
    `- 存档健康状况：正常存档 ${opts.storageHealth.healthyCount} 份 · 损坏文件 ${opts.storageHealth.corruptedFiles.length} 份 · 自动防丢备份 ${opts.storageHealth.backupCount} 份`,
    '',
  ];

  if (opts.storageHealth.corruptedFiles.length > 0) {
    lines.push('## 损坏存档列表');
    for (const c of opts.storageHealth.corruptedFiles) {
      lines.push(`- \`${c.fileName}\` (${c.sizeBytes} bytes): ${redactSensitiveText(c.error)}`);
    }
    lines.push('');
  }

  lines.push(`## 最近模型调用追踪（共 ${recentTraces.length} 条，已自动脱敏密钥）`);
  lines.push('');
  if (recentTraces.length === 0) {
    lines.push('（当前会话尚无模型调用记录）');
  } else {
    lines.push('| 时间 | 模型 | 耗时 | 首字 | 思考/正文 | 估算Prompt | 状态 | 备注 |');
    lines.push('| :--- | :--- | ---: | ---: | :---: | ---: | :---: | :--- |');
    for (const t of recentTraces) {
      const timeShort = t.startedAt.slice(11, 19);
      const firstMs = t.firstContentMs != null ? `${t.firstContentMs}ms` : '—';
      const statusTxt = t.ok ? `✅ ${t.finishReason || 'STOP'}` : `❌ ${t.errorCategory || 'ERR'}`;
      const note = redactSensitiveText(t.errorMessage || (t.budgetTruncated ? '已触发Token预算裁剪' : '—')).replace(/\|/g, '/');
      lines.push(
        `| ${timeShort} | \`${t.provider}/${t.model}\` | ${t.durationMs}ms | ${firstMs} | ${t.thoughtChars} / ${t.textChars} | ~${t.estPromptTokens} | ${statusTxt} | ${note.slice(0, 80)} |`,
      );
    }
  }

  return redactSensitiveText(lines.join('\n'));
}
