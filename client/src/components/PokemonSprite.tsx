import React, { useEffect, useMemo, useState } from 'react';
import { getPokemonSpriteCandidates } from '@shared/constants';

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
  alt?: string;
  size?: number;
  customSpriteUrl?: string;
  /** Visual magnification inside the clipped box (great for trimming transparent padding on Gen5 pixel sprites) */
  zoom?: number;
}

export const PokemonSprite: React.FC<Props> = ({
  speciesId,
  num = 25,
  back = false,
  shiny = false,
  pixel = false,
  className = '',
  alt = '',
  size,
  customSpriteUrl,
  zoom = 1,
}) => {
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

  if (size && zoom !== 1) {
    return (
      <span
        className={className}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: size,
          height: size,
          overflow: 'hidden',
          flexShrink: 0,
        }}
      >
        <img
          src={src}
          alt={alt || speciesId}
          style={{
            width: size,
            height: size,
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
      className={className}
      style={
        size
          ? {
              width: size,
              height: size,
              objectFit: 'contain',
              imageRendering: pixel ? 'pixelated' : 'auto',
            }
          : { imageRendering: pixel ? 'pixelated' : 'auto' }
      }
      onError={() => {
        setStage(s => (s + 1 < candidates.length ? s + 1 : s));
      }}
    />
  );
};
