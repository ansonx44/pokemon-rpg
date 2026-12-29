import crypto from 'node:crypto';
import type { StatKey, StatsBlock } from '../shared/types';
import { NATURES_CN, evaluateIvPotential } from '../shared/constants';

/** Cryptographically uniform integer in [min, max] inclusive */
export function rollInt(min: number, max: number): number {
  const lo = Math.ceil(Math.min(min, max));
  const hi = Math.floor(Math.max(min, max));
  if (lo >= hi) return lo;
  return crypto.randomInt(lo, hi + 1);
}

/** True built-in 1d100 roll (1..100) */
export function rollD100(): number {
  return crypto.randomInt(1, 101);
}

/** Roll any NdM expression (default 1d100) */
export function rollDice(sides = 100, count = 1): { rolls: number[]; total: number; sides: number } {
  const s = Math.max(2, Math.min(10000, Math.floor(sides || 100)));
  const c = Math.max(1, Math.min(20, Math.floor(count || 1)));
  const rolls: number[] = [];
  let total = 0;
  for (let i = 0; i < c; i++) {
    const v = rollInt(1, s);
    rolls.push(v);
    total += v;
  }
  return { rolls, total, sides: s };
}

/** Evaluate a standard Card D100 check (1~5 crit success, 96~100 crit fail) */
export function evaluateD100Check(threshold: number, forcedRoll?: number): {
  roll: number;
  threshold: number;
  succeeded: boolean;
  grade: 'crit_success' | 'success' | 'fail' | 'crit_fail';
  labelCn: string;
} {
  const t = Math.max(5, Math.min(95, Math.round(threshold)));
  const roll = forcedRoll ?? rollD100();
  if (roll <= 5) {
    return { roll, threshold: t, succeeded: true, grade: 'crit_success', labelCn: '大成功 (1~5)' };
  }
  if (roll >= 96) {
    return { roll, threshold: t, succeeded: false, grade: 'crit_fail', labelCn: '大失败 (96~100)' };
  }
  if (roll <= t) {
    return { roll, threshold: t, succeeded: true, grade: 'success', labelCn: '成功' };
  }
  return { roll, threshold: t, succeeded: false, grade: 'fail', labelCn: '失败' };
}

const CIRCLED_NUMS = [
  '①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩',
  '⑪', '⑫', '⑬', '⑭', '⑮', '⑯', '⑰', '⑱', '⑲', '⑳',
  '㉑', '㉒', '㉓', '㉔',
];

/** Generate a fresh 12-slot built-in 1d100 sequence for one story turn */
export function generateTurnDiceSequence(size = 12): number[] {
  const arr: number[] = [];
  for (let i = 0; i < size; i++) arr.push(rollD100());
  return arr;
}

export function formatDiceSequenceForPrompt(rolls: number[]): string {
  const tokens = rolls.slice(0, 12).map((v, i) => `${CIRCLED_NUMS[i] || `#${i + 1}`}${v}`);
  return [
    '<builtin_dice_sequence>',
    `本回合内置真随机 1d100 序列：${tokens.join(' ')}`,
    '执行规则：严禁编造随机数！非战斗检定/遭遇/特训/学招/遗传按 ①→② 顺序取用并标明序号（玩家已手掷则直用出目）；1~5大成功、≤阈值成功、>阈值失败、96~100大失败；D3→1-33=1/34-66=2/67-100=3，D{N}→((r-1) mod N)+1。',
    '</builtin_dice_sequence>',
  ].join('\n');
}

const STAT_KEYS_ALL: StatKey[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const NATURE_KEYS_ALL = Object.keys(NATURES_CN);

/** Roll a random Pokémon nature across all 25 official natures */
export function rollRandomNature(): string {
  return NATURE_KEYS_ALL[rollInt(0, NATURE_KEYS_ALL.length - 1)] || 'Hardy';
}

/**
 * Built-in true 1d100 potential roll for Pokémon IVs.
 * - Partners automatically get 6V (31 all) per Card partner rule.
 * - Non-partner Pokémon (including fresh starter Pokémon & wild catches) roll 1d100 potential:
 *   1~45: natural 0..31 | 46~75: 2V floor | 76~90: 3V floor | 91~97: 4V floor | 98~99: 5V floor | 100: 6V
 * - Boss/Shiny/Legendary guarantees at least 3V floor (Roll min 76).
 */
export function rollPokemonPotentialIvs(opts?: {
  isPartner?: boolean;
  bossKind?: string;
  shiny?: boolean;
  minV?: number;
}): { ivs: StatsBlock; potentialRoll: number; summaryCn: string } {
  if (opts?.isPartner) {
    const ivs: StatsBlock = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
    return { ivs, potentialRoll: 100, summaryCn: '核心搭档 · 6V 满潜' };
  }

  let roll = rollD100();
  const isSpecial =
    opts?.shiny ||
    opts?.bossKind === 'totem' ||
    opts?.bossKind === 'alpha' ||
    opts?.bossKind === 'legendary';
  if (isSpecial && roll < 76) {
    roll = rollInt(76, 100);
  }

  let guaranteedV = 0;
  let floorVal = 0;
  if (roll === 100) {
    guaranteedV = 6;
    floorVal = 31;
  } else if (roll >= 98) {
    guaranteedV = 5;
    floorVal = 18;
  } else if (roll >= 91) {
    guaranteedV = 4;
    floorVal = 14;
  } else if (roll >= 76) {
    guaranteedV = 3;
    floorVal = 10;
  } else if (roll >= 46) {
    guaranteedV = 2;
    floorVal = 6;
  } else {
    guaranteedV = 0;
    floorVal = 0;
  }
  if (opts?.minV && opts.minV > guaranteedV) {
    guaranteedV = Math.min(6, opts.minV);
  }

  const ivs: StatsBlock = {
    hp: rollInt(floorVal, 31),
    atk: rollInt(floorVal, 31),
    def: rollInt(floorVal, 31),
    spa: rollInt(floorVal, 31),
    spd: rollInt(floorVal, 31),
    spe: rollInt(floorVal, 31),
  };

  if (guaranteedV > 0) {
    const shuffled = [...STAT_KEYS_ALL];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = rollInt(0, i);
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    for (let i = 0; i < guaranteedV; i++) {
      ivs[shuffled[i]] = 31;
    }
  }

  const grade = evaluateIvPotential(ivs);
  return {
    ivs,
    potentialRoll: roll,
    summaryCn: `潜力骰 1d100=${roll} → ${grade.label} (${grade.total}/186)`,
  };
}
