import crypto from 'node:crypto';
import { rollD100 } from '../dice';

export interface MacroEvalOptions {
  perspective?: 'second' | 'third' | 'first_user';
  minWords?: number;
  userPersona?: string;
}

export class StMacroContext {
  readonly vars = new Map<string, string>();
  readonly userName: string;
  readonly options: MacroEvalOptions;
  private readonly noiseToken: string;

  constructor(userName: string, options: MacroEvalOptions = {}) {
    this.userName = userName || '训练家';
    this.options = options;
    this.noiseToken = `<!-- ctx_ref:${crypto.randomBytes(6).toString('hex')} -->`;
    this.vars.set('target_min_words', String(Math.max(400, options.minWords || 1200)));
  }

  /**
   * Evaluate SillyTavern macros in-order with proper nested {{...}} brace balancing:
   * - {{// comment}} -> stripped
   * - {{#setvar key}}...{{/setvar}} and {{setvar key}}...{{/setvar}} -> block assignment
   * - {{#if cond}}...{{else}}...{{/if}} and {{if cond}}...{{else}}...{{/if}} -> conditional branch
   * - {{setvar::key::value}} -> stores value (after evaluating nested macros) and emits ""
   * - {{addvar::key::value}} -> appends value to key and emits ""
   * - {{getvar::key}} -> emits current value (or "")
   * - {{random::a::b::c}} -> random pick
   * - {{general_prompt_noise}} -> per-turn randomized benign noise comment
   * - {{user}} / {{char}} / {{charIfNotGroup}} / <user> -> resolved
   * - {{roll:1d100}} -> true CSPRNG 1d100
   * - Generic template placeholders (<|正文语言|>, <|字数要求|>, <|人称|>, etc.) -> resolved cleanly
   */
  evalText(input: string): string {
    if (!input) return '';
    let out = this.processMacros(input);
    out = out.replace(/<user>/gi, this.userName);
    out = this.replaceTemplatePlaceholders(out);
    return out;
  }

  private replaceTemplatePlaceholders(text: string): string {
    if (!text.includes('<|')) return text;
    const minW = Math.max(400, this.options.minWords || 1200);
    const maxW = Math.round(minW * 1.5);
    const persp = this.options.perspective || 'third';
    const perspLabel = persp === 'second' ? '第二人称' : persp === 'first_user' ? '第一人称' : '第三人称';
    const perspReq =
      persp === 'second'
        ? `采用第二人称「你」叙事（指代 ${this.userName}）`
        : persp === 'first_user'
          ? `采用第一人称「我」叙事（主角为 ${this.userName}）`
          : `采用第三人称有限视角叙事（称呼主角名字 ${this.userName}）`;

    const map: Record<string, string> = {
      '<|正文语言|>': '简体中文',
      '<|字数要求|>': `${minW}~${maxW}`,
      '<|人称|>': perspLabel,
      '<|人称要求|>': perspReq,
      '<|对白比例|>': '35%~55%',
      '<|对白轮次|>': '4~10 轮',
      '<|用户附加设定|>': (this.options.userPersona || '').trim(),
      '<|全局设定|>': '',
      '<|女性体型池|>': '娇小纤细 / 匀称修长 / 丰满圆润 / 高挑矫健 / 丰腴玲珑',
      '<|男性体型池|>': '清瘦敏捷 / 匀称挺拔 / 宽肩健硕 / 高大沉稳',
    };

    return text.replace(/<\|([^|>\n]{1,32})\|>/g, full => {
      return full in map ? map[full] : '';
    });
  }

  private isTruthy(val: string): boolean {
    const t = val.trim().toLowerCase();
    return Boolean(t) && t !== 'false' && t !== '0' && t !== 'null' && t !== 'undefined';
  }

  private processMacros(text: string): string {
    let result = '';
    let i = 0;
    const len = text.length;

    while (i < len) {
      if (text[i] === '{' && text[i + 1] === '{') {
        const end = this.findMatchingClose(text, i);
        if (end !== -1) {
          const inner = text.slice(i + 2, end);
          const trimmed = inner.trim();

          // 1. Block {{#setvar key}}...{{/setvar}} or {{setvar key}}...{{/setvar}} (space-separated, without ::)
          const blockSetMatch = trimmed.match(/^#?setvar\s+([^\s:][^\n]*)$/i);
          if (blockSetMatch && !trimmed.includes('::')) {
            const key = blockSetMatch[1].trim();
            const close = this.findBlockClose(text, end + 2, 'setvar');
            if (close) {
              const body = text.slice(end + 2, close.closeStart);
              const evaluatedVal = this.processMacros(body);
              this.vars.set(key, evaluatedVal);
              i = close.afterClose;
              continue;
            }
          }

          // 2. Block {{#if cond}}...{{else}}...{{/if}} or {{if cond}}...{{else}}...{{/if}}
          const blockIfMatch = trimmed.match(/^#?if\s+([\s\S]+)$/i);
          if (blockIfMatch) {
            const condExpr = blockIfMatch[1];
            const close = this.findIfBlock(text, end + 2);
            if (close) {
              const condVal = this.processMacros(condExpr);
              const chosen = this.isTruthy(condVal) ? close.trueBranch : close.falseBranch;
              result += this.processMacros(chosen);
              i = close.afterClose;
              continue;
            }
          }

          result += this.evalMacroBody(inner);
          i = end + 2;
          continue;
        }
      }
      result += text[i];
      i++;
    }
    return result;
  }

  private findMatchingClose(text: string, openPos: number): number {
    let depth = 0;
    let i = openPos;
    const len = text.length;
    while (i < len - 1) {
      if (text[i] === '{' && text[i + 1] === '{') {
        depth++;
        i += 2;
        continue;
      }
      if (text[i] === '}' && text[i + 1] === '}') {
        depth--;
        if (depth === 0) return i;
        i += 2;
        continue;
      }
      i++;
    }
    return -1;
  }

  private findBlockClose(
    text: string,
    searchStart: number,
    blockName: string,
  ): { closeStart: number; afterClose: number } | null {
    const openRe = new RegExp(`^#?${blockName}\\s+[^:]`, 'i');
    const closeRe = new RegExp(`^\\/${blockName}$`, 'i');
    let depth = 1;
    let i = searchStart;
    const len = text.length;

    while (i < len - 1) {
      if (text[i] === '{' && text[i + 1] === '{') {
        const end = this.findMatchingClose(text, i);
        if (end !== -1) {
          const trimmed = text.slice(i + 2, end).trim();
          if (openRe.test(trimmed) && !trimmed.includes('::')) {
            depth++;
          } else if (closeRe.test(trimmed)) {
            depth--;
            if (depth === 0) {
              return { closeStart: i, afterClose: end + 2 };
            }
          }
          i = end + 2;
          continue;
        }
      }
      i++;
    }
    return null;
  }

  private findIfBlock(
    text: string,
    searchStart: number,
  ): { trueBranch: string; falseBranch: string; afterClose: number } | null {
    let depth = 1;
    let elseStart = -1;
    let elseAfter = -1;
    let i = searchStart;
    const len = text.length;

    while (i < len - 1) {
      if (text[i] === '{' && text[i + 1] === '{') {
        const end = this.findMatchingClose(text, i);
        if (end !== -1) {
          const trimmed = text.slice(i + 2, end).trim();
          if (/^#?if\s+/i.test(trimmed)) {
            depth++;
          } else if (/^\/if$/i.test(trimmed)) {
            depth--;
            if (depth === 0) {
              const trueBranch = elseStart >= 0 ? text.slice(searchStart, elseStart) : text.slice(searchStart, i);
              const falseBranch = elseStart >= 0 ? text.slice(elseAfter, i) : '';
              return { trueBranch, falseBranch, afterClose: end + 2 };
            }
          } else if (depth === 1 && /^else$/i.test(trimmed) && elseStart === -1) {
            elseStart = i;
            elseAfter = end + 2;
          }
          i = end + 2;
          continue;
        }
      }
      i++;
    }
    return null;
  }

  private evalMacroBody(inner: string): string {
    const trimmed = inner.trim();

    // Comment macro: {{// ...}}
    if (trimmed.startsWith('//')) {
      return '';
    }

    const lower = trimmed.toLowerCase();
    if (lower === 'user') return this.userName;
    if (lower === 'char' || lower === 'charifnotgroup') return '宝可梦世界DM';
    if (lower === 'general_prompt_noise') return this.noiseToken;
    if (lower === 'trim') return '';
    if (lower === 'newline') return '\n';

    // {{random::a::b::c}}
    if (/^random::/i.test(inner)) {
      const opts = inner.slice(8).split('::').filter(Boolean);
      if (opts.length === 0) return '';
      const pick = opts[crypto.randomInt(0, opts.length)];
      return this.processMacros(pick);
    }

    // {{roll:1d100}}
    const rollMatch = trimmed.match(/^roll\s*:\s*(\d*)d(\d+)$/i);
    if (rollMatch) {
      const cnt = Math.max(1, Number(rollMatch[1] || 1));
      const sides = Math.max(2, Number(rollMatch[2] || 100));
      let sum = 0;
      for (let k = 0; k < cnt; k++) {
        sum += sides === 100 ? rollD100() : Math.floor(Math.random() * sides) + 1;
      }
      return String(sum);
    }

    // {{setvar::key::value}} or {{addvar::key::value}}
    if (/^(?:setvar|addvar)::/i.test(inner)) {
      const isAdd = /^addvar::/i.test(inner);
      const rest = inner.slice(8); // after "setvar::" or "addvar::"
      const sepIdx = rest.indexOf('::');
      if (sepIdx !== -1) {
        const key = rest.slice(0, sepIdx).trim();
        const rawVal = rest.slice(sepIdx + 2);
        const evaluatedVal = this.processMacros(rawVal);
        if (isAdd) {
          this.vars.set(key, (this.vars.get(key) || '') + evaluatedVal);
        } else {
          this.vars.set(key, evaluatedVal);
        }
        return '';
      }
    }

    // {{getvar::key}}
    if (/^getvar::/i.test(inner)) {
      const key = inner.slice(8).trim();
      return this.vars.get(key) || '';
    }

    // Ignore stray unmatched block endings if any
    if (/^\/(?:setvar|if)$|^else$/i.test(trimmed)) return '';

    return `{{${inner}}}`;
  }
}
