import React, { useEffect, useMemo, useState } from 'react';
import type { SpriteFramingOverride } from '@shared/types';
import { getPokemonSpriteCandidates } from '@shared/constants';
import { normalizeSpriteScale } from '@shared/ui-themes';
import { useAppStore } from '../store';

let diySpriteCache: Record<string, string> | null = null;
let diySpritePromise: Promise<Record<string, string>> | null = null;
const diyListeners = new Set<() => void>();

export interface AutoTrimMetrics {
  autoZoom: number;
  shiftX: number; // % of source image width (1x space)
  shiftY: number; // % of source image height (1x space)
}

const TRIM_STORAGE_KEY = 'pkrpg_sprite_trim_v2';
const autoTrimCache = new Map<string, AutoTrimMetrics>();
const pendingTrimProbes = new Map<string, Promise<AutoTrimMetrics | null>>();
let storageHydrated = false;
let proxyEndpointUnavailable = false;

function hydrateTrimStorage() {
  if (storageHydrated) return;
  storageHydrated = true;
  try {
    const raw = localStorage.getItem(TRIM_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, AutoTrimMetrics>;
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (v && typeof v.autoZoom === 'number' && typeof v.shiftX === 'number' && typeof v.shiftY === 'number') {
          autoTrimCache.set(k, v);
        }
      }
    }
  } catch {
    // ignore storage read error
  }
}

function persistTrimStorage() {
  try {
    const entries = Array.from(autoTrimCache.entries());
    const sliced = entries.length > 600 ? entries.slice(entries.length - 600) : entries;
    const obj: Record<string, AutoTrimMetrics> = {};
    for (const [k, v] of sliced) {
      if (!k.startsWith('data:')) obj[k] = v;
    }
    localStorage.setItem(TRIM_STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // ignore storage quota error
  }
}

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
    // Target ~82% visual occupancy inside the square box; cap at 2.35x so tiny pixel sprites stay crisp
    const autoZoom = spanRatio < 0.78 ? Math.min(2.35, Math.max(1, 0.82 / Math.max(0.2, spanRatio))) : 1;
    const cx = (minX + maxX + 1) / 2 / sampleSize;
    const cy = (minY + maxY + 1) / 2 / sampleSize;
    const shiftX = Math.max(-36, Math.min(36, (0.5 - cx) * 100));
    const shiftY = Math.max(-36, Math.min(36, (0.5 - cy) * 100));
    return {
      autoZoom: Number(autoZoom.toFixed(3)),
      shiftX: Number(shiftX.toFixed(2)),
      shiftY: Number(shiftY.toFixed(2)),
    };
  } catch {
    return null;
  }
}

function loadCorsProbeImage(probeUrl: string): Promise<AutoTrimMetrics | null> {
  return new Promise(resolve => {
    const probe = new Image();
    if (!probeUrl.startsWith('data:') && !probeUrl.startsWith('/')) {
      probe.crossOrigin = 'anonymous';
    }
    probe.onload = () => {
      resolve(computeAlphaTrimMetrics(probe));
    };
    probe.onerror = () => {
      resolve(null);
    };
    probe.src = probeUrl;
  });
}

/**
 * Offscreen CORS-safe alpha bounding-box probe:
 * - Never attaches `crossOrigin="anonymous"` to the visible `<img>` (eliminating Showdown CORS double-load errors!).
 * - Uses `/api/sprite-proxy` on desktop/LAN web, or CORS-enabled jsDelivr PokeAPI mirror on offline mobile APK.
 */
export function probeAlphaTrimForUrl(
  src: string,
  opts?: { num?: number; shiny?: boolean; back?: boolean; pixel?: boolean },
): Promise<AutoTrimMetrics | null> {
  hydrateTrimStorage();
  if (!src) return Promise.resolve(null);
  const cached = autoTrimCache.get(src);
  if (cached) return Promise.resolve(cached);
  const existing = pendingTrimProbes.get(src);
  if (existing) return existing;

  const task = (async (): Promise<AutoTrimMetrics | null> => {
    let result: AutoTrimMetrics | null = null;
    const isDirectCorsSafe =
      src.startsWith('data:') ||
      src.startsWith('/') ||
      src.includes('fastly.jsdelivr.net') ||
      src.includes('raw.githubusercontent.com');

    if (isDirectCorsSafe) {
      result = await loadCorsProbeImage(src);
    } else if (src.includes('play.pokemonshowdown.com')) {
      if (!proxyEndpointUnavailable) {
        result = await loadCorsProbeImage(`/api/sprite-proxy?url=${encodeURIComponent(src)}`);
        if (!result) {
          proxyEndpointUnavailable = true;
        }
      }
      // Offline APK fallback when local Node proxy is absent: measure via CORS-enabled jsDelivr PokeAPI sprite
      if (!result && opts?.num && opts.num > 0 && !opts.back) {
        const cdnMirror = opts.pixel
          ? opts.shiny
            ? `https://fastly.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/shiny/${opts.num}.png`
            : `https://fastly.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/${opts.num}.png`
          : opts.shiny
            ? `https://fastly.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/other/official-artwork/shiny/${opts.num}.png`
            : `https://fastly.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/other/official-artwork/${opts.num}.png`;
        result = await loadCorsProbeImage(cdnMirror);
      }
    }

    if (result) {
      autoTrimCache.set(src, result);
      persistTrimStorage();
    }
    pendingTrimProbes.delete(src);
    return result;
  })();

  pendingTrimProbes.set(src, task);
  return task;
}

/**
 * Shared focal-locked box framing math used identically across Pokedex, Party Cards,
 * Detail Summary Header, Dialogue Avatars, and SpriteFramingModal!
 *
 * Uses `scale(totalScale) translate(totalPanX%, totalPanY%)` around `center center`:
 * 1. `translate` first shifts the desired focal point of the 1x source sprite to the exact center of the box;
 * 2. `scale` then zooms straight into that locked focal point without drifting off-center at high zoom!
 */
export function resolveBoxSpriteTransform(params: {
  trimMetrics: AutoTrimMetrics | null;
  disableAutoTrim?: boolean;
  spriteScalePercent: number;
  disableUserScale?: boolean;
  componentZoom?: number;
  activeOverride?: SpriteFramingOverride | null;
}): {
  baseScale: number;
  totalScale: number;
  totalPanX: number;
  totalPanY: number;
  cssTransform?: string;
} {
  const {
    trimMetrics,
    disableAutoTrim = false,
    spriteScalePercent,
    disableUserScale = false,
    componentZoom = 1,
    activeOverride,
  } = params;

  const autoZ = !disableAutoTrim && trimMetrics ? trimMetrics.autoZoom : 1;
  const autoX = !disableAutoTrim && trimMetrics ? trimMetrics.shiftX : 0;
  const autoY = !disableAutoTrim && trimMetrics ? trimMetrics.shiftY : 0;

  const rawScaleMul = disableUserScale ? 1 : spriteScalePercent / 100;
  // Once alpha-trim already normalizes small sprites to ~82% occupancy, apply global spriteScale gently inside fixed boxes so heads aren't clipped by default
  const boxGlobalMul = disableUserScale
    ? 1
    : !disableAutoTrim && trimMetrics
      ? 1 + (rawScaleMul - 1) * 0.35
      : rawScaleMul;

  const baseScale = autoZ * componentZoom * boxGlobalMul;
  const overrideZoom = activeOverride?.zoom ?? 1;
  const totalScale = Number((baseScale * overrideZoom).toFixed(3));

  let overridePanX = 0;
  let overridePanY = 0;
  if (activeOverride) {
    if (activeOverride.v === 2) {
      overridePanX = activeOverride.offsetX || 0;
      overridePanY = activeOverride.offsetY || 0;
    } else {
      // Smoothly migrate legacy v1 viewport-space offsets (`translate(tx) scale(S)`) into v2 focal-locked 1x image space
      const div = Math.max(1, totalScale);
      overridePanX = (activeOverride.offsetX || 0) / div;
      overridePanY = (activeOverride.offsetY || 0) / div;
    }
  }

  const totalPanX = Number((autoX + overridePanX).toFixed(2));
  const totalPanY = Number((autoY + overridePanY).toFixed(2));
  const hasTransform = Math.abs(totalScale - 1) > 0.005 || Math.abs(totalPanX) > 0.1 || Math.abs(totalPanY) > 0.1;

  return {
    baseScale,
    totalScale,
    totalPanX,
    totalPanY,
    cssTransform: hasTransform ? `scale(${totalScale}) translate(${totalPanX}%, ${totalPanY}%)` : undefined,
  };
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
  /** Visual magnification inside the clipped box */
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
  hydrateTrimStorage();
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

  const [trimMetrics, setTrimMetrics] = useState<AutoTrimMetrics | null>(() =>
    src ? autoTrimCache.get(src) || null : null,
  );

  useEffect(() => {
    setStage(0);
  }, [keyStr]);

  useEffect(() => {
    let cancelled = false;
    if (!src || disableAutoTrim || !size) {
      setTrimMetrics(src ? autoTrimCache.get(src) || null : null);
      return;
    }
    const cached = autoTrimCache.get(src);
    if (cached) {
      setTrimMetrics(cached);
      return;
    }
    setTrimMetrics(null);
    void probeAlphaTrimForUrl(src, { num, shiny, back, pixel }).then(res => {
      if (!cancelled && res) {
        setTrimMetrics(res);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [src, disableAutoTrim, size, num, shiny, back, pixel]);

  const handleError = () => {
    setStage(s => (s + 1 < candidates.length ? s + 1 : s));
  };

  // Fixed outer box when `size` is specified: identical focal-locked framing across every avatar/card size!
  if (size) {
    const { cssTransform } = resolveBoxSpriteTransform({
      trimMetrics,
      disableAutoTrim,
      spriteScalePercent: spriteScale,
      disableUserScale,
      componentZoom: zoom,
      activeOverride,
    });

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
          loading="lazy"
          decoding="async"
          onError={handleError}
          style={{
            width: '100%',
            height: '100%',
            maxWidth: '100%',
            objectFit: 'contain',
            transform: cssTransform,
            transformOrigin: 'center center',
            imageRendering: pixel ? 'pixelated' : 'auto',
            pointerEvents: 'none',
          }}
        />
      </span>
    );
  }

  // Unsized stage sprite (e.g. BattleView field actors): preserve battle stage grounding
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
              transform: `scale(${stageScale}) translate(${stageX}%, ${stageY}%)`,
              transformOrigin: 'center bottom',
            }
          : {}),
        ...style,
      }}
      onError={handleError}
    />
  );
};
