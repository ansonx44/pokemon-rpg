import React, { useState } from 'react';
import {
  Dices,
  Download,
  Edit3,
  Image as ImageIcon,
  Maximize2,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { NaiStylePreset, StoryIllustrationItem } from '@shared/types';
import { resolveIllustrationUrl } from '../utils/mobile-runtime';

interface StoryIllustrationCardProps {
  messageId: string;
  items: StoryIllustrationItem[];
  loadingStatus?: string;
  inline?: boolean;
  styles: NaiStylePreset[];
  activeStyleId: string;
  onRerollImage: (messageId: string, item: StoryIllustrationItem, custom?: { prompt?: string; styleId?: string }) => void;
  onRerollPromptAndImage: (messageId: string, item?: StoryIllustrationItem) => void;
  onDelete: (messageId: string, illId: string) => void;
}

export const StoryIllustrationCard: React.FC<StoryIllustrationCardProps> = ({
  messageId,
  items,
  loadingStatus,
  inline = false,
  styles,
  activeStyleId,
  onRerollImage,
  onRerollPromptAndImage,
  onDelete,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [promptDraft, setPromptDraft] = useState('');
  const [styleDraft, setStyleDraft] = useState(activeStyleId);
  const [lightboxItem, setLightboxItem] = useState<StoryIllustrationItem | null>(null);

  if (!loadingStatus && (!items || items.length === 0)) return null;

  return (
    <div className={`story-ill-gallery ${inline ? 'inline-embedded' : ''}`}>
      {loadingStatus && (
        <div className="story-ill-loading card">
          <Sparkles size={15} color="var(--accent)" />
          <span>{loadingStatus}</span>
        </div>
      )}

      {items.map(item => {
        const isEditing = editingId === item.id;
        return (
          <div key={item.id} className="story-ill-card card">
            <div className="story-ill-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                <ImageIcon size={13} color="var(--accent)" style={{ flexShrink: 0 }} />
                <strong style={{ fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {item.caption || '剧情插图'}
                </strong>
                {item.styleName && (
                  <span className="tag-badge" style={{ fontSize: 10, flexShrink: 0 }}>
                    {item.styleName}
                  </span>
                )}
                {item.characters && item.characters.length > 0 && (
                  <span
                    className="tag-badge"
                    style={{ fontSize: 10, flexShrink: 0, borderColor: 'var(--purple)', color: 'var(--purple)' }}
                    title="采用 NovelAI V4/V5 独立角色提示词与网格坐标"
                  >
                    👥 {item.characters.length} 角色坐标
                  </span>
                )}
                <span style={{ fontSize: 10.5, color: 'var(--text-muted)', flexShrink: 0 }}>
                  {item.source === 'main_llm' ? '⚡主LLM生词' : item.source === 'manual' ? '✏️手动词' : '🧠独立LLM生词'}
                </span>
              </div>

              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '2px 7px', fontSize: 11 }}
                  disabled={Boolean(loadingStatus)}
                  title="保留当前场景提示词，换新随机种子重画"
                  onClick={() => onRerollImage(messageId, item)}
                >
                  <Dices size={11} /> 换种重绘
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '2px 7px', fontSize: 11 }}
                  disabled={Boolean(loadingStatus)}
                  title="让独立 LLM 重新挑选本层画面并生成新提示词后重画"
                  onClick={() => onRerollPromptAndImage(messageId, item)}
                >
                  <RefreshCw size={11} /> 重生词
                </button>
                <button
                  type="button"
                  className={`btn ${isEditing ? 'btn-primary' : ''}`}
                  style={{ padding: '2px 7px', fontSize: 11 }}
                  title="查看或手动修改英文提示词与画风预设"
                  onClick={() => {
                    if (isEditing) {
                      setEditingId(null);
                    } else {
                      setEditingId(item.id);
                      setPromptDraft(item.scenePrompt || '');
                      setStyleDraft(item.styleId || activeStyleId);
                    }
                  }}
                >
                  <Edit3 size={11} /> {isEditing ? '收起' : '提示词/画风'}
                </button>
                {item.imageUrl && (
                  <a
                    className="btn"
                    style={{ padding: '2px 7px', fontSize: 11, textDecoration: 'none' }}
                    href={resolveIllustrationUrl(item.imageUrl)}
                    download={`pokemon-rpg-${item.id}.png`}
                    title="保存原图 PNG"
                  >
                    <Download size={11} />
                  </a>
                )}
                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ padding: '2px 6px', fontSize: 11 }}
                  title="删除这张插图"
                  onClick={() => onDelete(messageId, item.id)}
                >
                  <Trash2 size={11} />
                </button>
              </div>
            </div>

            {item.imageUrl ? (
              <div className="story-ill-img-wrap" onClick={() => setLightboxItem(item)}>
                <img src={resolveIllustrationUrl(item.imageUrl)} alt={item.caption || '剧情插图'} loading="lazy" />
                <span className="story-ill-zoom-hint">
                  <Maximize2 size={12} /> 点击放大
                </span>
              </div>
            ) : item.status === 'error' ? (
              <div style={{ padding: '10px 12px', color: 'var(--danger)', fontSize: 12 }}>
                ❌ 生图失败：{item.error || '请检查 NovelAI Token 或网络后重试'}
              </div>
            ) : (
              <div style={{ padding: '10px 12px', fontSize: 12, color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span>已提取场景提示词，待 NovelAI 绘制（配置 NAI Token 后可一键出图）</span>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: '3px 10px', fontSize: 11.5 }}
                  disabled={Boolean(loadingStatus)}
                  onClick={() => onRerollImage(messageId, item)}
                >
                  <Sparkles size={12} /> 立即绘制
                </button>
              </div>
            )}

            {isEditing && (
              <div className="story-ill-editor">
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <label style={{ fontSize: 11.5, fontWeight: 700 }}>切换画风重绘：</label>
                  <select
                    className="select"
                    style={{ width: 240, padding: '3px 8px', fontSize: 11.5 }}
                    value={styleDraft}
                    onChange={e => setStyleDraft(e.target.value)}
                  >
                    {styles.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  {item.seed !== undefined && (
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {item.model} · {item.width}×{item.height} · Seed {item.seed}
                    </span>
                  )}
                </div>
                <textarea
                  className="textarea"
                  rows={3}
                  value={promptDraft}
                  onChange={e => setPromptDraft(e.target.value)}
                  placeholder="输入或微调英文 Danbooru 场景提示词..."
                />
                {item.anchorText && (
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                    <strong>📍 剧情挂载点 (&lt;regex&gt;)：</strong>「{item.anchorText}」
                  </div>
                )}
                {item.tagThink && (
                  <div
                    style={{
                      fontSize: 11,
                      color: 'var(--text-secondary)',
                      padding: '6px 9px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px dashed var(--border-color)',
                      background: 'rgba(148, 163, 184, 0.08)',
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    <strong>💭 索罗亚克导演思路 (Tag_think)：</strong>
                    {item.tagThink}
                  </div>
                )}
                {item.characters && item.characters.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--purple)' }}>
                      👥 NAI V4/V5 独立角色提示词与网格坐标（{item.characters.length} 角色）：
                    </div>
                    {item.characters.map((ch, cIdx) => (
                      <div
                        key={cIdx}
                        style={{
                          fontSize: 10.5,
                          padding: '5px 8px',
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid var(--border-color)',
                          background: 'rgba(167, 139, 250, 0.08)',
                          wordBreak: 'break-word',
                        }}
                      >
                        <strong>
                          角色 #{cIdx + 1}
                          {ch.centerCode ? ` · 位置 ${ch.centerCode}` : ''}
                          {typeof ch.x === 'number' && typeof ch.y === 'number' ? ` (${ch.x}, ${ch.y})` : ''}：
                        </strong>{' '}
                        <span>{ch.prompt}</span>
                        {ch.uc && (
                          <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>
                            UC: {ch.uc}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {item.finalPositivePrompt && (
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)', wordBreak: 'break-word' }}>
                    上次叠加画风后完整词：{item.finalPositivePrompt}
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                  <button type="button" className="btn" style={{ padding: '4px 10px', fontSize: 11.5 }} onClick={() => setEditingId(null)}>
                    取消
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ padding: '4px 12px', fontSize: 11.5 }}
                    disabled={Boolean(loadingStatus) || !promptDraft.trim()}
                    onClick={() => {
                      onRerollImage(messageId, item, { prompt: promptDraft.trim(), styleId: styleDraft });
                      setEditingId(null);
                    }}
                  >
                    <Sparkles size={12} /> 按修改后提示词/画风重绘
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}

      {/* Fullscreen Lightbox */}
      {lightboxItem?.imageUrl && (
        <div className="modal-backdrop" style={{ zIndex: 1120 }} onClick={() => setLightboxItem(null)}>
          <div
            className="modal-panel"
            style={{ width: 'min(1180px, 95vw)', maxHeight: '94vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div>
                <strong style={{ fontSize: 15 }}>🎨 {lightboxItem.caption || '剧情插图'}</strong>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  {lightboxItem.styleName} · {lightboxItem.model} · {lightboxItem.width}×{lightboxItem.height} · Seed {lightboxItem.seed}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <a
                  className="btn btn-primary"
                  style={{ padding: '5px 10px', fontSize: 12, textDecoration: 'none' }}
                  href={resolveIllustrationUrl(lightboxItem.imageUrl)}
                  download={`pokemon-rpg-${lightboxItem.id}.png`}
                >
                  <Download size={13} /> 下载原图
                </a>
                <button type="button" className="btn" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => setLightboxItem(null)}>
                  <X size={14} /> 关闭
                </button>
              </div>
            </div>
            <img
              src={resolveIllustrationUrl(lightboxItem.imageUrl)}
              alt={lightboxItem.caption || '剧情插图'}
              style={{ width: '100%', maxHeight: '72vh', objectFit: 'contain', borderRadius: 'var(--radius-sm)' }}
            />
            {lightboxItem.tagThink && (
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>
                <strong>💭 索罗亚克导演思路：</strong>
                {lightboxItem.tagThink}
              </div>
            )}
            {lightboxItem.characters && lightboxItem.characters.length > 0 && (
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', wordBreak: 'break-word' }}>
                <strong>👥 多角色坐标提示词：</strong>
                {lightboxItem.characters.map((ch, cIdx) => (
                  <div key={cIdx} style={{ marginTop: 3 }}>
                    #{cIdx + 1} [{ch.centerCode || `${ch.x},${ch.y}`}]: {ch.prompt}
                    {ch.uc ? ` (UC: ${ch.uc})` : ''}
                  </div>
                ))}
              </div>
            )}
            {lightboxItem.finalPositivePrompt && (
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', wordBreak: 'break-word' }}>
                <strong>完整正面词：</strong>
                {lightboxItem.finalPositivePrompt}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
