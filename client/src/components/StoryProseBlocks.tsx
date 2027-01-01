import React, { memo, useState } from 'react';
import type { SpriteFramingOverride } from '@shared/types';
import { useAppStore } from '../store';
import { PokemonSprite } from './PokemonSprite';
import {
  extractDialogueSegmentsFromLine,
  type DialogueParseContext,
  type DialogueSegment,
  type ResolvedSpeakerAvatar,
  type SpeakerRegistry,
} from '../utils/speakerAvatars';

export type CalloutCategory =
  | 'check'
  | 'settlement'
  | 'contest'
  | 'notice'
  | 'battle'
  | 'care'
  | 'quote';

export type ProseBlock =
  | {
      kind: 'callout';
      rawText: string;
      title?: string;
      category: CalloutCategory;
      lines: string[];
    }
  | { kind: 'heading'; rawText: string; level: 1 | 2 | 3; text: string }
  | { kind: 'hr'; rawText: string }
  | { kind: 'table'; rawText: string; headers: string[]; rows: string[][] }
  | { kind: 'code'; rawText: string; lang: string; content: string }
  | { kind: 'list'; rawText: string; ordered: boolean; items: string[] }
  | { kind: 'paragraph'; rawText: string; lines: string[] };

const HEADER_TITLE_RE =
  /^\s*(?:\*{1,2})?(?:【([^】]{2,48})】|\[([^\]]{2,48})\])(?:\*{1,2})?\s*$/;

const STANDALONE_CARD_HEAD_RE =
  /^\s*(?:\*{1,2})?(?:【(?:🎯|📈|📊|📢|📌|📜|🎀|🏆|🎤|⚔️|🔥|✨|🎲|🍳|🥚|💡|⚠️)|\[(?:🎀|🎯|📈|📢|⚔️|🎲|🏆))/;

function detectCalloutCategory(title: string, bodyText: string): CalloutCategory {
  const sample = `${title} ${bodyText.slice(0, 160)}`;
  if (/华丽大赛|演出|赛事|竞速|锦标赛|🎀|🏆|🎤/.test(sample)) return 'contest';
  if (/特训|结算|升级|EXP|个体值|领悟新招式|📈|📊/.test(sample)) return 'settlement';
  if (/判定|检定|掷骰|阈值|🎯|🎲/.test(sample)) return 'check';
  if (/公告|委托|支线|机遇|教学狂|系统|提醒|📢|📌|📜/.test(sample)) return 'notice';
  if (/宝芬|料理|孵化|培育|亲密|🍳|🥚/.test(sample)) return 'care';
  if (/战斗|气场|羁绊|觉醒|进化|危机|⚔️|🔥|✨/.test(sample)) return 'battle';
  return 'quote';
}

function getCategoryMeta(category: CalloutCategory): { icon: string; fallbackTitle: string } {
  switch (category) {
    case 'check':
      return { icon: '🎯', fallbackTitle: '判定与检定' };
    case 'settlement':
      return { icon: '📈', fallbackTitle: '结算报告' };
    case 'contest':
      return { icon: '🎀', fallbackTitle: '赛事 / 演出面板' };
    case 'notice':
      return { icon: '📢', fallbackTitle: '情境提醒' };
    case 'battle':
      return { icon: '⚔️', fallbackTitle: '战况与觉醒' };
    case 'care':
      return { icon: '🍳', fallbackTitle: '培育与料理' };
    default:
      return { icon: '💬', fallbackTitle: '' };
  }
}

function stripLeadingQuote(line: string): { content: string; nested: boolean } {
  const m = line.match(/^\s*(>+)\s?(.*)$/);
  if (!m) return { content: line, nested: false };
  return { content: m[2], nested: m[1].length >= 2 };
}

/**
 * Gently rescues single-line collapsed Card blockquote text (e.g. from older models or
 * prose that lost newlines before `> ` or `>>` separators) without disturbing normal prose.
 */
function rescueCollapsedQuoteLines(raw: string): string {
  return raw
    .split('\n')
    .map(line => {
      const trimmed = line.trim();
      const looksLikeCardQuote =
        /^>/.test(trimmed) ||
        (/^(?:\*\*)?【/.test(trimmed) && /\s+>{1,2}\s*/.test(trimmed));
      if (!looksLikeCardQuote) return line;
      // Split inline ` > ` / ` >> ` boundaries when followed by common structured tokens (also tolerate missing space after `>`)
      let fixed = line.replace(/\s+>>\s*(?=(?:\*\*)?【|\[|-\s|\d+\.\s|[^\s>])/g, '\n\n> ');
      fixed = fixed.replace(
        /\s+>\s*(?=(?:-\s|\*\s|\d+\.\s|\*\*|【|\[|检定轴|判定阈值|掷骰结果|总公式|场地|轮制|我方|热门|规则|目标|奖励|提示|说明))/g,
        '\n> ',
      );
      return fixed;
    })
    .join('\n');
}

function extractTitleAndLines(rawLines: string[], isStandaloneBracket: boolean): {
  title?: string;
  bodyLines: string[];
} {
  const cleaned = [...rawLines];
  while (cleaned.length > 0 && !cleaned[0].trim()) cleaned.shift();
  while (cleaned.length > 0 && !cleaned[cleaned.length - 1].trim()) cleaned.pop();
  if (cleaned.length === 0) return { bodyLines: [] };

  const first = cleaned[0].trim();
  const titleMatch = first.match(HEADER_TITLE_RE);
  if (titleMatch) {
    return {
      title: (titleMatch[1] || titleMatch[2] || '').trim(),
      bodyLines: cleaned.slice(1),
    };
  }
  if (isStandaloneBracket) {
    const inlineHead = first.match(/^(?:\*{1,2})?(?:【([^】]{2,48})】|\[([^\]]{2,48})\])(?:\*{1,2})?\s*[:：]?\s*(.*)$/);
    if (inlineHead) {
      const title = (inlineHead[1] || inlineHead[2] || '').trim();
      const rest = (inlineHead[3] || '').trim();
      const bodyLines = rest ? [rest, ...cleaned.slice(1)] : cleaned.slice(1);
      return { title, bodyLines };
    }
  }
  return { bodyLines: cleaned };
}

function pushQuoteCallouts(out: ProseBlock[], rawGroupLines: string[]) {
  const segments: string[][] = [];
  let cur: string[] = [];

  for (let i = 0; i < rawGroupLines.length; i++) {
    const rawLine = rawGroupLines[i];
    const isDoubleQuoteSep = /^\s*>>\s*$/.test(rawLine);
    const stripped = stripLeadingQuote(rawLine).content;
    const isBlank = !stripped.trim();

    if (isDoubleQuoteSep) {
      if (cur.length > 0) {
        segments.push(cur);
        cur = [];
      }
      continue;
    }

    // Auto-split stacked callouts when a blank quote line (or directly a new bracket title after content) precedes a new header
    const looksLikeNewHeader = HEADER_TITLE_RE.test(stripped.trim()) && /【|\[/.test(stripped);
    if (looksLikeNewHeader && cur.some(l => stripLeadingQuote(l).content.trim().length > 0)) {
      segments.push(cur);
      cur = [rawLine];
      continue;
    }

    if (isBlank) {
      // Peek ahead: if next non-blank line is a bracketed header, split into sibling callout card
      let j = i + 1;
      while (j < rawGroupLines.length && !stripLeadingQuote(rawGroupLines[j]).content.trim()) j++;
      if (j < rawGroupLines.length) {
        const nextStripped = stripLeadingQuote(rawGroupLines[j]).content.trim();
        if (HEADER_TITLE_RE.test(nextStripped) || STANDALONE_CARD_HEAD_RE.test(nextStripped)) {
          if (cur.length > 0) {
            segments.push(cur);
            cur = [];
          }
          continue;
        }
      }
    }
    cur.push(rawLine);
  }
  if (cur.length > 0) segments.push(cur);

  for (const seg of segments) {
    const contentLines = seg.map(l => {
      const s = stripLeadingQuote(l);
      return s.nested && s.content.trim() ? `> ${s.content.trim()}` : s.content;
    });
    const { title, bodyLines } = extractTitleAndLines(contentLines, true);
    const nonEmptyBody = bodyLines.filter(l => l.trim().length > 0);
    if (!title && nonEmptyBody.length === 0) continue;
    const category = detectCalloutCategory(title || '', nonEmptyBody.join(' '));
    out.push({
      kind: 'callout',
      rawText: seg.join('\n'),
      title,
      category,
      lines: bodyLines,
    });
  }
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map(cell => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const t = line.trim();
  return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(t);
}

/**
 * Splits story prose into ordered semantic Card & Markdown blocks.
 * Each block retains `rawText` so inline illustration anchoring continues working accurately.
 */
export function splitProseToLogicalBlocks(prose: string): ProseBlock[] {
  const normalized = rescueCollapsedQuoteLines(String(prose || '').replace(/\r\n/g, '\n').trim());
  if (!normalized) return [];

  const lines = normalized.split('\n');
  const blocks: ProseBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // 1. Fenced code block ```...```
    const fenceMatch = trimmed.match(/^```([\w-]*)\s*$/);
    if (fenceMatch) {
      const lang = fenceMatch[1] || '';
      const rawBuf = [line];
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i].trim())) {
        rawBuf.push(lines[i]);
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) {
        rawBuf.push(lines[i]);
        i++;
      }
      blocks.push({
        kind: 'code',
        rawText: rawBuf.join('\n'),
        lang,
        content: codeLines.join('\n'),
      });
      continue;
    }

    // 2. Horizontal rule --- / *** / ___
    if (/^(?:[-*_]\s*){3,}$/.test(trimmed)) {
      blocks.push({ kind: 'hr', rawText: line });
      i++;
      continue;
    }

    // 3. Heading # / ## / ###
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      blocks.push({
        kind: 'heading',
        rawText: line,
        level,
        text: headingMatch[2].trim(),
      });
      i++;
      continue;
    }

    // 4. Markdown blockquote group (> ...)
    if (/^\s*>/.test(line)) {
      const qLines: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) {
        qLines.push(lines[i]);
        i++;
      }
      pushQuoteCallouts(blocks, qLines);
      continue;
    }

    // 5. Standalone Card bracket-header block (even if model forgot leading `>`)
    if (STANDALONE_CARD_HEAD_RE.test(trimmed)) {
      const cardLines: string[] = [line];
      i++;
      while (i < lines.length && lines[i].trim() !== '' && !STANDALONE_CARD_HEAD_RE.test(lines[i].trim()) && !/^\s*>/.test(lines[i])) {
        cardLines.push(lines[i]);
        i++;
      }
      if (cardLines.length >= 2 || /判定|结算|检定|阈值|EXP|奖励|招式/.test(cardLines[0])) {
        const { title, bodyLines } = extractTitleAndLines(cardLines, true);
        const category = detectCalloutCategory(title || '', bodyLines.join(' '));
        blocks.push({
          kind: 'callout',
          rawText: cardLines.join('\n'),
          title,
          category,
          lines: bodyLines,
        });
        continue;
      }
      blocks.push({
        kind: 'paragraph',
        rawText: cardLines.join('\n'),
        lines: cardLines,
      });
      continue;
    }

    // 6. Markdown pipe table
    if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const rawBuf = [line, lines[i + 1]];
      const headers = splitTableRow(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().includes('|')) {
        rawBuf.push(lines[i]);
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      blocks.push({
        kind: 'table',
        rawText: rawBuf.join('\n'),
        headers,
        rows,
      });
      continue;
    }

    // 7. Unordered / ordered list
    const isUl = /^\s*[-*•]\s+/.test(line);
    const isOl = /^\s*\d+\.\s+/.test(line);
    if (isUl || isOl) {
      const rawBuf: string[] = [];
      const items: string[] = [];
      while (i < lines.length) {
        const curLine = lines[i];
        const curTrim = curLine.trim();
        if (!curTrim) break;
        const m = isUl ? curLine.match(/^\s*[-*•]\s+(.*)$/) : curLine.match(/^\s*\d+\.\s+(.*)$/);
        if (!m) break;
        rawBuf.push(curLine);
        items.push(m[1].trim());
        i++;
      }
      blocks.push({
        kind: 'list',
        rawText: rawBuf.join('\n'),
        ordered: !isUl,
        items,
      });
      continue;
    }

    // 8. Regular paragraph (accumulate consecutive non-empty plain lines)
    const pLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (
        !curTrim ||
        /^\s*>/.test(cur) ||
        /^```/.test(curTrim) ||
        /^#{1,3}\s+/.test(curTrim) ||
        /^(?:[-*_]\s*){3,}$/.test(curTrim) ||
        /^\s*[-*•]\s+/.test(cur) ||
        /^\s*\d+\.\s+/.test(cur) ||
        STANDALONE_CARD_HEAD_RE.test(curTrim) ||
        (cur.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      pLines.push(curTrim);
      i++;
    }
    if (pLines.length > 0) {
      blocks.push({
        kind: 'paragraph',
        rawText: pLines.join('\n'),
        lines: pLines,
      });
    }
  }

  return blocks;
}

function getBoldHighlightClass(innerText: string): string | undefined {
  if (/大失败|检定失败|判定失败|特训失败|失败/.test(innerText)) return 'story-hl-fail';
  if (/大成功|检定成功|判定成功|特训检定成功|特训成功|成功/.test(innerText)) return 'story-hl-success';
  if (/升至\s*Lv\.?|连升|突破极限|领悟新招式|觉醒|进化/.test(innerText)) return 'story-hl-gold';
  return undefined;
}

const DICE_GLYPH_RE = /([①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳㉑㉒㉓㉔])/g;

function renderDiceGlyphs(text: string, keyPrefix: string): React.ReactNode {
  const parts = text.split(DICE_GLYPH_RE);
  if (parts.length === 1) return text;
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <span key={`${keyPrefix}_d${idx}`} className="story-dice-glyph">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

const INLINE_TOKEN_RE = /(`[^`\n]+`|\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|\*[^*\n]+\*)/g;

/**
 * Pure React inline Markdown renderer (zero dangerouslySetInnerHTML, XSS-safe).
 */
export function renderInlineMarkdown(text: string, keyPrefix = 'il'): React.ReactNode {
  if (!text) return null;
  const parts = text.split(INLINE_TOKEN_RE);
  if (parts.length === 1) return renderDiceGlyphs(text, keyPrefix);

  return parts.map((part, idx) => {
    if (!part) return null;
    const k = `${keyPrefix}_${idx}`;
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code key={k} className="story-inline-code">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (
      ((part.startsWith('**') && part.endsWith('**')) || (part.startsWith('__') && part.endsWith('__'))) &&
      part.length >= 4
    ) {
      const inner = part.slice(2, -2);
      const hlClass = getBoldHighlightClass(inner);
      return (
        <strong key={k} className={hlClass}>
          {renderDiceGlyphs(inner, k)}
        </strong>
      );
    }
    if (part.startsWith('~~') && part.endsWith('~~') && part.length >= 4) {
      return <del key={k}>{renderDiceGlyphs(part.slice(2, -2), k)}</del>;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length >= 2) {
      return <em key={k}>{renderDiceGlyphs(part.slice(1, -1), k)}</em>;
    }
    return <React.Fragment key={k}>{renderDiceGlyphs(part, k)}</React.Fragment>;
  });
}

function renderCalloutLine(rawLine: string, idx: number): React.ReactNode {
  const trimmed = rawLine.trim();
  if (!trimmed) return <div key={idx} className="story-callout-spacer" />;

  // Nested quote note
  if (/^>\s*/.test(trimmed)) {
    const inner = trimmed.replace(/^>\s*/, '');
    return (
      <div key={idx} className="story-callout-subnote">
        {renderInlineMarkdown(inner, `co_sn_${idx}`)}
      </div>
    );
  }

  // Bullet / numbered list item inside callout
  const bulletMatch = trimmed.match(/^(?:[-*•]|(\d+)\.)\s+(.*)$/);
  if (bulletMatch) {
    const body = bulletMatch[2].trim();
    const isNum = Boolean(bulletMatch[1]);
    return (
      <div key={idx} className="story-callout-item">
        <span className="story-callout-bullet">{isNum ? `${bulletMatch[1]}.` : '▪'}</span>
        <div className="story-callout-item-body">{renderInlineMarkdown(body, `co_it_${idx}`)}</div>
      </div>
    );
  }

  // Key: Value line (e.g. "检定轴：..." or "判定阈值：82 | 掷骰结果：...")
  const kvMatch = trimmed.match(/^((?:\*\*)?[^:：|]{1,16}(?:\*\*)?)([:：])\s*(.+)$/);
  if (kvMatch) {
    const rawLabel = kvMatch[1].replace(/\*\*/g, '').trim();
    const rest = kvMatch[3].trim();
    const looksLikeKv = rawLabel.length <= 12 && !/[。！？!?]/.test(rawLabel);
    if (looksLikeKv) {
      return (
        <div key={idx} className="story-callout-line">
          <span className="story-kv-label">{rawLabel}</span>
          <span className="story-kv-sep">：</span>
          <span className="story-kv-val">{renderInlineMarkdown(rest, `co_kv_${idx}`)}</span>
        </div>
      );
    }
  }

  return (
    <div key={idx} className="story-callout-line">
      {renderInlineMarkdown(trimmed, `co_ln_${idx}`)}
    </div>
  );
}

/**
 * Precomputes cross-paragraph dialogue segments across an entire story floor so that
 * a colon-ending narration paragraph ("...一阵少女惊呼声传了过来：") smoothly attributes
 * the following standalone quoted speech line ("哇啊——...").
 */
export function precomputeFloorDialogueSegments(
  blocks: ProseBlock[],
  registry: SpeakerRegistry,
): Map<number, DialogueSegment[]> {
  const result = new Map<number, DialogueSegment[]>();
  // Flatten all paragraph lines with block indices so standalone anime-storyboard quotes can
  // inspect both the immediately preceding and immediately following narration beats.
  type FlatItem = { blockIdx: number; text: string; isBoundary?: boolean };
  const flat: FlatItem[] = [];
  blocks.forEach((blk, idx) => {
    if (blk.kind === 'paragraph') {
      for (const line of blk.lines) {
        if (line.trim()) flat.push({ blockIdx: idx, text: line });
      }
    } else if (blk.kind === 'heading' || blk.kind === 'hr') {
      flat.push({ blockIdx: idx, text: '', isBoundary: true });
    }
  });

  const isStandaloneQuoteText = (t: string): boolean => {
    const s = t.trim();
    return /^[“「『"].+[”」』"]$/.test(s);
  };

  const ctx: DialogueParseContext = { pendingSpeaker: null, lastSpeaker: null };
  for (let i = 0; i < flat.length; i++) {
    const item = flat[i];
    if (item.isBoundary) {
      ctx.pendingSpeaker = null;
      continue;
    }
    // Find nearest preceding & following non-boundary lines (skipping another standalone quote only for prev/next narration check)
    let prevNarration: string | undefined;
    for (let p = i - 1; p >= 0; p--) {
      if (flat[p].isBoundary) break;
      if (!isStandaloneQuoteText(flat[p].text)) {
        prevNarration = flat[p].text;
        break;
      }
      // Don't reach past more than 1 adjacent quote
      if (i - p >= 2) break;
    }
    let nextNarration: string | undefined;
    for (let n = i + 1; n < flat.length; n++) {
      if (flat[n].isBoundary) break;
      if (!isStandaloneQuoteText(flat[n].text)) {
        nextNarration = flat[n].text;
        break;
      }
      if (n - i >= 2) break;
    }

    ctx.prevNarrationLine = prevNarration;
    ctx.nextNarrationLine = nextNarration;
    const segs = extractDialogueSegmentsFromLine(item.text, registry, ctx);
    const existing = result.get(item.blockIdx) || [];
    existing.push(...segs);
    result.set(item.blockIdx, existing);
  }
  return result;
}

const croppedHeadCache = new Map<string, string>();
const headCropBlockedHosts = new Set<string>();

function tryAutoCropHeadFromImage(img: HTMLImageElement, cacheKey: string): string | null {
  try {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) return null;
    const ratio = h / w;
    // Tall full-body anime illustrations (e.g. 500x1200 or 832x1216): focus tightly on upper head & face!
    let zoom = 1.0;
    let focusY = 0.25;
    if (ratio >= 2.0) {
      zoom = 1.65;
      focusY = 0.11;
    } else if (ratio >= 1.55) {
      zoom = 1.6;
      focusY = 0.14;
    } else if (ratio >= 1.2) {
      zoom = 1.42;
      focusY = 0.18;
    } else {
      return null;
    }
    const baseSide = Math.min(w, h);
    const cropSide = Math.max(40, baseSide / zoom);
    const sx = Math.max(0, Math.min(w - cropSide, w * 0.5 - cropSide / 2));
    const sy = Math.max(0, Math.min(h - cropSide, h * focusY - cropSide * 0.42));
    const target = 160;
    const canvas = document.createElement('canvas');
    canvas.width = target;
    canvas.height = target;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, cropSide, cropSide, 0, 0, target, target);
    const out = canvas.toDataURL('image/webp', 0.88);
    croppedHeadCache.set(cacheKey, out);
    return out;
  } catch {
    return null;
  }
}

export const SpeakerAvatarBadge: React.FC<{
  avatar: ResolvedSpeakerAvatar;
  isPixelSprite?: boolean;
  size?: number;
  onClick?: () => void;
  /** Live preview framing override used by NpcAvatarModal while dragging/zooming */
  framingOverridePreview?: SpriteFramingOverride | null;
}> = ({ avatar, isPixelSprite, size, onClick, framingOverridePreview }) => {
  const savedNpcFraming = useAppStore(s => {
    const map = s.config.npcAvatarFramingOverrides;
    if (!map) return undefined;
    const key = (avatar.name || '').trim();
    return key ? map[key] : undefined;
  });
  const activeNpcFraming = framingOverridePreview !== undefined ? framingOverridePreview : savedNpcFraming;

  const allUrls = React.useMemo(
    () => [avatar.imageUrl, ...(avatar.fallbackUrls || [])].filter((u): u is string => Boolean(u)),
    [avatar.imageUrl, avatar.fallbackUrls],
  );
  const [urlIdx, setUrlIdx] = useState(0);
  const [imgFailed, setImgFailed] = useState(false);
  const activeUrl = allUrls[urlIdx] || '';

  const activeHost = React.useMemo(() => {
    try {
      if (!activeUrl || activeUrl.startsWith('data:') || activeUrl.startsWith('/')) return '';
      return new URL(activeUrl).host;
    } catch {
      return '';
    }
  }, [activeUrl]);

  const [useCors, setUseCors] = useState<boolean>(() => !activeHost || !headCropBlockedHosts.has(activeHost));
  const [croppedDataUrl, setCroppedDataUrl] = useState<string | null>(() =>
    activeUrl ? croppedHeadCache.get(activeUrl) || null : null,
  );

  React.useEffect(() => {
    setUrlIdx(0);
    setImgFailed(false);
  }, [avatar.imageUrl, avatar.name]);

  React.useEffect(() => {
    setUseCors(!activeHost || !headCropBlockedHosts.has(activeHost));
    setCroppedDataUrl(activeUrl ? croppedHeadCache.get(activeUrl) || null : null);
  }, [activeUrl, activeHost]);

  const clickableCls = onClick ? 'is-clickable' : '';
  const sizeStyle: React.CSSProperties | undefined = size
    ? { width: size, height: size, borderColor: avatar.accentColor }
    : { borderColor: avatar.accentColor };
  const titleText = onClick
    ? `${avatar.name}（${avatar.roleTag}）· 点击上传或更换自定义头像`
    : `${avatar.name}（${avatar.roleTag}）`;

  if (avatar.kind === 'pokemon' && avatar.speciesId) {
    return (
      <div
        className={`story-dialogue-avatar is-pokemon ${clickableCls}`}
        style={sizeStyle}
        title={titleText}
        onClick={onClick}
      >
        <PokemonSprite
          speciesId={avatar.speciesId}
          num={avatar.speciesNum || 25}
          shiny={avatar.shiny}
          pixel={Boolean(isPixelSprite)}
          size={size ? Math.max(24, size - 4) : 42}
        />
        {onClick && <span className="story-avatar-edit-dot">✎</span>}
      </div>
    );
  }

  if ((avatar.kind === 'trainer_sprite' || avatar.kind === 'custom_image') && activeUrl && !imgFailed) {
    const isShowdownFallback = activeUrl.includes('pokemonshowdown.com');
    const hasManualFraming = Boolean(activeNpcFraming);
    const useCropped = !hasManualFraming && Boolean(croppedDataUrl);
    const isUncroppedTall = Boolean(!hasManualFraming && avatar.isTallPortrait && !isShowdownFallback && !croppedDataUrl);
    const manualZoom = activeNpcFraming?.zoom ?? 1;
    const manualX = activeNpcFraming?.offsetX ?? 0;
    const manualY = activeNpcFraming?.offsetY ?? 0;
    const imgStyle: React.CSSProperties = hasManualFraming
      ? {
          width: '100%',
          height: '100%',
          objectFit: avatar.isTallPortrait && !isShowdownFallback ? 'contain' : isShowdownFallback ? 'contain' : 'cover',
          objectPosition: '50% 50%',
          transform: `scale(${manualZoom}) translate(${manualX}%, ${manualY}%)`,
          transformOrigin: 'center center',
          userSelect: 'none',
          pointerEvents: 'none',
        }
      : isUncroppedTall
        ? {
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: '50% 8%',
            transform: 'scale(1.65)',
            transformOrigin: '50% 10%',
          }
        : {
            width: '100%',
            height: '100%',
            objectFit: isShowdownFallback ? 'contain' : 'cover',
          };
    return (
      <div
        className={`story-dialogue-avatar ${isShowdownFallback || avatar.kind === 'trainer_sprite' ? 'is-trainer-sprite' : 'is-custom-img'} ${clickableCls}`}
        style={{ ...sizeStyle, overflow: 'hidden' }}
        title={titleText}
        onClick={onClick}
      >
        <img
          src={useCropped ? croppedDataUrl! : activeUrl}
          alt={avatar.name}
          draggable={false}
          crossOrigin={!hasManualFraming && avatar.isTallPortrait && !croppedDataUrl && useCors && !activeUrl.startsWith('data:') ? 'anonymous' : undefined}
          loading="lazy"
          style={imgStyle}
          onLoad={e => {
            if (!hasManualFraming && avatar.isTallPortrait && !isShowdownFallback && !croppedDataUrl) {
              const cropped = tryAutoCropHeadFromImage(e.currentTarget, activeUrl);
              if (cropped) setCroppedDataUrl(cropped);
            }
          }}
          onError={() => {
            if (useCors && activeHost && !activeUrl.startsWith('data:') && !croppedDataUrl) {
              headCropBlockedHosts.add(activeHost);
              setUseCors(false);
              return;
            }
            if (urlIdx + 1 < allUrls.length) {
              setUrlIdx(u => u + 1);
            } else {
              setImgFailed(true);
            }
          }}
        />
        {onClick && <span className="story-avatar-edit-dot">✎</span>}
      </div>
    );
  }

  return (
    <div
      className={`story-dialogue-avatar is-monogram ${clickableCls}`}
      style={{
        ...(size ? { width: size, height: size, fontSize: Math.max(12, Math.round(size * 0.38)) } : {}),
        background: `linear-gradient(135deg, ${avatar.accentColor}, color-mix(in srgb, ${avatar.accentColor} 68%, #0f172a))`,
        borderColor: avatar.accentColor,
      }}
      title={titleText}
      onClick={onClick}
    >
      <span>{avatar.monogram}</span>
      {onClick && <span className="story-avatar-edit-dot">✎</span>}
    </div>
  );
};

export const StoryProseBlockView = memo<{
  block: ProseBlock;
  speakerRegistry?: SpeakerRegistry;
  dialogueSegments?: DialogueSegment[];
  enableDialogueCards?: boolean;
  isPixelSprite?: boolean;
  onClickSpeakerAvatar?: (speakerName: string) => void;
}>(({ block, speakerRegistry, dialogueSegments, enableDialogueCards = false, isPixelSprite = false, onClickSpeakerAvatar }) => {
  switch (block.kind) {
    case 'callout': {
      const meta = getCategoryMeta(block.category);
      const displayTitle = block.title || meta.fallbackTitle;
      const showHeaderIcon = displayTitle && !/^(?:🎯|📈|📊|📢|📌|📜|🎀|🏆|🎤|⚔️|🔥|✨|🎲|🍳|🥚|💬)/.test(displayTitle);
      return (
        <div className={`story-callout cat-${block.category}`}>
          {displayTitle && (
            <div className="story-callout-header">
              {showHeaderIcon && <span className="story-callout-icon">{meta.icon}</span>}
              <span>{renderInlineMarkdown(displayTitle, 'co_hd')}</span>
            </div>
          )}
          <div className="story-callout-body">
            {block.lines.map((line, idx) => renderCalloutLine(line, idx))}
          </div>
        </div>
      );
    }
    case 'heading': {
      const Tag = block.level === 1 ? 'h3' : block.level === 2 ? 'h4' : 'h5';
      return (
        <Tag className={`story-md-heading lvl-${block.level}`}>
          {renderInlineMarkdown(block.text, 'hd')}
        </Tag>
      );
    }
    case 'hr':
      return <hr className="story-md-hr" />;
    case 'table':
      return (
        <div className="story-table-wrap">
          <table className="story-md-table">
            <thead>
              <tr>
                {block.headers.map((h, i) => (
                  <th key={i}>{renderInlineMarkdown(h, `th_${i}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx}>{renderInlineMarkdown(cell, `td_${rIdx}_${cIdx}`)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'code':
      return (
        <pre className="story-code-block">
          <code>{block.content}</code>
        </pre>
      );
    case 'list': {
      const ListTag = block.ordered ? 'ol' : 'ul';
      return (
        <ListTag className="story-md-list">
          {block.items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item, `li_${idx}`)}</li>
          ))}
        </ListTag>
      );
    }
    case 'paragraph':
    default: {
      if (enableDialogueCards && (dialogueSegments || speakerRegistry)) {
        const allSegments =
          dialogueSegments ||
          block.lines.flatMap(line => extractDialogueSegmentsFromLine(line, speakerRegistry!));
        const hasDialogue = allSegments.some(s => s.kind === 'dialogue');
        if (hasDialogue) {
          return (
            <div className="story-md-paragraph-flow">
              {allSegments.map((seg, idx) => {
                if (seg.kind === 'dialogue' && seg.speaker) {
                  const spk = seg.speaker;
                  return (
                    <div
                      key={idx}
                      className={`story-dialogue-card ${spk.kind === 'pokemon' ? 'is-pokemon-speaker' : ''}`}
                      style={{ '--speaker-accent': spk.accentColor } as React.CSSProperties}
                    >
                      <SpeakerAvatarBadge
                        avatar={spk}
                        isPixelSprite={isPixelSprite}
                        onClick={
                          onClickSpeakerAvatar
                            ? () => onClickSpeakerAvatar(spk.name === '角色台词' ? '' : spk.name)
                            : undefined
                        }
                      />
                      <div className="story-dialogue-body">
                        <div className="story-dialogue-meta">
                          <span className="story-dialogue-name">{spk.name}</span>
                          {spk.roleTag && (
                            <span className="story-dialogue-role">{spk.roleTag}</span>
                          )}
                          {seg.actionNote && (
                            <span className="story-dialogue-action">· {renderInlineMarkdown(seg.actionNote, `da_${idx}`)}</span>
                          )}
                        </div>
                        <div className="story-dialogue-speech">
                          {seg.quoteOpen || '“'}
                          {renderInlineMarkdown(seg.speech || seg.text, `ds_${idx}`)}
                          {seg.quoteClose || '”'}
                        </div>
                      </div>
                    </div>
                  );
                }
                return (
                  <p key={idx} className="story-md-paragraph">
                    {renderInlineMarkdown(seg.text, `dn_${idx}`)}
                  </p>
                );
              })}
            </div>
          );
        }
      }
      const stripFixedDialoguePrefixWhenDisabled = (rawLine: string): string => {
        const m = rawLine.match(
          /^(?:\*{1,2})?(?:【([^】｜|]{1,20})(?:[｜|]([^】]{1,24}))?】|\[([^\]｜|]{1,20})(?:[｜|]([^\]]{1,24}))?\])(?:\*{1,2})?\s*[:：]\s*([“「『"][\s\S]*)$/,
        );
        if (!m) return rawLine;
        return m[5];
      };
      return (
        <p className="story-md-paragraph">
          {block.lines.map((line, idx) => (
            <React.Fragment key={idx}>
              {idx > 0 && <br />}
              {renderInlineMarkdown(stripFixedDialoguePrefixWhenDisabled(line), `p_${idx}`)}
            </React.Fragment>
          ))}
        </p>
      );
    }
  }
});
