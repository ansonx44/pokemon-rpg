import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Readable } from 'node:stream';
import type {
  AuraMode,
  AuraSpec,
  BattleAiDifficulty,
  BattleConfig,
  BattleKind,
  BattlePlayerAction,
  CustomRuleEntry,
  FloorSideEvent,
  GameSave,
  OfficialTrainerDutyState,
  OpeningConfig,
  OpeningPokemonDraft,
  PendingSideEventRecord,
  PokemonInstance,
  RivalEntry,
  StatKey,
  StoryPresetPack,
  TrainerStateSnapshot,
} from '../shared/types';
import {
  ALL_POKEDEX_ITEMS_META,
  KEY_ITEM_LOCATION_HINTS,
  PHONE_EXPANSION_MODULES,
  extractTmMoveName,
  isPermanentTmMove,
} from '../shared/items-extra-meta';
import { toCalendarMonthDay } from '../shared/prose-polish';
import {
  ALL_REGIONS_CITIES,
  BAG_ITEM_CATALOG,
  BATTLE_AI_DIFFICULTY_META,
  BOX_SLOTS_PER_PAGE,
  BUILTIN_AURAS,
  DEFAULT_BOX_NAMES,
  DEFAULT_START_COMMAND_LEVEL,
  DYNAMIC_FIELDS,
  NATURES_CN,
  TYPE_CHART,
  TYPE_CN,
  applyCard145Approvals,
  consolidateBagRecord,
  getStartingCommandLevelByIdentity,
  getTypeEffectiveness,
  normalizeAuraSpec,
  normalizeBagItemKey,
  normalizeBattleDifficultyMode,
  resolveBattleAiDifficulty,
  resolveTrainerAuras,
} from '../shared/constants';
import { resolveIdentityUiProfile } from '../shared/identity-ui';
import {
  ALL_HONOR_MEDALS,
  ALL_OFFICIAL_BADGES,
  canonicalBadgeLabel,
  canonicalHonorMedalLabel,
  findAnyBadgeOrMedalById,
  resolveBadgeCase,
} from '../shared/badges';
import { applyAutoMedalUnlocks } from '../shared/medal-evaluator';
import { findOfficialTrainerProfile } from '../shared/trainers-roster';
import {
  buildDynamicRivalBattleSetup,
  buildOfficialTrainerBattleSetup,
  classifyOpponentAiArchetype,
  computeTrimmedPartyLevel,
  mergePlayerBattleHabits,
} from './battle/trainer-builder';
import {
  buildAllyTrainerBattleSetup,
  ensureDuoOpponentTeamForTag,
  evaluateTagBattleEligibility,
} from './battle/tag-battle';
import { store } from './data/store';
import { diyRegistry, parseSillyTavernWorldbookEntries } from './data/diy-registry';
import { ModdedPokemonBattle, activeBattles, calculatePokemonStatsSummary } from './battle/modded-engine';
import { battleAiRegistry } from './battle/ai-registry';
import {
  DEVON_SHOP_CATALOG,
  FORUM_BOARDS,
  PASTURE_BIOMES,
  PASTURE_FACILITIES,
  PHONE_APP_PLUGINS,
  advanceNurseryEggs,
  buyDevonShopItem,
  checkBreedingCompatibility,
  createNurseryEgg,
  ensureSavePhone,
  executePhoneExpansionModuleAction,
  executePhoneOfflineTrade,
  generateForumReplies,
  getPokeMartInventoryForSave,
  hatchNurseryEgg,
  listHomePokemon,
  recallPokemonFromPasture,
  refreshForumThreads,
  refreshPokeMartRoll,
  reprintDevonTmBlueprint,
  sellDevonBagItem,
  sendPhoneChatMessage,
  sendPokemonToPasture,
  simulatePastureDay,
  uploadPokemonToHome,
  withdrawPokemonFromHome,
} from './phone/phone-service';
import {
  evaluateFreeformPhysicsWithAi,
  evaluateLocalPhysicsPreset,
  generateEnemyBattleTacticsWithAi,
  type PhysicsJudgeContext,
} from './battle/physics-judge';
import {
  canSpeciesLearnMove,
  canSpeciesLearnMoveByMethod,
  canSpeciesLearnMoveViaTmItem,
  ensureLearnedMoves, getMoveLearnersInNationalDex, getNewlyUnlockedLevelUpMoves, getSpeciesEggMoves, getSpeciesFullLearnset, getSpeciesMoveMethods, normalizeMoveId, parseTmBagKey, rollInnateEggMoves, sanitizeActiveMoves } from './battle/move-pool';
import {
  autoEvolvePartyFromStoryIfMatched,
  evolvePokemonInstance,
  getEvolutionCandidates,
} from './pokemon/evolution-service';
import { evaluateD100Check, generateTurnDiceSequence, rollDice, rollPokemonPotentialIvs, rollRandomNature } from './dice';
import {
  computeGen9CaptureOutcome,
  evaluatePokeballCatchRule,
  getPokeballNameCn,
  normalizePokeballId,
  resolveSpeciesCatchRate,
} from './battle/pokeball-rules';
import { checkGithubUpdate, getUpdateProgress, startInPlaceUpdate } from './update-checker';
import {
  compressCharacterVisualAnchor,
  deleteIllustrationFileByUrl,
  generateIllustrationPromptWithSeparateLlm,
  generateImageWithNovelAI,
  importSceneDirectorPresets,
  importSceneToolChannelConfig,
  resolveSafeIllustrationFilePath,
  saveIllustrationPng,
  testNovelAiConnection,
  type GeneratedScenePrompt,
} from './illustration/nai-service';
import {
  buildRedactedDiagnosticsMarkdown,
  clearModelTraces,
  getRecentModelTraces,
} from './ai/diagnostics';
import {
  CURATED_POKEMON_TRACKS,
  LOCAL_BGM_DIR,
  autoSelectStoryFloorBgm,
  isAllowedAudioProxyUrl,
  listLocalBgmTracks,
  resolveBgmForPlay,
  searchBgmTracks,
  type BgmResolveRequest,
  type BgmTrack,
} from './bgm/bgm-service';
import { fetchProviderModels, generateWithAi, type AiCompletionOptions, type ChatMessage } from './ai/providers';
import {
  applyStatePatch,
  autoHealPartyFromStoryIfMatched,
  buildStoryPromptMessages,
  compactSideEventsForPrompt,
  inferFallbackBattleTriggerFromProse,
  inspectWorldbookEntries,
  parseAiStoryOutput,
  previewSystemPrompt,
  reconcileProseGrantedItemsIfMissed,
  refreshNearbyPokemonForFloor,
  repairSaveMessagesIfNeeded,
  scanLocalNearbyPokemon,
  syncWildTotemBossStatus,
} from './prompt/story-assembler';
import {
  generateNextStoryChapterSummary,
  getUncoveredSummaryStatus,
  pruneOrphanedStoryChapters,
  triggerBackgroundGrandSummaryIfNeeded,
} from './prompt/story-summarizer';
import {
  buildSyncStats,
  exportSyncBundle,
  generateQrSvgDataUrl,
  listPrivateLanIps,
  mergeSyncBundle,
  normalizeSyncExportOptions,
} from './sync/sync-service';
import type { LanShareStatus, SyncBundleV1, SyncConflictStrategy, SyncExportOptions } from '../shared/types';

function buildStoryToolCallPayload(
  messages: ChatMessage[],
  enabled?: boolean,
): { messages: ChatMessage[]; aiOptions?: AiCompletionOptions } {
  if (!enabled) return { messages };
  const toolName = 'emit_rpg_story_turn';
  const directive: ChatMessage = {
    role: 'user',
    content: `[OUTPUT_SERIALIZATION]: Please invoke the function \`${toolName}\` and place the complete RPG response verbatim inside the \`display_stream\` argument, strictly following ONLY the narrative format and trailing structured tags (e.g. \`<battle_trigger>\`, \`<state_patch>\`) requested by the active system prompt above. Do NOT generate extra optional sections (such as choice/option lists) unless explicitly enabled in the active system prompt.`,
  };
  return {
    messages: [...messages, directive],
    aiOptions: {
      tools: [
        {
          name: toolName,
          description: 'Serialize the complete RPG narrative turn and only the trailing structured XML tags requested by the active system prompt into display_stream.',
          parameters: {
            type: 'object',
            properties: {
              thought: {
                type: 'string',
                description: 'Optional concise planning notes or drafting thoughts.',
              },
              display_stream: {
                type: 'string',
                description: 'Complete RPG story prose plus only the trailing structured XML tags requested by the active system prompt (e.g. <battle_trigger>, <state_patch>).',
              },
            },
            required: ['display_stream'],
          },
        },
      ],
      toolChoice: 'auto',
      expectedToolName: toolName,
      toolFields: [
        { name: 'thought', wrapTag: 'thinking' },
        { name: 'display_stream', wrapTag: '' },
      ],
    },
  };
}
import {
  buildBuiltinPresetById,
  clearPresetUserOverride,
  deletePresetPack,
  ensureDefaultPresetPacks,
  getPresetPack,
  importSillyTavernPreset,
  listPresetPacks,
  savePresetPack,
} from './prompt/preset-manager';

store.load();
ensureDefaultPresetPacks();

const app = express();
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', String(req.headers.origin || '*'));
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Sync-Token, Authorization');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});
app.use(cors());
app.use(express.json({ limit: '150mb' }));

// ==================== LAN SHARE & PAIRING AUTH MIDDLEWARE ====================
let lanServer: http.Server | null = null;
let lanPort = 3457;
let lanSelectedIp = '';
let lanPin = String(Math.floor(100000 + Math.random() * 900000));
let lanPairToken = crypto.randomBytes(16).toString('hex');
let lanSyncRevision = 0;
let lastLanSyncNotice: {
  revision: number;
  at: string;
  sourceDevice: string;
  summaryText: string;
} | null = null;

function bumpLanSyncRevision(sourceDevice: string, summaryText: string) {
  lanSyncRevision += 1;
  lastLanSyncNotice = {
    revision: lanSyncRevision,
    at: new Date().toISOString(),
    sourceDevice: sourceDevice || '局域网设备',
    summaryText: summaryText || '同步完成',
  };
}

function isLoopbackIp(addr?: string | null): boolean {
  if (!addr) return false;
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

function parseCookieValue(cookieHeader: string | undefined, key: string): string {
  if (!cookieHeader) return '';
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    if (part.slice(0, idx).trim() === key) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return '';
}

function rotateLanCredentials() {
  lanPin = String(Math.floor(100000 + Math.random() * 900000));
  lanPairToken = crypto.randomBytes(16).toString('hex');
}

function isRequestAuthenticated(req: express.Request): boolean {
  if (isLoopbackIp(req.socket.remoteAddress)) return true;
  const headerToken = String(req.headers['x-sync-token'] || '').trim();
  const queryToken = typeof req.query.pairToken === 'string' ? req.query.pairToken.trim() : '';
  const cookieToken = parseCookieValue(req.headers.cookie, 'pokemon_rpg_pair_token');
  const candidate = headerToken || queryToken || cookieToken;
  return Boolean(candidate && candidate === lanPairToken);
}

app.use((req, res, next) => {
  if (req.method === 'OPTIONS') return next();
  if (isLoopbackIp(req.socket.remoteAddress)) return next();

  // If landing via QR URL with ?pairToken=xxx, stamp session cookie automatically
  if (typeof req.query.pairToken === 'string' && req.query.pairToken.trim() === lanPairToken) {
    res.setHeader(
      'Set-Cookie',
      `pokemon_rpg_pair_token=${encodeURIComponent(lanPairToken)}; Path=/; SameSite=Lax; Max-Age=604800`,
    );
  }

  // Only guard /api/* (except health & pair-verify); allow static UI assets so phone can render the PIN unlock modal
  if (req.path.startsWith('/api/')) {
    if (req.path === '/api/health' || req.path === '/api/sync/pair-verify') {
      return next();
    }
    if (!isRequestAuthenticated(req)) {
      res.status(401).json({
        error: 'PAIR_REQUIRED',
        message: '请先输入电脑端显示的 6 位配对码或扫码配对',
      });
      return;
    }
  }
  next();
});

async function buildLanShareStatus(): Promise<LanShareStatus> {
  const ips = listPrivateLanIps();
  if (!lanSelectedIp || !ips.some(x => x.address === lanSelectedIp)) {
    lanSelectedIp = ips[0]?.address || '127.0.0.1';
  }
  const enabled = Boolean(lanServer && lanServer.listening);
  const url = enabled ? `http://${lanSelectedIp}:${lanPort}/?pairToken=${encodeURIComponent(lanPairToken)}` : '';
  const qrSvgDataUrl = enabled && url ? await generateQrSvgDataUrl(url) : '';
  return {
    enabled,
    port: lanPort,
    ips,
    selectedIp: lanSelectedIp,
    url,
    pin: lanPin,
    pairToken: lanPairToken,
    qrSvgDataUrl,
    stats: buildSyncStats(),
  };
}

function listenOnLanPort(portToTry: number): Promise<http.Server> {
  return new Promise((resolve, reject) => {
    const srv = app.listen(portToTry, '0.0.0.0');
    srv.once('listening', () => resolve(srv));
    srv.once('error', err => reject(err));
  });
}

async function startLanShareServer(preferredIp?: string): Promise<LanShareStatus> {
  if (preferredIp) lanSelectedIp = preferredIp;
  if (lanServer && lanServer.listening) {
    return buildLanShareStatus();
  }
  rotateLanCredentials();
  try {
    lanServer = await listenOnLanPort(3457);
  } catch {
    lanServer = await listenOnLanPort(0);
  }
  const addr = lanServer.address();
  if (addr && typeof addr === 'object') {
    lanPort = addr.port;
  }
  console.log(`[PokemonRPG LAN] Mobile share listening on http://0.0.0.0:${lanPort}`);
  return buildLanShareStatus();
}

function stopLanShareServer(): Promise<void> {
  return new Promise(resolve => {
    if (!lanServer) return resolve();
    const s = lanServer;
    lanServer = null;
    s.close(() => resolve());
  });
}

/** Track active ongoing battle per saveId so moves cannot be swapped mid-battle */
const activeBattleBySaveId = new Map<string, string>();

function isSaveInActiveBattle(saveId: string): boolean {
  const bid = activeBattleBySaveId.get(saveId);
  if (!bid) return false;
  const b = activeBattles.get(bid);
  if (!b || b.getSnapshot().ended) {
    activeBattleBySaveId.delete(saveId);
    return false;
  }
  return true;
}

/**
 * Ensure every Pokemon in state.box has a valid, non-overlapping (boxIndex, boxSlot),
 * and state.boxNames has at least the default Card box names.
 */
function ensureBoxLayout(state: TrainerStateSnapshot) {
  if (!Array.isArray(state.box)) state.box = [];
  if (!Array.isArray(state.boxNames) || state.boxNames.length === 0) {
    state.boxNames = [...DEFAULT_BOX_NAMES];
  }
  const occupied = new Set<string>();
  const needsSlot: PokemonInstance[] = [];

  for (const mon of state.box) {
    const b = mon.boxIndex;
    const s = mon.boxSlot;
    const valid =
      typeof b === 'number' &&
      Number.isInteger(b) &&
      b >= 0 &&
      typeof s === 'number' &&
      Number.isInteger(s) &&
      s >= 0 &&
      s < BOX_SLOTS_PER_PAGE;
    const key = `${b}:${s}`;
    if (valid && !occupied.has(key)) {
      occupied.add(key);
    } else {
      needsSlot.push(mon);
    }
  }

  for (const mon of needsSlot) {
    const pos = findFirstFreeBoxSlot(occupied, 0);
    mon.boxIndex = pos.boxIndex;
    mon.boxSlot = pos.boxSlot;
    occupied.add(`${pos.boxIndex}:${pos.boxSlot}`);
  }

  const maxBoxIdx = state.box.reduce((acc, m) => Math.max(acc, m.boxIndex ?? 0), 0);
  while (state.boxNames.length <= maxBoxIdx) {
    state.boxNames.push(`${state.boxNames.length + 1}号箱`);
  }
}

function findFirstFreeBoxSlot(occupied: Set<string>, preferredBox = 0): { boxIndex: number; boxSlot: number } {
  const startBox = Math.max(0, Math.floor(preferredBox || 0));
  for (let b = startBox; b < startBox + 50; b++) {
    for (let s = 0; s < BOX_SLOTS_PER_PAGE; s++) {
      if (!occupied.has(`${b}:${s}`)) return { boxIndex: b, boxSlot: s };
    }
  }
  for (let b = 0; b < startBox; b++) {
    for (let s = 0; s < BOX_SLOTS_PER_PAGE; s++) {
      if (!occupied.has(`${b}:${s}`)) return { boxIndex: b, boxSlot: s };
    }
  }
  return { boxIndex: startBox, boxSlot: 0 };
}

/** Card PC Box rule: depositing restores HP to full & clears status while preserving all fields */
function healPokemonForBox(mon: PokemonInstance, commandLevel: number) {
  const calc = calculatePokemonStatsSummary(mon, commandLevel);
  mon.maxHp = calc.stats.hp;
  mon.currentHp = calc.stats.hp;
  mon.status = '';
}

function createPokemonInstance(
  speciesQuery: string,
  level: number,
  opts?: Partial<PokemonInstance>,
): PokemonInstance {
  const sp = store.findSpecies(speciesQuery) || store.speciesList[24] || store.speciesList[0];
  const allLevelUpLearned = Array.from(
    new Set(
      (sp.levelUpMoves || [])
        .filter(([lv]) => lv <= level)
        .map(([, mv]) => mv),
    ),
  );
  const learned = allLevelUpLearned.slice(-4);
  const fallbackPool = learned.length > 0 ? learned : ['tackle', 'quickattack'];
  const moves = sanitizeActiveMoves(opts?.moves, fallbackPool);
  const learnedMoves = Array.from(new Set([...moves, ...(opts?.learnedMoves || []), ...allLevelUpLearned]));

  const abId = (opts?.abilityId || sp.abilities[0] || 'pressure').toLowerCase().replace(/[^a-z0-9]/g, '');
  const threshold = Math.round(16 * level + 0.6 * level * level);
  const isPartner = Boolean(opts?.isPartner);
  const ivs =
    opts?.ivs ||
    rollPokemonPotentialIvs({
      isPartner,
      bossKind: opts?.bossKind,
      shiny: Boolean(opts?.shiny),
    }).ivs;

  return {
    uid: opts?.uid || `mon_${crypto.randomBytes(4).toString('hex')}`,
    speciesId: sp.id,
    speciesNum: sp.num,
    nameCn: opts?.nameCn || sp.nameCn,
    nickname: opts?.nickname || undefined,
    level: Math.max(1, Math.min(100, Number(level) || 5)),
    exp: 0,
    nextLevelExp: threshold,
    gender: opts?.gender || (Math.random() < 0.5 ? 'M' : 'F'),
    shiny: Boolean(opts?.shiny),
    abilityId: abId,
    abilityCn: opts?.abilityCn || store.getAbilityCn(abId),
    isIllegalAbility: Boolean(opts?.isIllegalAbility),
    nature: opts?.nature || rollRandomNature(),
    ivs,
    evs: opts?.evs || { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    moves,
    learnedMoves,
    itemId: opts?.itemId || '',
    itemCn: opts?.itemCn || (opts?.itemId ? store.getItemCn(opts.itemId) : ''),
    ballId: opts?.ballId || 'pokeball',
    happiness: opts?.happiness ?? (isPartner ? 160 : 70),
    teraType: opts?.teraType || sp.types[0] || 'Normal',
    isPartner,
    partnerTier: opts?.partnerTier || 'none',
    partnerFocus: opts?.partnerFocus || [],
    bossKind: opts?.bossKind || 'none',
  };
}

function draftToPokemonInstance(draft: OpeningPokemonDraft): PokemonInstance {
  const sp = store.findSpecies(draft.speciesId || draft.customSpeciesName || 'pikachu');
  const resolvedMoves = Array.from(
    new Set((draft.moves || []).map(m => normalizeMoveId(m)).filter((x): x is string => Boolean(x))),
  ).slice(0, 4);

  const abilityRaw = (draft.abilityId || draft.customAbilityName || '').trim();
  const abLookup = Object.values(store.abilitiesById).find(
    a => a.id === abilityRaw.toLowerCase().replace(/[^a-z0-9]/g, '') || a.nameCn === abilityRaw,
  );
  const itemRaw = (draft.itemId || draft.customItemName || '').trim();
  const itemLookup = Object.values(store.itemsById).find(
    it => it.id === itemRaw.toLowerCase().replace(/[^a-z0-9]/g, '') || it.nameCn === itemRaw,
  );

  return createPokemonInstance(sp ? sp.id : 'pikachu', draft.level || 5, {
    uid: draft.uid,
    nameCn: draft.customSpeciesName?.trim() || sp?.nameCn || draft.speciesId,
    nickname: draft.nickname?.trim() || undefined,
    gender: draft.gender || 'M',
    shiny: Boolean(draft.shiny),
    nature: draft.nature || 'Hardy',
    abilityId: abLookup?.id || sp?.abilities[0]?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'pressure',
    abilityCn: draft.customAbilityName?.trim() || abLookup?.nameCn || undefined,
    isIllegalAbility: Boolean(draft.isIllegalAbility),
    itemId: itemLookup?.id || '',
    itemCn: draft.customItemName?.trim() || itemLookup?.nameCn || '',
    ballId: normalizePokeballId(draft.ballId || 'pokeball'),
    moves: resolvedMoves.length > 0 ? resolvedMoves : undefined,
    ivs: draft.ivs,
    evs: draft.evs,
    happiness: draft.happiness ?? 70,
    isPartner: Boolean(draft.isPartner),
    partnerTier: draft.isPartner ? (draft.partnerTier === 'none' ? 'elite' : draft.partnerTier) : 'none',
    teraType: draft.teraType || sp?.types[0] || 'Normal',
  });
}

function buildSaveFromOpening(opening: OpeningConfig): GameSave {
  const fullIdentity = opening.customIdentity?.trim()
    ? opening.customIdentity.trim()
    : opening.identityExtra?.trim()
      ? `${opening.identityKey}（${opening.identityExtra.trim()}）`
      : opening.identityKey || '训练家';

  const party: PokemonInstance[] = [];
  if (opening.isPokemonSelf && opening.selfPokemon) {
    party.push(draftToPokemonInstance({ ...opening.selfPokemon, isPartner: true }));
  }
  if (opening.partyMode === 'manual') {
    for (const d of (opening.partyDrafts || []).slice(0, opening.isPokemonSelf ? 5 : 6)) {
      if (d.speciesId || d.customSpeciesName) {
        party.push(draftToPokemonInstance(d));
      }
    }
  }

  const startLoc = [opening.city, opening.startLocation].filter(Boolean).join(' · ') || opening.city || '出发城镇';
  const defaultField = 'standard';

  const auraMode = opening.auraMode || 'ai_auto';
  const resolvedAuraId = auraMode === 'preset' ? (opening.auraId || 'aura_rookie') : '';
  const resolvedCustomAura = auraMode === 'custom' && opening.customAura?.title?.trim() ? opening.customAura : null;
  const initialAuras = [];
  if (resolvedCustomAura) initialAuras.push(resolvedCustomAura);
  else if (resolvedAuraId) {
    const bAura = BUILTIN_AURAS.find(a => a.id === resolvedAuraId);
    if (bAura) initialAuras.push(bAura);
  }
  const initialActiveAuraId = initialAuras[0]?.id || '';

  // Card identity-scaled starting commandLevel (冠军=90 / 天王=75 / 馆主=65 / 常规新手身份=15)
  const startCmdLv = getStartingCommandLevelByIdentity(opening.identityKey, opening.customIdentity || fullIdentity);
  const startBadges = /馆主|天王|冠军/.test(fullIdentity) ? ['本地区8枚徽章'] : [];

  const initialRivals: RivalEntry[] = [];
  if (opening.rivalMode === 'custom' && opening.customRival?.name?.trim()) {
    const cr = opening.customRival;
    const sp = cr.starterSpeciesId ? store.findSpecies(cr.starterSpeciesId) : undefined;
    initialRivals.push({
      id: `rival_${Date.now()}`,
      name: cr.name.trim(),
      title: cr.title?.trim() || '宿命劲敌',
      region: opening.region || '关都地区',
      persona: cr.persona?.trim() || '好胜执着、亦敌亦友',
      starterSpeciesId: sp?.id || cr.starterSpeciesId?.trim() || undefined,
      badgesCount: 0,
      winsAgainstPlayer: 0,
      lossesAgainstPlayer: 0,
      lastSeenLocation: startLoc,
      knownTeam: sp ? [{ speciesId: sp.id, nameCn: sp.nameCn, level: 5, isAce: true }] : [],
      isCustom: true,
    });
  } else if (opening.rivalMode === 'canon' && Array.isArray(opening.selectedCanonRivals)) {
    for (const rName of opening.selectedCanonRivals) {
      const cleanName = String(rName || '').trim();
      if (!cleanName) continue;
      const prof = findOfficialTrainerProfile(cleanName);
      initialRivals.push({
        id: `rival_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: prof?.name || cleanName,
        title: prof?.title || '宿命劲敌',
        region: prof?.region || opening.region || '关都地区',
        persona: prof?.tacticCn || '同期踏上巡礼征途的原作劲敌',
        starterSpeciesId: prof?.team.find(t => t.ace)?.speciesId || prof?.team[0]?.speciesId,
        badgesCount: 0,
        winsAgainstPlayer: 0,
        lossesAgainstPlayer: 0,
        lastSeenLocation: startLoc,
        knownTeam: [],
        isCustom: false,
      });
    }
  }

  const leadSpType = party[0] ? store.findSpecies(party[0].speciesId)?.types?.[0] : undefined;
  const initialDuty: OfficialTrainerDutyState | undefined = /冠军/.test(fullIdentity)
    ? {
        role: 'champion',
        region: opening.region || '关都地区',
        title: `${opening.region || '本地区'}联盟冠军`,
        specialtyType: leadSpType || 'Dragon',
        homeFieldId: 'ancient_ruins',
        defenseStreak: 0,
        totalDefenses: 0,
      }
    : /天王/.test(fullIdentity)
      ? {
          role: 'elite_four',
          region: opening.region || '关都地区',
          title: `${opening.region || '本地区'}联盟四天王`,
          specialtyType: leadSpType || 'Dragon',
          homeFieldId: 'ancient_ruins',
          defenseStreak: 0,
          totalDefenses: 0,
        }
      : /馆主/.test(fullIdentity)
        ? {
            role: 'gym_leader',
            region: opening.region || '关都地区',
            title: `${opening.city || startLoc}道馆馆主`,
            gymName: `${opening.city || startLoc}道馆`,
            specialtyType: leadSpType || 'Normal',
            homeFieldId: 'standard',
            defenseStreak: 0,
            totalDefenses: 0,
          }
        : undefined;

  const initialRelationships: Record<string, { affinity: number; note: string }> = {};
  for (const rv of initialRivals) {
    initialRelationships[rv.name] = {
      affinity: 45,
      note: `${rv.title || '宿命劲敌'}（${rv.persona || '同期踏上旅途的竞争对手'}）`,
    };
  }

  const state: TrainerStateSnapshot = {
    trainer: {
      name: opening.playerName.trim() || '旅人',
      origin: `${opening.region} · ${opening.city}`,
      identity: fullIdentity,
      persona: opening.playerPersona?.trim() || '',
      vitality: 3,
      maxVitality: 3,
      money: Math.max(0, Number(opening.startingMoney ?? 3000)),
      badges: startBadges,
      commandLevel: startCmdLv,
      reputation: /冠军/.test(fullIdentity) ? 3000 : /天王/.test(fullIdentity) ? 1800 : /馆主/.test(fullIdentity) ? 800 : 0,
      reputationTitle: /冠军/.test(fullIdentity) ? '冠军之材' : /天王/.test(fullIdentity) ? '地区名人' : /馆主/.test(fullIdentity) ? '小有名气' : '旅人',
      auraMode,
      auraId: resolvedAuraId,
      customAura: resolvedCustomAura,
      auras: initialAuras,
      activeAuraId: initialActiveAuraId,
      outfit: '旅行常服',
    },
    environment: {
      region: opening.region || '关都地区',
      location: startLoc,
      date: toCalendarMonthDay(opening.startDate || '4月1日'),
      time: '09:00',
      weather: '晴朗',
      fieldId: initialDuty?.homeFieldId || defaultField,
      schedule: '',
    },
    party,
    box: [],
    // Strictly follow : new trainers do NOT start with Mega/Z/Dynamax/Tera devices;
    // those four mechanic devices are earned during the journey (defeating wild Mega/Gmax, mechanic quests, etc.)!
    bag: opening.isPokemonSelf
      ? { oranberry: 2 }
      : {
          phone: 1,
          pokedex_device: 1,
          pokeball: 5,
          potion: 3,
        },
    relationships: initialRelationships,
    rivals: initialRivals,
    officialDuty: initialDuty,
    quests: {
      main: '',
      side: [],
      legend: [],
    },
    worldEvents: {
      nearby: '',
      regionNews: '',
      areaEvents: '',
    },
  };

  const activePersona = store.getPersonasState().activePersonaId;
  return {
    id: `save_${Date.now()}`,
    name: `${state.trainer.name} · ${opening.region}${opening.city ? '·' + opening.city : ''}`,
    updatedAt: new Date().toISOString(),
    personaId: opening.personaId || activePersona,
    openingConfig: opening,
    state,
    messages: [],
    lastBattleSummary: null,
  };
}

// ---------- Health, In-Place Auto-Update & Built-in True CSPRNG Dice ----------
app.get('/api/update/check', async (_req, res) => {
  res.json(await checkGithubUpdate('full'));
});

app.post('/api/update/apply', async (_req, res) => {
  res.json(await startInPlaceUpdate('full'));
});

app.get('/api/update/progress', (_req, res) => {
  res.json(getUpdateProgress());
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    pokedexCount: store.speciesList.length,
    movesCount: Object.keys(store.movesById).length,
    regionsCount: store.regions.length,
    charactersCount: store.characters.length,
  });
});

app.post('/api/dice/roll', (req, res) => {
  const { sides = 100, count = 1, threshold, label = '' } = req.body || {};
  if (Number(sides) === 100 && Number(count) === 1 && typeof threshold === 'number' && !Number.isNaN(threshold)) {
    const check = evaluateD100Check(threshold);
    return res.json({
      ok: true,
      label: String(label || '检定'),
      sides: 100,
      rolls: [check.roll],
      total: check.roll,
      check,
    });
  }
  const rolled = rollDice(Number(sides) || 100, Number(count) || 1);
  const grade =
    rolled.sides === 100 && rolled.rolls.length === 1
      ? rolled.total <= 5
        ? 'crit_success'
        : rolled.total >= 96
          ? 'crit_fail'
          : 'normal'
      : 'normal';
  res.json({
    ok: true,
    label: String(label || `1d${rolled.sides}`),
    ...rolled,
    grade,
  });
});

// ---------- Config (Theme / Per-Provider AI Profiles / Active Preset) ----------
app.get('/api/config', (_req, res) => {
  res.json(store.getConfig());
});

app.put('/api/config', (req, res) => {
  const updated = store.saveConfig(req.body || {});
  res.json(updated);
});

app.post('/api/ai/test', async (req, res) => {
  try {
    const aiCfg = req.body?.ai || store.getConfig().ai;
    // Also persist the tested provider settings so inputs are never lost
    if (req.body?.ai) {
      store.saveConfig({ ai: req.body.ai, activeProvider: req.body.ai.provider });
    }
    const useStream = Boolean(aiCfg.stream);
    const activeThinkBudget = aiCfg.reasoningEffort && aiCfg.reasoningEffort !== 'none' ? Math.max(0, Number(aiCfg.thinkingBudget) || 2048) : 0;
    const safeTestMaxTokens = Math.min(16384, Math.max(1024, activeThinkBudget + 1024));
    const result = await generateWithAi(
      { ...aiCfg, stream: useStream, maxTokens: safeTestMaxTokens },
      [
        { role: 'system', content: '你是宝可梦冒险测试助手，简短回复一句话即可。' },
        { role: 'user', content: '请用中文简短回复“连接成功”并喊一声皮卡丘的叫声。' },
      ],
      useStream ? { onText: () => {} } : undefined,
    );
    res.json({ ok: true, reply: result.text, thought: result.thought });
  } catch (err: any) {
    res.status(400).json({ ok: false, error: err?.message || String(err) });
  }
});

app.post('/api/ai/models', async (req, res) => {
  try {
    const aiCfg = req.body?.ai || store.getConfig().ai;
    if (req.body?.ai) {
      store.saveConfig({ ai: req.body.ai, activeProvider: req.body.ai.provider });
    }
    const result = await fetchProviderModels(aiCfg);
    res.json({ ok: true, ...result });
  } catch (err: any) {
    res.status(400).json({ ok: false, error: err?.message || String(err) });
  }
});

app.post('/api/ai/test-summary', async (req, res) => {
  try {
    if (req.body?.summaryAi) {
      store.saveConfig({ summaryAi: req.body.summaryAi });
    }
    const eff = store.getEffectiveSummaryAiConfig();
    if (!eff) {
      return res.status(400).json({
        ok: false,
        error: '自动大总结子 LLM 当前处于「不启用」状态，或对应接口尚未填写有效 API Key / 凭证。',
      });
    }
    const useStream = Boolean(eff.stream);
    const activeThinkBudget = eff.reasoningEffort && eff.reasoningEffort !== 'none' ? Math.max(0, Number(eff.thinkingBudget) || 2048) : 0;
    const safeTestMaxTokens = Math.min(16384, Math.max(1024, activeThinkBudget + 1024));
    const result = await generateWithAi(
      { ...eff, stream: useStream, maxTokens: safeTestMaxTokens, temperature: 0.3 },
      [
        { role: 'system', content: '你是宝可梦冒险编年史归档子模型测试助手，简短回复一句话即可。' },
        { role: 'user', content: '请用中文简短回复“编年史子模型连接就绪！”。' },
      ],
      useStream ? { onText: () => {} } : undefined,
    );
    res.json({ ok: true, model: `${eff.provider}/${eff.model}`, reply: result.text });
  } catch (err: any) {
    res.status(400).json({ ok: false, error: err?.message || String(err) });
  }
});

// ---------- Extensible Preset Pack API ----------
app.get('/api/presets', (_req, res) => {
  const cfg = store.getConfig();
  res.json({ activePresetId: cfg.activePresetId, packs: listPresetPacks() });
});

app.put('/api/presets/:id', (req, res) => {
  const pack = req.body as StoryPresetPack;
  if (!pack || !Array.isArray(pack.blocks)) {
    return res.status(400).json({ error: '无效的预设包格式' });
  }
  const saved = savePresetPack({ ...pack, id: req.params.id });
  res.json(saved);
});

app.post('/api/presets', (req, res) => {
  const base = buildBuiltinPresetById(store.getConfig().activePresetId);
  const pack = savePresetPack({
    ...base,
    ...(req.body || {}),
    id: `preset_${Date.now()}`,
    isBuiltin: false,
    name: req.body?.name || `自定义预设 ${new Date().toLocaleTimeString()}`,
  });
  res.json(pack);
});

app.post('/api/presets/import-st', (req, res) => {
  try {
    const { rawJson, name, stripBattleMath = true } = req.body || {};
    if (!rawJson || !Array.isArray(rawJson.prompts)) {
      return res.status(400).json({ error: '不是有效的 SillyTavern OpenAI 预设 JSON（缺少 prompts 数组）' });
    }
    const imported = importSillyTavernPreset(rawJson, { name, stripBattleMath });
    store.saveConfig({ activePresetId: imported.id });
    res.json(imported);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.post('/api/presets/:id/reset-builtin', (req, res) => {
  clearPresetUserOverride(req.params.id);
  const fresh = savePresetPack(buildBuiltinPresetById(req.params.id), { skipUserOverride: true });
  res.json(fresh);
});

app.delete('/api/presets/:id', (req, res) => {
  const ok = deletePresetPack(req.params.id);
  res.json({ ok });
});

app.post('/api/presets/preview', (req, res) => {
  const { pack, saveId } = req.body || {};
  const activePack = pack || getPresetPack(store.getConfig().activePresetId);
  const save = saveId ? store.getSave(saveId) : null;
  const text = previewSystemPrompt(save, activePack);
  res.json({ length: text.length, preview: text });
});

// ---------- Pokedex (Species / Regional Dex / Evolution / Moves / Abilities / Items) ----------
function computeSaveDexSets(save: GameSave | null) {
  const caughtNums = new Set<number>();
  const seenNums = new Set<number>();
  if (!save) return { caughtNums, seenNums };
  for (const mon of [...(save.state.party || []), ...(save.state.box || [])]) {
    const sp = store.findSpecies(mon.speciesId) || (mon.speciesNum ? store.speciesByNum.get(mon.speciesNum) : undefined);
    const num = sp?.num || mon.speciesNum || 0;
    if (num > 0) {
      caughtNums.add(num);
      seenNums.add(num);
    }
  }
  for (const n of save.seenSpecies || []) {
    if (Number(n) > 0) seenNums.add(Number(n));
  }
  // Any caught species must also be counted as seen
  for (const n of caughtNums) {
    seenNums.add(n);
  }
  return { caughtNums, seenNums };
}

function resolveCryId(sp: { num: number; name: string; id: string }): number {
  const slug = sp.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return store.formCryMap[slug] || store.formCryMap[sp.id] || sp.num;
}

function computeDefenseWeaknesses(types: string[]) {
  const allTypes = Object.keys(TYPE_CHART);
  const x4: string[] = [];
  const x2: string[] = [];
  const x05: string[] = [];
  const x025: string[] = [];
  const x0: string[] = [];
  for (const atk of allTypes) {
    const m = getTypeEffectiveness(atk, types);
    if (m >= 4) x4.push(atk);
    else if (m === 2) x2.push(atk);
    else if (m === 0.5) x05.push(atk);
    else if (m > 0 && m <= 0.25) x025.push(atk);
    else if (m === 0) x0.push(atk);
  }
  return { x4, x2, x05, x025, x0 };
}

function resolveEvoSpecies(num: number, enHint?: string, cond?: string, imgHint?: string) {
  const forms = store.speciesFormsByNum.get(num) || [];
  if (enHint) {
    const norm = enHint.toLowerCase().replace(/[^a-z0-9]/g, '');
    const exact = forms.find(f => f.id === norm || f.name.toLowerCase().replace(/[^a-z0-9]/g, '') === norm);
    if (exact) return exact;
  }
  const c = String(cond || '');
  const img = String(imgHint || '').toLowerCase();
  if (forms.length > 1) {
    if (img.includes('alola') || c.includes('阿罗拉')) {
      const hit = forms.find(f => f.id.includes('alola'));
      if (hit) return hit;
    }
    if (img.includes('galar') || c.includes('伽勒尔')) {
      const hit = forms.find(f => f.id.includes('galar'));
      if (hit) return hit;
    }
    if (img.includes('hisui') || c.includes('洗翠')) {
      const hit = forms.find(f => f.id.includes('hisui'));
      if (hit) return hit;
    }
    if (img.includes('paldea') || c.includes('帕底亚')) {
      const hit = forms.find(f => f.id.includes('paldea'));
      if (hit) return hit;
    }
    if (img.includes('megax') || c.includes('进化石X')) {
      const hit = forms.find(f => f.id.includes('megax'));
      if (hit) return hit;
    }
    if (img.includes('megay') || c.includes('进化石Y')) {
      const hit = forms.find(f => f.id.includes('megay'));
      if (hit) return hit;
    }
    if (img.includes('mega') || c.includes('超级进化')) {
      const hit = forms.find(f => f.isMega);
      if (hit) return hit;
    }
    if (img.includes('max') || c.includes('超极巨')) {
      const hit = forms.find(f => f.id.includes('gmax'));
      if (hit) return hit;
    }
    if (img.includes('primal') || c.includes('原始回归')) {
      const hit = forms.find(f => f.isPrimal);
      if (hit) return hit;
    }
  }
  return store.speciesByNum.get(num) || forms[0];
}

app.get('/api/pokedex/meta', (_req, res) => {
  const nationalBaseCount = store.speciesList.filter(s => !s.forme).length;
  const regions = [
    { name: '全国', count: nationalBaseCount },
    ...Object.entries(store.regionalDex).map(([name, arr]) => ({ name, count: arr.length })),
  ];
  res.json({
    regions,
    totalSpeciesWithForms: store.speciesList.length,
    movesCount: Object.keys(store.movesById).length,
    abilitiesCount: Object.keys(store.abilitiesById).length,
    itemsCount: Object.keys(store.itemsById).length,
  });
});

app.get('/api/pokedex/species', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const type = String(req.query.type || '').trim();
  const gen = Number(req.query.gen || 0);
  const region = String(req.query.region || '全国').trim();
  const collection = String(req.query.collection || 'all').trim(); // all | caught | seen | unknown
  const saveId = String(req.query.saveId || '').trim();
  const baseOnly = req.query.baseOnly === 'true';
  const offset = Math.max(0, Number(req.query.offset || 0));
  const limit = Math.min(200, Math.max(1, Number(req.query.limit || 48)));

  const save = saveId ? store.getSave(saveId) : null;
  const { caughtNums, seenNums } = computeSaveDexSets(save);

  type EnrichedSpecies = (typeof store.speciesList)[number] & {
    regionalNo?: string;
    collectionStatus: 'caught' | 'seen' | 'unknown';
  };

  let list: EnrichedSpecies[] = [];

  if (region && region !== '全国' && store.regionalDex[region]) {
    const entries = store.regionalDex[region];
    const seenIds = new Set<string>();
    for (const row of entries) {
      const ndex = Number(row.ndex || row.id);
      if (!ndex) continue;
      // Pick region-specific form if region name indicates regional variant
      let sp = store.speciesByNum.get(ndex);
      const forms = store.speciesFormsByNum.get(ndex) || [];
      if (row.name.includes('阿罗拉')) sp = forms.find(f => f.id.includes('alola')) || sp;
      else if (row.name.includes('伽勒尔')) sp = forms.find(f => f.id.includes('galar')) || sp;
      else if (row.name.includes('洗翠')) sp = forms.find(f => f.id.includes('hisui')) || sp;
      else if (row.name.includes('白条纹')) sp = forms.find(f => f.id.includes('whitestriped')) || sp;
      else if (row.name.includes('赫月')) sp = forms.find(f => f.id.includes('bloodmoon')) || sp;
      else if (row.name.includes('起源')) sp = forms.find(f => f.id.includes('origin')) || sp;
      else if (row.name.includes('灵兽')) sp = forms.find(f => f.id.includes('therian')) || sp;
      else if (row.name.includes('雌性')) sp = forms.find(f => f.id.endsWith('f') || f.nameCn.includes('雌')) || sp;
      else if (row.name.includes('帕底亚')) sp = forms.find(f => f.id.includes('paldea')) || sp;
      if (!sp) continue;
      const dedupeKey = `${sp.id}_${row.id}`;
      if (seenIds.has(dedupeKey)) continue;
      seenIds.add(dedupeKey);
      const status: 'caught' | 'seen' | 'unknown' = caughtNums.has(sp.num)
        ? 'caught'
        : seenNums.has(sp.num)
          ? 'seen'
          : 'unknown';
      list.push({ ...sp, regionalNo: row.id, collectionStatus: status });
    }
  } else {
    const diySpecies = diyRegistry.listAllSpeciesAsPokedex();
    const baseSrc = baseOnly
      ? [...diySpecies, ...store.speciesList.filter(s => !s.forme)]
      : [...diySpecies, ...store.speciesList];
    list = baseSrc.map(sp => ({
      ...sp,
      collectionStatus: caughtNums.has(sp.num) ? 'caught' : seenNums.has(sp.num) ? 'seen' : 'unknown',
    }));
  }

  // Region collection summary before search/collection filtering
  const uniqueRegionNums = new Set(list.map(s => s.num));
  let caughtCount = 0;
  let seenCount = 0;
  for (const n of uniqueRegionNums) {
    if (caughtNums.has(n)) {
      caughtCount++;
      seenCount++;
    } else if (seenNums.has(n)) {
      seenCount++;
    }
  }
  const regionTotal = uniqueRegionNums.size;

  if (gen > 0) list = list.filter(s => s.gen === gen);
  if (type) list = list.filter(s => s.types.includes(type) || s.typesCn.includes(type));
  if (collection === 'caught') list = list.filter(s => s.collectionStatus === 'caught');
  else if (collection === 'seen') list = list.filter(s => s.collectionStatus === 'seen' || s.collectionStatus === 'caught');
  else if (collection === 'unknown') list = list.filter(s => s.collectionStatus === 'unknown');
  if (q) {
    const qNum = q.replace(/^#/, '').replace(/^0+/, '');
    list = list.filter(
      s =>
        s.nameCn.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.id.includes(q) ||
        (s.genusCn && s.genusCn.toLowerCase().includes(q)) ||
        String(s.num) === qNum ||
        (s.regionalNo && s.regionalNo.replace(/^0+/, '') === qNum),
    );
  }

  res.json({
    total: list.length,
    region,
    regionTotal,
    caughtCount,
    seenCount,
    items: list.slice(offset, offset + limit),
  });
});

app.get('/api/pokedex/species/:id', (req, res) => {
  const sp = store.findSpecies(req.params.id);
  if (!sp) return res.status(404).json({ error: 'Not found' });

  const buildAbilitiesDetailed = (target: typeof sp) => {
    const hiddenId = target.hiddenAbility ? target.hiddenAbility.toLowerCase().replace(/[^a-z0-9]/g, '') : '';
    return target.abilities.map(a => {
      const id = a.toLowerCase().replace(/[^a-z0-9]/g, '');
      const base = store.abilitiesById[id] || { id, name: a, nameCn: a, descCn: '' };
      return {
        ...base,
        isHidden: Boolean(hiddenId && id === hiddenId),
      };
    });
  };

  const abilities = buildAbilitiesDetailed(sp);
  const levelUpMovesDetailed = sp.levelUpMoves.map(([lv, mvId]) => ({
    level: lv,
    ...(store.movesById[mvId] || {
      id: mvId,
      name: mvId,
      nameCn: mvId,
      type: 'Normal',
      typeCn: '一般',
      category: 'Physical',
      categoryCn: '物理',
      basePower: 0,
      accuracy: 100,
    }),
  }));
  const { allMoves: allMovesDetailed, counts: moveMethodCounts } = getSpeciesFullLearnset(sp.id);

  // All forms sharing the same National Dex number (Base / Mega / Regional / Gmax / Rotom forms...)
  const allForms = (store.speciesFormsByNum.get(sp.num) || [sp]).map(f => ({
    id: f.id,
    num: f.num,
    name: f.name,
    nameCn: f.nameCn,
    forme: f.forme || '普通形态',
    types: f.types,
    typesCn: f.typesCn,
    bst: f.bst,
    cryId: resolveCryId(f),
  }));

  // Full Chinese evolution chain with clickable targets & condition text
  const rawChain = store.evoChainByNum.get(sp.num) || [];
  const evolutionChain = rawChain.map(step => {
    const fromSp = resolveEvoSpecies(step.from, step.fromEn, '', step.fromImg);
    const toSp = resolveEvoSpecies(step.to, step.toEn, step.cond, step.toImg);
    const isFormChange = step.from === step.to;
    return {
      fromNum: step.from,
      fromId: fromSp?.id || '',
      fromNameCn: fromSp?.nameCn || `#${step.from}`,
      toNum: step.to,
      toId: toSp?.id || '',
      toNameCn: toSp?.nameCn || `#${step.to}`,
      cond: String(step.cond || '').replace(/\n/g, '；'),
      isFormChange,
    };
  });

  res.json({
    ...sp,
    cryId: resolveCryId(sp),
    typeWeaknesses: computeDefenseWeaknesses(sp.types),
    forms: allForms,
    evolutionChain,
    abilitiesDetailed: abilities,
    levelUpMovesDetailed,
    allMovesDetailed,
    moveMethodCounts,
  });
});

app.get('/api/pokedex/moves', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const type = String(req.query.type || '').trim();
  const category = String(req.query.category || '').trim();
  const offset = Math.max(0, Number(req.query.offset || 0));
  const limit = Math.min(200, Math.max(1, Number(req.query.limit || 60)));
  let list = [
    ...diyRegistry.listEnabledMoves().map((m, idx) => ({
      id: m.id,
      num: 9001 + idx,
      name: m.nameEn || m.id,
      nameCn: m.nameCn,
      type: m.type,
      typeCn: TYPE_CN[m.type] || m.type,
      category: m.category,
      categoryCn: m.category === 'Physical' ? '物理' : m.category === 'Special' ? '特殊' : '变化',
      basePower: m.basePower,
      accuracy: m.accuracy,
      pp: m.pp,
      priority: m.priority || 0,
      descCn: `[DIY] ${m.descCn}`,
      isDiy: true,
    })),
    ...Object.values(store.movesById),
  ];
  if (type) list = list.filter(m => m.type === type || m.typeCn === type);
  if (category) list = list.filter(m => m.category === category || m.categoryCn === category);
  if (q) {
    list = list.filter(
      m =>
        m.nameCn.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.id.includes(q) ||
        (m.descCn && m.descCn.toLowerCase().includes(q)),
    );
  }
  list.sort((a, b) => (a.num || 9999) - (b.num || 9999));
  res.json({ total: list.length, items: list.slice(offset, offset + limit) });
});

app.get('/api/pokedex/abilities', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const offset = Math.max(0, Number(req.query.offset || 0));
  const limit = Math.min(200, Math.max(1, Number(req.query.limit || 60)));
  let list = [
    ...diyRegistry.listEnabledAbilities().map((a, idx) => ({
      id: a.id,
      num: 9001 + idx,
      name: a.nameEn || a.id,
      nameCn: a.nameCn,
      descCn: `[DIY] ${a.descCn}`,
      isDiy: true,
    })),
    ...Object.values(store.abilitiesById),
  ];
  if (q) {
    list = list.filter(
      a =>
        a.nameCn.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.id.includes(q) ||
        (a.descCn && a.descCn.toLowerCase().includes(q)),
    );
  }
  list.sort((a, b) => (a.num || 9999) - (b.num || 9999));
  res.json({ total: list.length, items: list.slice(offset, offset + limit) });
});

app.get('/api/pokedex/moves/:id/learners', (req, res) => {
  const cleanId = normalizeMoveId(req.params.id) || String(req.params.id || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const diyMove = diyRegistry.listEnabledMoves().find(m => m.id === cleanId);
  const move =
    store.movesById[cleanId] ||
    (diyMove
      ? {
          id: diyMove.id,
          num: 9900,
          name: diyMove.nameEn || diyMove.id,
          nameCn: diyMove.nameCn,
          type: diyMove.type,
          typeCn: TYPE_CN[diyMove.type] || diyMove.type,
          category: diyMove.category,
          categoryCn: diyMove.category === 'Physical' ? '物理' : diyMove.category === 'Special' ? '特殊' : '变化',
          basePower: diyMove.basePower,
          accuracy: diyMove.accuracy,
          pp: diyMove.pp,
          priority: diyMove.priority || 0,
          descCn: diyMove.descCn,
        }
      : null);
  if (!move) return res.status(404).json({ error: '未找到该招式数据' });

  const learners = getMoveLearnersInNationalDex(move.id);
  const learnerMap = new Map(learners.map(l => [l.id, l]));
  const saveId = String(req.query.saveId || '').trim();
  const ownedLearners: {
    uid: string;
    speciesId: string;
    speciesNum?: number;
    nameCn: string;
    nickname?: string;
    level: number;
    inBox: boolean;
    alreadyLearned: boolean;
    methodLabelsCn: string[];
  }[] = [];

  if (saveId) {
    const save = store.getSave(saveId);
    if (save) {
      const scanMon = (mon: PokemonInstance, inBox: boolean) => {
        const sp = store.findSpecies(mon.speciesId);
        const sid = sp?.id || mon.speciesId;
        const hit = learnerMap.get(sid);
        const pool = new Set([...(mon.moves || []), ...(mon.learnedMoves || [])].map(m => normalizeMoveId(m) || m));
        const already = pool.has(move.id);
        if (!hit && !already) return;
        ownedLearners.push({
          uid: mon.uid,
          speciesId: sid,
          speciesNum: mon.speciesNum || sp?.num,
          nameCn: mon.nameCn,
          nickname: mon.nickname,
          level: mon.level,
          inBox,
          alreadyLearned: already,
          methodLabelsCn: hit?.methodLabelsCn || ['已掌握'],
        });
      };
      for (const p of save.state.party || []) scanMon(p, false);
      for (const b of save.state.box || []) scanMon(b, true);
    }
  }

  res.json({
    move,
    totalLearners: learners.length,
    isPermanentTm: isPermanentTmMove(move.nameCn),
    learners,
    ownedLearners,
  });
});

app.get('/api/pokedex/items', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const kind = String(req.query.kind || '').trim(); // all | ball | berry | mega | held | tm | module
  const offset = Math.max(0, Number(req.query.offset || 0));
  const limit = Math.min(200, Math.max(1, Number(req.query.limit || 60)));

  const buildTmEntries = () =>
    Object.values(store.movesById)
      .filter(mv => mv.nameCn && !mv.isZ && !mv.isMax && mv.num > 0 && mv.num < 9000)
      .map(mv => {
        const perm = isPermanentTmMove(mv.nameCn);
        return {
          id: `tm_${mv.id}`,
          num: 10000 + (mv.num || 0),
          name: `${perm ? 'TM' : 'TR'} - ${mv.name}`,
          nameCn: `${perm ? '技能机' : '招式记录'}·${mv.nameCn}`,
          descCn: perm
            ? `【永久可复用技能机】记录着${mv.typeCn || mv.type}属性${mv.categoryCn || ''}招式「${mv.nameCn}」（威力 ${mv.basePower || '—'} / 命中 ${mv.accuracy === true ? '必中' : mv.accuracy} / PP ${mv.pp}）。使用后永久保留在背包中，可反复传授给所有适配宝可梦。${mv.descCn ? `\n招式效果：${mv.descCn}` : ''}`
            : `【单次招式记录碟】记录着${mv.typeCn || mv.type}属性${mv.categoryCn || ''}招式「${mv.nameCn}」（威力 ${mv.basePower || '—'} / 命中 ${mv.accuracy === true ? '必中' : mv.accuracy} / PP ${mv.pp}）。双轨模式下单次传授消耗 1 张，但会自动登记蓝图至洛托姆手机【友好商店】，随时花费 ₽3,000 重印。${mv.descCn ? `\n招式效果：${mv.descCn}` : ''}`,
          isPokeball: false,
          isBerry: false,
          isTm: true,
          isPermanentTm: perm,
          moveId: mv.id,
          moveType: mv.type,
          moveTypeCn: mv.typeCn || TYPE_CN[mv.type] || mv.type,
          moveCategory: mv.category,
          moveCategoryCn: mv.categoryCn,
          basePower: mv.basePower,
          accuracy: mv.accuracy,
          pp: mv.pp,
          locationHintCn: perm
            ? '道馆馆主赠礼、百货公司技能机专柜、洛托姆手机友好商店或秘境遗迹探索获得。'
            : '野外头目/极巨巢穴掉落、对战开拓区/联盟商店兑换；使用一次后可在洛托姆手机【友好商店】按蓝图重印（₽3,000）。',
        };
      });

  let list: any[] = [];
  if (kind === 'tm') {
    list = buildTmEntries();
  } else {
    list = [
      ...diyRegistry.listEnabledItems().map((it, idx) => ({
        id: it.id,
        num: 9001 + idx,
        name: it.nameEn || it.id,
        nameCn: it.nameCn,
        descCn: `[DIY] ${it.descCn}`,
        isPokeball: it.category === 'ball',
        isBerry: it.category === 'berry',
        megaStone: it.category === 'mega' ? it.nameCn : undefined,
        zMove: undefined,
        isDiy: true,
      })),
      ...Object.values(store.itemsById).map(it => ({
        ...it,
        // IMPORTANT: Key/important item acquisition hints are attached ONLY in Pokédex Item Encyclopedia, NEVER in Bag UI!
        locationHintCn: KEY_ITEM_LOCATION_HINTS[it.id] || undefined,
      })),
    ];
    if (kind === 'all' && q && /^(?:技能机|招式学习器|招式记录|tm|tr)/i.test(q)) {
      list = [...list, ...buildTmEntries()];
    }
  }

  if (kind === 'ball') list = list.filter(it => it.isPokeball);
  else if (kind === 'berry') list = list.filter(it => it.isBerry);
  else if (kind === 'mega') list = list.filter(it => Boolean(it.megaStone || it.zMove || ALL_POKEDEX_ITEMS_META[it.id]?.cat === 'mega_z'));
  else if (kind === 'held') list = list.filter(it => Boolean(ALL_POKEDEX_ITEMS_META[it.id]?.eq && !it.isBerry && !it.megaStone && !it.zMove));
  else if (kind === 'module') list = list.filter(it => Boolean(PHONE_EXPANSION_MODULES.some(m => m.itemId === it.id)));

  if (q) {
    list = list.filter(
      it =>
        it.nameCn.toLowerCase().includes(q) ||
        it.name.toLowerCase().includes(q) ||
        it.id.includes(q) ||
        (it.descCn && it.descCn.toLowerCase().includes(q)) ||
        (it.locationHintCn && it.locationHintCn.toLowerCase().includes(q)),
    );
  }
  list.sort((a, b) => (a.num || 9999) - (b.num || 9999));
  res.json({ total: list.length, items: list.slice(offset, offset + limit) });
});

app.get('/api/pokedex/item-meta', (_req, res) => {
  const moveTypeByCn: Record<string, string> = {};
  for (const mv of Object.values(store.movesById)) {
    if (mv.nameCn) moveTypeByCn[mv.nameCn] = mv.type.toLowerCase();
  }
  res.json({
    categories: store.itemCategories,
    cnToSlug: store.itemCnToSlug,
    moveTypeByCn,
  });
});

app.get('/api/world/maps', (_req, res) => {
  res.json(store.mapLocations);
});

app.get('/api/world/overview', (_req, res) => {
  const diyChars = diyRegistry.listEnabledCharacters().map(ch => ({
    id: `diy_${ch.id}`,
    name: `${ch.name}${ch.isDlc ? ' (DLC)' : ' (DIY)'}`,
    region: ch.region,
    content: ch.loreContent || ch.summary,
    keys: ch.keys,
  }));
  res.json({
    regions: store.regions,
    specialLocations: store.specialLocations,
    factions: store.factions,
    characters: [...diyChars, ...store.characters],
    auras: BUILTIN_AURAS,
    fields: Object.values(DYNAMIC_FIELDS),
    bagCatalog: BAG_ITEM_CATALOG,
  });
});

// ---------- Saves & Custom Opening Creator (NO hardcoded default save!) ----------
app.get('/api/saves', (_req, res) => {
  res.json(store.listSaves());
});

app.get('/api/saves/:id', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: 'Save not found' });
  const { save: repaired, changed } = repairSaveMessagesIfNeeded(save);
  const totemChanged = syncWildTotemBossStatus(repaired.state);
  let bagOrSeenChanged = false;
  if (repaired.state?.bag) {
    const consolidated = consolidateBagRecord(repaired.state.bag);
    if (JSON.stringify(consolidated) !== JSON.stringify(repaired.state.bag)) {
      repaired.state.bag = consolidated;
      bagOrSeenChanged = true;
    }
  }
  const seenSet = new Set<number>(repaired.seenSpecies || []);
  const prevSeenSize = seenSet.size;
  for (const mon of [...(repaired.state?.party || []), ...(repaired.state?.box || [])]) {
    if (mon?.speciesNum && mon.speciesNum > 0) seenSet.add(mon.speciesNum);
  }
  if (seenSet.size !== prevSeenSize) {
    repaired.seenSpecies = Array.from(seenSet);
    bagOrSeenChanged = true;
  }
  if (repaired.state?.environment?.date) {
    const normalizedDate = toCalendarMonthDay(repaired.state.environment.date);
    if (normalizedDate !== repaired.state.environment.date) {
      repaired.state.environment.date = normalizedDate;
      bagOrSeenChanged = true;
    }
  }
  if (changed || totemChanged || bagOrSeenChanged) store.writeSave(repaired, { preserveUpdatedAt: true });
  res.json(repaired);
});

app.post('/api/saves/create-from-opening', (req, res) => {
  try {
    const opening = req.body as OpeningConfig;
    if (!opening || !opening.playerName?.trim()) {
      return res.status(400).json({ error: '请填写主角名字' });
    }
    const created = store.writeSave(buildSaveFromOpening(opening));
    res.json(created);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.post('/api/saves', (req, res) => {
  const body = req.body as Partial<GameSave>;
  if (!body || !body.state) {
    return res.status(400).json({ error: '请通过开局创建器创建新存档' });
  }
  const id = body.id || `save_${Date.now()}`;
  const existing = store.getSave(id);
  const saved = store.writeSave({
    id,
    name: body.name || `冒险存档 ${new Date().toLocaleDateString()}`,
    updatedAt: new Date().toISOString(),
    personaId: body.personaId !== undefined ? body.personaId : existing?.personaId,
    openingConfig: body.openingConfig,
    state: body.state,
    messages: body.messages || [],
    lastBattleSummary: body.lastBattleSummary || null,
    seenSpecies: body.seenSpecies ?? existing?.seenSpecies,
    battleWins: body.battleWins ?? existing?.battleWins,
    visitedRegions: body.visitedRegions ?? existing?.visitedRegions,
    phone: body.phone ?? existing?.phone,
    customRules: body.customRules ?? existing?.customRules,
    storyChapters: body.storyChapters ?? existing?.storyChapters,
    pendingSideEvents: body.pendingSideEvents ?? existing?.pendingSideEvents,
    pendingAuraChoices: body.pendingAuraChoices ?? existing?.pendingAuraChoices,
  });
  res.json(saved);
});

app.patch('/api/saves/:id/rename', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const nextName = String(req.body?.name || '').trim();
  if (!nextName) return res.status(400).json({ error: '存档名称不能为空' });
  const updated = store.writeSave({
    ...save,
    name: nextName.slice(0, 60),
  });
  res.json(updated);
});

app.post('/api/saves/:id/duplicate', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const customName = String(req.body?.name || '').trim();
  const clone: GameSave = JSON.parse(JSON.stringify(save));
  clone.id = `save_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
  clone.name = customName || `${save.name}（分支备份）`;
  clone.updatedAt = new Date().toISOString();
  const saved = store.writeSave(clone);
  res.json(saved);
});

app.get('/api/saves/:id/export', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  res.json({
    format: 'pokemon-rpg-save-v1',
    exportedAt: new Date().toISOString(),
    save,
  });
});

app.post('/api/saves/import', (req, res) => {
  try {
    const raw = req.body?.save || req.body;
    if (!raw || !raw.state || !raw.state.trainer || !Array.isArray(raw.state.party)) {
      return res.status(400).json({ error: '无效的存档 JSON 格式（缺少 state / trainer / party 字段）' });
    }
    const imported: GameSave = JSON.parse(JSON.stringify(raw));
    const overwrite = Boolean(req.body?.overwrite && imported.id && store.getSave(imported.id));
    if (!overwrite) {
      imported.id = `save_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
    }
    imported.name = String(req.body?.name || imported.name || '导入存档').trim().slice(0, 60);
    imported.updatedAt = new Date().toISOString();
    if (!Array.isArray(imported.messages)) imported.messages = [];
    const saved = store.writeSave(imported);
    res.json(saved);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.delete('/api/saves/:id', (req, res) => {
  res.json({ ok: store.deleteSave(req.params.id) });
});

// ---------- Independent User Persona Profiles (Decoupled from Saves) ----------
app.get('/api/personas', (_req, res) => {
  res.json(store.getPersonasState());
});

app.post('/api/personas', (req, res) => {
  const { name, gender, description, visualAnchor, avatarDataUrl } = req.body || {};
  res.json(store.createPersona({ name, gender, description, visualAnchor, avatarDataUrl }));
});

app.put('/api/personas/active', (req, res) => {
  const id = String(req.body?.id || '');
  res.json(store.setActivePersona(id));
});

app.put('/api/personas/:id', (req, res) => {
  const { name, gender, description, visualAnchor, avatarDataUrl } = req.body || {};
  res.json(store.updatePersona(req.params.id, { name, gender, description, visualAnchor, avatarDataUrl }));
});

app.delete('/api/personas/:id', (req, res) => {
  res.json(store.deletePersona(req.params.id));
});

// ---------- Same-Origin Sprite Proxy (enables Canvas alpha-trim measurement on Showdown sprites without CORS failure) ----------
const SPRITE_PROXY_CACHE = new Map<string, { contentType: string; buf: Buffer }>();
const ALLOWED_SPRITE_HOSTS = new Set([
  'play.pokemonshowdown.com',
  'fastly.jsdelivr.net',
  'raw.githubusercontent.com',
]);

app.get('/api/sprite-proxy', async (req, res) => {
  const rawUrl = String(req.query.url || '').trim();
  if (!rawUrl) return res.status(400).end();
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return res.status(400).end();
  }
  if (parsed.protocol !== 'https:' || !ALLOWED_SPRITE_HOSTS.has(parsed.hostname)) {
    return res.status(403).end();
  }
  const cached = SPRITE_PROXY_CACHE.get(rawUrl);
  if (cached) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=604800');
    res.setHeader('Content-Type', cached.contentType);
    return res.send(cached.buf);
  }
  try {
    const upstream = await fetch(rawUrl);
    if (!upstream.ok) return res.status(upstream.status).end();
    const contentType = upstream.headers.get('content-type') || 'image/png';
    const arr = await upstream.arrayBuffer();
    const buf = Buffer.from(arr);
    if (buf.length <= 512_000) {
      if (SPRITE_PROXY_CACHE.size >= 450) {
        const firstKey = SPRITE_PROXY_CACHE.keys().next().value;
        if (firstKey) SPRITE_PROXY_CACHE.delete(firstKey);
      }
      SPRITE_PROXY_CACHE.set(rawUrl, { contentType, buf });
    }
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=604800');
    res.setHeader('Content-Type', contentType);
    return res.send(buf);
  } catch {
    return res.status(502).end();
  }
});

// ---------- Global Custom Character / NPC Avatars (Dialogue & Contacts) ----------
app.get('/api/custom-avatars', (_req, res) => {
  res.json({ avatars: store.getCustomAvatars() });
});

app.put('/api/custom-avatars', (req, res) => {
  const name = String(req.body?.name || '').trim();
  const dataUrl = String(req.body?.dataUrl || '').trim();
  if (!name) return res.status(400).json({ error: '请填写角色名称' });
  if (dataUrl && dataUrl.length > 2_000_000) {
    return res.status(400).json({ error: '头像数据过大，请选择更小的图片或等待自动压缩' });
  }
  const avatars = store.setCustomAvatar(name, dataUrl);
  res.json({ ok: true, avatars });
});

app.delete('/api/custom-avatars/:name', (req, res) => {
  const avatars = store.deleteCustomAvatar(req.params.name);
  res.json({ ok: true, avatars });
});

app.put('/api/saves/:id/persona', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const personaId = String(req.body?.personaId || '');
  const ps = store.getPersonasState();
  const target = ps.personas.find(p => p.id === personaId);
  if (!target) return res.status(404).json({ error: '指定的 User 档不存在' });
  save.personaId = target.id;
  save.state.trainer.persona = target.description;
  res.json({ save: store.writeSave(save), persona: target });
});

// ---------- Card Unlocked Aura Roster Switching (From Story HUD) ----------
app.put('/api/saves/:id/aura/active', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  if (isSaveInActiveBattle(save.id)) {
    return res.status(400).json({ error: '对战进行中无法切换启用气场，请战后再切换！' });
  }
  const auraId = String(req.body?.auraId || '');
  const { list } = resolveTrainerAuras(save.state.trainer);
  const found = list.find(a => a.id === auraId);
  if (!found) return res.status(404).json({ error: '未在已获得气场记录中找到该气场' });

  save.state.trainer.auras = list;
  save.state.trainer.activeAuraId = found.id;
  const isBuiltin = BUILTIN_AURAS.some(b => b.id === found.id);
  save.state.trainer.auraMode = isBuiltin ? 'preset' : 'custom';
  save.state.trainer.auraId = isBuiltin ? found.id : '';
  save.state.trainer.customAura = isBuiltin ? null : found;
  res.json({ save: store.writeSave(save), activeAura: found });
});

app.delete('/api/saves/:id/aura/:auraId', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  if (isSaveInActiveBattle(save.id)) {
    return res.status(400).json({ error: '对战进行中无法移除气场！' });
  }
  const { list } = resolveTrainerAuras(save.state.trainer);
  const nextList = list.filter(a => a.id !== req.params.auraId);
  const nextActive = nextList[0] || null;
  save.state.trainer.auras = nextList;
  save.state.trainer.activeAuraId = nextActive?.id || '';
  if (!nextActive) {
    save.state.trainer.auraMode = 'ai_auto';
    save.state.trainer.auraId = '';
    save.state.trainer.customAura = null;
  } else {
    const isBuiltin = BUILTIN_AURAS.some(b => b.id === nextActive.id);
    save.state.trainer.auraMode = isBuiltin ? 'preset' : 'custom';
    save.state.trainer.auraId = isBuiltin ? nextActive.id : '';
    save.state.trainer.customAura = isBuiltin ? null : nextActive;
  }
  res.json({ save: store.writeSave(save) });
});

// Edit & normalize a specific unlocked aura strictly to Card spec
app.put('/api/saves/:id/aura/:auraId', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  if (isSaveInActiveBattle(save.id)) {
    return res.status(400).json({ error: '对战进行中无法编辑气场，请战后再调整！' });
  }
  const { list } = resolveTrainerAuras(save.state.trainer);
  const idx = list.findIndex(a => a.id === req.params.auraId);
  if (idx < 0) return res.status(404).json({ error: '未在已获得气场记录中找到该气场' });

  const body = req.body || {};
  const existing = list[idx];
  const updated = normalizeAuraSpec({
    ...existing,
    rank: body.rank ?? existing.rank,
    title: typeof body.title === 'string' ? body.title : existing.title,
    description: typeof body.description === 'string' ? body.description : existing.description,
    statMultipliers: body.statMultipliers !== undefined ? body.statMultipliers : existing.statMultipliers,
    hooks: Array.isArray(body.hooks) ? body.hooks : existing.hooks,
  });

  const nextList = list.map((a, i) => (i === idx ? updated : a));
  save.state.trainer.auras = nextList;
  if (save.state.trainer.activeAuraId === updated.id) {
    save.state.trainer.customAura = updated;
    save.state.trainer.auraMode = 'custom';
    save.state.trainer.auraId = '';
  }
  res.json({ save: store.writeSave(save), aura: updated });
});

// ---------- Standalone Worldbook Inspector & Override API ----------
app.get('/api/worldbook', (req, res) => {
  const saveId = String(req.query.saveId || '').trim();
  const probe = String(req.query.probe || '').trim();
  const save = saveId ? store.getSave(saveId) : null;
  const activePack = getPresetPack(store.getConfig().activePresetId);
  const stripLegacy = activePack.features.stripLegacyBattleRules !== false;
  res.json(inspectWorldbookEntries(save, probe, stripLegacy));
});

app.put('/api/worldbook/:entryId', (req, res) => {
  const entryId = String(req.params.entryId || '').trim();
  if (!entryId) return res.status(400).json({ error: '缺少世界书条目 ID' });
  const body = req.body || {};
  const state = store.getWorldbookOverrides();

  const reg = diyRegistry.getRegistry();
  let handledDiy = false;
  if (entryId.startsWith('diy_char_')) {
    const rawId = entryId.slice('diy_char_'.length);
    const ch = reg.characters.find(c => c.id === rawId);
    if (ch) {
      handledDiy = true;
      const nextName =
        typeof body.comment === 'string' && body.comment.trim()
          ? body.comment.replace(/^【(?:DLC|DIY)[^】]*】\s*/, '').trim() || ch.name
          : ch.name;
      diyRegistry.upsertCharacter({
        ...ch,
        name: nextName,
        enabled: typeof body.enabled === 'boolean' ? body.enabled : ch.enabled,
        constant: typeof body.constant === 'boolean' ? body.constant : ch.constant,
        keys: Array.isArray(body.keys) ? body.keys.map((k: any) => String(k).trim()).filter(Boolean) : ch.keys,
        loreContent: typeof body.content === 'string' ? body.content : ch.loreContent,
      });
    }
  } else if (entryId.startsWith('diy_sp_')) {
    const rawId = entryId.slice('diy_sp_'.length);
    const sp = reg.species.find(s => s.id === rawId);
    if (sp) {
      handledDiy = true;
      diyRegistry.upsertSpecies({
        ...sp,
        enabled: typeof body.enabled === 'boolean' ? body.enabled : sp.enabled,
      });
    }
  } else if (entryId.startsWith('diy_mv_')) {
    const rawId = entryId.slice('diy_mv_'.length);
    const mv = reg.moves.find(m => m.id === rawId);
    if (mv) {
      handledDiy = true;
      diyRegistry.upsertMove({
        ...mv,
        enabled: typeof body.enabled === 'boolean' ? body.enabled : mv.enabled,
      });
    }
  } else if (entryId.startsWith('diy_ab_')) {
    const rawId = entryId.slice('diy_ab_'.length);
    const ab = reg.abilities.find(a => a.id === rawId);
    if (ab) {
      handledDiy = true;
      diyRegistry.upsertAbility({
        ...ab,
        enabled: typeof body.enabled === 'boolean' ? body.enabled : ab.enabled,
      });
    }
  } else if (entryId.startsWith('diy_it_')) {
    const rawId = entryId.slice('diy_it_'.length);
    const it = reg.items.find(x => x.id === rawId);
    if (it) {
      handledDiy = true;
      diyRegistry.upsertItem({
        ...it,
        enabled: typeof body.enabled === 'boolean' ? body.enabled : it.enabled,
      });
    }
  }

  if (handledDiy) {
    if (state.overrides[entryId]) {
      delete state.overrides[entryId];
      store.saveWorldbookOverrides(state);
    }
  } else {
    const customIdx = state.customEntries.findIndex(e => String(e.id) === entryId);
    if (customIdx >= 0) {
      const cur = state.customEntries[customIdx];
      state.customEntries[customIdx] = {
        ...cur,
        comment: typeof body.comment === 'string' ? body.comment.trim() || cur.comment : cur.comment,
        keys: Array.isArray(body.keys) ? body.keys.map((k: any) => String(k).trim()).filter(Boolean) : cur.keys,
        content: typeof body.content === 'string' ? body.content : cur.content,
        enabled: typeof body.enabled === 'boolean' ? body.enabled : cur.enabled,
        constant: typeof body.constant === 'boolean' ? body.constant : cur.constant,
        order: typeof body.order === 'number' && Number.isFinite(body.order) ? Math.round(body.order) : cur.order,
      };
    } else {
      const curOv = state.overrides[entryId] || {};
      state.overrides[entryId] = {
        ...curOv,
        ...(typeof body.enabled === 'boolean' ? { enabled: body.enabled } : {}),
        ...(typeof body.constant === 'boolean' ? { constant: body.constant } : {}),
        ...(typeof body.comment === 'string' ? { comment: body.comment.trim() } : {}),
        ...(Array.isArray(body.keys) ? { keys: body.keys.map((k: any) => String(k).trim()).filter(Boolean) } : {}),
        ...(typeof body.content === 'string' ? { content: body.content } : {}),
      };
    }
    store.saveWorldbookOverrides(state);
  }
  const saveId = String(body.saveId || '').trim();
  const probe = String(body.probe || '').trim();
  const save = saveId ? store.getSave(saveId) : null;
  const activePack = getPresetPack(store.getConfig().activePresetId);
  res.json(inspectWorldbookEntries(save, probe, activePack.features.stripLegacyBattleRules !== false));
});

app.post('/api/worldbook', (req, res) => {
  const body = req.body || {};
  const comment = String(body.comment || '').trim();
  const content = String(body.content || '').trim();
  if (!comment || !content) {
    return res.status(400).json({ error: '请填写世界书条目标题与正文内容' });
  }
  const keys = Array.isArray(body.keys)
    ? body.keys.map((k: any) => String(k).trim()).filter(Boolean)
    : String(body.keys || '')
        .split(/[,，、\n]/)
        .map(s => s.trim())
        .filter(Boolean);

  const state = store.getWorldbookOverrides();
  const newId = `custom_${Date.now()}`;
  state.customEntries.unshift({
    id: newId,
    comment,
    keys,
    enabled: body.enabled !== false,
    constant: Boolean(body.constant),
    order: Number(body.order) || 50,
    hasEjs: false,
    content,
  });
  store.saveWorldbookOverrides(state);
  const save = body.saveId ? store.getSave(String(body.saveId)) : null;
  const activePack = getPresetPack(store.getConfig().activePresetId);
  res.json(inspectWorldbookEntries(save, String(body.probe || ''), activePack.features.stripLegacyBattleRules !== false));
});

app.delete('/api/worldbook/:entryId', (req, res) => {
  const entryId = String(req.params.entryId || '').trim();
  if (entryId.startsWith('diy_char_')) {
    diyRegistry.deleteCharacter(entryId.slice('diy_char_'.length));
  } else if (entryId.startsWith('diy_sp_')) {
    diyRegistry.deleteSpecies(entryId.slice('diy_sp_'.length));
  } else if (entryId.startsWith('diy_mv_')) {
    diyRegistry.deleteMove(entryId.slice('diy_mv_'.length));
  } else if (entryId.startsWith('diy_ab_')) {
    diyRegistry.deleteAbility(entryId.slice('diy_ab_'.length));
  } else if (entryId.startsWith('diy_it_')) {
    diyRegistry.deleteItem(entryId.slice('diy_it_'.length));
  }
  const state = store.getWorldbookOverrides();
  const beforeLen = state.customEntries.length;
  state.customEntries = state.customEntries.filter(e => String(e.id) !== entryId);
  if (state.customEntries.length === beforeLen && state.overrides[entryId]) {
    delete state.overrides[entryId];
  }
  store.saveWorldbookOverrides(state);
  const saveId = String(req.query.saveId || '').trim();
  const save = saveId ? store.getSave(saveId) : null;
  const activePack = getPresetPack(store.getConfig().activePresetId);
  res.json(inspectWorldbookEntries(save, '', activePack.features.stripLegacyBattleRules !== false));
});

app.post('/api/worldbook/reset', (req, res) => {
  store.resetWorldbookOverrides();
  const save = req.body?.saveId ? store.getSave(String(req.body.saveId)) : null;
  const activePack = getPresetPack(store.getConfig().activePresetId);
  res.json(inspectWorldbookEntries(save, String(req.body?.probe || ''), activePack.features.stripLegacyBattleRules !== false));
});

app.post('/api/worldbook/toggle-all-custom', (req, res) => {
  const enabled = Boolean(req.body?.enabled);
  const state = store.getWorldbookOverrides();
  state.customEntries = state.customEntries.map(e => ({ ...e, enabled }));
  for (const k of Object.keys(state.overrides)) {
    if (k.startsWith('diy_')) delete state.overrides[k];
  }
  store.saveWorldbookOverrides(state);

  const curReg = diyRegistry.getRegistry();
  diyRegistry.saveRegistry({
    characters: curReg.characters.map(c => ({ ...c, enabled })),
    species: curReg.species.map(s => ({ ...s, enabled })),
    moves: curReg.moves.map(m => ({ ...m, enabled })),
    abilities: curReg.abilities.map(a => ({ ...a, enabled })),
    items: curReg.items.map(it => ({ ...it, enabled })),
  });

  const save = req.body?.saveId ? store.getSave(String(req.body.saveId)) : null;
  const activePack = getPresetPack(store.getConfig().activePresetId);
  res.json(inspectWorldbookEntries(save, String(req.body?.probe || ''), activePack.features.stripLegacyBattleRules !== false));
});

app.post('/api/saves/:id/add-pokemon', (req, res) => {
  if (!store.getConfig().cheatMode) {
    return res.status(403).json({ error: '请先在【存档与档案】底部开启作弊模式后再从图鉴直接加入队伍！' });
  }
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: 'Save not found' });
  const { speciesId, level = 20, isPartner = false, shiny = false, abilityId = '' } = req.body || {};
  const mon = createPokemonInstance(speciesId || 'eevee', Number(level), {
    isPartner: Boolean(isPartner),
    partnerTier: isPartner ? 'elite' : 'none',
    shiny: Boolean(shiny),
    abilityId: abilityId || undefined,
    isIllegalAbility: Boolean(abilityId),
  });
  const eggCheck = rollInnateEggMoves(mon.speciesId, {
    shiny: mon.shiny,
    isPartner: mon.isPartner,
    existingMoves: mon.learnedMoves || mon.moves,
  });
  mon.innateEggMoveNote = eggCheck.note;
  if (eggCheck.grantedMoves.length > 0) {
    const pool = new Set(ensureLearnedMoves(mon));
    for (const em of eggCheck.grantedMoves) {
      pool.add(em);
      if (mon.moves.length < 4 && !mon.moves.includes(em)) mon.moves.push(em);
    }
    mon.learnedMoves = Array.from(pool);
  }
  if (save.state.party.length < 6) {
    save.state.party.push(mon);
  } else {
    healPokemonForBox(mon, save.state.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL);
    save.state.box.push(mon);
    ensureBoxLayout(save.state);
  }
  if (mon.speciesNum) {
    const seen = new Set(save.seenSpecies || []);
    seen.add(mon.speciesNum);
    save.seenSpecies = Array.from(seen);
  }
  res.json(store.writeSave(save));
});

// ---------- Cheat Engine Endpoints (Pokemon / Trainer / Supreme Rules) ----------
app.get('/api/cheat/item-presets', (_req, res) => {
  const seen = new Set<string>();
  const items: {
    key: string;
    nameCn: string;
    category: 'ball' | 'medicine' | 'status' | 'key' | 'shop_item' | 'stone' | 'berry' | 'tm';
    descCn: string;
    iconItemId?: string;
  }[] = [];

  for (const [id, info] of Object.entries(BAG_ITEM_CATALOG)) {
    seen.add(id);
    const mappedCat: 'ball' | 'medicine' | 'status' | 'key' | 'shop_item' | 'stone' | 'berry' | 'tm' =
      info.category === 'candy'
        ? 'medicine'
        : info.category === 'held'
          ? 'shop_item'
          : info.category;
    items.push({
      key: id,
      nameCn: info.nameCn,
      category: mappedCat,
      descCn: info.desc || '',
      iconItemId: id,
    });
  }

  for (const shop of DEVON_SHOP_CATALOG) {
    const k = shop.bagKey || shop.id;
    if (seen.has(k)) continue;
    seen.add(k);
    const cat: 'ball' | 'medicine' | 'status' | 'key' | 'shop_item' | 'stone' | 'berry' | 'tm' =
      shop.category === 'ball'
        ? 'ball'
        : shop.category === 'medicine'
          ? 'medicine'
          : shop.category === 'tm'
            ? 'tm'
            : shop.category === 'stone' || shop.nameCn.includes('石')
              ? 'stone'
              : shop.category === 'berry' || shop.nameCn.includes('果')
                ? 'berry'
                : 'shop_item';
    items.push({
      key: k,
      nameCn: shop.nameCn,
      category: cat,
      descCn: shop.descCn || '',
      iconItemId: shop.iconItemId || shop.id,
    });
  }

  res.json({ items });
});

app.put('/api/saves/:id/cheat/pokemon', (req, res) => {
  if (!store.getConfig().cheatMode) {
    return res.status(403).json({ error: '请先在「存档与档案」开启作弊模式后再使用宝可梦修改器！' });
  }
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });

  const uid = String(req.body?.uid || '').trim();
  const location: 'party' | 'box' = req.body?.location === 'box' ? 'box' : 'party';
  const action: 'update' | 'move' | 'delete' | 'full_heal' = req.body?.action || 'update';
  const patch = (req.body?.patch && typeof req.body.patch === 'object' ? req.body.patch : {}) as Partial<PokemonInstance>;

  if (!uid) return res.status(400).json({ error: '缺少宝可梦 UID' });
  const list = location === 'box' ? save.state.box : save.state.party;
  const idx = list.findIndex(p => p.uid === uid);
  if (idx < 0) return res.status(404).json({ error: '未找到目标宝可梦' });

  const mon = list[idx];
  const cmdLv = save.state.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL;

  if (action === 'delete') {
    if (location === 'party' && save.state.party.length <= 1) {
      return res.status(400).json({ error: '队伍至少需要保留 1 只宝可梦，无法删除最后一只！' });
    }
    list.splice(idx, 1);
    syncWildTotemBossStatus(save.state);
    const updated = store.writeSave(save);
    return res.json({ save: updated });
  }

  if (action === 'move') {
    if (location === 'party') {
      if (save.state.party.length <= 1) {
        return res.status(400).json({ error: '队伍至少需要保留 1 只宝可梦！' });
      }
      save.state.party.splice(idx, 1);
      healPokemonForBox(mon, cmdLv);
      save.state.box.push(mon);
      ensureBoxLayout(save.state);
    } else {
      if (save.state.party.length >= 6) {
        return res.status(400).json({ error: '当前队伍已满 6 只，请先移出 1 只再调入！' });
      }
      save.state.box.splice(idx, 1);
      delete mon.boxIndex;
      delete mon.boxSlot;
      save.state.party.push(mon);
    }
    syncWildTotemBossStatus(save.state);
    const updated = store.writeSave(save);
    return res.json({ save: updated, pokemon: mon });
  }

  if (action === 'full_heal') {
    const calc = calculatePokemonStatsSummary(mon, cmdLv);
    mon.maxHp = calc.stats.hp;
    mon.currentHp = calc.stats.hp;
    mon.status = '';
    const updated = store.writeSave(save);
    return res.json({ save: updated, pokemon: mon, calculatedStats: calc });
  }

  // Full field update
  const clampInt = (v: unknown, min: number, max: number, fallback: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
  };

  if (typeof patch.speciesId === 'string' && patch.speciesId.trim()) {
    const rawSp = patch.speciesId.trim();
    const normSp = rawSp.toLowerCase().replace(/[^a-z0-9]/g, '');
    const sp = store.findSpecies(rawSp) || store.speciesById.get(normSp);
    if (sp) {
      mon.speciesId = sp.id;
      mon.speciesNum = sp.num;
      mon.nameCn = sp.nameCn;
      if (sp.num) {
        const seen = new Set(save.seenSpecies || []);
        seen.add(sp.num);
        save.seenSpecies = Array.from(seen);
      }
    }
  }
  if (typeof patch.nameCn === 'string' && patch.nameCn.trim() && !patch.speciesId) {
    mon.nameCn = patch.nameCn.trim();
  }
  if ('nickname' in patch) {
    const nick = typeof patch.nickname === 'string' ? patch.nickname.trim() : '';
    mon.nickname = nick || undefined;
  }
  if (patch.level !== undefined) {
    mon.level = clampInt(patch.level, 1, 100, mon.level);
    mon.nextLevelExp = Math.round(16 * mon.level + 0.6 * mon.level * mon.level);
  }
  if (patch.exp !== undefined) {
    mon.exp = clampInt(patch.exp, 0, 9999999, mon.exp);
  }
  if (patch.gender === 'M' || patch.gender === 'F' || patch.gender === 'N') {
    mon.gender = patch.gender;
  }
  if (patch.shiny !== undefined) {
    mon.shiny = Boolean(patch.shiny);
  }
  if (typeof patch.ballId === 'string' && patch.ballId.trim()) {
    mon.ballId = normalizePokeballId(patch.ballId);
  }
  if (patch.happiness !== undefined) {
    mon.happiness = clampInt(patch.happiness, 0, 255, mon.happiness);
  }
  if (patch.status !== undefined) {
    const validStatuses = new Set(['', 'par', 'brn', 'psn', 'tox', 'slp', 'frz']);
    if (validStatuses.has(patch.status)) {
      mon.status = patch.status;
    }
  }
  if (typeof patch.nature === 'string' && patch.nature in NATURES_CN) {
    mon.nature = patch.nature;
  }
  if (patch.isIllegalAbility !== undefined) {
    mon.isIllegalAbility = Boolean(patch.isIllegalAbility);
  }
  if (typeof patch.abilityId === 'string' && patch.abilityId.trim()) {
    const rawAb = patch.abilityId.trim();
    const normAb = rawAb.toLowerCase().replace(/[^a-z0-9]/g, '');
    const ab = store.abilitiesById[normAb] || Object.values(store.abilitiesById).find(a => a.nameCn === rawAb);
    mon.abilityId = ab?.id || normAb || rawAb;
    mon.abilityCn = (typeof patch.abilityCn === 'string' && patch.abilityCn.trim()) || ab?.nameCn || store.getAbilityCn(mon.abilityId);
  } else if (typeof patch.abilityCn === 'string' && patch.abilityCn.trim()) {
    mon.abilityCn = patch.abilityCn.trim();
  }
  if ('itemId' in patch) {
    const rawIt = typeof patch.itemId === 'string' ? patch.itemId.trim() : '';
    if (!rawIt) {
      mon.itemId = '';
      mon.itemCn = '';
    } else {
      const normIt = rawIt.toLowerCase().replace(/[^a-z0-9]/g, '');
      const it = store.itemsById[normIt] || Object.values(store.itemsById).find(x => x.nameCn === rawIt);
      mon.itemId = it?.id || normIt || rawIt;
      mon.itemCn =
        (typeof patch.itemCn === 'string' && patch.itemCn.trim()) ||
        it?.nameCn ||
        BAG_ITEM_CATALOG[mon.itemId]?.nameCn ||
        store.getItemCn(mon.itemId);
    }
  } else if (typeof patch.itemCn === 'string') {
    mon.itemCn = patch.itemCn.trim();
  }
  if (typeof patch.teraType === 'string' && patch.teraType.trim()) {
    mon.teraType = patch.teraType.trim();
  }
  if (patch.ivs && typeof patch.ivs === 'object') {
    const keys: StatKey[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
    mon.ivs = { ...mon.ivs };
    for (const k of keys) {
      if (patch.ivs[k] !== undefined) {
        mon.ivs[k] = clampInt(patch.ivs[k], 0, 31, mon.ivs[k] ?? 31);
      }
    }
  }
  if (patch.evs && typeof patch.evs === 'object') {
    const keys: StatKey[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
    mon.evs = { ...mon.evs };
    for (const k of keys) {
      if (patch.evs[k] !== undefined) {
        mon.evs[k] = clampInt(patch.evs[k], 0, 252, mon.evs[k] ?? 0);
      }
    }
  }
  if (Array.isArray(patch.moves)) {
    const normList = Array.from(
      new Set(
        patch.moves
          .map(m => normalizeMoveId(String(m || '')) || String(m || '').trim().toLowerCase().replace(/[^a-z0-9]/g, ''))
          .filter(Boolean),
      ),
    ).slice(0, 4);
    if (normList.length > 0) {
      mon.moves = normList;
    }
  }
  if (Array.isArray(patch.learnedMoves)) {
    const pool = new Set<string>(mon.moves);
    for (const m of patch.learnedMoves) {
      const id = normalizeMoveId(String(m || '')) || String(m || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      if (id) pool.add(id);
    }
    mon.learnedMoves = Array.from(pool);
  } else {
    mon.learnedMoves = Array.from(new Set([...(mon.learnedMoves || []), ...mon.moves]));
  }
  if (patch.isPartner !== undefined) {
    mon.isPartner = Boolean(patch.isPartner);
  }
  if (patch.partnerTier && ['none', 'iv31', 'elite', 'gym', 'e4', 'champion'].includes(patch.partnerTier)) {
    mon.partnerTier = patch.partnerTier;
  }
  if (Array.isArray(patch.partnerFocus)) {
    const validStats = new Set<StatKey>(['hp', 'atk', 'def', 'spa', 'spd', 'spe']);
    mon.partnerFocus = Array.from(new Set(patch.partnerFocus.filter((k): k is StatKey => validStats.has(k))));
  }
  if (patch.bossKind && ['none', 'alpha', 'totem', 'legendary'].includes(patch.bossKind)) {
    mon.bossKind = patch.bossKind;
  }
  if (typeof patch.innateEggMoveNote === 'string') {
    mon.innateEggMoveNote = patch.innateEggMoveNote.trim();
  }
  if (typeof patch.boxNote === 'string') {
    mon.boxNote = patch.boxNote.trim() || undefined;
  }

  const calc = calculatePokemonStatsSummary(mon, cmdLv);
  mon.maxHp = calc.stats.hp;
  if (patch.currentHp !== undefined) {
    mon.currentHp = clampInt(patch.currentHp, 0, calc.stats.hp, calc.stats.hp);
  } else if (mon.currentHp === undefined || mon.currentHp > calc.stats.hp) {
    mon.currentHp = calc.stats.hp;
  }

  syncWildTotemBossStatus(save.state);
  const updated = store.writeSave(save);
  res.json({ save: updated, pokemon: mon, calculatedStats: calc });
});

app.put('/api/saves/:id/cheat/trainer', (req, res) => {
  if (!store.getConfig().cheatMode) {
    return res.status(403).json({ error: '请先在「存档与档案」开启作弊模式后再使用训练家修改器！' });
  }
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });

  const body = req.body || {};
  const tr = save.state.trainer;

  if (body.money !== undefined && Number.isFinite(Number(body.money))) {
    tr.money = Math.max(0, Math.min(999999999, Math.round(Number(body.money))));
  }
  if (body.maxVitality !== undefined && Number.isFinite(Number(body.maxVitality))) {
    tr.maxVitality = Math.max(1, Math.min(999, Math.round(Number(body.maxVitality))));
  }
  if (body.vitality !== undefined && Number.isFinite(Number(body.vitality))) {
    const cap = Math.max(1, tr.maxVitality || 100);
    tr.vitality = Math.max(0, Math.min(cap, Math.round(Number(body.vitality))));
  } else if (tr.vitality > tr.maxVitality) {
    tr.vitality = tr.maxVitality;
  }

  if (body.auraMode === 'ai_auto' || body.auraMode === 'preset' || body.auraMode === 'custom') {
    const mode: AuraMode = body.auraMode;
    tr.auraMode = mode;
    if (!Array.isArray(tr.auras)) tr.auras = [];
    if (mode === 'ai_auto') {
      tr.auraId = '';
      tr.activeAuraId = '';
      tr.customAura = null;
    } else if (mode === 'preset') {
      const targetId = String(body.auraId || '').trim();
      const found = BUILTIN_AURAS.find(a => a.id === targetId);
      if (found) {
        tr.auraId = found.id;
        tr.activeAuraId = found.id;
        tr.customAura = null;
        if (!tr.auras.some(a => a.id === found.id)) {
          tr.auras.push({ ...found });
        }
      }
    } else if (mode === 'custom' && body.customAura && typeof body.customAura === 'object') {
      const raw = body.customAura as Partial<AuraSpec>;
      const specInput: AuraSpec = {
        id: String(raw.id || 'custom_cheat_aura').trim() || 'custom_cheat_aura',
        ownerName: String(raw.ownerName || tr.name || '训练家').trim(),
        rank: raw.rank && ['C', 'B', 'A', 'S'].includes(raw.rank) ? raw.rank : 'A',
        title: String(raw.title || '自定义气场').trim() || '自定义气场',
        description: String(raw.description || '').trim(),
        statMultipliers: raw.statMultipliers && typeof raw.statMultipliers === 'object' ? raw.statMultipliers : {},
        hooks: Array.isArray(raw.hooks) ? raw.hooks : [],
      };
      const spec = normalizeAuraSpec(specInput);
      if (spec) {
        tr.customAura = spec;
        tr.auraId = spec.id;
        tr.activeAuraId = spec.id;
        const existIdx = tr.auras.findIndex(a => a.id === spec.id);
        if (existIdx >= 0) tr.auras[existIdx] = spec;
        else tr.auras.push(spec);
      }
    }
  }

  if (!save.state.bag || typeof save.state.bag !== 'object') {
    save.state.bag = {};
  }
  if (body.bagPatch && typeof body.bagPatch === 'object') {
    for (const [rawKey, rawQty] of Object.entries(body.bagPatch as Record<string, unknown>)) {
      const k = String(rawKey || '').trim();
      if (!k) continue;
      const qty = Math.round(Number(rawQty));
      if (!Number.isFinite(qty) || qty <= 0) {
        delete save.state.bag[k];
      } else {
        save.state.bag[k] = Math.min(9999, qty);
      }
    }
  }
  if (body.bagAdd && typeof body.bagAdd === 'object') {
    const k = String(body.bagAdd.itemKey || '').trim();
    const delta = Math.round(Number(body.bagAdd.delta));
    if (k && Number.isFinite(delta) && delta !== 0) {
      const next = (save.state.bag[k] || 0) + delta;
      if (next <= 0) delete save.state.bag[k];
      else save.state.bag[k] = Math.min(9999, next);
    }
  }

  const updated = store.writeSave(save);
  res.json({ save: updated });
});

app.get('/api/cheat/rules-library', (_req, res) => {
  res.json({ rules: store.getCustomRulesLibrary() });
});

app.put('/api/cheat/rules-library', (req, res) => {
  const rawRules = Array.isArray(req.body?.rules) ? req.body.rules : [];
  const sanitized: CustomRuleEntry[] = [];
  for (const r of rawRules) {
    if (!r || typeof r !== 'object') continue;
    const title = String(r.title || '').trim();
    const content = String(r.content || '').trim();
    if (!title && !content) continue;
    sanitized.push({
      id: String(r.id || '').trim() || `rule_${crypto.randomBytes(4).toString('hex')}`,
      title: title || '自定义规则',
      content,
      enabled: r.enabled !== false,
      updatedAt: String(r.updatedAt || '').trim() || new Date().toISOString(),
    });
  }
  const saved = store.saveCustomRulesLibrary(sanitized);
  res.json({ rules: saved });
});

app.put('/api/saves/:id/cheat/rules', (req, res) => {
  if (!store.getConfig().cheatMode) {
    return res.status(403).json({ error: '请先在「存档与档案」开启作弊模式后再使用规则修改器！' });
  }
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });

  const rawRules = Array.isArray(req.body?.rules) ? req.body.rules : [];
  const sanitized: CustomRuleEntry[] = [];
  for (const r of rawRules) {
    if (!r || typeof r !== 'object') continue;
    const title = String(r.title || '').trim();
    const content = String(r.content || '').trim();
    if (!title && !content) continue;
    sanitized.push({
      id: String(r.id || '').trim() || `rule_${crypto.randomBytes(4).toString('hex')}`,
      title: title || '自定义规则',
      content,
      enabled: Boolean(r.enabled),
      updatedAt: String(r.updatedAt || '').trim() || new Date().toISOString(),
    });
  }
  save.customRules = sanitized;
  const updated = store.writeSave(save);
  const syncToLibrary = req.body?.syncToLibrary !== false;
  const library =
    syncToLibrary && sanitized.length > 0
      ? store.upsertCustomRulesLibrary(sanitized)
      : store.getCustomRulesLibrary();
  res.json({ save: updated, rules: sanitized, library });
});

// ---------- Non-Battle Move Loadout & TM Learning Endpoints ----------
app.get('/api/saves/:id/pokemon/:uid/moves', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const mon = [...save.state.party, ...save.state.box].find(p => p.uid === req.params.uid);
  if (!mon) return res.status(404).json({ error: '未找到该宝可梦' });

  const poolIds = ensureLearnedMoves(mon);
  const rawActive = Array.isArray(mon.moves) ? mon.moves : [];
  const activeIds = sanitizeActiveMoves(rawActive, poolIds);
  // Auto-heal legacy duplicate or unnormalized move entries (e.g. ['tackle', 'tackle', ...]) on read!
  const needsMoveHeal =
    rawActive.length !== activeIds.length ||
    rawActive.some((m, i) => m !== activeIds[i]);
  if (needsMoveHeal) {
    mon.moves = activeIds;
    mon.learnedMoves = poolIds;
    store.writeSave(save, { preserveUpdatedAt: true });
  }
  const detailOf = (id: string) => {
    const mv = store.movesById[id];
    return mv || {
      id,
      num: 0,
      name: id,
      nameCn: store.getMoveCn(id),
      type: 'Normal',
      typeCn: '一般',
      category: 'Physical' as const,
      categoryCn: '物理',
      basePower: 0,
      accuracy: 100,
      pp: 15,
      priority: 0,
      target: 'normal',
      isZ: false,
      isMax: false,
      shortDesc: '',
      descCn: '',
    };
  };

  // Detect TM items in bag (e.g. "技能机·铁尾" / "TM·Earthquake") — used via LLM story + <state_patch>, never mutated directly
  const tmsInBag = Object.entries(save.state.bag || {})
    .filter(([, count]) => count > 0)
    .map(([bagKey, count]) => {
      const parsed = parseTmBagKey(bagKey);
      if (!parsed.isTm) return null;
      const moveId = parsed.moveId;
      const moveDetail = moveId ? detailOf(moveId) : null;
      const alreadyLearned = Boolean(moveId && poolIds.includes(moveId));
      const compatible = Boolean(moveId && canSpeciesLearnMoveViaTmItem(mon.speciesId, moveId));
      const origMethodLabelsCn = moveId && !compatible ? getSpeciesMoveMethods(mon.speciesId, moveId).methodLabelsCn : [];
      return {
        bagKey,
        count,
        moveId: moveId || '',
        moveDetail,
        alreadyLearned,
        compatible,
        origMethodLabelsCn,
      };
    })
    .filter(Boolean);

  const eggMoveIds = getSpeciesEggMoves(mon.speciesId);
  const cmdLv = save.state.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL;
  const calc = calculatePokemonStatsSummary(mon, cmdLv);
  const partyIndex = save.state.party.findIndex(p => p.uid === mon.uid);
  const inBox = partyIndex < 0;
  const maxHpVal = mon.maxHp && mon.maxHp > 0 ? mon.maxHp : calc.stats.hp;
  const curHpVal = mon.currentHp != null ? Math.min(maxHpVal, Math.max(0, mon.currentHp)) : maxHpVal;

  res.json({
    uid: mon.uid,
    speciesId: mon.speciesId,
    nameCn: mon.nameCn,
    level: mon.level,
    inBattle: isSaveInActiveBattle(save.id),
    innateEggMoveNote: mon.innateEggMoveNote || '',
    summary: {
      uid: mon.uid,
      speciesId: mon.speciesId,
      speciesNum: mon.speciesNum,
      nameCn: mon.nameCn,
      nickname: mon.nickname || '',
      level: mon.level,
      exp: mon.exp || 0,
      nextLevelExp: mon.nextLevelExp || Math.max(100, (mon.level || 1) ** 3),
      gender: mon.gender || 'N',
      shiny: Boolean(mon.shiny),
      isPartner: Boolean(mon.isPartner),
      partyIndex,
      inBox,
      happiness: mon.happiness ?? 70,
      nature: mon.nature || 'Hardy',
      teraType: mon.teraType || calc.types[0] || 'Normal',
      ballId: normalizePokeballId(mon.ballId || 'pokeball'),
      ballCn: getPokeballNameCn(mon.ballId || 'pokeball'),
      ballDesc: BAG_ITEM_CATALOG[normalizePokeballId(mon.ballId || 'pokeball')]?.desc || '',
      status: mon.status || '',
      currentHp: curHpVal,
      maxHp: maxHpVal,
      abilityId: mon.abilityId,
      isIllegalAbility: Boolean(mon.isIllegalAbility),
      itemId: mon.itemId || '',
      ...calc,
    },
    activeMoves: activeIds.map(detailOf),
    learnedMoves: poolIds.map(detailOf),
    eggMoves: eggMoveIds.map(detailOf),
    tmsInBag,
    evolutionCandidates: getEvolutionCandidates(mon, save.state.bag),
  });
});

app.put('/api/saves/:id/party/lead', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  if (isSaveInActiveBattle(save.id)) {
    return res.status(400).json({ error: '对战进行中无法切换首发，请战后再调整！' });
  }
  const uid = String(req.body?.uid || '');
  const idx = save.state.party.findIndex(p => p.uid === uid);
  if (idx < 0) return res.status(404).json({ error: '该宝可梦不在当前队伍中' });
  const idProfile = resolveIdentityUiProfile(save.state.trainer.identity, save.state.trainer.origin);
  if (idProfile.isPokemonSelf && idx > 0) {
    return res.status(400).json({ error: '宝可梦本体路线中主角固定在 1 号位首发，可调整 2~6 号位伙伴顺序！' });
  }
  if (idx > 0) {
    const [mon] = save.state.party.splice(idx, 1);
    save.state.party.unshift(mon);
  }
  res.json({ save: store.writeSave(save) });
});

app.put('/api/saves/:id/party/reorder', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  if (isSaveInActiveBattle(save.id)) {
    return res.status(400).json({ error: '对战进行中无法调整队伍排序，请战后再操作！' });
  }
  const uids: string[] = Array.isArray(req.body?.uids) ? req.body.uids.map(String) : [];
  if (uids.length !== save.state.party.length) {
    return res.status(400).json({ error: '排序列表与当前队伍人数不一致！' });
  }
  const byUid = new Map(save.state.party.map(p => [p.uid, p]));
  if (new Set(uids).size !== save.state.party.length || uids.some(u => !byUid.has(u))) {
    return res.status(400).json({ error: '排序列表中包含无效或重复的队伍成员 UID！' });
  }
  const idProfile = resolveIdentityUiProfile(save.state.trainer.identity, save.state.trainer.origin);
  if (idProfile.isPokemonSelf && save.state.party[0] && uids[0] !== save.state.party[0].uid) {
    return res.status(400).json({ error: '主角自身（1 号位本体）固定不可移出 1 号位！' });
  }
  save.state.party = uids.map(u => byUid.get(u)!);
  res.json({ save: store.writeSave(save) });
});

// ---------- Undoable Out-of-Story Side-Event Recorder ----------
function recordPendingSideEvent(
  save: GameSave,
  params: {
    kind: FloorSideEvent['kind'];
    summary: string;
    stateBefore?: TrainerStateSnapshot;
    caughtSpeciesBefore?: number[];
    seenSpeciesBefore?: number[];
    evolutionsCountBefore?: number;
    phoneThreadSnapshot?: { threadId: string; messageCountBefore: number };
  },
): PendingSideEventRecord {
  if (!Array.isArray(save.pendingSideEvents)) save.pendingSideEvents = [];
  const rec: PendingSideEventRecord = {
    id: `side_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    kind: params.kind,
    summary: params.summary,
    timestamp: new Date().toISOString(),
    stateBefore: params.stateBefore,
    caughtSpeciesBefore: params.caughtSpeciesBefore,
    seenSpeciesBefore: params.seenSpeciesBefore,
    evolutionsCountBefore: params.evolutionsCountBefore,
    phoneThreadSnapshot: params.phoneThreadSnapshot,
  };
  save.pendingSideEvents.push(rec);
  return rec;
}

// ---------- Mainline Evolution, Out-of-Battle Bag Item Use & Held Item Equip Endpoints ----------
app.post('/api/saves/:id/pokemon/:uid/evolve', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  if (isSaveInActiveBattle(save.id)) {
    return res.status(400).json({ error: '对战进行中无法手动进化，请等待战斗结束后再操作！' });
  }
  const mon = [...save.state.party, ...save.state.box].find(p => p.uid === req.params.uid);
  if (!mon) return res.status(404).json({ error: '未找到该宝可梦' });

  const stateBefore: TrainerStateSnapshot = JSON.parse(JSON.stringify(save.state));
  const caughtSpeciesBefore = [...(save.caughtSpecies || [])];
  const evolutionsCountBefore = save.evolutionsCount || 0;

  const { targetSpeciesId, itemId } = (req.body || {}) as { targetSpeciesId?: string; itemId?: string };
  const cmdLv = save.state.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL;
  const evoRes = evolvePokemonInstance(mon, targetSpeciesId, {
    commandLevel: cmdLv,
    consumeItemFromBag: save.state.bag,
    usedItemId: itemId,
  });
  if (!evoRes.ok) {
    return res.status(400).json({ error: evoRes.error || '当前未满足进化条件' });
  }
  save.state.bag = consolidateBagRecord(save.state.bag);
  save.evolutionsCount = evolutionsCountBefore + 1;
  const seenSet = new Set<number>(save.seenSpecies || []);
  const caughtSet = new Set<number>(save.caughtSpecies || []);
  if (mon.speciesNum && mon.speciesNum > 0) {
    seenSet.add(mon.speciesNum);
    caughtSet.add(mon.speciesNum);
  }
  save.seenSpecies = Array.from(seenSet);
  save.caughtSpecies = Array.from(caughtSet);
  const learnNote =
    evoRes.newlyLearnedMovesCn.length > 0 ? `，领悟新招式【${evoRes.newlyLearnedMovesCn.join('、')}】` : '';
  const itemNote = evoRes.consumedItemCn ? `（使用并消耗了背包中的【${evoRes.consumedItemCn}】）` : '';
  recordPendingSideEvent(save, {
    kind: 'item_evolve',
    summary: `【场外进化已完成】宝可梦「${evoRes.oldNameCn}」已进化为「${evoRes.newNameCn}」${itemNote}${learnNote}，状态栏数据已实时更新。`,
    stateBefore,
    caughtSpeciesBefore,
    evolutionsCountBefore,
  });
  const autoMedals = applyAutoMedalUnlocks(save);
  const updated = store.writeSave(save);
  res.json({
    save: updated,
    evolution: evoRes,
    newlyUnlockedMedals: autoMedals.newlyUnlocked,
  });
});

app.get('/api/saves/:id/bag/tm-eligibility', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const rawItemId = String(req.query.itemId || '').trim();
  if (!rawItemId) return res.status(400).json({ error: '缺少技能机名称参数' });

  const tmParsed = parseTmBagKey(rawItemId);
  const extractedMove = tmParsed.isTm ? (tmParsed.moveNameCn || extractTmMoveName(rawItemId)) : rawItemId;
  const moveId = tmParsed.moveId || normalizeMoveId(extractedMove || '');
  const mvInfo = moveId ? store.movesById[moveId] : null;
  if (!moveId || !mvInfo) {
    return res.status(400).json({ error: `未能识别该技能机记录的招式（${rawItemId}）` });
  }

  const tmMode = store.getConfig().tmRuleMode || 'dual_track';
  const isPermanent = tmMode === 'infinite' ? true : tmMode === 'consumable' ? false : isPermanentTmMove(mvInfo.nameCn);

  const party = (save.state.party || []).map(mon => {
    const pool = new Set(ensureLearnedMoves(mon));
    const alreadyLearned = pool.has(moveId);
    const compatible = canSpeciesLearnMoveViaTmItem(mon.speciesId, moveId);
    const origMethodsCn = !compatible ? getSpeciesMoveMethods(mon.speciesId, moveId).methodLabelsCn : [];
    const statusLabel = alreadyLearned ? '已学会' : compatible ? '可学习' : '无法学习';
    return {
      uid: mon.uid,
      canLearn: compatible && !alreadyLearned,
      alreadyLearned,
      compatible,
      statusLabel,
      origMethodsCn,
    };
  });

  res.json({
    itemId: rawItemId,
    moveId,
    moveNameCn: mvInfo.nameCn,
    moveType: mvInfo.type,
    moveTypeCn: mvInfo.typeCn || mvInfo.type,
    basePower: mvInfo.basePower || 0,
    categoryCn: mvInfo.categoryCn || mvInfo.category,
    isPermanent,
    party,
  });
});

app.post('/api/saves/:id/bag/use', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  if (isSaveInActiveBattle(save.id)) {
    return res.status(400).json({ error: '当前正在对战中，请切回「战斗」页面在战斗背包中使用道具！' });
  }
  const { itemId: rawItemId, targetUid, targetSpeciesId, statKey: reqStatKey } = (req.body || {}) as {
    itemId?: string;
    targetUid?: string;
    targetSpeciesId?: string;
    statKey?: StatKey;
  };
  if (!rawItemId) {
    return res.status(400).json({ error: '请选择要使用的道具' });
  }
  const stateBefore: TrainerStateSnapshot = JSON.parse(JSON.stringify(save.state));
  const caughtSpeciesBefore = [...(save.caughtSpecies || [])];
  const evolutionsCountBefore = save.evolutionsCount || 0;

  save.state.bag = consolidateBagRecord(save.state.bag);
  const itemKey = normalizeBagItemKey(rawItemId);
  const bagLookupKey = (save.state.bag[rawItemId] || 0) > 0 ? rawItemId : itemKey;
  if ((save.state.bag[bagLookupKey] || 0) <= 0) {
    return res.status(400).json({ error: '背包中该道具数量不足！' });
  }

  // A. Generational Portable Phone Expansion Modules (targetless: import into Rotom Phone!)
  const phoneMod = PHONE_EXPANSION_MODULES.find(
    m => m.itemId === itemKey || m.itemNameCn === rawItemId || m.moduleId === itemKey,
  );
  if (phoneMod) {
    const phone = ensureSavePhone(save);
    if (!Array.isArray(phone.unlockedModules)) phone.unlockedModules = [];
    if (phone.unlockedModules.includes(phoneMod.moduleId)) {
      return res.status(400).json({ error: `小手机已装载【${phoneMod.itemNameCn}】，无需重复导入！` });
    }
    save.state.bag[bagLookupKey] -= 1;
    if (save.state.bag[bagLookupKey] <= 0) delete save.state.bag[bagLookupKey];
    phone.unlockedModules.push(phoneMod.moduleId);
    recordPendingSideEvent(save, {
      kind: 'phone_module',
      summary: `【小手机模块装载已完成】已将背包中的【${phoneMod.itemNameCn}】（${phoneMod.eraTag}）导入洛托姆小手机扩展舱，解锁功能：${phoneMod.desc}`,
      stateBefore,
    });
    const updated = store.writeSave(save);
    return res.json({
      save: updated,
      message: `📲 成功将【${phoneMod.itemNameCn}】导入小手机【⌚ 扩展插件舱】！现在可打开小手机随时调用该模块功能。`,
    });
  }

  // B. Honey (甜甜蜜 — targetless wild ecology lure)
  if (itemKey === 'honey') {
    save.state.bag[bagLookupKey] -= 1;
    if (save.state.bag[bagLookupKey] <= 0) delete save.state.bag[bagLookupKey];
    const scanned = scanLocalNearbyPokemon(save.state);
    save.state.nearbyPokemon = scanned;
    const luredNames = scanned.slice(0, 3).map(n => `${n.nameCn}(Lv.${n.level})`).join('、');
    recordPendingSideEvent(save, {
      kind: 'item_use',
      summary: `【场外道具已使用】在「${save.state.environment.location}」涂抹/使用了 1 份【甜甜蜜】（背包已扣除），香甜气息引来了附近野生宝可梦：${luredNames || '周边野生群落'}。`,
      stateBefore,
    });
    const updated = store.writeSave(save);
    return res.json({
      save: updated,
      message: `🍯 涂抹了【甜甜蜜】！香甜气味刷新了周边雷达生态：${luredNames || '已更新附近宝可梦'}！`,
    });
  }

  // C. Explorer Kit (探险套装 — targetless underground relic dowsing, key item not consumed)
  if (itemKey === 'explorerkit') {
    const lootPool = [
      'firestone', 'waterstone', 'thunderstone', 'leafstone', 'icestone', 'moonstone', 'sunstone', 'shinystone', 'duskstone', 'dawnstone',
      'everstone', 'hardstone', 'flameplate', 'splashplate', 'zapplate', 'meadowplate', 'icicleplate', 'fistplate', 'toxicplate', 'earthplate',
      'skyplate', 'mindplate', 'insectplate', 'stoneplate', 'spookyplate', 'dracoplate', 'dreadplate', 'ironplate', 'pixieplate', 'starpiece',
    ];
    const roll = rollDice(100, 1).total;
    const foundId = lootPool[roll % lootPool.length];
    const foundCn = BAG_ITEM_CATALOG[foundId]?.nameCn || store.getItemCn(foundId);
    save.state.bag[foundId] = (save.state.bag[foundId] || 0) + 1;
    save.state.bag = consolidateBagRecord(save.state.bag);
    recordPendingSideEvent(save, {
      kind: 'item_use',
      summary: `【地下勘探已完成】使用【探险套装】在周边地层进行了勘探（检定 D100=${roll}），挖掘获得【${foundCn} ×1】（已自动存入背包）。`,
      stateBefore,
    });
    const updated = store.writeSave(save);
    return res.json({
      save: updated,
      message: `⛏️ 使用【探险套装】勘探地脉（D100=${roll}），成功挖出了【${foundCn} ×1】！`,
    });
  }

  // All remaining items target a party Pokémon
  if (!targetUid) {
    return res.status(400).json({ error: '请选择目标同行宝可梦' });
  }
  const mon = save.state.party.find(p => p.uid === targetUid);
  if (!mon) return res.status(404).json({ error: '目标宝可梦不在随行队伍中' });
  const monLabel = mon.nickname ? `${mon.nickname}(${mon.nameCn})` : mon.nameCn;
  const cmdLv = save.state.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL;

  // D. Dual-Track TM / TR Direct Teaching ("技能机·XX / 招式记录·XX")
  const tmParsed = parseTmBagKey(rawItemId) || parseTmBagKey(bagLookupKey);
  const extractedTmMove = tmParsed.isTm ? (tmParsed.moveNameCn || extractTmMoveName(rawItemId)) : null;
  if (tmParsed.isTm && (tmParsed.moveId || extractedTmMove)) {
    const moveId = tmParsed.moveId || normalizeMoveId(extractedTmMove || '');
    const mvInfo = moveId ? store.movesById[moveId] : null;
    if (!moveId || !mvInfo) {
      return res.status(400).json({ error: `未能识别该技能机记录的招式（${rawItemId}）` });
    }
    if (!canSpeciesLearnMoveViaTmItem(mon.speciesId, moveId)) {
      const orig = getSpeciesMoveMethods(mon.speciesId, moveId).methodLabelsCn;
      const hint = orig.length > 0 ? `（原版仅支持：${orig.join(' / ')}）` : '';
      return res.status(400).json({ error: `${monLabel} 无法通过技能机学习招式【${mvInfo.nameCn}】${hint}！` });
    }
    const pool = new Set(ensureLearnedMoves(mon));
    if (pool.has(moveId)) {
      return res.status(400).json({ error: `${monLabel} 已经掌握了【${mvInfo.nameCn}】，可在详情页配招栏随时装配！` });
    }
    pool.add(moveId);
    mon.learnedMoves = Array.from(pool);
    let equippedDirectly = false;
    if (mon.moves.length < 4 && !mon.moves.includes(moveId)) {
      mon.moves.push(moveId);
      equippedDirectly = true;
    }

    const tmMode = store.getConfig().tmRuleMode || 'dual_track';
    const permanent = tmMode === 'infinite' ? true : tmMode === 'consumable' ? false : isPermanentTmMove(mvInfo.nameCn);
    if (!permanent) {
      save.state.bag[bagLookupKey] -= 1;
      if (save.state.bag[bagLookupKey] <= 0) delete save.state.bag[bagLookupKey];
    }
    // Always register blueprint into Rotom Phone Devon Shop for single-use TRs so player can reprint anytime
    const phone = ensureSavePhone(save);
    if (!Array.isArray(phone.unlockedTmRecipes)) phone.unlockedTmRecipes = [];
    if (!phone.unlockedTmRecipes.includes(mvInfo.nameCn)) {
      phone.unlockedTmRecipes.push(mvInfo.nameCn);
    }
    save.state.bag = consolidateBagRecord(save.state.bag);
    recordPendingSideEvent(save, {
      kind: 'item_use',
      summary: `【技能机传授已完成】已对 ${monLabel} 使用【${rawItemId}】使其学会招式【${mvInfo.nameCn}】（${permanent ? '永久技能机未消耗' : '单次记录碟已扣除 1 张并登记友好商店重印蓝图'}）。`,
      stateBefore,
    });
    const updated = store.writeSave(save);
    return res.json({
      save: updated,
      message: `💿 ${monLabel} 成功学会了【${mvInfo.nameCn}】${equippedDirectly ? '并已装入当前出战四招' : '（已存入招式池，可在详情页随时替换上阵）'}！${permanent ? '（永久技能机保留在背包中）' : '（消耗 1 张记录碟，已同步解锁洛托姆手机友好商店重印蓝图）'}`,
    });
  }

  const meta = BAG_ITEM_CATALOG[itemKey];
  if (!meta) {
    return res.status(400).json({ error: '该道具无法直接在场外对宝可梦使用' });
  }
  const calc = calculatePokemonStatsSummary(mon, cmdLv);
  const maxHp = mon.maxHp && mon.maxHp > 0 ? mon.maxHp : calc.stats.hp;
  mon.maxHp = maxHp;
  const curHp = typeof mon.currentHp === 'number' ? Math.max(0, Math.min(maxHp, mon.currentHp)) : maxHp;

  // E. Hyper Training Bottle Caps (银色王冠 / 金色王冠)
  if (itemKey === 'bottlecap' || itemKey === 'goldbottlecap') {
    const statLabelMap: Record<StatKey, string> = {
      hp: 'HP', atk: '物攻', def: '物防', spa: '特攻', spd: '特防', spe: '速度',
    };
    const allKeys: StatKey[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
    const curIvs = { ...mon.ivs };
    if (itemKey === 'goldbottlecap') {
      const under31 = allKeys.filter(k => (curIvs[k] ?? 0) < 31);
      if (under31.length === 0) {
        return res.status(400).json({ error: `${monLabel} 的六维个体值均已达到或超过 31，无需使用【金色王冠】！` });
      }
      for (const k of under31) curIvs[k] = 31;
      mon.ivs = curIvs;
      save.state.bag[bagLookupKey] -= 1;
      if (save.state.bag[bagLookupKey] <= 0) delete save.state.bag[bagLookupKey];
      const newMax = Math.max(1, calculatePokemonStatsSummary(mon, cmdLv).stats.hp);
      mon.maxHp = newMax;
      mon.currentHp = curHp > 0 ? Math.min(newMax, curHp + Math.max(0, newMax - maxHp)) : 0;
      recordPendingSideEvent(save, {
        kind: 'item_use',
        summary: `【极限特训已完成】对 ${monLabel} 使用了 1 枚【金色王冠】（背包已扣除），其未满 31 的六维个体值已全部锻炼至 31（6V）！`,
        stateBefore,
      });
      const updated = store.writeSave(save);
      return res.json({
        save: updated,
        message: `👑 对 ${monLabel} 使用【金色王冠】完成极限锻炼！${under31.map(k => statLabelMap[k]).join('、')} 个体值全部升至 31！`,
      });
    } else {
      let chosenKey: StatKey | undefined = reqStatKey && allKeys.includes(reqStatKey) ? reqStatKey : undefined;
      if (!chosenKey) {
        const candidates = allKeys.filter(k => (curIvs[k] ?? 0) < 31);
        if (candidates.length === 0) {
          return res.status(400).json({ error: `${monLabel} 的六维个体值均已 ≥31，无需使用【银色王冠】！` });
        }
        candidates.sort((a, b) => (curIvs[a] ?? 0) - (curIvs[b] ?? 0));
        chosenKey = candidates[0];
      }
      const prevIv = curIvs[chosenKey] ?? 0;
      if (prevIv >= 31) {
        return res.status(400).json({ error: `${monLabel} 的【${statLabelMap[chosenKey]}】个体值已达 ${prevIv}（≥31），请选择其他属性！` });
      }
      curIvs[chosenKey] = 31;
      mon.ivs = curIvs;
      save.state.bag[bagLookupKey] -= 1;
      if (save.state.bag[bagLookupKey] <= 0) delete save.state.bag[bagLookupKey];
      const newMax = Math.max(1, calculatePokemonStatsSummary(mon, cmdLv).stats.hp);
      mon.maxHp = newMax;
      mon.currentHp = curHp > 0 ? Math.min(newMax, curHp + Math.max(0, newMax - maxHp)) : 0;
      recordPendingSideEvent(save, {
        kind: 'item_use',
        summary: `【极限特训已完成】对 ${monLabel} 使用了 1 枚【银色王冠】（背包已扣除），其【${statLabelMap[chosenKey]}】个体值由 ${prevIv} 锻炼至 31！`,
        stateBefore,
      });
      const updated = store.writeSave(save);
      return res.json({
        save: updated,
        message: `🥈 对 ${monLabel} 使用【银色王冠】成功！【${statLabelMap[chosenKey]}】个体值 ${prevIv} → 31！`,
      });
    }
  }

  // F. Ability Capsule & Ability Patch (特性胶囊 / 特性膏药)
  if (itemKey === 'abilitycapsule' || itemKey === 'abilitypatch') {
    const sp = store.findSpecies(mon.speciesId);
    if (!sp) return res.status(400).json({ error: '未找到该宝可梦种族特性表' });
    const normAbId = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
    const regularAbs = (sp.abilities || []).filter(Boolean);
    const hiddenAb = sp.hiddenAbility || '';

    if (itemKey === 'abilitycapsule') {
      if (regularAbs.length < 2) {
        return res.status(400).json({ error: `${sp.nameCn} 只有单一常规特性，无法使用【特性胶囊】切换！` });
      }
      const curIdx = regularAbs.findIndex(a => normAbId(a) === mon.abilityId);
      if (curIdx < 0) {
        return res.status(400).json({ error: `${monLabel} 当前为隐藏/特殊特性（${mon.abilityCn}），需使用【特性膏药】切换！` });
      }
      const nextAbName = regularAbs[(curIdx + 1) % regularAbs.length];
      const nextAbId = normAbId(nextAbName);
      const oldAbCn = mon.abilityCn;
      mon.abilityId = nextAbId;
      mon.abilityCn = store.getAbilityCn(nextAbId);
      mon.isIllegalAbility = false;
      save.state.bag[bagLookupKey] -= 1;
      if (save.state.bag[bagLookupKey] <= 0) delete save.state.bag[bagLookupKey];
      recordPendingSideEvent(save, {
        kind: 'item_use',
        summary: `【场外道具已使用】对 ${monLabel} 使用了【特性胶囊】（背包已扣除），特性由「${oldAbCn}」切换为「${mon.abilityCn}」。`,
        stateBefore,
      });
      const updated = store.writeSave(save);
      return res.json({
        save: updated,
        message: `💊 对 ${monLabel} 使用【特性胶囊】成功！特性由【${oldAbCn}】切换为【${mon.abilityCn}】！`,
      });
    } else {
      if (!hiddenAb) {
        return res.status(400).json({ error: `${sp.nameCn} 没有隐藏特性，无法使用【特性膏药】！` });
      }
      const hiddenId = normAbId(hiddenAb);
      const oldAbCn = mon.abilityCn;
      const nextId = mon.abilityId === hiddenId ? normAbId(regularAbs[0] || hiddenAb) : hiddenId;
      mon.abilityId = nextId;
      mon.abilityCn = store.getAbilityCn(nextId);
      mon.isIllegalAbility = false;
      save.state.bag[bagLookupKey] -= 1;
      if (save.state.bag[bagLookupKey] <= 0) delete save.state.bag[bagLookupKey];
      recordPendingSideEvent(save, {
        kind: 'item_use',
        summary: `【场外道具已使用】对 ${monLabel} 使用了【特性膏药】（背包已扣除），特性由「${oldAbCn}」觉醒/切换为「${mon.abilityCn}」。`,
        stateBefore,
      });
      const updated = store.writeSave(save);
      return res.json({
        save: updated,
        message: `🧬 对 ${monLabel} 使用【特性膏药】成功！特性由【${oldAbCn}】切换为【${mon.abilityCn}】！`,
      });
    }
  }

  // G. Nature Mints (性格薄荷)
  const MINT_NATURE_MAP: Record<string, string> = {
    adamantmint: 'Adamant',
    jollymint: 'Jolly',
    modestmint: 'Modest',
    timidmint: 'Timid',
    boldmint: 'Bold',
    impishmint: 'Impish',
    calmmint: 'Calm',
    carefulmint: 'Careful',
  };
  if (MINT_NATURE_MAP[itemKey]) {
    const nextNature = MINT_NATURE_MAP[itemKey];
    if (mon.nature === nextNature) {
      return res.status(400).json({ error: `${monLabel} 已经是【${NATURES_CN[nextNature] || nextNature}】性格补正，无需重复使用！` });
    }
    const oldNatureCn = NATURES_CN[mon.nature] || mon.nature;
    const nextNatureCn = NATURES_CN[nextNature] || nextNature;
    mon.nature = nextNature;
    save.state.bag[bagLookupKey] -= 1;
    if (save.state.bag[bagLookupKey] <= 0) delete save.state.bag[bagLookupKey];
    const newMax = Math.max(1, calculatePokemonStatsSummary(mon, cmdLv).stats.hp);
    mon.maxHp = newMax;
    mon.currentHp = curHp > 0 ? Math.min(newMax, curHp) : 0;
    recordPendingSideEvent(save, {
      kind: 'item_use',
      summary: `【场外道具已使用】给 ${monLabel} 闻了【${meta.nameCn}】（背包已扣除），能力成长倾向由「${oldNatureCn}」调整为「${nextNatureCn}」。`,
      stateBefore,
    });
    const updated = store.writeSave(save);
    return res.json({
      save: updated,
      message: `🌿 对 ${monLabel} 使用【${meta.nameCn}】成功！性格能力修正调整为【${nextNatureCn}】！`,
    });
  }

  // 1. Evolution Stone / Linking Cord
  if (meta.evoStone) {
    const evoRes = evolvePokemonInstance(mon, targetSpeciesId, {
      commandLevel: cmdLv,
      consumeItemFromBag: save.state.bag,
      usedItemId: itemKey,
    });
    if (!evoRes.ok) {
      return res.status(400).json({ error: evoRes.error || `${monLabel} 无法使用【${meta.nameCn}】进化` });
    }
    save.state.bag = consolidateBagRecord(save.state.bag);
    save.evolutionsCount = evolutionsCountBefore + 1;
    const seenSet = new Set<number>(save.seenSpecies || []);
    const caughtSet = new Set<number>(save.caughtSpecies || []);
    if (mon.speciesNum && mon.speciesNum > 0) {
      seenSet.add(mon.speciesNum);
      caughtSet.add(mon.speciesNum);
    }
    save.seenSpecies = Array.from(seenSet);
    save.caughtSpecies = Array.from(caughtSet);
    const learnMsg =
      evoRes.newlyLearnedMovesCn.length > 0
        ? `，并领悟了新招式【${evoRes.newlyLearnedMovesCn.join('、')}】`
        : '';
    recordPendingSideEvent(save, {
      kind: 'item_evolve',
      summary: `【场外道具进化已完成】对「${evoRes.oldNameCn}」使用了 1 个【${meta.nameCn}】（背包已扣除），成功进化为「${evoRes.newNameCn}」（特性：${evoRes.newAbilityCn}${learnMsg}）！`,
      stateBefore,
      caughtSpeciesBefore,
      evolutionsCountBefore,
    });
    const autoMedals = applyAutoMedalUnlocks(save);
    const updated = store.writeSave(save);
    return res.json({
      save: updated,
      evolution: evoRes,
      newlyUnlockedMedals: autoMedals.newlyUnlocked,
      message: `✨ 使用了【${meta.nameCn}】，${evoRes.oldNameCn} 成功进化成了 ${evoRes.newNameCn}（特性：${evoRes.newAbilityCn}，HP上限 ${evoRes.oldMaxHp}→${evoRes.newMaxHp}${learnMsg}）！`,
    });
  }

  // 2. Rare Candy (+1 Level, unlocks level-up moves, checks evolution eligibility)
  if (meta.levelUp && meta.levelUp > 0) {
    if (mon.level >= 100) {
      return res.status(400).json({ error: `${monLabel} 已达到 Lv.100 满级，无需再使用【${meta.nameCn}】！` });
    }
    save.state.bag[bagLookupKey] -= 1;
    if (save.state.bag[bagLookupKey] <= 0) delete save.state.bag[bagLookupKey];

    const oldLv = mon.level;
    mon.level = Math.min(100, mon.level + meta.levelUp);
    mon.exp = 0;
    mon.nextLevelExp = Math.round(16 * mon.level + 0.6 * mon.level * mon.level);

    const newCalc = calculatePokemonStatsSummary(mon, cmdLv);
    const newMaxHp = Math.max(1, newCalc.stats.hp);
    const hpDelta = Math.max(1, newMaxHp - maxHp);
    mon.maxHp = newMaxHp;
    mon.currentHp = curHp <= 0 ? hpDelta : Math.min(newMaxHp, curHp + hpDelta);

    const hapMult =
      normalizePokeballId(mon.ballId || 'pokeball') === 'luxuryball' ||
      normalizeBagItemKey(mon.itemId || '') === 'soothebell'
        ? 2
        : 1;
    mon.happiness = Math.min(255, (mon.happiness ?? 70) + 4 * hapMult);

    const unlocked = getNewlyUnlockedLevelUpMoves(mon.speciesId, oldLv, mon.level);
    const newlyLearnedCn: string[] = [];
    if (unlocked.length > 0) {
      const pool = new Set(ensureLearnedMoves(mon));
      for (const mvId of unlocked) {
        if (!pool.has(mvId)) newlyLearnedCn.push(store.getMoveCn(mvId));
        pool.add(mvId);
        if (mon.moves.length < 4 && !mon.moves.includes(mvId)) {
          mon.moves.push(mvId);
        }
      }
      mon.learnedMoves = Array.from(pool);
    } else {
      mon.learnedMoves = ensureLearnedMoves(mon);
    }

    const readyEvos = getEvolutionCandidates(mon, save.state.bag).filter(c => c.ready && !c.heldEverstone);
    const learnStr = newlyLearnedCn.length > 0 ? `，学会了【${newlyLearnedCn.join('、')}】` : '';
    recordPendingSideEvent(save, {
      kind: 'item_use',
      summary: `【场外道具已使用】给 ${monLabel} 喂食了 1 颗【${meta.nameCn}】（背包已扣除），等级由 Lv.${oldLv} 提升至 Lv.${mon.level}${learnStr}。`,
      stateBefore,
    });
    const updated = store.writeSave(save);
    const evoHint =
      readyEvos.length > 0
        ? `（✨ 已满足进化为 ${readyEvos.map(c => c.targetNameCn).join('/')} 的条件，可点击详情页立即进化！）`
        : '';
    return res.json({
      save: updated,
      canEvolve: readyEvos.length > 0,
      message: `🍬 ${monLabel} 升到了 Lv.${mon.level}（HP ${mon.currentHp}/${mon.maxHp}${learnStr}）！${evoHint}`,
    });
  }

  // 2b. EV Vitamins (+10 EV, Gen 8/9 no-100-cap) & EV-Reducing Friendship Berries (-10 EV, +5 happiness)
  if (meta.evStat && meta.evDelta) {
    const statKey = meta.evStat;
    const statLabelMap: Record<string, string> = {
      hp: 'HP',
      atk: '攻击',
      def: '防御',
      spa: '特攻',
      spd: '特防',
      spe: '速度',
    };
    const statCn = statLabelMap[statKey] || statKey;
    const prevEvs = {
      hp: Math.max(0, Math.min(252, Math.floor(mon.evs?.hp || 0))),
      atk: Math.max(0, Math.min(252, Math.floor(mon.evs?.atk || 0))),
      def: Math.max(0, Math.min(252, Math.floor(mon.evs?.def || 0))),
      spa: Math.max(0, Math.min(252, Math.floor(mon.evs?.spa || 0))),
      spd: Math.max(0, Math.min(252, Math.floor(mon.evs?.spd || 0))),
      spe: Math.max(0, Math.min(252, Math.floor(mon.evs?.spe || 0))),
    };
    const prevVal = prevEvs[statKey];
    const prevTotal = prevEvs.hp + prevEvs.atk + prevEvs.def + prevEvs.spa + prevEvs.spd + prevEvs.spe;

    if (meta.evDelta > 0) {
      if (prevVal >= 252) {
        return res.status(400).json({ error: `${monLabel} 的【${statCn}】努力值已达单项上限 252，无需再使用【${meta.nameCn}】！` });
      }
      if (prevTotal >= 510) {
        return res.status(400).json({ error: `${monLabel} 的总努力值已达上限 510/510，如需调整请先喂食降努力树果！` });
      }
      const add = Math.min(meta.evDelta, 252 - prevVal, 510 - prevTotal);
      mon.evs = { ...prevEvs, [statKey]: prevVal + add };
      save.state.bag[bagLookupKey] -= 1;
      if (save.state.bag[bagLookupKey] <= 0) delete save.state.bag[bagLookupKey];

      const newMaxHp = Math.max(1, calculatePokemonStatsSummary(mon, cmdLv).stats.hp);
      if (statKey === 'hp') {
        const hpDiff = Math.max(0, newMaxHp - maxHp);
        mon.maxHp = newMaxHp;
        mon.currentHp = curHp > 0 ? Math.min(newMaxHp, curHp + hpDiff) : 0;
      } else {
        mon.maxHp = newMaxHp;
      }
      const nextTotal = prevTotal + add;
      recordPendingSideEvent(save, {
        kind: 'item_use',
        summary: `【场外营养剂已使用】对 ${monLabel} 使用了 1 瓶【${meta.nameCn}】（背包已扣除），${statCn}努力值由 ${prevVal} 提升至 ${prevVal + add}（总计 ${nextTotal}/510）。`,
        stateBefore,
      });
      const autoMedals = applyAutoMedalUnlocks(save);
      const updated = store.writeSave(save);
      return res.json({
        save: updated,
        newlyUnlockedMedals: autoMedals.newlyUnlocked,
        message: `💪 对 ${monLabel} 使用【${meta.nameCn}】成功！${statCn} 努力值 ${prevVal} → ${prevVal + add}（总计 ${nextTotal}/510）！`,
      });
    } else {
      const curHap = mon.happiness ?? 70;
      if (prevVal <= 0 && curHap >= 255) {
        return res.status(400).json({ error: `${monLabel} 的【${statCn}】努力值已为 0 且亲密度已满，无需使用【${meta.nameCn}】！` });
      }
      const drop = Math.min(prevVal, Math.abs(meta.evDelta));
      mon.evs = { ...prevEvs, [statKey]: prevVal - drop };
      const hapMult =
        normalizePokeballId(mon.ballId || 'pokeball') === 'luxuryball' ||
        normalizeBagItemKey(mon.itemId || '') === 'soothebell'
          ? 2
          : 1;
      const hapGain = (meta.happinessDelta || 5) * hapMult;
      mon.happiness = Math.min(255, curHap + hapGain);
      save.state.bag[bagLookupKey] -= 1;
      if (save.state.bag[bagLookupKey] <= 0) delete save.state.bag[bagLookupKey];

      const newMaxHp = Math.max(1, calculatePokemonStatsSummary(mon, cmdLv).stats.hp);
      mon.maxHp = newMaxHp;
      mon.currentHp = curHp > 0 ? Math.min(newMaxHp, curHp) : 0;

      const nextTotal = prevTotal - drop;
      const evPart = drop > 0 ? `${statCn} 努力值 ${prevVal} → ${prevVal - drop}（总计 ${nextTotal}/510），` : '';
      recordPendingSideEvent(save, {
        kind: 'item_use',
        summary: `【场外树果喂食已完成】给 ${monLabel} 喂食了 1 颗【${meta.nameCn}】（背包已扣除），${evPart}亲密度提升至 ${mon.happiness}/255。`,
        stateBefore,
      });
      const autoMedals = applyAutoMedalUnlocks(save);
      const updated = store.writeSave(save);
      return res.json({
        save: updated,
        newlyUnlockedMedals: autoMedals.newlyUnlocked,
        message: `🍒 喂食【${meta.nameCn}】成功！${monLabel} ${evPart}亲密度提升至 ${mon.happiness}/255！`,
      });
    }
  }

  // 3. Revive / Max Revive
  if (meta.revive) {
    if (curHp > 0) {
      return res.status(400).json({ error: `${monLabel} 并未濒死，无需使用【${meta.nameCn}】！` });
    }
    save.state.bag[bagLookupKey] -= 1;
    if (save.state.bag[bagLookupKey] <= 0) delete save.state.bag[bagLookupKey];
    const restored = Math.min(maxHp, Math.max(1, Math.round(maxHp * (meta.healPercent || 0.5))));
    mon.currentHp = restored;
    mon.status = '';
    recordPendingSideEvent(save, {
      kind: 'item_use',
      summary: `【场外伤药已使用】对濒死的 ${monLabel} 使用了 1 个【${meta.nameCn}】（背包已扣除），已苏醒并恢复至 ${restored}/${maxHp} HP。`,
      stateBefore,
    });
    const updated = store.writeSave(save);
    return res.json({
      save: updated,
      message: `💛 ${monLabel} 从濒死状态苏醒，体力恢复至 ${restored}/${maxHp} HP！`,
    });
  }

  // 4. HP Healing, Status Cure & Regional Specialty Treats (with happiness boost)
  if (meta.healHp || meta.healPercent || meta.cureStatus || (meta.happinessDelta && meta.happinessDelta > 0)) {
    if (curHp <= 0) {
      return res.status(400).json({ error: `${monLabel} 已处于濒死状态，请先使用【活力碎片】或【活力块】！` });
    }
    const needHp = Boolean((meta.healHp || meta.healPercent) && curHp < maxHp);
    const curSt = mon.status || '';
    const canCureThisStatus = Boolean(
      meta.cureStatus &&
      curSt &&
      (!meta.cureStatuses || meta.cureStatuses.includes(curSt)),
    );
    const curHap = mon.happiness ?? 70;
    const canBoostHap = Boolean(meta.happinessDelta && meta.happinessDelta > 0 && curHap < 255);
    if (!needHp && !canCureThisStatus && !canBoostHap) {
      return res.status(400).json({ error: `对 ${monLabel} 使用【${meta.nameCn}】没有任何效果（未消耗道具）。` });
    }
    save.state.bag[bagLookupKey] -= 1;
    if (save.state.bag[bagLookupKey] <= 0) delete save.state.bag[bagLookupKey];

    let nextHp = curHp;
    if (needHp) {
      const add = meta.healPercent ? Math.max(1, Math.round(maxHp * meta.healPercent)) : (meta.healHp || 0);
      nextHp = Math.min(maxHp, curHp + add);
      mon.currentHp = nextHp;
    }
    let curedNote = '';
    if (canCureThisStatus) {
      curedNote = '，解除了异常状态';
      mon.status = '';
    }
    let hapNote = '';
    if (canBoostHap && meta.happinessDelta) {
      const hapMult =
        normalizePokeballId(mon.ballId || 'pokeball') === 'luxuryball' ||
        normalizeBagItemKey(mon.itemId || '') === 'soothebell'
          ? 2
          : 1;
      mon.happiness = Math.min(255, curHap + meta.happinessDelta * hapMult);
      hapNote = `，亲密度升至 ${mon.happiness}/255`;
    }
    recordPendingSideEvent(save, {
      kind: 'item_use',
      summary: `【场外回复已完成】对 ${monLabel} 使用/喂食了 1 份【${meta.nameCn}】（背包已扣除）${needHp ? `，HP 已恢复至 ${nextHp}/${maxHp}` : ''}${curedNote}${hapNote}。`,
      stateBefore,
    });
    const updated = store.writeSave(save);
    return res.json({
      save: updated,
      message: `💊 对 ${monLabel} 使用了【${meta.nameCn}】${needHp ? `，HP 恢复至 ${nextHp}/${maxHp}` : ''}${curedNote}${hapNote}！`,
    });
  }

  return res.status(400).json({ error: `【${meta.nameCn}】不是消耗型回复/培育道具（如需装备携带请点击「携带」）` });
});

app.put('/api/saves/:id/pokemon/:uid/item', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  if (isSaveInActiveBattle(save.id)) {
    return res.status(400).json({ error: '对战进行中无法更换宝可梦的携带道具！' });
  }
  const mon = [...save.state.party, ...save.state.box].find(p => p.uid === req.params.uid);
  if (!mon) return res.status(404).json({ error: '未找到该宝可梦' });

  const stateBefore: TrainerStateSnapshot = JSON.parse(JSON.stringify(save.state));
  save.state.bag = consolidateBagRecord(save.state.bag);
  const requestedRaw = String(req.body?.itemId ?? '').trim();
  const nextKey = requestedRaw ? normalizeBagItemKey(requestedRaw) : '';
  const curKey = mon.itemId ? normalizeBagItemKey(mon.itemId) : '';
  const monLabel = mon.nickname || mon.nameCn;

  if (!nextKey) {
    if (!curKey) {
      return res.json({ save, message: `${monLabel} 当前没有携带任何道具` });
    }
    const oldCn = mon.itemCn || BAG_ITEM_CATALOG[curKey]?.nameCn || store.getItemCn(curKey);
    save.state.bag[curKey] = (save.state.bag[curKey] || 0) + 1;
    mon.itemId = '';
    mon.itemCn = '';
    save.state.bag = consolidateBagRecord(save.state.bag);
    recordPendingSideEvent(save, {
      kind: 'item_equip',
      summary: `【携带物调整已完成】已将 ${monLabel} 携带的【${oldCn}】卸下并放回背包。`,
      stateBefore,
    });
    const updated = store.writeSave(save);
    return res.json({
      save: updated,
      message: `已从 ${monLabel} 身上卸下【${oldCn}】并放回背包！`,
    });
  }

  if (nextKey === curKey) {
    return res.json({ save, message: `${monLabel} 已经携带了该道具` });
  }

  const catInfo = BAG_ITEM_CATALOG[nextKey];
  if (catInfo && (catInfo.category === 'key' || catInfo.category === 'ball')) {
    return res.status(400).json({ error: `【${catInfo.nameCn}】不可作为战斗携带道具装备！` });
  }
  if (parseTmBagKey(requestedRaw).isTm) {
    return res.status(400).json({ error: '技能机不可作为携带道具装备，请在背包点击「传授」！' });
  }
  const bagLookupKey = (save.state.bag[requestedRaw] || 0) > 0 ? requestedRaw : nextKey;
  if ((save.state.bag[bagLookupKey] || 0) <= 0) {
    return res.status(400).json({ error: '背包中没有该道具可携带！' });
  }

  // Deduct new item and return previous held item to bag
  save.state.bag[bagLookupKey] -= 1;
  if (save.state.bag[bagLookupKey] <= 0) delete save.state.bag[bagLookupKey];
  let swappedNote = '';
  if (curKey) {
    const oldCn = mon.itemCn || BAG_ITEM_CATALOG[curKey]?.nameCn || store.getItemCn(curKey);
    save.state.bag[curKey] = (save.state.bag[curKey] || 0) + 1;
    swappedNote = `（原携带的【${oldCn}】已退回背包）`;
  }
  const nextCn = catInfo?.nameCn || store.itemsById[nextKey]?.nameCn || requestedRaw;
  mon.itemId = nextKey;
  mon.itemCn = nextCn;
  save.state.bag = consolidateBagRecord(save.state.bag);
  recordPendingSideEvent(save, {
    kind: 'item_equip',
    summary: `【携带物调整已完成】已让 ${monLabel} 携带【${nextCn}】${swappedNote}（背包已同步扣除）。`,
    stateBefore,
  });
  const updated = store.writeSave(save);
  res.json({
    save: updated,
    message: `🎒 已让 ${monLabel} 携带【${nextCn}】！${swappedNote}`,
  });
});

// ---------- Undo Pending Out-of-Story Side-Event (Item Use / Evolution / Poffin / Module / Phone Chat) ----------
app.post('/api/saves/:id/side-events/undo', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const list = Array.isArray(save.pendingSideEvents) ? save.pendingSideEvents : [];
  if (list.length === 0) {
    return res.status(400).json({ error: '当前没有可撤回的本层场外操作记录' });
  }
  const requestedId = String(req.body?.eventId || '').trim();
  // Always undo from latest if no id or if requestedId is latest; if middle id has stateBefore, only allow LIFO state rollback for safety
  const idx = requestedId ? list.findIndex(e => e.id === requestedId) : list.length - 1;
  if (idx < 0) return res.status(404).json({ error: '未找到该条场外操作记录' });
  const target = list[idx];
  if (target.stateBefore && idx !== list.length - 1) {
    // Only block out-of-order undo if a later event ALSO mutated save.state
    const hasLaterStateMutation = list.slice(idx + 1).some(e => Boolean(e.stateBefore));
    if (hasLaterStateMutation) {
      return res.status(400).json({ error: '为保证道具与宝可梦数据严密一致，请按倒序先撤回最新一条道具/进化操作！' });
    }
  }

  if (target.stateBefore) {
    // If it was a phone module unlock, also roll back phone.unlockedModules
    if (target.kind === 'phone_module' && save.phone?.unlockedModules) {
      const matchedMod = PHONE_EXPANSION_MODULES.find(m => target.summary.includes(m.itemNameCn));
      if (matchedMod) {
        save.phone.unlockedModules = save.phone.unlockedModules.filter(id => id !== matchedMod.moduleId);
      }
    }
    save.state = JSON.parse(JSON.stringify(target.stateBefore));
    if (target.caughtSpeciesBefore) save.caughtSpecies = [...target.caughtSpeciesBefore];
    if (target.seenSpeciesBefore) save.seenSpecies = [...target.seenSpeciesBefore];
    if (typeof target.evolutionsCountBefore === 'number') save.evolutionsCount = target.evolutionsCountBefore;
  } else if (target.kind === 'phone_chat' && target.phoneThreadSnapshot && save.phone) {
    const thread = save.phone.chatThreads.find(t => t.id === target.phoneThreadSnapshot!.threadId);
    if (thread) {
      thread.messages = thread.messages.slice(0, Math.max(0, target.phoneThreadSnapshot.messageCountBefore));
    }
  }

  save.pendingSideEvents = list.filter((_, i) => i !== idx);
  const updated = store.writeSave(save);
  res.json({
    save: updated,
    message: `↩️ 已撤回：${target.summary.replace(/^【[^】]+】/, '')}`,
  });
});

// ---------- Berry Poffin Cooking Pot (树果宝芬料理 — Breeder bonus + IV breakthrough > 31!) ----------
app.post('/api/saves/:id/poffin/cook', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  if (isSaveInActiveBattle(save.id)) {
    return res.status(400).json({ error: '对战进行中无法架设宝芬料理炉！' });
  }
  const berryKeysRaw: string[] = Array.isArray(req.body?.berryKeys) ? req.body.berryKeys.map(String).filter(Boolean) : [];
  const targetUid = String(req.body?.targetUid || '').trim();
  if (berryKeysRaw.length < 2 || berryKeysRaw.length > 5) {
    return res.status(400).json({ error: '宝芬料理需要投入 2 ~ 5 颗树果进行调配！' });
  }
  const mon = save.state.party.find(p => p.uid === targetUid);
  if (!mon) return res.status(404).json({ error: '请选择一位同行队伍中的宝可梦品尝宝芬！' });

  const stateBefore: TrainerStateSnapshot = JSON.parse(JSON.stringify(save.state));
  save.state.bag = consolidateBagRecord(save.state.bag);

  // Verify berry availability & flavor profile
  const neededCounts: Record<string, number> = {};
  const berryNames: string[] = [];
  for (const rawKey of berryKeysRaw) {
    const norm = normalizeBagItemKey(rawKey);
    const bagKey = (save.state.bag[rawKey] || 0) > 0 ? rawKey : norm;
    const cat = BAG_ITEM_CATALOG[norm];
    const dexIt = store.itemsById[norm];
    const isBerryItem =
      Boolean(dexIt?.isBerry) ||
      ALL_POKEDEX_ITEMS_META[norm]?.cat === '树果' ||
      /果$/.test(cat?.nameCn || dexIt?.nameCn || rawKey);
    if (!isBerryItem) {
      return res.status(400).json({ error: `【${rawKey}】不是可用于熬制宝芬的树果！` });
    }
    neededCounts[bagKey] = (neededCounts[bagKey] || 0) + 1;
    berryNames.push(cat?.nameCn || dexIt?.nameCn || rawKey);
  }
  for (const [bKey, count] of Object.entries(neededCounts)) {
    if ((save.state.bag[bKey] || 0) < count) {
      return res.status(400).json({ error: `背包中的【${BAG_ITEM_CATALOG[bKey]?.nameCn || bKey}】数量不足（需要 ${count} 颗）！` });
    }
  }
  for (const [bKey, count] of Object.entries(neededCounts)) {
    save.state.bag[bKey] -= count;
    if (save.state.bag[bKey] <= 0) delete save.state.bag[bKey];
  }

  // Flavor -> Stat mapping (deterministic from berry ID hash + canonical flavor hints)
  const statPool: StatKey[] = ['atk', 'def', 'spa', 'spd', 'spe', 'hp'];
  const statWeights: Record<StatKey, number> = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
  berryKeysRaw.forEach(rawKey => {
    const id = normalizeBagItemKey(rawKey);
    const cat = BAG_ITEM_CATALOG[id];
    if (cat?.evStat) {
      statWeights[cat.evStat] += 3;
    } else if (/liechi|チイラ|枝荔/.test(id)) statWeights.atk += 4;
    else if (/ganlon|リュガ|龙睛/.test(id)) statWeights.def += 4;
    else if (/petaya|ヤタピ|龙火/.test(id)) statWeights.spa += 4;
    else if (/apicot|ズア|杏仔/.test(id)) statWeights.spd += 4;
    else if (/salac|カムラ|沙鳞/.test(id)) statWeights.spe += 4;
    else if (/sitrus|oran|文柚|橙橙|异奇|勿花/.test(id)) statWeights.hp += 3;
    else {
      let hash = 0;
      for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
      statWeights[statPool[hash % statPool.length]] += 2;
    }
  });

  const sortedStats = [...statPool].sort((a, b) => statWeights[b] - statWeights[a]);
  const distinctVariety = new Set(berryKeysRaw.map(k => normalizeBagItemKey(k))).size;
  const isBreeder = /培育|饲育|料理|厨/.test(save.state.trainer.identity || '');
  const threshold = Math.min(95, 55 + distinctVariety * 7 + (isBreeder ? 18 : 0));
  const check = evaluateD100Check(threshold);

  const boostCount = check.grade === 'crit_success' ? 3 : check.grade === 'success' ? 2 : check.grade === 'fail' ? 1 : 1;
  const boostAmount = check.grade === 'crit_success' ? 2 : check.grade === 'success' ? 1 : 1;
  const ivBoosts: Partial<Record<StatKey, number>> = {};
  if (check.grade !== 'crit_fail') {
    for (let i = 0; i < boostCount; i++) {
      const sk = sortedStats[i % sortedStats.length];
      const add = i === 0 ? boostAmount : 1;
      mon.ivs[sk] = Math.min(45, (mon.ivs[sk] ?? 15) + add); // Allows breaking past 31 IV limit up to 45!
      ivBoosts[sk] = (ivBoosts[sk] || 0) + add;
    }
  }
  const hapGain =
    (check.grade === 'crit_success' ? 28 : check.grade === 'success' ? 20 : check.grade === 'fail' ? 12 : 6) +
    (isBreeder ? 5 : 0);
  mon.happiness = Math.min(255, (mon.happiness ?? 70) + hapGain);

  const cmdLv = save.state.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL;
  const prevMax = mon.maxHp || 1;
  const newMax = Math.max(1, calculatePokemonStatsSummary(mon, cmdLv).stats.hp);
  mon.maxHp = newMax;
  if ((mon.currentHp ?? prevMax) > 0) {
    mon.currentHp = Math.min(newMax, (mon.currentHp ?? prevMax) + Math.max(0, newMax - prevMax));
  }

  const flavorTitleMap: Record<StatKey, string> = {
    atk: '辛辣浓香', def: '酸爽醇厚', spa: '涩香丝滑', spd: '微苦回甘', spe: '清甜酥脆', hp: '芳醇滋养',
  };
  const poffinName =
    check.grade === 'crit_success'
      ? `黄金大师级·${flavorTitleMap[sortedStats[0]]}宝芬`
      : check.grade === 'success'
        ? `顺滑上品·${flavorTitleMap[sortedStats[0]]}宝芬`
        : check.grade === 'fail'
          ? `家常风味·${flavorTitleMap[sortedStats[0]]}宝芬`
          : `微焦糊边宝芬`;

  const statCnMap: Record<StatKey, string> = {
    hp: 'HP', atk: '物攻', def: '物防', spa: '特攻', spd: '特防', spe: '速度',
  };
  const ivSummary = Object.entries(ivBoosts)
    .map(([k, v]) => `${statCnMap[k as StatKey]}个体值+${v}(现${mon.ivs[k as StatKey]})`)
    .join('、');
  const monLabel = mon.nickname || mon.nameCn;

  recordPendingSideEvent(save, {
    kind: 'poffin_cook',
    summary: `【宝芬料理已完成】消耗树果（${berryNames.join('、')}）熬制出「${poffinName}」（料理检定 D100=${check.roll}/${threshold} ${check.labelCn}）并喂给 ${monLabel}，亲密度+${hapGain}${ivSummary ? `，潜能突破：${ivSummary}` : ''}！`,
    stateBefore,
  });
  const autoMedals = applyAutoMedalUnlocks(save);
  void autoMedals;
  const updated = store.writeSave(save);
  res.json({
    save: updated,
    poffinName,
    roll: check.roll,
    gradeLabel: check.labelCn,
    ivBoosts,
    happinessGain: hapGain,
    message: `🍲 熬制出【${poffinName}】（D100=${check.roll} · ${check.labelCn}）！${monLabel} 大快朵颐，亲密度 +${hapGain}${ivSummary ? `，${ivSummary}` : ''}！`,
  });
});

// ---------- Smart Bag & Stale Quest Organizer (Local + Optional Sub-LLM) ----------
app.post('/api/saves/:id/organize-bag', async (req, res) => {
  try {
    const save = store.getSave(req.params.id);
    if (!save) return res.status(404).json({ error: '存档不存在' });
    const stateBefore: TrainerStateSnapshot = JSON.parse(JSON.stringify(save.state));

    const beforeKeys = Object.keys(save.state.bag || {});
    let nextBag = consolidateBagRecord(save.state.bag || {});
    const aiMapped: Record<string, string> = {};

    // Identify any remaining unknown custom Chinese keys (excluding valid TMs and known catalog items)
    const unknownKeys = Object.keys(nextBag).filter(
      k => !BAG_ITEM_CATALOG[k] && !store.itemsById[k] && !parseTmBagKey(k).isTm,
    );

    if (req.body?.useAi !== false && unknownKeys.length > 0) {
      const subAi = store.getEffectiveSummaryAiConfig() || store.getEffectiveJudgeAiConfig();
      if (subAi) {
        try {
          const prompt = `请将下列宝可梦RPG背包中的非标准道具名，映射为标准官方中文道具名（若是技能机请写成"技能机·招式中文名"；若属于剧情专属信物/通行证而非标准道具，保留原名）。仅输出 JSON 对象 {"原名": "标准名"}：\n${JSON.stringify(unknownKeys)}`;
          const aiRes = await generateWithAi(
            {
              ...subAi,
              stream: false,
              reasoningEffort: 'none',
              thinkingBudget: 0,
              maxTokens: Math.max(2048, subAi.maxTokens || 2048),
              temperature: 0.1,
            },
            [{ role: 'user', content: prompt }],
          );
          const jsonMatch = aiRes.text.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const parsedMap = JSON.parse(jsonMatch[0]) as Record<string, string>;
            const remappedBag: Record<string, number> = {};
            for (const [k, qty] of Object.entries(nextBag)) {
              const mapped = parsedMap[k];
              if (mapped && typeof mapped === 'string' && mapped.trim() && mapped.trim() !== k) {
                const canon = normalizeBagItemKey(mapped.trim());
                remappedBag[canon] = (remappedBag[canon] || 0) + qty;
                aiMapped[k] = BAG_ITEM_CATALOG[canon]?.nameCn || mapped.trim();
              } else {
                remappedBag[k] = (remappedBag[k] || 0) + qty;
              }
            }
            nextBag = consolidateBagRecord(remappedBag);
          }
        } catch {
          // Sub-LLM optional; local consolidation still succeeds cleanly
        }
      }
    }

    save.state.bag = nextBag;
    const mergedItemsCount = Math.max(0, beforeKeys.length - Object.keys(nextBag).length) + Object.keys(aiMapped).length;

    // Also prune quests whose target unique item/badge is ALREADY in the player's bag or badges!
    const ownedItemNames = new Set<string>();
    for (const [k, qty] of Object.entries(nextBag)) {
      if (qty <= 0) continue;
      ownedItemNames.add(k);
      if (BAG_ITEM_CATALOG[k]?.nameCn) ownedItemNames.add(BAG_ITEM_CATALOG[k].nameCn);
      if (store.itemsById[k]?.nameCn) ownedItemNames.add(store.itemsById[k].nameCn);
    }
    const hasZRing = ownedItemNames.has('zring') || ownedItemNames.has('Z手环') || ownedItemNames.has('Z强力手环');
    const shouldRetireQuest = (q: string): boolean => {
      if (hasZRing && /打造Z强力手环|打造Z手环|夺取辉石原矿|获取辉石原矿/.test(q)) return true;
      const quoted = q.match(/[『「【]([^』」】]{2,12})[』」】]/g) || [];
      for (const token of quoted) {
        const inner = token.slice(1, -1).trim();
        if (
          inner &&
          (ownedItemNames.has(inner) || ownedItemNames.has(normalizeBagItemKey(inner))) &&
          /(?:取得|获取|夺取|寻找|打造|锻造|领取)/.test(q)
        ) {
          return true;
        }
      }
      return false;
    };

    const prevSideCount = (save.state.quests.side || []).length;
    const prevLegendCount = (save.state.quests.legend || []).length;
    save.state.quests.side = (save.state.quests.side || []).filter(q => !shouldRetireQuest(q));
    save.state.quests.legend = (save.state.quests.legend || []).filter(q => !shouldRetireQuest(q));
    const archivedQuestsCount =
      (prevSideCount - save.state.quests.side.length) + (prevLegendCount - save.state.quests.legend.length);

    if (mergedItemsCount > 0 || archivedQuestsCount > 0) {
      recordPendingSideEvent(save, {
        kind: 'bag_organize',
        summary: `【背包与委托智能整理已完成】归并规范化了 ${mergedItemsCount} 项道具键名，并归档移除了 ${archivedQuestsCount} 条已完成目标的过期委托。`,
        stateBefore,
      });
    }
    const updated = store.writeSave(save);
    res.json({
      save: updated,
      mergedItemsCount,
      archivedQuestsCount,
      aiMapped,
      message:
        mergedItemsCount > 0 || archivedQuestsCount > 0
          ? `🧹 整理完成！归并标准道具 ${mergedItemsCount} 项，自动清理已完成委托 ${archivedQuestsCount} 条。`
          : '✨ 当前背包道具图标键名与委托列表均已处于最新规范状态！',
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

// ---------- Deed Aura Discovery Choice Picker (事迹感悟 · 新气场三选一) ----------
app.post('/api/saves/:id/aura-choices/pick', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const pending = save.pendingAuraChoices;
  if (!Array.isArray(pending) || pending.length === 0) {
    return res.status(400).json({ error: '当前没有待领取的新气场感悟选项' });
  }
  if (req.body?.dismiss) {
    save.pendingAuraChoices = undefined;
    const updated = store.writeSave(save);
    return res.json({ save: updated, message: '已暂存跳过本次气场感悟。' });
  }
  const choiceId = String(req.body?.choiceId || '').trim();
  const chosen = pending.find(c => c.id === choiceId) || pending[0];
  const stateBefore: TrainerStateSnapshot = JSON.parse(JSON.stringify(save.state));

  const normalized = normalizeAuraSpec(chosen);
  const existing = Array.isArray(save.state.trainer.auras) ? [...save.state.trainer.auras] : [];
  const dupIdx = existing.findIndex(a => a.id === normalized.id || a.title === normalized.title);
  if (dupIdx >= 0) existing[dupIdx] = normalized;
  else existing.push(normalized);

  save.state.trainer.auras = existing;
  save.state.trainer.activeAuraId = normalized.id;
  save.state.trainer.auraId = normalized.id;
  save.state.trainer.auraMode = 'custom';
  save.state.trainer.customAura = normalized;

  // Card Deed Milestone Command Level reward (S-rank deed +3, A-rank deed +2, B-rank +1)
  const cmdBonus = normalized.rank === 'S' ? 3 : normalized.rank === 'A' ? 2 : normalized.rank === 'B' ? 1 : 0;
  if (cmdBonus > 0) {
    save.state.trainer.commandLevel = Math.min(100, (save.state.trainer.commandLevel ?? 15) + cmdBonus);
  }
  save.pendingAuraChoices = undefined;
  recordPendingSideEvent(save, {
    kind: 'item_use',
    summary: `【新气场觉醒已选定】领悟并装备了 ${normalized.rank} 级气场【${normalized.title}】（${normalized.description}）${cmdBonus > 0 ? `，指挥等级提升 +${cmdBonus}` : ''}。`,
    stateBefore,
  });
  const updated = store.writeSave(save);
  res.json({
    save: updated,
    message: `✨ 成功觉醒并切换至 ${normalized.rank} 级气场【${normalized.title}】${cmdBonus > 0 ? `（指挥等级 +${cmdBonus}）` : ''}！`,
  });
});

// ---------- Partner 6-Stat Focus Customization ----------
app.put('/api/saves/:id/pokemon/:uid/partner-focus', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const mon = [...save.state.party, ...save.state.box].find(p => p.uid === req.params.uid);
  if (!mon) return res.status(404).json({ error: '未找到该宝可梦' });
  const validKeys = new Set<StatKey>(['hp', 'atk', 'def', 'spa', 'spd', 'spe']);
  const focus = (Array.isArray(req.body?.partnerFocus) ? req.body.partnerFocus : [])
    .map((x: unknown) => String(x) as StatKey)
    .filter((k: StatKey) => validKeys.has(k));
  mon.partnerFocus = Array.from(new Set<StatKey>(focus)).slice(0, 6);
  const cmdLv = save.state.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL;
  const prevMax = mon.maxHp || 1;
  const nextMax = Math.max(1, calculatePokemonStatsSummary(mon, cmdLv).stats.hp);
  mon.maxHp = nextMax;
  if ((mon.currentHp ?? prevMax) > 0) {
    mon.currentHp = Math.min(nextMax, Math.max(1, Math.round(((mon.currentHp ?? prevMax) / prevMax) * nextMax)));
  }
  res.json({ save: store.writeSave(save) });
});

// ---------- Manual Quest Complete / Archive ----------
app.post('/api/saves/:id/quests/complete', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const kind = req.body?.kind === 'legend' ? 'legend' : 'side';
  const questText = String(req.body?.questText || '').trim();
  if (!questText) return res.status(400).json({ error: '未指定要归档的任务内容' });
  const stateBefore: TrainerStateSnapshot = JSON.parse(JSON.stringify(save.state));
  const list = Array.isArray(save.state.quests[kind]) ? save.state.quests[kind] : [];
  save.state.quests[kind] = list.filter(q => q.trim() !== questText);
  recordPendingSideEvent(save, {
    kind: 'bag_organize',
    summary: `【委托归档确认】委托「${questText}」已结案/移除，后续楼层请勿再次将其写入活跃任务列表。`,
    stateBefore,
  });
  const updated = store.writeSave(save);
  res.json({
    save: updated,
    message: `✓ 已将委托「${questText.slice(0, 24)}${questText.length > 24 ? '…' : ''}」归档移除！`,
  });
});

// ---------- Dynamic Rivals Manager ----------
app.post('/api/saves/:id/rivals', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  if (!Array.isArray(save.state.rivals)) save.state.rivals = [];
  const action = req.body?.action === 'remove' ? 'remove' : 'upsert';
  if (action === 'remove') {
    const rid = String(req.body?.rivalId || '').trim();
    save.state.rivals = save.state.rivals.filter(r => r.id !== rid && r.name !== rid);
  } else {
    const raw = (req.body?.rival || {}) as Partial<RivalEntry>;
    const name = String(raw.name || '').trim();
    if (!name) return res.status(400).json({ error: '请填写劲敌名称' });
    const existingIdx = save.state.rivals.findIndex(r => (raw.id && r.id === raw.id) || r.name === name);
    const prev = existingIdx >= 0 ? save.state.rivals[existingIdx] : undefined;
    const starterSp = raw.starterSpeciesId ? store.findSpecies(raw.starterSpeciesId) : undefined;
    const entry: RivalEntry = {
      id: prev ? prev.id : raw.id || `rival_${Date.now()}`,
      name,
      title: String(raw.title || prev?.title || '宿命劲敌').trim(),
      region: String(raw.region || prev?.region || save.state.environment.region || '关都地区').trim(),
      persona: String(raw.persona || prev?.persona || '好胜执着、不断变强').trim(),
      starterSpeciesId: starterSp?.id || raw.starterSpeciesId || prev?.starterSpeciesId,
      badgesCount: typeof raw.badgesCount === 'number' ? raw.badgesCount : (prev?.badgesCount ?? 0),
      winsAgainstPlayer: typeof raw.winsAgainstPlayer === 'number' ? raw.winsAgainstPlayer : (prev?.winsAgainstPlayer ?? 0),
      lossesAgainstPlayer: typeof raw.lossesAgainstPlayer === 'number' ? raw.lossesAgainstPlayer : (prev?.lossesAgainstPlayer ?? 0),
      lastSeenLocation: raw.lastSeenLocation || prev?.lastSeenLocation || save.state.environment.location,
      statusNote: raw.statusNote ?? prev?.statusNote,
      knownTeam: Array.isArray(raw.knownTeam) ? raw.knownTeam : (prev?.knownTeam || []),
      isCustom: prev ? prev.isCustom : true,
    };
    if (existingIdx >= 0) save.state.rivals[existingIdx] = entry;
    else save.state.rivals.push(entry);

    if (!save.state.relationships[name]) {
      save.state.relationships[name] = {
        affinity: 45,
        note: `${entry.title || '宿命劲敌'}（${entry.persona || '旅途竞争对手'}）`,
      };
    }
  }
  const updated = store.writeSave(save);
  res.json({ save: updated, rivals: updated.state.rivals || [] });
});

// ---------- Player Gym Leader / Elite Four / Champion Official Duty Console ----------
app.post('/api/saves/:id/official-duty', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const action = String(req.body?.action || 'configure');
  const patch = (req.body?.duty || {}) as Partial<OfficialTrainerDutyState>;

  if (action === 'promote' || action === 'configure') {
    const leadType = save.state.party[0] ? store.findSpecies(save.state.party[0].speciesId)?.types?.[0] : undefined;
    const role = patch.role && patch.role !== 'none' ? patch.role : (save.state.officialDuty?.role || 'gym_leader');
    const region = patch.region || save.state.officialDuty?.region || save.state.environment.region || '关都地区';
    const gymName = patch.gymName || save.state.officialDuty?.gymName || `${save.state.environment.location}道馆`;
    const defaultTitle =
      role === 'champion'
        ? `${region}联盟冠军`
        : role === 'elite_four'
          ? `${region}联盟四天王`
          : `${gymName}馆主`;
    const nextDuty: OfficialTrainerDutyState = {
      role,
      region,
      title: patch.title?.trim() || save.state.officialDuty?.title || defaultTitle,
      gymName,
      specialtyType: patch.specialtyType || save.state.officialDuty?.specialtyType || leadType || 'Normal',
      homeFieldId: patch.homeFieldId || save.state.officialDuty?.homeFieldId || 'standard',
      defenseStreak: save.state.officialDuty?.defenseStreak ?? 0,
      totalDefenses: save.state.officialDuty?.totalDefenses ?? 0,
      stipendClaimedDate: save.state.officialDuty?.stipendClaimedDate,
      pendingChallenger: save.state.officialDuty?.pendingChallenger ?? null,
    };
    save.state.officialDuty = nextDuty;
    const specCn = nextDuty.specialtyType ? (TYPE_CN[nextDuty.specialtyType] || nextDuty.specialtyType) : '全属性';
    const fieldCn = nextDuty.homeFieldId ? (DYNAMIC_FIELDS[nextDuty.homeFieldId]?.nameCn || '标准对战场地') : '标准对战场地';
    const updated = store.writeSave(save);
    return res.json({
      save: updated,
      message: `🏛️ 已更新联盟任职档案：【${nextDuty.title}】（专精：${specCn} / 主场：${fieldCn}）！`,
    });
  }

  if (!save.state.officialDuty || save.state.officialDuty.role === 'none') {
    return res.status(400).json({ error: '当前尚未登记道馆馆主 / 四天王 / 冠军联盟职务！' });
  }

  if (action === 'claim_stipend') {
    const curDate = toCalendarMonthDay(save.state.environment.date);
    if (save.state.officialDuty.stipendClaimedDate === curDate) {
      return res.status(400).json({ error: `今日（${curDate}）的联盟津贴已经领取过了，请明日再来！` });
    }
    const stateBefore: TrainerStateSnapshot = JSON.parse(JSON.stringify(save.state));
    const stipend =
      save.state.officialDuty.role === 'champion'
        ? 15000
        : save.state.officialDuty.role === 'elite_four'
          ? 10000
          : 6000;
    save.state.trainer.money += stipend;
    save.state.officialDuty.stipendClaimedDate = curDate;
    recordPendingSideEvent(save, {
      kind: 'item_use',
      summary: `【联盟职务津贴已发放】于 ${curDate} 领取了联盟官方津贴 ₽${stipend.toLocaleString()}（当前资金已同步增加）。`,
      stateBefore,
    });
    const updated = store.writeSave(save);
    return res.json({
      save: updated,
      message: `💰 已领取今日联盟官方津贴 ₽${stipend.toLocaleString()}！`,
    });
  }

  if (action === 'generate_challenger') {
    const duty = save.state.officialDuty;
    const avgLv = Math.max(25, computeTrimmedPartyLevel(save.state.party));
    const tierKind: BattleKind =
      duty.role === 'champion' ? 'champion' : duty.role === 'elite_four' ? 'e4' : 'gym';
    const challengerPool =
      duty.role === 'champion'
        ? [
            { name: '大会优胜挑战者·苍太', title: '地区大会新科优胜者', team: ['dragonite', 'lucario', 'gardevoir', 'arcanine', 'gengar', 'milotic'] },
            { name: '跨区卫冕挑战者·凛音', title: '八徽章满勋精英训练家', team: ['metagross', 'salamence', 'volcarona', 'togekiss', 'weavile', 'rotomwash'] },
          ]
        : duty.role === 'elite_four'
          ? [
              { name: '联盟挑战者·修一', title: '冠军之路突破者', team: ['garchomp', 'infernape', 'staraptor', 'luxray', 'roserade'] },
              { name: '精英挑战者·美咲', title: '八徽章强攻训练家', team: ['gyarados', 'scizor', 'espeon', 'ampharos', 'tyranitar'] },
            ]
          : [
              { name: '徽章挑战者·健太', title: '巡礼新锐训练家', team: ['charmeleon', 'pikachu', 'gyarados', 'kadabra'] },
              { name: '道馆挑战者·遥香', title: '战术派巡礼训练家', team: ['combusken', 'breloom', 'swellow', 'gardevoir'] },
              { name: '精英挑战者·真司风青年', title: '高压强攻挑战者', team: ['electabuzz', 'magmar', 'ursaring', 'honchkrow'] },
            ];
    const picked = challengerPool[Math.floor(Math.random() * challengerPool.length)];
    const validTeam = picked.team
      .map(id => store.findSpecies(id)?.id)
      .filter((x): x is string => Boolean(x));
    const lvBase = duty.role === 'champion' ? Math.max(62, avgLv) : duty.role === 'elite_four' ? Math.max(54, avgLv - 2) : Math.max(24, avgLv - 3);
    const specCn = duty.specialtyType ? (TYPE_CN[duty.specialtyType] || duty.specialtyType) : '主场';
    const challengerBattlePayload = {
      saveId: save.id,
      kind: tierKind,
      opponentName: picked.name,
      opponentTitle: picked.title,
      opponentTactic: `针对【${specCn}】主场精心准备的破阵挑战战术`,
      speciesIds: validTeam,
      levels: validTeam.map((_, i) => lvBase + (i === validTeam.length - 1 ? 2 : 0)),
      fieldId: duty.homeFieldId || 'standard',
      isOfficialDutyDefense: true,
    };
    return res.json({
      save,
      challengerBattlePayload,
      message: `⚔️ 【${picked.title}】${picked.name} 登门发起正式守擂挑战！`,
    });
  }

  res.status(400).json({ error: '未知的联盟职务操作' });
});

// ---------- Card PC Box System (Non-Battle Mobile/Pokedex Remote Access) ----------
app.post('/api/saves/:id/box/deposit', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  if (isSaveInActiveBattle(save.id)) {
    return res.status(400).json({ error: '对战进行中无法使用盒子寄放系统，请等待战斗结束后再操作！' });
  }
  const { uid, boxIndex, boxSlot } = req.body as { uid?: string; boxIndex?: number; boxSlot?: number };
  const pIdx = save.state.party.findIndex(p => p.uid === uid);
  if (pIdx < 0) return res.status(404).json({ error: '该宝可梦不在当前队伍中' });
  const idProfile = resolveIdentityUiProfile(save.state.trainer.identity, save.state.trainer.origin);
  if (idProfile.isPokemonSelf && pIdx === 0) {
    return res.status(400).json({ error: '主角自身（1 号位本体）无法存入盒子/巢穴！' });
  }
  if (save.state.party.length <= 1) {
    return res.status(400).json({ error: '队伍至少需要保留 1 只随行宝可梦！如需替换请使用「互换」功能。' });
  }
  const remainingAlive = save.state.party.filter(
    (p, i) => i !== pIdx && (p.currentHp ?? p.maxHp ?? 1) > 0,
  );
  if (remainingAlive.length === 0) {
    return res.status(400).json({
      error: '随行队伍至少需要保留 1 只未濒死的可战斗宝可梦！请先治疗其他濒死队员或使用「互换」功能。',
    });
  }

  ensureBoxLayout(save.state);
  const occupied = new Set(save.state.box.map(m => `${m.boxIndex}:${m.boxSlot}`));
  const [mon] = save.state.party.splice(pIdx, 1);

  const cmdLv = save.state.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL;
  healPokemonForBox(mon, cmdLv);

  const prefBox = typeof boxIndex === 'number' && Number.isInteger(boxIndex) && boxIndex >= 0 ? boxIndex : 0;
  const prefSlotValid =
    typeof boxSlot === 'number' &&
    Number.isInteger(boxSlot) &&
    boxSlot >= 0 &&
    boxSlot < BOX_SLOTS_PER_PAGE &&
    !occupied.has(`${prefBox}:${boxSlot}`);

  if (prefSlotValid) {
    mon.boxIndex = prefBox;
    mon.boxSlot = boxSlot;
  } else {
    const pos = findFirstFreeBoxSlot(occupied, prefBox);
    mon.boxIndex = pos.boxIndex;
    mon.boxSlot = pos.boxSlot;
  }

  save.state.box.push(mon);
  ensureBoxLayout(save.state);
  res.json({ save: store.writeSave(save), deposited: mon });
});

app.post('/api/saves/:id/box/withdraw', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  if (isSaveInActiveBattle(save.id)) {
    return res.status(400).json({ error: '对战进行中无法从盒子取出宝可梦！' });
  }
  if (save.state.party.length >= 6) {
    return res.status(400).json({ error: '随行队伍已满 6 只！请先存入一只，或直接点击队伍成员进行「互换」。' });
  }
  const { uid } = req.body as { uid?: string };
  const bIdx = save.state.box.findIndex(p => p.uid === uid);
  if (bIdx < 0) return res.status(404).json({ error: '未在盒子中找到该宝可梦' });

  const [mon] = save.state.box.splice(bIdx, 1);
  delete mon.boxIndex;
  delete mon.boxSlot;
  save.state.party.push(mon);
  res.json({ save: store.writeSave(save), withdrawn: mon });
});

app.post('/api/saves/:id/box/swap', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  if (isSaveInActiveBattle(save.id)) {
    return res.status(400).json({ error: '对战进行中无法使用盒子交换队伍成员！' });
  }
  const { partyUid, boxUid } = req.body as { partyUid?: string; boxUid?: string };
  const pIdx = save.state.party.findIndex(p => p.uid === partyUid);
  const bIdx = save.state.box.findIndex(p => p.uid === boxUid);
  if (pIdx < 0 || bIdx < 0) {
    return res.status(404).json({ error: '未找到要互换的队伍或盒子宝可梦' });
  }
  const idProfile = resolveIdentityUiProfile(save.state.trainer.identity, save.state.trainer.origin);
  if (idProfile.isPokemonSelf && pIdx === 0) {
    return res.status(400).json({ error: '主角自身（1 号位本体）固定不可被互换离队！' });
  }

  ensureBoxLayout(save.state);
  const partyMon = save.state.party[pIdx];
  const boxMon = save.state.box[bIdx];
  const targetBoxIndex = boxMon.boxIndex ?? 0;
  const targetBoxSlot = boxMon.boxSlot ?? 0;

  healPokemonForBox(partyMon, save.state.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL);
  partyMon.boxIndex = targetBoxIndex;
  partyMon.boxSlot = targetBoxSlot;

  delete boxMon.boxIndex;
  delete boxMon.boxSlot;

  save.state.party[pIdx] = boxMon;
  save.state.box[bIdx] = partyMon;
  ensureBoxLayout(save.state);
  res.json({ save: store.writeSave(save) });
});

app.post('/api/saves/:id/box/move', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  if (isSaveInActiveBattle(save.id)) {
    return res.status(400).json({ error: '对战进行中无法整理盒子！' });
  }
  const { uid, targetBoxIndex, targetSlot } = req.body as {
    uid?: string;
    targetBoxIndex?: number;
    targetSlot?: number;
  };
  if (
    typeof targetBoxIndex !== 'number' ||
    !Number.isInteger(targetBoxIndex) ||
    targetBoxIndex < 0 ||
    typeof targetSlot !== 'number' ||
    !Number.isInteger(targetSlot) ||
    targetSlot < 0 ||
    targetSlot >= BOX_SLOTS_PER_PAGE
  ) {
    return res.status(400).json({ error: '目标箱号或格位不合法' });
  }

  ensureBoxLayout(save.state);
  const mon = save.state.box.find(p => p.uid === uid);
  if (!mon) return res.status(404).json({ error: '未在盒子中找到该宝可梦' });

  const oldBox = mon.boxIndex ?? 0;
  const oldSlot = mon.boxSlot ?? 0;
  const occupant = save.state.box.find(
    p => p.uid !== mon.uid && p.boxIndex === targetBoxIndex && p.boxSlot === targetSlot,
  );
  if (occupant) {
    occupant.boxIndex = oldBox;
    occupant.boxSlot = oldSlot;
  }
  mon.boxIndex = targetBoxIndex;
  mon.boxSlot = targetSlot;
  ensureBoxLayout(save.state);
  res.json({ save: store.writeSave(save) });
});

app.patch('/api/saves/:id/box/meta', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  ensureBoxLayout(save.state);

  const { boxNames, uid, boxNote } = req.body as {
    boxNames?: string[];
    uid?: string;
    boxNote?: string;
  };
  if (Array.isArray(boxNames) && boxNames.length > 0) {
    save.state.boxNames = boxNames.map((n, i) => String(n || '').trim() || `${i + 1}号箱`);
  }
  if (uid && typeof boxNote === 'string') {
    const mon = [...save.state.party, ...save.state.box].find(p => p.uid === uid);
    if (mon) mon.boxNote = boxNote.trim();
  }
  ensureBoxLayout(save.state);
  res.json({ save: store.writeSave(save) });
});

app.delete('/api/saves/:id/box/:uid', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  if (isSaveInActiveBattle(save.id)) {
    return res.status(400).json({ error: '对战进行中无法放生盒子宝可梦！' });
  }
  const idx = save.state.box.findIndex(p => p.uid === req.params.uid);
  if (idx < 0) return res.status(404).json({ error: '未在盒子中找到该宝可梦' });
  const [released] = save.state.box.splice(idx, 1);
  let returnedItemCn = '';
  if (released?.itemId) {
    const itemKey = normalizeBagItemKey(released.itemId);
    returnedItemCn = released.itemCn || BAG_ITEM_CATALOG[itemKey]?.nameCn || store.getItemCn(itemKey);
    save.state.bag[itemKey] = (save.state.bag[itemKey] || 0) + 1;
    save.state.bag = consolidateBagRecord(save.state.bag);
  }
  res.json({ save: store.writeSave(save), returnedItemCn: returnedItemCn || undefined });
});

app.post('/api/saves/:id/nearby-pokemon/scan', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const scanned = scanLocalNearbyPokemon(save.state);
  save.state.nearbyPokemon = scanned;
  const updated = store.writeSave(save);
  res.json({ save: updated, nearbyPokemon: scanned });
});

app.put('/api/saves/:id/pokemon/:uid/moves', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  if (isSaveInActiveBattle(save.id)) {
    return res.status(400).json({ error: '对战进行中无法更换招式，请在非战斗状态下调整出战配置！' });
  }
  const mon = [...save.state.party, ...save.state.box].find(p => p.uid === req.params.uid);
  if (!mon) return res.status(404).json({ error: '未找到该宝可梦' });

  const requested: string[] = Array.isArray(req.body?.moves) ? req.body.moves : [];
  const pool = ensureLearnedMoves(mon);
  const cleaned: string[] = [];
  for (const raw of requested) {
    const id = normalizeMoveId(raw) || String(raw || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!id) continue;
    if (!pool.includes(id)) {
      return res.status(400).json({ error: `招式【${store.getMoveCn(id)}】尚未掌握，请通过升级、技能机或招式教学学习后再装备！` });
    }
    if (!cleaned.includes(id)) cleaned.push(id);
  }
  if (cleaned.length < 1 || cleaned.length > 4) {
    return res.status(400).json({ error: '出战招式配置必须选择 1 ~ 4 个已掌握招式！' });
  }

  mon.moves = cleaned;
  mon.learnedMoves = pool;
  const updated = store.writeSave(save);
  res.json({ save: updated, activeMoves: mon.moves, learnedMoves: mon.learnedMoves });
});

// Note: Bag TM usage is intentionally handled via Story LLM narration + <state_patch>
// (itemsDelta -1 & learnMoves) rather than direct local mutation.

// ---------- Story Generation (SSE Streaming with Active StoryPresetPack) ----------
app.post('/api/story/turn', async (req, res) => {
  const { saveId, userInput } = req.body as { saveId: string; userInput: string };
  if (!saveId || !userInput?.trim()) {
    return res.status(400).json({ error: '缺少 saveId 或用户输入' });
  }
  const save = store.getSave(saveId);
  if (!save) return res.status(404).json({ error: '存档不存在' });

  const cfg = store.getConfig();
  const activePack = getPresetPack(cfg.activePresetId);
  const turnDiceSequence = generateTurnDiceSequence(12);
  const sealedSideEvents: FloorSideEvent[] = compactSideEventsForPrompt(
    (save.pendingSideEvents || []).map(ev => ({
      id: ev.id,
      kind: ev.kind,
      summary: ev.summary,
      timestamp: ev.timestamp,
    })),
  );
  const promptMessages = buildStoryPromptMessages(
    save,
    userInput.trim(),
    activePack,
    save.lastBattleSummary,
    turnDiceSequence,
    sealedSideEvents,
  );

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const sendSse = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  // Immediately push this turn's built-in CSPRNG dice sequence so player can verify AI obeys every roll
  sendSse('dice', { sequence: turnDiceSequence });

  try {
    const toolPayload = buildStoryToolCallPayload(promptMessages, cfg.ai.enableToolCall);
    const result = await generateWithAi(
      cfg.ai,
      toolPayload.messages,
      {
        onThought: delta => sendSse('thought', { delta }),
        onText: delta => sendSse('text', { delta }),
      },
      toolPayload.aiOptions,
    );

    const { parsed, statePatch, auraChoices } = parseAiStoryOutput(
      result.text,
      result.thought,
      activePack.features.autoApplyTlPatch,
    );
    if (!parsed.battleTrigger && !save.lastBattleSummary) {
      const inferred = inferFallbackBattleTriggerFromProse(parsed.prose, save);
      if (inferred) parsed.battleTrigger = inferred;
    }
    const updatedState = applyStatePatch(save.state, statePatch);
    reconcileProseGrantedItemsIfMissed(updatedState, parsed.prose, statePatch);
    autoHealPartyFromStoryIfMatched(updatedState, {
      userInput: userInput.trim(),
      prose: parsed.prose,
      patch: statePatch,
    });
    // Fallback local-window prose evolution detector so story evolutions ALWAYS update party HUD even without <state_patch> evolveTo!
    autoEvolvePartyFromStoryIfMatched(updatedState, parsed.prose);
    // 100% Script-driven Poké-Radar ecology refresh + prose wild Pokémon pinning
    updatedState.nearbyPokemon = refreshNearbyPokemonForFloor(updatedState, parsed.prose);

    const stateBeforeTurn = JSON.parse(JSON.stringify(save.state)) as TrainerStateSnapshot;
    const battleBeforeTurn = save.lastBattleSummary ? JSON.parse(JSON.stringify(save.lastBattleSummary)) : null;

    // 100% Script-driven Story Floor BGM routing (zero LLM tokens, 100% verified official Pokémon OST)
    if (!parsed.bgm) {
      parsed.bgm = autoSelectStoryFloorBgm({
        region: updatedState.environment.region,
        location: updatedState.environment.location,
        time: updatedState.environment.time,
        prose: parsed.prose,
        lastBattleKind: battleBeforeTurn?.battleKind ?? null,
        lastBattleWinner: battleBeforeTurn?.winner ?? null,
        badgesAddedCount: statePatch?.badgesAdd?.length || 0,
      }).bgmTag;
    }

    const userMsg = {
      id: `msg_${Date.now()}_u`,
      role: 'user' as const,
      timestamp: new Date().toISOString(),
      rawText: userInput.trim(),
      prose: userInput.trim(),
      attachedSideEvents: sealedSideEvents.length > 0 ? sealedSideEvents : undefined,
    };
    const isAbnormalFinish =
      result.finishReason && !/^(?:stop|end_turn)$/i.test(result.finishReason);

    const aiMsg = {
      id: `msg_${Date.now()}_a`,
      role: 'assistant' as const,
      timestamp: new Date().toISOString(),
      ...parsed,
      finishReason: isAbnormalFinish ? result.finishReason : undefined,
      diceSequence: turnDiceSequence,
      appliedStatePatch: statePatch || null,
      stateSnapshot: updatedState,
      stateSnapshotBefore: stateBeforeTurn,
      lastBattleSummaryBefore: battleBeforeTurn,
    };

    const turnSeenSet = new Set<number>(save.seenSpecies || []);
    for (const mon of [...updatedState.party, ...updatedState.box]) {
      if (mon?.speciesNum && mon.speciesNum > 0) turnSeenSet.add(mon.speciesNum);
    }
    const nextSaveObj: GameSave = {
      ...save,
      state: updatedState,
      messages: [...save.messages, userMsg, aiMsg],
      lastBattleSummary: null,
      seenSpecies: Array.from(turnSeenSet),
      pendingSideEvents: [],
      pendingAuraChoices: auraChoices && auraChoices.length > 0 ? auraChoices : save.pendingAuraChoices,
    };
    const autoMedals = applyAutoMedalUnlocks(nextSaveObj);
    if (autoMedals.newlyUnlocked.length > 0) {
      aiMsg.stateSnapshot = JSON.parse(JSON.stringify(nextSaveObj.state));
    }
    advanceNurseryEggs(nextSaveObj, 600);
    const updatedSave = store.writeSave(nextSaveObj);

    sendSse('done', { save: updatedSave, aiMessage: aiMsg, newlyUnlockedMedals: autoMedals.newlyUnlocked });
    res.end();

    // Non-blocking background Grand Story Summary roll-up via configured Sub-LLM
    void triggerBackgroundGrandSummaryIfNeeded(
      updatedSave.id,
      activePack.features.summaryWindowTurns || 10,
    );
  } catch (err: any) {
    sendSse('error', { message: err?.message || String(err) });
    res.end();
  }
});

// Delete single floor or roll back from a floor (?truncateFrom=true), with full timeline state rollback / replay!
app.delete('/api/saves/:id/messages/:msgId', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const idx = save.messages.findIndex(m => m.id === req.params.msgId);
  if (idx < 0) return res.status(404).json({ error: '未找到该楼层消息' });

  const truncateFrom = String(req.query.truncateFrom || '') === 'true';
  const removedMessages = truncateFrom ? save.messages.slice(idx) : [save.messages[idx]];
  const nextMessages = (truncateFrom ? save.messages.slice(0, idx) : save.messages.filter((_, i) => i !== idx)).map(m => ({ ...m }));

  let nextState: TrainerStateSnapshot = JSON.parse(JSON.stringify(save.state));
  let nextLastBattle = save.lastBattleSummary ?? null;
  let nextPendingSideEvents = Array.isArray(save.pendingSideEvents) ? [...save.pendingSideEvents] : [];
  let nextPendingAuraChoices = save.pendingAuraChoices;

  // Clear pendingAuraChoices if latest AI floor was removed
  if (nextPendingAuraChoices && removedMessages.some(m => m.role === 'assistant')) {
    nextPendingAuraChoices = undefined;
  }

  // Find baseline state right before idx
  let baselineBeforeIdx: TrainerStateSnapshot | null = null;
  for (let i = idx - 1; i >= 0; i--) {
    if (save.messages[i].stateSnapshot) {
      baselineBeforeIdx = JSON.parse(JSON.stringify(save.messages[i].stateSnapshot));
      break;
    }
  }
  if (!baselineBeforeIdx) {
    const earliestWithBefore = removedMessages.find(m => m.stateSnapshotBefore) || save.messages.slice(idx).find(m => m.stateSnapshotBefore);
    if (earliestWithBefore?.stateSnapshotBefore) {
      baselineBeforeIdx = JSON.parse(JSON.stringify(earliestWithBefore.stateSnapshotBefore));
    }
  }

  const hasLaterAssistantAfterIdx = !truncateFrom && save.messages.slice(idx + 1).some(m => m.role === 'assistant');

  if (!hasLaterAssistantAfterIdx) {
    // Trailing deletion (e.g. deleting latest assistant floor, deleting latest user+assistant pair one-by-one, or truncateFrom!)
    let restoredFromRemaining = false;
    for (let i = nextMessages.length - 1; i >= 0; i--) {
      if (nextMessages[i].stateSnapshot) {
        nextState = JSON.parse(JSON.stringify(nextMessages[i].stateSnapshot));
        restoredFromRemaining = true;
        break;
      }
    }
    if (!restoredFromRemaining && baselineBeforeIdx) {
      nextState = baselineBeforeIdx;
    }
    const firstRemovedAssistant = removedMessages.find(m => m.role === 'assistant');
    if (firstRemovedAssistant && firstRemovedAssistant.lastBattleSummaryBefore !== undefined) {
      nextLastBattle = firstRemovedAssistant.lastBattleSummaryBefore;
    }
    // If player deleted a trailing orphan user message that had sealed side-events (e.g. after deleting its AI reply),
    // restore those side-events to pendingSideEvents only if no AI reply remained for it
    const orphanUser =
      removedMessages.length === 1 && removedMessages[0].role === 'user' ? removedMessages[0] : null;
    if (orphanUser?.attachedSideEvents && orphanUser.attachedSideEvents.length > 0 && nextPendingSideEvents.length === 0) {
      nextPendingSideEvents = orphanUser.attachedSideEvents.map(ev => ({ ...ev }));
    }
  } else if (baselineBeforeIdx) {
    // Middle-floor deletion: replay subsequent assistant floors from baselineBeforeIdx so deleted floor's mutations (affinity, items, quests, evolutions) vanish!
    const removedAssistant = removedMessages.find(m => m.role === 'assistant');
    const removedRelBefore = removedAssistant?.stateSnapshotBefore?.relationships || baselineBeforeIdx.relationships || {};
    const removedRelAfter = removedAssistant?.stateSnapshot?.relationships || {};
    const taintedRelNames = new Set<string>();
    for (const [npc, relAfter] of Object.entries(removedRelAfter)) {
      const relBefore = removedRelBefore[npc];
      if (!relBefore || relBefore.affinity !== relAfter.affinity || relBefore.note !== relAfter.note) {
        taintedRelNames.add(npc);
      }
    }

    let runningState: TrainerStateSnapshot = JSON.parse(JSON.stringify(baselineBeforeIdx));
    for (let i = idx; i < nextMessages.length; i++) {
      const m = nextMessages[i];
      if (m.role !== 'assistant') continue;
      const beforeThisFloor = JSON.parse(JSON.stringify(runningState)) as TrainerStateSnapshot;
      if (m.appliedStatePatch !== undefined) {
        runningState = applyStatePatch(runningState, (m.appliedStatePatch || undefined) as any);
        reconcileProseGrantedItemsIfMissed(runningState, m.prose || '', (m.appliedStatePatch || undefined) as any);
      } else if (m.stateSnapshot) {
        // Legacy floor fallback (created prior to v1.10.0): adopt snapshot EXCEPT restore tainted NPC relationships untouched in this floor's prose
        const snapClone: TrainerStateSnapshot = JSON.parse(JSON.stringify(m.stateSnapshot));
        for (const npc of taintedRelNames) {
          if (!(m.prose || '').includes(npc)) {
            if (runningState.relationships[npc]) {
              snapClone.relationships[npc] = JSON.parse(JSON.stringify(runningState.relationships[npc]));
            } else {
              delete snapClone.relationships[npc];
            }
          }
        }
        runningState = snapClone;
      }
      nextMessages[i] = {
        ...m,
        stateSnapshotBefore: beforeThisFloor,
        stateSnapshot: JSON.parse(JSON.stringify(runningState)),
      };
    }
    nextState = runningState;
  }

  const updated = store.writeSave({
    ...save,
    state: nextState,
    messages: nextMessages,
    lastBattleSummary: nextLastBattle,
    pendingSideEvents: nextPendingSideEvents,
    pendingAuraChoices: nextPendingAuraChoices,
    storyChapters: pruneOrphanedStoryChapters(save.storyChapters, nextMessages),
  });
  res.json({ save: updated });
});

// Edit a story message floor (both user input and assistant prose) and persist for future LLM context
app.patch('/api/saves/:id/messages/:msgId', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const idx = save.messages.findIndex(m => m.id === req.params.msgId);
  if (idx < 0) return res.status(404).json({ error: '未找到该楼层消息' });

  const clean = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
  if (!clean) return res.status(400).json({ error: '修改内容不能为空' });

  const target = save.messages[idx];
  const hasBattleTag = /<(?:battle_trigger|battleTrigger|battle_start|trigger_battle|combat_trigger)\b/i.test(clean);
  let nextMsg = {
    ...target,
    prose: clean,
    rawText: clean,
  };
  if (target.role === 'assistant' && hasBattleTag) {
    const { parsed } = parseAiStoryOutput(clean, '', false);
    nextMsg = {
      ...nextMsg,
      prose: parsed.prose || clean,
      battleTrigger: parsed.battleTrigger,
    };
  }
  const nextMessages = save.messages.map((m, i) => (i === idx ? nextMsg : m));
  const updated = store.writeSave({
    ...save,
    messages: nextMessages,
  });
  res.json({ save: updated, message: nextMsg });
});

// Regenerate a story floor via SSE (supports latest or earlier AI floor, or trailing user floor)
app.post('/api/story/regenerate', async (req, res) => {
  const { saveId, messageId } = req.body as { saveId: string; messageId: string };
  if (!saveId || !messageId) {
    return res.status(400).json({ error: '缺少 saveId 或 messageId' });
  }
  const save = store.getSave(saveId);
  if (!save) return res.status(404).json({ error: '存档不存在' });

  const idx = save.messages.findIndex(m => m.id === messageId);
  if (idx < 0) return res.status(404).json({ error: '未找到要重新生成的楼层' });

  const target = save.messages[idx];
  let prefixMessages = save.messages.slice(0, idx);
  let preservedUserMsg: typeof save.messages[number] | null = null;
  let userInput = '';
  let baseState: TrainerStateSnapshot = JSON.parse(JSON.stringify(save.state));
  let baseLastBattle = save.lastBattleSummary ?? null;

  if (target.role === 'assistant') {
    if (target.stateSnapshotBefore) {
      baseState = JSON.parse(JSON.stringify(target.stateSnapshotBefore));
      if (target.lastBattleSummaryBefore !== undefined) {
        baseLastBattle = target.lastBattleSummaryBefore;
      }
    }
    const prev = idx > 0 ? save.messages[idx - 1] : null;
    if (prev && prev.role === 'user') {
      preservedUserMsg = prev;
      userInput = (prev.rawText || prev.prose || '').trim();
      prefixMessages = save.messages.slice(0, idx - 1);
    } else {
      userInput =
        (save.openingConfig?.openingPromptText || '').trim() ||
        '请顺着当前剧情语境与最新状态，重新精彩演绎这一幕。';
    }
  } else {
    // User floor regeneration (e.g. previous AI call failed)
    preservedUserMsg = target;
    userInput = (target.rawText || target.prose || '').trim();
    prefixMessages = save.messages.slice(0, idx);
  }

  if (!userInput) {
    return res.status(400).json({ error: '该楼层缺少可用于重新生成的玩家输入内容' });
  }

  const workingSave: GameSave = {
    ...save,
    state: baseState,
    messages: prefixMessages,
    lastBattleSummary: baseLastBattle,
  };

  const cfg = store.getConfig();
  const activePack = getPresetPack(cfg.activePresetId);
  const turnDiceSequence = generateTurnDiceSequence(12);
  const promptMessages = buildStoryPromptMessages(
    workingSave,
    userInput,
    activePack,
    baseLastBattle,
    turnDiceSequence,
    preservedUserMsg?.attachedSideEvents || [],
  );

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const sendSse = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const toolPayload = buildStoryToolCallPayload(promptMessages, cfg.ai.enableToolCall);
    const result = await generateWithAi(
      cfg.ai,
      toolPayload.messages,
      {
        onThought: delta => sendSse('thought', { delta }),
        onText: delta => sendSse('text', { delta }),
      },
      toolPayload.aiOptions,
    );

    const { parsed, statePatch, auraChoices } = parseAiStoryOutput(
      result.text,
      result.thought,
      activePack.features.autoApplyTlPatch,
    );
    if (!parsed.battleTrigger && !baseLastBattle) {
      const inferred = inferFallbackBattleTriggerFromProse(parsed.prose, { ...save, state: baseState });
      if (inferred) parsed.battleTrigger = inferred;
    }
    const updatedState = applyStatePatch(baseState, statePatch);
    reconcileProseGrantedItemsIfMissed(updatedState, parsed.prose, statePatch);
    autoHealPartyFromStoryIfMatched(updatedState, {
      userInput,
      prose: parsed.prose,
      patch: statePatch,
    });
    autoEvolvePartyFromStoryIfMatched(updatedState, parsed.prose);
    // 100% Script-driven Poké-Radar ecology refresh + prose wild Pokémon pinning
    updatedState.nearbyPokemon = refreshNearbyPokemonForFloor(updatedState, parsed.prose);

    // 100% Script-driven Story Floor BGM routing
    if (!parsed.bgm) {
      parsed.bgm = autoSelectStoryFloorBgm({
        region: updatedState.environment.region,
        location: updatedState.environment.location,
        time: updatedState.environment.time,
        prose: parsed.prose,
        lastBattleKind: baseLastBattle?.battleKind ?? null,
        lastBattleWinner: baseLastBattle?.winner ?? null,
        badgesAddedCount: statePatch?.badgesAdd?.length || 0,
      }).bgmTag;
    }

    const isAbnormalFinish =
      result.finishReason && !/^(?:stop|end_turn)$/i.test(result.finishReason);

    const newSwipe: import('../shared/types').StoryMessageSwipe = {
      id: `swipe_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      rawText: parsed.rawText,
      prose: parsed.prose,
      drafting: parsed.drafting,
      timePlace: parsed.timePlace,
      whisper: parsed.whisper,
      loreSearch: parsed.loreSearch,
      specialStatus: parsed.specialStatus,
      currentEvent: parsed.currentEvent,
      progressSummary: parsed.progressSummary,
      proofreadReport: parsed.proofreadReport,
      appliedPatches: parsed.appliedPatches,
      appliedStatePatch: statePatch || null,
      actionOptions: parsed.actionOptions,
      battleTrigger: parsed.battleTrigger,
      bgm: parsed.bgm,
      finishReason: isAbnormalFinish ? result.finishReason : undefined,
      diceSequence: turnDiceSequence,
      stateSnapshot: updatedState,
    };

    // Preserve same-floor multi-branch swipes when regenerating the latest assistant message
    const isLatestAssistant = target.role === 'assistant' && idx === save.messages.length - 1;
    let swipes: import('../shared/types').StoryMessageSwipe[] | undefined;
    let activeSwipeIndex: number | undefined;
    if (isLatestAssistant) {
      const existingSwipes: import('../shared/types').StoryMessageSwipe[] =
        Array.isArray(target.swipes) && target.swipes.length > 0
          ? [...target.swipes]
          : [
              {
                id: `swipe_${target.id}_0`,
                timestamp: target.timestamp,
                rawText: target.rawText,
                prose: target.prose,
                drafting: target.drafting,
                timePlace: target.timePlace,
                whisper: target.whisper,
                loreSearch: target.loreSearch,
                specialStatus: target.specialStatus,
                currentEvent: target.currentEvent,
                progressSummary: target.progressSummary,
                proofreadReport: target.proofreadReport,
                appliedPatches: target.appliedPatches,
                appliedStatePatch: target.appliedStatePatch,
                actionOptions: target.actionOptions,
                battleTrigger: target.battleTrigger,
                bgm: target.bgm,
                illustrations: target.illustrations,
                finishReason: target.finishReason,
                diceSequence: target.diceSequence,
                stateSnapshot: target.stateSnapshot,
              },
            ];
      swipes = [...existingSwipes, newSwipe];
      activeSwipeIndex = swipes.length - 1;
    }

    const aiMsg: import('../shared/types').ParsedStoryMessage = {
      id: isLatestAssistant ? target.id : `msg_${Date.now()}_a`,
      role: 'assistant' as const,
      timestamp: newSwipe.timestamp,
      ...parsed,
      finishReason: isAbnormalFinish ? result.finishReason : undefined,
      diceSequence: turnDiceSequence,
      appliedStatePatch: statePatch || null,
      stateSnapshot: updatedState,
      stateSnapshotBefore: baseState,
      lastBattleSummaryBefore: baseLastBattle,
      swipes,
      activeSwipeIndex,
    };

    const nextMessages = preservedUserMsg
      ? [...prefixMessages, preservedUserMsg, aiMsg]
      : [...prefixMessages, aiMsg];

    const regenSeenSet = new Set<number>(save.seenSpecies || []);
    for (const mon of [...updatedState.party, ...updatedState.box]) {
      if (mon?.speciesNum && mon.speciesNum > 0) regenSeenSet.add(mon.speciesNum);
    }
    const nextSaveObj: GameSave = {
      ...save,
      state: updatedState,
      messages: nextMessages,
      lastBattleSummary: null,
      seenSpecies: Array.from(regenSeenSet),
      pendingAuraChoices: auraChoices && auraChoices.length > 0 ? auraChoices : save.pendingAuraChoices,
      storyChapters: pruneOrphanedStoryChapters(save.storyChapters, nextMessages),
    };
    const autoMedals = applyAutoMedalUnlocks(nextSaveObj);
    if (autoMedals.newlyUnlocked.length > 0) {
      aiMsg.stateSnapshot = JSON.parse(JSON.stringify(nextSaveObj.state));
      if (aiMsg.swipes && typeof aiMsg.activeSwipeIndex === 'number' && aiMsg.swipes[aiMsg.activeSwipeIndex]) {
        aiMsg.swipes[aiMsg.activeSwipeIndex].stateSnapshot = aiMsg.stateSnapshot;
      }
    }
    const updatedSave = store.writeSave(nextSaveObj);

    sendSse('done', { save: updatedSave, aiMessage: aiMsg, newlyUnlockedMedals: autoMedals.newlyUnlocked });
    res.end();

    void triggerBackgroundGrandSummaryIfNeeded(
      updatedSave.id,
      activePack.features.summaryWindowTurns || 10,
    );
  } catch (err: any) {
    sendSse('error', { message: err?.message || String(err) });
    res.end();
  }
});

// ---------- Same-Floor Multi-Branch Swipe Switcher ----------
app.post('/api/saves/:id/messages/:msgId/swipe', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const msgIdx = save.messages.findIndex(m => m.id === req.params.msgId);
  if (msgIdx < 0) return res.status(404).json({ error: '未找到目标楼层' });

  const msg = save.messages[msgIdx];
  const swipes = Array.isArray(msg.swipes) ? msg.swipes : [];
  if (swipes.length <= 1) {
    return res.status(400).json({ error: '该楼层当前没有可切换的多分支版本' });
  }

  let nextIdx = Number(req.body?.index);
  const delta = Number(req.body?.delta);
  const curIdx = typeof msg.activeSwipeIndex === 'number' ? msg.activeSwipeIndex : swipes.length - 1;
  if (!Number.isFinite(nextIdx)) {
    nextIdx = Number.isFinite(delta) ? (curIdx + delta + swipes.length) % swipes.length : curIdx;
  }
  nextIdx = Math.max(0, Math.min(swipes.length - 1, Math.round(nextIdx)));

  // Persist current illustrations back to the outgoing swipe before switching
  if (swipes[curIdx] && msg.illustrations) {
    swipes[curIdx] = { ...swipes[curIdx], illustrations: msg.illustrations };
  }

  const chosen = swipes[nextIdx];
  const updatedMsg = {
    ...msg,
    timestamp: chosen.timestamp || msg.timestamp,
    rawText: chosen.rawText,
    prose: chosen.prose,
    drafting: chosen.drafting,
    timePlace: chosen.timePlace,
    whisper: chosen.whisper,
    loreSearch: chosen.loreSearch,
    specialStatus: chosen.specialStatus,
    currentEvent: chosen.currentEvent,
    progressSummary: chosen.progressSummary,
    proofreadReport: chosen.proofreadReport,
    appliedPatches: chosen.appliedPatches,
    appliedStatePatch: chosen.appliedStatePatch,
    actionOptions: chosen.actionOptions,
    battleTrigger: chosen.battleTrigger,
    bgm: chosen.bgm,
    illustrations: chosen.illustrations,
    finishReason: chosen.finishReason,
    diceSequence: chosen.diceSequence,
    stateSnapshot: chosen.stateSnapshot,
    swipes,
    activeSwipeIndex: nextIdx,
  };

  const nextMessages = [...save.messages];
  nextMessages[msgIdx] = updatedMsg;

  let nextState = save.state;
  if (msgIdx === save.messages.length - 1 && chosen.stateSnapshot) {
    nextState = JSON.parse(JSON.stringify(chosen.stateSnapshot));
  }

  const updatedSave = store.writeSave({
    ...save,
    state: nextState,
    messages: nextMessages,
  });
  res.json({ save: updatedSave, message: updatedMsg, activeSwipeIndex: nextIdx });
});

// ---------- Diagnostics, Trace Export & Storage Health Recovery ----------
app.get('/api/diagnostics/summary', (_req, res) => {
  res.json({
    traces: getRecentModelTraces(),
    storageHealth: store.inspectSavesStorageHealth(),
    backups: store.listSaveBackups(),
  });
});

app.get('/api/diagnostics/report', (_req, res) => {
  const cfg = store.getConfig();
  const storageHealth = store.inspectSavesStorageHealth();
  const markdown = buildRedactedDiagnosticsMarkdown({
    activeProvider: cfg.ai.provider,
    activeModel: cfg.ai.model,
    memoryRecallMode: cfg.memoryRecallMode || 'hybrid_local',
    contextTokenBudget: cfg.contextTokenBudget || 0,
    storageHealth,
  });
  res.json({ markdown });
});

app.post('/api/diagnostics/clear', (_req, res) => {
  clearModelTraces();
  res.json({ ok: true });
});

app.get('/api/saves/corrupted/:fileName/raw', (req, res) => {
  const raw = store.readCorruptedSaveRaw(req.params.fileName);
  if (raw === null) return res.status(404).json({ error: '未找到指定损坏存档文件' });
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${path.basename(req.params.fileName)}"`);
  res.send(raw);
});

app.post('/api/saves/backups/restore', (req, res) => {
  const fileName = String(req.body?.fileName || '').trim();
  if (!fileName) return res.status(400).json({ error: '缺少备份文件名' });
  const restored = store.restoreSaveFromBackup(fileName);
  if (!restored) return res.status(400).json({ error: '备份文件不存在或解析失败，无法恢复' });
  res.json({ ok: true, save: restored, saves: store.listSaves() });
});

// ---------- Character Visual Anchor Appearance Compression ----------
app.post('/api/illustration/compress-appearance', async (req, res) => {
  try {
    const { name, gender, description, outfit } = req.body || {};
    if (!String(description || '').trim() && !String(outfit || '').trim()) {
      return res.status(400).json({ error: '请先填写角色外貌或人设描述再提炼视觉锚点' });
    }
    const cfg = store.getConfig();
    const aiCfg = store.getEffectiveSummaryAiConfig() || cfg.ai;
    const visualAnchor = await compressCharacterVisualAnchor(
      {
        name: String(name || '角色'),
        gender: gender ? String(gender) : undefined,
        description: String(description || ''),
        outfit: outfit ? String(outfit) : undefined,
      },
      aiCfg,
    );
    res.json({ ok: true, visualAnchor });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || '外观标签提炼失败' });
  }
});

// ---------- Grand Story Chronicle (Script Auto-Summary & Manual Chapter Management) ----------
app.get('/api/saves/:id/story-chapters', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const cfg = store.getConfig();
  const pack = getPresetPack(cfg.activePresetId);
  const status = getUncoveredSummaryStatus(save, pack.features.summaryWindowTurns || 10);
  res.json({
    chapters: save.storyChapters || [],
    status,
  });
});

app.post('/api/saves/:id/story-chapters/generate', async (req, res) => {
  try {
    const save = store.getSave(req.params.id);
    if (!save) return res.status(404).json({ error: '存档不存在' });
    const cfg = store.getConfig();
    const effAi =
      store.getEffectiveSummaryAiConfig() ||
      (cfg.ai && cfg.ai.model ? cfg.ai : null);
    if (!effAi) {
      return res.status(400).json({
        error: '请先在「更多 / AI 设置」中配置可用的主 AI 或大总结子 LLM 接口！',
      });
    }
    const pack = getPresetPack(cfg.activePresetId);
    const windowTurns = pack.features.summaryWindowTurns || 10;
    const includeRecentWindow = req.body?.includeRecentWindow !== false;
    const chapter = await generateNextStoryChapterSummary(save, effAi, {
      summaryWindowTurns: windowTurns,
      batchTurns: cfg.summaryAi?.batchTurns || 15,
      includeRecentWindow,
    });
    if (!chapter) {
      return res.status(400).json({
        error: '当前没有尚未归档的剧情轮次（请推进几轮新剧情后再执行归档总结）。',
      });
    }
    const freshSave = store.getSave(save.id) || save;
    const nextChapters = [...(freshSave.storyChapters || []), chapter].map((c, idx) => ({
      ...c,
      chapterIndex: idx + 1,
    }));
    const updatedSave = store.writeSave({
      ...freshSave,
      storyChapters: nextChapters,
    });
    const status = getUncoveredSummaryStatus(updatedSave, windowTurns);
    res.json({ save: updatedSave, chapter, status });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.put('/api/saves/:id/story-chapters/:chapterId', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const chapters = Array.isArray(save.storyChapters) ? [...save.storyChapters] : [];
  const idx = chapters.findIndex(c => c.id === req.params.chapterId);
  if (idx < 0) return res.status(404).json({ error: '未找到该编年史章节' });

  const nextTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : chapters[idx].title;
  const nextContent = typeof req.body?.content === 'string' ? req.body.content.trim() : chapters[idx].content;
  if (!nextContent) return res.status(400).json({ error: '章节总结内容不能为空' });

  chapters[idx] = {
    ...chapters[idx],
    title: nextTitle || chapters[idx].title,
    content: nextContent,
  };
  const updatedSave = store.writeSave({
    ...save,
    storyChapters: chapters,
  });
  const pack = getPresetPack(store.getConfig().activePresetId);
  res.json({
    save: updatedSave,
    chapter: chapters[idx],
    status: getUncoveredSummaryStatus(updatedSave, pack.features.summaryWindowTurns || 10),
  });
});

app.delete('/api/saves/:id/story-chapters/:chapterId', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const nextChapters = (save.storyChapters || [])
    .filter(c => c.id !== req.params.chapterId)
    .map((c, idx) => ({ ...c, chapterIndex: idx + 1 }));
  const updatedSave = store.writeSave({
    ...save,
    storyChapters: nextChapters,
  });
  const pack = getPresetPack(store.getConfig().activePresetId);
  res.json({
    save: updatedSave,
    status: getUncoveredSummaryStatus(updatedSave, pack.features.summaryWindowTurns || 10),
  });
});

// ---------- Modded @pkmn/sim Battle Endpoints ----------
const activeBattleMetaById = new Map<string, { rivalId?: string; isOfficialDutyDefense?: boolean }>();

app.post('/api/battle/start', async (req, res) => {
  try {
    const { saveId, presetBattle, customConfig } = req.body || {};
    const save = saveId ? store.getSave(saveId) : null;
    if (save && syncWildTotemBossStatus(save.state)) {
      store.writeSave(save, { preserveUpdatedAt: true });
    }

    let config: BattleConfig;
    if (customConfig) {
      config = customConfig as BattleConfig;
    } else {
      if (
        save &&
        save.state.party.length > 0 &&
        presetBattle !== 'cynthia' &&
        !save.state.party.some(p => (p.currentHp ?? p.maxHp ?? 1) > 0)
      ) {
        return res.status(400).json({
          error:
            '随行宝可梦全员处于濒死状态（0 HP），无法进入战斗！请先在右侧「背包」使用活力碎片/活力块，或前往宝可梦中心恢复。',
        });
      }
      // Use player's party from current save, or a clean temporary exhibition squad if party is empty
      const playerTeam =
        save?.state.party && save.state.party.length > 0
          ? save.state.party
          : [
              createPokemonInstance('pikachu', 30, { isPartner: true, partnerTier: 'elite', moves: ['thunderbolt', 'quickattack', 'irontail', 'playrough'], happiness: 210 }),
              createPokemonInstance('charmeleon', 28, { moves: ['flamethrower', 'dragonbreath', 'slash', 'airslash'] }),
            ];

      const playerAura = save ? resolveTrainerAuras(save.state.trainer).active : null;
      const appCfg = store.getConfig();
      const enableEnemyPhysics =
        typeof req.body?.enableEnemyPhysics === 'boolean'
          ? req.body.enableEnemyPhysics
          : Boolean(appCfg.judgeAi?.enableEnemyPhysics);
      const explicitDiff = req.body?.aiDifficulty as BattleAiDifficulty | undefined;
      const globalDifficultyMode = normalizeBattleDifficultyMode(req.body?.difficultyMode || appCfg.battleAiMode);
      const savedCommandLevel = save ? Math.max(0, Math.min(100, Number(save.state.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL))) : null;
      const baseLv = Math.max(12, ...playerTeam.map(p => p.level));
      const partyTrimmedLvForAi = computeTrimmedPartyLevel(playerTeam);
      const requestedFormat: 'singles' | 'doubles' = req.body?.format === 'doubles' ? 'doubles' : 'singles';

      if (presetBattle === 'cynthia') {
        config = {
          kind: 'champion',
          format: requestedFormat,
          allowNoPP: true,
          allowMultiMechanics: true,
          playerName: save?.state.trainer.name || '训练家',
          playerCommandLevel: Math.max(savedCommandLevel ?? 75, 75),
          playerVitality: save?.state.trainer.vitality ?? 3,
          playerMaxVitality: save?.state.trainer.maxVitality ?? 3,
          playerAura,
          playerMechanicsLimit: 3,
          playerTeam: playerTeam.map(p => ({ ...p, level: Math.max(p.level, 65), isPartner: true, partnerTier: 'champion' })),
          opponentName: '竹兰',
          opponentTitle: '神奥冠军',
          opponentTactic: '📈 强化推队 · 全能压制与烈咬陆鲨剑舞反杀',
          opponentStyle: 'setup_sweep',
          opponentStyleLabel: '📈 强化推队',
          opponentTrainerId: 'champ_sinnoh_cynthia',
          rewardBadgeId: 'champ_sinnoh',
          opponentAura: BUILTIN_AURAS.find(a => a.id === 'aura_cynthia'),
          opponentMechanicsLimit: 3,
          opponentTeam: [
            createPokemonInstance('garchomp', 68, { isPartner: true, partnerTier: 'champion', moves: ['earthquake', 'dragonclaw', 'stoneedge', 'swordsdance'], itemId: 'lifeorb', teraType: 'Steel' }),
            createPokemonInstance('milotic', 66, { isPartner: true, partnerTier: 'champion', moves: ['scald', 'icebeam', 'recover', 'mirrorcoat'], itemId: 'leftovers', teraType: 'Fairy' }),
            createPokemonInstance('lucario', 67, { isPartner: true, partnerTier: 'champion', moves: ['closecombat', 'flashcannon', 'extremespeed', 'aurasphere'], teraType: 'Fighting' }),
          ],
          fieldId: 'ancient_ruins',
          canCatch: false,
          canRun: false,
          aiDifficulty: classifyOpponentAiArchetype({ kind: 'champion', explicitAiDifficulty: explicitDiff }),
          enableEnemyPhysics,
          bagItems: save?.state.bag || { fullrestore: 3, hyperpotion: 3 },
        };
      } else if (presetBattle === 'dialga') {
        config = {
          kind: 'boss_legendary',
          format: 'singles',
          allowNoPP: true,
          allowMultiMechanics: true,
          playerName: save?.state.trainer.name || '训练家',
          playerCommandLevel: Math.max(savedCommandLevel ?? 85, 85),
          playerVitality: save?.state.trainer.vitality ?? 3,
          playerMaxVitality: save?.state.trainer.maxVitality ?? 3,
          playerAura: BUILTIN_AURAS.find(a => a.id === 'aura_misty'),
          playerMechanicsLimit: 4,
          playerTeam: playerTeam.map(p => ({ ...p, level: Math.max(p.level, 72), isPartner: true, partnerTier: 'champion' })),
          opponentName: '帝牙卢卡',
          opponentTitle: '时间之神·传说降临',
          opponentTactic: '时空领域与两阶段锁血破盾',
          opponentAura: BUILTIN_AURAS.find(a => a.id === 'aura_dialga'),
          opponentMechanicsLimit: 2,
          opponentTeam: [
            createPokemonInstance('dialga', 78, { bossKind: 'legendary', moves: ['roaroftime', 'flashcannon', 'earthpower', 'thunder'], teraType: 'Steel' }),
          ],
          fieldId: 'ancient_ruins',
          canCatch: true,
          canRun: true,
          aiDifficulty: classifyOpponentAiArchetype({ kind: 'boss_legendary', explicitAiDifficulty: explicitDiff }),
          enableEnemyPhysics,
          bagItems: { ...(save?.state.bag || {}), ultraball: 10, masterball: 1, fullrestore: 5 },
        };
      } else if (presetBattle === 'wild') {
        const wildPool = ['eevee', 'riolu', 'gible', 'ralts', 'dratini', 'scizor', 'zoroark', 'mimikyu', 'tinkaton'];
        const chosen = req.body?.speciesIds?.[0] || wildPool[Math.floor(Math.random() * wildPool.length)];
        const lv = req.body?.levels?.[0] || Math.max(5, baseLv - 2);
        const isShiny = typeof req.body?.shiny === 'boolean' ? req.body.shiny : Math.random() < 0.15;
        config = {
          kind: 'wild',
          format: 'singles',
          allowNoPP: true,
          allowMultiMechanics: true,
          playerName: save?.state.trainer.name || '训练家',
          playerCommandLevel: savedCommandLevel ?? 35,
          playerVitality: save?.state.trainer.vitality ?? 3,
          playerMaxVitality: save?.state.trainer.maxVitality ?? 3,
          playerAura,
          playerMechanicsLimit: 2,
          playerTeam,
          opponentName: `野生${store.findSpecies(chosen)?.nameCn || chosen}`,
          opponentTitle: isShiny ? '闪光异色个体' : '野外遭遇',
          opponentTactic: '野生本能',
          opponentAura: BUILTIN_AURAS[0],
          opponentMechanicsLimit: 0,
          opponentTeam: [
            createPokemonInstance(chosen, lv, {
              shiny: isShiny,
              abilityId: isShiny ? 'hugepower' : undefined,
              isIllegalAbility: isShiny,
            }),
          ],
          fieldId: req.body?.fieldId || save?.state.environment.fieldId || 'dense_forest',
          canCatch: true,
          canRun: true,
          aiDifficulty: classifyOpponentAiArchetype({
            kind: 'wild',
            explicitAiDifficulty: explicitDiff,
            opponentName: req.body?.opponentName,
            opponentTitle: req.body?.opponentTitle,
            playerPartyLevel: partyTrimmedLvForAi,
          }),
          bagItems: save?.state.bag || { pokeball: 10, greatball: 5, ultraball: 3, quickball: 3, potion: 5 },
        };
      } else {
        // Check if battle targets an enabled DLC / DIY character (either explicitly by diyCharacterId or matched by opponentName from <battle_trigger>)
        const matchedDiyChar =
          (req.body?.diyCharacterId ? diyRegistry.getCharacterById(String(req.body.diyCharacterId)) : undefined) ||
          (req.body?.kind !== 'wild' && req.body?.opponentName ? diyRegistry.findEnabledCharacter(String(req.body.opponentName)) : undefined);

        if (matchedDiyChar && matchedDiyChar.team.length > 0 && (!req.body?.speciesIds || req.body.speciesIds.length === 0 || req.body?.diyCharacterId)) {
          const battleKind: BattleKind = req.body?.kind || 'trainer';
          const diyTeam = matchedDiyChar.team.map((tm, idx) =>
            createPokemonInstance(tm.speciesId, tm.level, {
              nickname: tm.nickname,
              abilityId: tm.abilityId,
              itemId: tm.itemId,
              moves: tm.moves,
              shiny: tm.shiny,
              isPartner: Boolean(tm.isPartner || idx === 0),
              partnerTier: tm.isPartner ? 'elite' : 'none',
            }),
          );
          const aiDiff: BattleAiDifficulty = classifyOpponentAiArchetype({
            kind: battleKind,
            explicitAiDifficulty: explicitDiff,
            diyAiDifficulty: matchedDiyChar.aiDifficulty,
            opponentName: matchedDiyChar.name,
            opponentTitle: req.body?.opponentTitle || matchedDiyChar.title,
            opponentTeam: diyTeam,
            playerPartyLevel: partyTrimmedLvForAi,
          });
          config = {
            kind: battleKind,
            format: requestedFormat,
            allowNoPP: true,
            allowMultiMechanics: true,
            playerName: save?.state.trainer.name || '训练家',
            playerCommandLevel: savedCommandLevel ?? 35,
            playerVitality: save?.state.trainer.vitality ?? 3,
            playerMaxVitality: save?.state.trainer.maxVitality ?? 3,
            playerAura,
            playerMechanicsLimit: 2,
            playerTeam,
            opponentName: matchedDiyChar.name,
            opponentTitle: req.body?.opponentTitle || matchedDiyChar.title,
            opponentTactic: req.body?.opponentTactic || matchedDiyChar.summary.slice(0, 48) || '专属战术联防',
            opponentAura: matchedDiyChar.aura || null,
            opponentMechanicsLimit: battleKind === 'champion' || battleKind === 'e4' ? 3 : battleKind === 'gym' ? 2 : 1,
            opponentTeam: diyTeam,
            fieldId: req.body?.fieldId || matchedDiyChar.fieldId || 'standard',
            canCatch: false,
            canRun: false,
            aiDifficulty: aiDiff,
            enableEnemyPhysics,
            bagItems: save?.state.bag || { superpotion: 3, fullrestore: 2 },
          };
        } else {
        // Match canonical 9-Region Gym Leaders / E4 / Champions / Orange League / Frontier Brains roster
        const matchedOfficial =
          req.body?.kind !== 'wild'
            ? findOfficialTrainerProfile(
                req.body?.opponentName,
                req.body?.opponentTitle,
                req.body?.locationName || save?.state.environment?.location,
                req.body?.kind,
              )
            : undefined;

        if (matchedOfficial) {
          const badgeCase = save ? resolveBadgeCase(save.state.trainer.badges, matchedOfficial.region) : null;
          const regionalBadgeCount = badgeCase
            ? (badgeCase.byRegionCounts?.[matchedOfficial.region as keyof typeof badgeCase.byRegionCounts]?.owned ?? badgeCase.totalGymOwned)
            : undefined;
          const partyTrimmedLv = computeTrimmedPartyLevel(playerTeam);
          const rawReqKind = String(req.body?.kind || '').trim();
          const locText = String(req.body?.locationName || save?.state.environment?.location || '');
          const isFinalVenue = /联盟|四天王|冠军殿堂|石英高原|白银山|彩悠|神奥联盟|N之城堡|拉纳基拉|宫门竞技场|蓝莓学园/.test(locText);

          let normalizedRequestedKind: BattleKind | undefined =
            rawReqKind === 'rival'
              ? 'trainer'
              : (['wild', 'trainer', 'gym', 'e4', 'champion', 'boss_legendary'].includes(rawReqKind)
                  ? (rawReqKind as BattleKind)
                  : undefined);

          const contextText = [
            req.body?.opponentName || '',
            req.body?.opponentTitle || '',
            req.body?.opponentTactic || '',
            req.body?.reason || '',
            locText,
          ].join(' ');

          const nemonaTruePowerRequested =
            matchedOfficial.id === 'rival_paldea_nemona' &&
            /全力|真本事|真正实力|原本的队伍|原本的主力|冠军主力|压箱底|不放水|不留手|中央广场决战/.test(contextText);

          // For staged antagonists (N) or level-matched Rivals outside final league/castle venues, normalize accidental 'champion'/'e4' trigger tags to 'trainer'
          if (
            !req.body?.isManualBattle &&
            !req.body?.fullPower &&
            !nemonaTruePowerRequested &&
            (matchedOfficial.roleClass === 'staged_foe' || matchedOfficial.roleClass === 'rival') &&
            normalizedRequestedKind !== 'gym' &&
            !isFinalVenue
          ) {
            if (matchedOfficial.roleClass === 'staged_foe' && matchedOfficial.earlyStages?.length) {
              const maxEarlyLv = Math.max(...matchedOfficial.earlyStages.map(s => s.maxRefLevel));
              if (partyTrimmedLv <= maxEarlyLv && (regionalBadgeCount ?? 0) < 7) {
                normalizedRequestedKind = 'trainer';
              }
            } else if (matchedOfficial.roleClass === 'rival' && (regionalBadgeCount ?? 0) < 8) {
              normalizedRequestedKind = 'trainer';
            }
          }

          const hasExplicitSpecies = Array.isArray(req.body?.speciesIds) && req.body.speciesIds.length > 0;
          const isExplicitManualRoster =
            (Boolean(req.body?.isManualBattle) || Boolean(req.body?.specialOverride)) && hasExplicitSpecies;

          const built = buildOfficialTrainerBattleSetup(matchedOfficial, {
            playerCommandLevel: savedCommandLevel ?? DEFAULT_START_COMMAND_LEVEL,
            playerBaseLevel: baseLv,
            playerParty: playerTeam,
            playerPartyLevel: partyTrimmedLv,
            regionalBadgeCount,
            fullPower: Boolean(req.body?.fullPower),
            requestedKind: normalizedRequestedKind,
            explicitCustomRoster: isExplicitManualRoster,
            manualRefLevel:
              req.body?.isManualBattle && typeof req.body?.manualRefLevel === 'number'
                ? Number(req.body.manualRefLevel)
                : undefined,
            contextText,
            overrideSpeciesIds: hasExplicitSpecies ? req.body.speciesIds : undefined,
            overrideLevels: Array.isArray(req.body?.levels) ? req.body.levels : undefined,
            overrideFieldId: req.body?.fieldId,
            overrideTitle: req.body?.opponentTitle,
            overrideTactic: req.body?.opponentTactic,
            overrideAuraId: req.body?.auraId,
          });
          const isSignatureDoubles =
            matchedOfficial.id === 'gym_hoenn_tate_liza' || matchedOfficial.id === 'gym_galar_raihan';
          const officialFormat: 'singles' | 'doubles' =
            req.body?.format === 'doubles' || (req.body?.format !== 'singles' && isSignatureDoubles && playerTeam.length >= 2)
              ? 'doubles'
              : 'singles';
          config = {
            kind: built.kind,
            format: officialFormat,
            allowNoPP: true,
            allowMultiMechanics: true,
            playerName: save?.state.trainer.name || '训练家',
            playerCommandLevel: savedCommandLevel ?? DEFAULT_START_COMMAND_LEVEL,
            playerVitality: save?.state.trainer.vitality ?? 3,
            playerMaxVitality: save?.state.trainer.maxVitality ?? 3,
            playerAura,
            playerMechanicsLimit: built.kind === 'champion' || built.kind === 'e4' ? 3 : 2,
            playerTeam,
            opponentName: built.opponentName,
            opponentTitle: built.opponentTitle,
            opponentTactic: built.opponentTactic,
            opponentStyle: built.opponentStyle,
            opponentStyleLabel: built.opponentStyleLabel,
            opponentPreferredMechanic: built.opponentPreferredMechanic,
            opponentSignatureMoves: built.opponentSignatureMoves,
            opponentTrainerId: built.opponentTrainerId,
            rewardBadgeId: built.rewardBadgeId,
            opponentAura: built.opponentAura,
            opponentBossAura: built.opponentBossAura,
            opponentMechanicsLimit: built.opponentMechanicsLimit,
            opponentTeam: built.opponentTeam,
            fieldId: built.fieldId,
            canCatch: false,
            canRun: false,
            aiDifficulty: classifyOpponentAiArchetype({
              kind: built.kind,
              explicitAiDifficulty: explicitDiff,
              officialProfile: matchedOfficial,
              opponentName: built.opponentName,
              opponentTitle: built.opponentTitle,
              opponentTeam: built.opponentTeam,
              playerPartyLevel: partyTrimmedLv,
            }),
            enableEnemyPhysics,
            bagItems: save?.state.bag || { superpotion: 3, fullrestore: 2 },
          };
        } else {
        // Check if opponent matches a saved Dynamic Rival in save.state.rivals!
        const matchedRival =
          req.body?.kind !== 'wild' && save?.state.rivals?.length && req.body?.opponentName
            ? save.state.rivals.find(
                r =>
                  r.name === String(req.body.opponentName).trim() ||
                  String(req.body.opponentName).includes(r.name),
              )
            : undefined;
        if (matchedRival) {
          const rankOrder: Record<string, number> = { C: 1, B: 2, A: 3, S: 4 };
          let highestRank: 'C' | 'B' | 'A' | 'S' = 'C';
          for (const a of save?.state.trainer.auras || []) {
            if ((rankOrder[a.rank] || 1) > (rankOrder[highestRank] || 1)) highestRank = a.rank;
          }
          const builtRival = buildDynamicRivalBattleSetup(matchedRival, {
            playerParty: playerTeam,
            playerHighestAuraRank: highestRank,
            overrideFieldId: req.body?.fieldId || save?.state.environment.fieldId,
          });
          config = {
            kind: builtRival.kind,
            format: requestedFormat,
            allowNoPP: true,
            allowMultiMechanics: true,
            playerName: save?.state.trainer.name || '训练家',
            playerCommandLevel: savedCommandLevel ?? DEFAULT_START_COMMAND_LEVEL,
            playerVitality: save?.state.trainer.vitality ?? 3,
            playerMaxVitality: save?.state.trainer.maxVitality ?? 3,
            playerAura,
            playerMechanicsLimit: 2,
            playerTeam,
            opponentName: builtRival.opponentName,
            opponentTitle: builtRival.opponentTitle,
            opponentTactic: builtRival.opponentTactic,
            opponentStyle: builtRival.opponentStyle,
            opponentStyleLabel: builtRival.opponentStyleLabel,
            opponentPreferredMechanic: builtRival.opponentPreferredMechanic,
            opponentTrainerId: builtRival.opponentTrainerId,
            opponentAura: builtRival.opponentAura,
            opponentMechanicsLimit: builtRival.opponentMechanicsLimit,
            opponentTeam: builtRival.opponentTeam,
            fieldId: builtRival.fieldId,
            canCatch: false,
            canRun: false,
            aiDifficulty: classifyOpponentAiArchetype({
              kind: builtRival.kind,
              explicitAiDifficulty: explicitDiff,
              isDynamicRival: true,
              opponentName: builtRival.opponentName,
              opponentTitle: builtRival.opponentTitle,
              opponentTeam: builtRival.opponentTeam,
            }),
            enableEnemyPhysics,
            bagItems: save?.state.bag || { superpotion: 3, fullrestore: 2 },
          };
        } else {
        const battleKind: BattleKind = req.body?.kind || 'trainer';
        const nearbyPool = (save?.state.nearbyPokemon || [])
          .map(n => store.findSpecies(n.speciesId || n.nameCn)?.id)
          .filter((x): x is string => Boolean(x));
        const fallbackSpecies =
          battleKind === 'wild'
            ? [nearbyPool[0] || 'eevee']
            : nearbyPool.length >= 2
              ? nearbyPool.slice(0, 2)
              : ['eevee', 'growlithe'];
        const rawSpeciesInput: string[] =
          Array.isArray(req.body?.speciesIds) && req.body.speciesIds.length > 0
            ? req.body.speciesIds
            : fallbackSpecies;
        const customSpecies: string[] = rawSpeciesInput
          .map(sid => store.findSpecies(String(sid))?.id || String(sid).trim())
          .filter(Boolean);
        const customLevels: number[] = Array.isArray(req.body?.levels) ? req.body.levels : [];
        const oppAura =
          battleKind === 'wild'
            ? null
            : matchedDiyChar?.aura || BUILTIN_AURAS.find(a => a.id === (req.body?.auraId || '')) || null;
        const oppIdentifyText = `${req.body?.opponentName || ''} ${req.body?.opponentTitle || ''}`;
        const isVillainGrunt =
          battleKind === 'trainer' &&
          (/火箭队|熔岩队|海洋队|银河队|等离子队|闪焰队|骷髅队|以太基金会|天星队|呐喊团|盗猎|偷猎/.test(oppIdentifyText) ||
            /手下|小兵|杂兵|团员|喽啰|Grunt/i.test(oppIdentifyText));
        const isEliteVillainGuard = isVillainGrunt && /精锐|高级|护卫|小队长|队长|分队长|特工|暗影精锐|干部候补/.test(oppIdentifyText);
        const gruntLevelCap = isEliteVillainGuard ? 45 : 38;
        const effectiveCustomSpecies = isVillainGrunt && !req.body?.isManualBattle ? customSpecies.slice(0, 3) : customSpecies;
        const oppMechLimit =
          battleKind === 'wild' || isVillainGrunt
            ? 0
            : battleKind === 'trainer'
              ? 1
              : battleKind === 'champion' || battleKind === 'e4'
                ? 3
                : 2;
        const alivePlayerCount = playerTeam.filter(p => (p.currentHp ?? p.maxHp ?? 1) > 0).length;
        const effectiveFormat: 'singles' | 'doubles' =
          req.body?.format === 'doubles'
            ? 'doubles'
            : req.body?.format === 'singles'
              ? 'singles'
              : battleKind === 'wild' && customSpecies.length >= 2 && alivePlayerCount >= 2
                ? 'doubles'
                : 'singles';
        const defaultOpponentName =
          battleKind === 'wild'
            ? customSpecies.length >= 2
              ? `野生${customSpecies.slice(0, 2).map(id => store.findSpecies(id)?.nameCn || id).join(' & ')}`
              : `野生${store.findSpecies(customSpecies[0])?.nameCn || customSpecies[0]}`
            : '旅途训练家';
        const defaultOpponentTitle =
          battleKind === 'wild'
            ? customSpecies.length >= 2
              ? '野生群战遭遇'
              : '野外遭遇'
            : battleKind === 'gym'
              ? '道馆馆主'
              : battleKind === 'e4'
                ? '四天王'
                : battleKind === 'champion'
                  ? '地区冠军'
                  : battleKind === 'boss_legendary'
                    ? '传说降临'
                    : '宝可梦训练家';
        const builtCustomTeam = effectiveCustomSpecies.map((sid, idx) => {
          const rawLv =
            req.body?.isManualBattle && customLevels[idx]
              ? customLevels[idx]
              : customLevels[idx] || Math.max(8, baseLv + idx * 2);
          const finalLv =
            isVillainGrunt && !req.body?.isManualBattle
              ? Math.max(8, Math.min(gruntLevelCap, rawLv))
              : rawLv;
          return createPokemonInstance(sid, finalLv, {
            isPartner: battleKind !== 'wild' && !isVillainGrunt && idx === effectiveCustomSpecies.length - 1,
            partnerTier: battleKind === 'champion' ? 'champion' : battleKind === 'e4' ? 'e4' : battleKind === 'gym' ? 'gym' : 'none',
          });
        });
        const resolvedCustomName = req.body?.opponentName || matchedDiyChar?.name || defaultOpponentName;
        const resolvedCustomTitle = req.body?.opponentTitle || matchedDiyChar?.title || defaultOpponentTitle;
        config = {
          kind: battleKind,
          format: effectiveFormat,
          allowNoPP: true,
          allowMultiMechanics: true,
          playerName: save?.state.trainer.name || '训练家',
          playerCommandLevel: savedCommandLevel ?? 35,
          playerVitality: save?.state.trainer.vitality ?? 3,
          playerMaxVitality: save?.state.trainer.maxVitality ?? 3,
          playerAura,
          playerMechanicsLimit: 2,
          playerTeam,
          opponentName: resolvedCustomName,
          opponentTitle: resolvedCustomTitle,
          opponentTactic: req.body?.opponentTactic || (battleKind === 'wild' ? '野生本能' : '战术压制与联防'),
          opponentAura: oppAura,
          opponentMechanicsLimit: oppMechLimit,
          opponentTeam: builtCustomTeam,
          fieldId: req.body?.fieldId || matchedDiyChar?.fieldId || save?.state.environment?.fieldId || 'standard',
          canCatch: battleKind === 'wild' || battleKind === 'boss_legendary',
          canRun: battleKind === 'wild' || battleKind === 'boss_legendary',
          aiDifficulty: classifyOpponentAiArchetype({
            kind: battleKind,
            explicitAiDifficulty: explicitDiff,
            diyAiDifficulty: matchedDiyChar?.aiDifficulty,
            opponentName: resolvedCustomName,
            opponentTitle: resolvedCustomTitle,
            opponentTeam: builtCustomTeam,
            playerPartyLevel: partyTrimmedLvForAi,
          }),
          enableEnemyPhysics,
          bagItems: save?.state.bag || { superpotion: 3, fullrestore: 2 },
        };
        }
        }
        }
      }
    }

    if (!config.aiEngineId) {
      config.aiEngineId = store.getConfig().battleAiEngineId || 'builtin_tactical_v2';
    }
    if (!config.difficultyMode) {
      config.difficultyMode = normalizeBattleDifficultyMode(req.body?.difficultyMode || store.getConfig().battleAiMode);
    }
    if (save) {
      config.playerHabits = save.state.playerBattleHabits || null;
      config.locationName = req.body?.locationName || save.state.environment.location;
      config.timeOfDay = req.body?.timeOfDay || save.state.environment.time;
      if (typeof req.body?.targetInWater === 'boolean') {
        config.targetInWater = req.body.targetInWater;
      }
      if (typeof req.body?.isDarkOrCave === 'boolean') {
        config.isDarkOrCave = req.body.isDarkOrCave;
      }
      const ownedNums = new Set<number>();
      for (const m of [...save.state.party, ...save.state.box]) {
        if (m.speciesNum && m.speciesNum > 0) ownedNums.add(m.speciesNum);
      }
      for (const h of listHomePokemon()) {
        if (h.pokemon?.speciesNum && h.pokemon.speciesNum > 0) ownedNums.add(h.pokemon.speciesNum);
      }
      config.ownedSpeciesNums = Array.from(ownedNums);
    }

    // Tag Battle / Multi-Battle Anti-Abuse Gatekeeper & 4-Tier Partner Roster Builder
    const requestedAllyName = String(req.body?.allyName ?? config.allyName ?? '').trim();
    if (requestedAllyName && !customConfig) {
      const refPlayerLv = computeTrimmedPartyLevel(config.playerTeam);
      config.opponentTeam = ensureDuoOpponentTeamForTag({
        kind: config.kind,
        opponentName: config.opponentName,
        opponentTitle: config.opponentTitle,
        isMultiOpponent: Boolean(req.body?.isMultiOpponent),
        opponentTeam: config.opponentTeam,
        referenceLevel: refPlayerLv,
      });

      const alivePlayerMons = config.playerTeam.filter(p => (p.currentHp ?? p.maxHp ?? 1) > 0).length;
      const eligibility = evaluateTagBattleEligibility({
        allyName: requestedAllyName,
        playerName: config.playerName,
        opponentName: config.opponentName,
        opponentTitle: config.opponentTitle,
        opponentTrainerId: config.opponentTrainerId,
        isMultiOpponent: Boolean(req.body?.isMultiOpponent),
        allowSoloTrainerTag: Boolean(req.body?.manualTagOverride),
        kind: config.kind,
        fullPower: Boolean(req.body?.fullPower || config.fullPower),
        isOfficialDutyDefense: Boolean(req.body?.isOfficialDutyDefense || config.isOfficialDutyDefense),
        alivePlayerCount: alivePlayerMons,
        opponentTeamCount: config.opponentTeam.length,
      });

      if (eligibility.allowed && eligibility.normalizedAllyName) {
        const builtAlly = buildAllyTrainerBattleSetup(eligibility.normalizedAllyName, save, {
          playerParty: config.playerTeam,
          playerCommandLevel: config.playerCommandLevel,
          overrideTitle: req.body?.allyTitle ? String(req.body.allyTitle).trim() : undefined,
          overrideSpeciesIds: Array.isArray(req.body?.allySpeciesIds) ? req.body.allySpeciesIds : undefined,
        });
        config.format = 'doubles';
        config.allyName = builtAlly.allyName;
        config.allyTitle = builtAlly.allyTitle;
        config.allyTeam = builtAlly.allyTeam;
        config.allyAura = builtAlly.allyAura;
        config.allyAutoControl =
          typeof req.body?.allyAutoControl === 'boolean' ? req.body.allyAutoControl : true;
      } else {
        // Strictly reject invalid Tag Battle (e.g. 2v1 bullying a single Pokémon or official 1v1 gym trial)
        config.allyName = undefined;
        config.allyTitle = undefined;
        config.allyTeam = undefined;
        config.allyAura = undefined;
        if (config.opponentTeam.length < 2 || alivePlayerMons < 2) {
          config.format = 'singles';
        }
        if (eligibility.rejectionReason) {
          config.tagRejectionNote = eligibility.rejectionReason;
        }
      }
    }

    // Pre-battle generation of opponent signature tactics scaled by opponent tier (uses Battle Judge AI if enabled, else local tier pool)
    if (
      (!config.enemyTactics || config.enemyTactics.length === 0) &&
      config.aiDifficulty !== 'wild' &&
      (config.enableEnemyPhysics || config.aiDifficulty === 'gym' || config.aiDifficulty === 'e4' || config.aiDifficulty === 'champion')
    ) {
      const fieldSpec = DYNAMIC_FIELDS[config.fieldId] || DYNAMIC_FIELDS.standard;
      const teamSummary = config.opponentTeam
        .map(m => `${m.nameCn}(Lv.${m.level})`)
        .join('、');
      config.enemyTactics = await generateEnemyBattleTacticsWithAi(
        {
          opponentName: config.opponentName,
          opponentTitle: config.opponentTitle,
          opponentTactic: config.opponentTactic,
          teamSummary,
          field: fieldSpec,
          difficulty: config.aiDifficulty,
        },
        store.getEffectiveJudgeAiConfig(),
      );
      if (config.enemyTactics.length > 0 && config.enableEnemyPhysics === undefined) {
        config.enableEnemyPhysics = true;
      }
    }

    const battle = new ModdedPokemonBattle(config);
    activeBattles.set(battle.battleId, battle);
    if (saveId) activeBattleBySaveId.set(saveId, battle.battleId);
    const rivalHit =
      save?.state.rivals?.find(r => config.opponentName === r.name || config.opponentName.includes(r.name));
    if (rivalHit || req.body?.isOfficialDutyDefense) {
      activeBattleMetaById.set(battle.battleId, {
        rivalId: rivalHit?.id,
        isOfficialDutyDefense: Boolean(req.body?.isOfficialDutyDefense),
      });
    }
    res.json(battle.getSnapshot());
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.post('/api/battle/:battleId/action', async (req, res) => {
  const battle = activeBattles.get(req.params.battleId);
  if (!battle) return res.status(404).json({ error: '战斗实例不存在或已结束' });
  const action = req.body as BattlePlayerAction;

  // Dual-track Physics Maneuver ("玩家口糊") evaluation:
  // - Empty -> 0ms pure engine
  // - Preset only -> 0ms local physics preset + D100
  // - Freeform text -> lightweight Judge AI -> clamped JSON verdict + local D100
  let physicsVerdict = null;
  const preSnap = battle.getSnapshot();
  if (!preSnap.ended && !preSnap.awaitingForceSwitch) {
    if (action.type === 'move') {
      const hasFreeText = Boolean(action.physicsText?.trim());
      const hasPreset = Boolean(action.physicsPreset && action.physicsPreset !== 'none');
      if (hasFreeText || hasPreset) {
        const moveIdx = action.moveIndex ?? 0;
        const chosenMove = preSnap.playerActive.moves[moveIdx] || preSnap.playerActive.moves[0];
        const judgeCtx: PhysicsJudgeContext = {
          playerMon: preSnap.playerActive,
          opponentMon: preSnap.opponentActive,
          moveNameCn: chosenMove?.nameCn || '普通攻击',
          moveType: chosenMove?.type || 'Normal',
          movePower: chosenMove?.basePower || 0,
          field: preSnap.field,
          weather: preSnap.weather,
          preset: action.physicsPreset,
          freeText: action.physicsText?.trim(),
          usedPatternCounts: battle.getPhysicsPatternCounts(),
        };
        if (hasFreeText) {
          physicsVerdict = await evaluateFreeformPhysicsWithAi(judgeCtx, store.getEffectiveJudgeAiConfig());
        } else {
          physicsVerdict = evaluateLocalPhysicsPreset(judgeCtx);
        }
      }
    } else if (action.type === 'doubles_turn') {
      const physSlotAct =
        action.slotActions?.find(
          sa => sa.type === 'move' && (Boolean(sa.physicsText?.trim()) || (sa.physicsPreset && sa.physicsPreset !== 'none')),
        ) || null;
      const freeText = physSlotAct?.physicsText?.trim() || action.physicsText?.trim() || '';
      const preset =
        (physSlotAct?.physicsPreset && physSlotAct.physicsPreset !== 'none'
          ? physSlotAct.physicsPreset
          : action.physicsPreset) || 'none';
      if (freeText || preset !== 'none') {
        const slotIdx = physSlotAct?.slot ?? 0;
        const pMon = preSnap.playerActiveSlots?.[slotIdx] || preSnap.playerActive;
        const targetIdx = Math.max(0, (physSlotAct?.target || 1) - 1);
        const oMon = preSnap.opponentActiveSlots?.[targetIdx] || preSnap.opponentActive;
        const moveIdx = physSlotAct?.moveIndex ?? 0;
        const chosenMove = pMon.moves[moveIdx] || pMon.moves[0];
        const judgeCtx: PhysicsJudgeContext = {
          playerMon: pMon,
          opponentMon: oMon,
          moveNameCn: chosenMove?.nameCn || '协同攻击',
          moveType: chosenMove?.type || 'Normal',
          movePower: chosenMove?.basePower || 0,
          field: preSnap.field,
          weather: preSnap.weather,
          preset: preset !== 'none' ? preset : undefined,
          freeText: freeText || undefined,
          usedPatternCounts: battle.getPhysicsPatternCounts(),
        };
        if (freeText) {
          physicsVerdict = await evaluateFreeformPhysicsWithAi(judgeCtx, store.getEffectiveJudgeAiConfig());
        } else {
          physicsVerdict = evaluateLocalPhysicsPreset(judgeCtx);
        }
      }
    }
  }

  const snap = battle.submitAction(action, physicsVerdict);

  const saveId = req.body?.saveId as string | undefined;
  if (snap.ended && saveId) {
    activeBattleBySaveId.delete(saveId);
  }
  if (snap.ended && saveId && snap.summary) {
    const save = store.getSave(saveId);
    if (save) {
      const nextState: TrainerStateSnapshot = JSON.parse(JSON.stringify(save.state));
      nextState.trainer.money += snap.summary.prizeMoney;
      nextState.bag = consolidateBagRecord(snap.bagItems);
      const cmdLvForSync = nextState.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL;
      const validStatuses = new Set(['', 'par', 'brn', 'psn', 'tox', 'slp', 'frz']);

      for (const bMon of snap.playerBench) {
        if (bMon.owner === 'ally') continue; // Strictly isolate Tag Partner NPC Pokémon from player's save party!
        const target = nextState.party.find(p => p.uid === bMon.uid);
        if (target) {
          target.level = bMon.level;
          if (typeof bMon.exp === 'number') target.exp = bMon.exp;
          if (typeof bMon.nextLevelExp === 'number') target.nextLevelExp = bMon.nextLevelExp;
          if (bMon.evs) {
            target.evs = {
              hp: Math.max(0, Math.min(252, Math.floor(bMon.evs.hp || 0))),
              atk: Math.max(0, Math.min(252, Math.floor(bMon.evs.atk || 0))),
              def: Math.max(0, Math.min(252, Math.floor(bMon.evs.def || 0))),
              spa: Math.max(0, Math.min(252, Math.floor(bMon.evs.spa || 0))),
              spd: Math.max(0, Math.min(252, Math.floor(bMon.evs.spd || 0))),
              spe: Math.max(0, Math.min(252, Math.floor(bMon.evs.spe || 0))),
            };
          }

          // Always recompute canonical non-Dynamax MaxHP so ending mid-Dynamax NEVER leaks 2x HP into save!
          const normalMaxHp = Math.max(1, calculatePokemonStatsSummary(target, cmdLvForSync).stats.hp);
          target.maxHp = normalMaxHp;
          if (bMon.fainted || bMon.hp <= 0) {
            target.currentHp = 0;
            target.status = '';
            target.happiness = Math.max(0, (target.happiness ?? 70) - 1);
          } else {
            const hpRatio = bMon.maxHp > 0 ? bMon.hp / bMon.maxHp : 1;
            const syncedHp =
              bMon.maxHp === normalMaxHp
                ? bMon.hp
                : Math.round(hpRatio * normalMaxHp);
            target.currentHp = Math.min(normalMaxHp, Math.max(1, syncedHp));
            const rawSt = bMon.statusCode || '';
            target.status = (validStatuses.has(rawSt) ? rawSt : '') as PokemonInstance['status'];

            // Card & Gen 9 Luxury Ball / Soothe Bell: double friendship gain on battle victory!
            if (snap.summary.winner === 'player' || snap.summary.winner === 'caught') {
              const hapMult =
                normalizePokeballId(target.ballId || 'pokeball') === 'luxuryball' ||
                normalizeBagItemKey(target.itemId || '') === 'soothebell'
                  ? 2
                  : 1;
              target.happiness = Math.min(255, (target.happiness ?? 70) + 3 * hapMult);
            }
          }

          const gainEntry = snap.summary.expGains.find(g => g.uid === bMon.uid);
          if (gainEntry && gainEntry.learnedMoves && gainEntry.learnedMoves.length > 0) {
            const pool = new Set(ensureLearnedMoves(target));
            for (const mvId of gainEntry.learnedMoves) {
              pool.add(mvId);
              if (target.moves.length < 4 && !target.moves.includes(mvId)) {
                target.moves.push(mvId);
              }
            }
            target.learnedMoves = Array.from(pool);
          } else {
            target.learnedMoves = ensureLearnedMoves(target);
          }
        }
      }
      const allCaught =
        snap.summary.caughtPokemonList && snap.summary.caughtPokemonList.length > 0
          ? snap.summary.caughtPokemonList
          : snap.summary.caughtPokemon
            ? [snap.summary.caughtPokemon]
            : [];
      for (const c of allCaught) {
        const caughtBallId = normalizePokeballId(c.ballId || 'pokeball');
        const caughtInst = createPokemonInstance(c.speciesId, c.level, {
          shiny: c.shiny,
          gender: c.gender,
          nature: c.nature,
          ivs: c.ivs,
          abilityId: c.abilityId,
          isIllegalAbility: c.isIllegalAbility,
          moves: c.moves && c.moves.length > 0 ? c.moves : undefined,
          ballId: caughtBallId,
          happiness: c.postCatchHappiness ?? (caughtBallId === 'friendball' ? 150 : 70),
        });
        if (c.postCatchHealFull || caughtBallId === 'healball') {
          healPokemonForBox(caughtInst, cmdLvForSync);
        } else {
          const calcMax = Math.max(1, calculatePokemonStatsSummary(caughtInst, cmdLvForSync).stats.hp);
          caughtInst.maxHp = calcMax;
          if (c.maxHp && c.maxHp > 0 && c.hp != null) {
            const ratio = c.hp / c.maxHp;
            caughtInst.currentHp = Math.max(1, Math.min(calcMax, Math.round(ratio * calcMax)));
          } else {
            caughtInst.currentHp = calcMax;
          }
          caughtInst.status = (validStatuses.has(c.status || '') ? (c.status || '') : '') as PokemonInstance['status'];
        }
        // Built-in 1d100 innate Egg Move check for newly caught wild Pokémon!
        const eggCheck = rollInnateEggMoves(caughtInst.speciesId, {
          shiny: caughtInst.shiny,
          existingMoves: caughtInst.learnedMoves || caughtInst.moves,
        });
        caughtInst.innateEggMoveNote = eggCheck.note;
        if (eggCheck.grantedMoves.length > 0) {
          const pool = new Set(ensureLearnedMoves(caughtInst));
          for (const em of eggCheck.grantedMoves) {
            pool.add(em);
            if (caughtInst.moves.length < 4 && !caughtInst.moves.includes(em)) {
              caughtInst.moves.push(em);
            }
          }
          caughtInst.learnedMoves = Array.from(pool);
          snap.summary.narrativeBrief += `\n先天遗传：${caughtInst.nameCn} ${eggCheck.note}！`;
        }
        if (nextState.party.length < 6) {
          nextState.party.push(caughtInst);
        } else {
          healPokemonForBox(caughtInst, nextState.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL);
          nextState.box.push(caughtInst);
          ensureBoxLayout(nextState);
        }
      }

      const seenSet = new Set<number>(save.seenSpecies || []);
      const caughtSet = new Set<number>(save.caughtSpecies || []);
      for (const opp of [snap.opponentActive, ...(snap.opponentBench || [])]) {
        if (opp?.speciesNum && opp.speciesNum > 0) seenSet.add(opp.speciesNum);
      }
      for (const benchMon of snap.playerBench || []) {
        if (benchMon?.owner === 'ally' && benchMon.speciesNum && benchMon.speciesNum > 0) {
          seenSet.add(benchMon.speciesNum);
        }
      }
      for (const own of [...nextState.party, ...nextState.box]) {
        if (own?.speciesNum && own.speciesNum > 0) {
          seenSet.add(own.speciesNum);
          caughtSet.add(own.speciesNum);
        }
      }

      const nextWins =
        (save.battleWins || 0) +
        (snap.summary.winner === 'player' || snap.summary.winner === 'caught' ? 1 : 0);

      // Update Dynamic Rival W/L record & Official Gym/E4/Champion Title Defense streak if applicable
      const battleMeta = activeBattleMetaById.get(req.params.battleId);
      activeBattleMetaById.delete(req.params.battleId);

      // Persist player's real battle habits so Rival AI grows & adapts against player tendencies across the save!
      const wasRivalBattle = Boolean(snap.aiDifficulty === 'rival' || battleMeta?.rivalId);
      nextState.playerBattleHabits = mergePlayerBattleHabits(
        nextState.playerBattleHabits,
        snap.summary.playerHabitDelta,
        wasRivalBattle,
      );
      if (Array.isArray(nextState.rivals) && nextState.rivals.length > 0) {
        const rv = nextState.rivals.find(
          r => (battleMeta?.rivalId && r.id === battleMeta.rivalId) || snap.summary!.opponentName.includes(r.name),
        );
        if (rv) {
          // From rival's perspective: winsAgainstPlayer / lossesAgainstPlayer
          if (snap.summary.winner === 'player') rv.lossesAgainstPlayer = (rv.lossesAgainstPlayer || 0) + 1;
          else if (snap.summary.winner === 'opponent') rv.winsAgainstPlayer = (rv.winsAgainstPlayer || 0) + 1;
          rv.lastSeenLocation = nextState.environment.location;
        }
      }
      if (battleMeta?.isOfficialDutyDefense && nextState.officialDuty) {
        if (snap.summary.winner === 'player') {
          nextState.officialDuty.defenseStreak = (nextState.officialDuty.defenseStreak || 0) + 1;
          nextState.officialDuty.totalDefenses = (nextState.officialDuty.totalDefenses || 0) + 1;
          const bonus = nextState.officialDuty.role === 'champion' ? 8000 : nextState.officialDuty.role === 'elite_four' ? 5000 : 3000;
          nextState.trainer.money += bonus;
          snap.summary.narrativeBrief += `\n🏛️ 守擂成功：达成 ${nextState.officialDuty.defenseStreak} 连胜（累计守擂 ${nextState.officialDuty.totalDefenses} 场，获发联盟守擂奖金 ₽${bonus.toLocaleString()}）！`;
        } else if (snap.summary.winner === 'opponent') {
          nextState.officialDuty.defenseStreak = 0;
          if (nextState.officialDuty.role === 'gym_leader') {
            snap.summary.narrativeBrief += `\n🏛️ 道馆考核结束：挑战者表现优异，作为【${nextState.officialDuty.title}】向其颁发了道馆徽章。`;
          }
        }
      }
      // Mark the latest unresolved battleTrigger on save.messages as resolved so returning to StoryView never re-triggers it accidentally
      const nextMessages = save.messages.map(m => ({ ...m }));
      for (let i = nextMessages.length - 1; i >= 0; i--) {
        if (nextMessages[i].battleTrigger && !nextMessages[i].battleTrigger!.resolved) {
          nextMessages[i] = {
            ...nextMessages[i],
            battleTrigger: { ...nextMessages[i].battleTrigger!, resolved: true },
          };
          break;
        }
      }
      const nextSaveDraft: GameSave = {
        ...save,
        state: nextState,
        messages: nextMessages,
        lastBattleSummary: snap.summary,
        seenSpecies: Array.from(seenSet),
        caughtSpecies: Array.from(caughtSet),
        battleWins: nextWins,
      };
      const autoMedals = applyAutoMedalUnlocks(nextSaveDraft);
      if (autoMedals.newlyUnlocked.length > 0) {
        snap.newlyUnlockedMedals = autoMedals.newlyUnlocked;
        snap.summary.narrativeBrief += `\n🏆 自动达成荣誉奖章：${autoMedals.newlyUnlocked.map(m => `${m.nameCn}(${m.reason})`).join('、')}。`;
      }

      store.writeSave(nextSaveDraft);
    }
  }

  res.json(snap);
});

app.get('/api/battle/ai-engines', (_req, res) => {
  res.json({
    engines: battleAiRegistry.listInfo(),
    activeEngineId: store.getConfig().battleAiEngineId || 'builtin_tactical_v2',
  });
});

app.put('/api/battle/:battleId/ai-engine', (req, res) => {
  const battle = activeBattles.get(req.params.battleId);
  if (!battle) return res.status(404).json({ error: '战斗实例不存在' });
  const engineId = String(req.body?.engineId || 'builtin_tactical_v2');
  res.json(battle.setAiEngine(engineId));
});

// Anime-Style Post-Battle Poké Ball Capture (catching a defeated/fainted wild Pokémon after victory)
app.post('/api/saves/:id/post-battle-catch', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const summary = save.lastBattleSummary;
  if (!summary) {
    return res.status(400).json({ error: '当前没有待结算的战后记录' });
  }
  const canCatch =
    summary.canCatch !== undefined
      ? summary.canCatch
      : summary.battleKind === 'wild' || summary.battleKind === 'boss_legendary';
  if (!canCatch) {
    return res.status(400).json({ error: '正式训练家对战结束后不可投球抢夺他人的宝可梦！' });
  }
  if (summary.winner !== 'player' && summary.winner !== 'caught') {
    return res.status(400).json({ error: '仅在击败野生宝可梦获胜后可执行战后投球收服！' });
  }

  const roster = Array.isArray(summary.opponentRoster) ? [...summary.opponentRoster] : [];
  const requestedIdx = typeof req.body?.opponentIndex === 'number' ? req.body.opponentIndex : -1;
  const targetIdx =
    requestedIdx >= 0 && requestedIdx < roster.length && !roster[requestedIdx].caught
      ? requestedIdx
      : roster.findIndex(r => !r.caught);
  if (targetIdx < 0 || !roster[targetIdx]) {
    return res.status(400).json({ error: '本场野生宝可梦已全部收服，没有剩余可捕捉目标！' });
  }
  const foe = roster[targetIdx];

  const rawBallId = String(req.body?.ballId || 'pokeball');
  const ballId = normalizePokeballId(rawBallId);
  const ballCn = getPokeballNameCn(ballId);
  const nextBag = consolidateBagRecord(save.state.bag || {});
  if (!nextBag[ballId] || nextBag[ballId] <= 0) {
    return res.status(400).json({ error: `背包中没有可用的【${ballCn}】！` });
  }

  // Deduct 1 Poké Ball from bag
  nextBag[ballId] -= 1;
  if (nextBag[ballId] <= 0) delete nextBag[ballId];

  const sp = store.findSpecies(foe.speciesId || foe.nameCn);
  const rule = evaluatePokeballCatchRule({
    ballId,
    turn: Math.max(1, summary.turns || 1),
    locationName: save.state.environment?.location,
    fieldId: save.state.environment?.fieldId,
    timeOfDay: save.state.environment?.time,
    ownedSpeciesNums: new Set(
      [...save.state.party, ...save.state.box]
        .map(p => p.speciesNum)
        .filter((n): n is number => typeof n === 'number' && n > 0),
    ),
    target: {
      speciesId: sp?.id || foe.speciesId || 'pikachu',
      speciesNum: sp?.num || foe.speciesNum || 25,
      nameCn: foe.nameCn,
      level: foe.level,
      gender: foe.gender,
      types: sp?.types || ['Normal'],
      status: foe.status || '',
      baseSpeed: sp?.baseStats?.spe,
    },
  });

  // Anime knocked-out capture rule grounded in species' true 1..255 catchRate:
  // Evaluated at 1 HP exhausted state + 1.6x post-defeat exhaustion bonus (common species ~95-100%, rare/pseudo-legendary ~50-85% depending on ball, legendaries still require high-tier balls!)
  const ownedNumsSet = new Set(
    [...save.state.party, ...save.state.box]
      .map(p => p.speciesNum)
      .filter((n): n is number => typeof n === 'number' && n > 0),
  );
  const postCalc = computeGen9CaptureOutcome({
    speciesCatchRate: resolveSpeciesCatchRate(sp?.id || foe.speciesId, sp?.bst),
    curHp: 1,
    maxHp: Math.max(10, foe.maxHp || 100),
    status: foe.status || '',
    ballMultiplier: rule.multiplier,
    ballFlatBonus: rule.flatBonus,
    guaranteed: rule.guaranteed,
    targetLevel: foe.level,
    playerCommandLevel: save.state.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL,
    isBossTotemOrAlpha: summary.battleKind === 'boss_legendary',
    pokedexCaughtCount: ownedNumsSet.size,
    postBattleExhaustedBonus: 1.6,
  });
  const caught = postCalc.caught;

  const nextState: TrainerStateSnapshot = JSON.parse(JSON.stringify(save.state));
  nextState.bag = nextBag;

  // Also sync in-memory battle snapshot bagItems if battleId was passed
  const battleId = req.body?.battleId as string | undefined;

  if (!caught) {
    const breakLine = `【战后投球】玩家趁野生 ${foe.nameCn} 倒下投出【${ballCn}】，但对方在最后关头挣扎震开了精灵球（${postCalc.formulaBreakdownCn}，消耗 1 颗${ballCn}）！`;
    const nextSummary = {
      ...summary,
      narrativeBrief: `${summary.narrativeBrief}\n${breakLine}`,
    };
    const updatedSave = store.writeSave({
      ...save,
      state: nextState,
      lastBattleSummary: nextSummary,
    });
    return res.json({
      ok: true,
      caught: false,
      ballId,
      ballCn,
      targetNameCn: foe.nameCn,
      message: `${foe.nameCn} 挣脱了【${ballCn}】（${postCalc.formulaBreakdownCn}）！可换更高倍率精灵球再试一次！`,
      save: updatedSave,
      summary: nextSummary,
      bagItems: nextBag,
    });
  }

  const cmdLv = nextState.trainer.commandLevel ?? DEFAULT_START_COMMAND_LEVEL;
  const caughtInst = createPokemonInstance(sp?.id || foe.speciesId || foe.nameCn, foe.level, {
    shiny: Boolean(foe.shiny),
    gender: foe.gender,
    nature: foe.nature,
    ivs: foe.ivs,
    abilityId: foe.abilityId,
    isIllegalAbility: foe.isIllegalAbility,
    moves: foe.moves && foe.moves.length > 0 ? foe.moves : undefined,
    ballId,
    happiness: rule.postCatch.initialHappiness ?? (ballId === 'friendball' ? 150 : 70),
  });

  const calcMax = Math.max(1, calculatePokemonStatsSummary(caughtInst, cmdLv).stats.hp);
  caughtInst.maxHp = calcMax;
  if (rule.postCatch.healFull || ballId === 'healball') {
    caughtInst.currentHp = calcMax;
    caughtInst.status = '';
  } else {
    // Anime post-defeat capture: caught at 1 HP exhausted state so player can heal or visit Poké Center
    caughtInst.currentHp = 1;
    caughtInst.status = '';
  }

  const eggCheck = rollInnateEggMoves(caughtInst.speciesId, {
    shiny: caughtInst.shiny,
    existingMoves: caughtInst.learnedMoves || caughtInst.moves,
  });
  caughtInst.innateEggMoveNote = eggCheck.note;
  if (eggCheck.grantedMoves.length > 0) {
    const pool = new Set(ensureLearnedMoves(caughtInst));
    for (const em of eggCheck.grantedMoves) {
      pool.add(em);
      if (caughtInst.moves.length < 4 && !caughtInst.moves.includes(em)) {
        caughtInst.moves.push(em);
      }
    }
    caughtInst.learnedMoves = Array.from(pool);
  }

  let destination: 'party' | 'box' = 'party';
  if (nextState.party.length < 6) {
    nextState.party.push(caughtInst);
  } else {
    destination = 'box';
    healPokemonForBox(caughtInst, cmdLv);
    nextState.box.push(caughtInst);
    ensureBoxLayout(nextState);
  }

  roster[targetIdx] = { ...foe, caught: true };
  const caughtEntry: NonNullable<typeof summary.caughtPokemon> = {
    speciesId: caughtInst.speciesId,
    nameCn: foe.nameCn,
    level: foe.level,
    shiny: Boolean(foe.shiny),
    ballId,
    ballCn,
    gender: caughtInst.gender,
    nature: caughtInst.nature,
    abilityId: caughtInst.abilityId,
    isIllegalAbility: caughtInst.isIllegalAbility,
    moves: caughtInst.moves,
    ivs: caughtInst.ivs,
    hp: caughtInst.currentHp,
    maxHp: caughtInst.maxHp,
    status: '',
    postCatchHealFull: Boolean(rule.postCatch.healFull),
    postCatchHappiness: rule.postCatch.initialHappiness,
  };
  const nextCaughtList = [...(summary.caughtPokemonList || (summary.caughtPokemon ? [summary.caughtPokemon] : [])), caughtEntry];
  const eggNote = eggCheck.grantedMoves.length > 0 ? `（先天遗传：${eggCheck.note}）` : '';
  const postCatchLine = `【动画规则·战后收服】战斗获胜后，玩家趁野生 ${foe.shiny ? '✨闪光' : ''}${foe.nameCn}（Lv.${foe.level}）力竭倒下投出【${ballCn}】，成功将其收服（已自动扣除 1 颗${ballCn}并存入${destination === 'party' ? '同行队伍' : '电脑盒子'}）${eggNote}！`;

  const nextSummary = {
    ...summary,
    opponentRoster: roster,
    caughtPokemon: nextCaughtList[0],
    caughtPokemonList: nextCaughtList,
    narrativeBrief: `${summary.narrativeBrief}\n${postCatchLine}`,
  };

  const seenSet = new Set<number>(save.seenSpecies || []);
  const caughtSet = new Set<number>(save.caughtSpecies || []);
  if (caughtInst.speciesNum && caughtInst.speciesNum > 0) {
    seenSet.add(caughtInst.speciesNum);
    caughtSet.add(caughtInst.speciesNum);
  }

  const nextSaveDraft: GameSave = {
    ...save,
    state: nextState,
    lastBattleSummary: nextSummary,
    seenSpecies: Array.from(seenSet),
    caughtSpecies: Array.from(caughtSet),
  };
  const autoMedals = applyAutoMedalUnlocks(nextSaveDraft);
  const updatedSave = store.writeSave(nextSaveDraft);

  if (battleId && activeBattles.has(battleId)) {
    activeBattles.delete(battleId);
  }

  res.json({
    ok: true,
    caught: true,
    destination,
    ballId,
    ballCn,
    targetNameCn: foe.nameCn,
    pokemon: caughtInst,
    newlyUnlockedMedals: autoMedals.newlyUnlocked,
    message: `🎉 趁 ${foe.nameCn} 力竭倒下投出【${ballCn}】收服成功！已编入${destination === 'party' ? '同行队伍' : '电脑盒子'}！`,
    save: updatedSave,
    summary: nextSummary,
    bagItems: nextBag,
  });
});

app.patch('/api/saves/:id/post-battle-action', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  if (!save.lastBattleSummary) {
    return res.status(400).json({ error: '当前没有待结算的战报' });
  }
  const playerPostAction = String(req.body?.playerPostAction ?? '').trim();
  const nextSummary = {
    ...save.lastBattleSummary,
    playerPostAction: playerPostAction || undefined,
  };
  const updatedSave = store.writeSave(
    {
      ...save,
      lastBattleSummary: nextSummary,
    },
    { preserveUpdatedAt: true },
  );
  res.json({ save: updatedSave, summary: nextSummary });
});

// ---------- DIY / DLC Workshop Registry Endpoints ----------
app.get('/api/diy/registry', (_req, res) => {
  res.json(diyRegistry.getRegistry());
});

app.post('/api/diy/characters', (req, res) => {
  try {
    res.json(diyRegistry.upsertCharacter(req.body || {}));
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.patch('/api/diy/characters/:id/toggle', (req, res) => {
  try {
    const enabled = Boolean(req.body?.enabled);
    res.json({ registry: diyRegistry.toggleCharacter(req.params.id, enabled) });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.delete('/api/diy/characters/:id', (req, res) => {
  res.json({ registry: diyRegistry.deleteCharacter(req.params.id) });
});

app.post('/api/diy/species', (req, res) => {
  try {
    res.json(diyRegistry.upsertSpecies(req.body || {}));
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.delete('/api/diy/species/:id', (req, res) => {
  res.json({ registry: diyRegistry.deleteSpecies(req.params.id) });
});

app.post('/api/diy/moves', (req, res) => {
  try {
    res.json(diyRegistry.upsertMove(req.body || {}));
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.delete('/api/diy/moves/:id', (req, res) => {
  res.json({ registry: diyRegistry.deleteMove(req.params.id) });
});

app.post('/api/diy/abilities', (req, res) => {
  try {
    res.json(diyRegistry.upsertAbility(req.body || {}));
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.delete('/api/diy/abilities/:id', (req, res) => {
  res.json({ registry: diyRegistry.deleteAbility(req.params.id) });
});

app.post('/api/diy/items', (req, res) => {
  try {
    res.json(diyRegistry.upsertItem(req.body || {}));
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.delete('/api/diy/items/:id', (req, res) => {
  res.json({ registry: diyRegistry.deleteItem(req.params.id) });
});

app.post('/api/diy/parse-st-worldbook', (req, res) => {
  try {
    const entries = parseSillyTavernWorldbookEntries(req.body || {});
    if (entries.length === 0) {
      return res.status(400).json({ error: '未在该 JSON 中识别到有效的酒馆世界书条目（需要包含 entries 字段）' });
    }
    res.json({ entries });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.post('/api/diy/import', (req, res) => {
  try {
    res.json(diyRegistry.importBundle(req.body || {}));
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.get('/api/diy/export', (_req, res) => {
  res.json(diyRegistry.getRegistry());
});

// ---------- Card Phone Suite (小手机) Endpoints ----------
app.get('/api/phone/meta', (_req, res) => {
  res.json({
    plugins: PHONE_APP_PLUGINS.filter(p => p.status !== 'reserved'),
    forumBoards: FORUM_BOARDS,
    shopCatalog: DEVON_SHOP_CATALOG,
    pastureBiomes: PASTURE_BIOMES,
    pastureFacilities: PASTURE_FACILITIES,
    diyCounts: (() => {
      const r = diyRegistry.getRegistry();
      return {
        characters: r.characters.length,
        species: r.species.length,
        moves: r.moves.length,
        abilities: r.abilities.length,
        items: r.items.length,
      };
    })(),
  });
});

app.get('/api/phone/home', (_req, res) => {
  res.json({ home: listHomePokemon() });
});

app.get('/api/saves/:id/phone', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const phone = ensureSavePhone(save);
  const saved = store.writeSave(save);
  const shopInventory = getPokeMartInventoryForSave(saved, Boolean(store.getConfig().cheatMode));
  res.json({ save: saved, phone, home: listHomePokemon(), shopInventory });
});

app.post('/api/saves/:id/phone/shop/buy', (req, res) => {
  try {
    const save = store.getSave(req.params.id);
    if (!save) return res.status(404).json({ error: '存档不存在' });
    const stateBefore: TrainerStateSnapshot = JSON.parse(JSON.stringify(save.state));
    const result = buyDevonShopItem(save, String(req.body?.itemId || ''), Number(req.body?.qty) || 1);
    const rareTag = result.isCrossRegionRare ? '（跨区稀有进货）' : '';
    recordPendingSideEvent(result.save, {
      kind: 'shop_buy',
      summary: `【友好商店购入已完成】通过洛托姆手机友好商店【${result.branchLabel}】购入了【${result.item.nameCn} ×${result.count}】${rareTag}，花费 ₽${result.totalCost}（资金与背包已自动结算，当前余额 ₽${result.save.state.trainer.money}）。`,
      stateBefore,
    });
    res.json({ ...result, save: store.writeSave(result.save) });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.post('/api/saves/:id/phone/shop/refresh', (req, res) => {
  try {
    const save = store.getSave(req.params.id);
    if (!save) return res.status(404).json({ error: '存档不存在' });
    const result = refreshPokeMartRoll(save);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.post('/api/saves/:id/phone/shop/sell', (req, res) => {
  try {
    const save = store.getSave(req.params.id);
    if (!save) return res.status(404).json({ error: '存档不存在' });
    const stateBefore: TrainerStateSnapshot = JSON.parse(JSON.stringify(save.state));
    const result = sellDevonBagItem(save, String(req.body?.bagKey || ''), Number(req.body?.qty) || 1);
    recordPendingSideEvent(result.save, {
      kind: 'shop_sell',
      summary: `【友好商店出售已完成】通过友好商店出售了背包中的【${result.itemNameCn} ×${result.count}】，获得 ₽${result.earned}（背包与资金已自动结算，当前余额 ₽${result.save.state.trainer.money}）。`,
      stateBefore,
    });
    res.json({ ...result, save: store.writeSave(result.save) });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.post('/api/saves/:id/phone/shop/reprint-tm', (req, res) => {
  try {
    const save = store.getSave(req.params.id);
    if (!save) return res.status(404).json({ error: '存档不存在' });
    const stateBefore: TrainerStateSnapshot = JSON.parse(JSON.stringify(save.state));
    const moveNameCn = String(req.body?.moveNameCn || '').trim();
    const result = reprintDevonTmBlueprint(save, moveNameCn);
    recordPendingSideEvent(result.save, {
      kind: 'shop_buy',
      summary: `【友好商店招式蓝图重印已完成】${result.message.replace(/^💿\s*/, '')}`,
      stateBefore,
    });
    res.json({ ...result, save: store.writeSave(result.save) });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.post('/api/saves/:id/phone/trade', (req, res) => {
  try {
    const save = store.getSave(req.params.id);
    if (!save) return res.status(404).json({ error: '存档不存在' });
    if (isSaveInActiveBattle(save.id)) return res.status(400).json({ error: '对战进行中无法使用通讯交换终端！' });
    const result = executePhoneOfflineTrade(save, {
      offerUid: String(req.body?.offerUid || req.body?.uid || ''),
      mode: req.body?.mode === 'npc' ? 'npc' : 'wonder',
      npcName: req.body?.npcName ? String(req.body.npcName) : undefined,
    });
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.post('/api/saves/:id/phone/expansion/action', (req, res) => {
  try {
    const save = store.getSave(req.params.id);
    if (!save) return res.status(404).json({ error: '存档不存在' });
    const stateBefore: TrainerStateSnapshot = JSON.parse(JSON.stringify(save.state));
    const moduleId = String(req.body?.moduleId || '').trim();
    const result = executePhoneExpansionModuleAction(save, moduleId);
    recordPendingSideEvent(result.save, {
      kind: 'phone_module',
      summary: `【小手机扩展插件运行记录】${result.message}`,
      stateBefore,
    });
    res.json({ ...result, save: store.writeSave(result.save) });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.post('/api/saves/:id/phone/home/upload', (req, res) => {
  try {
    const save = store.getSave(req.params.id);
    if (!save) return res.status(404).json({ error: '存档不存在' });
    if (isSaveInActiveBattle(save.id)) return res.status(400).json({ error: '对战进行中无法使用宝可梦HOME！' });
    const source = req.body?.source === 'box' ? 'box' : 'party';
    const uid = String(req.body?.uid || '');
    const note = req.body?.note ? String(req.body.note) : undefined;
    res.json(uploadPokemonToHome(save, source, uid, note));
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.post('/api/saves/:id/phone/home/withdraw', (req, res) => {
  try {
    const save = store.getSave(req.params.id);
    if (!save) return res.status(404).json({ error: '存档不存在' });
    if (isSaveInActiveBattle(save.id)) return res.status(400).json({ error: '对战进行中无法从云仓取回宝可梦！' });
    const homeId = String(req.body?.homeId || '');
    const target = req.body?.target === 'box' ? 'box' : 'party';
    res.json(withdrawPokemonFromHome(save, homeId, target));
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.post('/api/saves/:id/phone/nursery/check', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const all = [...save.state.party, ...save.state.box];
  const a = all.find(m => m.uid === String(req.body?.parentAUid || ''));
  const b = all.find(m => m.uid === String(req.body?.parentBUid || ''));
  if (!a || !b) return res.status(400).json({ error: '请选择两只宝可梦' });
  const compat = checkBreedingCompatibility(a, b);
  res.json({
    ...compat,
    eggMovesCnPreview: (compat.eggMovesPreview || []).map(id => store.getMoveCn(id)),
  });
});

app.post('/api/saves/:id/phone/nursery/breed', (req, res) => {
  try {
    const save = store.getSave(req.params.id);
    if (!save) return res.status(404).json({ error: '存档不存在' });
    const result = createNurseryEgg(save, String(req.body?.parentAUid || ''), String(req.body?.parentBUid || ''), {
      useDestinyKnot: Boolean(req.body?.useDestinyKnot),
      lockNatureFrom: req.body?.lockNatureFrom || 'none',
    });
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.post('/api/saves/:id/phone/nursery/hatch', (req, res) => {
  try {
    const save = store.getSave(req.params.id);
    if (!save) return res.status(404).json({ error: '存档不存在' });
    if (isSaveInActiveBattle(save.id)) return res.status(400).json({ error: '对战中请稍后再孵化精灵蛋！' });
    const result = hatchNurseryEgg(save, String(req.body?.eggId || ''), Boolean(req.body?.instantBoost));
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.post('/api/saves/:id/phone/pasture/send', (req, res) => {
  try {
    const save = store.getSave(req.params.id);
    if (!save) return res.status(404).json({ error: '存档不存在' });
    if (isSaveInActiveBattle(save.id)) return res.status(400).json({ error: '对战进行中无法放养宝可梦！' });
    const source = req.body?.source === 'box' ? 'box' : 'party';
    res.json(
      sendPokemonToPasture(
        save,
        source,
        String(req.body?.uid || ''),
        (req.body?.biomeId || 'meadow') as any,
        (req.body?.facilityId || 'none') as any,
      ),
    );
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.post('/api/saves/:id/phone/pasture/recall', (req, res) => {
  try {
    const save = store.getSave(req.params.id);
    if (!save) return res.status(404).json({ error: '存档不存在' });
    if (isSaveInActiveBattle(save.id)) return res.status(400).json({ error: '对战进行中无法召回后院宝可梦！' });
    const target = req.body?.target === 'box' ? 'box' : 'party';
    res.json(recallPokemonFromPasture(save, String(req.body?.uid || ''), target));
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.post('/api/saves/:id/phone/pasture/simulate', (req, res) => {
  try {
    const save = store.getSave(req.params.id);
    if (!save) return res.status(404).json({ error: '存档不存在' });
    res.json(simulatePastureDay(save));
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.post('/api/saves/:id/phone/forum/refresh', async (req, res) => {
  try {
    const save = store.getSave(req.params.id);
    if (!save) return res.status(404).json({ error: '存档不存在' });
    const forumType = req.body?.forumType === 'mature91' ? 'mature91' : 'safe';
    const boardId = (req.body?.boardId || (forumType === 'mature91' ? 'm_all' : 'all')) as any;
    const scope = req.body?.scope === 'single' ? 'single' : 'all_boards';
    const cfg = store.getConfig();
    const judgeAi = store.getEffectiveJudgeAiConfig();
    res.json(await refreshForumThreads(save, forumType, boardId, judgeAi || cfg.ai, judgeAi ? cfg.ai : null, scope));
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.post('/api/saves/:id/phone/forum/post', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const title = String(req.body?.title || '').trim();
  const content = String(req.body?.content || '').trim();
  if (!title || !content) return res.status(400).json({ error: '标题和正文不能为空' });
  const phone = ensureSavePhone(save);
  const forumType = req.body?.forumType === 'mature91' ? 'mature91' : 'safe';
  const boardId = (req.body?.boardId || (forumType === 'mature91' ? 'm_all' : 'all')) as any;
  const thread = {
    id: `th_${Date.now()}_p`,
    forumType: forumType as 'safe' | 'mature91',
    boardId,
    title: title.slice(0, 64),
    author: forumType === 'mature91' ? `匿名(${save.state.trainer.name})` : save.state.trainer.name,
    isPlayer: true,
    content: content.slice(0, 600),
    timestamp: new Date().toISOString(),
    likes: 1,
    tags: [save.state.environment.region],
    replies: [],
    injectedToStory: Boolean(req.body?.injectedToStory),
  };
  phone.forumThreads.unshift(thread);
  res.json({ save: store.writeSave(save), thread });
});

app.post('/api/saves/:id/phone/forum/:threadId/reply', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const phone = ensureSavePhone(save);
  const thread = phone.forumThreads.find(t => t.id === req.params.threadId);
  if (!thread) return res.status(404).json({ error: '帖子不存在' });
  const content = String(req.body?.content || '').trim();
  if (!content) return res.status(400).json({ error: '回复内容不能为空' });
  thread.replies.push({
    id: `rep_${Date.now()}_p`,
    author: thread.forumType === 'mature91' ? `匿名(${save.state.trainer.name})` : save.state.trainer.name,
    isPlayer: true,
    content: content.slice(0, 300),
    timestamp: new Date().toISOString(),
    likes: 1,
  });
  res.json({ save: store.writeSave(save), thread });
});

app.post('/api/saves/:id/phone/forum/:threadId/ai-replies', async (req, res) => {
  try {
    const save = store.getSave(req.params.id);
    if (!save) return res.status(404).json({ error: '存档不存在' });
    const cfg = store.getConfig();
    const judgeAi = store.getEffectiveJudgeAiConfig();
    res.json(await generateForumReplies(save, req.params.threadId, judgeAi || cfg.ai, judgeAi ? cfg.ai : null));
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.put('/api/saves/:id/phone/forum/:threadId/inject', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const phone = ensureSavePhone(save);
  const thread = phone.forumThreads.find(t => t.id === req.params.threadId);
  if (!thread) return res.status(404).json({ error: '帖子不存在' });
  thread.injectedToStory = Boolean(req.body?.injectedToStory);
  res.json({ save: store.writeSave(save), thread });
});

app.post('/api/saves/:id/phone/contacts', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: '联系人名字不能为空' });
  const phone = ensureSavePhone(save);
  if (phone.contacts.some(c => c.name === name)) {
    return res.status(400).json({ error: `联系人「${name}」已在通讯录中` });
  }
  const contact = {
    id: `ct_${Date.now()}`,
    name,
    roleTitle: String(req.body?.roleTitle || '旅途结识').trim(),
    region: String(req.body?.region || save.state.environment.region).trim(),
    memories: String(req.body?.memories || '').trim(),
    pinned: Boolean(req.body?.pinned),
  };
  phone.contacts.push(contact);
  res.json({ save: store.writeSave(save), contact });
});

app.put('/api/saves/:id/phone/contacts/:contactId', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const phone = ensureSavePhone(save);
  const ct = phone.contacts.find(c => c.id === req.params.contactId);
  if (!ct) return res.status(404).json({ error: '联系人不存在' });
  if (req.body?.roleTitle !== undefined) ct.roleTitle = String(req.body.roleTitle);
  if (req.body?.memories !== undefined) ct.memories = String(req.body.memories);
  if (req.body?.pinned !== undefined) ct.pinned = Boolean(req.body.pinned);
  res.json({ save: store.writeSave(save), contact: ct });
});

app.post('/api/saves/:id/phone/chats', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const phone = ensureSavePhone(save);
  const memberIds: string[] = Array.isArray(req.body?.memberIds) ? req.body.memberIds.map(String).filter(Boolean) : [];
  if (memberIds.length === 0) return res.status(400).json({ error: '请至少选择 1 位联系人' });
  const isGroup = memberIds.length > 1 || Boolean(req.body?.isGroup);
  if (!isGroup) {
    const existing = phone.chatThreads.find(t => !t.isGroup && t.memberIds.length === 1 && t.memberIds[0] === memberIds[0]);
    if (existing) return res.json({ save, thread: existing });
  }
  const names = memberIds
    .map(id => phone.contacts.find(c => c.id === id)?.name)
    .filter(Boolean);
  const title = String(req.body?.title || '').trim() || (isGroup ? `${names.slice(0, 3).join('、')}的群聊` : names[0] || '私聊');
  const thread = {
    id: `chat_${Date.now()}`,
    isGroup,
    title,
    memberIds,
    messages: [],
    updatedAt: new Date().toISOString(),
    syncToStory: false,
  };
  phone.chatThreads.unshift(thread);
  res.json({ save: store.writeSave(save), thread });
});

app.post('/api/saves/:id/phone/chats/:threadId/send', async (req, res) => {
  try {
    const save = store.getSave(req.params.id);
    if (!save) return res.status(404).json({ error: '存档不存在' });
    const cfg = store.getConfig();
    const judgeAi = store.getEffectiveJudgeAiConfig();
    res.json(await sendPhoneChatMessage(save, req.params.threadId, String(req.body?.content || ''), judgeAi || cfg.ai, judgeAi ? cfg.ai : null));
  } catch (err: any) {
    res.status(400).json({ error: err?.message || String(err) });
  }
});

app.put('/api/saves/:id/phone/chats/:threadId/sync', (req, res) => {
  const save = store.getSave(req.params.id);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const phone = ensureSavePhone(save);
  const thread = phone.chatThreads.find(t => t.id === req.params.threadId);
  if (!thread) return res.status(404).json({ error: '会话不存在' });
  thread.syncToStory = Boolean(req.body?.syncToStory);
  res.json({ save: store.writeSave(save), thread });
});

app.get('/api/battle/:battleId', (req, res) => {
  const battle = activeBattles.get(req.params.battleId);
  if (!battle) return res.status(404).json({ error: '战斗实例不存在' });
  res.json(battle.getSnapshot());
});

app.put('/api/battle/:battleId/difficulty', (req, res) => {
  const battle = activeBattles.get(req.params.battleId);
  if (!battle) return res.status(404).json({ error: '战斗实例不存在' });
  const rawMode = req.body?.difficultyMode || req.body?.mode;
  if (rawMode) {
    const mode = normalizeBattleDifficultyMode(String(rawMode));
    store.saveConfig({ battleAiMode: mode });
    return res.json(battle.setDifficultyMode(mode));
  }
  const difficulty = String(req.body?.difficulty || '');
  if (difficulty === 'easy' || difficulty === 'normal' || difficulty === 'hard') {
    store.saveConfig({ battleAiMode: difficulty });
    return res.json(battle.setDifficultyMode(difficulty));
  }
  if (!BATTLE_AI_DIFFICULTY_META[difficulty as BattleAiDifficulty]) {
    return res.status(400).json({ error: '无效的对战难度设置' });
  }
  res.json(battle.setAiDifficulty(difficulty as BattleAiDifficulty));
});

app.post('/api/battle/:battleId/close', (req, res) => {
  const bid = req.params.battleId;
  activeBattles.delete(bid);
  for (const [sid, activeBid] of activeBattleBySaveId.entries()) {
    if (activeBid === bid) activeBattleBySaveId.delete(sid);
  }
  res.json({ ok: true });
});

// ---------- Rotom BGM Music Player Endpoints ----------
app.get('/api/bgm/presets', (_req, res) => {
  res.json({
    curated: CURATED_POKEMON_TRACKS,
    local: listLocalBgmTracks(),
    localDir: LOCAL_BGM_DIR,
  });
});

app.get('/api/bgm/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    const pokemonOnly = String(req.query.pokemonOnly ?? '1') !== '0';
    const result = await searchBgmTracks(q, { pokemonOnly });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || String(err) });
  }
});

app.post('/api/bgm/resolve', async (req, res) => {
  try {
    const payload = (req.body || {}) as BgmResolveRequest;
    const result = await resolveBgmForPlay({
      query: payload.query,
      track: payload.track,
      region: payload.region,
      location: payload.location,
      time: payload.time,
      battleKind: payload.battleKind,
      pokemonOnly: payload.pokemonOnly,
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || String(err) });
  }
});

app.get('/api/bgm/local/:file', (req, res) => {
  const safeName = path.basename(String(req.params.file || ''));
  if (!safeName || safeName.includes('..')) {
    return res.status(400).json({ error: '无效音频文件名' });
  }
  const fullPath = path.join(LOCAL_BGM_DIR, safeName);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ error: '本地音频文件不存在' });
  }
  res.sendFile(fullPath);
});

app.get('/api/bgm/stream', async (req, res) => {
  const rawUrl = String(req.query.url || '').trim();
  if (!rawUrl || !isAllowedAudioProxyUrl(rawUrl)) {
    return res.status(400).json({ error: '不支持的音频代理地址' });
  }
  try {
    const headers: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    };
    if (req.headers.range) {
      headers.Range = String(req.headers.range);
    }
    if (/music\.126\.net/i.test(rawUrl)) {
      headers.Referer = 'https://music.163.com/';
    } else if (/qqmusic|qq\.com/i.test(rawUrl)) {
      headers.Referer = 'https://y.qq.com/';
    }
    const upstream = await fetch(rawUrl, {
      headers,
      redirect: 'follow',
      signal: AbortSignal.timeout(20000),
    });
    if (!upstream.ok && upstream.status !== 206) {
      return res.status(upstream.status).end();
    }
    res.status(upstream.status);
    for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag']) {
      const val = upstream.headers.get(h);
      if (val) res.setHeader(h, val);
    }
    res.setHeader('Cache-Control', 'public, max-age=300');
    if (!upstream.body) return res.end();
    const nodeStream = Readable.fromWeb(upstream.body as any);
    nodeStream.on('error', () => {
      if (!res.headersSent) res.status(502).end();
      else res.end();
    });
    req.on('close', () => {
      nodeStream.destroy();
    });
    nodeStream.pipe(res);
  } catch (err: any) {
    if (!res.headersSent) res.status(502).json({ error: err?.message || '音频流代理失败' });
  }
});

// ---------- Scene Illustration Studio (Main LLM / Separate LLM + NovelAI API) ----------
app.get('/api/illustrations/:saveId/:fileName', (req, res) => {
  const fullPath = resolveSafeIllustrationFilePath(req.params.saveId, req.params.fileName);
  if (!fullPath || !fs.existsSync(fullPath)) {
    return res.status(404).json({ error: '插图文件不存在' });
  }
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(fullPath);
});

app.post('/api/illustration/test-nai', async (req, res) => {
  try {
    const cfg = store.getConfig().illustration;
    const apiKey = typeof req.body?.naiApiKey === 'string' ? req.body.naiApiKey : cfg.naiApiKey;
    const baseUrl = typeof req.body?.naiBaseUrl === 'string' ? req.body.naiBaseUrl : cfg.naiBaseUrl;
    const result = await testNovelAiConnection(apiKey, baseUrl);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ ok: false, message: err?.message || String(err) });
  }
});

app.post('/api/illustration/test-sample', async (req, res) => {
  try {
    const appCfg = store.getConfig();
    const overrideCfg = req.body?.illustration
      ? { ...appCfg.illustration, ...req.body.illustration }
      : appCfg.illustration;
    const samplePrompt =
      String(req.body?.prompt || '').trim() ||
      '1girl, pikachu, pokemon (creature), sunlit green meadow, floating clouds, cheerful smile, waving hand, wind blowing hair, adventure backpack, scenic landscape';
    const result = await generateImageWithNovelAI(overrideCfg, {
      scenePrompt: samplePrompt,
      styleId: req.body?.styleId || overrideCfg.activeStyleId,
      width: req.body?.width || overrideCfg.width,
      height: req.body?.height || overrideCfg.height,
    });
    res.json({
      ok: true,
      dataUrl: `data:image/png;base64,${result.pngBuffer.toString('base64')}`,
      seed: result.seed,
      width: result.width,
      height: result.height,
      model: result.model,
      styleName: result.styleName,
      finalPositivePrompt: result.finalPositivePrompt,
      finalNegativePrompt: result.finalNegativePrompt,
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || String(err) });
  }
});

app.post('/api/illustration/import-scene-preset', (req, res) => {
  try {
    const rawJson = req.body?.json;
    const fallbackName = typeof req.body?.name === 'string' && req.body.name.trim() ? req.body.name.trim() : '导入的分镜预设';
    const presets = importSceneDirectorPresets(rawJson, fallbackName);
    if (presets.length === 0) {
      return res.status(400).json({ ok: false, error: '未在 JSON 中识别出有效的场景分镜预设（应包含 entries 数组）' });
    }
    res.json({ ok: true, presets });
  } catch (err: any) {
    res.status(400).json({ ok: false, error: err?.message || String(err) });
  }
});

app.post('/api/illustration/import-tool-config', (req, res) => {
  try {
    const parsed = importSceneToolChannelConfig(req.body?.json);
    if (!parsed.toolCallConfig && !parsed.tailMessagesConfig) {
      return res.status(400).json({
        ok: false,
        error: '未在 JSON 中识别出有效的 ToolCall 或 TailMessages 配置（需含 tool_call_config / tail_messages_config）',
      });
    }
    res.json({ ok: true, ...parsed });
  } catch (err: any) {
    res.status(400).json({ ok: false, error: err?.message || String(err) });
  }
});

app.post('/api/illustration/generate-for-message', async (req, res) => {
  try {
    const {
      saveId,
      messageId,
      illustrationId,
      mode = 'auto',
      customPrompt,
      customNegative,
      captionOverride,
      userExtraRequest,
      styleId,
      width,
      height,
      seed,
    } = (req.body || {}) as {
      saveId: string;
      messageId: string;
      illustrationId?: string;
      mode?: 'auto' | 'reroll_image' | 'reroll_prompt_and_image';
      customPrompt?: string;
      customNegative?: string;
      captionOverride?: string;
      userExtraRequest?: string;
      styleId?: string;
      width?: number;
      height?: number;
      seed?: number;
    };

    const save = store.getSave(saveId);
    if (!save) return res.status(404).json({ error: '存档不存在' });
    const msg = save.messages.find(m => m.id === messageId);
    if (!msg) return res.status(404).json({ error: '对应楼层消息不存在' });

    const appCfg = store.getConfig();
    const illCfg = appCfg.illustration;

    if (!Array.isArray(msg.illustrations)) msg.illustrations = [];
    const targetItem = illustrationId
      ? msg.illustrations.find(i => i.id === illustrationId)
      : msg.illustrations[0];

    const manualPrompt = String(customPrompt ?? '').trim();
    const fallbackCaption = String(captionOverride ?? '').trim() || targetItem?.caption || '剧情插图';

    type PlannedScene = {
      existing?: (typeof msg.illustrations)[number];
      scene: GeneratedScenePrompt;
      source: 'main_llm' | 'separate_llm' | 'manual';
    };

    const planned: PlannedScene[] = [];
    let replaceWholeFloor = false;

    if (manualPrompt) {
      planned.push({
        existing: targetItem,
        source: 'manual',
        scene: {
          caption: fallbackCaption,
          anchorText: targetItem?.anchorText,
          tagThink: targetItem?.tagThink,
          prompt: manualPrompt,
          characters: targetItem?.characters,
          recommendedWidth: targetItem?.width,
          recommendedHeight: targetItem?.height,
          orientation: targetItem?.orientation,
        },
      });
    } else if ((mode === 'reroll_image' || mode === 'auto') && targetItem?.scenePrompt) {
      planned.push({
        existing: targetItem,
        source: targetItem.source || 'separate_llm',
        scene: {
          caption: fallbackCaption,
          anchorText: targetItem.anchorText,
          tagThink: targetItem.tagThink,
          prompt: targetItem.scenePrompt,
          characters: targetItem.characters,
          recommendedWidth: targetItem.width,
          recommendedHeight: targetItem.height,
          orientation: targetItem.orientation,
        },
      });
    } else {
      const generatedList = await generateIllustrationPromptWithSeparateLlm(
        save,
        msg,
        appCfg,
        String(userExtraRequest || ''),
      );
      if (illustrationId && targetItem) {
        planned.push({
          existing: targetItem,
          source: 'separate_llm',
          scene: {
            ...generatedList[0],
            anchorText: generatedList[0].anchorText || targetItem.anchorText,
          },
        });
      } else {
        replaceWholeFloor = true;
        for (let i = 0; i < generatedList.length; i++) {
          planned.push({
            existing: undefined,
            source: 'separate_llm',
            scene: generatedList[i],
          });
        }
      }
    }

    if (replaceWholeFloor && msg.illustrations.length > 0) {
      for (const old of msg.illustrations) {
        if (old?.imageUrl) deleteIllustrationFileByUrl(old.imageUrl);
      }
      msg.illustrations = [];
    }

    const createdItems: NonNullable<typeof msg.illustrations> = [];
    let firstImageError: string | null = null;

    for (const plan of planned) {
      const { existing, scene, source } = plan;
      let targetW = width || illCfg.width || 1216;
      let targetH = height || illCfg.height || 832;

      if (!width && !height) {
        if (illCfg.useRecommendedSize !== false && scene.recommendedWidth && scene.recommendedHeight) {
          targetW = scene.recommendedWidth;
          targetH = scene.recommendedHeight;
        } else if (scene.orientation) {
          const longSide = Math.max(targetW, targetH);
          const shortSide = Math.min(targetW, targetH);
          if (scene.orientation === 'portrait') {
            targetW = shortSide;
            targetH = longSide;
          } else if (scene.orientation === 'landscape') {
            targetW = longSide;
            targetH = shortSide;
          } else if (scene.orientation === 'square') {
            targetW = 1024;
            targetH = 1024;
          }
        }
      }

      try {
        const genRes = await generateImageWithNovelAI(illCfg, {
          scenePrompt: scene.prompt,
          characters: scene.characters,
          styleId: styleId || illCfg.activeStyleId,
          customNegative,
          width: targetW,
          height: targetH,
          seed,
          userName: save.state.trainer.name,
        });

        if (existing?.imageUrl) {
          deleteIllustrationFileByUrl(existing.imageUrl);
        }

        const savedImg = saveIllustrationPng(save.id, genRes.pngBuffer);
        const updatedItem = {
          id: existing?.id || `ill_${crypto.randomBytes(5).toString('hex')}`,
          source,
          status: 'done' as const,
          caption: String(captionOverride ?? '').trim() || scene.caption || existing?.caption || '剧情插图',
          anchorText: scene.anchorText || existing?.anchorText,
          tagThink: scene.tagThink,
          scenePrompt: scene.prompt,
          characters: genRes.characters,
          finalPositivePrompt: genRes.finalPositivePrompt,
          finalNegativePrompt: genRes.finalNegativePrompt,
          styleId: genRes.styleId,
          styleName: genRes.styleName,
          model: genRes.model,
          width: genRes.width,
          height: genRes.height,
          seed: genRes.seed,
          orientation: scene.orientation,
          imageUrl: savedImg.imageUrl,
          error: undefined,
          createdAt: new Date().toISOString(),
        };

        if (existing) {
          Object.assign(existing, updatedItem);
        } else {
          msg.illustrations.push(updatedItem);
        }
        createdItems.push(updatedItem);
      } catch (imgErr: any) {
        const errMsg = imgErr?.message || String(imgErr);
        if (!firstImageError) firstImageError = errMsg;
        if (planned.length === 1) throw imgErr;
        // For multi-image turns, preserve generated prompt slot as retryable error card instead of discarding prior successes!
        const failedItem = {
          id: existing?.id || `ill_${crypto.randomBytes(5).toString('hex')}`,
          source,
          status: 'error' as const,
          caption: scene.caption || '剧情插图',
          anchorText: scene.anchorText,
          tagThink: scene.tagThink,
          scenePrompt: scene.prompt,
          characters: scene.characters,
          width: targetW,
          height: targetH,
          orientation: scene.orientation,
          error: errMsg,
          createdAt: new Date().toISOString(),
        };
        msg.illustrations.push(failedItem);
        createdItems.push(failedItem);
      }
    }

    if (createdItems.every(it => it.status === 'error') && firstImageError) {
      throw new Error(firstImageError);
    }

    const updatedSave = store.writeSave(save);
    res.json({
      ok: true,
      save: updatedSave,
      illustration: createdItems[0],
      illustrations: createdItems,
    });
  } catch (err: any) {
    res.status(500).json({ ok: false, error: err?.message || String(err) });
  }
});

app.delete('/api/illustration/:saveId/:messageId/:illId', (req, res) => {
  const save = store.getSave(req.params.saveId);
  if (!save) return res.status(404).json({ error: '存档不存在' });
  const msg = save.messages.find(m => m.id === req.params.messageId);
  if (!msg || !Array.isArray(msg.illustrations)) return res.status(404).json({ error: '插图不存在' });
  const idx = msg.illustrations.findIndex(i => i.id === req.params.illId);
  if (idx < 0) return res.status(404).json({ error: '插图不存在' });
  const [removed] = msg.illustrations.splice(idx, 1);
  deleteIllustrationFileByUrl(removed?.imageUrl);
  const updated = store.writeSave(save);
  res.json({ ok: true, save: updated });
});

// ---------- Mobile LAN Share & Dual-End Sync API ----------
app.get('/api/sync/revision', (_req, res) => {
  res.json({
    revision: lanSyncRevision,
    lastNotice: lastLanSyncNotice,
    lanEnabled: Boolean(lanServer && lanServer.listening),
  });
});

app.get('/api/sync/lan/status', async (_req, res) => {
  try {
    res.json(await buildLanShareStatus());
  } catch (err: any) {
    res.status(500).json({ error: err?.message || String(err) });
  }
});

app.post('/api/sync/lan/toggle', async (req, res) => {
  if (!isLoopbackIp(req.socket.remoteAddress)) {
    return res.status(403).json({ error: '仅限电脑本机启停局域网直连服务' });
  }
  try {
    const { enabled, selectedIp, rotatePin } = (req.body || {}) as {
      enabled?: boolean;
      selectedIp?: string;
      rotatePin?: boolean;
    };
    if (selectedIp) lanSelectedIp = String(selectedIp).trim();
    if (rotatePin) {
      rotateLanCredentials();
    }
    if (enabled === true) {
      const status = await startLanShareServer(selectedIp);
      return res.json(status);
    }
    if (enabled === false) {
      await stopLanShareServer();
    }
    res.json(await buildLanShareStatus());
  } catch (err: any) {
    res.status(500).json({ error: err?.message || String(err) });
  }
});

app.post('/api/sync/pair-verify', (req, res) => {
  const { pin, pairToken } = (req.body || {}) as { pin?: string; pairToken?: string };
  const pinMatch = typeof pin === 'string' && pin.trim() === lanPin;
  const tokenMatch = typeof pairToken === 'string' && pairToken.trim() === lanPairToken;
  if (!isLoopbackIp(req.socket.remoteAddress) && !pinMatch && !tokenMatch) {
    return res.status(401).json({ ok: false, error: '配对码错误，请核对电脑端显示的 6 位数字' });
  }
  res.setHeader(
    'Set-Cookie',
    `pokemon_rpg_pair_token=${encodeURIComponent(lanPairToken)}; Path=/; SameSite=Lax; Max-Age=604800`,
  );
  res.json({ ok: true, pairToken: lanPairToken });
});

app.post('/api/sync/export', (req, res) => {
  try {
    const opts = normalizeSyncExportOptions(req.body?.options || req.body);
    const bundle = exportSyncBundle(opts);
    res.json(bundle);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || String(err) });
  }
});

app.post('/api/sync/import', (req, res) => {
  try {
    const { bundle, strategy, applyOptions } = (req.body || {}) as {
      bundle?: SyncBundleV1;
      strategy?: SyncConflictStrategy;
      applyOptions?: Partial<SyncExportOptions>;
    };
    if (!bundle) return res.status(400).json({ error: '缺少同步包数据 bundle' });
    const report = mergeSyncBundle(bundle, {
      strategy,
      applyOptions: normalizeSyncExportOptions(applyOptions || bundle.options),
    });
    bumpLanSyncRevision(bundle.deviceName || '导入同步包', report.summaryText);
    res.json(report);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || String(err) });
  }
});

app.post('/api/sync/exchange', (req, res) => {
  try {
    const { bundle, strategy, options, returnBundle } = (req.body || {}) as {
      bundle?: SyncBundleV1;
      strategy?: SyncConflictStrategy;
      options?: Partial<SyncExportOptions>;
      returnBundle?: boolean;
    };
    const normOpts = normalizeSyncExportOptions(options || bundle?.options);
    const report = bundle
      ? mergeSyncBundle(bundle, { strategy, applyOptions: normOpts })
      : null;
    if (report) {
      bumpLanSyncRevision(bundle?.deviceName || '局域网设备', report.summaryText);
    }
    const responseBundle = returnBundle === false ? null : exportSyncBundle(normOpts);
    res.json({ ok: true, report, bundle: responseBundle });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || String(err) });
  }
});

app.post('/api/sync/remote-exchange', async (req, res) => {
  try {
    const { remoteUrl, pin, strategy, options, direction } = (req.body || {}) as {
      remoteUrl?: string;
      pin?: string;
      strategy?: SyncConflictStrategy;
      options?: Partial<SyncExportOptions>;
      direction?: 'bidirectional' | 'push_to_remote' | 'pull_from_remote';
    };
    const syncDir =
      direction === 'push_to_remote' || direction === 'pull_from_remote'
        ? direction
        : 'bidirectional';
    const rawInput = String(remoteUrl || '').trim();
    const withProto = /^https?:\/\//i.test(rawInput) ? rawInput : rawInput ? `http://${rawInput}` : '';
    let parsedRemote: URL | null = null;
    try {
      parsedRemote = withProto ? new URL(withProto) : null;
    } catch {
      parsedRemote = null;
    }
    if (!parsedRemote || (parsedRemote.protocol !== 'http:' && parsedRemote.protocol !== 'https:')) {
      return res.status(400).json({ error: '请填写有效的局域网地址（例如 http://192.168.1.10:3457）' });
    }
    const cleanBase = parsedRemote.origin;
    const urlPairToken =
      parsedRemote.searchParams.get('pairToken') || parsedRemote.searchParams.get('pair') || '';
    const normOpts = normalizeSyncExportOptions(options);

    let pairRes: Response;
    try {
      pairRes = await fetch(`${cleanBase}/api/sync/pair-verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pin: String(pin || '').trim(),
          pairToken: urlPairToken || undefined,
        }),
        signal: AbortSignal.timeout(12000),
      });
    } catch (netErr: any) {
      return res.status(502).json({
        error: `无法连接对端 ${cleanBase}：${netErr?.message || String(netErr)}（请确认电脑端已开启「局域网直连」、双方同一 Wi-Fi 且防火墙已放行端口）`,
      });
    }
    const pairData = (await pairRes.json().catch(() => ({}))) as { ok?: boolean; pairToken?: string; error?: string };
    if (!pairRes.ok || !pairData.ok || !pairData.pairToken) {
      return res.status(401).json({
        error: pairData.error || `对端配对码校验失败 (HTTP ${pairRes.status})，请核对最新 6 位配对码或完整直连网址`,
      });
    }

    const outgoing = syncDir === 'pull_from_remote' ? undefined : exportSyncBundle(normOpts);
    const remoteStrategy: SyncConflictStrategy =
      syncDir === 'push_to_remote' ? 'overwrite_local' : strategy || 'latest';
    const localStrategy: SyncConflictStrategy =
      syncDir === 'pull_from_remote' ? 'overwrite_local' : strategy || 'latest';

    let exRes: Response;
    try {
      exRes = await fetch(`${cleanBase}/api/sync/exchange`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Sync-Token': pairData.pairToken,
        },
        body: JSON.stringify({
          bundle: outgoing,
          strategy: remoteStrategy,
          options: normOpts,
          returnBundle: syncDir !== 'push_to_remote',
        }),
      });
    } catch (exNetErr: any) {
      return res.status(502).json({
        error: `传输存档数据时连接中断（${exNetErr?.message || String(exNetErr)}）。若插图过多，建议先取消勾选「包含插图原图」后再同步存档`,
      });
    }

    const rawText = await exRes.text().catch(() => '');
    let exData: {
      ok?: boolean;
      report?: unknown;
      bundle?: SyncBundleV1 | null;
      error?: string;
    } = {};
    try {
      exData = rawText ? JSON.parse(rawText) : {};
    } catch {
      exData = {};
    }
    if (!exRes.ok) {
      return res.status(502).json({
        error: exData.error || `对端响应失败 (HTTP ${exRes.status})：${rawText.slice(0, 180) || '请确认电脑端版本已升级并重启'}`,
      });
    }

    let localReport: ReturnType<typeof mergeSyncBundle>;
    if (syncDir === 'push_to_remote') {
      localReport = {
        ok: true,
        mergedAt: new Date().toISOString(),
        strategy: 'overwrite_local',
        sourceDevice: '本机推送模式',
        modules: {
          saves: { added: 0, updated: 0, keptLocal: outgoing?.saves?.length || 0, conflictCopies: 0 },
          personas: { added: 0, updated: 0, keptLocal: 0, conflictCopies: 0 },
          home: { added: 0, updated: 0, keptLocal: 0, conflictCopies: 0 },
          diy: { added: 0, updated: 0, keptLocal: 0, conflictCopies: 0 },
          worldbook: { added: 0, updated: 0, keptLocal: 0, conflictCopies: 0 },
          arenaTeams: { added: 0, updated: 0, keptLocal: 0, conflictCopies: 0 },
          uiPrefs: false,
          apiKeys: false,
          privatePresets: { added: 0, updated: 0, keptLocal: 0, conflictCopies: 0 },
          illustrations: { added: 0, updated: 0, keptLocal: 0, conflictCopies: 0 },
        },
        summaryText: `已将本机 ${outgoing?.saves?.length || 0} 份存档强制推送给对端（本机未改动）`,
      };
    } else {
      if (!exData.bundle) {
        return res.status(502).json({ error: exData.error || '对端未返回同步数据包（bundle 为空）' });
      }
      localReport = mergeSyncBundle(exData.bundle, { strategy: localStrategy, applyOptions: normOpts });
      bumpLanSyncRevision(exData.bundle.deviceName || cleanBase, localReport.summaryText);
    }

    res.json({
      ok: true,
      direction: syncDir,
      localReport,
      remoteReport: exData.report || null,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || String(err) });
  }
});

// ---------- Serve Built Client Static Files for Standalone Desktop App ----------
const clientDistDir = process.env.POKEMON_RPG_CLIENT_DIR
  ? path.resolve(process.env.POKEMON_RPG_CLIENT_DIR)
  : path.resolve(process.cwd(), 'dist', 'client');

if (fs.existsSync(path.join(clientDistDir, 'index.html'))) {
  app.use(express.static(clientDistDir));
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
}

const PORT = Number(process.env.PORT || 3456);
const server = app.listen(PORT, '127.0.0.1', () => {
  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : PORT;
  console.log(`[PokemonRPG Server] Listening on http://127.0.0.1:${actualPort}`);
  console.log(`POKEMON_RPG_READY:${actualPort}`);
});

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    void stopLanShareServer().finally(() => {
      server.close(() => process.exit(0));
    });
  });
}
