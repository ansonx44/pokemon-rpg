import React, { useRef, useState } from 'react';
import { Move, RotateCcw, Save, X, ZoomIn } from 'lucide-react';
import type { SpriteFramingOverride } from '@shared/types';
import { useAppStore } from '../store';
import { PokemonSprite } from './PokemonSprite';

interface SpriteFramingModalProps {
  speciesId: string;
  speciesNum?: number;
  nameCn: string;
  shiny?: boolean;
  onClose: () => void;
}

export const SpriteFramingModal: React.FC<SpriteFramingModalProps> = ({
  speciesId,
  speciesNum = 25,
  nameCn,
  shiny = false,
  onClose,
}) => {
  const cleanKey = (speciesId || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const config = useAppStore(s => s.config);
  const updateConfig = useAppStore(s => s.updateConfig);
  const showToast = useAppStore(s => s.showToast);
  const isPixel = config.spriteStyle === 'pixel';

  const existing = (cleanKey && config.spriteFramingOverrides?.[cleanKey]) || null;
  const [zoom, setZoom] = useState<number>(existing?.zoom ?? 1);
  const [offsetX, setOffsetX] = useState<number>(existing?.offsetX ?? 0);
  const [offsetY, setOffsetY] = useState<number>(existing?.offsetY ?? 0);
  const [saving, setSaving] = useState(false);

  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const livePreview: SpriteFramingOverride = {
    zoom,
    offsetX,
    offsetY,
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: offsetX,
      origY: offsetY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = ((e.clientX - dragRef.current.startX) / 128) * 100;
    const dy = ((e.clientY - dragRef.current.startY) / 128) * 100;
    setOffsetX(Math.max(-45, Math.min(45, Math.round(dragRef.current.origX + dx))));
    setOffsetY(Math.max(-45, Math.min(45, Math.round(dragRef.current.origY + dy))));
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleSave = async () => {
    if (!cleanKey) return;
    setSaving(true);
    try {
      const nextMap = { ...(config.spriteFramingOverrides || {}) };
      if (Math.abs(zoom - 1) < 0.02 && Math.abs(offsetX) < 1 && Math.abs(offsetY) < 1) {
        delete nextMap[cleanKey];
      } else {
        nextMap[cleanKey] = {
          zoom: Number(zoom.toFixed(2)),
          offsetX: Math.round(offsetX),
          offsetY: Math.round(offsetY),
        };
      }
      await updateConfig({ spriteFramingOverrides: nextMap });
      showToast(`已保存【${nameCn}】的独立头像显示范围与大小！`);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
    if (cleanKey && config.spriteFramingOverrides?.[cleanKey]) {
      const nextMap = { ...config.spriteFramingOverrides };
      delete nextMap[cleanKey];
      await updateConfig({ spriteFramingOverrides: nextMap });
      showToast(`已恢复【${nameCn}】为智能自动裁切居中！`);
    }
  };

  return (
    <div
      className="modal-backdrop"
      style={{ zIndex: 1350 }}
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="card"
        style={{
          width: 'min(480px, 94vw)',
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontWeight: 800, fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
            <ZoomIn size={18} />
            单独调整宝可梦显示范围 · {nameCn}
          </div>
          <button className="btn btn-sm" onClick={onClose} title="关闭">
            <X size={15} />
          </button>
        </div>

        <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
          固定外框尺寸不变，仅缩放与平移框内的宝可梦主体（全局已内置透明像素自动去白边，可在此针对该宝可梦单独微调，按住大图可直接拖拽移位）。
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-around',
            gap: 14,
            padding: '14px 12px',
            borderRadius: 12,
            background: 'var(--bg-soft, rgba(148,163,184,0.12))',
            border: '1px solid var(--border)',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              style={{
                width: 124,
                height: 124,
                borderRadius: 14,
                border: '2px dashed var(--accent, #3b82f6)',
                background: 'var(--card-bg, #fff)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'grab',
                touchAction: 'none',
              }}
              title="按住拖拽可调整宝可梦在框内的位置"
            >
              <PokemonSprite
                speciesId={speciesId}
                num={speciesNum}
                shiny={shiny}
                pixel={isPixel}
                size={116}
                framingOverridePreview={livePreview}
              />
            </div>
            <span style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
              <Move size={11} /> 图鉴框 (可拖拽)
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              <div
                style={{
                  width: 58,
                  height: 58,
                  borderRadius: 12,
                  border: '1.5px solid var(--border)',
                  background: 'var(--card-bg, #fff)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <PokemonSprite
                  speciesId={speciesId}
                  num={speciesNum}
                  shiny={shiny}
                  pixel={isPixel}
                  size={52}
                  framingOverridePreview={livePreview}
                />
              </div>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>队伍卡片</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              <div
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 11,
                  border: '1.5px solid #38bdf8',
                  background: 'var(--card-bg, #fff)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <PokemonSprite
                  speciesId={speciesId}
                  num={speciesNum}
                  shiny={shiny}
                  pixel={isPixel}
                  size={38}
                  disableUserScale
                  framingOverridePreview={livePreview}
                />
              </div>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>剧情对话头像</span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>框内宝可梦缩放倍率</span>
              <strong>{Math.round(zoom * 100)}%</strong>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.5}
              step={0.05}
              value={zoom}
              onChange={e => setZoom(Number(e.target.value))}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>水平偏移 (X)</span>
              <strong>{offsetX > 0 ? `+${offsetX}%` : `${offsetX}%`}</strong>
            </div>
            <input
              type="range"
              min={-45}
              max={45}
              step={1}
              value={offsetX}
              onChange={e => setOffsetX(Number(e.target.value))}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>垂直偏移 (Y)</span>
              <strong>{offsetY > 0 ? `+${offsetY}%` : `${offsetY}%`}</strong>
            </div>
            <input
              type="range"
              min={-45}
              max={45}
              step={1}
              value={offsetY}
              onChange={e => setOffsetY(Number(e.target.value))}
            />
          </label>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 4 }}>
          <button className="btn btn-sm" onClick={handleReset} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <RotateCcw size={14} /> 恢复自动居中
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-sm" onClick={onClose}>
              取消
            </button>
            <button
              className="btn btn-primary btn-sm"
              onClick={handleSave}
              disabled={saving}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <Save size={14} /> {saving ? '保存中…' : '保存专属调整'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
