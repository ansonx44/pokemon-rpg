import React, { useEffect, useMemo, useState } from 'react';
import type { SpriteFramingOverride } from '@shared/types';
import { getPokemonSpriteCandidates } from '@shared/constants';
import { normalizeSpriteScale } from '@shared/ui-themes';
import { useAppStore } from '../store';

let diySpriteCache: Record<string, string> | null = null;
let diySpritePromise: Promise<Record<string, string>> | null = null;
const diyListeners = new Set<() => void>();

interface AutoTrimMetrics {
  autoZoom: number;
  shiftX: number; // % of box
  shiftY: number; // % of box
}

const autoTrimCache = new Map<string, AutoTrimMetrics>();
const corsBlockedHosts = new Set<string>();

function computeAlphaTrimMetrics(img: HTMLImageElement): AutoTrimMetrics | null {
  try {
    const nw = img.naturalWidth || img.width;
    const nh = img.naturalHeight || img.height;
    if (!nw || !nh) return null;
    const sampleSize = 64;
    const canvas = document.createElement('canvas');
    canvas.width = sampleSize;
    canvas.height = sampleSize;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    // Draw contained inside square sampleSize x sampleSize (matching objectFit: 'contain')
    const scale = Math.min(sampleSize / nw, sampleSize / nh);
    const dw = nw * scale;
    const dh = nh * scale;
    const dx = (sampleSize - dw) / 2;
    const dy = (sampleSize - dh) / 2;
    ctx.clearRect(0, 0, sampleSize, sampleSize);
    ctx.drawImage(img, dx, dy, dw, dh);
    const data = ctx.getImageData(0, 0, sampleSize, sampleSize).data;

    let minX = sampleSize;
    let minY = sampleSize;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < sampleSize; y++) {
      for (let x = 0; x < sampleSize; x++) {
        const a = data[(y * sampleSize + x) * 4 + 3];
        if (a > 16) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) return { autoZoom: 1, shiftX: 0, shiftY: 0 };

    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const spanRatio = Math.max(bw / sampleSize, bh / sampleSize);
    // Target ~82% visual occupancy inside the avatar/card box; cap at 2.35x so tiny pixel sprites stay crisp
    const autoZoom = spanRatio < 0.78 ? Math.min(2.35, Math.max(1, 0.82 / Math.max(0.2, spanRatio))) : 1;
    const cx = (minX + maxX + 1) / 2 / sampleSize;
    const cy = (minY + maxY + 1) / 2 / sampleSize;
    const shiftX = Math.max(-32, Math.min(32, (0.5 - cx) * 100));
    const shiftY = Math.max(-32, Math.min(32, (0.5 - cy) * 100));
    return {
      autoZoom: Number(autoZoom.toFixed(3)),
      shiftX: Number(shiftX.toFixed(2)),
      shiftY: Number(shiftY.toFixed(2)),
    };
  } catch {
    return null;
  }
}

export async function refreshDiySpriteCache(): Promise<Record<string, string>> {
  diySpritePromise = fetch('/api/diy/registry')
    .then(r => (r.ok ? r.json() : null))
    .then(data => {
      const map: Record<string, string> = {};
      if (data && Array.isArray(data.species)) {
        for (const sp of data.species) {
          if (sp?.id && sp?.spriteDataUrl) {
            map[String(sp.id).toLowerCase()] = String(sp.spriteDataUrl);
          }
        }
      }
      diySpriteCache = map;
      diyListeners.forEach(fn => fn());
      return map;
    })
    .catch(() => {
      diySpriteCache = diySpriteCache || {};
      return diySpriteCache;
    });
  return diySpritePromise;
}

function ensureDiySpriteCache() {
  if (!diySpritePromise) {
    void refreshDiySpriteCache();
  }
}

interface Props {
  speciesId: string;
  num?: number;
  back?: boolean;
  shiny?: boolean;
  pixel?: boolean;
  className?: string;
  style?: React.CSSProperties;
  alt?: string;
  size?: number;
  customSpriteUrl?: string;
  /** Visual magnification inside the clipped box (great for trimming transparent padding on Gen5 pixel sprites) */
  zoom?: number;
  disableUserScale?: boolean;
  /** Disable automatic transparent-padding trim (e.g. inside battle arena stage where relative size/grounding matters) */
  disableAutoTrim?: boolean;
  /** Live preview override used by SpriteFramingModal before saving */
  framingOverridePreview?: SpriteFramingOverride | null;
}

export const PokemonSprite: React.FC<Props> = ({
  speciesId,
  num = 25,
  back = false,
  shiny = false,
  pixel = false,
  className = '',
  style,
  alt = '',
  size,
  customSpriteUrl,
  zoom = 1,
  disableUserScale = false,
  disableAutoTrim = false,
  framingOverridePreview,
}) => {
  const cleanSpeciesKey = (speciesId || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const spriteScale = normalizeSpriteScale(useAppStore(s => s.config.spriteScale));
  const savedOverride = useAppStore(s =>
    cleanSpeciesKey && s.config.spriteFramingOverrides
      ? s.config.spriteFramingOverrides[cleanSpeciesKey]
      : undefined,
  );
  const activeOverride = framingOverridePreview !== undefined ? framingOverridePreview : savedOverride;
  const rawScaleMul = disableUserScale ? 1 : spriteScale / 100;

  const [, setCacheTick] = useState(0);
  useEffect(() => {
    ensureDiySpriteCache();
    const cb = () => setCacheTick(t => t + 1);
    diyListeners.add(cb);
    return () => {
      diyListeners.delete(cb);
    };
  }, []);

  const diyUrl = customSpriteUrl || (diySpriteCache ? diySpriteCache[(speciesId || '').toLowerCase()] : undefined);
  const candidates = useMemo(() => {
    const base = getPokemonSpriteCandidates(speciesId, num, { back, shiny, pixel });
    return diyUrl ? [diyUrl, ...base] : base;
  }, [speciesId, num, back, shiny, pixel, diyUrl]);
  const keyStr = candidates[0] || '';

  const [stage, setStage] = useState(0);
  const src = candidates[Math.min(stage, candidates.length - 1)] || '';

  const hostKey = useMemo(() => {
    try {
      if (!src || src.startsWith('data:') || src.startsWith('/')) return '';
      return new URL(src).host;
    } catch {
      return '';
    }
  }, [src]);

  const [useCors, setUseCors] = useState<boolean>(() => !hostKey || !corsBlockedHosts.has(hostKey));
  const [trimMetrics, setTrimMetrics] = useState<AutoTrimMetrics | null>(() =>
    src ? autoTrimCache.get(src) || null : null,
  );

  useEffect(() => {
    setStage(0);
  }, [keyStr]);

  useEffect(() => {
    setUseCors(!hostKey || !corsBlockedHosts.has(hostKey));
    setTrimMetrics(src ? autoTrimCache.get(src) || null : null);
  }, [src, hostKey]);

  const handleLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    if (disableAutoTrim || !src) return;
    const cached = autoTrimCache.get(src);
    if (cached) {
      setTrimMetrics(cached);
      return;
    }
    const computed = computeAlphaTrimMetrics(e.currentTarget);
    if (computed) {
      autoTrimCache.set(src, computed);
      setTrimMetrics(computed);
    }
  };

  const handleError = () => {
    if (useCors && hostKey && !src.startsWith('data:')) {
      corsBlockedHosts.add(hostKey);
      setUseCors(false);
      return;
    }
    setStage(s => (s + 1 < candidates.length ? s + 1 : s));
  };

  // Fixed outer box when `size` is specified: zooming scales the Pokémon INSIDE the frame rather than stretching the outer container!
  if (size) {
    const autoZ = !disableAutoTrim && trimMetrics ? trimMetrics.autoZoom : 1;
    const autoX = !disableAutoTrim && trimMetrics ? trimMetrics.shiftX : 0;
    const autoY = !disableAutoTrim && trimMetrics ? trimMetrics.shiftY : 0;

    const overrideZoom = activeOverride?.zoom ?? 1;
    const overrideX = activeOverride?.offsetX ?? 0;
    const overrideY = activeOverride?.offsetY ?? 0;

    const totalScale = Number((autoZ * zoom * rawScaleMul * overrideZoom).toFixed(3));
    const totalX = Number((autoX * autoZ * overrideZoom + overrideX).toFixed(2));
    const totalY = Number((autoY * autoZ * overrideZoom + overrideY).toFixed(2));
    const hasTransform = totalScale !== 1 || totalX !== 0 || totalY !== 0;

    return (
      <span
        className={className}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: size,
          height: size,
          maxWidth: '100%',
          overflow: 'hidden',
          flexShrink: 0,
          position: 'relative',
          ...style,
        }}
      >
        <img
          src={src}
          alt={alt || speciesId}
          crossOrigin={useCors && !src.startsWith('data:') ? 'anonymous' : undefined}
          loading="lazy"
          decoding="async"
          onLoad={handleLoad}
          onError={handleError}
          style={{
            width: '100%',
            height: '100%',
            maxWidth: '100%',
            objectFit: 'contain',
            transform: hasTransform ? `translate(${totalX}%, ${totalY}%) scale(${totalScale})` : undefined,
            transformOrigin: 'center center',
            imageRendering: pixel ? 'pixelated' : 'auto',
            pointerEvents: 'none',
          }}
        />
      </span>
    );
  }

  // Unsized stage sprite (e.g. BattleView field actors): preserve battle stage grounding while honoring per-species override if set
  const stageScale = rawScaleMul * (activeOverride?.zoom ?? 1) * zoom;
  const stageX = activeOverride?.offsetX ?? 0;
  const stageY = activeOverride?.offsetY ?? 0;

  return (
    <img
      src={src}
      alt={alt || speciesId}
      loading="lazy"
      decoding="async"
      className={className}
      style={{
        imageRendering: pixel ? 'pixelated' : 'auto',
        ...(stageScale !== 1 || stageX !== 0 || stageY !== 0
          ? {
              transform: `translate(${stageX}%, ${stageY}%) scale(${stageScale})`,
              transformOrigin: 'center bottom',
            }
          : {}),
        ...style,
      }}
      onError={() => {
        setStage(s => (s + 1 < candidates.length ? s + 1 : s));
      }}
    />
  );
};
