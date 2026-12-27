import { Dex } from '@pkmn/sim';
import type { PokemonInstance } from '../../shared/types';
import { store } from '../data/store';
import { evaluateD100Check, rollInt } from '../dice';

/** Resolve a move ID, English name, or Chinese name (including AI formats like "撞击:一般:物理" or "藤鞭(Vine Whip)") into a canonical move ID */
export function normalizeMoveId(raw: string): string | null {
  if (!raw) return null;
  store.load();
  const trimmed = String(raw).trim();
  if (!trimmed) return null;

  const tryLookup = (token: string): string | null => {
    const t = token.trim();
    if (!t) return null;
    const cleanId = t.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (cleanId && store.movesById[cleanId]) return cleanId;

    const byCnExact = Object.values(store.movesById).find(m => m.nameCn === t);
    if (byCnExact) return byCnExact.id;

    const byEnExact = Object.values(store.movesById).find(m => m.name.toLowerCase() === t.toLowerCase());
    if (byEnExact) return byEnExact.id;

    const strippedCn = t.replace(/[·・\s\-]/g, '');
    if (strippedCn) {
      const byCnLoose = Object.values(store.movesById).find(
        m => m.nameCn.replace(/[·・\s\-]/g, '') === strippedCn,
      );
      if (byCnLoose) return byCnLoose.id;
    }
    return null;
  };

  // 1. Direct lookup
  const direct = tryLookup(trimmed);
  if (direct) return direct;

  // 2. Strip Card 14.5 colon notation "招式:属性:分类" (half-width or full-width colon)
  if (/[:：]/.test(trimmed)) {
    const head = trimmed.split(/[:：]/)[0];
    const hit = tryLookup(head);
    if (hit) return hit;
  }

  // 3. Extract parenthesized English/Chinese parts like "叫声 (Growl)" or "Vine Whip（藤鞭）"
  const parenMatch = trimmed.match(/^(.+?)\s*[（(](.+?)[)）]\s*$/);
  if (parenMatch) {
    const hitA = tryLookup(parenMatch[1]);
    if (hitA) return hitA;
    const hitB = tryLookup(parenMatch[2]);
    if (hitB) return hitB;
  }

  return null;
}

/**
 * Clean, canonicalize, and strictly deduplicate an active move list (1~4 moves).
 * Unknown/unparseable move strings are DROPPED rather than blindly turned into 'tackle'.
 */
export function sanitizeActiveMoves(rawMoves: string[] | undefined | null, fallbackPool: string[] = []): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const pushUnique = (raw: string) => {
    const id = normalizeMoveId(raw);
    if (!id || seen.has(id)) return;
    seen.add(id);
    out.push(id);
  };

  for (const m of rawMoves || []) {
    if (out.length >= 4) break;
    pushUnique(m);
  }
  if (out.length === 0) {
    for (const fb of fallbackPool) {
      if (out.length >= 4) break;
      pushUnique(fb);
    }
  }
  return out.length > 0 ? out.slice(0, 4) : ['tackle'];
}

/**
 * Ensure a PokemonInstance has a complete learnedMoves pool:
 * merges all species level-up moves up to current level + active moves + existing learnedMoves.
 */
export function ensureLearnedMoves(mon: PokemonInstance): string[] {
  store.load();
  const sp = store.findSpecies(mon.speciesId);
  const set = new Set<string>();

  // 1. Existing active moves first (so active loadout is always valid in pool)
  for (const m of mon.moves || []) {
    const id = normalizeMoveId(m) || m.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (id) set.add(id);
  }
  // 2. Existing learnedMoves pool
  for (const m of mon.learnedMoves || []) {
    const id = normalizeMoveId(m) || m.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (id) set.add(id);
  }
  // 3. Natural level-up moves up to current level
  if (sp && Array.isArray(sp.levelUpMoves)) {
    for (const [lv, mvId] of sp.levelUpMoves) {
      if (lv <= (mon.level || 1) && mvId) {
        set.add(mvId);
      }
    }
  }

  return Array.from(set);
}

/** Return level-up move IDs unlocked strictly between (oldLevel, newLevel] */
export function getNewlyUnlockedLevelUpMoves(speciesId: string, oldLevel: number, newLevel: number): string[] {
  if (newLevel <= oldLevel) return [];
  store.load();
  const sp = store.findSpecies(speciesId);
  if (!sp || !Array.isArray(sp.levelUpMoves)) return [];

  const unlocked: string[] = [];
  for (const [lv, mvId] of sp.levelUpMoves) {
    if (lv > oldLevel && lv <= newLevel && mvId && !unlocked.includes(mvId)) {
      unlocked.push(mvId);
    }
  }
  return unlocked;
}

/**
 * Check if a species (or any of its pre-evolutions / base forme) can legitimately learn moveId
 * via Level-Up, TM/TR, Move Tutor, or Egg in the full National Dex learnsets.
 */
export function canSpeciesLearnMove(speciesId: string, moveId: string): boolean {
  store.load();
  const cleanMove = normalizeMoveId(moveId) || moveId.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!cleanMove) return false;

  const learnsets = (Dex.data as any).Learnsets || {};
  const visited = new Set<string>();
  const queue: string[] = [];

  const sp = store.findSpecies(speciesId);
  if (sp) {
    queue.push(sp.id);
    if (sp.baseSpecies) {
      const baseSp = store.findSpecies(sp.baseSpecies);
      if (baseSp) queue.push(baseSp.id);
    }
  } else {
    queue.push(speciesId.toLowerCase().replace(/[^a-z0-9]/g, ''));
  }

  while (queue.length > 0) {
    const curId = queue.shift()!;
    if (!curId || visited.has(curId)) continue;
    visited.add(curId);

    const entry = learnsets[curId]?.learnset;
    if (entry && cleanMove in entry) return true;

    // Also check Dex species chain (prevo & baseSpecies)
    const dexSp = Dex.species.get(curId);
    if (dexSp?.prevo) {
      const preId = dexSp.prevo.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!visited.has(preId)) queue.push(preId);
    }
    if (dexSp?.baseSpecies) {
      const baseId = dexSp.baseSpecies.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!visited.has(baseId)) queue.push(baseId);
    }
    if (dexSp?.changesFrom) {
      const cfId = dexSp.changesFrom.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!visited.has(cfId)) queue.push(cfId);
    }
  }

  return false;
}

/** Extract all legitimate Egg Moves (sources containing 'E') for a species & its pre-evolution chain */
export function getSpeciesEggMoves(speciesId: string): string[] {
  store.load();
  const learnsets = (Dex.data as any).Learnsets || {};
  const visited = new Set<string>();
  const queue: string[] = [];
  const eggSet = new Set<string>();

  const sp = store.findSpecies(speciesId);
  if (sp) {
    queue.push(sp.id);
    if (sp.baseSpecies) {
      const baseSp = store.findSpecies(sp.baseSpecies);
      if (baseSp) queue.push(baseSp.id);
    }
  } else {
    queue.push(speciesId.toLowerCase().replace(/[^a-z0-9]/g, ''));
  }

  while (queue.length > 0) {
    const curId = queue.shift()!;
    if (!curId || visited.has(curId)) continue;
    visited.add(curId);

    const entry = learnsets[curId]?.learnset as Record<string, string[]> | undefined;
    if (entry) {
      for (const [mvId, sources] of Object.entries(entry)) {
        if (Array.isArray(sources) && sources.some(s => /^\d+E$/i.test(s) || s.includes('E'))) {
          eggSet.add(mvId);
        }
      }
    }

    const dexSp = Dex.species.get(curId);
    if (dexSp?.prevo) {
      const preId = dexSp.prevo.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!visited.has(preId)) queue.push(preId);
    }
    if (dexSp?.baseSpecies) {
      const baseId = dexSp.baseSpecies.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!visited.has(baseId)) queue.push(baseId);
    }
  }

  return Array.from(eggSet);
}

/**
 * Built-in true 1d100 innate Egg Move check when acquiring/hatching/catching a Pokémon:
 * - Tuned to rare, rewarding rates: base 10% (hatched from egg: 30%; shiny/partner/boss bonus: +10%, cap 45%)
 * - Crit success (1..3): inherits 2 legitimate Egg Moves
 * - Normal success (<= threshold): inherits 1 legitimate Egg Move
 * - Fail (> threshold): 0 innate Egg Moves (can still learn later via LLM story tutoring/mimic training)
 */
export function rollInnateEggMoves(
  speciesId: string,
  opts?: { shiny?: boolean; isPartner?: boolean; bossKind?: string; fromEgg?: boolean; existingMoves?: string[] },
): {
  roll: number;
  threshold: number;
  grade: 'crit_success' | 'success' | 'fail' | 'crit_fail';
  grantedMoves: string[];
  note: string;
} {
  const candidates = getSpeciesEggMoves(speciesId).filter(m => !(opts?.existingMoves || []).includes(m));
  if (candidates.length === 0) {
    return { roll: 0, threshold: 0, grade: 'fail', grantedMoves: [], note: '该物种无额外可遗传招式' };
  }

  let threshold = opts?.fromEgg ? 30 : 10;
  if (opts?.shiny || opts?.isPartner || (opts?.bossKind && opts.bossKind !== 'none')) {
    threshold += 10;
  }
  const check = evaluateD100Check(Math.min(45, threshold));

  if (!check.succeeded) {
    return {
      roll: check.roll,
      threshold: check.threshold,
      grade: check.grade,
      grantedMoves: [],
      note: `先天遗传检定 1d100=${check.roll}/${check.threshold}%（${check.labelCn}）→ 未自带遗传招式`,
    };
  }

  const pickCount = check.roll <= 3 ? Math.min(2, candidates.length) : 1;
  const pool = [...candidates];
  const granted: string[] = [];
  for (let i = 0; i < pickCount && pool.length > 0; i++) {
    const idx = rollInt(0, pool.length - 1);
    granted.push(pool.splice(idx, 1)[0]);
  }
  const namesCn = granted.map(m => store.getMoveCn(m)).join('、');
  return {
    roll: check.roll,
    threshold: check.threshold,
    grade: check.grade,
    grantedMoves: granted,
    note: `先天遗传检定 1d100=${check.roll}/${check.threshold}%（${check.labelCn}）→ 天生掌握遗传招式【${namesCn}】`,
  };
}

/**
 * Extract full National Dex learnset for a species (including pre-evolutions & base forme)
 * classified by acquisition method: levelup / tm / tutor / egg / event.
 */
export interface SpeciesMoveLearnEntry {
  id: string;
  name: string;
  nameCn: string;
  type: string;
  typeCn: string;
  category: 'Physical' | 'Special' | 'Status';
  categoryCn: string;
  basePower: number;
  accuracy: number | true;
  descCn: string;
  methods: ('levelup' | 'tm' | 'tutor' | 'egg' | 'event')[];
  level?: number;
  methodLabelsCn: string[];
}

export function getSpeciesFullLearnset(speciesId: string): {
  allMoves: SpeciesMoveLearnEntry[];
  counts: { all: number; levelup: number; tm: number; tutor: number; egg: number };
} {
  store.load();
  const learnsets = (Dex.data as any).Learnsets || {};
  const visited = new Set<string>();
  const queue: string[] = [];
  const sp = store.findSpecies(speciesId);

  if (sp) {
    queue.push(sp.id);
    if (sp.baseSpecies) {
      const baseSp = store.findSpecies(sp.baseSpecies);
      if (baseSp) queue.push(baseSp.id);
    }
  } else {
    queue.push(speciesId.toLowerCase().replace(/[^a-z0-9]/g, ''));
  }

  const acc = new Map<
    string,
    { level?: number; methods: Set<'levelup' | 'tm' | 'tutor' | 'egg' | 'event'> }
  >();

  // Seed exact level-up moves from our species data first
  if (sp && Array.isArray(sp.levelUpMoves)) {
    for (const [lv, mvId] of sp.levelUpMoves) {
      if (!mvId) continue;
      const cur = acc.get(mvId) || { methods: new Set() };
      cur.methods.add('levelup');
      cur.level = cur.level === undefined ? lv : Math.min(cur.level, lv);
      acc.set(mvId, cur);
    }
  }

  while (queue.length > 0) {
    const curId = queue.shift()!;
    if (!curId || visited.has(curId)) continue;
    visited.add(curId);

    const entry = learnsets[curId]?.learnset as Record<string, string[]> | undefined;
    if (entry) {
      for (const [mvId, sources] of Object.entries(entry)) {
        if (!Array.isArray(sources)) continue;
        const cur = acc.get(mvId) || { methods: new Set() };
        for (const s of sources) {
          const lvMatch = s.match(/^\d+L(\d+)$/i);
          if (lvMatch) {
            const lv = Number(lvMatch[1]);
            cur.methods.add('levelup');
            cur.level = cur.level === undefined ? lv : Math.min(cur.level, lv);
          } else if (/^\d+M/i.test(s)) {
            cur.methods.add('tm');
          } else if (/^\d+T/i.test(s)) {
            cur.methods.add('tutor');
          } else if (/^\d+E/i.test(s)) {
            cur.methods.add('egg');
          } else if (/^\d+[SV]/i.test(s)) {
            cur.methods.add('event');
          }
        }
        if (cur.methods.size > 0) acc.set(mvId, cur);
      }
    }

    const dexSp = Dex.species.get(curId);
    if (dexSp?.prevo) {
      const preId = dexSp.prevo.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!visited.has(preId)) queue.push(preId);
    }
    if (dexSp?.baseSpecies) {
      const baseId = dexSp.baseSpecies.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!visited.has(baseId)) queue.push(baseId);
    }
  }

  const allMoves: SpeciesMoveLearnEntry[] = [];
  for (const [mvId, info] of acc.entries()) {
    const mv = store.movesById[mvId];
    const methods = Array.from(info.methods);
    const methodLabelsCn: string[] = [];
    if (info.methods.has('levelup')) {
      methodLabelsCn.push(info.level ? `Lv.${info.level} 升级` : '升级');
    }
    if (info.methods.has('tm')) methodLabelsCn.push('技能机');
    if (info.methods.has('tutor')) methodLabelsCn.push('招式教学');
    if (info.methods.has('egg')) methodLabelsCn.push('遗传招式');
    if (info.methods.has('event') && methodLabelsCn.length === 0) methodLabelsCn.push('特殊获得');

    allMoves.push({
      id: mvId,
      name: mv?.name || mvId,
      nameCn: mv?.nameCn || store.getMoveCn(mvId),
      type: mv?.type || 'Normal',
      typeCn: mv?.typeCn || '一般',
      category: mv?.category || 'Physical',
      categoryCn: mv?.categoryCn || '物理',
      basePower: mv?.basePower || 0,
      accuracy: mv?.accuracy ?? 100,
      descCn: mv?.descCn || mv?.shortDesc || '',
      methods,
      level: info.level,
      methodLabelsCn,
    });
  }

  const methodRank = (e: SpeciesMoveLearnEntry) => {
    if (e.methods.includes('levelup')) return 0;
    if (e.methods.includes('egg')) return 1;
    if (e.methods.includes('tm')) return 2;
    if (e.methods.includes('tutor')) return 3;
    return 4;
  };
  allMoves.sort((a, b) => {
    const ra = methodRank(a);
    const rb = methodRank(b);
    if (ra !== rb) return ra - rb;
    if (ra === 0 && (a.level ?? 999) !== (b.level ?? 999)) return (a.level ?? 999) - (b.level ?? 999);
    return (b.basePower || 0) - (a.basePower || 0);
  });

  return {
    allMoves,
    counts: {
      all: allMoves.length,
      levelup: allMoves.filter(m => m.methods.includes('levelup')).length,
      tm: allMoves.filter(m => m.methods.includes('tm')).length,
      tutor: allMoves.filter(m => m.methods.includes('tutor')).length,
      egg: allMoves.filter(m => m.methods.includes('egg')).length,
    },
  };
}

/**
 * Parse Card 14.5 TM bag item key such as "技能机·铁尾", "技能机：十万伏特", "TM·Earthquake", "招式学习器·龙爪"
 */
export function parseTmBagKey(bagKey: string): { isTm: boolean; moveId?: string; moveNameCn?: string } {
  const key = (bagKey || '').trim();
  const m = key.match(/^(?:技能机|招式学习器|TM\d*|TR\d*)\s*[·・:：\-_\s]\s*(.+)$/i);
  if (!m) return { isTm: false };
  const rawMove = m[1].trim();
  const moveId = normalizeMoveId(rawMove);
  if (!moveId) return { isTm: true };
  return {
    isTm: true,
    moveId,
    moveNameCn: store.getMoveCn(moveId),
  };
}
