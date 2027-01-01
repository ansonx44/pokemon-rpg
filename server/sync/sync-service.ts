import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import QRCode from 'qrcode';
import type {
  DiyRegistryData,
  GameSave,
  HomeStoredPokemon,
  LanIpEntry,
  StoryIllustrationConfig,
  StoryPresetPack,
  SyncConflictStrategy,
  SyncDataStats,
  SyncBundleV1,
  SyncExportOptions,
  SyncMergeReport,
  SyncModuleCount,
  UserPersonaProfile,
  WorldbookCustomEntryData,
} from '../../shared/types';
import { APP_VERSION } from '../../shared/version';
import { DATA_DIR, ILLUSTRATIONS_DIR, store } from '../data/store';
import { diyRegistry } from '../data/diy-registry';
import { PRESET_PACKS_DIR, listPresetPacks, savePresetPack } from '../prompt/preset-manager';

const POKEMON_HOME_PATH = path.join(DATA_DIR, 'pokemon_home.json');
const ARENA_TEAMS_PATH = path.join(DATA_DIR, 'arena_teams.json');
const SYNC_BACKUP_DIR = path.join(DATA_DIR, 'saves', '.sync-backups');
const MAX_BACKUPS_PER_SAVE = 10;

const MAX_SINGLE_ILL_BYTES = 8 * 1024 * 1024;
const MAX_TOTAL_ILL_BYTES = 48 * 1024 * 1024;

export const DEFAULT_SYNC_EXPORT_OPTIONS: SyncExportOptions = {
  includeSaves: true,
  includePersonas: true,
  includeHome: true,
  includeDiy: true,
  includeWorldbook: true,
  includeArenaTeams: true,
  includeUiPrefs: true,
  includeApiKeys: false,
  includePrivatePresets: false,
  includeIllustrations: false,
};

export function normalizeSyncExportOptions(raw?: Partial<SyncExportOptions>): SyncExportOptions {
  return {
    includeSaves: raw?.includeSaves !== undefined ? Boolean(raw.includeSaves) : true,
    includePersonas: raw?.includePersonas !== undefined ? Boolean(raw.includePersonas) : true,
    includeHome: raw?.includeHome !== undefined ? Boolean(raw.includeHome) : true,
    includeDiy: raw?.includeDiy !== undefined ? Boolean(raw.includeDiy) : true,
    includeWorldbook: raw?.includeWorldbook !== undefined ? Boolean(raw.includeWorldbook) : true,
    includeArenaTeams: raw?.includeArenaTeams !== undefined ? Boolean(raw.includeArenaTeams) : true,
    includeUiPrefs: raw?.includeUiPrefs !== undefined ? Boolean(raw.includeUiPrefs) : true,
    // Sensitive & large assets STRICTLY default to false
    includeApiKeys: raw?.includeApiKeys === true,
    includePrivatePresets: raw?.includePrivatePresets === true,
    includeIllustrations: raw?.includeIllustrations === true,
  };
}

function emptyModuleCount(): SyncModuleCount {
  return { added: 0, updated: 0, keptLocal: 0, conflictCopies: 0 };
}

function readJsonFile<T>(fp: string, fallback: T): T {
  try {
    if (!fs.existsSync(fp)) return fallback;
    return JSON.parse(fs.readFileSync(fp, 'utf-8')) as T;
  } catch {
    return fallback;
  }
}

function writeJsonFile(fp: string, data: unknown) {
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.writeFileSync(fp, JSON.stringify(data, null, 2), 'utf-8');
}

function isVirtualAdapterName(name: string): boolean {
  return /vEthernet|WSL|Docker|Hyper-V|VMware|VirtualBox|Loopback|Teredo|Bluetooth|Hamachi|Tailscale|ZeroTier|Clash|TUN|TAP/i.test(
    name,
  );
}

function isPrivateIpv4(ip: string): boolean {
  return /^192\.168\./.test(ip) || /^10\./.test(ip) || /^172\.(1[6-9]|2\d|3[01])\./.test(ip);
}

export function listPrivateLanIps(): LanIpEntry[] {
  const ifaces = os.networkInterfaces();
  const list: LanIpEntry[] = [];
  for (const [name, addrs] of Object.entries(ifaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue;
      list.push({
        name,
        address: addr.address,
        isVirtual: isVirtualAdapterName(name),
      });
    }
  }
  list.sort((a, b) => {
    if (a.isVirtual !== b.isVirtual) return a.isVirtual ? 1 : -1;
    const ap = isPrivateIpv4(a.address) ? 0 : 1;
    const bp = isPrivateIpv4(b.address) ? 0 : 1;
    if (ap !== bp) return ap - bp;
    // Prefer 192.168.x.x first (most common home Wi-Fi)
    const a192 = a.address.startsWith('192.168.') ? 0 : 1;
    const b192 = b.address.startsWith('192.168.') ? 0 : 1;
    return a192 - b192;
  });
  return list;
}

function collectIllustrationFiles(): { rel: string; abs: string; size: number }[] {
  const out: { rel: string; abs: string; size: number }[] = [];
  if (!fs.existsSync(ILLUSTRATIONS_DIR)) return out;
  const dirs = fs.readdirSync(ILLUSTRATIONS_DIR, { withFileTypes: true });
  for (const d of dirs) {
    const subPath = path.join(ILLUSTRATIONS_DIR, d.name);
    if (d.isDirectory()) {
      const files = fs.readdirSync(subPath, { withFileTypes: true });
      for (const f of files) {
        if (!f.isFile() || !/\.(png|jpe?g|webp)$/i.test(f.name)) continue;
        const abs = path.join(subPath, f.name);
        const stat = fs.statSync(abs);
        out.push({ rel: `${d.name}/${f.name}`, abs, size: stat.size });
      }
    } else if (d.isFile() && /\.(png|jpe?g|webp)$/i.test(d.name)) {
      const stat = fs.statSync(subPath);
      out.push({ rel: d.name, abs: subPath, size: stat.size });
    }
  }
  return out;
}

export function buildSyncStats(): SyncDataStats {
  const saves = store.listSaves();
  const personas = store.getPersonasState().personas;
  const home = readJsonFile<HomeStoredPokemon[]>(POKEMON_HOME_PATH, []);
  const reg = diyRegistry.getRegistry();
  const diyTotal =
    (reg.characters?.length || 0) +
    (reg.species?.length || 0) +
    (reg.moves?.length || 0) +
    (reg.abilities?.length || 0) +
    (reg.items?.length || 0);
  const ills = collectIllustrationFiles();
  const presetPacks = listPresetPacks();
  return {
    saves: saves.length,
    personas: personas.length,
    home: Array.isArray(home) ? home.length : 0,
    diyTotal,
    illustrations: ills.length,
    presetPacks: presetPacks.length,
  };
}

export function exportSyncBundle(rawOpts?: Partial<SyncExportOptions>): SyncBundleV1 {
  const options = normalizeSyncExportOptions(rawOpts);
  const cfg = store.getConfig();

  const bundle: SyncBundleV1 = {
    schemaVersion: 1,
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    deviceName: os.hostname() || 'PokemonRPG-Device',
    options,
  };

  if (options.includeSaves) {
    const list = store.listSaves();
    const saves: GameSave[] = [];
    for (const s of list) {
      const full = store.getSave(s.id);
      if (full) saves.push(full);
    }
    bundle.saves = saves;
    bundle.customRulesLibrary = store.getCustomRulesLibrary();
  }

  if (options.includePersonas) {
    bundle.personas = store.getPersonasState();
    bundle.customAvatars = store.getCustomAvatars();
  }

  if (options.includeHome) {
    const home = readJsonFile<HomeStoredPokemon[]>(POKEMON_HOME_PATH, []);
    bundle.home = Array.isArray(home) ? home : [];
  }

  if (options.includeDiy) {
    bundle.diy = diyRegistry.getRegistry();
  }

  if (options.includeWorldbook) {
    bundle.worldbookOverrides = store.getWorldbookOverrides();
  }

  if (options.includeArenaTeams) {
    const teams = readJsonFile<unknown[]>(ARENA_TEAMS_PATH, []);
    bundle.arenaTeams = Array.isArray(teams) ? teams : [];
  }

  if (options.includeUiPrefs) {
    bundle.uiPrefs = {
      theme: cfg.theme,
      themeMode: cfg.themeMode,
      spriteStyle: cfg.spriteStyle,
      spriteScale: cfg.spriteScale,
      spriteFramingOverrides: cfg.spriteFramingOverrides,
      npcAvatarFramingOverrides: cfg.npcAvatarFramingOverrides,
      hudLayoutPrefs: cfg.hudLayoutPrefs,
      tmRuleMode: cfg.tmRuleMode,
      presetUserOverrides: cfg.presetUserOverrides,
      storyFontSize: cfg.storyFontSize,
      bgmPlayerEnabled: cfg.bgmPlayerEnabled,
      language: cfg.language,
      customUi: cfg.customUi,
      customUiSlots: cfg.customUiSlots || [],
      cheatMode: cfg.cheatMode,
      battleAiMode: cfg.battleAiMode,
      battleAiEngineId: cfg.battleAiEngineId,
    };
  }

  // Strictly opt-in: API Keys & Tokens
  if (options.includeApiKeys) {
    bundle.apiKeys = {
      activeProvider: cfg.activeProvider,
      ai: cfg.ai,
      aiProfiles: cfg.aiProfiles,
      judgeAi: cfg.judgeAi,
      summaryAi: cfg.summaryAi,
      naiApiKey: cfg.illustration?.naiApiKey || '',
    };
  }

  // Strictly opt-in: Private Presets (with naiApiKey explicitly stripped)
  if (options.includePrivatePresets) {
    const { naiApiKey: _dropKey, ...illNoKey } = cfg.illustration;
    bundle.privatePresets = {
      activePresetId: cfg.activePresetId,
      narrativeStyle: cfg.narrativeStyle,
      illustrationWithoutKey: illNoKey,
      presetPacks: listPresetPacks(),
    };
  }

  // Strictly opt-in: Local story illustrations
  if (options.includeIllustrations) {
    const files = collectIllustrationFiles();
    const map: Record<string, string> = {};
    let totalBytes = 0;
    for (const f of files) {
      if (f.size <= 0 || f.size > MAX_SINGLE_ILL_BYTES) continue;
      if (totalBytes + f.size > MAX_TOTAL_ILL_BYTES) break;
      try {
        map[f.rel] = fs.readFileSync(f.abs).toString('base64');
        totalBytes += f.size;
      } catch {
        // skip unreadable file
      }
    }
    bundle.illustrations = map;
  }

  return bundle;
}

function parseTs(iso?: string): number {
  if (!iso) return 0;
  const n = Date.parse(iso);
  return Number.isFinite(n) ? n : 0;
}

interface SaveProgressScore {
  messages: number;
  wins: number;
  badges: number;
  illustrations: number;
  partyCount: number;
  totalLevel: number;
}

function computeSaveProgressScore(save: GameSave): SaveProgressScore {
  const messages = Array.isArray(save.messages) ? save.messages.length : 0;
  let illustrations = 0;
  if (Array.isArray(save.messages)) {
    for (const m of save.messages) {
      if (Array.isArray(m?.illustrations)) {
        illustrations += m.illustrations.filter(x => x && x.status === 'done').length;
      }
    }
  }
  const wins = Number(save.battleWins) || 0;
  const badges = Array.isArray(save.state?.trainer?.badges) ? save.state.trainer.badges.length : 0;
  const party = Array.isArray(save.state?.party) ? save.state.party : [];
  const box = Array.isArray(save.state?.box) ? save.state.box : [];
  const totalLevel = [...party, ...box].reduce((sum, mon) => sum + (Number(mon?.level) || 0), 0);
  return { messages, wins, badges, illustrations, partyCount: party.length, totalLevel };
}

/**
 * Compare two saves by actual game progress FIRST, then updatedAt timestamp.
 * Returns:
 *   > 0  if incoming is strictly further ahead (or same progress & newer updatedAt)
 *   < 0  if local is strictly further ahead (or same progress & newer updatedAt)
 *   = 0  if tied
 */
export function compareSaveProgressThenTime(inc: GameSave, loc: GameSave): number {
  const ip = computeSaveProgressScore(inc);
  const lp = computeSaveProgressScore(loc);
  const keys: (keyof SaveProgressScore)[] = [
    'messages',
    'wins',
    'badges',
    'illustrations',
    'partyCount',
    'totalLevel',
  ];
  for (const k of keys) {
    if (ip[k] !== lp[k]) return ip[k] - lp[k];
  }
  const incTs = parseTs(inc.updatedAt);
  const locTs = parseTs(loc.updatedAt);
  return incTs - locTs;
}

function backupSaveBeforeOverwrite(loc: GameSave): void {
  try {
    const safeId = (loc.id || 'save').replace(/[^a-zA-Z0-9_-]/g, '') || 'save';
    fs.mkdirSync(SYNC_BACKUP_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fp = path.join(SYNC_BACKUP_DIR, `${safeId}__${stamp}.json`);
    fs.writeFileSync(fp, JSON.stringify(loc, null, 2), 'utf-8');
    // Prune older backups for this saveId to keep disk clean
    const prefix = `${safeId}__`;
    const all = fs
      .readdirSync(SYNC_BACKUP_DIR)
      .filter(name => name.startsWith(prefix) && name.endsWith('.json'))
      .sort()
      .reverse();
    for (const oldName of all.slice(MAX_BACKUPS_PER_SAVE)) {
      try {
        fs.unlinkSync(path.join(SYNC_BACKUP_DIR, oldName));
      } catch {
        // ignore prune failure
      }
    }
  } catch {
    // never block sync on backup IO failure
  }
}

function mergeById<T extends { id?: string; updatedAt?: string }>(
  localArr: T[],
  incomingArr: T[],
  strategy: SyncConflictStrategy,
): { merged: T[]; count: SyncModuleCount } {
  const count = emptyModuleCount();
  const map = new Map<string, T>();
  for (const item of localArr) {
    if (item && item.id) map.set(item.id, item);
  }
  for (const inc of incomingArr) {
    if (!inc || !inc.id) continue;
    const loc = map.get(inc.id);
    if (!loc) {
      map.set(inc.id, inc);
      count.added++;
      continue;
    }
    if (strategy === 'overwrite_local') {
      map.set(inc.id, inc);
      count.updated++;
      continue;
    }
    const incTs = parseTs(inc.updatedAt);
    const locTs = parseTs(loc.updatedAt);
    if (incTs > locTs) {
      map.set(inc.id, inc);
      count.updated++;
    } else {
      count.keptLocal++;
    }
  }
  return { merged: Array.from(map.values()), count };
}

function isSafeIllustrationRelPath(rel: string): boolean {
  if (!rel || typeof rel !== 'string') return false;
  if (path.isAbsolute(rel) || rel.includes('\\')) return false;
  const parts = rel.split('/');
  if (parts.length < 1 || parts.length > 2) return false;
  if (parts.some(p => !p || p === '.' || p === '..' || !/^[a-zA-Z0-9._-]+$/.test(p))) return false;
  return /\.(png|jpe?g|webp)$/i.test(parts[parts.length - 1]);
}

export function mergeSyncBundle(
  bundle: SyncBundleV1,
  opts?: { strategy?: SyncConflictStrategy; applyOptions?: Partial<SyncExportOptions> },
): SyncMergeReport {
  if (!bundle || bundle.schemaVersion !== 1) {
    throw new Error('不支持的同步包格式（需要 schemaVersion: 1）');
  }

  const strategy: SyncConflictStrategy =
    opts?.strategy === 'keep_both' || opts?.strategy === 'overwrite_local' ? opts.strategy : 'latest';
  const applyOpts = opts?.applyOptions || {};

  const modules: SyncMergeReport['modules'] = {
    saves: emptyModuleCount(),
    personas: emptyModuleCount(),
    home: emptyModuleCount(),
    diy: emptyModuleCount(),
    worldbook: emptyModuleCount(),
    arenaTeams: emptyModuleCount(),
    uiPrefs: false,
    apiKeys: false,
    privatePresets: emptyModuleCount(),
    illustrations: emptyModuleCount(),
  };

  // 1. Saves (always preserve non-empty customRules from both sides when merging!)
  const mergeRuleArrays = (
    primary?: GameSave['customRules'],
    secondary?: GameSave['customRules'],
  ): GameSave['customRules'] => {
    const pArr = Array.isArray(primary) ? primary : [];
    const sArr = Array.isArray(secondary) ? secondary : [];
    if (pArr.length === 0 && sArr.length === 0) return primary;
    if (pArr.length === 0) return sArr;
    if (sArr.length === 0) return pArr;
    const byId = new Map<string, NonNullable<GameSave['customRules']>[number]>();
    for (const r of sArr) if (r?.id) byId.set(r.id, r);
    for (const r of pArr) {
      if (!r?.id) continue;
      const old = byId.get(r.id);
      if (!old || parseTs(r.updatedAt) >= parseTs(old.updatedAt)) {
        byId.set(r.id, r);
      }
    }
    return Array.from(byId.values());
  };

  if (applyOpts.includeSaves !== false && Array.isArray(bundle.saves)) {
    for (const inc of bundle.saves) {
      if (!inc || !inc.id || !inc.state) continue;
      const loc = store.getSave(inc.id);
      if (!loc) {
        store.writeSave(inc, { preserveUpdatedAt: true });
        if (Array.isArray(inc.customRules) && inc.customRules.length > 0) {
          store.upsertCustomRulesLibrary(inc.customRules);
        }
        modules.saves.added++;
        continue;
      }
      if (strategy === 'overwrite_local') {
        backupSaveBeforeOverwrite(loc);
        const mergedSave: GameSave = {
          ...inc,
          customRules: mergeRuleArrays(inc.customRules, loc.customRules),
        };
        store.writeSave(mergedSave, { preserveUpdatedAt: true });
        modules.saves.updated++;
        continue;
      }
      const incMsgs = inc.messages?.length || 0;
      const locMsgs = loc.messages?.length || 0;
      const incLastId = inc.messages?.[incMsgs - 1]?.id || '';
      const locLastId = loc.messages?.[locMsgs - 1]?.id || '';
      const diverged = incLastId !== locLastId && incMsgs > 0 && locMsgs > 0;
      const cmp = compareSaveProgressThenTime(inc, loc);

      if (strategy === 'keep_both' && diverged && cmp !== 0) {
        const newer = cmp >= 0 ? inc : loc;
        const older = cmp >= 0 ? loc : inc;
        backupSaveBeforeOverwrite(loc);
        const copyId = `${inc.id}_sync_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
        store.writeSave(
          {
            ...older,
            id: copyId,
            name: `${older.name || '存档'}（同步副本）`,
          },
          { preserveUpdatedAt: true },
        );
        store.writeSave(
          {
            ...newer,
            id: inc.id,
            customRules: mergeRuleArrays(newer.customRules, older.customRules),
          },
          { preserveUpdatedAt: true },
        );
        modules.saves.updated++;
        modules.saves.conflictCopies++;
      } else if (cmp > 0) {
        backupSaveBeforeOverwrite(loc);
        store.writeSave(
          {
            ...inc,
            customRules: mergeRuleArrays(inc.customRules, loc.customRules),
          },
          { preserveUpdatedAt: true },
        );
        modules.saves.updated++;
      } else {
        // Local kept, but still merge any new customRules added on incoming side
        const mergedRules = mergeRuleArrays(loc.customRules, inc.customRules);
        if ((mergedRules?.length || 0) > (loc.customRules?.length || 0)) {
          store.writeSave({ ...loc, customRules: mergedRules }, { preserveUpdatedAt: true });
        }
        modules.saves.keptLocal++;
      }
    }
  }

  if (applyOpts.includeSaves !== false && Array.isArray(bundle.customRulesLibrary) && bundle.customRulesLibrary.length > 0) {
    store.upsertCustomRulesLibrary(bundle.customRulesLibrary);
  }

  // 2. Personas
  if (applyOpts.includePersonas !== false && bundle.personas && Array.isArray(bundle.personas.personas)) {
    const locState = store.getPersonasState();
    const res = mergeById<UserPersonaProfile>(locState.personas, bundle.personas.personas, strategy);
    const activeId = res.merged.some(p => p.id === locState.activePersonaId)
      ? locState.activePersonaId
      : bundle.personas.activePersonaId && res.merged.some(p => p.id === bundle.personas!.activePersonaId)
        ? bundle.personas.activePersonaId
        : res.merged[0]?.id || 'persona_default';
    store.replacePersonasState({ activePersonaId: activeId, personas: res.merged });
    modules.personas = res.count;
  }
  if (applyOpts.includePersonas !== false && bundle.customAvatars && typeof bundle.customAvatars === 'object') {
    store.mergeCustomAvatars(bundle.customAvatars, strategy === 'overwrite_local');
  }

  // 3. Home (Pokemon Cloud Storage)
  if (applyOpts.includeHome !== false && Array.isArray(bundle.home)) {
    const locHome = readJsonFile<HomeStoredPokemon[]>(POKEMON_HOME_PATH, []);
    const map = new Map<string, HomeStoredPokemon>();
    for (const h of Array.isArray(locHome) ? locHome : []) {
      const key = h?.pokemon?.uid || (h as any)?.id || '';
      if (key) map.set(key, h);
    }
    for (const inc of bundle.home) {
      const key = inc?.pokemon?.uid || (inc as any)?.id || '';
      if (!key) continue;
      if (!map.has(key)) {
        map.set(key, inc);
        modules.home.added++;
      } else if (strategy === 'overwrite_local') {
        map.set(key, inc);
        modules.home.updated++;
      } else {
        const loc = map.get(key)!;
        if (parseTs((inc as any).storedAt || (inc as any).updatedAt) > parseTs((loc as any).storedAt || (loc as any).updatedAt)) {
          map.set(key, inc);
          modules.home.updated++;
        } else {
          modules.home.keptLocal++;
        }
      }
    }
    writeJsonFile(POKEMON_HOME_PATH, Array.from(map.values()));
  }

  // 4. DIY Registry
  if (applyOpts.includeDiy !== false && bundle.diy) {
    const locReg = diyRegistry.getRegistry();
    const incReg = bundle.diy as DiyRegistryData;
    const cRes = mergeById<any>(locReg.characters || [], incReg.characters || [], strategy);
    const sRes = mergeById<any>(locReg.species || [], incReg.species || [], strategy);
    const mRes = mergeById<any>(locReg.moves || [], incReg.moves || [], strategy);
    const aRes = mergeById<any>(locReg.abilities || [], incReg.abilities || [], strategy);
    const iRes = mergeById<any>(locReg.items || [], incReg.items || [], strategy);
    diyRegistry.saveRegistry({
      characters: cRes.merged,
      species: sRes.merged,
      moves: mRes.merged,
      abilities: aRes.merged,
      items: iRes.merged,
    });
    for (const r of [cRes.count, sRes.count, mRes.count, aRes.count, iRes.count]) {
      modules.diy.added += r.added;
      modules.diy.updated += r.updated;
      modules.diy.keptLocal += r.keptLocal;
    }
  }

  // 5. Worldbook Overrides
  if (applyOpts.includeWorldbook !== false && bundle.worldbookOverrides) {
    const locWb = store.getWorldbookOverrides();
    const nextOverrides = { ...(locWb.overrides || {}) };
    for (const [k, v] of Object.entries(bundle.worldbookOverrides.overrides || {})) {
      if (!nextOverrides[k] || strategy === 'overwrite_local') {
        nextOverrides[k] = v;
        modules.worldbook.added++;
      } else {
        nextOverrides[k] = { ...nextOverrides[k], ...v };
        modules.worldbook.updated++;
      }
    }
    const cRes = mergeById<WorldbookCustomEntryData>(
      locWb.customEntries || [],
      bundle.worldbookOverrides.customEntries || [],
      strategy,
    );
    modules.worldbook.added += cRes.count.added;
    modules.worldbook.updated += cRes.count.updated;
    modules.worldbook.keptLocal += cRes.count.keptLocal;
    store.saveWorldbookOverrides({
      overrides: nextOverrides,
      customEntries: cRes.merged,
    });
  }

  // 6. Arena Teams
  if (applyOpts.includeArenaTeams !== false && Array.isArray(bundle.arenaTeams)) {
    const locTeams = readJsonFile<any[]>(ARENA_TEAMS_PATH, []);
    const res = mergeById<any>(Array.isArray(locTeams) ? locTeams : [], bundle.arenaTeams as any[], strategy);
    writeJsonFile(ARENA_TEAMS_PATH, res.merged);
    modules.arenaTeams = res.count;
  }

  // 7. Non-sensitive UI Prefs
  if (applyOpts.includeUiPrefs !== false && bundle.uiPrefs) {
    const p = bundle.uiPrefs;
    store.saveConfig({
      theme: p.theme,
      themeMode: p.themeMode,
      spriteStyle: p.spriteStyle,
      spriteScale: p.spriteScale,
      spriteFramingOverrides: p.spriteFramingOverrides,
      npcAvatarFramingOverrides: p.npcAvatarFramingOverrides,
      hudLayoutPrefs: p.hudLayoutPrefs,
      tmRuleMode: p.tmRuleMode,
      presetUserOverrides: p.presetUserOverrides,
      storyFontSize: p.storyFontSize,
      bgmPlayerEnabled: p.bgmPlayerEnabled,
      language: p.language,
      customUi: p.customUi,
      customUiSlots: p.customUiSlots,
      cheatMode: p.cheatMode,
      battleAiMode: p.battleAiMode,
      battleAiEngineId: p.battleAiEngineId,
    });
    modules.uiPrefs = true;
  }

  // 8. Opt-in API Keys & Tokens
  if (applyOpts.includeApiKeys === true && bundle.apiKeys) {
    const curCfg = store.getConfig();
    store.saveConfig({
      activeProvider: bundle.apiKeys.activeProvider || curCfg.activeProvider,
      ai: bundle.apiKeys.ai || curCfg.ai,
      aiProfiles: bundle.apiKeys.aiProfiles || curCfg.aiProfiles,
      judgeAi: bundle.apiKeys.judgeAi || curCfg.judgeAi,
      summaryAi: bundle.apiKeys.summaryAi || curCfg.summaryAi,
      illustration: {
        ...curCfg.illustration,
        naiApiKey: bundle.apiKeys.naiApiKey ?? curCfg.illustration.naiApiKey,
      },
    });
    modules.apiKeys = true;
  }

  // 9. Opt-in Private Presets
  if (applyOpts.includePrivatePresets === true && bundle.privatePresets) {
    const curCfg = store.getConfig();
    const pp = bundle.privatePresets;
    const mergedIll: StoryIllustrationConfig = {
      ...curCfg.illustration,
      ...(pp.illustrationWithoutKey || {}),
      // Preserve local naiApiKey unless apiKeys were also explicitly opted in
      naiApiKey: applyOpts.includeApiKeys === true && bundle.apiKeys?.naiApiKey
        ? bundle.apiKeys.naiApiKey
        : curCfg.illustration.naiApiKey,
    };
    store.saveConfig({
      activePresetId: pp.activePresetId || curCfg.activePresetId,
      narrativeStyle: { ...curCfg.narrativeStyle, ...(pp.narrativeStyle || (pp as any).utaha || {}) },
      illustration: mergedIll,
    });
    if (Array.isArray(pp.presetPacks)) {
      fs.mkdirSync(PRESET_PACKS_DIR, { recursive: true });
      const locPacks = new Map(listPresetPacks().map(p => [p.id, p]));
      for (const pack of pp.presetPacks as StoryPresetPack[]) {
        if (!pack || !pack.id) continue;
        const loc = locPacks.get(pack.id);
        if (!loc) {
          savePresetPack(pack);
          modules.privatePresets.added++;
        } else if (strategy === 'overwrite_local' || parseTs(pack.updatedAt) > parseTs(loc.updatedAt)) {
          savePresetPack(pack);
          modules.privatePresets.updated++;
        } else {
          modules.privatePresets.keptLocal++;
        }
      }
    }
  }

  // 10. Opt-in Local Illustrations
  if (applyOpts.includeIllustrations === true && bundle.illustrations && typeof bundle.illustrations === 'object') {
    fs.mkdirSync(ILLUSTRATIONS_DIR, { recursive: true });
    for (const [rel, b64] of Object.entries(bundle.illustrations)) {
      if (!isSafeIllustrationRelPath(rel) || typeof b64 !== 'string' || !b64) continue;
      const target = path.resolve(ILLUSTRATIONS_DIR, rel);
      if (!target.startsWith(path.resolve(ILLUSTRATIONS_DIR))) continue;
      if (fs.existsSync(target) && strategy !== 'overwrite_local') {
        modules.illustrations.keptLocal++;
        continue;
      }
      try {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, Buffer.from(b64, 'base64'));
        modules.illustrations.added++;
      } catch {
        // ignore broken image
      }
    }
  }

  const parts: string[] = [];
  if (modules.saves.added || modules.saves.updated || modules.saves.conflictCopies) {
    parts.push(
      `存档 +${modules.saves.added}/更新${modules.saves.updated}${modules.saves.conflictCopies ? `/副本${modules.saves.conflictCopies}` : ''}${modules.saves.keptLocal ? `/保留本机${modules.saves.keptLocal}` : ''}`,
    );
  } else if (modules.saves.keptLocal > 0) {
    parts.push(`存档已比对 ${modules.saves.keptLocal} 份（本机进度一致或更靠前，未覆盖）`);
  }
  if (modules.personas.added || modules.personas.updated) {
    parts.push(`档案 +${modules.personas.added}/更新${modules.personas.updated}`);
  }
  if (modules.home.added || modules.home.updated) {
    parts.push(`云仓 +${modules.home.added}/更新${modules.home.updated}`);
  }
  if (modules.diy.added || modules.diy.updated) {
    parts.push(`DIY +${modules.diy.added}/更新${modules.diy.updated}`);
  }
  if (modules.worldbook.added || modules.worldbook.updated) {
    parts.push(`世界书 +${modules.worldbook.added}/更新${modules.worldbook.updated}`);
  }
  if (modules.arenaTeams.added || modules.arenaTeams.updated) {
    parts.push(`对战队伍 +${modules.arenaTeams.added}/更新${modules.arenaTeams.updated}`);
  }
  if (modules.uiPrefs) parts.push('外观与字号已对齐');
  if (modules.apiKeys) parts.push('API密钥已合并');
  if (modules.privatePresets.added || modules.privatePresets.updated) {
    parts.push(`预设包 +${modules.privatePresets.added}/更新${modules.privatePresets.updated}`);
  }
  if (modules.illustrations.added) {
    parts.push(`插图 +${modules.illustrations.added}`);
  }

  return {
    ok: true,
    mergedAt: new Date().toISOString(),
    strategy,
    sourceDevice: bundle.deviceName || '未知设备',
    modules,
    summaryText: parts.length > 0 ? parts.join('，') : '双端数据已一致，无需新增或覆盖。',
  };
}

export async function generateQrSvgDataUrl(text: string): Promise<string> {
  if (!text) return '';
  const svg = await QRCode.toString(text, {
    type: 'svg',
    margin: 1,
    width: 220,
    color: { dark: '#0f172a', light: '#ffffff' },
  });
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
