import {
  BAG_ITEM_CATALOG,
  DEFAULT_START_COMMAND_LEVEL,
  TYPE_CN,
  normalizeBagItemKey,
} from '../../shared/constants';
import type {
  EvolutionCandidate,
  PokedexSpecies,
  PokemonInstance,
  TrainerStateSnapshot,
} from '../../shared/types';
import { calculatePokemonStatsSummary } from '../battle/modded-engine';
import { ensureLearnedMoves } from '../battle/move-pool';
import { store } from '../data/store';

function toCleanId(raw?: string | null): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const MALE_ONLY_EVOS = new Set(['gallade', 'mothim', 'basculegion']);
const FEMALE_ONLY_EVOS = new Set([
  'froslass',
  'vespiquen',
  'wormadam',
  'wormadamsandy',
  'wormadamtrash',
  'salazzle',
  'basculegionf',
]);

// Canonical evolution levels for cross-era Hisui split evolutions where species.json omits evoLevel
const HISUI_SPLIT_EVO_LEVELS: Record<string, number> = {
  typhlosionhisui: 36,
  samurotthisui: 36,
  decidueyehisui: 34,
  zoroarkhisui: 30,
  sliggoohisui: 40,
  goodrahisui: 50,
  braviaryhisui: 54,
  avalugghisui: 37,
};

/**
 * Resolve an English `evoItem` string from `species.json` (e.g. "Fire Stone", "Dawn Stone", "Metal Coat")
 * into its canonical bag item ID and Chinese display name.
 */
export function resolveEvoItemMeta(evoItemEn: string): { itemId: string; itemCn: string } {
  const id = normalizeBagItemKey(toCleanId(evoItemEn));
  const cat = BAG_ITEM_CATALOG[id];
  if (cat) return { itemId: id, itemCn: cat.nameCn };
  const dexItem = store.itemsById[id];
  if (dexItem) return { itemId: id, itemCn: dexItem.nameCn || evoItemEn };
  return { itemId: id, itemCn: evoItemEn };
}

/**
 * Map the Pokémon's pre-evolution ability slot (Slot 0 / Slot 1 / Hidden Ability)
 * cleanly onto the evolved species' corresponding ability slot per mainline Pokémon rules!
 */
export function resolveEvolvedAbility(
  mon: PokemonInstance,
  oldSp: PokedexSpecies | undefined,
  newSp: PokedexSpecies,
): { abilityId: string; abilityCn: string } {
  if (mon.isIllegalAbility && mon.abilityId) {
    return {
      abilityId: mon.abilityId,
      abilityCn: mon.abilityCn || store.getAbilityCn(mon.abilityId),
    };
  }

  const curAbId = toCleanId(mon.abilityId);
  let targetAbName = newSp.normalAbilities?.[0] || newSp.abilities?.[0] || 'Pressure';

  if (oldSp) {
    const oldHiddenId = toCleanId(oldSp.hiddenAbility);
    const oldNorm0 = toCleanId(oldSp.normalAbilities?.[0] || oldSp.abilities?.[0]);
    const oldNorm1 = toCleanId(oldSp.normalAbilities?.[1]);

    if (oldHiddenId && curAbId === oldHiddenId && newSp.hiddenAbility) {
      targetAbName = newSp.hiddenAbility;
    } else if (oldNorm1 && curAbId === oldNorm1) {
      targetAbName = newSp.normalAbilities?.[1] || newSp.normalAbilities?.[0] || newSp.abilities?.[0] || targetAbName;
    } else if (oldNorm0 && curAbId === oldNorm0) {
      targetAbName = newSp.normalAbilities?.[0] || newSp.abilities?.[0] || targetAbName;
    }
  }

  const nextId = toCleanId(targetAbName) || 'pressure';
  return {
    abilityId: nextId,
    abilityCn: store.getAbilityCn(nextId),
  };
}

/**
 * Inspect all direct evolutions of a Pokémon against mainline requirements
 * (level, friendship >= 160, gender restrictions, move/type requirements, evolution stones, trade/Linking Cord, Everstone).
 */
export function getEvolutionCandidates(
  mon: PokemonInstance,
  bag?: Record<string, number>,
): EvolutionCandidate[] {
  store.load();
  const curSp = store.findSpecies(mon.speciesId);
  if (!curSp || !Array.isArray(curSp.evos) || curSp.evos.length === 0) return [];

  const heldItemId = normalizeBagItemKey(mon.itemId || '');
  const heldEverstone = heldItemId === 'everstone';
  const learnedPool = new Set(ensureLearnedMoves(mon));
  const bagCountOf = (itemId: string): number => {
    if (!bag) return 0;
    let sum = 0;
    for (const [k, v] of Object.entries(bag)) {
      if (v > 0 && normalizeBagItemKey(k) === itemId) sum += v;
    }
    return sum;
  };

  const candidates: EvolutionCandidate[] = [];

  for (const evoName of curSp.evos) {
    const targetSp = store.findSpecies(evoName);
    if (!targetSp || targetSp.isMega || targetSp.isPrimal) continue;

    // Gender restriction check
    let genderOk = true;
    let genderNote = '';
    if (MALE_ONLY_EVOS.has(targetSp.id)) {
      genderOk = targetSp.id === 'basculegion' ? mon.gender !== 'F' : mon.gender === 'M';
      genderNote = '仅限雄性♂';
    } else if (FEMALE_ONLY_EVOS.has(targetSp.id)) {
      genderOk = mon.gender === 'F';
      genderNote = '仅限雌性♀';
    }

    const evoType = targetSp.evoType || '';
    const evoLv = targetSp.evoLevel;
    const condRaw = targetSp.evoCondition || '';

    let methodKind: EvolutionCandidate['methodKind'] = 'level';
    let ready = false;
    let requiredItemId: string | undefined;
    let requiredItemCn: string | undefined;
    let bagItemCount: number | undefined;
    const condParts: string[] = [];
    if (genderNote) condParts.push(genderNote);

    if (targetSp.id === 'wyrdeer') {
      methodKind = 'move';
      const hasMove = learnedPool.has('psyshieldbash');
      condParts.push('掌握招式【屏障猛攻】或达到 Lv.31（洗翠进化）');
      ready = genderOk && (hasMove || mon.level >= 31);
    } else if (targetSp.id === 'overqwil') {
      methodKind = 'move';
      const hasMove = learnedPool.has('barbbarrage');
      condParts.push('掌握招式【毒千针】或达到 Lv.28（洗翠进化）');
      ready = genderOk && (hasMove || mon.level >= 28);
    } else if (targetSp.id === 'basculegion' || targetSp.id === 'basculegionf') {
      methodKind = 'move';
      const hasMove = learnedPool.has('wavecrash');
      condParts.push('白条纹血脉 · 掌握【波动冲】或达到 Lv.32（洗翠进化）');
      ready = genderOk && (hasMove || mon.level >= 32);
    } else if (HISUI_SPLIT_EVO_LEVELS[targetSp.id]) {
      const reqLv = HISUI_SPLIT_EVO_LEVELS[targetSp.id];
      methodKind = 'level';
      condParts.push(`达到 Lv.${reqLv}（当前 Lv.${mon.level} · 洗翠分支）`);
      ready = genderOk && mon.level >= reqLv;
    } else if (evoType === 'useItem' && targetSp.evoItem) {
      methodKind = 'item';
      const itemMeta = resolveEvoItemMeta(targetSp.evoItem);
      requiredItemId = itemMeta.itemId;
      requiredItemCn = itemMeta.itemCn;
      bagItemCount = bagCountOf(itemMeta.itemId);
      const branchTag = targetSp.id.endsWith('hisui') ? '（洗翠分支）' : '';
      condParts.push(`使用【${itemMeta.itemCn}】${branchTag}`);
      ready = genderOk && bagItemCount > 0;
    } else if (evoType === 'trade') {
      methodKind = 'trade';
      if (targetSp.evoItem) {
        const itemMeta = resolveEvoItemMeta(targetSp.evoItem);
        requiredItemId = itemMeta.itemId;
        requiredItemCn = itemMeta.itemCn;
        const hasItem = heldItemId === itemMeta.itemId || bagCountOf(itemMeta.itemId) > 0;
        const cordCount = bagCountOf('linkingcord');
        bagItemCount = hasItem ? 1 : 0;
        condParts.push(`携带/使用【${itemMeta.itemCn}】（或连接绳）通信进化`);
        ready = genderOk && (heldItemId === itemMeta.itemId || (bagCountOf(itemMeta.itemId) > 0 && (cordCount > 0 || mon.level >= 32)));
      } else {
        requiredItemId = 'linkingcord';
        requiredItemCn = '连接绳';
        bagItemCount = bagCountOf('linkingcord');
        condParts.push(`使用【连接绳】通信进化（或达到 Lv.36 羁绊进化）`);
        ready = genderOk && (bagItemCount > 0 || mon.level >= 36);
      }
    } else if (evoType === 'levelFriendship') {
      methodKind = 'friendship';
      const reqHap = 160;
      condParts.push(`亲密度 ≥ ${reqHap}（当前 ${mon.happiness ?? 70}）`);
      if (/day/i.test(condRaw)) condParts.push('白天');
      else if (/night/i.test(condRaw)) condParts.push('夜晚');
      ready = genderOk && (mon.happiness ?? 70) >= reqHap;
    } else if (evoType === 'levelHold' && targetSp.evoItem) {
      methodKind = 'item';
      const itemMeta = resolveEvoItemMeta(targetSp.evoItem);
      requiredItemId = itemMeta.itemId;
      requiredItemCn = itemMeta.itemCn;
      bagItemCount = bagCountOf(itemMeta.itemId);
      condParts.push(`携带【${itemMeta.itemCn}】升级`);
      ready = genderOk && (heldItemId === itemMeta.itemId || bagItemCount > 0);
    } else if (evoType === 'levelMove' || /Fairy-type move|knowing|with a .* move/i.test(condRaw)) {
      methodKind = 'move';
      if (/Fairy-type move/i.test(condRaw)) {
        const hasFairyMove = Array.from(learnedPool).some(mId => store.movesById[mId]?.type === 'Fairy');
        const hapOk = (mon.happiness ?? 70) >= 160;
        condParts.push(`掌握妖精系招式且亲密度 ≥ 160`);
        ready = genderOk && hasFairyMove && hapOk;
      } else {
        const moveMatch = condRaw.match(/(?:knowing|with)\s+([A-Za-z][A-Za-z\s'-]+)/i);
        const reqMoveId = moveMatch ? toCleanId(moveMatch[1]) : '';
        const reqMoveCn = reqMoveId ? store.getMoveCn(reqMoveId) : '指定招式';
        condParts.push(`掌握招式【${reqMoveCn}】后升级`);
        ready = genderOk && (reqMoveId ? learnedPool.has(reqMoveId) : mon.level >= (evoLv || 32));
      }
    } else if (typeof evoLv === 'number' && evoLv > 0) {
      methodKind = 'level';
      condParts.push(`达到 Lv.${evoLv}（当前 Lv.${mon.level}）`);
      ready = genderOk && mon.level >= evoLv;
    } else {
      methodKind = 'special';
      const fallbackLv = 30;
      condParts.push(condRaw ? `特殊条件（或达到 Lv.${fallbackLv}）` : `达到 Lv.${fallbackLv}`);
      ready = genderOk && mon.level >= fallbackLv;
    }

    candidates.push({
      targetSpeciesId: targetSp.id,
      targetSpeciesNum: targetSp.num,
      targetNameCn: targetSp.nameCn,
      targetTypes: [...targetSp.types],
      targetTypesCn: targetSp.types.map(t => TYPE_CN[t] || t),
      ready,
      heldEverstone,
      methodKind,
      requiredItemId,
      requiredItemCn,
      bagItemCount,
      conditionCn: condParts.join(' · '),
    });
  }

  return candidates;
}

export interface EvolveResult {
  ok: boolean;
  error?: string;
  oldSpeciesId: string;
  oldNameCn: string;
  newSpeciesId: string;
  newNameCn: string;
  oldAbilityCn: string;
  newAbilityCn: string;
  oldMaxHp: number;
  newMaxHp: number;
  newlyLearnedMoves: string[];
  newlyLearnedMovesCn: string[];
  consumedItemId?: string;
  consumedItemCn?: string;
}

/**
 * Execute an authentic mainline Pokémon evolution on `mon` in-place:
 * - Maps ability slot (Normal 1 / Normal 2 / Hidden) to evolved species
 * - Updates speciesId, speciesNum, nameCn (preserving custom nicknames!)
 * - Recalculates maxHp and adds the maxHp gain to currentHp (unless fainted)
 * - Unlocks evolution moves (`lv <= mon.level`, incl. `lv === 0/1` signature evo moves) into `learnedMoves`
 * - Optionally consumes required evolution stone / Linking Cord from `bag`
 */
export function evolvePokemonInstance(
  mon: PokemonInstance,
  targetSpeciesQuery?: string,
  opts?: {
    commandLevel?: number;
    ignoreRequirements?: boolean;
    consumeItemFromBag?: Record<string, number>;
    usedItemId?: string;
  },
): EvolveResult {
  store.load();
  const oldSp = store.findSpecies(mon.speciesId);
  const oldSpeciesId = mon.speciesId;
  const oldNameCn = mon.nameCn;
  const oldAbilityCn = mon.abilityCn || store.getAbilityCn(mon.abilityId);
  const cmdLv = opts?.commandLevel ?? DEFAULT_START_COMMAND_LEVEL;

  const preStats = calculatePokemonStatsSummary(mon, cmdLv);
  const oldMaxHp = mon.maxHp && mon.maxHp > 0 ? mon.maxHp : preStats.stats.hp;
  const oldCurHp = typeof mon.currentHp === 'number' ? mon.currentHp : oldMaxHp;

  const candidates = getEvolutionCandidates(mon, opts?.consumeItemFromBag);
  let targetSp: PokedexSpecies | undefined;
  let matchedCand: EvolutionCandidate | undefined;

  if (targetSpeciesQuery) {
    targetSp = store.findSpecies(targetSpeciesQuery);
    if (targetSp) {
      matchedCand = candidates.find(c => c.targetSpeciesId === targetSp!.id);
    }
  } else if (opts?.usedItemId) {
    const cleanUsed = normalizeBagItemKey(opts.usedItemId);
    matchedCand = candidates.find(
      c =>
        c.requiredItemId === cleanUsed ||
        (cleanUsed === 'linkingcord' && c.methodKind === 'trade'),
    );
    if (matchedCand) {
      targetSp = store.findSpecies(matchedCand.targetSpeciesId);
    }
  } else {
    matchedCand = candidates.find(c => c.ready) || candidates[0];
    if (matchedCand) {
      targetSp = store.findSpecies(matchedCand.targetSpeciesId);
    }
  }

  if (!targetSp || targetSp.id === mon.speciesId) {
    return {
      ok: false,
      error: '未找到可进化的目标形态',
      oldSpeciesId,
      oldNameCn,
      newSpeciesId: oldSpeciesId,
      newNameCn: oldNameCn,
      oldAbilityCn,
      newAbilityCn: oldAbilityCn,
      oldMaxHp,
      newMaxHp: oldMaxHp,
      newlyLearnedMoves: [],
      newlyLearnedMovesCn: [],
    };
  }

  if (!opts?.ignoreRequirements) {
    if (!matchedCand) {
      return {
        ok: false,
        error: `${oldNameCn} 无法进化为 ${targetSp.nameCn}`,
        oldSpeciesId,
        oldNameCn,
        newSpeciesId: oldSpeciesId,
        newNameCn: oldNameCn,
        oldAbilityCn,
        newAbilityCn: oldAbilityCn,
        oldMaxHp,
        newMaxHp: oldMaxHp,
        newlyLearnedMoves: [],
        newlyLearnedMovesCn: [],
      };
    }
    if (!matchedCand.ready) {
      return {
        ok: false,
        error: `尚未满足进化为 ${targetSp.nameCn} 的条件（需：${matchedCand.conditionCn}）`,
        oldSpeciesId,
        oldNameCn,
        newSpeciesId: oldSpeciesId,
        newNameCn: oldNameCn,
        oldAbilityCn,
        newAbilityCn: oldAbilityCn,
        oldMaxHp,
        newMaxHp: oldMaxHp,
        newlyLearnedMoves: [],
        newlyLearnedMovesCn: [],
      };
    }
  }

  // Consume evolution stone / Linking Cord if required and not already held
  let consumedItemId: string | undefined;
  let consumedItemCn: string | undefined;
  const bag = opts?.consumeItemFromBag;
  if (bag && matchedCand) {
    const itemToConsume =
      opts?.usedItemId
        ? normalizeBagItemKey(opts.usedItemId)
        : matchedCand.methodKind === 'item' ||
            (matchedCand.methodKind === 'trade' &&
              matchedCand.requiredItemId === 'linkingcord' &&
              mon.level < 36)
          ? matchedCand.requiredItemId
          : undefined;
    const heldId = normalizeBagItemKey(mon.itemId || '');
    if (itemToConsume && heldId === itemToConsume && matchedCand.methodKind !== 'item') {
      // Consumed held trade/hold-evo item!
      consumedItemId = itemToConsume;
      consumedItemCn = mon.itemCn || BAG_ITEM_CATALOG[itemToConsume]?.nameCn || itemToConsume;
      mon.itemId = '';
      mon.itemCn = '';
    } else if (itemToConsume) {
      const bagKeys = Object.keys(bag).filter(k => bag[k] > 0 && normalizeBagItemKey(k) === itemToConsume);
      if (bagKeys.length > 0) {
        const k0 = bagKeys[0];
        bag[k0] -= 1;
        if (bag[k0] <= 0) delete bag[k0];
        consumedItemId = itemToConsume;
        consumedItemCn = BAG_ITEM_CATALOG[itemToConsume]?.nameCn || itemToConsume;
      } else if (heldId === itemToConsume) {
        consumedItemId = itemToConsume;
        consumedItemCn = mon.itemCn || BAG_ITEM_CATALOG[itemToConsume]?.nameCn || itemToConsume;
        mon.itemId = '';
        mon.itemCn = '';
      }
    }
  }

  // 1. Preserve custom nickname; clear if nickname was merely the old species name
  if (mon.nickname && (mon.nickname === oldNameCn || mon.nickname === oldSp?.nameCn)) {
    mon.nickname = undefined;
  }

  // 2. Map ability slot cleanly
  const mappedAb = resolveEvolvedAbility(mon, oldSp, targetSp);

  // 3. Apply new species identity
  const prePool = new Set(ensureLearnedMoves(mon));
  mon.speciesId = targetSp.id;
  mon.speciesNum = targetSp.num;
  mon.nameCn = targetSp.nameCn;
  mon.abilityId = mappedAb.abilityId;
  mon.abilityCn = mappedAb.abilityCn;

  // 4. Unlock evolution moves & newly accessible level-up moves up to current level
  const newlyLearnedMoves: string[] = [];
  for (const [lvReq, mvId] of targetSp.levelUpMoves || []) {
    if (lvReq <= mon.level && mvId && !prePool.has(mvId)) {
      prePool.add(mvId);
      newlyLearnedMoves.push(mvId);
      if (mon.moves.length < 4 && !mon.moves.includes(mvId)) {
        mon.moves.push(mvId);
      }
    }
  }
  mon.learnedMoves = Array.from(prePool);

  // 5. Recalculate MaxHP & add HP delta per mainline evolution rule (fainted stays 0 HP)
  const postStats = calculatePokemonStatsSummary(mon, cmdLv);
  const newMaxHp = Math.max(1, postStats.stats.hp);
  mon.maxHp = newMaxHp;
  if (oldCurHp <= 0) {
    mon.currentHp = 0;
  } else {
    const hpGain = Math.max(0, newMaxHp - oldMaxHp);
    mon.currentHp = Math.min(newMaxHp, Math.max(1, oldCurHp + hpGain));
  }

  return {
    ok: true,
    oldSpeciesId,
    oldNameCn,
    newSpeciesId: targetSp.id,
    newNameCn: targetSp.nameCn,
    oldAbilityCn,
    newAbilityCn: mappedAb.abilityCn,
    oldMaxHp,
    newMaxHp,
    newlyLearnedMoves,
    newlyLearnedMovesCn: newlyLearnedMoves.map(m => store.getMoveCn(m)),
    consumedItemId,
    consumedItemCn,
  };
}

/**
 * Local-window Story Prose Evolution Detector:
 * If the Story AI vividly narrates a party Pokémon evolving into a valid next-stage species in `prose`
 * yet forgets to emit `evolveTo` in `<state_patch>`, this detector safely evolves the Pokémon so the HUD never lags behind!
 */
export function autoEvolvePartyFromStoryIfMatched(
  state: TrainerStateSnapshot,
  prose?: string,
  alreadyEvolvedUids?: ReadonlySet<string>,
): EvolveResult[] {
  const results: EvolveResult[] = [];
  if (!state?.party || state.party.length === 0) return results;
  const text = String(prose || '').trim();
  if (text.length < 10) return results;

  store.load();
  const cmdLv = state.trainer?.commandLevel ?? DEFAULT_START_COMMAND_LEVEL;

  const evoCompleteCueRe =
    /(?:进化成(?:了)?|进化为|进化作|成功进化|完成了?进化|进化之光.{0,30}(?:散去|褪去|消散|化作|变成|现出|凝聚)|耀眼.{0,10}白光.{0,26}(?:散去|褪去|消散).{0,20}(?:变成|化作|现出))/;
  const negatedOrFutureEvoRe =
    /(?:没有进化|并未进化|还没(?:有)?进化|尚未进化|阻止了?进化|停止了?进化|取消了?进化|按住|忍住没进化|不想进化|拒绝进化|无法进化|不能进化|能进化(?:成|为)|可以进化(?:成|为)|将来(?:会)?进化|以后(?:会)?进化|一旦进化|如果进化)/;

  for (const mon of state.party) {
    if (alreadyEvolvedUids?.has(mon.uid)) continue;
    const curSp = store.findSpecies(mon.speciesId);
    if (!curSp || !curSp.evos || curSp.evos.length === 0) continue;

    // Collect valid direct evolutions (and stage-2 descendants in case of multi-stage skip)
    const validTargets: PokedexSpecies[] = [];
    for (const e1 of curSp.evos) {
      const sp1 = store.findSpecies(e1);
      if (sp1 && !sp1.isMega && !sp1.isPrimal) {
        validTargets.push(sp1);
        for (const e2 of sp1.evos || []) {
          const sp2 = store.findSpecies(e2);
          if (sp2 && !sp2.isMega && !sp2.isPrimal) validTargets.push(sp2);
        }
      }
    }
    if (validTargets.length === 0) continue;

    const monRefs = [mon.nickname, mon.nameCn, curSp.nameCn].filter(
      (s): s is string => Boolean(s && s.trim().length >= 1),
    );

    const sentences = text
      .split(/[。！？!?\r\n]+/)
      .map(s => s.trim())
      .filter(Boolean);

    for (const targetSp of validTargets) {
      let evolvedThisMon = false;
      for (let sIdx = 0; sIdx < sentences.length; sIdx++) {
        const sent = sentences[sIdx];
        if (!sent.includes(targetSp.nameCn)) continue;
        // Allow looking back 1 immediately preceding clause ONLY if it doesn't contain negated evolution for another mon
        const prevSent = sIdx > 0 && !negatedOrFutureEvoRe.test(sentences[sIdx - 1]) ? sentences[sIdx - 1] : '';
        const localClause = prevSent ? `${prevSent}。${sent}` : sent;

        if (negatedOrFutureEvoRe.test(sent)) continue;
        const mentionsThisMon = monRefs.some(ref => localClause.includes(ref));
        if (!mentionsThisMon) continue;
        if (!evoCompleteCueRe.test(localClause)) continue;

        const res = evolvePokemonInstance(mon, targetSp.id, {
          commandLevel: cmdLv,
          ignoreRequirements: true,
        });
        if (res.ok) {
          results.push(res);
          evolvedThisMon = true;
          break;
        }
      }
      if (evolvedThisMon) break;
    }
  }

  return results;
}
