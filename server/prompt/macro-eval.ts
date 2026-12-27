import { rollD100 } from '../dice';

export class StMacroContext {
  readonly vars = new Map<string, string>();
  readonly userName: string;

  constructor(userName: string) {
    this.userName = userName || '训练家';
  }

  /**
   * Evaluate SillyTavern macros in-order with proper nested {{...}} brace balancing:
   * - {{// comment}} -> stripped
   * - {{setvar::key::value}} -> stores value (after evaluating nested macros) and emits ""
   * - {{addvar::key::value}} -> appends value to key and emits ""
   * - {{getvar::key}} -> emits current value (or "")
   * - {{user}} / <user> -> userName
   * - {{roll:1d100}} -> true CSPRNG 1d100
   */
  evalText(input: string): string {
    if (!input) return '';
    let out = this.processMacros(input);
    out = out.replace(/<user>/gi, this.userName);
    return out;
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

  private evalMacroBody(inner: string): string {
    const trimmed = inner.trim();

    // Comment macro: {{// ...}}
    if (trimmed.startsWith('//')) {
      return '';
    }

    // {{user}} / {{char}}
    const lower = trimmed.toLowerCase();
    if (lower === 'user') return this.userName;
    if (lower === 'char') return '宝可梦世界DM';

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

    // Unknown macro: keep as empty if ST internal like {{trim}}, otherwise preserve
    if (lower === 'trim' || lower === 'newline') return lower === 'newline' ? '\n' : '';
    return `{{${inner}}}`;
  }
}
