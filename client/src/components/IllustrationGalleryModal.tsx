import React, { useMemo, useState } from 'react';
import { Download, Image as ImageIcon, Search, Trash2, X, ZoomIn } from 'lucide-react';
import type { GameSave, StoryIllustrationItem } from '@shared/types';
import { api } from '../api';
import { sfx } from '../utils/sfx';
import { resolveIllustrationUrl } from '../utils/mobile-runtime';

interface FlatGalleryItem {
  floorNo: number;
  messageId: string;
  messageTime: string;
  item: StoryIllustrationItem;
}

interface IllustrationGalleryModalProps {
  save: GameSave;
  onSaveUpdated: (save: GameSave) => void;
  onClose: () => void;
  showToast: (msg: string) => void;
}

export const IllustrationGalleryModal: React.FC<IllustrationGalleryModalProps> = ({
  save,
  onSaveUpdated,
  onClose,
  showToast,
}) => {
  const [search, setSearch] = useState('');
  const [lightbox, setLightbox] = useState<FlatGalleryItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const allItems = useMemo<FlatGalleryItem[]>(() => {
    const out: FlatGalleryItem[] = [];
    let aiFloor = 0;
    for (const msg of save.messages || []) {
      if (msg.role === 'assistant') aiFloor++;
      const list = msg.illustrations || [];
      for (const item of list) {
        if (item.imageUrl) {
          out.push({
            floorNo: aiFloor || 1,
            messageId: msg.id,
            messageTime: msg.timestamp,
            item,
          });
        }
      }
    }
    return out.reverse(); // newest first
  }, [save.messages]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter(entry => {
      const it = entry.item;
      return (
        (it.caption || '').toLowerCase().includes(q) ||
        (it.scenePrompt || '').toLowerCase().includes(q) ||
        (it.styleName || '').toLowerCase().includes(q) ||
        String(entry.floorNo).includes(q)
      );
    });
  }, [allItems, search]);

  const handleDelete = async (entry: FlatGalleryItem) => {
    setBusyId(entry.item.id);
    try {
      const res = await api.deleteStoryIllustration(save.id, entry.messageId, entry.item.id);
      onSaveUpdated(res.save);
      if (lightbox?.item.id === entry.item.id) setLightbox(null);
      sfx.play('click');
      showToast('已删除该张插图');
    } catch (err: any) {
      showToast(`删除插图失败：${err?.message || err}`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDownload = (entry: FlatGalleryItem) => {
    if (!entry.item.imageUrl) return;
    const a = document.createElement('a');
    a.href = entry.item.imageUrl;
    const safeCap = (entry.item.caption || `floor_${entry.floorNo}`).replace(/[\\/:*?"<>|]/g, '_').slice(0, 32);
    a.download = `${save.name}_第${entry.floorNo}楼_${safeCap}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    sfx.play('confirm');
  };

  return (
    <div className="modal-backdrop" style={{ zIndex: 1060 }} onClick={onClose}>
      <div
        className="modal-panel"
        style={{
          width: 'min(980px, 96vw)',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ImageIcon size={20} color="var(--accent)" />
            <div>
              <div style={{ fontWeight: 900, fontSize: 16 }}>
                🖼️ 旅途插图总览 · {save.name}
                <span className="tag-badge" style={{ marginLeft: 8, fontSize: 11.5 }}>
                  共 {allItems.length} 张
                </span>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                集中浏览当前存档所有楼层生成的 NovelAI 剧情插图，支持大图查看、导出 PNG 与单张清理
              </div>
            </div>
          </div>
          <button type="button" className="btn" style={{ padding: '4px 10px' }} onClick={onClose}>
            <X size={14} /> 关闭
          </button>
        </div>

        {/* Filter bar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 220 }}>
            <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              className="input"
              style={{ paddingLeft: 28, fontSize: 12.5 }}
              placeholder="按楼层号、场景描述、画风名称或提示词关键词筛选..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          {search && (
            <button type="button" className="btn" style={{ fontSize: 12 }} onClick={() => setSearch('')}>
              清空筛选
            </button>
          )}
        </div>

        {/* Grid */}
        <div style={{ flex: 1, overflowY: 'auto', paddingRight: 4 }}>
          {filtered.length === 0 ? (
            <div className="card" style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)' }}>
              {allItems.length === 0
                ? '当前存档还没有生成过剧情插图，可在任意剧情楼层点击「🎨 插图」或开启自动生图体验。'
                : '没有符合筛选条件的插图。'}
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
              {filtered.map(entry => (
                <div
                  key={`${entry.messageId}_${entry.item.id}`}
                  className="card"
                  style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}
                >
                  <div
                    style={{
                      position: 'relative',
                      borderRadius: 8,
                      overflow: 'hidden',
                      background: 'var(--bg-subtle)',
                      aspectRatio: '4 / 3',
                      cursor: 'pointer',
                    }}
                    onClick={() => {
                      sfx.play('click');
                      setLightbox(entry);
                    }}
                  >
                    <img
                      src={resolveIllustrationUrl(entry.item.imageUrl)}
                      alt={entry.item.caption || '剧情插图'}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                      loading="lazy"
                    />
                    <span
                      style={{
                        position: 'absolute',
                        left: 6,
                        top: 6,
                        padding: '2px 6px',
                        borderRadius: 6,
                        background: 'rgba(0,0,0,0.68)',
                        color: '#fff',
                        fontSize: 10.5,
                        fontWeight: 800,
                      }}
                    >
                      第 {entry.floorNo} 楼
                    </span>
                    <span
                      style={{
                        position: 'absolute',
                        right: 6,
                        bottom: 6,
                        padding: '2px 6px',
                        borderRadius: 6,
                        background: 'rgba(0,0,0,0.6)',
                        color: '#fff',
                        fontSize: 10,
                      }}
                    >
                      {entry.item.width}×{entry.item.height}
                    </span>
                  </div>

                  <div style={{ fontSize: 12, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={entry.item.caption}>
                    {entry.item.caption || '剧情插图'}
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {entry.item.styleName || entry.item.model}
                    </span>
                    {entry.item.seed && <span>Seed:{entry.item.seed}</span>}
                  </div>
                  <div style={{ display: 'flex', gap: 5, marginTop: 'auto' }}>
                    <button
                      type="button"
                      className="btn"
                      style={{ flex: 1, fontSize: 11, padding: '3px 6px' }}
                      onClick={() => setLightbox(entry)}
                    >
                      <ZoomIn size={11} /> 查看
                    </button>
                    <button
                      type="button"
                      className="btn"
                      style={{ fontSize: 11, padding: '3px 7px' }}
                      title="下载 PNG"
                      onClick={() => handleDownload(entry)}
                    >
                      <Download size={11} />
                    </button>
                    <button
                      type="button"
                      className="btn"
                      style={{ fontSize: 11, padding: '3px 7px', color: 'var(--danger)' }}
                      title="删除此图"
                      disabled={busyId === entry.item.id}
                      onClick={() => handleDelete(entry)}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Lightbox */}
        {lightbox && (
          <div
            className="modal-backdrop"
            style={{ zIndex: 1100, background: 'rgba(0,0,0,0.82)' }}
            onClick={() => setLightbox(null)}
          >
            <div
              className="card"
              style={{
                maxWidth: 'min(92vw, 1040px)',
                maxHeight: '90vh',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                padding: 14,
                overflowY: 'auto',
              }}
              onClick={e => e.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 14 }}>
                  第 {lightbox.floorNo} 楼 · {lightbox.item.caption || '剧情插图'}
                </strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="btn btn-primary" style={{ fontSize: 12, padding: '4px 10px' }} onClick={() => handleDownload(lightbox)}>
                    <Download size={12} /> 导出 PNG
                  </button>
                  <button type="button" className="btn" style={{ fontSize: 12, padding: '4px 10px' }} onClick={() => setLightbox(null)}>
                    <X size={12} /> 关闭
                  </button>
                </div>
              </div>
              <img
                src={resolveIllustrationUrl(lightbox.item.imageUrl)}
                alt={lightbox.item.caption || '剧情插图'}
                style={{ maxWidth: '100%', maxHeight: '62vh', objectFit: 'contain', borderRadius: 8, background: '#0f172a' }}
              />
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div>
                  画风：<strong>{lightbox.item.styleName || '默认'}</strong> · 模型：{lightbox.item.model} · 尺寸：{lightbox.item.width}×{lightbox.item.height}
                  {lightbox.item.seed ? ` · Seed：${lightbox.item.seed}` : ''}
                </div>
                {lightbox.item.scenePrompt && (
                  <div style={{ background: 'var(--bg-subtle)', padding: '6px 8px', borderRadius: 6, fontFamily: 'monospace', fontSize: 11, maxHeight: 110, overflowY: 'auto', wordBreak: 'break-word' }}>
                    {lightbox.item.scenePrompt}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
