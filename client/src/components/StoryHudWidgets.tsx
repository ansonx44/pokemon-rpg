import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Heart,
  Sparkles,
  Star,
  BookOpen,
  Eye,
  EyeOff,
  CheckCircle2,
  Compass,
  Send,
  CornerDownLeft,
  Flame,
  Lock,
  MapPin,
  MessageCircleHeart,
  Save,
} from 'lucide-react';
import type { GameSave, PokemonInstance, StoryActionOption, TrainerStateSnapshot } from '@shared/types';
import { resolveSpeakerAvatar, type ResolvedSpeakerAvatar, type SpeakerRegistry } from '../utils/speakerAvatars';
import { PokemonSprite } from './PokemonSprite';
import { SpeakerAvatarBadge } from './StoryProseBlocks';

type StatusFieldTone =
  | 'attire'
  | 'appearance'
  | 'aura'
  | 'action'
  | 'scent'
  | 'affection'
  | 'arousal'
  | 'thought'
  | 'intimate';

export interface ParsedStatusField {
  icon: string;
  label: string;
  value: string;
  tone: StatusFieldTone;
  intimate?: boolean;
}

export interface ParsedStatusMetric {
  percent: number;
  hasExplicitPercent: boolean;
  stageTag?: string;
  summary: string;
}

export interface ParsedCycleGauge {
  day: number;
  totalDays: number;
  phase: string;
  isFertile: boolean;
  isPaused: boolean;
  note: string;
}

export interface ParsedRetentionGauge {
  ml: number;
  maxMl: number;
  tier: string;
  note: string;
}

export interface ParsedCharacterStatus {
  name: string;
  headerNote: string;
  thought?: string;
  affectionMetric?: ParsedStatusMetric;
  arousalMetric?: ParsedStatusMetric;
  cycleGauge?: ParsedCycleGauge;
  retentionGauge?: ParsedRetentionGauge;
  conceptionNote?: string;
  publicFields: ParsedStatusField[];
  intimateFields: ParsedStatusField[];
  rawFallback?: string;
}

interface FieldRule {
  icon: string;
  canonicalLabel: string;
  tone: StatusFieldTone;
  intimate?: boolean;
  specialKind?: 'cycle' | 'retention' | 'conception';
  matchIcons: string[];
  matchKeywords: string[];
}

const FIELD_RULES: FieldRule[] = [
  {
    icon: '👗',
    canonicalLabel: '分层着装',
    tone: 'attire',
    matchIcons: ['👗', '👚', '👘', '👙'],
    matchKeywords: ['分层着装', '当前着装', '当前服装', '衣着', '服饰', '穿搭', '服装'],
  },
  {
    icon: '🚺',
    canonicalLabel: '身形体态',
    tone: 'appearance',
    matchIcons: ['🚺', '💃', '✨'],
    matchKeywords: ['身形体态', '外貌体态', '体型', '体态', '身材', '外貌', '三围'],
  },
  {
    icon: '🌹',
    canonicalLabel: '肌肤触温',
    tone: 'appearance',
    matchIcons: ['🌹'],
    matchKeywords: ['肌肤触温', '肌肤触感', '肌肤', '肤质', '体温'],
  },
  {
    icon: '🌙',
    canonicalLabel: '整体气质',
    tone: 'aura',
    matchIcons: ['🌙', '🎭'],
    matchKeywords: ['整体气质', '神态气质', '神态', '气质', '表情', '神情'],
  },
  {
    icon: '🙋',
    canonicalLabel: '当前姿态',
    tone: 'action',
    matchIcons: ['🙋', '🙋‍♀️'],
    matchKeywords: ['当前姿态', '姿势', '姿态'],
  },
  {
    icon: '👤',
    canonicalLabel: '当前行动',
    tone: 'action',
    matchIcons: ['👤', '🎬'],
    matchKeywords: ['当前行动', '正在行动', '行动', '动作'],
  },
  {
    icon: '🌸',
    canonicalLabel: '体香气息',
    tone: 'scent',
    matchIcons: ['🌸', '🍃'],
    matchKeywords: ['体香气息', '体香', '气息', '香气'],
  },
  {
    icon: '💗',
    canonicalLabel: '情感热度',
    tone: 'affection',
    matchIcons: ['💗', '💖', '💕', '💘', '💝'],
    matchKeywords: ['情感热度', '好感热度', '关系热度', '好感度', '好感态度', '羁绊热度'],
  },
  {
    icon: '🔥',
    canonicalLabel: '情欲阶梯',
    tone: 'arousal',
    matchIcons: ['🔥', '🧠', '💓'],
    matchKeywords: ['情欲阶梯', '情欲水位', '当前对', '情欲', '动情度', '兴奋度', '欲念', '羞耻度'],
  },
  {
    icon: '💭',
    canonicalLabel: '内心想法',
    tone: 'thought',
    matchIcons: ['💭', '🧡', '❤️', '♥️', '💬'],
    matchKeywords: ['内心想法', '心理独白', '内心独白', '真实心声', '心声', '内心'],
  },
  {
    icon: '🍓',
    canonicalLabel: '胸乳细节',
    tone: 'intimate',
    intimate: true,
    matchIcons: ['🍓', '🍒'],
    matchKeywords: ['胸乳细节', '胸乳状态', '胸部状态', '乳香前端', '胸部', '双乳', '乳尖'],
  },
  {
    icon: '💧',
    canonicalLabel: '私处细节',
    tone: 'intimate',
    intimate: true,
    matchIcons: ['💧', '🌺'],
    matchKeywords: ['私处细节', '私处状态', '蜜穴状态', '前穴幽谷', '私密处', '下身状态', '小穴', '蜜穴'],
  },
  {
    icon: '🤰',
    canonicalLabel: '子宫与孕态',
    tone: 'intimate',
    intimate: true,
    matchIcons: ['🤰', '🫧'],
    matchKeywords: ['子宫与孕态', '体内状态', '子宫状态', '孕育温床', '宫腔', '小腹状态'],
  },
  {
    icon: '💦',
    canonicalLabel: '体内留存',
    tone: 'intimate',
    intimate: true,
    specialKind: 'retention',
    matchIcons: ['💦'],
    matchKeywords: ['体内留存', '宫内留存', '精液留存', '留存量'],
  },
  {
    icon: '🎯',
    canonicalLabel: '受孕评估',
    tone: 'intimate',
    intimate: true,
    specialKind: 'conception',
    matchIcons: ['🎯'],
    matchKeywords: ['受孕评估', '受孕几率', '受孕概率', '怀孕几率'],
  },
  {
    icon: '🛌',
    canonicalLabel: '生理周期',
    tone: 'intimate',
    intimate: true,
    specialKind: 'cycle',
    matchIcons: ['🛌', '⚡', '🌡️'],
    matchKeywords: ['生理周期', '生理节律', '生理反应', '敏感反应', '身体反应', '敏感度', '余韵'],
  },
  {
    icon: '🗓️',
    canonicalLabel: '近期亲密',
    tone: 'intimate',
    intimate: true,
    matchIcons: ['🗓️', '📅'],
    matchKeywords: ['近期亲密', '亲密记录', '最近亲密', '最近与', '交合记录', '性行为'],
  },
  {
    icon: '📜',
    canonicalLabel: '身心烙印',
    tone: 'intimate',
    intimate: true,
    matchIcons: ['📜', '⛓️', '💍'],
    matchKeywords: ['身心烙印', '情欲烙印', '羁绊烙印', '调教烙印', '专属印记'],
  },
];

// Matches both inline emoji-delimited fields (even when missing colon like `👤 当前行动\n...`) and newline-based `emoji 标签:` tokens!
const INLINE_FIELD_SPLIT_RE =
  /((?:👗|👚|👘|🚺|💃|🌹|🌙|🎭|🙋‍♀️|🙋|👤|🌸|💗|💖|💕|💘|💝|🔥|🧠|💓|💭|🧡|❤️|♥️|💬|🍓|🍒|💧|💦|🌺|🤰|🎯|⚡|🛌|🌡️|🗓️|📅|📜|⛓️|💍)\s*(?:分层着装|当前着装|当前服装|身形体态|外貌体态|体型|肌肤触温|肌肤触感|肌肤|神态气质|整体气质|当前姿态|姿势|当前行动|体香气息|体香|情感热度|好感度|关系热度|情欲阶梯|情欲水位|内心想法|心理独白|心声|胸乳细节|胸乳状态|胸部状态|乳香前端|私处细节|私处状态|蜜穴状态|前穴幽谷|子宫与孕态|体内状态|子宫状态|孕育温床|体内留存|宫内留存|受孕评估|受孕几率|生理周期|生理节律|生理反应|近期亲密|亲密记录|身心烙印|情欲烙印|[^:：\n]{1,18})\s*[:：]|(?:👗|🚺|🌹|🌙|🙋‍♀️|🙋|👤|🌸|💗|💖|💕|🔥|💭|🧡|❤️)\s*(?:分层着装|当前着装|当前服装|身形体态|外貌体态|体型|肌肤触温|肌肤|神态气质|整体气质|当前姿态|姿势|当前行动|体香气息|体香|情感热度|情欲阶梯|情欲水位|内心想法)(?=\s|\n))/g;

function classifyFieldToken(rawToken: string): {
  icon: string;
  label: string;
  tone: StatusFieldTone;
  intimate: boolean;
  specialKind?: 'cycle' | 'retention' | 'conception';
} {
  const clean = rawToken.replace(/[:：]\s*$/, '').trim();
  const rawLabel = clean.replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, '').trim() || clean;

  // Match by keyword first (more accurate than icon when generic icons are reused), then by icon
  const byKw = FIELD_RULES.find(r => r.matchKeywords.some(kw => rawLabel.includes(kw)));
  if (byKw) {
    return {
      icon: byKw.icon,
      label: rawLabel.length <= 10 ? rawLabel : byKw.canonicalLabel,
      tone: byKw.tone,
      intimate: Boolean(byKw.intimate),
      specialKind: byKw.specialKind,
    };
  }
  const byIcon = FIELD_RULES.find(r => r.matchIcons.some(ic => clean.includes(ic)));
  if (byIcon) {
    return {
      icon: byIcon.icon,
      label: rawLabel || byIcon.canonicalLabel,
      tone: byIcon.tone,
      intimate: Boolean(byIcon.intimate),
      specialKind: byIcon.specialKind,
    };
  }
  const fallbackIcon = clean.match(/^[^\u4e00-\u9fa5A-Za-z0-9\s]+/)?.[0] || '✦';
  return {
    icon: fallbackIcon,
    label: rawLabel,
    tone: 'aura',
    intimate: false,
  };
}

function parseMetricFromText(val: string, kind: 'affection' | 'arousal'): ParsedStatusMetric {
  const text = (val || '').trim();
  // Extract optional stage tag in brackets or leading pipe token, e.g. "[顺从配合]" or "顺从配合"
  const stageBracketMatch = text.match(/[\[【](冷淡|戒备|试探|心动|含羞|勾引|渴望|被动接纳|被动接受|暗自迎合|无意识迎合|顺从配合|主动贴近|主动回应|主动索取|热烈索取|痴缠索要|痴缠归属)[\]】]/);
  const stageWordMatch =
    stageBracketMatch ||
    text.match(/(冷淡|戒备|试探|心动|含羞|勾引|渴望|被动接纳|被动接受|暗自迎合|无意识迎合|顺从配合|主动贴近|主动回应|主动索取|热烈索取|痴缠索要|痴缠归属)/);
  const stageTag = kind === 'arousal' && stageWordMatch ? stageWordMatch[1] : undefined;

  const pctMatch = text.match(/(\d{1,3})\s*(?:%|％|\/\s*100\b)/);
  if (pctMatch) {
    const n = Math.max(0, Math.min(100, Number(pctMatch[1]) || 0));
    const summary = text
      .replace(/^\s*[\[【(（]?\s*\d{1,3}\s*(?:%|％|\/\s*100)\s*[\]】)）]?\s*[|｜·\-—:：,，]?\s*/, '')
      .replace(/^\s*[\[【][^\]】]{1,10}[\]】]\s*[|｜·\-—:：,，]?\s*/, '')
      .trim();
    return {
      percent: n,
      hasExplicitPercent: true,
      stageTag,
      summary: summary || text,
    };
  }

  // Heuristic fallback for legacy / non-numeric text (e.g. "亲密顺从，身心都完全依恋并归属于...")
  let inferred = kind === 'affection' ? 55 : 20;
  if (kind === 'affection') {
    if (/归属|深爱|死心塌地|完全依恋|伴侣|挚爱|刻骨|痴迷|献身|满溢/.test(text)) inferred = 95;
    else if (/亲密|依恋|爱慕|倾心|热恋|眷恋|顺从|宠溺/.test(text)) inferred = 84;
    else if (/好感|心动|暧昧|羞涩|信赖|亲近|喜欢/.test(text)) inferred = 68;
    else if (/友善|温和|认可|同伴|好奇/.test(text)) inferred = 50;
    else if (/警惕|冷淡|疏离|戒备/.test(text)) inferred = 22;
  } else {
    if (/痴缠|热烈索取|主动索取|高潮|余韵|失神|泥泞|发情|满溢|痉挛|彻底绽放|白浊|内射/.test(text)) inferred = 88;
    else if (/主动贴近|主动回应|顺从配合|滚烫|渴求|动情|湿润|燥热|情迷|喘息|泛潮/.test(text)) inferred = 72;
    else if (/暗自迎合|无意识迎合|被动接纳|勾引|渴望|微热|羞赧|含羞|心动|悸动|脸红/.test(text)) inferred = 48;
    else if (/试探/.test(text)) inferred = 28;
    else if (/平静|冷淡|戒备|正常|清醒|克制|0/.test(text)) inferred = 8;
  }
  return {
    percent: inferred,
    hasExplicitPercent: false,
    stageTag,
    summary: text,
  };
}

function parseCycleGauge(val: string): ParsedCycleGauge | undefined {
  const s = (val || '').trim();
  if (!s) return undefined;
  const isPaused = /周期暂停|已妊娠|孕早期|孕中期|孕晚期/.test(s);
  const dm = s.match(/第?\s*(\d{1,2})\s*[/／]\s*(\d{1,2})\s*天?/);
  const day = dm ? Math.max(1, parseInt(dm[1], 10)) : 0;
  const totalDays = dm ? Math.max(20, Math.min(40, parseInt(dm[2], 10))) : 28;
  const isFertile = !isPaused && /排卵|易孕|危险期/.test(s);
  const phase = isPaused
    ? '孕期 · 周期暂停'
    : /排卵|易孕|危险期/.test(s)
      ? '排卵易孕窗口'
      : /经期|生理期/.test(s)
        ? '生理期（经期）'
        : /卵泡期/.test(s)
          ? '卵泡期（前安全期）'
          : /黄体期/.test(s)
            ? '黄体期（后安全期）'
            : '生理周期追踪';
  if (!dm && !isPaused && !/排卵|易孕|经期|卵泡|黄体/.test(s)) return undefined;
  return { day, totalDays, phase, isFertile, isPaused, note: s };
}

function parseRetentionGauge(val: string): ParsedRetentionGauge | undefined {
  const s = (val || '').trim();
  if (!s || /^(?:无|暂无|0\s*m?l|已排净|清空)/i.test(s)) return undefined;
  const mm = s.match(/(\d{1,4})\s*m[lL]\s*(?:[/／]\s*(\d{1,4})\s*m[lL])?/);
  if (!mm) return undefined;
  const ml = Math.max(0, parseInt(mm[1], 10));
  if (ml <= 0) return undefined;
  const maxMl = mm[2] ? Math.max(ml, parseInt(mm[2], 10)) : 500;
  const tier =
    ml >= 480 ? '满载' : ml >= 350 ? '充盈' : ml >= 200 ? '半满' : '少量';
  return { ml, maxMl, tier, note: s };
}

export function parseSpecialStatusText(raw: string): ParsedCharacterStatus[] {
  const cleaned = (raw || '')
    .replace(/^<\/?special_status[^>]*>/gi, '')
    .replace(/<\/?special_status[^>]*>$/gi, '')
    .replace(/^【在场(?:女性NPC|角色)专属状态栏】\s*/i, '')
    .replace(/\s*\*{3,}\s*$/, '')
    .trim();
  if (!cleaned) return [];

  // 1. Split by [角色名] ... [/角色名] blocks OR consecutive line-start `[角色名] 头衔` blocks!
  const blocks: { name: string; body: string }[] = [];
  const closedRe = /\[([^\[\]\/\n]{1,24})\]([\s\S]*?)\[\/\1\]/g;
  let m: RegExpExecArray | null;
  let lastEnd = 0;
  while ((m = closedRe.exec(cleaned)) !== null) {
    blocks.push({ name: m[1].trim(), body: m[2].trim() });
    lastEnd = closedRe.lastIndex;
  }

  const remainder = cleaned.slice(lastEnd).replace(/^\s*\*{3,}\s*/, '').trim();
  if (remainder) {
    // Only split on `[名字]` at start of string or start of a new line so brackets inside field values never break a character block!
    const lineBracketRe = /(?:^|\n)[ \t]*\[([^\[\]\/\n]{1,24})\]([\s\S]*?)(?=\n[ \t]*\[[^\[\]\/\n]{1,24}\](?:[ \t\n]|$)|$)/g;
    let um: RegExpExecArray | null;
    while ((um = lineBracketRe.exec(remainder)) !== null) {
      const b = um[2].replace(/\[\/[^\[\]\n]{1,24}\]\s*$/, '').replace(/\s*\*{3,}\s*$/, '').trim();
      if (b) blocks.push({ name: um[1].trim(), body: b });
    }
  }

  if (blocks.length === 0) {
    blocks.push({ name: '在场角色', body: cleaned });
  }

  return blocks.map(blk => {
    const parts = blk.body.split(INLINE_FIELD_SPLIT_RE);
    const headerNote = (parts[0] || '')
      .replace(/^[:：\-—｜|\s]+/, '')
      .replace(/\s+/g, ' ')
      .trim();

    const publicFields: ParsedStatusField[] = [];
    const intimateFields: ParsedStatusField[] = [];
    let thought: string | undefined;
    let affectionMetric: ParsedStatusMetric | undefined;
    let arousalMetric: ParsedStatusMetric | undefined;
    let cycleGauge: ParsedCycleGauge | undefined;
    let retentionGauge: ParsedRetentionGauge | undefined;
    let conceptionNote: string | undefined;

    for (let i = 1; i < parts.length; i += 2) {
      const token = (parts[i] || '').trim();
      const val = (parts[i + 1] || '').trim();
      if (!val) continue;

      const meta = classifyFieldToken(token);
      if (meta.tone === 'thought') {
        thought = thought ? `${thought}\n${val}` : val;
        continue;
      }
      if (meta.tone === 'affection' && !affectionMetric) {
        affectionMetric = parseMetricFromText(val, 'affection');
      }
      if (meta.tone === 'arousal' && !arousalMetric) {
        arousalMetric = parseMetricFromText(val, 'arousal');
      }
      if (meta.specialKind === 'retention') {
        const rg = parseRetentionGauge(val);
        if (!rg) continue; // Strictly hide 0 mL / empty retention lines!
        retentionGauge = rg;
        continue;
      }
      if (meta.specialKind === 'conception') {
        if (/^(?:无|暂无|0%|不适用|已妊娠)/i.test(val)) continue;
        conceptionNote = val;
        continue;
      }
      if (meta.specialKind === 'cycle' && !cycleGauge) {
        cycleGauge = parseCycleGauge(val);
      }

      const item: ParsedStatusField = {
        icon: meta.icon,
        label: meta.label,
        value: val,
        tone: meta.tone,
        intimate: meta.intimate,
      };

      if (meta.intimate) intimateFields.push(item);
      else publicFields.push(item);
    }

    // If arousal wasn't explicitly emitted but intimate fields exist, infer warm arousal meter quietly
    if (!arousalMetric && (intimateFields.length > 0 || retentionGauge)) {
      const sample = intimateFields.map(f => f.value).join(' ');
      arousalMetric = parseMetricFromText(sample, 'arousal');
      arousalMetric.summary = '身体余韵与私密状态已记录';
    }

    return {
      name: blk.name,
      headerNote: headerNote.replace(/^👧\s*\[?[^\]\n]{1,20}\]?\s*/, '').trim(),
      thought,
      affectionMetric,
      arousalMetric,
      cycleGauge,
      retentionGauge,
      conceptionNote,
      publicFields,
      intimateFields,
      rawFallback:
        !thought &&
        !cycleGauge &&
        !retentionGauge &&
        publicFields.length === 0 &&
        intimateFields.length === 0
          ? blk.body
          : undefined,
    };
  });
}

function findPartyMatch(name: string, party?: PokemonInstance[]): PokemonInstance | undefined {
  if (!party || !name) return undefined;
  const q = name.trim();
  return (
    party.find(p => p.nickname === q || p.nameCn === q) ||
    party.find(p => (p.nickname && q.includes(p.nickname)) || (p.nameCn && q.includes(p.nameCn)))
  );
}

/** Theme-integrated Rich Character & Partner Special Status Card */
export const StorySpecialStatusCard: React.FC<{
  content: string;
  save?: GameSave | null;
  speakerRegistry?: SpeakerRegistry;
  isPixel?: boolean;
  onClickAvatar?: (speakerName: string) => void;
}> = ({ content, save, speakerRegistry, isPixel = false, onClickAvatar }) => {
  const chars = useMemo(() => parseSpecialStatusText(content), [content]);
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [showIntimate, setShowIntimate] = useState(false);

  const avatarsByChar = useMemo<(ResolvedSpeakerAvatar | null)[]>(() => {
    if (!speakerRegistry) return chars.map(() => null);
    return chars.map(c => resolveSpeakerAvatar(c.name, speakerRegistry));
  }, [chars, speakerRegistry]);

  if (chars.length === 0) return null;
  const safeIdx = Math.min(activeIdx, chars.length - 1);
  const cur = chars[safeIdx];
  const curAvatar = avatarsByChar[safeIdx] || null;
  const partyMon = findPartyMatch(cur.name, save?.state.party);
  const relInfo = save?.state.relationships?.[cur.name];

  // Combine parsed affection metric with live save relationship / party happiness data
  const bondPercent = cur.affectionMetric?.hasExplicitPercent
    ? cur.affectionMetric.percent
    : typeof relInfo?.affinity === 'number'
      ? Math.max(0, Math.min(100, relInfo.affinity))
      : cur.affectionMetric
        ? cur.affectionMetric.percent
        : partyMon
          ? Math.max(15, Math.min(100, Math.round(((partyMon.happiness ?? 70) / 255) * 100)))
          : null;

  const bondCaption =
    cur.affectionMetric?.summary ||
    relInfo?.note ||
    (partyMon ? `亲密度 ${partyMon.happiness ?? 70} / 255` : '');

  // Filter out pure metric-only rows from grid when already displayed cleanly in the top hero gauges (unless description is long)
  const gridPublicFields = cur.publicFields.filter(f => {
    if (f.tone === 'affection' && f.value.length <= 46) return false;
    if (f.tone === 'arousal' && f.value.length <= 46) return false;
    return true;
  });

  return (
    <div className="story-hud-widget story-hud-status-card">
      <div className="story-hud-status-header" onClick={() => setOpen(v => !v)}>
        <div className="story-hud-status-header-left">
          <Heart size={14} className="story-hud-heart-icon" />
          <strong>在场角色专属状态栏</strong>
          <div className="story-hud-header-pills">
            {chars.map((c, idx) => {
              const av = avatarsByChar[idx];
              return (
                <span key={c.name + idx} className="story-hud-char-mini-pill">
                  {av && <SpeakerAvatarBadge avatar={av} isPixelSprite={isPixel} size={18} />}
                  <span>{c.name}</span>
                </span>
              );
            })}
          </div>
          {cur.intimateFields.length > 0 && (
            <span className="story-hud-priv-badge">含私密档案</span>
          )}
        </div>
        <button type="button" className="story-hud-mini-toggle">
          {open ? (
            <>收起 <ChevronUp size={13} /></>
          ) : (
            <>展开档案 <ChevronDown size={13} /></>
          )}
        </button>
      </div>

      {open && (
        <div className="story-hud-status-body">
          {chars.length > 1 && (
            <div className="story-hud-char-tabs">
              {chars.map((c, idx) => {
                const av = avatarsByChar[idx];
                return (
                  <button
                    key={c.name + idx}
                    type="button"
                    className={`story-hud-char-tab ${idx === safeIdx ? 'active' : ''}`}
                    onClick={() => setActiveIdx(idx)}
                  >
                    {av && <SpeakerAvatarBadge avatar={av} isPixelSprite={isPixel} size={20} />}
                    <span>{c.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* 1. Hero Character Profile Banner */}
          <div className="story-hud-hero-card">
            {curAvatar && (
              <div className="story-hud-hero-avatar-wrap">
                <SpeakerAvatarBadge
                  avatar={curAvatar}
                  isPixelSprite={isPixel}
                  size={58}
                  onClick={onClickAvatar ? () => onClickAvatar(cur.name) : undefined}
                />
              </div>
            )}

            <div className="story-hud-hero-main">
              <div className="story-hud-hero-title-row">
                <span className="story-hud-hero-name">{cur.name}</span>
                {cur.headerNote && (
                  <span className="story-hud-hero-role-badge">{cur.headerNote}</span>
                )}
                {partyMon && (
                  <span className="story-hud-hero-mon-badge">
                    Lv.{partyMon.level}
                    {partyMon.gender === 'F' ? ' ♀' : partyMon.gender === 'M' ? ' ♂' : ''}
                    {partyMon.abilityCn ? ` · ${partyMon.abilityCn}` : ''}
                    {partyMon.itemCn ? ` · ${partyMon.itemCn}` : ''}
                  </span>
                )}
                {!partyMon && typeof relInfo?.affinity === 'number' && (
                  <span className="story-hud-hero-mon-badge">好感 {relInfo.affinity}</span>
                )}
              </div>

              {(bondPercent !== null || cur.arousalMetric) && (
                <div className="story-hud-meters-row">
                  {bondPercent !== null && (
                    <div className="story-hud-meter-item">
                      <div className="story-hud-meter-top">
                        <span className="story-hud-meter-label">
                          <Heart size={11} /> 情感热度
                        </span>
                        <span className="story-hud-meter-pct">{bondPercent}%</span>
                      </div>
                      <div className="story-hud-meter-track">
                        <div
                          className="story-hud-meter-fill is-bond"
                          style={{ width: `${Math.max(4, bondPercent)}%` }}
                        />
                      </div>
                      {bondCaption && (
                        <div className="story-hud-meter-note">{bondCaption}</div>
                      )}
                    </div>
                  )}

                  {cur.arousalMetric && (
                    <div className="story-hud-meter-item">
                      <div className="story-hud-meter-top">
                        <span className="story-hud-meter-label is-arousal">
                          <Flame size={11} /> 情欲阶梯
                          {cur.arousalMetric.stageTag && (
                            <span className="story-hud-stage-pill">{cur.arousalMetric.stageTag}</span>
                          )}
                        </span>
                        <span className="story-hud-meter-pct is-arousal">{cur.arousalMetric.percent}%</span>
                      </div>
                      <div className="story-hud-meter-track">
                        <div
                          className="story-hud-meter-fill is-arousal"
                          style={{ width: `${Math.max(4, cur.arousalMetric.percent)}%` }}
                        />
                      </div>
                      {cur.arousalMetric.summary && (
                        <div className="story-hud-meter-note">{cur.arousalMetric.summary}</div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {cur.rawFallback ? (
            <div className="story-hud-raw-fallback">{cur.rawFallback}</div>
          ) : (
            <>
              {/* 2. Spotlight Inner Monologue Quote Bubble */}
              {cur.thought && (
                <div className="story-hud-thought-card">
                  <div className="story-hud-thought-head">
                    <MessageCircleHeart size={13} />
                    <span>💭 真实内心独白</span>
                  </div>
                  <div className="story-hud-thought-body">
                    <span className="story-hud-quote-mark">❝</span>
                    <span>{cur.thought.replace(/^[“"「『]+|[”"」』]+$/g, '')}</span>
                    <span className="story-hud-quote-mark end">❞</span>
                  </div>
                </div>
              )}

              {/* 3. Rich 2-Column Observation Grid */}
              {gridPublicFields.length > 0 && (
                <div className="story-hud-field-grid">
                  {gridPublicFields.map((f, idx) => {
                    const attireParts =
                      f.tone === 'attire'
                        ? f.value
                            .split(/\s*[｜|+＋]\s*/)
                            .map(x => x.trim())
                            .filter(Boolean)
                        : [];
                    const isLayeredAttire = attireParts.length >= 2;
                    const isWide =
                      isLayeredAttire ||
                      gridPublicFields.length === 1 ||
                      (gridPublicFields.length % 2 === 1 && idx === 0 && f.value.length > 44) ||
                      f.value.length > 68;
                    return (
                      <div
                        key={f.label + idx}
                        className={`story-hud-field-item tone-${f.tone} ${isWide ? 'wide' : ''}`}
                      >
                        <div className="story-hud-field-label">
                          <span className="story-hud-field-emoji">{f.icon}</span>
                          <span>{f.label}</span>
                        </div>
                        {isLayeredAttire ? (
                          <div className="story-hud-attire-chips">
                            {attireParts.map((part, pi) => (
                              <span key={pi} className="story-hud-attire-chip">
                                {part}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <div className="story-hud-field-val">{f.value}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 4. Collapsible Intimate Anatomy, Cycle & Retention Drawer */}
              {(cur.intimateFields.length > 0 || cur.retentionGauge || cur.conceptionNote || cur.cycleGauge) && (() => {
                const privCount =
                  cur.intimateFields.length +
                  (cur.retentionGauge ? 1 : 0) +
                  (cur.conceptionNote ? 1 : 0);
                return (
                  <div className="story-hud-intimate-section">
                    <button
                      type="button"
                      className={`story-hud-intimate-toggle ${showIntimate ? 'is-open' : ''}`}
                      onClick={() => setShowIntimate(v => !v)}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <Lock size={12} />
                        <span>私密身体与生理档案（{privCount} 项）</span>
                        {cur.cycleGauge && (
                          <span className={`story-hud-cycle-mini-chip ${cur.cycleGauge.isFertile ? 'is-fertile' : ''}`}>
                            {cur.cycleGauge.isPaused
                              ? '🤰 孕期暂停'
                              : `${cur.cycleGauge.day > 0 ? `第${cur.cycleGauge.day}/${cur.cycleGauge.totalDays}天 · ` : ''}${cur.cycleGauge.phase}`}
                          </span>
                        )}
                        {cur.retentionGauge && (
                          <span className="story-hud-ret-mini-chip">
                            💦 {cur.retentionGauge.ml}mL ({cur.retentionGauge.tier})
                          </span>
                        )}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, flexShrink: 0 }}>
                        {showIntimate ? (
                          <>隐藏 <EyeOff size={12} /></>
                        ) : (
                          <>点击展开 <Eye size={12} /></>
                        )}
                      </span>
                    </button>
                    {showIntimate && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {/* Visual Cycle + Conditional Retention / Conception Gauges */}
                        {(cur.cycleGauge || cur.retentionGauge || cur.conceptionNote) && (
                          <div className="story-hud-bio-gauges">
                            {cur.cycleGauge && (
                              <div className={`story-hud-bio-card ${cur.cycleGauge.isFertile ? 'is-fertile' : ''}`}>
                                <div className="story-hud-bio-top">
                                  <span>🛌 生理周期</span>
                                  <strong>
                                    {cur.cycleGauge.isPaused
                                      ? '周期暂停'
                                      : cur.cycleGauge.day > 0
                                        ? `第 ${cur.cycleGauge.day} / ${cur.cycleGauge.totalDays} 天 · ${cur.cycleGauge.phase}`
                                        : cur.cycleGauge.phase}
                                  </strong>
                                </div>
                                {!cur.cycleGauge.isPaused && cur.cycleGauge.day > 0 && (
                                  <div className="story-hud-meter-track">
                                    <div
                                      className={`story-hud-meter-fill ${cur.cycleGauge.isFertile ? 'is-arousal' : 'is-bond'}`}
                                      style={{
                                        width: `${Math.max(4, Math.min(100, Math.round((cur.cycleGauge.day / cur.cycleGauge.totalDays) * 100)))}%`,
                                      }}
                                    />
                                  </div>
                                )}
                                <div className="story-hud-bio-note">{cur.cycleGauge.note}</div>
                              </div>
                            )}

                            {(cur.retentionGauge || cur.conceptionNote) && (
                              <div className="story-hud-bio-card is-retention">
                                {cur.retentionGauge && (
                                  <>
                                    <div className="story-hud-bio-top">
                                      <span>💦 体内留存</span>
                                      <strong>
                                        {cur.retentionGauge.ml} mL / {cur.retentionGauge.maxMl} mL · {cur.retentionGauge.tier}
                                      </strong>
                                    </div>
                                    <div className="story-hud-meter-track">
                                      <div
                                        className="story-hud-meter-fill is-retention"
                                        style={{
                                          width: `${Math.max(6, Math.min(100, Math.round((cur.retentionGauge.ml / cur.retentionGauge.maxMl) * 100)))}%`,
                                        }}
                                      />
                                    </div>
                                  </>
                                )}
                                {cur.conceptionNote && (
                                  <div className="story-hud-conception-line">
                                    <span>🎯 受孕评估：</span>
                                    <strong>{cur.conceptionNote}</strong>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        <div className="story-hud-field-grid is-intimate-grid">
                          {cur.intimateFields
                            .filter(f => !(cur.cycleGauge && (f.label.includes('生理周期') || f.label.includes('生理节律'))))
                            .map((f, idx) => (
                              <div
                                key={f.label + idx}
                                className={`story-hud-field-item tone-intimate ${f.value.length > 64 ? 'wide' : ''}`}
                              >
                                <div className="story-hud-field-label">
                                  <span className="story-hud-field-emoji">{f.icon}</span>
                                  <span>{f.label}</span>
                                </div>
                                <div className="story-hud-field-val">{f.value}</div>
                              </div>
                            ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </>
          )}
        </div>
      )}
    </div>
  );
};

interface RecordDeltaChip {
  icon: string;
  text: string;
  tone: 'loc' | 'money' | 'item' | 'rel' | 'quest' | 'party';
}

function buildRecordDeltaChips(patch?: Record<string, any> | null): RecordDeltaChip[] {
  if (!patch || typeof patch !== 'object') return [];
  const chips: RecordDeltaChip[] = [];

  if (typeof patch.location === 'string' && patch.location.trim()) {
    chips.push({ icon: '📍', text: `抵达 ${patch.location.trim()}`, tone: 'loc' });
  }
  if (typeof patch.moneyDelta === 'number' && patch.moneyDelta !== 0) {
    const sign = patch.moneyDelta > 0 ? '+' : '-';
    chips.push({
      icon: '💰',
      text: `资金 ${sign}₽${Math.abs(patch.moneyDelta).toLocaleString()}`,
      tone: 'money',
    });
  }
  if (patch.healParty) {
    chips.push({ icon: '✨', text: '同行宝可梦状态全满', tone: 'party' });
  }
  if (patch.itemsDelta && typeof patch.itemsDelta === 'object') {
    for (const [k, v] of Object.entries(patch.itemsDelta)) {
      const n = Number(v);
      if (!k || !Number.isFinite(n) || n === 0) continue;
      chips.push({
        icon: n > 0 ? '🎒' : '🧪',
        text: `${n > 0 ? '获得' : '消耗'} ${k} ×${Math.abs(n)}`,
        tone: 'item',
      });
    }
  }
  if (patch.relationships && typeof patch.relationships === 'object') {
    for (const [npc, info] of Object.entries(patch.relationships as Record<string, any>)) {
      if (!npc || !info) continue;
      const d = Number(info.affinityDelta);
      if (Number.isFinite(d) && d !== 0) {
        chips.push({
          icon: d > 0 ? '💗' : '💔',
          text: `${npc} 好感 ${d > 0 ? `+${d}` : d}`,
          tone: 'rel',
        });
      } else if (typeof info.affinity === 'number') {
        chips.push({ icon: '💗', text: `${npc} 好感 ${info.affinity}`, tone: 'rel' });
      }
    }
  }
  if (Array.isArray(patch.partyUpdate) && patch.partyUpdate.length > 0) {
    for (const up of patch.partyUpdate) {
      if (!up || typeof up !== 'object') continue;
      const target = up.nickname || up.nameCn || up.species || '伙伴';
      if (up.evolveTo) {
        chips.push({ icon: '🌟', text: `${target} 进化 → ${up.evolveTo}`, tone: 'party' });
      } else if (up.evsDelta || up.ivsDelta || up.levelDelta) {
        chips.push({ icon: '📈', text: `${target} 成长锻炼`, tone: 'party' });
      }
    }
  }
  if (typeof patch.questMain === 'string' && patch.questMain.trim()) {
    chips.push({ icon: '🏆', text: `主线更新：${patch.questMain.trim().slice(0, 22)}`, tone: 'quest' });
  }
  if (Array.isArray(patch.questSideAdd)) {
    for (const q of patch.questSideAdd.slice(0, 2)) {
      if (typeof q === 'string' && q.trim()) {
        chips.push({ icon: '📌', text: `新委托：${q.trim().slice(0, 20)}`, tone: 'quest' });
      }
    }
  }
  if (Array.isArray(patch.questSideRemove)) {
    for (const q of patch.questSideRemove.slice(0, 2)) {
      if (typeof q === 'string' && q.trim()) {
        chips.push({ icon: '✅', text: `已完结：${q.trim().slice(0, 20)}`, tone: 'quest' });
      }
    }
  }

  return chips.slice(0, 8);
}

function splitAdventureNoteItems(raw?: string): string[] {
  const text = (raw || '').trim();
  if (!text) return [];
  // Split by explicit bullet lines first; if single paragraph, split cleanly on Chinese full-stops `。`
  const lines = text
    .split(/\r?\n/)
    .map(l => l.replace(/^\s*(?:[-•*✦▸]|\d+[.、)])\s*/, '').trim())
    .filter(Boolean);
  if (lines.length > 1) return lines;

  const sentences = text
    .split(/(?<=[。！？!?])\s*/)
    .map(s => s.trim())
    .filter(Boolean);
  return sentences.length > 1 ? sentences : [text];
}

interface ParsedCurrentEvent {
  isStructured: boolean;
  mainQuest?: { text: string; status?: string };
  sideQuests: { text: string; status?: string }[];
  maxSideId?: string;
  focus?: string;
  plainText?: string;
}

function extractQuestStatusTag(raw: string): { text: string; status?: string } {
  const m = raw.match(/\s*[（(](进行中|已完成|搁置中?|待触发)[)）]\s*$/);
  if (m) {
    return { text: raw.slice(0, m.index).trim(), status: m[1] };
  }
  return { text: raw.trim() };
}

export function parseStructuredCurrentEvent(raw?: string): ParsedCurrentEvent | null {
  const text = (raw || '').trim();
  if (!text) return null;
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  let mainQuest: { text: string; status?: string } | undefined;
  const sideQuests: { text: string; status?: string }[] = [];
  let maxSideId: string | undefined;
  let focus: string | undefined;
  let inSideBlock = false;

  for (const line of lines) {
    const mqMatch = line.match(/^(?:当前)?主线(?:任务)?\s*[:：]\s*(.+)$/);
    if (mqMatch) {
      inSideBlock = false;
      mainQuest = extractQuestStatusTag(mqMatch[1]);
      continue;
    }
    const sqHeadMatch = line.match(/^(?:当前)?支线(?:事件|任务)?\s*[:：]\s*(.*)$/);
    if (sqHeadMatch) {
      inSideBlock = true;
      const inlineRest = sqHeadMatch[1].trim();
      if (inlineRest && !/^(?:无|暂无)$/.test(inlineRest)) {
        sideQuests.push(extractQuestStatusTag(inlineRest));
      }
      continue;
    }
    const maxMatch = line.match(/^(?:已用最大|最新使用)支线(?:事件)?编号\s*[:：]\s*(.+)$/);
    if (maxMatch) {
      inSideBlock = false;
      maxSideId = maxMatch[1].trim();
      continue;
    }
    const focusMatch = line.match(/^(?:眼前焦点|下一步目标|当前目标)\s*[:：]\s*(.+)$/);
    if (focusMatch) {
      inSideBlock = false;
      focus = focusMatch[1].trim();
      continue;
    }
    if (inSideBlock && !/^(?:无|暂无)$/.test(line)) {
      const cleanItem = line.replace(/^[-•*]\s*/, '').trim();
      if (cleanItem) sideQuests.push(extractQuestStatusTag(cleanItem));
    }
  }

  if (mainQuest || sideQuests.length > 0 || focus) {
    return { isStructured: true, mainQuest, sideQuests, maxSideId, focus };
  }
  return { isStructured: false, sideQuests: [], plainText: text };
}

interface ParsedProgressRecord {
  isStructured: boolean;
  seqLabel?: string;
  timeSpan?: string;
  detailLocation?: string;
  mainProgress?: string;
  completedEvents?: string;
  summaryItems: string[];
}

export function parseStructuredProgressLog(raw?: string): ParsedProgressRecord | null {
  const text = (raw || '').trim();
  if (!text) return null;
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  let seqLabel: string | undefined;
  let timeSpan: string | undefined;
  let detailLocation: string | undefined;
  let mainProgress: string | undefined;
  let completedEvents: string | undefined;
  const summaryParts: string[] = [];
  let inSummary = false;

  for (const line of lines) {
    const pgMatch = line.match(/^(?:记录序号\s*[:：]\s*|PG\.?\s*)([#＃]?\d+.*)$/i);
    if (pgMatch) {
      inSummary = false;
      seqLabel = pgMatch[1].trim();
      continue;
    }
    const timeMatch = line.match(/^时间推进\s*[:：]\s*(.+)$/);
    if (timeMatch) {
      inSummary = false;
      timeSpan = timeMatch[1].trim();
      continue;
    }
    const locMatch = line.match(/^(?:具体地点|地点)\s*[:：]\s*(.+)$/);
    if (locMatch) {
      inSummary = false;
      detailLocation = locMatch[1].trim();
      continue;
    }
    const mpMatch = line.match(/^主线(?:任务)?(?:推进|进度)\s*[:：]\s*(.+)$/);
    if (mpMatch) {
      inSummary = false;
      mainProgress = mpMatch[1].trim();
      continue;
    }
    const doneMatch = line.match(/^(?:完结事项|完成事件|事件)\s*[:：]\s*(.+)$/);
    if (doneMatch) {
      inSummary = false;
      completedEvents = doneMatch[1].trim();
      continue;
    }
    const sumMatch = line.match(/^(?:现场纪要|概括|事件概述|冒险纪要)\s*[:：]\s*(.*)$/);
    if (sumMatch) {
      inSummary = true;
      if (sumMatch[1].trim()) summaryParts.push(sumMatch[1].trim());
      continue;
    }
    if (inSummary) {
      summaryParts.push(line);
    }
  }

  const isStructured = Boolean(timeSpan || detailLocation || mainProgress || completedEvents || summaryParts.length > 0);
  const rawSummary = isStructured ? summaryParts.join('\n').trim() : text;

  // Split ①②③ numbered sub-points or sentences cleanly for scannable notebook timeline
  const circledSplit = rawSummary
    .split(/(?=[①②③④⑤])/)
    .map(s => s.trim())
    .filter(Boolean);
  const summaryItems =
    circledSplit.length > 1 ? circledSplit : splitAdventureNoteItems(rawSummary);

  return {
    isStructured,
    seqLabel,
    timeSpan,
    detailLocation,
    mainProgress,
    completedEvents,
    summaryItems,
  };
}

/**
 * Canon Pokémon【记录】(レポート / Save Report) & Gen 4【冒险笔记】(Adventure Log) Drawer
 */
export const StoryEventProgressCard: React.FC<{
  currentEvent?: string;
  progressSummary?: string;
  recordNumber?: number;
  timePlace?: string;
  snapshot?: TrainerStateSnapshot;
  appliedStatePatch?: Record<string, any> | null;
  isPixel?: boolean;
}> = ({
  currentEvent,
  progressSummary,
  recordNumber,
  timePlace,
  snapshot,
  appliedStatePatch,
  isPixel = false,
}) => {
  const [open, setOpen] = useState(false);
  const deltaChips = useMemo(() => buildRecordDeltaChips(appliedStatePatch), [appliedStatePatch]);
  const parsedEvent = useMemo(() => parseStructuredCurrentEvent(currentEvent), [currentEvent]);
  const parsedProgress = useMemo(() => parseStructuredProgressLog(progressSummary), [progressSummary]);

  if (!parsedEvent && !parsedProgress && deltaChips.length === 0) return null;

  const env = snapshot?.environment;
  const trainer = snapshot?.trainer;
  const party = snapshot?.party || [];

  const locationLabel = env?.location
    ? `${env.region && !env.location.includes(env.region) ? `${env.region}·` : ''}${env.location}`
    : timePlace
      ? timePlace.split(/[|｜]/)[1]?.trim() || timePlace
      : '';
  const dateTimeLabel = env?.date || env?.time
    ? [env.date, env.time].filter(Boolean).join(' ')
    : timePlace
      ? timePlace.split(/[|｜]/)[0]?.trim() || ''
      : '';

  return (
    <div className="story-hud-widget story-hud-event-wrap">
      <button type="button" className="story-hud-event-trigger" onClick={() => setOpen(v => !v)}>
        <div className="story-hud-record-bar-left">
          <span className="story-hud-record-title-chip">
            <Save size={12} />
            <span>记录</span>
            {typeof recordNumber === 'number' && recordNumber > 0 && (
              <span className="story-hud-record-seq">#{String(recordNumber).padStart(2, '0')}</span>
            )}
          </span>
          {locationLabel && (
            <span className="story-hud-record-meta-pill">
              <MapPin size={11} />
              <span>{locationLabel}</span>
              {dateTimeLabel && <span style={{ opacity: 0.78 }}>· {dateTimeLabel}</span>}
            </span>
          )}
          {party.length > 0 && (
            <span className="story-hud-record-mini-party" title={`同行宝可梦 ${party.length}/6`}>
              {Array.from({ length: 6 }).map((_, i) => {
                const mon = party[i];
                return (
                  <span
                    key={i}
                    className={`story-hud-pokeball-dot ${mon ? 'filled' : 'empty'} ${mon?.shiny ? 'is-shiny' : ''}`}
                  />
                );
              })}
            </span>
          )}
          {deltaChips.length > 0 && (
            <span className="story-hud-record-delta-badge">✦ 写入 {deltaChips.length} 项变更</span>
          )}
        </div>
        <span className="story-hud-record-toggle-label">
          {open ? (
            <>收起 <ChevronUp size={13} /></>
          ) : (
            <>查阅记录 <ChevronDown size={13} /></>
          )}
        </span>
      </button>

      {open && (
        <div className="story-hud-event-drawer">
          {/* 1. Canon Pokémon Save Report Header Card (レポート) */}
          {snapshot && trainer && (
            <div className="story-hud-report-card">
              <div className="story-hud-report-grid">
                <div className="story-hud-report-kv">
                  <span className="story-hud-report-k">主人公</span>
                  <strong className="story-hud-report-v">{trainer.name}</strong>
                </div>
                <div className="story-hud-report-kv">
                  <span className="story-hud-report-k">当前地点</span>
                  <strong className="story-hud-report-v">{locationLabel || '旅途中'}</strong>
                </div>
                <div className="story-hud-report-kv">
                  <span className="story-hud-report-k">持有徽章 / 资金</span>
                  <strong className="story-hud-report-v">
                    🏅 {(trainer.badges || []).length} 枚 · ₽{(trainer.money ?? 0).toLocaleString()}
                  </strong>
                </div>
                <div className="story-hud-report-kv">
                  <span className="story-hud-report-k">历法时间 / 活力</span>
                  <strong className="story-hud-report-v">
                    {dateTimeLabel || '—'}{env?.weather ? ` (${env.weather})` : ''} · ⚡{trainer.vitality}/{trainer.maxVitality || 100}
                  </strong>
                </div>
              </div>

              {/* 6-Slot Party Strip */}
              <div className="story-hud-report-party">
                {Array.from({ length: 6 }).map((_, idx) => {
                  const mon = party[idx];
                  if (!mon) {
                    return (
                      <div key={`empty_${idx}`} className="story-hud-party-slot is-empty" title="空同行槽位">
                        <span className="story-hud-empty-ball-ring" />
                      </div>
                    );
                  }
                  return (
                    <div
                      key={mon.uid || `${mon.speciesId}_${idx}`}
                      className={`story-hud-party-slot ${mon.shiny ? 'is-shiny' : ''}`}
                      title={`${mon.nickname || mon.nameCn} Lv.${mon.level}${mon.abilityCn ? ` · ${mon.abilityCn}` : ''}`}
                    >
                      <PokemonSprite
                        speciesId={mon.speciesId}
                        num={mon.speciesNum || 25}
                        shiny={mon.shiny}
                        pixel={isPixel}
                        size={34}
                      />
                      <div className="story-hud-party-slot-meta">
                        <span className="story-hud-party-slot-name">
                          {mon.shiny ? '✨' : ''}
                          {(mon.nickname || mon.nameCn || '').slice(0, 5)}
                        </span>
                        <span className="story-hud-party-slot-lv">Lv.{mon.level}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 2. Structured Main/Side Quest Tracker & Next Objective */}
          {parsedEvent && (
            <div className="story-hud-event-box quest">
              <div className="story-hud-event-box-title">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Compass size={13} />
                  <span>{parsedEvent.isStructured ? '主支线追踪与当前目标' : '当前目标指引'}</span>
                </span>
                {parsedEvent.maxSideId && (
                  <span className="story-hud-report-stamp">支线游标 #{parsedEvent.maxSideId}</span>
                )}
              </div>
              <div className="story-hud-event-box-body">
                {parsedEvent.isStructured ? (
                  <div className="story-hud-quest-stack">
                    {parsedEvent.mainQuest && (
                      <div className="story-hud-quest-row is-main">
                        <span className="story-hud-quest-tag is-main">主线</span>
                        <span className="story-hud-quest-text">{parsedEvent.mainQuest.text}</span>
                        {parsedEvent.mainQuest.status && (
                          <span className={`story-hud-quest-state ${parsedEvent.mainQuest.status.includes('完') ? 'is-done' : ''}`}>
                            {parsedEvent.mainQuest.status}
                          </span>
                        )}
                      </div>
                    )}
                    {parsedEvent.sideQuests.map((sq, si) => (
                      <div key={si} className="story-hud-quest-row">
                        <span className="story-hud-quest-tag">支线</span>
                        <span className="story-hud-quest-text">{sq.text}</span>
                        {sq.status && (
                          <span className={`story-hud-quest-state ${sq.status.includes('完') ? 'is-done' : ''}`}>
                            {sq.status}
                          </span>
                        )}
                      </div>
                    ))}
                    {parsedEvent.focus && (
                      <div className="story-hud-quest-focus-bar">
                        <span>🎯 下一步：</span>
                        <strong>{parsedEvent.focus}</strong>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="is-quest-focus">{parsedEvent.plainText}</div>
                )}
              </div>
            </div>
          )}

          {/* 3. Gen 4 Style Structured Adventure Notebook (冒险笔记) + Turn State Deltas */}
          {(parsedProgress || deltaChips.length > 0) && (
            <div className="story-hud-event-box log">
              <div className="story-hud-event-box-title">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <BookOpen size={13} />
                  <span>冒险笔记</span>
                </span>
                <span className="story-hud-report-stamp">✓ 已写入宝可梦记录</span>
              </div>
              <div className="story-hud-event-box-body">
                {parsedProgress?.isStructured && (
                  <div className="story-hud-note-meta-grid">
                    {parsedProgress.timeSpan && (
                      <div className="story-hud-note-meta-cell">
                        <span className="story-hud-note-meta-k">⏱️ 时间推进</span>
                        <span className="story-hud-note-meta-v">{parsedProgress.timeSpan}</span>
                      </div>
                    )}
                    {parsedProgress.detailLocation && (
                      <div className="story-hud-note-meta-cell">
                        <span className="story-hud-note-meta-k">📍 具体地点</span>
                        <span className="story-hud-note-meta-v">{parsedProgress.detailLocation}</span>
                      </div>
                    )}
                    {parsedProgress.mainProgress && (
                      <div className="story-hud-note-meta-cell">
                        <span className="story-hud-note-meta-k">🏆 主线推进</span>
                        <span className="story-hud-note-meta-v">{parsedProgress.mainProgress}</span>
                      </div>
                    )}
                    {parsedProgress.completedEvents && !/^无$/.test(parsedProgress.completedEvents) && (
                      <div className="story-hud-note-meta-cell is-done">
                        <span className="story-hud-note-meta-k">🏁 完结事项</span>
                        <span className="story-hud-note-meta-v">{parsedProgress.completedEvents}</span>
                      </div>
                    )}
                  </div>
                )}

                {parsedProgress && parsedProgress.summaryItems.length > 0 && (
                  <ul className="story-hud-notebook-list">
                    {parsedProgress.summaryItems.map((line, i) => (
                      <li key={i} className="story-hud-notebook-item">
                        <span className="story-hud-notebook-bullet" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {deltaChips.length > 0 && (
                  <div className="story-hud-delta-chips">
                    {deltaChips.map((ch, i) => (
                      <span key={i} className={`story-hud-delta-chip tone-${ch.tone}`}>
                        <span>{ch.icon}</span>
                        <span>{ch.text}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/** Theme-integrated Proofread / Self-Review collapsible pill */
export const StoryProofreadCard: React.FC<{
  report?: string;
  appliedPatches?: { old: string; next: string }[];
}> = ({ report, appliedPatches }) => {
  const [open, setOpen] = useState(false);
  if (!report && (!appliedPatches || appliedPatches.length === 0)) return null;
  const count = appliedPatches?.length || 0;

  return (
    <div className="story-hud-proofread-wrap">
      <button type="button" className="story-hud-proofread-btn" onClick={() => setOpen(v => !v)}>
        <CheckCircle2 size={12} />
        <span>尾段文字自校 · {count > 0 ? `已静默精修 ${count} 处` : '复核通过'}</span>
        {open ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
      </button>
      {open && (
        <div className="story-hud-proofread-body">
          {appliedPatches && appliedPatches.length > 0 && (
            <div style={{ marginBottom: 6 }}>
              {appliedPatches.map((p, i) => (
                <div key={i} style={{ marginBottom: 4 }}>
                  <div style={{ opacity: 0.7, textDecoration: 'line-through' }}>旧：{p.old}</div>
                  <div style={{ color: 'var(--success)' }}>新：{p.next}</div>
                </div>
              ))}
            </div>
          )}
          {report && <div style={{ whiteSpace: 'pre-wrap' }}>{report}</div>}
        </div>
      )}
    </div>
  );
};

const OPTION_ACCENTS = ['#f59e0b', '#38bdf8', '#f472b6', '#a78bfa', '#34d399', '#fb7185'];

/** Preset <options> / <action_options> / <choices> interactive quick-action bar */
export const StoryOptionsCard: React.FC<{
  options: StoryActionOption[];
  defaultOpen?: boolean;
  disabled?: boolean;
  onFill: (text: string) => void;
  onSend: (text: string) => void;
}> = ({ options, defaultOpen = true, disabled = false, onFill, onSend }) => {
  const [open, setOpen] = useState(defaultOpen);
  if (!options || options.length === 0) return null;

  return (
    <div className="story-hud-widget story-hud-options-card">
      <div className="story-hud-options-header" onClick={() => setOpen(v => !v)}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <Compass size={14} color="var(--accent)" />
          <span style={{ fontWeight: 900, fontSize: 12.5 }}>⏩ 预设行动选项</span>
          <span className="story-hud-count-pill">{options.length} 条 · 点击填入或一键发送</span>
        </div>
        <button type="button" className="btn" style={{ padding: '2px 7px', fontSize: 11 }}>
          {open ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
        </button>
      </div>

      {open && (
        <div className="story-hud-options-list">
          {options.map((opt, idx) => {
            const dotColor = OPTION_ACCENTS[idx % OPTION_ACCENTS.length];
            return (
              <div key={`${opt.index}_${idx}`} className="story-hud-option-row">
                <button
                  type="button"
                  className="story-hud-option-main"
                  disabled={disabled}
                  title="点击填入下方输入框（可先修改再发送）"
                  onClick={() => onFill(opt.text)}
                >
                  <span className="story-hud-option-badge" style={{ borderColor: dotColor, color: dotColor }}>
                    {opt.label}
                  </span>
                  <span className="story-hud-option-text">{opt.text}</span>
                  <span className="story-hud-option-hint">
                    <CornerDownLeft size={11} /> 填入
                  </span>
                </button>
                <button
                  type="button"
                  className="btn btn-primary story-hud-option-send"
                  disabled={disabled}
                  title="直接发送这条选项推进剧情"
                  onClick={() => onSend(opt.text)}
                >
                  <Send size={11} /> 发送
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
