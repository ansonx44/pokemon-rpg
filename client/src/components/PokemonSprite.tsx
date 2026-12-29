import React, { useEffect, useMemo, useState } from 'react';
import { getPokemonSpriteCandidates } from '@shared/constants';
import { normalizeSpriteScale } from '@shared/ui-themes';
import { useAppStore } from '../store';

let diySpriteCache: Record<string, string> | null = null;
let diySpritePromise: Promise<Record<string, string>> | null = null;
const diyListeners = new Set<() => void>();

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
}) => {
  const spriteScale = normalizeSpriteScale(useAppStore(s => s.config.spriteScale));
  const rawScaleMul = disableUserScale ? 1 : spriteScale / 100;
  const effMul = size && size <= 26 ? Math.min(rawScaleMul, 1.25) : rawScaleMul;
  const effectiveSize = size ? Math.round(size * effMul) : undefined;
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
  useEffect(() => {
    setStage(0);
  }, [keyStr]);

  const src = candidates[Math.min(stage, candidates.length - 1)] || '';

  if (effectiveSize && zoom !== 1) {
    return (
      <span
        className={className}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: effectiveSize,
          height: effectiveSize,
          maxWidth: '100%',
          overflow: 'hidden',
          flexShrink: 0,
        }}
      >
        <img
          src={src}
          alt={alt || speciesId}
          loading="lazy"
          decoding="async"
          style={{
            width: effectiveSize,
            height: effectiveSize,
            maxWidth: '100%',
            objectFit: 'contain',
            transform: `scale(${zoom})`,
            transformOrigin: 'center center',
            imageRendering: pixel ? 'pixelated' : 'auto',
          }}
          onError={() => {
            setStage(s => (s + 1 < candidates.length ? s + 1 : s));
          }}
        />
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={alt || speciesId}
      loading="lazy"
      decoding="async"
      className={className}
      style={
        effectiveSize
          ? {
              width: effectiveSize,
              height: effectiveSize,
              maxWidth: '100%',
              objectFit: 'contain',
              imageRendering: pixel ? 'pixelated' : 'auto',
              ...style,
            }
          : {
              imageRendering: pixel ? 'pixelated' : 'auto',
              ...(rawScaleMul !== 1
                ? { transform: `scale(${rawScaleMul})`, transformOrigin: 'center bottom' }
                : {}),
              ...style,
            }
      }
      onError={() => {
        setStage(s => (s + 1 < candidates.length ? s + 1 : s));
      }}
    />
  );
};
