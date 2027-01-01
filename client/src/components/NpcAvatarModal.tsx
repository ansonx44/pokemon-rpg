import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, Image as ImageIcon, Move, RotateCcw, Save, Sliders, X } from 'lucide-react';
import type { SpriteFramingOverride } from '@shared/types';
import { useAppStore } from '../store';
import {
  cropAvatarDataUrl,
  getAutoHeadCropDefaults,
  readAvatarFileForCrop,
  resolveSpeakerAvatar,
  type SpeakerRegistry,
} from '../utils/speakerAvatars';
import { SpeakerAvatarBadge } from './StoryProseBlocks';

interface NpcAvatarModalProps {
  initialName: string;
  speakerRegistry: SpeakerRegistry;
  knownNpcs?: string[];
  isPixelSprite?: boolean;
  onClose: () => void;
  onOpenPokemonFraming?: (speciesId: string, speciesNum: number, nameCn: string, shiny?: boolean) => void;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export const NpcAvatarModal: React.FC<NpcAvatarModalProps> = ({
  initialName,
  speakerRegistry,
  knownNpcs = [],
  isPixelSprite = false,
  onClose,
  onOpenPokemonFraming,
}) => {
  const config = useAppStore(s => s.config);
  const updateConfig = useAppStore(s => s.updateConfig);
  const customAvatars = useAppStore(s => s.customAvatars);
  const setCustomAvatar = useAppStore(s => s.setCustomAvatar);
  const deleteCustomAvatar = useAppStore(s => s.deleteCustomAvatar);
  const showToast = useAppStore(s => s.showToast);

  const [nameDraft, setNameDraft] = useState(initialName);
  const [busy, setBusy] = useState(false);

  // Local file upload crop state (when uploading a brand new picture)
  const [cropSource, setCropSource] = useState<{
    dataUrl: string;
    width: number;
    height: number;
    zoom: number;
    focusX: number;
    focusY: number;
  } | null>(null);
  const [croppedPreview, setCroppedPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const targetKey = nameDraft.trim();
  const previewAv = useMemo(
    () =>
      targetKey
        ? resolveSpeakerAvatar(targetKey, speakerRegistry)
        : resolveSpeakerAvatar('新角色', speakerRegistry),
    [targetKey, speakerRegistry],
  );
  const hasUploaded = Boolean(targetKey && customAvatars[targetKey]);
  const isImageAvatar = previewAv.kind === 'custom_image' || previewAv.kind === 'trainer_sprite';

  // Existing manual framing override for this NPC/character
  const existingFraming =
    (targetKey && config.npcAvatarFramingOverrides?.[targetKey]) ||
    (previewAv.name && config.npcAvatarFramingOverrides?.[previewAv.name]) ||
    null;

  const defaultFramingForAvatar = useMemo(() => {
    if (existingFraming) {
      return {
        zoom: clamp(existingFraming.zoom ?? 1, 0.5, 4.5),
        offsetX: clamp(Math.round(existingFraming.offsetX ?? 0), -75, 75),
        offsetY: clamp(Math.round(existingFraming.offsetY ?? 0), -75, 75),
      };
    }
    if (previewAv.isTallPortrait) {
      return { zoom: 2.35, offsetX: 0, offsetY: 28 };
    }
    return { zoom: 1.0, offsetX: 0, offsetY: 0 };
  }, [existingFraming, previewAv.isTallPortrait]);

  const [framingActive, setFramingActive] = useState<boolean>(Boolean(existingFraming));
  const [zoom, setZoom] = useState<number>(defaultFramingForAvatar.zoom);
  const [offsetX, setOffsetX] = useState<number>(defaultFramingForAvatar.offsetX);
  const [offsetY, setOffsetY] = useState<number>(defaultFramingForAvatar.offsetY);

  // Sync framing state whenever user switches target NPC name
  useEffect(() => {
    setFramingActive(Boolean(existingFraming));
    setZoom(defaultFramingForAvatar.zoom);
    setOffsetX(defaultFramingForAvatar.offsetX);
    setOffsetY(defaultFramingForAvatar.offsetY);
  }, [targetKey, existingFraming, defaultFramingForAvatar]);

  // Live cropped preview when a local upload file is loaded
  useEffect(() => {
    if (!cropSource) {
      setCroppedPreview(null);
      return;
    }
    let alive = true;
    cropAvatarDataUrl(cropSource.dataUrl, {
      maxDim: 256,
      zoom: cropSource.zoom,
      focusX: cropSource.focusX,
      focusY: cropSource.focusY,
    })
      .then(url => {
        if (alive) setCroppedPreview(url);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [cropSource]);

  const liveFramingPreview: SpriteFramingOverride | null = framingActive
    ? { v: 2, zoom, offsetX, offsetY }
    : null;

  const dragRef = useRef<{
    mode: 'framing' | 'upload';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origZoom: number;
  } | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (cropSource) {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        mode: 'upload',
        startX: e.clientX,
        startY: e.clientY,
        origX: cropSource.focusX,
        origY: cropSource.focusY,
        origZoom: cropSource.zoom,
      };
      return;
    }
    if (!isImageAvatar) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const startZoom = framingActive ? zoom : defaultFramingForAvatar.zoom;
    const startXVal = framingActive ? offsetX : defaultFramingForAvatar.offsetX;
    const startYVal = framingActive ? offsetY : defaultFramingForAvatar.offsetY;
    if (!framingActive) {
      setFramingActive(true);
      setZoom(startZoom);
      setOffsetX(startXVal);
      setOffsetY(startYVal);
    }
    dragRef.current = {
      mode: 'framing',
      startX: e.clientX,
      startY: e.clientY,
      origX: startXVal,
      origY: startYVal,
      origZoom: startZoom,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    if (dragRef.current.mode === 'upload' && cropSource) {
      const sensitivity = 1 / (124 * Math.max(0.8, dragRef.current.origZoom));
      const nextFx = clamp(dragRef.current.origX - (e.clientX - dragRef.current.startX) * sensitivity, 0.05, 0.95);
      const nextFy = clamp(dragRef.current.origY - (e.clientY - dragRef.current.startY) * sensitivity, 0.05, 0.95);
      setCropSource(prev =>
        prev
          ? { ...prev, focusX: Number(nextFx.toFixed(3)), focusY: Number(nextFy.toFixed(3)) }
          : null,
      );
      return;
    }
    if (dragRef.current.mode === 'framing') {
      const effScale = Math.max(0.5, zoom);
      const dx = ((e.clientX - dragRef.current.startX) / (124 * effScale)) * 100;
      const dy = ((e.clientY - dragRef.current.startY) / (124 * effScale)) * 100;
      setOffsetX(clamp(Math.round(dragRef.current.origX + dx), -75, 75));
      setOffsetY(clamp(Math.round(dragRef.current.origY + dy), -75, 75));
    }
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleWheelZoom = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    if (cropSource) {
      setCropSource(prev =>
        prev ? { ...prev, zoom: Number(clamp(prev.zoom + delta, 1, 3.5).toFixed(2)) } : null,
      );
      return;
    }
    if (!isImageAvatar) return;
    if (!framingActive) {
      setFramingActive(true);
      setZoom(Number(clamp(defaultFramingForAvatar.zoom + delta, 0.5, 4.5).toFixed(2)));
      setOffsetX(defaultFramingForAvatar.offsetX);
      setOffsetY(defaultFramingForAvatar.offsetY);
    } else {
      setZoom(prev => Number(clamp(prev + delta, 0.5, 4.5).toFixed(2)));
    }
  };

  const handleSaveFraming = async () => {
    if (!targetKey) {
      showToast('请先填写角色或 NPC 名称！');
      return;
    }
    setBusy(true);
    try {
      const nextMap = { ...(config.npcAvatarFramingOverrides || {}) };
      if (!framingActive) {
        delete nextMap[targetKey];
      } else {
        nextMap[targetKey] = {
          v: 2,
          zoom: Number(zoom.toFixed(2)),
          offsetX: Math.round(offsetX),
          offsetY: Math.round(offsetY),
        };
      }
      await updateConfig({ npcAvatarFramingOverrides: nextMap });
      showToast(`已保存「${targetKey}」的专属头像视野与缩放！`);
      onClose();
    } catch (err: any) {
      showToast(`保存失败：${err?.message || err}`);
    } finally {
      setBusy(false);
    }
  };

  const handleResetFraming = async () => {
    setFramingActive(false);
    setZoom(previewAv.isTallPortrait ? 2.35 : 1);
    setOffsetX(0);
    setOffsetY(previewAv.isTallPortrait ? 28 : 0);
    if (targetKey && config.npcAvatarFramingOverrides?.[targetKey]) {
      setBusy(true);
      try {
        const nextMap = { ...config.npcAvatarFramingOverrides };
        delete nextMap[targetKey];
        await updateConfig({ npcAvatarFramingOverrides: nextMap });
        showToast(`已恢复「${targetKey}」为默认自动聚焦头部！`);
      } finally {
        setBusy(false);
      }
    }
  };

  const handleSaveUploadedImage = async () => {
    if (!targetKey || !croppedPreview) {
      showToast('请先填写角色名并选择图片！');
      return;
    }
    setBusy(true);
    try {
      await setCustomAvatar(targetKey, croppedPreview);
      // Clear any previous tall-portrait framing override so the freshly cropped upload sits centered cleanly
      if (config.npcAvatarFramingOverrides?.[targetKey]) {
        const nextMap = { ...config.npcAvatarFramingOverrides };
        delete nextMap[targetKey];
        await updateConfig({ npcAvatarFramingOverrides: nextMap });
      }
      showToast(`已为「${targetKey}」保存自定义裁切头像！`);
      setCropSource(null);
      setCroppedPreview(null);
      onClose();
    } catch (err: any) {
      showToast(`保存头像失败：${err?.message || err}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="reading-prefs-backdrop" style={{ zIndex: 1360 }} onClick={() => !busy && onClose()}>
      <div
        className="reading-prefs-dialog card"
        style={{ width: 'min(510px, 95vw)', maxHeight: '90vh', overflowY: 'auto' }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <strong style={{ fontSize: 14 }}>🖼️ 角色 / NPC 头像调整与自定义</strong>
          <button
            type="button"
            className="btn"
            style={{ padding: '2px 8px', fontSize: 12 }}
            disabled={busy}
            onClick={onClose}
          >
            <X size={14} />
          </button>
        </div>

        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
          支持直接<strong>按住下方大图框拖拽移动 + 滚轮缩放</strong>调整任意官方 NPC 立绘或已上传头像的显示范围（焦点锁定不跑偏，全局与双端同步生效），也可上传本地图片自由裁切。
        </div>

        {/* Name input */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <label style={{ fontSize: 11.5, fontWeight: 700, whiteSpace: 'nowrap' }}>角色 / NPC 名称</label>
          <input
            className="input"
            style={{ flex: 1 }}
            value={nameDraft}
            onChange={e => setNameDraft(e.target.value)}
            placeholder="如：阿蜜、乔伊小姐、竹兰、菜种、大吾"
          />
        </div>

        {/* Interactive Drag & Zoom Stage (Works for both existing NPC portraits and newly uploaded images!) */}
        {previewAv.kind === 'pokemon' && previewAv.speciesId && !cropSource ? (
          <div
            style={{
              padding: 12,
              borderRadius: 12,
              background: 'var(--bg-soft, rgba(148,163,184,0.12))',
              border: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <SpeakerAvatarBadge avatar={previewAv} isPixelSprite={isPixelSprite} size={62} />
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                <div><strong>{previewAv.name}</strong> 当前使用宝可梦立绘。</div>
                <div style={{ fontSize: 11 }}>可进入宝可梦专属调框器微调范围，或在下方上传自定义图片覆盖。</div>
              </div>
            </div>
            {onOpenPokemonFraming && (
              <button
                type="button"
                className="btn btn-primary"
                style={{ fontSize: 11.5, whiteSpace: 'nowrap' }}
                onClick={() => {
                  onClose();
                  onOpenPokemonFraming(previewAv.speciesId!, previewAv.speciesNum || 25, previewAv.name, previewAv.shiny);
                }}
              >
                <Sliders size={13} /> 宝可梦调框
              </button>
            )}
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-around',
              gap: 14,
              padding: '12px 10px',
              borderRadius: 12,
              background: 'var(--bg-soft, rgba(148,163,184,0.12))',
              border: '1px solid var(--border)',
            }}
          >
            {/* Primary Draggable Box */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
              <div
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onWheel={handleWheelZoom}
                style={{
                  width: 124,
                  height: 124,
                  borderRadius: 16,
                  border: '2px dashed var(--accent, #3b82f6)',
                  background: 'var(--card-bg, #fff)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                  cursor: cropSource || isImageAvatar ? 'grab' : 'default',
                  touchAction: 'none',
                  userSelect: 'none',
                }}
                title="按住拖拽调整人物位置，滚轮直接缩放"
              >
                {cropSource && croppedPreview ? (
                  <img
                    src={croppedPreview}
                    alt="上传裁切预览"
                    draggable={false}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }}
                  />
                ) : (
                  <SpeakerAvatarBadge
                    avatar={previewAv}
                    isPixelSprite={isPixelSprite}
                    size={120}
                    framingOverridePreview={liveFramingPreview}
                  />
                )}
              </div>
              <span style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                <Move size={11} /> {cropSource ? '上传裁切框 (按住拖 / 滚轮)' : isImageAvatar ? '按住拖拽位置 / 滚轮缩放' : '暂无立绘，可下方上传'}
              </span>
            </div>

            {/* Live multi-size previews (Status card + Dialogue card) */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
                {cropSource && croppedPreview ? (
                  <img
                    src={croppedPreview}
                    alt="状态栏预览"
                    style={{
                      width: 58,
                      height: 58,
                      borderRadius: 12,
                      objectFit: 'cover',
                      border: '1.5px solid var(--border)',
                    }}
                  />
                ) : (
                  <SpeakerAvatarBadge
                    avatar={previewAv}
                    isPixelSprite={isPixelSprite}
                    size={58}
                    framingOverridePreview={liveFramingPreview}
                  />
                )}
                <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>状态栏 / 人际头像</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
                {cropSource && croppedPreview ? (
                  <img
                    src={croppedPreview}
                    alt="对话预览"
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 10,
                      objectFit: 'cover',
                      border: '1.5px solid #38bdf8',
                    }}
                  />
                ) : (
                  <SpeakerAvatarBadge
                    avatar={previewAv}
                    isPixelSprite={isPixelSprite}
                    size={40}
                    framingOverridePreview={liveFramingPreview}
                  />
                )}
                <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>剧情对话头像</span>
              </div>
            </div>
          </div>
        )}

        {/* Fine-tune Controls: Either for Uploaded Image Crop OR Existing NPC Portrait Framing */}
        {cropSource ? (
          <div
            style={{
              padding: '9px 11px',
              borderRadius: 10,
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border-color)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              fontSize: 11.5,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>✂️ 新图片裁切微调（也可直接拖上方大图）</strong>
              <button
                type="button"
                className="btn"
                style={{ padding: '2px 7px', fontSize: 10.5 }}
                onClick={() => {
                  const auto = getAutoHeadCropDefaults(cropSource.width, cropSource.height);
                  setCropSource({ ...cropSource, ...auto });
                }}
              >
                🎯 重置聚焦头部
              </button>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 64, flexShrink: 0 }}>放大 {cropSource.zoom.toFixed(2)}x</span>
              <input
                type="range"
                min={1}
                max={3.5}
                step={0.05}
                style={{ flex: 1 }}
                value={cropSource.zoom}
                onChange={e => setCropSource({ ...cropSource, zoom: Number(e.target.value) })}
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 64, flexShrink: 0 }}>左右 {Math.round(cropSource.focusX * 100)}%</span>
              <input
                type="range"
                min={0.05}
                max={0.95}
                step={0.01}
                style={{ flex: 1 }}
                value={cropSource.focusX}
                onChange={e => setCropSource({ ...cropSource, focusX: Number(e.target.value) })}
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 64, flexShrink: 0 }}>上下 {Math.round(cropSource.focusY * 100)}%</span>
              <input
                type="range"
                min={0.05}
                max={0.95}
                step={0.01}
                style={{ flex: 1 }}
                value={cropSource.focusY}
                onChange={e => setCropSource({ ...cropSource, focusY: Number(e.target.value) })}
              />
            </label>
          </div>
        ) : isImageAvatar ? (
          <div
            style={{
              padding: '9px 11px',
              borderRadius: 10,
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border-color)',
              display: 'flex',
              flexDirection: 'column',
              gap: 7,
              fontSize: 11.5,
            }}
          >
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '2px 7px', fontSize: 10.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  onClick={() => {
                    setFramingActive(true);
                    setZoom(previewAv.isTallPortrait ? 2.5 : 1.45);
                    setOffsetX(0);
                    setOffsetY(previewAv.isTallPortrait ? 31 : 12);
                  }}
                >
                  <Crosshair size={11} /> 聚焦头部
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '2px 7px', fontSize: 10.5 }}
                  onClick={() => {
                    setFramingActive(true);
                    setZoom(previewAv.isTallPortrait ? 1.55 : 1);
                    setOffsetX(0);
                    setOffsetY(previewAv.isTallPortrait ? 16 : 0);
                  }}
                >
                  🧍 半身居中
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '2px 7px', fontSize: 10.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  onClick={handleResetFraming}
                >
                  <RotateCcw size={11} /> 恢复自动裁切
                </button>
              </div>
              {framingActive && (
                <span style={{ fontSize: 10.5, color: 'var(--accent)', fontWeight: 700 }}>手动取景已开启</span>
              )}
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 68, flexShrink: 0 }}>缩放 {Math.round(zoom * 100)}%</span>
              <input
                type="range"
                min={0.5}
                max={4.5}
                step={0.05}
                style={{ flex: 1 }}
                value={zoom}
                onChange={e => {
                  setFramingActive(true);
                  setZoom(Number(e.target.value));
                }}
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 68, flexShrink: 0 }}>水平 {offsetX > 0 ? `+${offsetX}%` : `${offsetX}%`}</span>
              <input
                type="range"
                min={-75}
                max={75}
                step={1}
                style={{ flex: 1 }}
                value={offsetX}
                onChange={e => {
                  setFramingActive(true);
                  setOffsetX(Number(e.target.value));
                }}
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 68, flexShrink: 0 }}>垂直 {offsetY > 0 ? `+${offsetY}%` : `${offsetY}%`}</span>
              <input
                type="range"
                min={-75}
                max={75}
                step={1}
                style={{ flex: 1 }}
                value={offsetY}
                onChange={e => {
                  setFramingActive(true);
                  setOffsetY(Number(e.target.value));
                }}
              />
            </label>
          </div>
        ) : null}

        {/* Hidden local image upload input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={async e => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            try {
              const loaded = await readAvatarFileForCrop(file);
              const auto = getAutoHeadCropDefaults(loaded.width, loaded.height);
              setCropSource({
                dataUrl: loaded.dataUrl,
                width: loaded.width,
                height: loaded.height,
                ...auto,
              });
            } catch (err: any) {
              showToast(`读取图片失败：${err?.message || err}`);
            }
          }}
        />

        {/* Action buttons */}
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginTop: 2 }}>
          {cropSource ? (
            <>
              <button
                type="button"
                className="btn"
                style={{ fontSize: 12 }}
                disabled={busy}
                onClick={() => {
                  setCropSource(null);
                  setCroppedPreview(null);
                }}
              >
                取消换图
              </button>
              <button
                type="button"
                className="btn"
                style={{ fontSize: 12 }}
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
              >
                <ImageIcon size={13} /> 重选图片
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1, fontSize: 12 }}
                disabled={busy || !targetKey || !croppedPreview}
                onClick={handleSaveUploadedImage}
              >
                <Save size={13} /> {busy ? '保存中...' : '确认裁切并保存新图'}
              </button>
            </>
          ) : (
            <>
              {isImageAvatar && (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ flex: 1, fontSize: 12 }}
                  disabled={busy || !targetKey}
                  onClick={handleSaveFraming}
                >
                  <Save size={13} /> {busy ? '保存中...' : '保存拖拽位置与缩放'}
                </button>
              )}
              <button
                type="button"
                className={isImageAvatar ? 'btn' : 'btn btn-primary'}
                style={{ flex: isImageAvatar ? undefined : 1, fontSize: 12 }}
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
              >
                <ImageIcon size={13} /> 上传更换图片
              </button>
              {hasUploaded && (
                <button
                  type="button"
                  className="btn"
                  style={{ fontSize: 12, color: 'var(--danger)' }}
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await deleteCustomAvatar(targetKey);
                      showToast(`已恢复「${targetKey}」的默认头像`);
                      onClose();
                    } catch (err: any) {
                      showToast(`操作失败：${err?.message || err}`);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  删自定义图
                </button>
              )}
            </>
          )}
        </div>

        {/* Quick pick from known NPCs in current save */}
        {knownNpcs.length > 0 && (
          <div style={{ marginTop: 2 }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>
              快捷切换当前存档已遇见 NPC：
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {knownNpcs.slice(0, 14).map(npc => {
                const hasFraming = Boolean(config.npcAvatarFramingOverrides?.[npc]);
                return (
                  <button
                    key={npc}
                    type="button"
                    className={`btn ${targetKey === npc ? 'btn-gold' : ''}`}
                    style={{ padding: '2px 7px', fontSize: 11 }}
                    onClick={() => {
                      setCropSource(null);
                      setCroppedPreview(null);
                      setNameDraft(npc);
                    }}
                  >
                    {customAvatars[npc] ? '🖼️ ' : hasFraming ? '✂️ ' : ''}
                    {npc}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
