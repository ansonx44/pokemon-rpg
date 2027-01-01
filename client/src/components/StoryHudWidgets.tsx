import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Heart, Sparkles, Star, BookOpen, Eye, EyeOff, CheckCircle2, Compass, Send, CornerDownLeft } from 'lucide-react';
import type { StoryActionOption } from '@shared/types';

interface ParsedCharacterStatus {
  name: string;
  headerNote: string;
  publicFields: { icon: string; label: string; value: string }[];
  intimateFields: { icon: string; label: string; value: string }[];
  rawFallback?: string;
}

const FIELD_PATTERNS: { icon: string; label: string; intimate?: boolean }[] = [
  { icon: '👤', label: '当前行动' },
  { icon: '👗', label: '当前服装' },
  { icon: '🚺', label: '体型' },
  { icon: '🌹', label: '肌肤' },
  { icon: '🌙', label: '整体气质' },
  { icon: '🙋', label: '姿势' },
  { icon: '❤️', label: '内心想法' },
  { icon: '🌸', label: '体香' },
  { icon: '🧠', label: '情欲', intimate: false },
  { icon: '🍓', label: '乳香前端', intimate: true },
  { icon: '💧', label: '前穴幽谷', intimate: true },
  { icon: '🤰', label: '孕育温床', intimate: true },
  { icon: '🛌', label: '生理节律', intimate: true },
  { icon: '🗓️', label: '最近', intimate: true },
  { icon: '📜', label: '情欲烙印', intimate: true },
];

function parseSpecialStatusText(raw: string): ParsedCharacterStatus[] {
  const cleaned = (raw || '')
    .replace(/^<\/?special_status[^>]*>/gi, '')
    .replace(/<\/?special_status[^>]*>$/gi, '')
    .replace(/^【在场女性NPC专属状态栏】\s*/i, '')
    .replace(/\s*\*{3,}\s*$/, '')
    .trim();
  if (!cleaned) return [];

  // Split by [角色名] ... [/角色名] blocks (also fault-tolerant when closing [/角色名] is missing/truncated!)
  const blocks: { name: string; body: string }[] = [];
  const closedRe = /\[([^\[\]\/\n]{1,24})\]([\s\S]*?)\[\/\1\]/g;
  let m: RegExpExecArray | null;
  let lastEnd = 0;
  while ((m = closedRe.exec(cleaned)) !== null) {
    blocks.push({ name: m[1].trim(), body: m[2].trim() });
    lastEnd = closedRe.lastIndex;
  }

  // Handle any trailing unclosed [角色名] ... block (e.g. truncated before [/角色名])
  const remainder = cleaned.slice(lastEnd).replace(/^\s*\*{3,}\s*/, '').trim();
  if (remainder) {
    const unclosedRe = /\[([^\[\]\/\n]{1,24})\]([\s\S]*?)(?=\[[^\[\]\/\n]{1,24}\]\s*(?:[^\s\[]|$)|$)/g;
    let um: RegExpExecArray | null;
    while ((um = unclosedRe.exec(remainder)) !== null) {
      const b = um[2].replace(/\s*\*{3,}\s*$/, '').trim();
      if (b) blocks.push({ name: um[1].trim(), body: b });
    }
  }

  if (blocks.length === 0) {
    blocks.push({ name: '在场角色', body: cleaned });
  }

  // Known field boundary tokens to split inline emoji-delimited fields cleanly
  const splitRe =
    /(👤\s*当前行动[:：]|👗\s*当前服装[:：]|🚺\s*体型[:：]|🌹\s*肌肤[:：]|🌙\s*整体气质[:：]|🙋\s*姿势[:：]|❤️?\s*内心想法[:：]|🌸\s*体香[:：]|🧠\s*[^:：\n]{1,18}[:：]|🍓\s*[^:：\n]{1,14}[:：]|💧\s*[^:：\n]{1,14}[:：]|🤰\s*[^:：\n]{1,14}[:：]|🛌\s*[^:：\n]{1,14}[:：]|🗓️?\s*[^:：\n]{1,18}[:：]|📜\s*[^:：\n]{1,14}[:：])/g;

  return blocks.map(blk => {
    const parts = blk.body.split(splitRe);
    const headerNote = (parts[0] || '').trim();
    const publicFields: { icon: string; label: string; value: string }[] = [];
    const intimateFields: { icon: string; label: string; value: string }[] = [];

    for (let i = 1; i < parts.length; i += 2) {
      const token = (parts[i] || '').trim();
      const val = (parts[i + 1] || '').trim();
      if (!val) continue;

      const matchedMeta = FIELD_PATTERNS.find(fp => token.includes(fp.icon) || token.includes(fp.label));
      const cleanLabel = token.replace(/[:：]\s*$/, '');
      const icon = matchedMeta?.icon || cleanLabel.slice(0, 2);
      const label = cleanLabel.replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, '').trim() || cleanLabel;
      const item = { icon, label, value: val };

      if (matchedMeta?.intimate) intimateFields.push(item);
      else publicFields.push(item);
    }

    return {
      name: blk.name,
      headerNote,
      publicFields,
      intimateFields,
      rawFallback: publicFields.length === 0 && intimateFields.length === 0 ? blk.body : undefined,
    };
  });
}

/** Theme-integrated Female NPC Special Status Card */
export const StorySpecialStatusCard: React.FC<{ content: string }> = ({ content }) => {
  const chars = useMemo(() => parseSpecialStatusText(content), [content]);
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [showIntimate, setShowIntimate] = useState(false);

  if (chars.length === 0) return null;
  const cur = chars[Math.min(activeIdx, chars.length - 1)];

  return (
    <div className="story-hud-widget story-hud-status-card">
      <div className="story-hud-status-header" onClick={() => setOpen(v => !v)}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
          <Heart size={14} className="story-hud-heart-icon" />
          <strong>在场角色专属状态栏</strong>
          <span className="story-hud-count-pill">{chars.map(c => c.name).join(' · ')}</span>
        </div>
        <button type="button" className="story-hud-mini-toggle">
          {open ? (
            <>收起 <ChevronUp size={13} /></>
          ) : (
            <>展开 <ChevronDown size={13} /></>
          )}
        </button>
      </div>

      {open && (
        <div className="story-hud-status-body">
          {chars.length > 1 && (
            <div className="story-hud-char-tabs">
              {chars.map((c, idx) => (
                <button
                  key={c.name + idx}
                  type="button"
                  className={`story-hud-char-tab ${idx === activeIdx ? 'active' : ''}`}
                  onClick={() => setActiveIdx(idx)}
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}

          {cur.headerNote && (
            <div className="story-hud-char-subtitle">{cur.headerNote}</div>
          )}

          {cur.rawFallback ? (
            <div style={{ whiteSpace: 'pre-wrap', fontSize: 12.5, lineHeight: 1.7 }}>{cur.rawFallback}</div>
          ) : (
            <>
              <div className="story-hud-field-grid">
                {cur.publicFields.map((f, idx) => {
                  const isWide = f.label.includes('内心想法') || f.label.includes('当前服装') || f.value.length > 42;
                  return (
                    <div
                      key={f.label + idx}
                      className={`story-hud-field-item ${isWide ? 'wide' : ''} ${f.label.includes('内心想法') ? 'thought-highlight' : ''}`}
                    >
                      <div className="story-hud-field-label">
                        <span>{f.icon}</span> {f.label}
                      </div>
                      <div className="story-hud-field-val">{f.value}</div>
                    </div>
                  );
                })}
              </div>

              {cur.intimateFields.length > 0 && (
                <div className="story-hud-intimate-section">
                  <button
                    type="button"
                    className="story-hud-intimate-toggle"
                    onClick={() => setShowIntimate(v => !v)}
                  >
                    {showIntimate ? <EyeOff size={12} /> : <Eye size={12} />}
                    {showIntimate ? '收起私密状态详情' : `展开私密状态详情 (${cur.intimateFields.length} 项)`}
                  </button>
                  {showIntimate && (
                    <div className="story-hud-field-grid" style={{ marginTop: 8 }}>
                      {cur.intimateFields.map((f, idx) => (
                        <div key={f.label + idx} className={`story-hud-field-item ${f.value.length > 36 ? 'wide' : ''}`}>
                          <div className="story-hud-field-label">
                            <span>{f.icon}</span> {f.label}
                          </div>
                          <div className="story-hud-field-val">{f.value}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};

/** Theme-integrated Event & Progress Log Card */
export const StoryEventProgressCard: React.FC<{ currentEvent?: string; progressSummary?: string }> = ({
  currentEvent,
  progressSummary,
}) => {
  const [open, setOpen] = useState(false);
  if (!currentEvent && !progressSummary) return null;

  return (
    <div className="story-hud-widget story-hud-event-wrap">
      <button type="button" className="story-hud-event-trigger" onClick={() => setOpen(v => !v)}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Star size={13} />
          <span>事件指引 &amp; 场记存档 Log</span>
        </span>
        {open ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
      </button>

      {open && (
        <div className="story-hud-event-drawer">
          {currentEvent && (
            <div className="story-hud-event-box quest">
              <div className="story-hud-event-box-title">
                <Sparkles size={12} /> 当前任务指引
              </div>
              <div className="story-hud-event-box-body">{currentEvent}</div>
            </div>
          )}
          {progressSummary && (
            <div className="story-hud-event-box log">
              <div className="story-hud-event-box-title">
                <BookOpen size={12} /> 场记存档 Log
              </div>
              <div className="story-hud-event-box-body">{progressSummary}</div>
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
