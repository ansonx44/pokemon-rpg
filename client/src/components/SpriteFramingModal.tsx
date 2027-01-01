import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, Move, RotateCcw, Save, X, ZoomIn } from 'lucide-react';
import type { SpriteFramingOverride } from '@shared/types';
import { getPokemonSpriteCandidates } from '@shared/constants';
import { normalizeSpriteScale } from '@shared/ui-themes';
import { useAppStore } from '../store';
import {
  PokemonSprite,
  probeAlphaTrimForUrl,
  resolveBoxSpriteTransform,
  type AutoTrimMetrics,
} from './PokemonSprite';

interface SpriteFramingModalProps {
  speciesId: string;
  speciesNum?: number;
  nameCn: string;
  shiny?: boolean;
  onClose: () => void;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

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
  const spriteScale = normalizeSpriteScale(config.spriteScale);

  const primaryUrl = useMemo(
    () => getPokemonSpriteCandidates(speciesId, speciesNum, { shiny, pixel: isPixel })[0] || '',
    [speciesId, speciesNum, shiny, isPixel],
  );
  const [trimMetrics, setTrimMetrics] = useState<AutoTrimMetrics | null>(null);

  useEffect(() => {
    let cancelled = false;
    void probeAlphaTrimForUrl(primaryUrl, { num: speciesNum, shiny, pixel: isPixel }).then(res => {
      if (!cancelled) setTrimMetrics(res);
    });
    return () => {
      cancelled = true;
    };
  }, [primaryUrl, speciesNum, shiny, isPixel]);

  const existing = (cleanKey && config.spriteFramingOverrides?.[cleanKey]) || null;

  // Convert legacy v1 saved offsets smoothly into v2 focal-locked 1x image space on open
  const initialOffsets = useMemo(() => {
    if (!existing) return { zoom: 1, offsetX: 0, offsetY: 0 };
    if (existing.v === 2) {
      return {
        zoom: clamp(existing.zoom ?? 1, 0.5, 3.5),
        offsetX: clamp(Math.round(existing.offsetX ?? 0), -65, 65),
        offsetY: clamp(Math.round(existing.offsetY ?? 0), -65, 65),
      };
    }
    const approxDiv = Math.max(1, (existing.zoom ?? 1) * (spriteScale / 100));
    return {
      zoom: clamp(existing.zoom ?? 1, 0.5, 3.5),
      offsetX: clamp(Math.round((existing.offsetX ?? 0) / approxDiv), -65, 65),
      offsetY: clamp(Math.round((existing.offsetY ?? 0) / approxDiv), -65, 65),
    };
  }, [existing, spriteScale]);

  const [zoom, setZoom] = useState<number>(initialOffsets.zoom);
  const [offsetX, setOffsetX] = useState<number>(initialOffsets.offsetX);
  const [offsetY, setOffsetY] = useState<number>(initialOffsets.offsetY);
  const [saving, setSaving] = useState(false);

  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const livePreview: SpriteFramingOverride = {
    v: 2,
    zoom,
    offsetX,
    offsetY,
  };

  const currentTransform = resolveBoxSpriteTransform({
    trimMetrics,
    spriteScalePercent: spriteScale,
    activeOverride: livePreview,
  });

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
    // Exact 1:1 screen-pixel tracking regardless of current zoom multiplier!
    const effScale = Math.max(0.5, currentTransform.totalScale);
    const dx = ((e.clientX - dragRef.current.startX) / (116 * effScale)) * 100;
    const dy = ((e.clientY - dragRef.current.startY) / (116 * effScale)) * 100;
    setOffsetX(clamp(Math.round(dragRef.current.origX + dx), -65, 65));
    setOffsetY(clamp(Math.round(dragRef.current.origY + dy), -65, 65));
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleWheelZoom = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.08 : -0.08;
    setZoom(prev => Number(clamp(prev + delta, 0.5, 3.5).toFixed(2)));
  };

  const handleFocusHeadPreset = () => {
    setZoom(1.75);
    setOffsetX(0);
    setOffsetY(22);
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
          v: 2,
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
          width: 'min(500px, 94vw)',
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 13,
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
          图鉴、详情页、队伍卡片与剧情对话头像现已 100% 同步同一取景构图（焦点锁定缩放：把脸拖到框中央后，放大缩小永远围绕脸部中心不跑偏；支持按住大图直接拖拽或滚轮缩放）。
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
              onWheel={handleWheelZoom}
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
              title="按住拖拽调整焦点，滚轮直接缩放"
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
              <Move size={11} /> 图鉴框 (拖拽 / 滚轮)
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              <div
                style={{
                  width: 82,
                  height: 82,
                  borderRadius: 13,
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
                  size={76}
                  framingOverridePreview={livePreview}
                />
              </div>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>详情页顶栏</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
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

              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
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
                    framingOverridePreview={livePreview}
                  />
                </div>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>剧情对话头像</span>
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleFocusHeadPreset}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5 }}
          >
            <Crosshair size={13} /> 一键聚焦头部特写
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setZoom(1);
              setOffsetX(0);
              setOffsetY(0);
            }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5 }}
          >
            <RotateCcw size={13} /> 预览默认全身居中
          </button>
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
              max={3.5}
              step={0.05}
              value={zoom}
              onChange={e => setZoom(Number(e.target.value))}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>水平焦点偏移 (X)</span>
              <strong>{offsetX > 0 ? `+${offsetX}%` : `${offsetX}%`}</strong>
            </div>
            <input
              type="range"
              min={-65}
              max={65}
              step={1}
              value={offsetX}
              onChange={e => setOffsetX(Number(e.target.value))}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>垂直焦点偏移 (Y)</span>
              <strong>{offsetY > 0 ? `+${offsetY}%` : `${offsetY}%`}</strong>
            </div>
            <input
              type="range"
              min={-65}
              max={65}
              step={1}
              value={offsetY}
              onChange={e => setOffsetY(Number(e.target.value))}
            />
          </label>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 4 }}>
          <button className="btn btn-sm" onClick={handleReset} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <RotateCcw size={14} /> 清除专属调整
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
