import React, { useEffect, useRef } from 'react';
import type { BattleTurnStep } from '../../../shared/types';
import {
  resolveGen4MoveVfxRecipe,
  type Gen4MoveVfxRecipe,
  type Gen4ParticleShape,
} from '../../../shared/move-vfx-catalog';

interface BattleMoveVfxCanvasProps {
  activeStep: BattleTurnStep | null;
  arenaRef: React.RefObject<HTMLDivElement | null>;
  isDoubles?: boolean;
  durationMs?: number;
}

interface Pt {
  x: number;
  y: number;
}

interface SeededParticle {
  seedA: number;
  seedB: number;
  seedC: number;
  size: number;
  delay: number;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function drawParticleShape(
  ctx: CanvasRenderingContext2D,
  shape: Gen4ParticleShape,
  x: number,
  y: number,
  r: number,
  angle: number,
  primary: string,
  core: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = primary;
  ctx.strokeStyle = core;
  ctx.lineWidth = Math.max(1, r * 0.22);

  switch (shape) {
    case 'flame': {
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.4);
      ctx.quadraticCurveTo(r * 1.05, -r * 0.2, r * 0.7, r * 0.8);
      ctx.quadraticCurveTo(0, r * 1.25, -r * 0.7, r * 0.8);
      ctx.quadraticCurveTo(-r * 1.05, -r * 0.2, 0, -r * 1.4);
      ctx.fill();
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, r * 0.2, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'leaf':
    case 'petal': {
      ctx.beginPath();
      ctx.moveTo(-r * 1.2, 0);
      ctx.quadraticCurveTo(0, -r * 0.95, r * 1.2, 0);
      ctx.quadraticCurveTo(0, r * 0.95, -r * 1.2, 0);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'crystal':
    case 'shard': {
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.3);
      ctx.lineTo(r * 0.85, 0);
      ctx.lineTo(0, r * 1.3);
      ctx.lineTo(-r * 0.85, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'bolt': {
      ctx.beginPath();
      ctx.moveTo(-r * 0.4, -r * 1.3);
      ctx.lineTo(r * 0.5, -r * 0.2);
      ctx.lineTo(-r * 0.1, -r * 0.1);
      ctx.lineTo(r * 0.5, r * 1.3);
      ctx.lineTo(-r * 0.55, r * 0.15);
      ctx.lineTo(0, r * 0.05);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'star': {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r * 1.25 : r * 0.52;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'ring': {
      ctx.strokeStyle = primary;
      ctx.lineWidth = Math.max(2, r * 0.35);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'note': {
      ctx.beginPath();
      ctx.arc(-r * 0.25, r * 0.35, r * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = Math.max(2, r * 0.28);
      ctx.strokeStyle = primary;
      ctx.beginPath();
      ctx.moveTo(r * 0.18, r * 0.35);
      ctx.lineTo(r * 0.18, -r * 0.95);
      ctx.lineTo(r * 0.85, -r * 0.7);
      ctx.stroke();
      break;
    }
    case 'fist': {
      ctx.beginPath();
      ctx.roundRect(-r, -r * 0.8, r * 2, r * 1.6, r * 0.45);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'feather': {
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.35, r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'gear': {
      ctx.beginPath();
      ctx.rect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7);
      ctx.fill();
      ctx.stroke();
      break;
    }
    default: {
      // droplet / bubble / orb
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(-r * 0.28, -r * 0.28, r * 0.32, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

function drawJaggedLightning(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  segments: number,
  jitter: number,
  color: string,
  coreColor: string,
  width: number,
  seed: number,
) {
  const pts: Pt[] = [{ x: x1, y: y1 }];
  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const nx = -(y2 - y1);
    const ny = x2 - x1;
    const len = Math.hypot(nx, ny) || 1;
    const pseudo = Math.sin(seed * 19.7 + i * 7.3) * jitter;
    pts.push({
      x: x1 + (x2 - x1) * t + (nx / len) * pseudo,
      y: y1 + (y2 - y1) * t + (ny / len) * pseudo,
    });
  }
  pts.push({ x: x2, y: y2 });

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = color;
  ctx.shadowBlur = 16;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();

  ctx.shadowBlur = 4;
  ctx.strokeStyle = coreColor;
  ctx.lineWidth = Math.max(1.8, width * 0.42);
  ctx.beginPath();
  pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();
  ctx.restore();
}

function resolveStageAnchors(
  arenaEl: HTMLDivElement,
  step: BattleTurnStep,
  isDoubles: boolean,
): { src: Pt; targets: Pt[]; isSelfTarget: boolean } {
  const w = arenaEl.clientWidth || 640;
  const h = arenaEl.clientHeight || 300;
  const actorIsPlayer = step.actorSide !== 'opponent';
  const aSlot = step.actorSlot ?? 0;
  const tSlot = step.targetSlot ?? 0;

  // Query live sprite slots inside `.battle-arena` for pixel-accurate alignment!
  const slots = Array.from(arenaEl.querySelectorAll<HTMLElement>('.sprite-stage-slot'));
  const arenaRect = arenaEl.getBoundingClientRect();
  const centerOf = (el?: HTMLElement): Pt | null => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    return {
      x: r.left - arenaRect.left + r.width * 0.5,
      y: r.top - arenaRect.top + r.height * 0.52,
    };
  };

  let playerPts: Pt[] = [];
  let oppPts: Pt[] = [];

  if (isDoubles && slots.length >= 4) {
    // In doubles DOM order: opponent row (slots 0, 1) is rendered first, player row (slots 2, 3) second
    const o0 = centerOf(slots[0]);
    const o1 = centerOf(slots[1]);
    const p0 = centerOf(slots[2]);
    const p1 = centerOf(slots[3]);
    if (o0) oppPts.push(o0);
    if (o1) oppPts.push(o1);
    if (p0) playerPts.push(p0);
    if (p1) playerPts.push(p1);
  } else if (!isDoubles && slots.length >= 2) {
    // In singles DOM order: opponent row first (slot 0), player row second (slot 1)
    const o0 = centerOf(slots[0]);
    const p0 = centerOf(slots[1]);
    if (o0) oppPts.push(o0);
    if (p0) playerPts.push(p0);
  }

  if (oppPts.length === 0) {
    oppPts = isDoubles
      ? [
          { x: w * 0.36, y: h * 0.28 },
          { x: w * 0.82, y: h * 0.28 },
        ]
      : [{ x: w * 0.76, y: h * 0.3 }];
  }
  if (playerPts.length === 0) {
    playerPts = isDoubles
      ? [
          { x: w * 0.18, y: h * 0.73 },
          { x: w * 0.64, y: h * 0.73 },
        ]
      : [{ x: w * 0.24, y: h * 0.72 }];
  }

  const ownList = actorIsPlayer ? playerPts : oppPts;
  const foeList = actorIsPlayer ? oppPts : playerPts;
  const src = ownList[Math.min(aSlot, ownList.length - 1)] || ownList[0];

  const selfMove =
    step.kind === 'status' && Boolean(step.statDirection) ||
    (step.moveCategory === 'Status' &&
      (!step.targetSide || step.targetSide === step.actorSide));

  if (selfMove) {
    return { src, targets: [src], isSelfTarget: true };
  }
  if (step.isSpreadMove && foeList.length >= 2) {
    return { src, targets: foeList, isSelfTarget: false };
  }
  const singleTarget = foeList[Math.min(tSlot, foeList.length - 1)] || foeList[0];
  return { src, targets: [singleTarget], isSelfTarget: false };
}

export const BattleMoveVfxCanvas: React.FC<BattleMoveVfxCanvasProps> = ({
  activeStep,
  arenaRef,
  isDoubles = false,
  durationMs = 820,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const step = activeStep;
    const canvas = canvasRef.current;
    const arenaEl = arenaRef.current;
    if (!step || !canvas || !arenaEl) return;

    const shouldRenderVfx =
      (step.kind === 'move_announce' && Boolean(step.moveId || step.moveNameCn)) ||
      (step.kind === 'move_hit' && !step.missed && (step.effectiveness ?? 1) > 0 && Boolean(step.moveId || step.moveNameCn)) ||
      (step.kind === 'status' && Boolean(step.statDirection));

    if (!shouldRenderVfx) {
      const c = canvas.getContext('2d');
      if (c) c.clearRect(0, 0, canvas.width, canvas.height);
      arenaEl.removeAttribute('data-vfx-shake');
      arenaEl.removeAttribute('data-vfx-tint');
      return;
    }

    const recipe: Gen4MoveVfxRecipe =
      step.kind === 'status' && step.statDirection && !step.moveId
        ? {
            choreography: 'stat_stream',
            primaryColor: step.statDirection === 'up' ? '#fb923c' : '#38bdf8',
            secondaryColor: step.statDirection === 'up' ? '#ef4444' : '#2563eb',
            coreColor: '#ffffff',
            backdropColor: '#0f172a',
            particleShape: 'orb',
            dimBackdrop: 0.16,
            speedLines: step.statDirection === 'up' ? 'vertical_up' : 'vertical_down',
            screenShake: 'none',
            targetTint: 'none',
            particleCount: 28,
            beamWidth: 12,
            statDirection: step.statDirection,
          }
        : resolveGen4MoveVfxRecipe({
            moveId: step.moveId,
            moveNameCn: step.moveNameCn,
            moveType: step.moveType,
            category: step.moveCategory,
            basePower: step.movePower,
            isZMove: step.isZMove,
            isMaxMove: step.isMaxMove,
            statDirection: step.statDirection,
          });

    // For `move_hit`, play a focused impact burst (start timeline from 0.42..1.0) so announce->hit feels seamless!
    const isHitPhase = step.kind === 'move_hit';
    const totalMs = Math.max(320, isHitPhase ? Math.round(durationMs * 0.85) : durationMs);

    if (isHitPhase && recipe.screenShake !== 'none') {
      arenaEl.setAttribute('data-vfx-shake', recipe.screenShake);
    }
    if (isHitPhase && recipe.targetTint !== 'none') {
      arenaEl.setAttribute('data-vfx-tint', `${step.targetSide || 'opponent'}_${recipe.targetTint}`);
    }

    const particles: SeededParticle[] = Array.from({ length: recipe.particleCount }, (_, i) => ({
      seedA: ((i * 73 + 19) % 100) / 100,
      seedB: ((i * 41 + 53) % 100) / 100,
      seedC: ((i * 29 + 7) % 100) / 100,
      size: 4.5 + ((i * 17) % 7),
      delay: ((i * 13) % 35) / 100,
    }));

    const startTs = performance.now();
    let rafId = 0;

    const renderFrame = (now: number) => {
      const rawT = clamp01((now - startTs) / totalMs);
      const t = isHitPhase ? 0.42 + rawT * 0.58 : rawT;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cssW = arenaEl.clientWidth || 640;
      const cssH = arenaEl.clientHeight || 300;
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, cssW, cssH);

      const { src, targets, isSelfTarget } = resolveStageAnchors(arenaEl, step, isDoubles);
      const primaryTarget = targets[0] || src;

      // 1. Gen 4 Signature Dimmed Backdrop & Neon Speed Lines
      const fadeEnvelope = rawT < 0.14 ? rawT / 0.14 : rawT > 0.84 ? (1 - rawT) / 0.16 : 1;
      if (recipe.dimBackdrop > 0.03) {
        ctx.save();
        ctx.globalAlpha = recipe.dimBackdrop * fadeEnvelope;
        ctx.fillStyle = recipe.backdropColor;
        ctx.fillRect(0, 0, cssW, cssH);

        if (recipe.speedLines === 'horizontal') {
          ctx.globalAlpha = Math.min(0.65, recipe.dimBackdrop * 0.85) * fadeEnvelope;
          const dir = src.x <= primaryTarget.x ? 1 : -1;
          for (let li = 0; li < 18; li++) {
            const ly = ((li * 59 + 17) % 100) * 0.01 * cssH;
            const lw = 65 + (li % 5) * 45;
            const lx = ((li * 137 + now * 0.9 * (dir > 0 ? 1 : -1)) % (cssW + lw * 2) + (cssW + lw * 2)) % (cssW + lw * 2) - lw;
            const grad = ctx.createLinearGradient(lx, ly, lx + lw, ly);
            grad.addColorStop(0, 'transparent');
            grad.addColorStop(0.5, li % 2 === 0 ? recipe.primaryColor : recipe.secondaryColor);
            grad.addColorStop(1, 'transparent');
            ctx.fillStyle = grad;
            ctx.fillRect(lx, ly, lw, 2 + (li % 3));
          }
        } else if (recipe.speedLines === 'radial') {
          ctx.globalAlpha = Math.min(0.55, recipe.dimBackdrop * 0.8) * fadeEnvelope;
          const cx = isSelfTarget ? src.x : primaryTarget.x;
          const cy = isSelfTarget ? src.y : primaryTarget.y;
          ctx.strokeStyle = recipe.primaryColor;
          for (let ri = 0; ri < 20; ri++) {
            const ang = (ri / 20) * Math.PI * 2 + rawT * 0.6;
            const r1 = 22 + ((rawT * 180 + ri * 17) % 80);
            const r2 = r1 + 55;
            ctx.lineWidth = ri % 2 === 0 ? 2.5 : 1.5;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
            ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // 2. Z-Move Golden Emblem / Dynamax Crimson Storm Cloud Header Overlay
      if (recipe.isZOverlay && rawT < 0.45) {
        const zt = clamp01(rawT / 0.45);
        ctx.save();
        ctx.translate(src.x, src.y);
        ctx.globalAlpha = Math.sin(zt * Math.PI) * 0.92;
        ctx.strokeStyle = '#facc15';
        ctx.shadowColor = '#f97316';
        ctx.shadowBlur = 20;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, 26 + zt * 46, 0, Math.PI * 2);
        ctx.stroke();
        // Draw glowing "Z" crest
        ctx.fillStyle = '#fef08a';
        ctx.font = '900 34px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Z', 0, -18 - zt * 14);
        ctx.restore();
      }

      if (recipe.isMaxOverlay) {
        ctx.save();
        ctx.globalAlpha = 0.72 * fadeEnvelope;
        for (let ci = 0; ci < 3; ci++) {
          const rx = cssW * 0.5 + Math.cos(now * 0.004 + ci * 2.1) * 32;
          const ry = 22 + ci * 6;
          const grad = ctx.createRadialGradient(rx, ry, 8, rx, ry, 130 - ci * 24);
          grad.addColorStop(0, 'rgba(244, 63, 94, 0.65)');
          grad.addColorStop(0.55, 'rgba(136, 19, 55, 0.42)');
          grad.addColorStop(1, 'transparent');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(rx, ry, 160 - ci * 25, 30 - ci * 5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 3. Main Gen 4 Choreography Renderer
      ctx.save();
      ctx.shadowColor = recipe.primaryColor;
      ctx.shadowBlur = 12;

      for (const tgt of targets) {
        const dx = tgt.x - src.x;
        const dy = tgt.y - src.y;
        const baseAngle = Math.atan2(dy, dx);

        switch (recipe.choreography) {
          case 'beam': {
            const headT = clamp01(t * 1.85);
            const tailT = clamp01((t - 0.55) * 2.2);
            const bx1 = src.x + dx * tailT;
            const by1 = src.y + dy * tailT;
            const bx2 = src.x + dx * headT;
            const by2 = src.y + dy * headT;
            const pulseW = recipe.beamWidth * (0.85 + 0.25 * Math.sin(now * 0.04));

            ctx.lineCap = 'round';
            ctx.strokeStyle = recipe.secondaryColor;
            ctx.lineWidth = pulseW * 1.45;
            ctx.globalAlpha = 0.55 * fadeEnvelope;
            ctx.beginPath();
            ctx.moveTo(bx1, by1);
            ctx.lineTo(bx2, by2);
            ctx.stroke();

            ctx.strokeStyle = recipe.primaryColor;
            ctx.lineWidth = pulseW;
            ctx.globalAlpha = 0.92 * fadeEnvelope;
            ctx.beginPath();
            ctx.moveTo(bx1, by1);
            ctx.lineTo(bx2, by2);
            ctx.stroke();

            ctx.strokeStyle = recipe.coreColor;
            ctx.lineWidth = Math.max(3, pulseW * 0.42);
            ctx.beginPath();
            ctx.moveTo(bx1, by1);
            ctx.lineTo(bx2, by2);
            ctx.stroke();

            // Spiraling particles along beam + impact burst
            for (const p of particles) {
              const pt = clamp01((t - p.delay * 0.5) * 1.6);
              if (pt <= 0) continue;
              const px = src.x + dx * pt + Math.cos(pt * 14 + p.seedA * 6.28) * 14;
              const py = src.y + dy * pt + Math.sin(pt * 14 + p.seedA * 6.28) * 14;
              drawParticleShape(ctx, recipe.particleShape, px, py, p.size * 0.85, baseAngle + pt * 4, recipe.primaryColor, recipe.coreColor);
            }
            if (headT >= 0.92) {
              const impT = clamp01((t - 0.45) / 0.55);
              ctx.globalAlpha = (1 - impT) * 0.9;
              ctx.strokeStyle = recipe.coreColor;
              ctx.lineWidth = 4;
              ctx.beginPath();
              ctx.arc(tgt.x, tgt.y, 14 + impT * 46, 0, Math.PI * 2);
              ctx.stroke();
            }
            break;
          }

          case 'fire_kanji': {
            // Iconic Gen 4 Fire Blast「大」character!
            if (t < 0.36) {
              const ft = t / 0.36;
              const fx = src.x + dx * ft;
              const fy = src.y + dy * ft;
              drawParticleShape(ctx, 'flame', fx, fy, 16 + ft * 8, baseAngle + Math.PI / 2, recipe.primaryColor, recipe.coreColor);
            } else {
              const kt = clamp01((t - 0.36) / 0.64);
              const scale = 34 + kt * 28;
              ctx.save();
              ctx.translate(tgt.x, tgt.y);
              ctx.globalAlpha = (1 - kt * 0.65) * 0.96;
              ctx.lineCap = 'round';
              const drawDaiStrokes = (color: string, w: number) => {
                ctx.strokeStyle = color;
                ctx.lineWidth = w;
                ctx.beginPath();
                // Horizontal stroke 一
                ctx.moveTo(-scale * 0.92, -scale * 0.25);
                ctx.lineTo(scale * 0.92, -scale * 0.25);
                // Center-left sweep 丿
                ctx.moveTo(0, -scale * 0.95);
                ctx.quadraticCurveTo(-scale * 0.1, scale * 0.15, -scale * 0.95, scale * 0.92);
                // Right sweep 捺
                ctx.moveTo(-scale * 0.05, -scale * 0.15);
                ctx.quadraticCurveTo(scale * 0.35, scale * 0.45, scale * 0.98, scale * 0.92);
                ctx.stroke();
              };
              ctx.shadowColor = '#ef4444';
              ctx.shadowBlur = 22;
              drawDaiStrokes('#dc2626', 16);
              drawDaiStrokes('#f97316', 10);
              drawDaiStrokes('#fef08a', 4.5);
              ctx.restore();

              for (const p of particles) {
                const ang = p.seedA * Math.PI * 2;
                const dist = kt * (25 + p.seedB * 65);
                drawParticleShape(
                  ctx,
                  'flame',
                  tgt.x + Math.cos(ang) * dist,
                  tgt.y + Math.sin(ang) * dist - kt * 18,
                  p.size * (1 - kt * 0.5),
                  0,
                  recipe.primaryColor,
                  recipe.coreColor,
                );
              }
            }
            break;
          }

          case 'thunder_sky': {
            const boltCount = recipe.beamWidth >= 20 ? 4 : 3;
            for (let bi = 0; bi < boltCount; bi++) {
              const offset = (bi - (boltCount - 1) / 2) * 18;
              const flickerSeed = Math.floor(now / 45) + bi * 13;
              drawJaggedLightning(
                ctx,
                tgt.x + offset * 1.4,
                0,
                tgt.x + offset * 0.45,
                tgt.y + 10,
                9,
                18,
                bi % 2 === 0 ? recipe.primaryColor : recipe.secondaryColor,
                recipe.coreColor,
                bi === 1 ? 6.5 : 4,
                flickerSeed,
              );
            }
            for (const p of particles) {
              const ang = p.seedA * Math.PI * 2;
              const r = 10 + ((t * 95 + p.seedB * 40) % 58);
              drawParticleShape(ctx, 'bolt', tgt.x + Math.cos(ang) * r, tgt.y + Math.sin(ang) * r, p.size * 0.85, ang, recipe.primaryColor, recipe.coreColor);
            }
            break;
          }

          case 'tidal_wave': {
            const dir = src.x <= tgt.x ? 1 : -1;
            const waveX = src.x + dx * clamp01(t * 1.25);
            for (let wi = 0; wi < 3; wi++) {
              const wx = waveX - dir * wi * 28;
              const wh = 56 + Math.sin(t * Math.PI) * 32 - wi * 10;
              ctx.save();
              ctx.globalAlpha = (0.72 - wi * 0.16) * fadeEnvelope;
              ctx.fillStyle = wi === 0 ? recipe.primaryColor : recipe.secondaryColor;
              ctx.beginPath();
              ctx.moveTo(wx - 45, tgt.y + 42);
              ctx.quadraticCurveTo(wx + dir * 24, tgt.y - wh, wx + dir * 48, tgt.y - wh * 0.55);
              ctx.quadraticCurveTo(wx + dir * 18, tgt.y, wx + 45, tgt.y + 42);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }
            for (const p of particles) {
              const px = waveX + (p.seedA - 0.5) * 90;
              const py = tgt.y + 24 - p.seedB * 75;
              drawParticleShape(ctx, 'bubble', px, py, p.size * 0.8, 0, recipe.coreColor, '#ffffff');
            }
            break;
          }

          case 'meteor_shower': {
            for (let mi = 0; mi < Math.min(14, Math.ceil(particles.length / 3)); mi++) {
              const p = particles[mi];
              const mt = clamp01((t - p.delay * 1.3) * 1.8);
              if (mt <= 0 || mt >= 1) continue;
              const startX = tgt.x - 110 + (p.seedA - 0.3) * 140;
              const startY = -25 - p.seedB * 40;
              const endX = tgt.x + (p.seedC - 0.5) * 58;
              const endY = tgt.y + (p.seedB - 0.5) * 28;
              const mx = startX + (endX - startX) * mt;
              const my = startY + (endY - startY) * mt;

              ctx.save();
              ctx.strokeStyle = recipe.secondaryColor;
              ctx.lineWidth = p.size * 1.1;
              ctx.globalAlpha = 0.65;
              ctx.beginPath();
              ctx.moveTo(mx - (endX - startX) * 0.22, my - (endY - startY) * 0.22);
              ctx.lineTo(mx, my);
              ctx.stroke();
              ctx.restore();

              drawParticleShape(ctx, recipe.particleShape, mx, my, p.size * 1.45, mt * 6, recipe.primaryColor, recipe.coreColor);
            }
            break;
          }

          case 'slash_cross': {
            const st = clamp01(t * 1.6);
            ctx.save();
            ctx.translate(tgt.x, tgt.y);
            ctx.lineCap = 'round';
            const slashes = [
              { a: -0.72, delay: 0 },
              { a: 0.72, delay: 0.16 },
              { a: -0.15, delay: 0.3 },
            ];
            for (const sl of slashes) {
              const lt = clamp01((st - sl.delay) * 2.2);
              if (lt <= 0) continue;
              ctx.save();
              ctx.rotate(sl.a);
              ctx.globalAlpha = (1 - lt * 0.55) * 0.95;
              const len = 54;
              ctx.strokeStyle = recipe.primaryColor;
              ctx.lineWidth = 10 * (1 - lt * 0.5);
              ctx.beginPath();
              ctx.moveTo(-len, 0);
              ctx.lineTo(-len + len * 2 * Math.min(1, lt * 1.6), 0);
              ctx.stroke();

              ctx.strokeStyle = recipe.coreColor;
              ctx.lineWidth = 3.5;
              ctx.stroke();
              ctx.restore();
            }
            ctx.restore();
            for (const p of particles.slice(0, 18)) {
              const ang = p.seedA * Math.PI * 2;
              const dist = st * (18 + p.seedB * 52);
              drawParticleShape(ctx, 'star', tgt.x + Math.cos(ang) * dist, tgt.y + Math.sin(ang) * dist, p.size * 0.65, ang, recipe.primaryColor, recipe.coreColor);
            }
            break;
          }

          case 'fang_bite': {
            const biteClose = t < 0.5 ? t / 0.5 : 1 - (t - 0.5) * 0.4;
            const gap = (1 - clamp01(biteClose)) * 38 + 3;
            ctx.save();
            ctx.translate(tgt.x, tgt.y);
            ctx.fillStyle = recipe.coreColor;
            ctx.strokeStyle = recipe.primaryColor;
            ctx.lineWidth = 2.5;
            // Upper 4 fangs & lower 4 fangs
            for (let fi = -1.5; fi <= 1.5; fi += 1) {
              const fx = fi * 15;
              ctx.beginPath();
              ctx.moveTo(fx - 7, -gap - 22);
              ctx.lineTo(fx + 7, -gap - 22);
              ctx.lineTo(fx, -gap);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();

              ctx.beginPath();
              ctx.moveTo(fx - 7, gap + 22);
              ctx.lineTo(fx + 7, gap + 22);
              ctx.lineTo(fx, gap);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            }
            ctx.restore();
            if (t >= 0.45) {
              const bt = (t - 0.45) / 0.55;
              for (const p of particles.slice(0, 16)) {
                const ang = p.seedA * Math.PI * 2;
                drawParticleShape(ctx, 'star', tgt.x + Math.cos(ang) * bt * 48, tgt.y + Math.sin(ang) * bt * 48, p.size * 0.8, ang, recipe.primaryColor, recipe.coreColor);
              }
            }
            break;
          }

          case 'fist_barrage': {
            const hits = 7;
            for (let hi = 0; hi < hits; hi++) {
              const ht = clamp01((t - hi * 0.09) * 2.8);
              if (ht <= 0 || ht >= 1) continue;
              const ox = tgt.x + Math.cos(hi * 2.35) * 26;
              const oy = tgt.y + Math.sin(hi * 2.35) * 22;
              ctx.save();
              ctx.globalAlpha = 1 - ht * 0.7;
              drawParticleShape(ctx, 'fist', ox, oy, 11 + ht * 8, hi * 0.5, recipe.primaryColor, recipe.coreColor);
              ctx.strokeStyle = recipe.coreColor;
              ctx.lineWidth = 2.5;
              ctx.beginPath();
              ctx.arc(ox, oy, 8 + ht * 28, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
            break;
          }

          case 'whip_lash': {
            const wt = clamp01(t * 1.65);
            ctx.save();
            ctx.strokeStyle = recipe.primaryColor;
            ctx.lineWidth = 6;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(src.x, src.y);
            const cx = (src.x + tgt.x) * 0.5 + Math.sin(wt * Math.PI * 2) * 35;
            const cy = (src.y + tgt.y) * 0.5 - 48 * Math.sin(wt * Math.PI);
            ctx.quadraticCurveTo(cx, cy, src.x + dx * wt, src.y + dy * wt);
            ctx.stroke();
            ctx.strokeStyle = recipe.coreColor;
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.restore();
            if (wt > 0.7) {
              drawParticleShape(ctx, 'leaf', tgt.x, tgt.y, 12, wt * 5, recipe.secondaryColor, recipe.coreColor);
            }
            break;
          }

          case 'projectile_barrage': {
            for (const p of particles) {
              const pt = clamp01((t - p.delay * 1.2) * 1.9);
              if (pt <= 0 || pt >= 1) continue;
              const arc = Math.sin(pt * Math.PI) * (p.seedA - 0.5) * 44;
              const px = src.x + dx * pt;
              const py = src.y + dy * pt + arc;
              drawParticleShape(ctx, recipe.particleShape, px, py, p.size, baseAngle + pt * 9, recipe.primaryColor, recipe.coreColor);
            }
            break;
          }

          case 'orb_pulse': {
            const ot = clamp01(t * 1.45);
            const ox = src.x + dx * ot;
            const oy = src.y + dy * ot;
            const orbR = (recipe.isZOverlay || recipe.isMaxOverlay ? 26 : 16) * (0.9 + 0.15 * Math.sin(now * 0.035));
            ctx.save();
            const g = ctx.createRadialGradient(ox, oy, 2, ox, oy, orbR * 1.5);
            g.addColorStop(0, recipe.coreColor);
            g.addColorStop(0.45, recipe.primaryColor);
            g.addColorStop(0.85, recipe.secondaryColor);
            g.addColorStop(1, 'transparent');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(ox, oy, orbR * 1.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            for (let oi = 0; oi < 8; oi++) {
              const ang = now * 0.015 + (oi * Math.PI) / 4;
              drawParticleShape(
                ctx,
                recipe.particleShape,
                ox + Math.cos(ang) * (orbR + 6),
                oy + Math.sin(ang) * (orbR + 6),
                4.5,
                ang,
                recipe.secondaryColor,
                recipe.coreColor,
              );
            }
            if (ot >= 0.96) {
              const bt = clamp01((t - 0.65) / 0.35);
              ctx.strokeStyle = recipe.primaryColor;
              ctx.lineWidth = 4 * (1 - bt);
              ctx.beginPath();
              ctx.arc(tgt.x, tgt.y, 14 + bt * 52, 0, Math.PI * 2);
              ctx.stroke();
            }
            break;
          }

          case 'moon_pillar': {
            ctx.save();
            const moonY = 34;
            ctx.globalAlpha = fadeEnvelope * 0.9;
            // Crescent / full moon halo above target
            const mg = ctx.createRadialGradient(tgt.x, moonY, 6, tgt.x, moonY, 34);
            mg.addColorStop(0, '#ffffff');
            mg.addColorStop(0.55, recipe.primaryColor);
            mg.addColorStop(1, 'transparent');
            ctx.fillStyle = mg;
            ctx.beginPath();
            ctx.arc(tgt.x, moonY, 34, 0, Math.PI * 2);
            ctx.fill();

            // Descending celestial light pillar
            const pillarW = (24 + Math.sin(t * Math.PI) * 18) * fadeEnvelope;
            const pg = ctx.createLinearGradient(tgt.x - pillarW, 0, tgt.x + pillarW, 0);
            pg.addColorStop(0, 'transparent');
            pg.addColorStop(0.3, recipe.primaryColor);
            pg.addColorStop(0.5, recipe.coreColor);
            pg.addColorStop(0.7, recipe.primaryColor);
            pg.addColorStop(1, 'transparent');
            ctx.globalAlpha = 0.78 * fadeEnvelope;
            ctx.fillStyle = pg;
            ctx.fillRect(tgt.x - pillarW, moonY, pillarW * 2, tgt.y - moonY + 26);
            ctx.restore();

            for (const p of particles) {
              const py = moonY + ((t * 180 + p.seedA * 140) % Math.max(40, tgt.y - moonY + 20));
              const px = tgt.x + (p.seedB - 0.5) * 64;
              drawParticleShape(ctx, 'star', px, py, p.size * 0.75, t * 4, recipe.secondaryColor, '#ffffff');
            }
            break;
          }

          case 'psychic_warp': {
            for (let wi = 0; wi < 6; wi++) {
              const wt = ((t * 1.6 + wi * 0.16) % 1);
              const rx = 14 + wt * 54;
              const ry = 10 + wt * 36;
              const wobX = Math.sin(now * 0.02 + wi) * 6;
              ctx.save();
              ctx.globalAlpha = (1 - wt) * 0.9 * fadeEnvelope;
              ctx.strokeStyle = wi % 2 === 0 ? recipe.primaryColor : recipe.secondaryColor;
              ctx.lineWidth = 3.2;
              ctx.beginPath();
              ctx.ellipse(tgt.x + wobX, tgt.y, rx, ry, wi * 0.35, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
            break;
          }

          case 'shockwave_rings': {
            for (let ri = 0; ri < 5; ri++) {
              const rt = clamp01((t - ri * 0.12) * 1.65);
              if (rt <= 0) continue;
              const rx = src.x + dx * rt;
              const ry = src.y + dy * rt;
              ctx.save();
              ctx.globalAlpha = (1 - rt * 0.55) * 0.9;
              ctx.strokeStyle = ri % 2 === 0 ? recipe.primaryColor : recipe.secondaryColor;
              ctx.lineWidth = 4 - rt * 2;
              ctx.beginPath();
              ctx.ellipse(rx, ry, 10 + rt * 32, 18 + rt * 44, baseAngle, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
            if (recipe.particleShape === 'note') {
              for (const p of particles.slice(0, 12)) {
                const nt = clamp01((t - p.delay) * 1.5);
                if (nt <= 0) continue;
                drawParticleShape(
                  ctx,
                  'note',
                  src.x + dx * nt + (p.seedA - 0.5) * 32,
                  src.y + dy * nt - Math.sin(nt * Math.PI) * 20,
                  p.size,
                  0,
                  recipe.primaryColor,
                  recipe.coreColor,
                );
              }
            }
            break;
          }

          case 'earthquake_fissure': {
            const groundY = tgt.y + 26;
            drawJaggedLightning(
              ctx,
              tgt.x - 68,
              groundY,
              tgt.x + 68,
              groundY,
              8,
              10,
              recipe.primaryColor,
              recipe.coreColor,
              5,
              42,
            );
            // Erupting rock pillars around target
            for (let pi = 0; pi < 6; pi++) {
              const pt = clamp01((t - pi * 0.06) * 2.1);
              const pop = Math.sin(pt * Math.PI);
              if (pop <= 0) continue;
              const px = tgt.x - 50 + pi * 20;
              const ph = pop * (32 + (pi % 3) * 14);
              ctx.save();
              ctx.fillStyle = pi % 2 === 0 ? recipe.primaryColor : recipe.secondaryColor;
              ctx.strokeStyle = recipe.coreColor;
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.moveTo(px - 9, groundY + 4);
              ctx.lineTo(px, groundY - ph);
              ctx.lineTo(px + 9, groundY + 4);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
              ctx.restore();
            }
            break;
          }

          case 'vortex_storm': {
            for (const p of particles) {
              const spin = t * 11 + p.seedA * Math.PI * 2;
              const heightFrac = ((p.seedB + t * 1.4) % 1);
              const coneR = 14 + heightFrac * 44;
              const px = tgt.x + Math.cos(spin) * coneR;
              const py = tgt.y + 34 - heightFrac * 86 + Math.sin(spin) * 9;
              drawParticleShape(ctx, recipe.particleShape, px, py, p.size * 0.9, spin, recipe.primaryColor, recipe.coreColor);
            }
            break;
          }

          case 'drain_absorb': {
            for (const p of particles) {
              const dt = clamp01((t - p.delay * 1.1) * 1.7);
              if (dt <= 0 || dt >= 1) continue;
              // Flows FROM target TO attacker (`src`)!
              const inv = 1 - dt;
              const arc = Math.sin(dt * Math.PI) * (p.seedA - 0.5) * 52;
              const px = src.x + dx * inv + arc * 0.4;
              const py = src.y + dy * inv - Math.sin(dt * Math.PI) * 28;
              drawParticleShape(ctx, 'orb', px, py, p.size * 0.85, 0, '#4ade80', '#fef08a');
            }
            if (t > 0.45) {
              const ht = (t - 0.45) / 0.55;
              ctx.strokeStyle = '#4ade80';
              ctx.lineWidth = 3 * (1 - ht);
              ctx.beginPath();
              ctx.arc(src.x, src.y, 14 + ht * 32, 0, Math.PI * 2);
              ctx.stroke();
            }
            break;
          }

          case 'powder_spore': {
            for (const p of particles) {
              const ang = t * 4 + p.seedA * Math.PI * 2;
              const rad = (1 - t * 0.45) * (16 + p.seedB * 36);
              const px = tgt.x + Math.cos(ang) * rad;
              const py = tgt.y - 16 + Math.sin(ang) * rad * 0.65 + t * 18;
              drawParticleShape(ctx, recipe.particleShape, px, py, p.size * 0.78, ang, recipe.primaryColor, recipe.coreColor);
            }
            break;
          }

          case 'swords_dance': {
            // 4 phantom glowing blades orbiting user + classic Gen 4 orange-red upward stat stream!
            const center = src;
            for (let si = 0; si < 4; si++) {
              const ang = t * Math.PI * 3.2 + (si * Math.PI) / 2;
              const rx = Math.cos(ang) * 38;
              const ry = Math.sin(ang) * 14 - Math.max(0, t - 0.6) * 55;
              ctx.save();
              ctx.translate(center.x + rx, center.y + ry);
              ctx.fillStyle = '#e2e8f0';
              ctx.strokeStyle = recipe.primaryColor;
              ctx.lineWidth = 2;
              // Blade
              ctx.beginPath();
              ctx.moveTo(0, -24);
              ctx.lineTo(5, 4);
              ctx.lineTo(-5, 4);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
              // Hilt
              ctx.fillStyle = '#facc15';
              ctx.fillRect(-9, 4, 18, 3.5);
              ctx.fillRect(-2.5, 7.5, 5, 7);
              ctx.restore();
            }
            // Gen 4 red upward stat streaks
            for (let li = 0; li < 16; li++) {
              const p = particles[li % particles.length];
              const prog = ((t * 2.1 + p.seedA) % 1);
              const lx = center.x + (p.seedB - 0.5) * 56;
              const ly = center.y + 28 - prog * 68;
              ctx.fillStyle = li % 2 === 0 ? '#fb923c' : '#fef08a';
              ctx.globalAlpha = Math.sin(prog * Math.PI) * 0.88;
              ctx.fillRect(lx, ly, 3, 14);
            }
            break;
          }

          case 'stat_stream': {
            const isUp = recipe.statDirection !== 'down';
            const center = isSelfTarget ? src : tgt;
            for (let li = 0; li < 22; li++) {
              const p = particles[li % particles.length];
              const prog = ((t * 2.2 + p.seedA) % 1);
              const lx = center.x + (p.seedB - 0.5) * 60;
              const ly = isUp ? center.y + 30 - prog * 72 : center.y - 38 + prog * 72;
              ctx.save();
              ctx.globalAlpha = Math.sin(prog * Math.PI) * 0.9;
              ctx.fillStyle = isUp ? (li % 2 === 0 ? '#fb923c' : '#fde047') : (li % 2 === 0 ? '#38bdf8' : '#93c5fd');
              ctx.fillRect(lx, ly, 3.2, 16);
              ctx.restore();
            }
            break;
          }

          case 'heal_sparkle': {
            const center = src;
            ctx.save();
            ctx.globalAlpha = Math.sin(t * Math.PI) * 0.85;
            ctx.strokeStyle = recipe.secondaryColor;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.ellipse(center.x, center.y + 22 - t * 36, 36, 12, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();

            for (const p of particles.slice(0, 18)) {
              const prog = ((t * 1.5 + p.seedA) % 1);
              const ang = prog * 6 + p.seedB * 6.28;
              const px = center.x + Math.cos(ang) * 28;
              const py = center.y + 26 - prog * 68;
              drawParticleShape(ctx, 'star', px, py, p.size * 0.8, prog * 3, recipe.primaryColor, '#ffffff');
            }
            break;
          }

          case 'shield_barrier': {
            const center = src;
            const faceDir = src.x <= primaryTarget.x ? 1 : -1;
            const bx = center.x + faceDir * 24;
            const by = center.y;
            ctx.save();
            ctx.globalAlpha = Math.sin(clamp01(t * 1.2) * Math.PI) * 0.92;
            const sg = ctx.createRadialGradient(bx, by, 6, bx, by, 44);
            sg.addColorStop(0, 'rgba(255,255,255,0.35)');
            sg.addColorStop(0.7, recipe.primaryColor);
            sg.addColorStop(1, 'transparent');
            ctx.fillStyle = sg;
            ctx.strokeStyle = recipe.coreColor;
            ctx.lineWidth = 3;
            // Hexagonal barrier grid
            ctx.beginPath();
            for (let hi = 0; hi < 6; hi++) {
              const a = (hi * Math.PI) / 3;
              const hx = bx + Math.cos(a) * 38;
              const hy = by + Math.sin(a) * 42;
              if (hi === 0) ctx.moveTo(hx, hy);
              else ctx.lineTo(hx, hy);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
            break;
          }

          case 'explosion_nova': {
            const center = recipe.choreography === 'explosion_nova' && isSelfTarget ? src : tgt;
            if (t < 0.2) {
              const ct = 1 - t / 0.2;
              ctx.strokeStyle = recipe.coreColor;
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.arc(center.x, center.y, 6 + ct * 42, 0, Math.PI * 2);
              ctx.stroke();
            } else {
              const et = (t - 0.2) / 0.8;
              const maxR = Math.max(cssW, cssH) * 0.45;
              const r = 16 + et * maxR;
              ctx.save();
              ctx.globalAlpha = (1 - et) * 0.92;
              const eg = ctx.createRadialGradient(center.x, center.y, 4, center.x, center.y, r);
              eg.addColorStop(0, '#ffffff');
              eg.addColorStop(0.35, recipe.coreColor);
              eg.addColorStop(0.7, recipe.primaryColor);
              eg.addColorStop(1, 'transparent');
              ctx.fillStyle = eg;
              ctx.beginPath();
              ctx.arc(center.x, center.y, r, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
            break;
          }

          default: {
            // dash_tackle: blazing elemental comet streak + impact shockwave
            const dt = clamp01(t * 1.9);
            const curX = src.x + dx * dt;
            const curY = src.y + dy * dt;
            for (let ti = 0; ti < 5; ti++) {
              const trailT = clamp01(dt - ti * 0.08);
              const tx = src.x + dx * trailT;
              const ty = src.y + dy * trailT;
              ctx.save();
              ctx.globalAlpha = (0.75 - ti * 0.13) * fadeEnvelope;
              drawParticleShape(
                ctx,
                recipe.particleShape,
                tx,
                ty,
                (14 - ti * 2) * (recipe.isZOverlay || recipe.isMaxOverlay ? 1.35 : 1),
                baseAngle,
                ti === 0 ? recipe.coreColor : recipe.primaryColor,
                recipe.coreColor,
              );
              ctx.restore();
            }
            if (dt >= 0.88) {
              const it = clamp01((t - 0.45) / 0.55);
              ctx.save();
              ctx.globalAlpha = 1 - it;
              ctx.strokeStyle = recipe.primaryColor;
              ctx.lineWidth = 4;
              ctx.beginPath();
              ctx.arc(curX, curY, 12 + it * 44, 0, Math.PI * 2);
              ctx.stroke();
              for (const p of particles.slice(0, 16)) {
                const ang = p.seedA * Math.PI * 2;
                drawParticleShape(
                  ctx,
                  recipe.particleShape,
                  tgt.x + Math.cos(ang) * it * 46,
                  tgt.y + Math.sin(ang) * it * 46,
                  p.size * 0.8,
                  ang,
                  recipe.primaryColor,
                  recipe.coreColor,
                );
              }
              ctx.restore();
            }
            break;
          }
        }
      }

      ctx.restore();
      ctx.restore();

      if (rawT < 1) {
        rafId = window.requestAnimationFrame(renderFrame);
      } else {
        const c2 = canvas.getContext('2d');
        if (c2) c2.clearRect(0, 0, canvas.width, canvas.height);
        arenaEl.removeAttribute('data-vfx-shake');
        arenaEl.removeAttribute('data-vfx-tint');
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      arenaEl.removeAttribute('data-vfx-shake');
      arenaEl.removeAttribute('data-vfx-tint');
    };
  }, [activeStep?.id, isDoubles, durationMs]);

  return (
    <canvas
      ref={canvasRef}
      className="arena-move-vfx-canvas"
      aria-hidden="true"
    />
  );
};
