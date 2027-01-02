/**
 * Lightweight zero-dependency WebAudio handheld-style Pokémon RPG SFX synthesizer.
 * Persists user mute/volume preference in localStorage and safely handles browser autoplay policy.
 */

export type SfxKind =
  | 'click'
  | 'confirm'
  | 'toast'
  | 'battle_start'
  | 'move_physical'
  | 'move_special'
  | 'move_status'
  | 'hit_normal'
  | 'hit_super'
  | 'hit_weak'
  | 'hit_crit'
  | 'miss'
  | 'stat_up'
  | 'stat_down'
  | 'mechanic'
  | 'aura'
  | 'ball_throw'
  | 'ball_shake'
  | 'catch_success'
  | 'catch_fail'
  | 'heal'
  | 'faint'
  | 'victory'
  | 'defeat'
  | 'medal';

const LS_SFX_ENABLED = 'pokemon_rpg_sfx_enabled';
const LS_SFX_VOLUME = 'pokemon_rpg_sfx_volume';

interface ToneStep {
  freq: number;
  endFreq?: number;
  start: number; // seconds offset
  dur: number; // seconds
  type?: OscillatorType;
  gain?: number;
}

class SfxEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private volume = 0.45;
  private listeners = new Set<() => void>();
  private idleSuspendTimer: ReturnType<typeof setTimeout> | null = null;
  private visibilityHooked = false;

  constructor() {
    try {
      const savedEn = localStorage.getItem(LS_SFX_ENABLED);
      if (savedEn !== null) this.enabled = savedEn !== '0';
      const savedVol = localStorage.getItem(LS_SFX_VOLUME);
      if (savedVol !== null) {
        const v = Number(savedVol);
        if (Number.isFinite(v)) this.volume = Math.max(0, Math.min(1, v));
      }
    } catch {}
    this.hookVisibility();
  }

  private hookVisibility() {
    if (this.visibilityHooked || typeof document === 'undefined') return;
    this.visibilityHooked = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        this.suspendContext();
      }
    });
  }

  private suspendContext() {
    if (this.idleSuspendTimer !== null) {
      clearTimeout(this.idleSuspendTimer);
      this.idleSuspendTimer = null;
    }
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  private scheduleIdleSuspend() {
    if (this.idleSuspendTimer !== null) {
      clearTimeout(this.idleSuspendTimer);
    }
    this.idleSuspendTimer = setTimeout(() => {
      this.idleSuspendTimer = null;
      if (this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    }, 15000);
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    this.hookVisibility();
    if (!this.ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.scheduleIdleSuspend();
    return this.ctx;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  getVolume(): number {
    return this.volume;
  }

  setEnabled(en: boolean) {
    this.enabled = Boolean(en);
    try {
      localStorage.setItem(LS_SFX_ENABLED, this.enabled ? '1' : '0');
    } catch {}
    this.notify();
  }

  setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, Number(vol) || 0));
    try {
      localStorage.setItem(LS_SFX_VOLUME, String(this.volume));
    } catch {}
    this.notify();
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify() {
    for (const fn of this.listeners) fn();
  }

  private scheduleTones(steps: ToneStep[]) {
    if (!this.enabled || this.volume <= 0.005) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + 0.005;

    for (const st of steps) {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = st.type || 'square';
      const t0 = now + st.start;
      const t1 = t0 + Math.max(0.015, st.dur);
      osc.frequency.setValueAtTime(Math.max(40, st.freq), t0);
      if (st.endFreq && st.endFreq !== st.freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, st.endFreq), t1);
      }
      const peak = Math.max(0.001, (st.gain ?? 0.25) * this.volume);
      gainNode.gain.setValueAtTime(0.0001, t0);
      gainNode.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.012, st.dur * 0.25));
      gainNode.gain.exponentialRampToValueAtTime(0.0001, t1);
      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t1 + 0.01);
    }
  }

  private scheduleNoiseBurst(dur: number, startOffset = 0, gainScale = 0.22, filterFreq = 1200) {
    if (!this.enabled || this.volume <= 0.005) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const len = Math.max(256, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gainNode = ctx.createGain();
    const now = ctx.currentTime + startOffset + 0.005;
    gainNode.gain.setValueAtTime(Math.max(0.001, gainScale * this.volume), now);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(ctx.destination);
    src.start(now);
  }

  play(kind: SfxKind) {
    if (!this.enabled || this.volume <= 0.005) return;
    switch (kind) {
      case 'click':
        this.scheduleTones([{ freq: 880, endFreq: 1120, start: 0, dur: 0.045, type: 'triangle', gain: 0.16 }]);
        break;
      case 'confirm':
        this.scheduleTones([
          { freq: 660, start: 0, dur: 0.055, type: 'square', gain: 0.14 },
          { freq: 990, start: 0.055, dur: 0.085, type: 'square', gain: 0.16 },
        ]);
        break;
      case 'toast':
        this.scheduleTones([
          { freq: 784, start: 0, dur: 0.06, type: 'sine', gain: 0.16 },
          { freq: 1046, start: 0.06, dur: 0.09, type: 'sine', gain: 0.16 },
        ]);
        break;
      case 'battle_start':
        this.scheduleTones([
          { freq: 330, start: 0, dur: 0.07, type: 'square', gain: 0.18 },
          { freq: 392, start: 0.07, dur: 0.07, type: 'square', gain: 0.18 },
          { freq: 494, start: 0.14, dur: 0.07, type: 'square', gain: 0.2 },
          { freq: 659, start: 0.21, dur: 0.16, type: 'sawtooth', gain: 0.22 },
        ]);
        break;
      case 'move_physical':
        this.scheduleNoiseBurst(0.11, 0, 0.22, 900);
        this.scheduleTones([{ freq: 280, endFreq: 110, start: 0, dur: 0.12, type: 'sawtooth', gain: 0.18 }]);
        break;
      case 'move_special':
        this.scheduleTones([
          { freq: 440, endFreq: 1320, start: 0, dur: 0.14, type: 'sine', gain: 0.2 },
          { freq: 660, endFreq: 1560, start: 0.05, dur: 0.14, type: 'triangle', gain: 0.16 },
        ]);
        break;
      case 'move_status':
        this.scheduleTones([
          { freq: 523, endFreq: 784, start: 0, dur: 0.11, type: 'sine', gain: 0.16 },
          { freq: 659, endFreq: 988, start: 0.09, dur: 0.12, type: 'sine', gain: 0.16 },
        ]);
        break;
      case 'hit_normal':
        this.scheduleNoiseBurst(0.12, 0, 0.28, 700);
        this.scheduleTones([{ freq: 210, endFreq: 75, start: 0, dur: 0.13, type: 'square', gain: 0.24 }]);
        break;
      case 'hit_super':
        this.scheduleNoiseBurst(0.18, 0, 0.34, 1400);
        this.scheduleTones([
          { freq: 320, endFreq: 95, start: 0, dur: 0.12, type: 'sawtooth', gain: 0.28 },
          { freq: 620, endFreq: 140, start: 0.07, dur: 0.18, type: 'square', gain: 0.26 },
        ]);
        break;
      case 'hit_weak':
        this.scheduleTones([{ freq: 165, endFreq: 120, start: 0, dur: 0.11, type: 'triangle', gain: 0.18 }]);
        break;
      case 'hit_crit':
        this.scheduleNoiseBurst(0.22, 0, 0.36, 1800);
        this.scheduleTones([
          { freq: 920, endFreq: 480, start: 0, dur: 0.08, type: 'square', gain: 0.26 },
          { freq: 1240, endFreq: 180, start: 0.06, dur: 0.2, type: 'sawtooth', gain: 0.28 },
        ]);
        break;
      case 'miss':
        this.scheduleTones([{ freq: 540, endFreq: 260, start: 0, dur: 0.14, type: 'sine', gain: 0.15 }]);
        break;
      case 'stat_up':
        this.scheduleTones([
          { freq: 440, start: 0, dur: 0.07, type: 'triangle', gain: 0.18 },
          { freq: 554, start: 0.07, dur: 0.07, type: 'triangle', gain: 0.18 },
          { freq: 659, start: 0.14, dur: 0.07, type: 'triangle', gain: 0.2 },
          { freq: 880, start: 0.21, dur: 0.12, type: 'triangle', gain: 0.2 },
        ]);
        break;
      case 'stat_down':
        this.scheduleTones([
          { freq: 587, start: 0, dur: 0.07, type: 'triangle', gain: 0.18 },
          { freq: 494, start: 0.07, dur: 0.07, type: 'triangle', gain: 0.18 },
          { freq: 392, start: 0.14, dur: 0.12, type: 'triangle', gain: 0.18 },
        ]);
        break;
      case 'mechanic':
        this.scheduleTones([
          { freq: 392, endFreq: 784, start: 0, dur: 0.14, type: 'sawtooth', gain: 0.2 },
          { freq: 523, endFreq: 1046, start: 0.1, dur: 0.16, type: 'triangle', gain: 0.22 },
          { freq: 784, endFreq: 1568, start: 0.2, dur: 0.22, type: 'sine', gain: 0.24 },
        ]);
        break;
      case 'aura':
        this.scheduleTones([
          { freq: 330, endFreq: 660, start: 0, dur: 0.16, type: 'sine', gain: 0.18 },
          { freq: 495, endFreq: 990, start: 0.08, dur: 0.18, type: 'triangle', gain: 0.16 },
        ]);
        break;
      case 'ball_throw':
        this.scheduleTones([{ freq: 320, endFreq: 1080, start: 0, dur: 0.18, type: 'sine', gain: 0.18 }]);
        break;
      case 'ball_shake':
        this.scheduleTones([
          { freq: 240, endFreq: 340, start: 0, dur: 0.08, type: 'triangle', gain: 0.2 },
          { freq: 340, endFreq: 220, start: 0.09, dur: 0.08, type: 'triangle', gain: 0.18 },
        ]);
        break;
      case 'catch_success':
        this.scheduleTones([
          { freq: 523, start: 0, dur: 0.09, type: 'square', gain: 0.2 },
          { freq: 659, start: 0.1, dur: 0.09, type: 'square', gain: 0.2 },
          { freq: 784, start: 0.2, dur: 0.09, type: 'square', gain: 0.2 },
          { freq: 1046, start: 0.3, dur: 0.28, type: 'square', gain: 0.24 },
        ]);
        break;
      case 'catch_fail':
        this.scheduleNoiseBurst(0.14, 0, 0.26, 1200);
        this.scheduleTones([{ freq: 420, endFreq: 160, start: 0, dur: 0.18, type: 'sawtooth', gain: 0.2 }]);
        break;
      case 'heal':
        this.scheduleTones([
          { freq: 587, start: 0, dur: 0.08, type: 'sine', gain: 0.2 },
          { freq: 784, start: 0.08, dur: 0.08, type: 'sine', gain: 0.2 },
          { freq: 988, start: 0.16, dur: 0.08, type: 'sine', gain: 0.2 },
          { freq: 1175, start: 0.24, dur: 0.16, type: 'sine', gain: 0.22 },
        ]);
        break;
      case 'faint':
        this.scheduleTones([
          { freq: 392, endFreq: 260, start: 0, dur: 0.14, type: 'sawtooth', gain: 0.2 },
          { freq: 260, endFreq: 110, start: 0.14, dur: 0.26, type: 'sawtooth', gain: 0.2 },
        ]);
        break;
      case 'victory':
        this.scheduleTones([
          { freq: 523, start: 0, dur: 0.1, type: 'square', gain: 0.2 },
          { freq: 659, start: 0.11, dur: 0.1, type: 'square', gain: 0.2 },
          { freq: 784, start: 0.22, dur: 0.1, type: 'square', gain: 0.2 },
          { freq: 1046, start: 0.33, dur: 0.14, type: 'square', gain: 0.22 },
          { freq: 784, start: 0.48, dur: 0.1, type: 'square', gain: 0.2 },
          { freq: 1046, start: 0.6, dur: 0.34, type: 'square', gain: 0.24 },
        ]);
        break;
      case 'defeat':
        this.scheduleTones([
          { freq: 392, start: 0, dur: 0.14, type: 'triangle', gain: 0.2 },
          { freq: 349, start: 0.15, dur: 0.14, type: 'triangle', gain: 0.2 },
          { freq: 330, start: 0.3, dur: 0.14, type: 'triangle', gain: 0.2 },
          { freq: 261, start: 0.45, dur: 0.35, type: 'triangle', gain: 0.2 },
        ]);
        break;
      case 'medal':
        this.scheduleTones([
          { freq: 880, start: 0, dur: 0.08, type: 'sine', gain: 0.22 },
          { freq: 1109, start: 0.08, dur: 0.08, type: 'sine', gain: 0.22 },
          { freq: 1319, start: 0.16, dur: 0.08, type: 'sine', gain: 0.22 },
          { freq: 1760, start: 0.24, dur: 0.26, type: 'sine', gain: 0.25 },
        ]);
        break;
    }
  }

  /** Gen 4 DS handheld-inspired elemental move & stat-stream SFX synthesizer */
  playMoveAnnounce(params: {
    moveType?: string;
    category?: 'Physical' | 'Special' | 'Status' | string;
    isZMove?: boolean;
    isMaxMove?: boolean;
    statDirection?: 'up' | 'down';
  }) {
    if (!this.enabled || this.volume <= 0.005) return;
    if (params.isZMove || params.isMaxMove) {
      this.scheduleTones([
        { freq: 294, endFreq: 587, start: 0, dur: 0.11, type: 'sawtooth', gain: 0.22 },
        { freq: 587, endFreq: 1175, start: 0.09, dur: 0.18, type: 'square', gain: 0.24 },
      ]);
    }
    if (params.statDirection === 'up') {
      // Classic Gen 4 shimmering upward stat-rise arpeggio
      this.scheduleTones([
        { freq: 440, endFreq: 523, start: 0.02, dur: 0.06, type: 'triangle', gain: 0.18 },
        { freq: 554, endFreq: 659, start: 0.08, dur: 0.06, type: 'triangle', gain: 0.19 },
        { freq: 659, endFreq: 880, start: 0.14, dur: 0.07, type: 'triangle', gain: 0.2 },
        { freq: 880, endFreq: 1175, start: 0.21, dur: 0.12, type: 'sine', gain: 0.22 },
      ]);
      return;
    }
    if (params.statDirection === 'down') {
      this.scheduleTones([
        { freq: 698, endFreq: 587, start: 0.02, dur: 0.07, type: 'triangle', gain: 0.18 },
        { freq: 523, endFreq: 392, start: 0.09, dur: 0.08, type: 'triangle', gain: 0.18 },
        { freq: 392, endFreq: 247, start: 0.17, dur: 0.13, type: 'sawtooth', gain: 0.18 },
      ]);
      return;
    }

    switch (params.moveType) {
      case 'Fire':
        this.scheduleNoiseBurst(0.24, 0, 0.28, 720);
        this.scheduleTones([{ freq: 220, endFreq: 480, start: 0, dur: 0.2, type: 'sawtooth', gain: 0.18 }]);
        break;
      case 'Water':
        this.scheduleTones([
          { freq: 520, endFreq: 880, start: 0, dur: 0.07, type: 'sine', gain: 0.2 },
          { freq: 680, endFreq: 1120, start: 0.06, dur: 0.08, type: 'sine', gain: 0.2 },
          { freq: 480, endFreq: 960, start: 0.13, dur: 0.09, type: 'triangle', gain: 0.18 },
        ]);
        break;
      case 'Electric':
        this.scheduleNoiseBurst(0.16, 0, 0.22, 2400);
        this.scheduleTones([
          { freq: 1320, endFreq: 620, start: 0, dur: 0.05, type: 'square', gain: 0.22 },
          { freq: 1680, endFreq: 740, start: 0.05, dur: 0.06, type: 'square', gain: 0.24 },
          { freq: 1480, endFreq: 420, start: 0.11, dur: 0.08, type: 'sawtooth', gain: 0.22 },
        ]);
        break;
      case 'Ice':
        this.scheduleTones([
          { freq: 1568, endFreq: 2093, start: 0, dur: 0.07, type: 'sine', gain: 0.2 },
          { freq: 1976, endFreq: 2637, start: 0.06, dur: 0.09, type: 'triangle', gain: 0.2 },
        ]);
        break;
      case 'Grass':
        this.scheduleNoiseBurst(0.13, 0, 0.16, 1800);
        this.scheduleTones([
          { freq: 659, endFreq: 1046, start: 0.02, dur: 0.11, type: 'triangle', gain: 0.18 },
        ]);
        break;
      case 'Psychic':
      case 'Ghost':
      case 'Fairy':
        this.scheduleTones([
          { freq: 622, endFreq: 932, start: 0, dur: 0.09, type: 'sine', gain: 0.19 },
          { freq: 932, endFreq: 740, start: 0.08, dur: 0.09, type: 'sine', gain: 0.19 },
          { freq: 830, endFreq: 1244, start: 0.16, dur: 0.11, type: 'triangle', gain: 0.18 },
        ]);
        break;
      case 'Ground':
      case 'Rock':
        this.scheduleNoiseBurst(0.24, 0, 0.32, 380);
        this.scheduleTones([{ freq: 150, endFreq: 68, start: 0, dur: 0.22, type: 'sawtooth', gain: 0.25 }]);
        break;
      case 'Dragon':
      case 'Steel':
        this.scheduleTones([
          { freq: 370, endFreq: 980, start: 0, dur: 0.14, type: 'sawtooth', gain: 0.22 },
          { freq: 740, endFreq: 1480, start: 0.06, dur: 0.15, type: 'triangle', gain: 0.18 },
        ]);
        break;
      default:
        this.play(
          params.category === 'Status'
            ? 'move_status'
            : params.category === 'Special'
              ? 'move_special'
              : 'move_physical',
        );
        break;
    }
  }
}

export const sfx = new SfxEngine();
