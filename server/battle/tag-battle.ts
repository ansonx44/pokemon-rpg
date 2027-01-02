import crypto from 'node:crypto';
import { Dex } from '@pkmn/dex';
import { BUILTIN_AURAS } from '../../shared/constants';
import { findOfficialTrainerProfile } from '../../shared/trainers-roster';
import type {
  AuraRank,
  AuraSpec,
  BattleKind,
  GameSave,
  PokemonInstance,
  StatsBlock,
} from '../../shared/types';
import { diyRegistry } from '../data/diy-registry';
import { store } from '../data/store';
import {
  buildDynamicRivalBattleSetup,
  buildOfficialTrainerBattleSetup,
  computeTrimmedPartyLevel,
} from './trainer-builder';

const dex9 = Dex.forGen(9);

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

function toId(raw?: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function deterministicHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const NATURES = [
  'Hardy', 'Adamant', 'Jolly', 'Modest', 'Timid',
  'Bold', 'Impish', 'Calm', 'Careful', 'Brave', 'Quiet', 'Naive',
];

const FACTION_DUO_POOLS: { re: RegExp; early: string[]; midLate: string[] }[] = [
  {
    re: /银河队|Galactic/i,
    early: ['glameow', 'stunky', 'zubat', 'croagunk', 'houndour', 'bronzer'],
    midLate: ['purugly', 'skuntank', 'golbat', 'toxicroak', 'houndoom', 'bronzong'],
  },
  {
    re: /火箭队|Rocket/i,
    early: ['ekans', 'koffing', 'zubat', 'meowth', 'rattata', 'grimer'],
    midLate: ['arbok', 'weezing', 'golbat', 'muk', 'raticate', 'houndoom'],
  },
  {
    re: /熔岩队|Magma/i,
    early: ['numel', 'poochyena', 'zubat', 'baltoy'],
    midLate: ['camerupt', 'mightyena', 'golbat', 'claydol'],
  },
  {
    re: /水舰队|海洋队|Aqua/i,
    early: ['carvanha', 'poochyena', 'zubat', 'wingull'],
    midLate: ['sharpedo', 'mightyena', 'golbat', 'pelipper'],
  },
  {
    re: /等离子队|Plasma/i,
    early: ['patrat', 'purrloin', 'sandile', 'scraggy', 'trubbish'],
    midLate: ['watchog', 'liepard', 'krokorok', 'scrafty', 'garbodor'],
  },
  {
    re: /闪焰队|Flare/i,
    early: ['houndour', 'gulpin', 'electrike', 'croagunk', 'scraggy'],
    midLate: ['houndoom', 'swalot', 'manectric', 'toxicroak', 'scrafty'],
  },
  {
    re: /骷髅队|Skull/i,
    early: ['zubat', 'salandit', 'mareanie', 'drowzee', 'rattataalola'],
    midLate: ['golbat', 'salazzle', 'toxapex', 'hypno', 'raticatealola'],
  },
  {
    re: /呐喊队|天星队|Yell|Star/i,
    early: ['zigzagoongalar', 'nickit', 'shroodle', 'varoom', 'pawniard'],
    midLate: ['linoonegalar', 'thievul', 'grafaiai', 'revavroom', 'bisharp'],
  },
];

const TYPE_HINT_POOLS: { re: RegExp; early: string[]; midLate: string[] }[] = [
  { re: /水系|水属性|海洋|水岸|泳|钓|雨/, early: ['prinplup', 'buizel', 'shellos'], midLate: ['empoleon', 'milotic', 'gyarados'] },
  { re: /火系|火属性|炎|火山|熔岩/, early: ['monferno', 'growlithe', 'ponyta'], midLate: ['infernape', 'arcanine', 'flareon'] },
  { re: /草系|草属性|森林|花|园艺|树果/, early: ['grotle', 'roselia', 'cherubi'], midLate: ['torterra', 'roserade', 'leafeon'] },
  { re: /电系|电属性|雷|发电|机械|黑客/, early: ['luxio', 'pikachu', 'magnemite'], midLate: ['luxray', 'raichu', 'magnezone'] },
  { re: /超能|念力|占卜|巫女|研究员/, early: ['kirlia', 'kadabra', 'chingling'], midLate: ['gardevoir', 'espeon', 'gallade'] },
  { re: /格斗|武道|拳|修行|道场/, early: ['riolu', 'machoke', 'meditite'], midLate: ['lucario', 'machamp', 'medicham'] },
  { re: /幽灵|灵界|墓|暗影|怪谈/, early: ['misdreavus', 'haunter', 'drifloon'], midLate: ['mismagius', 'gengar', 'chandelure'] },
  { re: /妖精|偶像|华丽|甜点|可爱/, early: ['togetic', 'clefairy', 'sylveon'], midLate: ['togekiss', 'clefable', 'sylveon'] },
  { re: /钢系|矿|铁|工匠/, early: ['lairon', 'metang', 'bronzor'], midLate: ['aggron', 'metagross', 'lucario'] },
  { re: /冰系|雪|极寒|冰川/, early: ['snorunt', 'sneasel', 'glaceon'], midLate: ['froslass', 'weavile', 'glaceon'] },
  { re: /龙系|御龙|龙族/, early: ['gabite', 'dragonair', 'vibrava'], midLate: ['garchomp', 'dragonite', 'flygon'] },
  { re: /飞行|天空|风|鸟|护林/, early: ['staravia', 'swellow', 'togetic'], midLate: ['staraptor', 'togekiss', 'corviknight'] },
];

const GENERIC_ALLY_POOLS = {
  early: ['luxio', 'staravia', 'kirlia', 'buizel', 'roselia', 'growlithe', 'riolu', 'eevee'],
  midLate: ['lucario', 'staraptor', 'gardevoir', 'arcanine', 'roserade', 'floatzel', 'togekiss', 'flygon'],
};

/** Detect whether an opponent name/title clearly represents 2+ trainers or a multi-entity pack */
export function isDuoOrSquadOpponent(
  opponentName?: string,
  opponentTitle?: string,
  isMultiOpponentFlag?: boolean,
): boolean {
  if (isMultiOpponentFlag) return true;
  const combined = `${opponentName || ''} ${opponentTitle || ''}`.trim();
  if (!combined) return false;
  if (/[&＆、／/]/.test(opponentName || '')) return true;
  if (/(.{1,10})(?:与|和|以及)(.{1,10})/.test(opponentName || '')) return true;
  if (/(?:二人组|两人|双人|双子|姐妹|兄弟|搭档|组合|小队|手下们|喽啰们|众人|围攻|群袭|群战)/.test(combined)) {
    return true;
  }
  return false;
}

function buildSmartMovesForSpecies(speciesId: string, level: number, preferredMoves?: string[]): string[] {
  store.load();
  const sp = store.findSpecies(speciesId);
  const picked: string[] = [];

  const tryPush = (raw: string) => {
    const id = toId(raw);
    if (!id || picked.includes(id)) return;
    if (diyRegistry.getMoveEntry(id)) {
      picked.push(id);
      return;
    }
    const mv = dex9.moves.get(id);
    if (mv.exists && !mv.isNonstandard?.includes?.('CAP')) {
      picked.push(mv.id);
    }
  };

  for (const m of preferredMoves || []) {
    tryPush(m);
    if (picked.length >= 4) return picked;
  }

  if (sp?.levelUpMoves && sp.levelUpMoves.length > 0) {
    const unlocked = sp.levelUpMoves
      .filter(([lv]) => lv <= level)
      .map(([, mv]) => mv);
    // Prioritize highest-level learned moves (reverse order) with good type diversity
    for (let i = unlocked.length - 1; i >= 0; i--) {
      tryPush(unlocked[i]);
      if (picked.length >= 4) break;
    }
  }

  if (picked.length === 0) {
    tryPush('tackle');
    tryPush('quickattack');
  }
  return picked.slice(0, 4);
}

export function instantiateTagPokemon(
  speciesQuery: string,
  level: number,
  opts?: {
    uidPrefix?: string;
    nickname?: string;
    abilityId?: string;
    itemId?: string;
    moves?: string[];
    shiny?: boolean;
    isAce?: boolean;
    ballId?: string;
  },
): PokemonInstance {
  store.load();
  const sp = store.findSpecies(speciesQuery) || store.findSpecies('pikachu') || store.speciesList[0];
  const safeLv = clamp(level || 15, 3, 100);
  const moves = buildSmartMovesForSpecies(sp.id, safeLv, opts?.moves);
  const abId = toId(opts?.abilityId || sp.abilities?.[0] || 'pressure') || 'pressure';
  const ivVal = opts?.isAce ? 28 : 22;
  const ivs: StatsBlock = { hp: ivVal, atk: ivVal, def: ivVal, spa: ivVal, spd: ivVal, spe: ivVal };
  const natIdx = deterministicHash(`${sp.id}_${opts?.nickname || ''}_${safeLv}`) % NATURES.length;
  const prefix = opts?.uidPrefix || 'ally';

  return {
    uid: `${prefix}_${crypto.randomBytes(4).toString('hex')}`,
    speciesId: sp.id,
    speciesNum: sp.num,
    nameCn: sp.nameCn,
    nickname: opts?.nickname?.trim() || undefined,
    level: safeLv,
    exp: 0,
    nextLevelExp: Math.round(16 * safeLv + 0.6 * safeLv * safeLv),
    gender: deterministicHash(sp.id + (opts?.nickname || '')) % 2 === 0 ? 'F' : 'M',
    shiny: Boolean(opts?.shiny),
    abilityId: abId,
    abilityCn: store.getAbilityCn(abId),
    nature: NATURES[natIdx],
    ivs,
    evs: { hp: 40, atk: 40, def: 20, spa: 40, spd: 20, spe: 40 },
    moves,
    learnedMoves: [...moves],
    itemId: opts?.itemId || (opts?.isAce && safeLv >= 25 ? 'sitrusberry' : ''),
    itemCn: opts?.itemId ? store.getItemCn(opts.itemId) : opts?.isAce && safeLv >= 25 ? store.getItemCn('sitrusberry') : '',
    ballId: opts?.ballId || 'pokeball',
    happiness: opts?.isAce ? 180 : 120,
    teraType: sp.types?.[0] || 'Normal',
    isPartner: Boolean(opts?.isAce),
    partnerTier: opts?.isAce ? (safeLv >= 55 ? 'e4' : safeLv >= 32 ? 'gym' : 'elite') : 'none',
    partnerFocus: [],
    bossKind: 'none',
  };
}

/**
 * When a Tag Battle faces a clearly named duo/squad trainer opponent (e.g. "银河队手下 阿波 & 米拉")
 * whose generated roster accidentally had only 1 Pokémon, expand it to >= 2 Pokémon so legitimate
 * 2v2 duo battles work seamlessly. NEVER expands single wild encounters or solo named bosses!
 */
export function ensureDuoOpponentTeamForTag(params: {
  kind: BattleKind;
  opponentName: string;
  opponentTitle?: string;
  isMultiOpponent?: boolean;
  opponentTeam: PokemonInstance[];
  referenceLevel: number;
}): PokemonInstance[] {
  const { kind, opponentName, opponentTitle, isMultiOpponent, opponentTeam, referenceLevel } = params;
  if (opponentTeam.length >= 2) return opponentTeam;
  if (kind !== 'trainer') return opponentTeam;
  if (!isDuoOrSquadOpponent(opponentName, opponentTitle, isMultiOpponent)) {
    return opponentTeam;
  }

  const refLv = clamp(opponentTeam[0]?.level || referenceLevel || 18, 5, 95);
  const combinedText = `${opponentName} ${opponentTitle || ''}`;
  const factionHit = FACTION_DUO_POOLS.find(f => f.re.test(combinedText));
  const pool = factionHit
    ? refLv >= 28
      ? factionHit.midLate
      : factionHit.early
    : refLv >= 28
      ? ['golbat', 'houndoom', 'floatzel', 'luxray']
      : ['zubat', 'houndour', 'staravia', 'buizel'];

  const existingIds = new Set(opponentTeam.map(m => m.speciesId));
  const nextTeam = [...opponentTeam];
  const seed = deterministicHash(combinedText);
  for (let offset = 0; offset < pool.length && nextTeam.length < 2; offset++) {
    const pick = pool[(seed + offset) % pool.length];
    if (existingIds.has(pick) && pool.length > 1) continue;
    existingIds.add(pick);
    nextTeam.push(
      instantiateTagPokemon(pick, clamp(refLv, 5, 95), {
        uidPrefix: 'opp_duo',
        isAce: false,
      }),
    );
  }
  return nextTeam;
}

export interface TagBattleEligibilityResult {
  allowed: boolean;
  normalizedAllyName?: string;
  rejectionReason?: string;
}

/**
 * Strict Anti-Abuse Gatekeeper for Tag Battles (2 Trainers vs Opponents):
 * 1. Rejects empty / self / opponent / Pokémon-species ally names;
 * 2. Hard-blocks 2-Trainers-vs-1-Pokémon bullying (`opponentTeam.length < 2` -> downgraded to 1v1 Singles);
 * 3. Hard-blocks ally interference in official 1v1 Gym / Elite Four / Champion trials (unless canon doubles gym or non-trial fullPower crisis);
 * 4. Requires player to have >= 1 alive Pokémon.
 */
export function evaluateTagBattleEligibility(params: {
  allyName?: string;
  playerName?: string;
  opponentName?: string;
  opponentTitle?: string;
  opponentTrainerId?: string;
  isMultiOpponent?: boolean;
  allowSoloTrainerTag?: boolean;
  kind: BattleKind;
  fullPower?: boolean;
  isOfficialDutyDefense?: boolean;
  alivePlayerCount: number;
  opponentTeamCount: number;
}): TagBattleEligibilityResult {
  store.load();
  const cleanAlly = String(params.allyName || '').trim();
  if (!cleanAlly || cleanAlly === '无' || cleanAlly === 'none') {
    return { allowed: false };
  }

  const cleanPlayer = String(params.playerName || '').trim();
  const cleanOpponent = String(params.opponentName || '').trim();
  if (cleanPlayer && cleanAlly === cleanPlayer) {
    return { allowed: false };
  }
  if (cleanOpponent && cleanAlly === cleanOpponent) {
    return {
      allowed: false,
      rejectionReason: `⚖️【组队判定】「${cleanAlly}」正是本场的对战对手，无法同时作为我方搭档参战。`,
    };
  }

  // Prevent treating a Pokémon species (e.g. player's own Gardevoir/Pikachu) as a human Tag Trainer
  const isKnownHumanChar =
    Boolean(diyRegistry.findEnabledCharacter(cleanAlly)) ||
    Boolean(findOfficialTrainerProfile(cleanAlly)) ||
    store.characters.some(c => c.name === cleanAlly);
  if (!isKnownHumanChar && store.speciesByCn.has(cleanAlly)) {
    return {
      allowed: false,
      rejectionReason: `⚖️【组队判定】「${cleanAlly}」是宝可梦而非同行训练家，无法以独立训练家身份组队双打。`,
    };
  }

  if (params.alivePlayerCount < 1) {
    return {
      allowed: false,
      rejectionReason: '⚖️【组队判定】我方没有可出战的存活宝可梦，无法发起组队双打。',
    };
  }

  // Rule 1: Strictly forbid 2 trainers ganging up on 1 Pokémon!
  if (params.opponentTeamCount < 2) {
    const singleDesc =
      params.kind === 'wild'
        ? '野生的单只宝可梦'
        : params.kind === 'boss_legendary'
          ? '单只传说/霸主宝可梦'
          : '仅携带 1 只宝可梦的对手';
    return {
      allowed: false,
      rejectionReason: `⚖️【公平对决判定】面对${singleDesc}禁止两人二打一围攻！已自动转为 1v1 单打，${cleanAlly} 在场边为你掠阵助威。`,
    };
  }

  // Rule 2: Official 1v1 League Badge / E4 / Champion personal trials disallow tag-team help
  const isCanonDoublesGym =
    params.opponentTrainerId === 'gym_hoenn_tate_liza' ||
    params.opponentTrainerId === 'gym_galar_raihan' ||
    /枫与南|奇巴纳/.test(cleanOpponent);
  const isOfficialSoloTrial =
    (params.kind === 'gym' || params.kind === 'e4' || params.kind === 'champion') &&
    !isCanonDoublesGym &&
    !params.fullPower &&
    !params.isOfficialDutyDefense;
  if (isOfficialSoloTrial) {
    return {
      allowed: false,
      rejectionReason: `⚖️【联盟考核准则】正式道馆/四天王/冠军资格战为训练家个人 1v1 试炼，禁止同伴代打助战！${cleanAlly} 已退至观众席为你加油。`,
    };
  }

  // Rule 3: Regular 1v1 solo Trainer / Rival battles never auto-escalate into 2v1 Tag Battles just because a companion is traveling with you!
  // Only duo/squad opponents (e.g. "银河队手下 阿波 & 米拉", "双子", `isMultiOpponent: true`) or explicit manual sandbox tag tests allow 2-trainer Tag Battle.
  if (
    params.kind === 'trainer' &&
    !params.allowSoloTrainerTag &&
    !isDuoOrSquadOpponent(params.opponentName, params.opponentTitle, params.isMultiOpponent)
  ) {
    return {
      allowed: false,
      rejectionReason: `⚖️【公平对决判定】面对单独迎战的训练家「${cleanOpponent || '对手'}」遵循 1v1 公平单挑礼仪！已自动保持单打，${cleanAlly} 在场边为你掠阵助威。`,
    };
  }

  return {
    allowed: true,
    normalizedAllyName: cleanAlly,
  };
}

interface ParsedLoreMon {
  speciesId: string;
  nickname?: string;
  rawLevel?: number;
}

let cachedCnSpeciesForLore: { id: string; nameCn: string }[] | null = null;
function getCnSpeciesDesc(): { id: string; nameCn: string }[] {
  store.load();
  if (!cachedCnSpeciesForLore || cachedCnSpeciesForLore.length === 0) {
    cachedCnSpeciesForLore = store.speciesList
      .filter(s => s.nameCn && s.nameCn.length >= 2 && !s.forme)
      .map(s => ({ id: s.id, nameCn: s.nameCn }))
      .sort((a, b) => b.nameCn.length - a.nameCn.length);
  }
  return cachedCnSpeciesForLore;
}

/**
 * Parse a character's signature Pokémon list (species + nickname + level) directly from
 * freeform Chinese worldbook / DLC lore text (e.g. `【拥有精灵】\n- 波皇子：昵称“波洽喵（ぽちゃみや）”，Lv28...`).
 */
export function extractCharacterMonsFromLore(loreText: string): ParsedLoreMon[] {
  const text = String(loreText || '').trim();
  if (!text) return [];

  // Narrow to the Pokémon roster section if a section header exists
  const secMatch = text.match(
    /【[^】]*(?:拥有精灵|持有精灵|宝可梦|同行伙伴|主力阵容|代表精灵|队伍)[^】]*】([\s\S]*?)(?:\n\s*【|$)/,
  );
  const targetBlock = secMatch ? secMatch[1] : text;
  const lines = targetBlock
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);

  const speciesCatalog = getCnSpeciesDesc();
  const results: ParsedLoreMon[] = [];
  const seenSpecies = new Set<string>();

  for (const line of lines) {
    // Only scan bullet lines or colon-led entries when falling back to full lore text
    if (!secMatch && !/^[-•*·\d]|[:：]/.test(line)) continue;

    // Look at the leading head of the line first (before the first comma/period) so evolutionary backstory
    // like "由波加曼一路进化而来" or "把钓上来的鲤鱼王起名大和后进化" doesn't override the actual lead species "波皇子" / "暴鲤龙"!
    const headSegment = line.slice(0, 26);
    let bestHit: { id: string; nameCn: string; pos: number } | null = null;

    for (const sp of speciesCatalog) {
      const idx = headSegment.indexOf(sp.nameCn);
      if (idx >= 0) {
        if (!bestHit || idx < bestHit.pos || (idx === bestHit.pos && sp.nameCn.length > bestHit.nameCn.length)) {
          bestHit = { id: sp.id, nameCn: sp.nameCn, pos: idx };
        }
      }
    }

    if (!bestHit && secMatch) {
      for (const sp of speciesCatalog) {
        const idx = line.indexOf(sp.nameCn);
        if (idx >= 0) {
          if (!bestHit || idx < bestHit.pos || (idx === bestHit.pos && sp.nameCn.length > bestHit.nameCn.length)) {
            bestHit = { id: sp.id, nameCn: sp.nameCn, pos: idx };
          }
        }
      }
    }

    if (!bestHit || seenSpecies.has(bestHit.id)) continue;
    seenSpecies.add(bestHit.id);

    const nickMatch = line.match(/昵称\s*(?:为|是|[:：])?\s*[“"「『]([^”"」』\n]+)[”"」』]/);
    let nickname = nickMatch ? nickMatch[1].trim() : undefined;
    if (nickname) {
      // Strip trailing Japanese kana reading parenthetical like "波洽喵（ぽちゃみや）" -> "波洽喵"
      nickname = nickname.replace(/[（(][^）)]*[\u3040-\u30ff][^）)]*[）)]/g, '').trim() || nickname;
    }

    const lvMatch = line.match(/(?:Lv\.?|等级)\s*(\d{1,3})/i);
    const rawLevel = lvMatch ? clamp(Number(lvMatch[1]), 1, 100) : undefined;

    results.push({
      speciesId: bestHit.id,
      nickname,
      rawLevel,
    });
    if (results.length >= 6) break;
  }

  return results;
}

function findMatchingLoreTextsForCharacter(allyName: string): { title?: string; texts: string[] } {
  store.load();
  const texts: string[] = [];
  let title: string | undefined;

  // 1. Custom worldbook overrides (`worldbook_overrides.json`, e.g. `【DLC角色】天宫心`)
  const wbOverrides = store.getWorldbookOverrides();
  for (const entry of wbOverrides.customEntries || []) {
    if (entry.enabled === false) continue;
    const hitComment = entry.comment && entry.comment.includes(allyName);
    const hitKey = Array.isArray(entry.keys) && entry.keys.some(k => String(k).trim() === allyName);
    if (hitComment || hitKey) {
      if (entry.content) texts.push(entry.content);
      if (!title) {
        const occMatch = entry.content?.match(/职业\s*[:：]\s*([^\n\r]+)/);
        if (occMatch) title = occMatch[1].split(/[\/／|｜]/)[0].trim().slice(0, 22);
      }
    }
  }

  // 2. Builtin worldbook characters (`store.characters` & `store.worldbookEntries`)
  for (const ch of store.characters || []) {
    if (ch.name === allyName || ch.keys?.includes(allyName)) {
      if (ch.content) texts.push(ch.content);
      if (!title && ch.title) title = ch.title;
    }
  }
  for (const wb of store.worldbookEntries || []) {
    if (wb.enabled === false) continue;
    if (wb.comment?.includes(allyName) || wb.keys?.includes(allyName)) {
      if (wb.content) texts.push(wb.content);
    }
  }

  return { title, texts };
}

export interface BuiltAllySetup {
  allyName: string;
  allyTitle: string;
  allyTeam: PokemonInstance[];
  allyAura: AuraSpec | null;
}

/**
 * 4-Tier Intelligent Ally Roster Builder (up to 3 Pokémon for Tag Battle):
 * 1. Explicit `allySpeciesIds` override OR enabled DIY/DLC character (`team` or parsed `loreContent` / custom worldbook!);
 * 2. Canonical 178 Official Trainers Roster (`findOfficialTrainerProfile`, scaled cleanly to player's level);
 * 3. Saved Dynamic Rival (`save.state.rivals`);
 * 4. Original Relationship / Story NPC (type-inferred from `relationships[allyName].note` or deterministic seed).
 */
export function buildAllyTrainerBattleSetup(
  allyName: string,
  save: GameSave | null,
  opts?: {
    playerParty?: ReadonlyArray<PokemonInstance>;
    playerCommandLevel?: number;
    overrideTitle?: string;
    overrideSpeciesIds?: string[];
  },
): BuiltAllySetup {
  store.load();
  const cleanName = allyName.trim();
  const party = opts?.playerParty && opts.playerParty.length > 0 ? opts.playerParty : save?.state.party || [];
  const refLv = clamp(computeTrimmedPartyLevel(party), 8, 95);
  const cmdLv = opts?.playerCommandLevel ?? save?.state.trainer.commandLevel ?? 30;

  // Explicit species override if supplied
  if (Array.isArray(opts?.overrideSpeciesIds) && opts!.overrideSpeciesIds!.length > 0) {
    const valid = opts!.overrideSpeciesIds!
      .map(s => store.findSpecies(String(s))?.id)
      .filter((x): x is string => Boolean(x))
      .slice(0, 3);
    if (valid.length > 0) {
      return {
        allyName: cleanName,
        allyTitle: opts?.overrideTitle || '同行搭档',
        allyAura: null,
        allyTeam: valid.map((sid, idx) =>
          instantiateTagPokemon(sid, clamp(refLv + (idx === 0 ? 1 : 0), 5, 96), {
            uidPrefix: 'ally',
            isAce: idx === 0,
          }),
        ),
      };
    }
  }

  // Tier 1A: Structured DIY / DLC Character in diyRegistry
  const diyChar = diyRegistry.findEnabledCharacter(cleanName);
  if (diyChar && diyChar.team.length > 0) {
    const rawAvg =
      diyChar.team.reduce((acc, m) => acc + (m.level || refLv), 0) / Math.max(1, diyChar.team.length);
    const sliced = diyChar.team.slice(0, 3);
    const allyTeam = sliced.map((tm, idx) => {
      const relOffset = clamp(Math.round((tm.level || rawAvg) - rawAvg), -3, 3);
      const scaledLv = clamp(refLv + relOffset, 5, 96);
      return instantiateTagPokemon(tm.speciesId, scaledLv, {
        uidPrefix: 'ally',
        nickname: tm.nickname,
        abilityId: tm.abilityId,
        itemId: tm.itemId,
        moves: tm.moves,
        shiny: tm.shiny,
        isAce: Boolean(tm.isPartner || idx === 0),
      });
    });
    return {
      allyName: diyChar.name,
      allyTitle: opts?.overrideTitle || diyChar.title || '同行训练家',
      allyAura: diyChar.aura || null,
      allyTeam,
    };
  }

  // Tier 1B: Lore-parsed DLC / Custom Worldbook Character (e.g. `【DLC角色】天宫心` with 波皇子“波洽喵”, 暴鲤龙“大和”, 美纳斯!)
  const loreBucket = findMatchingLoreTextsForCharacter(cleanName);
  const allLoreTexts = [
    ...(diyChar?.loreContent ? [diyChar.loreContent] : []),
    ...loreBucket.texts,
  ];
  for (const lore of allLoreTexts) {
    const parsedMons = extractCharacterMonsFromLore(lore);
    if (parsedMons.length > 0) {
      const picked = parsedMons.slice(0, 3);
      const knownLvs = picked.map(m => m.rawLevel).filter((n): n is number => typeof n === 'number');
      const loreAvg =
        knownLvs.length > 0 ? knownLvs.reduce((a, b) => a + b, 0) / knownLvs.length : refLv;
      const allyTeam = picked.map((pm, idx) => {
        const relOffset = pm.rawLevel !== undefined ? clamp(Math.round(pm.rawLevel - loreAvg), -2, 2) : idx === 0 ? 1 : 0;
        const scaledLv = clamp(refLv + relOffset, 5, 96);
        return instantiateTagPokemon(pm.speciesId, scaledLv, {
          uidPrefix: 'ally',
          nickname: pm.nickname,
          isAce: idx === 0,
          ballId: idx === 0 ? 'luxuryball' : 'pokeball',
        });
      });
      return {
        allyName: diyChar?.name || cleanName,
        allyTitle: opts?.overrideTitle || diyChar?.title || loreBucket.title || '同行伙伴训练家',
        allyAura: diyChar?.aura || null,
        allyTeam,
      };
    }
  }

  // Tier 2: Official 178-Trainer Canonical Roster (Gym Leaders, E4, Champions, Rivals, Frontier Brains, Admins)
  const official = findOfficialTrainerProfile(cleanName);
  if (official) {
    const built = buildOfficialTrainerBattleSetup(official, {
      playerCommandLevel: cmdLv,
      playerBaseLevel: refLv,
      playerParty: party,
      playerPartyLevel: refLv,
      fullPower: refLv >= 55,
    });
    // Pick up to 3 signature Pokémon (lead with their signature Ace or keep Ace + 2 core mons, scaled near player's level)
    const full = built.opponentTeam;
    const picked = full.length <= 3 ? full : [full[full.length - 1], ...full.slice(0, 2)];
    const allyTeam = picked.map((mon, idx) => {
      const scaledLv = clamp(refLv + (idx === 0 ? 2 : 0), 6, 98);
      return {
        ...mon,
        uid: `ally_${crypto.randomBytes(4).toString('hex')}`,
        level: scaledLv,
        moves: buildSmartMovesForSpecies(mon.speciesId, scaledLv, mon.moves),
      };
    });
    return {
      allyName: official.name,
      allyTitle: opts?.overrideTitle || official.title || '联盟知名训练家',
      allyAura: built.opponentAura,
      allyTeam,
    };
  }

  // Tier 3: Saved Dynamic Rival in `save.state.rivals`
  const matchedRival = save?.state.rivals?.find(
    r => r.name === cleanName || cleanName.includes(r.name),
  );
  if (matchedRival) {
    const rankOrder: Record<string, number> = { C: 1, B: 2, A: 3, S: 4 };
    let highestRank: AuraRank = 'C';
    for (const a of save?.state.trainer.auras || []) {
      if ((rankOrder[a.rank] || 1) > (rankOrder[highestRank] || 1)) highestRank = a.rank;
    }
    const builtRival = buildDynamicRivalBattleSetup(matchedRival, {
      playerParty: party,
      playerHighestAuraRank: highestRank,
    });
    const full = builtRival.opponentTeam;
    const picked = full.length <= 3 ? full : [full[full.length - 1], ...full.slice(0, 2)];
    return {
      allyName: matchedRival.name,
      allyTitle: opts?.overrideTitle || matchedRival.title || '宿命劲敌搭档',
      allyAura: builtRival.opponentAura,
      allyTeam: picked.map(mon => ({
        ...mon,
        uid: `ally_${crypto.randomBytes(4).toString('hex')}`,
      })),
    };
  }

  // Tier 4: Original Relationship / Story NPC fallback
  const relNote = save?.state.relationships?.[cleanName]?.note || '';
  const typeMatch = TYPE_HINT_POOLS.find(t => t.re.test(`${cleanName} ${relNote}`));
  const candidatePool = typeMatch
    ? refLv >= 28
      ? typeMatch.midLate
      : typeMatch.early
    : refLv >= 28
      ? GENERIC_ALLY_POOLS.midLate
      : GENERIC_ALLY_POOLS.early;

  const seed = deterministicHash(cleanName);
  const teamCount = refLv >= 22 ? 3 : 2;
  const pickedSpecies: string[] = [];
  for (let i = 0; i < candidatePool.length && pickedSpecies.length < teamCount; i++) {
    const spId = candidatePool[(seed + i) % candidatePool.length];
    if (!pickedSpecies.includes(spId)) pickedSpecies.push(spId);
  }

  return {
    allyName: cleanName,
    allyTitle: opts?.overrideTitle || '同行搭档训练家',
    allyAura: BUILTIN_AURAS[0] || null,
    allyTeam: pickedSpecies.map((sid, idx) =>
      instantiateTagPokemon(sid, clamp(refLv + (idx === 0 ? 1 : -1), 5, 95), {
        uidPrefix: 'ally',
        isAce: idx === 0,
      }),
    ),
  };
}
