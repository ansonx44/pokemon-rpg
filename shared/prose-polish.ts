/**
 * 0-Token local Chinese narrative polisher & numeric-leak cleaner.
 * Inspired by Fated Poem's narration-only post-processor:
 * - Strictly skips quoted dialogue ("" 「」 『』 '' ``) so character speech is NEVER altered.
 * - Replaces repetitive AI clichés & translationese with natural Chinese phrasing.
 * - Throttles overused filler adverbs ("下意识地", "微微", "缓缓") within a single floor.
 * - Trims cliché AI ending hooks ("至于接下来的故事会如何发展，让我们拭目以待").
 * - Optionally cleans isolated raw RPG ledger sentences leaked into novel prose.
 */

interface ClicheRule {
  pattern: RegExp;
  replacements: string[];
}

const CLICHE_RULES: ClicheRule[] = [
  // Physical & micro-expression AI clichés
  { pattern: /(他|她|你)(?:当场|顿时)?瞳孔地震/gu, replacements: ['$1眼神猛地一震', '$1神色骤变'] },
  { pattern: /瞳孔(?:猛地|骤然)缩成了针尖(?:一般)?大小/gu, replacements: ['瞳孔骤然一缩', '眼底闪过一丝惊悸'] },
  { pattern: /牙齿把下唇(?:紧紧地?)?咬到失去了血色/gu, replacements: ['紧咬着下唇', '下唇被咬得发白'] },
  { pattern: /(他|她)的心跳(?:仿佛|像是)漏掉了半拍/gu, replacements: ['$1心头微微一滞', '$1呼吸顿了一拍'] },
  { pattern: /嘴角(?:缓缓地?|轻轻地?)?勾勒出一(?:抹|丝)浅浅的笑意/gu, replacements: ['唇角轻扬起一抹浅笑', '嘴角微弯'] },
  { pattern: /眼眶中(?:悄然)?蒙上了一层薄薄的水雾/gu, replacements: ['眼眶微微泛红湿润', '眼里浮起一层水光'] },
  { pattern: /喉结(?:下意识地)?上下滚动了一下/gu, replacements: ['咽了口唾沫', '喉头微动'] },
  { pattern: /双手(?:紧紧地?)?攥握成了拳头/gu, replacements: ['双手攥紧成拳', '指节攥得发紧'] },
  { pattern: /胸膛随着呼吸(?:的节奏)?上下起伏着/gu, replacements: ['胸口随着呼吸微微起伏', '呼吸稍显急促'] },
  { pattern: /将视线投向了/gu, replacements: ['望向', '看向'] },
  { pattern: /目光穿过(?:桌面上方|两人之间)的空气，(?:直接)?落在/gu, replacements: ['目光径直落在', '视线定格在'] },
  { pattern: /清晰地落在(你|他|她)的视线里/gu, replacements: ['映入$1眼帘', '清晰地落进$1眼里'] },

  // Atmosphere & metaphor AI clichés
  { pattern: /眼神里透着三分冷淡[，、]?七分漫不经心/gu, replacements: ['神色透着几分淡然与随意', '目光显得颇为从容'] },
  { pattern: /像(?:一枚|一颗)小石子(?:被)?投进了平静的湖面，在(他|她)心中激起了层层涟漪/gu, replacements: ['在$1心底轻轻漾开一丝波澜', '悄然触动了$1的心弦'] },
  { pattern: /混杂着雪松(?:与|和)薄荷的双重气息/gu, replacements: ['带着清爽微凉的气息', '透着清冽的草木气味'] },
  { pattern: /(?:在这一刻|在这一瞬间)，时间仿佛(?:都)?静止了(?:一般)?/gu, replacements: ['刹那间四周万籁俱寂', '一时间空气仿佛凝住了'] },
  { pattern: /仿佛生怕(?:是)?惊扰了这份宁静一般/gu, replacements: ['生怕惊破此刻的安静', '动作放得很轻'] },
  { pattern: /(?:一阵|一股)难以用言语(?:来)?形容的疲惫感/gu, replacements: ['一阵沉甸甸的倦意', '难言的疲惫'] },
  { pattern: /(?:泛着|带着)金属所特有的冰冷光泽/gu, replacements: ['泛着冷冽的金属微光', '透出冷硬的金属色泽'] },
  { pattern: /在半空之中划出了一道弧线/gu, replacements: ['在半空划出一道利落弧线', '腾空掠出一段弧影'] },
  { pattern: /像是松了一口气般/gu, replacements: ['暗自松了口气', '神情缓和下来'] },

  // Translationese & robotic phrasing
  { pattern: /表现出了一种高度戒备的心理状态/gu, replacements: ['神情高度戒备', '浑身紧绷戒备'] },
  { pattern: /陷入了一种自我否定的心理循环之中/gu, replacements: ['一时陷入自我怀疑', '心头泛起深深的懊恼'] },
  { pattern: /试图通过这种方式来引起(他|她|你)的注意/gu, replacements: ['想借此引起$1留意', '想让$1注意到自己'] },
  { pattern: /将自己的注意力重新集中到眼前的/gu, replacements: ['重新把心思放回眼前的', '收回思绪看向眼前的'] },
  { pattern: /以一种(?:极为|十分|非常)缓慢的速度/gu, replacements: ['极慢地', '慢条斯理地'] },
  { pattern: /进行了(?:一次|一番)仔细的观察/gu, replacements: ['仔细打量了一番', '认真观察片刻'] },
  { pattern: /对眼前的情况进行了(?:一番|一次)评估/gu, replacements: ['暗自估量了眼前局势', '快速打量了眼前的状况'] },
  { pattern: /做出了一个肯定的答复/gu, replacements: ['给出了肯定答复', '干脆地点头应下'] },
  { pattern: /从(他|她)的主观感受层面来说，/gu, replacements: ['在$1看来，'] },
  { pattern: /出于一种自我保护的本能反应/gu, replacements: ['出于本能的自保反应', '本能地护住自身'] },
  { pattern: /以此来表达(?:自己)?内心的感谢之情/gu, replacements: ['借此表达谢意'] },
  { pattern: /做了个简短而利落的示意手势，表示/gu, replacements: ['利落地打了个手势，示意'] },
  { pattern: /掌心隔着衣料感受到对方身体传来的温度/gu, replacements: ['掌心隔着衣料也能感到对方的体温'] },
  { pattern: /两个人之间的距离近到了呼吸可闻的地步/gu, replacements: ['两人近得几乎能听见彼此呼吸'] },
  { pattern: /两人的十指紧紧地交扣在了一起/gu, replacements: ['两人十指紧扣'] },
];

const ENDING_HOOK_RE =
  /(^|[。！？\n])(?:至于接下来的(?:故事|旅途|旅程)会如何发展[，,]?(?:就)?让我们拭目以待吧?|属于(?:他|她|你|他们|你们)的(?:故事|传奇|冒险)[，,]?才刚刚拉开序幕|至于未来会发生什么[，,]?谁又能说得准呢|一切的答案[，,]?(?:都)?将在前方等待着(?:你|他|她|他们))[。！？]?$/u;

const SOFT_REPEAT_RE =
  /(?<=[你他她手指尖唇角肩眉眼头身灯线尾耳])微微地?(?=抬|偏|蜷|翕|颤|晃|皱|动|倾|颔|扬)|轻轻地?(?:点了点头|摇了摇头|叹了口气|呼出一口气)|缓缓地?(?=抬起|转过|起身|合上|睁开)/gu;

const SOFT_ALT: Record<string, string[]> = {
  微微: ['稍稍', '略微'],
  缓缓: ['慢慢', '徐徐'],
};

const LIGHT_ACTION_ALT: Record<string, string> = {
  点了点头: '略一点头',
  摇了摇头: '轻轻摇头',
  叹了口气: '轻叹一声',
  呼出一口气: '轻吐一口气',
};

// Isolated mechanical RPG ledger sentences accidentally leaked into narrative paragraphs
const LEDGER_TOKEN_PART =
  '(?:(?:你|主角|队伍|宝可梦)?的?\\s*(?:HP|体力|生命值|活力|好感度?|亲密度?|声望|经验值|EXP|金钱|资金|钱包|所持金|余额)\\s*(?:减少|降低|扣除|恢复|回复|增加|提升|目前为|剩余|当前为|变动为|[:：=]|(?=[+-]\\d))\\s*₽?\\s*[+-]?\\d[\\d,]*(?:\\s*[/／]\\s*\\d+)?(?:\\s*(?:点|元|宝可梦币))?|(?:本轮|本回合)(?:共)?(?:消耗|花费|收入|获得)了?\\s*₽?\\s*\\d[\\d,]*(?:\\s*(?:元|宝可梦币))?)';
const NUMERIC_LEDGER_LINE_RE = new RegExp(
  `^(?:【?(?:本轮|本回合|当前|系统提示|系统|数值|结算|钱包|资金|背包)[^】\\n]{0,6}】?\\s*[:：]?\\s*)?${LEDGER_TOKEN_PART}(?:\\s*[，,、；;|·]\\s*${LEDGER_TOKEN_PART})*[。！!]?$`,
  'u',
);

const QUOTE_PAIRS: Record<string, string> = {
  '“': '”',
  '「': '」',
  '『': '』',
  '‘': '’',
  '"': '"',
  "'": "'",
  '《': '》',
  '【': '】',
};

export interface ProsePolishOptions {
  stripAiCliches?: boolean;
  stripNumericLeaks?: boolean;
}

export interface ProsePolishResult {
  text: string;
  changed: boolean;
  clicheFixes: number;
  numericLeaksRemoved: number;
}

export function polishStoryProse(rawProse: string, opts?: ProsePolishOptions): ProsePolishResult {
  const input = String(rawProse || '');
  if (!input.trim()) {
    return { text: input, changed: false, clicheFixes: 0, numericLeaksRemoved: 0 };
  }

  const doCliches = opts?.stripAiCliches !== false;
  const doLeaks = Boolean(opts?.stripNumericLeaks);
  if (!doCliches && !doLeaks) {
    return { text: input, changed: false, clicheFixes: 0, numericLeaksRemoved: 0 };
  }

  let clicheFixes = 0;
  let numericLeaksRemoved = 0;
  const ruleCounters = new Map<RegExp, number>();
  const wordCounters = new Map<string, number>();

  const polishNarrationSegment = (seg: string): string => {
    let out = seg;
    for (const rule of CLICHE_RULES) {
      out = out.replace(rule.pattern, (_full, ...groups) => {
        const count = ruleCounters.get(rule.pattern) ?? 0;
        ruleCounters.set(rule.pattern, count + 1);
        clicheFixes += 1;
        const chosen = rule.replacements[count % rule.replacements.length];
        return chosen.replace(/\$(\d+)/g, (_, idx) => String(groups[Number(idx) - 1] ?? ''));
      });
    }

    const beforeSyntax = out;
    out = out
      .replace(/(这|那)(?:并)?不是(?:什么)?别的(?:什么)?，(?:而|就|正)是/gu, '$1是')
      .replace(/又再次重新(?=开始|拿起|回到|打开)/gu, '又')
      .replace(/停顿了片刻之后/gu, '停顿片刻后')
      .replace(/(?:下意识地不由自主地|不由得下意识地)/gu, '下意识地')
      .replace(/开口出声(?:说(?:道)?|道)(?=[：，])/gu, '开口道')
      .replace(/目光所及之处所能看见的/gu, '眼前的')
      .replace(/…{3,}/gu, '……')
      .replace(/—{3,}/gu, '——');
    if (out !== beforeSyntax) clicheFixes += 1;

    // Limit filler adverbs like "下意识地 / 不自觉地 / 不由得" to at most 2 per floor
    out = out.replace(
      /(?:下意识地|不自觉地|不由得|不禁)(?=伸手|摸|碰|抬头|回头|转头|看了一眼|握紧|往后缩|眨了眨眼)/gu,
      match => {
        const cnt = wordCounters.get(match) ?? 0;
        wordCounters.set(match, cnt + 1);
        if (cnt < 2) return match;
        clicheFixes += 1;
        return '';
      },
    );

    // Rotate repeated "微微 / 缓缓 / 轻轻点了点头"
    out = out.replace(SOFT_REPEAT_RE, match => {
      const head = match.slice(0, 2);
      const cnt = wordCounters.get(head) ?? 0;
      wordCounters.set(head, cnt + 1);
      if (cnt === 0) return match;
      clicheFixes += 1;
      if (head === '轻轻') {
        const rest = match.replace(/^轻轻地?/u, '');
        return LIGHT_ACTION_ALT[rest] || match;
      }
      const alts = SOFT_ALT[head];
      return alts ? alts[(cnt - 1) % alts.length] : match;
    });

    return out;
  };

  const lines = input.split('\n');
  const outLines: string[] = [];

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    const trimmed = line.trim();

    // Preserve markdown tables, callout quotes, code fences, and headings verbatim
    if (
      !trimmed ||
      trimmed.startsWith('>') ||
      trimmed.startsWith('#') ||
      trimmed.startsWith('|') ||
      trimmed.startsWith('```')
    ) {
      outLines.push(line);
      continue;
    }

    if (doLeaks && NUMERIC_LEDGER_LINE_RE.test(trimmed)) {
      numericLeaksRemoved += 1;
      continue;
    }

    if (!doCliches) {
      outLines.push(line);
      continue;
    }

    // Split by quotes/backticks so ONLY narration outside dialogue is polished
    const tokens = line.split(/(`+|(?<![A-Za-z])'|'(?![A-Za-z])|[“”「」『』‘’"《》【】])/u);
    const quoteStack: string[] = [];
    let inCode = '';
    const rebuilt = tokens
      .map((tok, ti) => {
        if (ti % 2 === 0) {
          if (quoteStack.length > 0 || inCode) return tok;
          return polishNarrationSegment(tok);
        }
        if (tok.startsWith('`')) {
          if (inCode === tok) inCode = '';
          else if (!inCode && quoteStack.length === 0) inCode = tok;
          return tok;
        }
        if (!inCode) {
          if (quoteStack.length > 0 && quoteStack[quoteStack.length - 1] === tok) {
            quoteStack.pop();
          } else if (Object.prototype.hasOwnProperty.call(QUOTE_PAIRS, tok)) {
            quoteStack.push(QUOTE_PAIRS[tok]);
          }
        }
        return tok;
      })
      .join('');

    outLines.push(rebuilt);
  }

  // Trim cliché AI ending hooks on the final narration line
  if (doCliches && outLines.length > 0) {
    for (let i = outLines.length - 1; i >= 0; i--) {
      const t = outLines[i].trim();
      if (!t) continue;
      if (!t.startsWith('>') && !t.startsWith('#') && !/[“”「」『』]/.test(t)) {
        const trimmedEnd = outLines[i].replace(ENDING_HOOK_RE, '$1').trimEnd();
        if (trimmedEnd !== outLines[i]) {
          clicheFixes += 1;
          outLines[i] = trimmedEnd;
        }
      }
      break;
    }
  }

  const finalText = outLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return {
    text: finalText || input,
    changed: finalText !== input.trim(),
    clicheFixes,
    numericLeaksRemoved,
  };
}

const DAY_PREFIX_RE = /(?:旅途\s*)?第\s*[0-9一二三四五六七八九十百两]+\s*天|Day\s*\d+|\d{1,2}\s*月\s*\d{1,2}\s*日/giu;

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function parseChineseInt(raw: string): number {
  const s = raw.trim();
  if (/^\d+$/.test(s)) return parseInt(s, 10);
  const map: Record<string, number> = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
  if (map[s]) return map[s];
  if (s.startsWith('十') && s.length === 2 && map[s[1]]) return 10 + map[s[1]];
  if (s.endsWith('十') && s.length === 2 && map[s[0]]) return map[s[0]] * 10;
  if (s.length === 3 && s[1] === '十' && map[s[0]] && map[s[2]]) return map[s[0]] * 10 + map[s[2]];
  return 1;
}

/** Advance a calendar `M月D日` date by `daysDelta` days (non-leap standard year, starting default 4月1日) */
export function advanceCalendarDate(baseDate: string, daysDelta: number): string {
  const norm = toCalendarMonthDay(baseDate || '4月1日');
  const m = norm.match(/^(\d{1,2})月(\d{1,2})日$/);
  let month = m ? Math.max(1, Math.min(12, parseInt(m[1], 10))) : 4;
  let day = m ? Math.max(1, parseInt(m[2], 10)) : 1;
  let rem = Math.max(0, Math.round(daysDelta));
  while (rem > 0) {
    const maxD = MONTH_DAYS[month - 1] || 30;
    if (day + rem <= maxD) {
      day += rem;
      rem = 0;
    } else {
      rem -= maxD - day + 1;
      day = 1;
      month = month >= 12 ? 1 : month + 1;
    }
  }
  return `${month}月${day}日`;
}

/**
 * Compute non-negative calendar days elapsed from `prevDate` to `currDate` (e.g. "4月1日" -> "4月4日" = 3).
 * Handles year wrap-around (e.g. "12月30日" -> "1月2日" = 3). Returns 0 if dates are equal or unparseable.
 */
export function diffCalendarDays(prevDate?: string, currDate?: string): number {
  const a = toCalendarMonthDay(prevDate || '').match(/^(\d{1,2})月(\d{1,2})日$/);
  const b = toCalendarMonthDay(currDate || '').match(/^(\d{1,2})月(\d{1,2})日$/);
  if (!a || !b) return 0;
  const toDayOfYear = (m: number, d: number) => {
    let sum = 0;
    for (let i = 0; i < m - 1; i++) sum += MONTH_DAYS[i] || 30;
    return sum + d;
  };
  const da = toDayOfYear(parseInt(a[1], 10), parseInt(a[2], 10));
  const db = toDayOfYear(parseInt(b[1], 10), parseInt(b[2], 10));
  if (db >= da) return db - da;
  // Year rollover (e.g. Dec 30 -> Jan 2) only if wrap distance is reasonably small (<= 180 days)
  const wrapped = 365 - da + db;
  return wrapped <= 180 ? wrapped : 0;
}

/** Convert legacy `旅途第 N 天` / `第 N 天` / `Day N` into real calendar dates (`4月1日` = Day 1) */
export function toCalendarMonthDay(rawDate?: string): string {
  const s = String(rawDate || '').trim();
  if (!s) return '4月1日';
  const calMatch = s.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
  if (calMatch) {
    const m = Math.max(1, Math.min(12, parseInt(calMatch[1], 10)));
    const maxD = MONTH_DAYS[m - 1] || 31;
    const d = Math.max(1, Math.min(maxD, parseInt(calMatch[2], 10)));
    return `${m}月${d}日`;
  }
  const dayMatch = s.match(/(?:旅途\s*)?第\s*([0-9一二三四五六七八九十百两]+)\s*天/u) || s.match(/Day\s*(\d+)/i);
  if (dayMatch) {
    const dayNum = Math.max(1, parseChineseInt(dayMatch[1]));
    return advanceCalendarDate('4月1日', dayNum - 1);
  }
  return s;
}

/**
 * Normalizes environment date/time and region/location fields so redundant prefixes
 * like "旅途第 1 天 旅途第 2 天 12:15" or "神奥地区 · 神奥地区 · 百代市" never occur.
 */
export function normalizeEnvironmentFields<
  T extends { region: string; location: string; date: string; time: string; weather?: string },
>(env: T): T {
  let region = String(env.region || '').trim();
  let location = String(env.location || '').trim();
  let date = String(env.date || '').trim();
  let time = String(env.time || '').trim();

  // 1. Deduplicate repeated region prefix inside location (e.g. "神奥地区 · 神奥地区 · 百代市")
  if (region && location) {
    const regionShort = region.replace(/地区$/u, '').trim();
    const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const prefixRe = new RegExp(
      `^(?:${esc(region)}${regionShort && regionShort !== region ? `|${esc(regionShort)}(?:地区)?` : ''})\\s*[·•\\-—/\\s]+`,
      'u',
    );
    while (prefixRe.test(location)) {
      const stripped = location.replace(prefixRe, '').trim();
      if (!stripped || stripped === location) break;
      location = stripped;
    }
  }

  // 2. If `time` embeds a date token (e.g. "旅途第 2 天 12:15"), promote the latest date to `date` and strip it from `time`
  const timeDateMatches = time.match(DAY_PREFIX_RE);
  if (timeDateMatches && timeDateMatches.length > 0) {
    const latestFromTime = timeDateMatches[timeDateMatches.length - 1].replace(/\s+/g, ' ').trim();
    if (latestFromTime) {
      date = latestFromTime;
    }
    time = time
      .replace(DAY_PREFIX_RE, ' ')
      .replace(/^[\s·•\-—,/，、:：]+/, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  // 3. Deduplicate repeated date tokens inside `date` itself (e.g. "旅途第 1 天 旅途第 2 天")
  const dateMatches = date.match(DAY_PREFIX_RE);
  if (dateMatches && dateMatches.length > 1) {
    date = dateMatches[dateMatches.length - 1].replace(/\s+/g, ' ').trim();
  }

  // 4. If `time` still begins with exact `date`, strip it
  if (date && time && time.startsWith(date)) {
    time = time
      .slice(date.length)
      .replace(/^[\s·•\-—,/，、]+/, '')
      .trim();
  }

  // 5. Upgrade legacy "旅途第 N 天" / "Day N" into authentic calendar dates ("4月N日")
  if (date) {
    date = toCalendarMonthDay(date);
  }

  return {
    ...env,
    region,
    location,
    date,
    time,
  };
}

export function formatEnvDateTimeDisplay(date?: string, time?: string): string {
  const norm = normalizeEnvironmentFields({
    region: '',
    location: '',
    date: date || '',
    time: time || '',
  });
  return [norm.date, norm.time].filter(Boolean).join(' ').trim();
}

export function formatEnvRegionLocationDisplay(region?: string, location?: string): string {
  const norm = normalizeEnvironmentFields({
    region: region || '',
    location: location || '',
    date: '',
    time: '',
  });
  if (norm.region && norm.location) return `${norm.region} · ${norm.location}`;
  return norm.location || norm.region || '未知地点';
}
