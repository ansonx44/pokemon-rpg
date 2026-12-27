import React, { useEffect, useMemo, useState } from 'react';
import { getPokemonSpriteCandidates } from '@shared/constants';

interface Props {
  speciesId: string;
  num?: number;
  back?: boolean;
  shiny?: boolean;
  pixel?: boolean;
  className?: string;
  alt?: string;
  size?: number;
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
  zoom = 1,
}) => {
  const candidates = useMemo(
    () => getPokemonSpriteCandidates(speciesId, num, { back, shiny, pixel }),
    [speciesId, num, back, shiny, pixel],
  );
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
