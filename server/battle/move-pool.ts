import { Dex } from '@pkmn/sim';
import type { PokemonInstance } from '../../shared/types';
import { store } from '../data/store';
import { diyRegistry } from '../data/diy-registry';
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

    const diyHit = diyRegistry.getMoveEntry(t);
    if (diyHit) return diyHit.id;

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

  // 0. Strip accidental TM/HM item prefixes like "技能机·十万伏特" or "招式学习器·地震"
  const strippedItemPrefix = trimmed.replace(/^(?:技能机|招式学习器|招式记录|秘传技能机|秘传学习器|秘传机|TM\d*|TR\d*|HM\d*)\s*[·・:：\-_\s]+/i, '').trim();
  if (strippedItemPrefix && strippedItemPrefix !== trimmed) {
    const hitPrefix = tryLookup(strippedItemPrefix);
    if (hitPrefix) return hitPrefix;
  }

  // 1. Direct lookup
  const direct = tryLookup(trimmed);
  if (direct) return direct;

  // 2. Strip Card colon notation "招式:属性:分类" (half-width or full-width colon)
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

const NATIONAL_DEX = Dex.forFormat('gen9nationaldex');

function getNationalLearnsets(): Record<string, { learnset?: Record<string, string[]> }> {
  return ((NATIONAL_DEX.data as any).Learnsets || (Dex.data as any).Learnsets || {}) as Record<
    string,
    { learnset?: Record<string, string[]> }
  >;
}

/**
 * Walk a species and its legitimate pre-evolution / forme chain in full Gen 1~9 National Dex.
 * Regional formes (Alola/Galar/Hisui/Paldea) stay on their own regional prevo chain and do NOT leak Kantonian/base learnsets.
 */
function collectSpeciesLearnsetChain(speciesId: string): string[] {
  store.load();
  const learnsets = getNationalLearnsets();
  const visited = new Set<string>();
  const queue: string[] = [];

  const sp = store.findSpecies(speciesId);
  const rootId = sp ? sp.id : speciesId.toLowerCase().replace(/[^a-z0-9]/g, '');
  const rootDex = NATIONAL_DEX.species.get(rootId);
  const isRegionalForme = /(Alola|Galar|Hisui|Paldea)/i.test(sp?.forme || rootDex?.forme || '');

  if (rootId) queue.push(rootId);

  const ordered: string[] = [];
  while (queue.length > 0) {
    const curId = queue.shift()!;
    if (!curId || visited.has(curId)) continue;
    visited.add(curId);
    ordered.push(curId);

    const hasOwnLearnset = Boolean(learnsets[curId]?.learnset);
    const dexSp = NATIONAL_DEX.species.get(curId);
    if (dexSp?.prevo) {
      const preId = dexSp.prevo.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (preId && !visited.has(preId)) queue.push(preId);
    }
    if (dexSp?.changesFrom) {
      const cfId = dexSp.changesFrom.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (cfId && !visited.has(cfId)) queue.push(cfId);
    }
    // Only fall back to baseSpecies when this forme lacks its own learnset (e.g. Mega / Gmax / Primal / Battle forme)
    if (!isRegionalForme && !hasOwnLearnset && dexSp?.baseSpecies) {
      const baseId = dexSp.baseSpecies.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (baseId && !visited.has(baseId)) queue.push(baseId);
    }
  }
  return ordered;
}

export type MoveLearnMethod = 'levelup' | 'tm' | 'tutor' | 'egg' | 'event';

/**
 * Check if a species (or any of its legitimate pre-evolutions / base forme) can learn moveId
 * via Level-Up, TM/TR (former HM moves are unified into normal TMs), Move Tutor, Egg, or Event/Special across Gen 1~9 National Dex.
 */
export function canSpeciesLearnMove(speciesId: string, moveId: string): boolean {
  store.load();
  const cleanMove = normalizeMoveId(moveId) || moveId.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!cleanMove) return false;
  const learnsets = getNationalLearnsets();
  for (const curId of collectSpeciesLearnsetChain(speciesId)) {
    const entry = learnsets[curId]?.learnset;
    if (entry && cleanMove in entry) return true;
  }
  return false;
}

/** Return the exact Gen 1~9 acquisition methods & Chinese labels for (speciesId, moveId) */
export function getSpeciesMoveMethods(
  speciesId: string,
  moveId: string,
): { methods: MoveLearnMethod[]; level?: number; methodLabelsCn: string[] } {
  const cleanMove = normalizeMoveId(moveId) || moveId.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!cleanMove) return { methods: [], methodLabelsCn: [] };
  const full = getSpeciesFullLearnset(speciesId);
  const hit = full.allMoves.find(m => m.id === cleanMove);
  if (!hit) return { methods: [], methodLabelsCn: [] };
  return { methods: hit.methods, level: hit.level, methodLabelsCn: hit.methodLabelsCn };
}

/** Strictly verify whether a species can learn moveId via a SPECIFIC original acquisition method (e.g. 'tm') across Gen 1~9 */
export function canSpeciesLearnMoveByMethod(
  speciesId: string,
  moveId: string,
  method: MoveLearnMethod,
): boolean {
  const info = getSpeciesMoveMethods(speciesId, moveId);
  return info.methods.includes(method);
}

const moveHasAnyTmLearnerCache = new Map<string, boolean>();
function doesMoveHaveAnyTmLearner(cleanMove: string): boolean {
  const cached = moveHasAnyTmLearnerCache.get(cleanMove);
  if (cached !== undefined) return cached;
  const learnsets = getNationalLearnsets();
  for (const entry of Object.values(learnsets)) {
    const sources = entry?.learnset?.[cleanMove];
    if (Array.isArray(sources) && sources.some(s => /^\d+M/i.test(String(s)))) {
      moveHasAnyTmLearnerCache.set(cleanMove, true);
      return true;
    }
  }
  moveHasAnyTmLearnerCache.set(cleanMove, false);
  return false;
}

/**
 * Strictly verify whether a species can learn moveId from a TM/TR item:
 * - Standard TM/TR moves: MUST have legitimate Gen 1~9 TM/HM/TR ('M') compatibility.
 * - Tutor-only scroll moves (e.g. Draco Meteor, which has zero 'M' entries across Gen 1~9): allow Move Tutor ('T').
 */
export function canSpeciesLearnMoveViaTmItem(speciesId: string, moveId: string): boolean {
  const cleanMove = normalizeMoveId(moveId) || moveId.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!cleanMove) return false;
  const info = getSpeciesMoveMethods(speciesId, cleanMove);
  if (info.methods.includes('tm')) return true;
  if (!doesMoveHaveAnyTmLearner(cleanMove) && info.methods.includes('tutor')) return true;
  return false;
}

/** Extract all legitimate Egg Moves (sources containing 'E') for a species & its pre-evolution chain */
export function getSpeciesEggMoves(speciesId: string): string[] {
  store.load();
  const learnsets = getNationalLearnsets();
  const eggSet = new Set<string>();
  for (const curId of collectSpeciesLearnsetChain(speciesId)) {
    const entry = learnsets[curId]?.learnset as Record<string, string[]> | undefined;
    if (!entry) continue;
    for (const [mvId, sources] of Object.entries(entry)) {
      if (Array.isArray(sources) && sources.some(s => /^\d+E/i.test(s))) {
        eggSet.add(mvId);
      }
    }
  }
  return Array.from(eggSet);
}

export interface NationalDexMoveLearner {
  id: string;
  num: number;
  name: string;
  nameCn: string;
  types: string[];
  forme?: string;
  methods: MoveLearnMethod[];
  level?: number;
  methodLabelsCn: string[];
}

/** Fast lookup of all National Dex species capable of learning a specific move (with method breakdown) */
export function getMoveLearnersInNationalDex(rawMoveId: string): NationalDexMoveLearner[] {
  store.load();
  const cleanMove = normalizeMoveId(rawMoveId) || rawMoveId.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!cleanMove) return [];
  const learnsets = getNationalLearnsets();
  const results: NationalDexMoveLearner[] = [];

  for (const sp of store.speciesList) {
    // Skip cosmetic / battle-only Mega & Gmax entries to keep learner list clean and canonical
    if (sp.forme && /^(?:Mega|Mega-X|Mega-Y|Gmax|Primal|Totem|Busted|Starter)$/i.test(sp.forme)) {
      continue;
    }
    const chain = collectSpeciesLearnsetChain(sp.id);
    const methodsSet = new Set<MoveLearnMethod>();
    let minLevel: number | undefined;
    for (const cid of chain) {
      const sources = learnsets[cid]?.learnset?.[cleanMove];
      if (!Array.isArray(sources)) continue;
      for (const code of sources) {
        const m = String(code).match(/^\d+([LMTES])(\d+)?$/i);
        if (!m) continue;
        const tag = m[1].toUpperCase();
        if (tag === 'L') {
          methodsSet.add('levelup');
          const lv = m[2] ? Number(m[2]) : 1;
          if (minLevel === undefined || lv < minLevel) minLevel = lv;
        } else if (tag === 'M') {
          methodsSet.add('tm');
        } else if (tag === 'T') {
          methodsSet.add('tutor');
        } else if (tag === 'E') {
          methodsSet.add('egg');
        } else if (tag === 'S') {
          methodsSet.add('event');
        }
      }
    }
    if (methodsSet.size === 0) continue;
    const orderedOrder: MoveLearnMethod[] = ['levelup', 'tm', 'egg', 'tutor', 'event'];
    const methods = orderedOrder.filter(k => methodsSet.has(k));
    const methodLabelsCn = methods.map(k => {
      if (k === 'levelup') return minLevel && minLevel > 1 ? `Lv.${minLevel}` : '升级/回忆';
      if (k === 'tm') return '技能机';
      if (k === 'egg') return '蛋招式';
      if (k === 'tutor') return '定点教学';
      return '特殊配信';
    });
    results.push({
      id: sp.id,
      num: sp.num,
      name: sp.name,
      nameCn: sp.nameCn,
      types: sp.types,
      forme: sp.forme,
      methods,
      level: minLevel,
      methodLabelsCn,
    });
  }

  results.sort((a, b) => (a.num || 9999) - (b.num || 9999) || a.id.localeCompare(b.id));
  return results;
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
  pp: number;
  priority: number;
  descCn: string;
  methods: MoveLearnMethod[];
  level?: number;
  gens: number[];
  gensLabel: string;
  methodLabelsCn: string[];
}

function formatGensLabel(gens: number[]): string {
  if (gens.length === 0) return '';
  const sorted = [...gens].sort((a, b) => a - b);
  if (sorted.length === 1) return `G${sorted[0]}`;
  const minG = sorted[0];
  const maxG = sorted[sorted.length - 1];
  const contiguous = maxG - minG + 1 === sorted.length;
  return contiguous ? `G${minG}-G${maxG}` : sorted.map(g => `G${g}`).join('/');
}

export function getSpeciesFullLearnset(speciesId: string): {
  allMoves: SpeciesMoveLearnEntry[];
  counts: { all: number; levelup: number; tm: number; tutor: number; egg: number; event: number };
} {
  store.load();
  const learnsets = getNationalLearnsets();
  const sp = store.findSpecies(speciesId);
  const chain = collectSpeciesLearnsetChain(speciesId);

  const acc = new Map<
    string,
    {
      level?: number;
      methods: Set<MoveLearnMethod>;
      gens: Set<number>;
      specialTags: Set<string>;
    }
  >();

  // Seed exact level-up moves from our species data first
  if (sp && Array.isArray(sp.levelUpMoves)) {
    for (const [lv, mvId] of sp.levelUpMoves) {
      if (!mvId) continue;
      const cur = acc.get(mvId) || { methods: new Set(), gens: new Set(), specialTags: new Set() };
      cur.methods.add('levelup');
      cur.level = cur.level === undefined ? lv : Math.min(cur.level, lv);
      acc.set(mvId, cur);
    }
  }

  for (const curId of chain) {
    const entry = learnsets[curId]?.learnset as Record<string, string[]> | undefined;
    if (!entry) continue;
    for (const [mvId, sources] of Object.entries(entry)) {
      if (!Array.isArray(sources)) continue;
      const cur = acc.get(mvId) || { methods: new Set(), gens: new Set(), specialTags: new Set() };
      for (const s of sources) {
        const genMatch = s.match(/^(\d+)/);
        if (genMatch) cur.gens.add(Number(genMatch[1]));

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
        } else if (/^\d+R/i.test(s)) {
          cur.methods.add('event');
          cur.specialTags.add('专属/特殊传承');
        } else if (/^\d+D/i.test(s)) {
          cur.methods.add('event');
          cur.specialTags.add('梦境/秘境');
        } else if (/^\d+V/i.test(s)) {
          cur.methods.add('event');
          cur.specialTags.add('怀旧传输');
        } else if (/^\d+S/i.test(s)) {
          cur.methods.add('event');
          cur.specialTags.add('特别配信');
        }
      }
      if (cur.methods.size > 0) acc.set(mvId, cur);
    }
  }

  const allMoves: SpeciesMoveLearnEntry[] = [];
  for (const [mvId, info] of acc.entries()) {
    const mv = store.movesById[mvId];
    const dexMv = NATIONAL_DEX.moves.get(mvId);
    const hasRegularMethod =
      info.methods.has('levelup') ||
      info.methods.has('tm') ||
      info.methods.has('tutor') ||
      info.methods.has('egg');
    // Keep 'event' only for genuinely event-exclusive / signature-R moves (not regular levelup/TM moves that also appeared in distributions)
    if (info.methods.has('event') && hasRegularMethod && !info.specialTags.has('专属/特殊传承')) {
      info.methods.delete('event');
    }
    const methods = Array.from(info.methods);
    const gens = Array.from(info.gens).sort((a, b) => a - b);
    const gensLabel = formatGensLabel(gens);
    const methodLabelsCn: string[] = [];

    if (info.methods.has('levelup')) {
      if (info.level === 0) methodLabelsCn.push('进化领悟');
      else if (info.level === 1) methodLabelsCn.push('Lv.1 初始/回忆');
      else methodLabelsCn.push(info.level ? `Lv.${info.level} 升级` : '升级');
    }
    if (info.methods.has('tm')) methodLabelsCn.push('技能机');
    if (info.methods.has('tutor')) methodLabelsCn.push('招式教学');
    if (info.methods.has('egg')) methodLabelsCn.push('遗传招式');
    if (info.methods.has('event')) {
      const spLabel = info.specialTags.size > 0 ? Array.from(info.specialTags)[0] : '特别获得';
      methodLabelsCn.push(spLabel);
    }

    allMoves.push({
      id: mvId,
      name: mv?.name || dexMv?.name || mvId,
      nameCn: mv?.nameCn || store.getMoveCn(mvId),
      type: mv?.type || dexMv?.type || 'Normal',
      typeCn: mv?.typeCn || '一般',
      category: mv?.category || (dexMv?.category as 'Physical' | 'Special' | 'Status') || 'Physical',
      categoryCn: mv?.categoryCn || '物理',
      basePower: mv?.basePower ?? dexMv?.basePower ?? 0,
      accuracy: mv?.accuracy ?? dexMv?.accuracy ?? 100,
      pp: mv?.pp ?? dexMv?.pp ?? 0,
      priority: mv?.priority ?? dexMv?.priority ?? 0,
      descCn: mv?.descCn || mv?.shortDesc || dexMv?.shortDesc || '',
      methods,
      level: info.level,
      gens,
      gensLabel,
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
      event: allMoves.filter(m => m.methods.includes('event')).length,
    },
  };
}

/**
 * Check if an item key refers to a legacy HM ("秘传技能机 / 秘传学习器 / 秘传机 / HM") that is retired in this RPG
 * (because Pokémon permanently remember learned moves and freely swap active 4-move loadouts outside battle).
 */
export function isLegacyHmBagKey(bagKey: string): boolean {
  const key = (bagKey || '').trim();
  return /^(?:秘传技能机|秘传学习器|秘传机|HM\d*)(?:\s*[·・:：\-_\s]|$)/i.test(key);
}

/**
 * Parse Card TM bag item key such as "技能机·铁尾", "技能机：十万伏特", "TM·Earthquake", "招式学习器·龙爪"
 * (Also recognizes retired HM prefixes so callers can normalize them into regular TMs or strip empty HM shells.)
 */
export function parseTmBagKey(bagKey: string): { isTm: boolean; isLegacyHm?: boolean; moveId?: string; moveNameCn?: string } {
  const key = (bagKey || '').trim();
  const isLegacyHm = isLegacyHmBagKey(key);
  const m = key.match(/^(?:技能机|招式学习器|招式记录|秘传技能机|秘传学习器|秘传机|TM\d*|TR\d*|HM\d*)\s*[·・:：\-_\s]\s*(.+)$/i);
  if (!m) {
    // Also tolerate suffix form like "十万伏特技能机"
    const suffixMatch = key.match(/^(.+?)(?:技能机|招式学习器|招式记录)$/);
    if (!suffixMatch) return { isTm: false, isLegacyHm };
    const moveId = normalizeMoveId(suffixMatch[1].trim());
    if (!moveId) return { isTm: false, isLegacyHm };
    return {
      isTm: true,
      isLegacyHm,
      moveId,
      moveNameCn: store.getMoveCn(moveId),
    };
  }
  const rawMove = m[1].trim();
  const moveId = normalizeMoveId(rawMove);
  if (!moveId) return { isTm: true, isLegacyHm };
  return {
    isTm: true,
    isLegacyHm,
    moveId,
    moveNameCn: store.getMoveCn(moveId),
  };
}

/**
 * Normalize any TM (or accidental legacy HM) bag key into canonical "技能机·<中文招式名>".
 * Returns null if it is an unresolvable retired HM shell (so it won't enter the bag).
 */
export function normalizeTmBagKey(bagKey: string): string | null {
  const parsed = parseTmBagKey(bagKey);
  if (parsed.isTm && parsed.moveNameCn) {
    return `技能机·${parsed.moveNameCn}`;
  }
  if (parsed.isLegacyHm) {
    return null;
  }
  return bagKey.trim();
}
