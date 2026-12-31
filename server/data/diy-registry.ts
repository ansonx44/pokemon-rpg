import fs from 'node:fs';
import path from 'node:path';
import { TYPE_CN, normalizeAuraSpec } from '../../shared/constants';
import type {
  DiyAbilityEntry,
  DiyCharacterEntry,
  DiyItemEntry,
  DiyMoveEntry,
  DiyRegistryData,
  DiySpeciesEntry,
  PokedexSpecies,
} from '../../shared/types';
import { DATA_DIR } from './store';

function getDiyDir(): string {
  return path.join(DATA_DIR, 'diy');
}

function getDiyRegistryPath(): string {
  return path.join(getDiyDir(), 'registry.json');
}

function emptyRegistry(): DiyRegistryData {
  return {
    schemaVersion: 2,
    updatedAt: new Date().toISOString(),
    characters: [],
    species: [],
    moves: [],
    abilities: [],
    items: [],
  };
}

function normalizeCharacter(raw: Partial<DiyCharacterEntry>): DiyCharacterEntry {
  const name = String(raw.name || '未命名角色').trim();
  const safeId =
    String(raw.id || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '') || `diy_char_${Date.now().toString(36)}`;
  const aliases = Array.isArray(raw.aliases)
    ? raw.aliases.map(s => String(s || '').trim()).filter(Boolean)
    : [];
  const locations = Array.isArray(raw.locations)
    ? raw.locations.map(s => String(s || '').trim()).filter(Boolean)
    : [];
  const rawKeys = Array.isArray(raw.keys)
    ? raw.keys.map(s => String(s || '').trim()).filter(Boolean)
    : [];
  const keys = Array.from(new Set([name, ...aliases, ...locations, ...rawKeys].filter(Boolean)));
  const team = Array.isArray(raw.team)
    ? raw.team
        .filter(t => t && t.speciesId)
        .slice(0, 6)
        .map(t => ({
          speciesId: String(t.speciesId).trim().toLowerCase().replace(/[^a-z0-9_-]/g, ''),
          nickname: t.nickname ? String(t.nickname).trim() : undefined,
          level: Math.max(1, Math.min(100, Math.round(Number(t.level) || 20))),
          abilityId: t.abilityId ? String(t.abilityId).trim() : undefined,
          itemId: t.itemId ? String(t.itemId).trim() : undefined,
          moves: Array.isArray(t.moves) ? t.moves.map(m => String(m || '').trim()).filter(Boolean).slice(0, 4) : undefined,
          shiny: Boolean(t.shiny),
          isPartner: Boolean(t.isPartner),
        }))
    : [];

  return {
    id: safeId,
    name,
    aliases,
    title: String(raw.title || '原创旅行训练家').trim(),
    gender: raw.gender ? String(raw.gender).trim() : undefined,
    age: raw.age ? String(raw.age).trim() : undefined,
    region: String(raw.region || '关都地区').trim(),
    locations,
    summary: String(raw.summary || '').trim() || String(raw.loreContent || '').replace(/\s+/g, ' ').slice(0, 120),
    loreContent: String(raw.loreContent || '').trim(),
    keys,
    constant: Boolean(raw.constant),
    enabled: raw.enabled !== false,
    isDlc: Boolean(raw.isDlc),
    dlcPackName: raw.dlcPackName ? String(raw.dlcPackName).trim() : undefined,
    avatarDataUrl: raw.avatarDataUrl ? String(raw.avatarDataUrl).trim() : undefined,
    visualAnchor: raw.visualAnchor ? String(raw.visualAnchor).trim() : undefined,
    defaultAffinity: typeof raw.defaultAffinity === 'number' ? Math.max(0, Math.min(100, Math.round(raw.defaultAffinity))) : 40,
    sampleLines: Array.isArray(raw.sampleLines)
      ? raw.sampleLines.map(s => String(s || '').trim()).filter(Boolean).slice(0, 8)
      : [],
    aiDifficulty: raw.aiDifficulty || 'tactical',
    fieldId: raw.fieldId || 'standard',
    aura: raw.aura && raw.aura.title ? normalizeAuraSpec({ ...raw.aura, ownerName: raw.aura.ownerName || name }) : undefined,
    team,
    createdAt: raw.createdAt || new Date().toISOString(),
  };
}

function normalizeSpecies(raw: Partial<DiySpeciesEntry>): DiySpeciesEntry {
  const nameCn = String(raw.nameCn || '未命名DIY宝可梦').trim();
  const safeId =
    String(raw.id || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '') || `diy${Date.now().toString(36)}`;
  const types = Array.isArray(raw.types) && raw.types.length > 0
    ? raw.types.map(t => String(t || '').trim()).filter(Boolean).slice(0, 2)
    : ['Normal'];
  const bs = raw.baseStats || { hp: 80, atk: 80, def: 80, spa: 80, spd: 80, spe: 80 };
  const clampBs = (v: any) => Math.max(10, Math.min(255, Math.round(Number(v) || 80)));

  return {
    id: safeId,
    nameCn,
    nameEn: String(raw.nameEn || safeId).trim(),
    types,
    baseStats: {
      hp: clampBs(bs.hp),
      atk: clampBs(bs.atk),
      def: clampBs(bs.def),
      spa: clampBs(bs.spa),
      spd: clampBs(bs.spd),
      spe: clampBs(bs.spe),
    },
    abilities:
      Array.isArray(raw.abilities) && raw.abilities.length > 0
        ? raw.abilities.map(a => String(a || '').trim()).filter(Boolean).slice(0, 3)
        : ['pressure'],
    hiddenAbility: raw.hiddenAbility ? String(raw.hiddenAbility).trim() : undefined,
    learnset: Array.isArray(raw.learnset)
      ? raw.learnset.map(m => String(m || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '')).filter(Boolean)
      : ['tackle', 'protect', 'quickattack', 'hyperbeam'],
    spriteDataUrl: raw.spriteDataUrl ? String(raw.spriteDataUrl).trim() : undefined,
    flavorCn: String(raw.flavorCn || '').trim(),
    weightkg: Math.max(0.1, Number(raw.weightkg) || 35),
    heightm: Math.max(0.1, Number(raw.heightm) || 1.1),
    enabled: raw.enabled !== false,
    createdAt: raw.createdAt || new Date().toISOString(),
  };
}

function normalizeMove(raw: Partial<DiyMoveEntry>): DiyMoveEntry {
  const nameCn = String(raw.nameCn || '未命名DIY招式').trim();
  const safeId =
    String(raw.id || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '') || `diymv${Date.now().toString(36)}`;
  const category: DiyMoveEntry['category'] =
    raw.category === 'Physical' || raw.category === 'Special' || raw.category === 'Status'
      ? raw.category
      : 'Special';
  const basePower = category === 'Status' ? 0 : Math.max(10, Math.min(250, Math.round(Number(raw.basePower) || 80)));
  const accuracy =
    raw.accuracy === true || Number(raw.accuracy) <= 0
      ? true
      : Math.max(30, Math.min(100, Math.round(Number(raw.accuracy) || 100)));
  return {
    id: safeId,
    nameCn,
    nameEn: String(raw.nameEn || safeId).trim(),
    type: String(raw.type || 'Normal').trim() || 'Normal',
    category,
    basePower,
    accuracy,
    pp: Math.max(1, Math.min(40, Math.round(Number(raw.pp) || 15))),
    priority: Math.max(-6, Math.min(6, Math.round(Number(raw.priority) || 0))),
    effectType: raw.effectType || 'none',
    effectChance: Math.max(1, Math.min(100, Math.round(Number(raw.effectChance) || (category === 'Status' ? 100 : 30)))),
    descCn: String(raw.descCn || '通过 DIY 创意工坊自创的原创招式。').trim(),
    enabled: raw.enabled !== false,
    createdAt: raw.createdAt || new Date().toISOString(),
  };
}

function normalizeAbility(raw: Partial<DiyAbilityEntry>): DiyAbilityEntry {
  const nameCn = String(raw.nameCn || '未命名DIY特性').trim();
  const safeId =
    String(raw.id || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '') || `diyab${Date.now().toString(36)}`;
  return {
    id: safeId,
    nameCn,
    nameEn: String(raw.nameEn || safeId).trim(),
    effectType: raw.effectType || 'none',
    effectValue: raw.effectValue !== undefined ? Number(raw.effectValue) : undefined,
    descCn: String(raw.descCn || '通过 DIY 创意工坊自创的原创特性。').trim(),
    enabled: raw.enabled !== false,
    createdAt: raw.createdAt || new Date().toISOString(),
  };
}

function normalizeItem(raw: Partial<DiyItemEntry>): DiyItemEntry {
  const nameCn = String(raw.nameCn || '未命名DIY道具').trim();
  const safeId =
    String(raw.id || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '') || `diyit${Date.now().toString(36)}`;
  return {
    id: safeId,
    nameCn,
    nameEn: String(raw.nameEn || safeId).trim(),
    category: String(raw.category || 'held').trim() || 'held',
    price: Math.max(0, Math.round(Number(raw.price) || 3000)),
    effectType: raw.effectType || 'none',
    effectValue: raw.effectValue !== undefined ? Number(raw.effectValue) : undefined,
    descCn: String(raw.descCn || '通过 DIY 创意工坊自创的原创携带道具。').trim(),
    iconDataUrl: raw.iconDataUrl ? String(raw.iconDataUrl).trim() : undefined,
    enabled: raw.enabled !== false,
    createdAt: raw.createdAt || new Date().toISOString(),
  };
}

export function diySpeciesToPokedexSpecies(entry: DiySpeciesEntry, index = 0): PokedexSpecies {
  const bs = entry.baseStats;
  const bst = bs.hp + bs.atk + bs.def + bs.spa + bs.spd + bs.spe;
  const levelMoves: [number, string][] = (entry.learnset && entry.learnset.length > 0
    ? entry.learnset
    : ['tackle', 'quickattack', 'protect', 'bodyslam']
  ).map((mv, i) => [Math.min(100, i === 0 ? 1 : i * 6), mv]);

  const hashNum = 9001 + (index % 900);
  return {
    id: entry.id,
    num: hashNum,
    name: entry.nameEn || entry.id,
    nameCn: entry.nameCn,
    genusCn: 'DIY 自创宝可梦',
    baseSpecies: entry.nameEn || entry.id,
    forme: '',
    types: entry.types,
    typesCn: entry.types.map(t => TYPE_CN[t] || t),
    baseStats: { ...bs },
    bst,
    abilities: entry.abilities.length > 0 ? entry.abilities : ['pressure'],
    normalAbilities: entry.abilities.length > 0 ? entry.abilities : ['pressure'],
    hiddenAbility: entry.hiddenAbility,
    eggGroups: ['Undiscovered'],
    eggGroupsCn: ['DIY 定制'],
    catchRate: 45,
    genderRate: 4,
    baseHappiness: 70,
    hatchSteps: 5120,
    weightkg: entry.weightkg || 35,
    heightm: entry.heightm || 1.1,
    color: 'Blue',
    gen: 9,
    prevo: '',
    evos: [],
    evoLevel: null,
    evoType: '',
    evoCondition: '',
    evoItem: '',
    tags: ['DIY'],
    tier: 'DIY',
    isMega: false,
    isPrimal: false,
    canGigantamax: '',
    flavorCn: entry.flavorCn || '通过 DIY / DLC 创意工坊创建的专属宝可梦。',
    levelUpMoves: levelMoves,
    tmCount: entry.learnset?.length || 0,
    isDiy: true,
    customSpriteDataUrl: entry.spriteDataUrl,
  };
}

/**
 * Parse a SillyTavern World Info / Lorebook JSON file so users can import any character DLC entry in 1 click.
 */
export function parseSillyTavernWorldbookEntries(rawJson: any): {
  uid: string;
  comment: string;
  keys: string[];
  content: string;
  constant: boolean;
  enabled: boolean;
}[] {
  const entriesObj = rawJson?.entries;
  if (!entriesObj || typeof entriesObj !== 'object') return [];
  const rawList = Array.isArray(entriesObj) ? entriesObj : Object.values(entriesObj);
  const out: {
    uid: string;
    comment: string;
    keys: string[];
    content: string;
    constant: boolean;
    enabled: boolean;
  }[] = [];
  for (const item of rawList as any[]) {
    if (!item || typeof item !== 'object') continue;
    const content = String(item.content || '').trim();
    if (!content) continue;
    const comment = String(item.comment || item.title || `条目 ${item.uid ?? out.length}`).trim();
    const keys = Array.isArray(item.key)
      ? item.key.map((k: any) => String(k || '').trim()).filter(Boolean)
      : Array.isArray(item.keys)
        ? item.keys.map((k: any) => String(k || '').trim()).filter(Boolean)
        : [];
    out.push({
      uid: String(item.uid ?? out.length),
      comment,
      keys,
      content,
      constant: Boolean(item.constant),
      enabled: !item.disable,
    });
  }
  return out;
}

/**
 * Local DIY / DLC Registry layer for custom Characters / Pokémon / Moves / Abilities / Items.
 * Plugs directly into Worldbook injection, Pokedex, Phone Contacts, and ModdedPokemonBattle.
 */
class DiyRegistryService {
  getRegistry(): DiyRegistryData {
    const regPath = getDiyRegistryPath();
    if (!fs.existsSync(regPath)) {
      return emptyRegistry();
    }
    try {
      const raw = JSON.parse(fs.readFileSync(regPath, 'utf-8'));
      return {
        schemaVersion: Number(raw.schemaVersion) || 2,
        updatedAt: raw.updatedAt || new Date().toISOString(),
        characters: Array.isArray(raw.characters) ? raw.characters.map((c: any) => normalizeCharacter(c)) : [],
        species: Array.isArray(raw.species) ? raw.species.map((s: any) => normalizeSpecies(s)) : [],
        moves: Array.isArray(raw.moves) ? raw.moves.map((m: any) => normalizeMove(m)) : [],
        abilities: Array.isArray(raw.abilities) ? raw.abilities.map((a: any) => normalizeAbility(a)) : [],
        items: Array.isArray(raw.items) ? raw.items.map((it: any) => normalizeItem(it)) : [],
      };
    } catch {
      return emptyRegistry();
    }
  }

  saveRegistry(data: Partial<DiyRegistryData>): DiyRegistryData {
    const cur = this.getRegistry();
    const merged: DiyRegistryData = {
      schemaVersion: 2,
      updatedAt: new Date().toISOString(),
      characters: Array.isArray(data.characters) ? data.characters.map(c => normalizeCharacter(c)) : cur.characters,
      species: Array.isArray(data.species) ? data.species.map(s => normalizeSpecies(s)) : cur.species,
      moves: Array.isArray(data.moves) ? data.moves.map(m => normalizeMove(m)) : cur.moves,
      abilities: Array.isArray(data.abilities) ? data.abilities.map(a => normalizeAbility(a)) : cur.abilities,
      items: Array.isArray(data.items) ? data.items.map(it => normalizeItem(it)) : cur.items,
    };
    fs.mkdirSync(getDiyDir(), { recursive: true });
    fs.writeFileSync(getDiyRegistryPath(), JSON.stringify(merged, null, 2), 'utf-8');
    return merged;
  }

  listEnabledCharacters(): DiyCharacterEntry[] {
    return this.getRegistry().characters.filter(c => c.enabled !== false);
  }

  getCharacterById(id: string): DiyCharacterEntry | undefined {
    if (!id) return undefined;
    return this.getRegistry().characters.find(c => c.id === id);
  }

  findEnabledCharacter(query?: string): DiyCharacterEntry | undefined {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return undefined;
    const enabled = this.listEnabledCharacters();
    return (
      enabled.find(c => c.id.toLowerCase() === q || c.name.toLowerCase() === q) ||
      enabled.find(c => c.aliases.some(a => a.toLowerCase() === q)) ||
      enabled.find(c => q.includes(c.name.toLowerCase()) || c.aliases.some(a => a.length >= 2 && q.includes(a.toLowerCase())))
    );
  }

  upsertCharacter(input: Partial<DiyCharacterEntry>): { registry: DiyRegistryData; entry: DiyCharacterEntry } {
    const cur = this.getRegistry();
    const entry = normalizeCharacter(input);
    const idx = cur.characters.findIndex(c => c.id === entry.id);
    const nextChars = [...cur.characters];
    if (idx >= 0) {
      nextChars[idx] = { ...entry, createdAt: cur.characters[idx].createdAt || entry.createdAt };
    } else {
      nextChars.unshift(entry);
    }
    const saved = this.saveRegistry({ characters: nextChars });
    return { registry: saved, entry: saved.characters.find(c => c.id === entry.id) || entry };
  }

  toggleCharacter(id: string, enabled: boolean): DiyRegistryData {
    const cur = this.getRegistry();
    const nextChars = cur.characters.map(c => (c.id === id ? { ...c, enabled } : c));
    return this.saveRegistry({ characters: nextChars });
  }

  deleteCharacter(id: string): DiyRegistryData {
    const cur = this.getRegistry();
    return this.saveRegistry({ characters: cur.characters.filter(c => c.id !== id) });
  }

  listEnabledSpecies(): DiySpeciesEntry[] {
    return this.getRegistry().species.filter(s => s.enabled !== false);
  }

  getSpeciesEntry(query: string): DiySpeciesEntry | undefined {
    const q = String(query || '').trim();
    if (!q) return undefined;
    const id = q.toLowerCase().replace(/[^a-z0-9]/g, '');
    const list = this.listEnabledSpecies();
    return (
      list.find(s => s.id === id || s.id === q.toLowerCase()) ||
      list.find(s => s.nameCn === q || (s.nameEn && s.nameEn.toLowerCase() === q.toLowerCase()))
    );
  }

  findSpeciesAsPokedex(query: string): PokedexSpecies | undefined {
    const list = this.listEnabledSpecies();
    const q = String(query || '').trim();
    if (!q) return undefined;
    const id = q.toLowerCase().replace(/[^a-z0-9]/g, '');
    const idx = list.findIndex(
      s =>
        s.id === id ||
        s.id === q.toLowerCase() ||
        s.nameCn === q ||
        (s.nameEn && s.nameEn.toLowerCase() === q.toLowerCase()),
    );
    if (idx < 0) return undefined;
    return diySpeciesToPokedexSpecies(list[idx], idx);
  }

  listAllSpeciesAsPokedex(): PokedexSpecies[] {
    return this.listEnabledSpecies().map((s, idx) => diySpeciesToPokedexSpecies(s, idx));
  }

  upsertSpecies(input: Partial<DiySpeciesEntry>): { registry: DiyRegistryData; entry: DiySpeciesEntry } {
    const cur = this.getRegistry();
    const entry = normalizeSpecies(input);
    const idx = cur.species.findIndex(s => s.id === entry.id);
    const nextSpecies = [...cur.species];
    if (idx >= 0) {
      nextSpecies[idx] = { ...entry, createdAt: cur.species[idx].createdAt || entry.createdAt };
    } else {
      nextSpecies.unshift(entry);
    }
    const saved = this.saveRegistry({ species: nextSpecies });
    return { registry: saved, entry: saved.species.find(s => s.id === entry.id) || entry };
  }

  deleteSpecies(id: string): DiyRegistryData {
    const cur = this.getRegistry();
    return this.saveRegistry({ species: cur.species.filter(s => s.id !== id) });
  }

  // ---------- DIY Moves ----------
  listEnabledMoves(): DiyMoveEntry[] {
    return this.getRegistry().moves.filter(m => m.enabled !== false);
  }

  getMoveEntry(query: string): DiyMoveEntry | undefined {
    const q = String(query || '').trim();
    if (!q) return undefined;
    const id = q.toLowerCase().replace(/[^a-z0-9]/g, '');
    return this.listEnabledMoves().find(
      m => m.id === id || m.id === q.toLowerCase() || m.nameCn === q || (m.nameEn && m.nameEn.toLowerCase() === q.toLowerCase()),
    );
  }

  upsertMove(input: Partial<DiyMoveEntry>): { registry: DiyRegistryData; entry: DiyMoveEntry } {
    const cur = this.getRegistry();
    const entry = normalizeMove(input);
    const idx = cur.moves.findIndex(m => m.id === entry.id);
    const next = [...cur.moves];
    if (idx >= 0) next[idx] = { ...entry, createdAt: cur.moves[idx].createdAt || entry.createdAt };
    else next.unshift(entry);
    const saved = this.saveRegistry({ moves: next });
    return { registry: saved, entry: saved.moves.find(m => m.id === entry.id) || entry };
  }

  deleteMove(id: string): DiyRegistryData {
    const cur = this.getRegistry();
    return this.saveRegistry({ moves: cur.moves.filter(m => m.id !== id) });
  }

  // ---------- DIY Abilities ----------
  listEnabledAbilities(): DiyAbilityEntry[] {
    return this.getRegistry().abilities.filter(a => a.enabled !== false);
  }

  getAbilityEntry(query: string): DiyAbilityEntry | undefined {
    const q = String(query || '').trim();
    if (!q) return undefined;
    const id = q.toLowerCase().replace(/[^a-z0-9]/g, '');
    return this.listEnabledAbilities().find(
      a => a.id === id || a.id === q.toLowerCase() || a.nameCn === q || (a.nameEn && a.nameEn.toLowerCase() === q.toLowerCase()),
    );
  }

  upsertAbility(input: Partial<DiyAbilityEntry>): { registry: DiyRegistryData; entry: DiyAbilityEntry } {
    const cur = this.getRegistry();
    const entry = normalizeAbility(input);
    const idx = cur.abilities.findIndex(a => a.id === entry.id);
    const next = [...cur.abilities];
    if (idx >= 0) next[idx] = { ...entry, createdAt: cur.abilities[idx].createdAt || entry.createdAt };
    else next.unshift(entry);
    const saved = this.saveRegistry({ abilities: next });
    return { registry: saved, entry: saved.abilities.find(a => a.id === entry.id) || entry };
  }

  deleteAbility(id: string): DiyRegistryData {
    const cur = this.getRegistry();
    return this.saveRegistry({ abilities: cur.abilities.filter(a => a.id !== id) });
  }

  // ---------- DIY Items ----------
  listEnabledItems(): DiyItemEntry[] {
    return this.getRegistry().items.filter(it => it.enabled !== false);
  }

  getItemEntry(query: string): DiyItemEntry | undefined {
    const q = String(query || '').trim();
    if (!q) return undefined;
    const id = q.toLowerCase().replace(/[^a-z0-9]/g, '');
    return this.listEnabledItems().find(
      it => it.id === id || it.id === q.toLowerCase() || it.nameCn === q || (it.nameEn && it.nameEn.toLowerCase() === q.toLowerCase()),
    );
  }

  upsertItem(input: Partial<DiyItemEntry>): { registry: DiyRegistryData; entry: DiyItemEntry } {
    const cur = this.getRegistry();
    const entry = normalizeItem(input);
    const idx = cur.items.findIndex(it => it.id === entry.id);
    const next = [...cur.items];
    if (idx >= 0) next[idx] = { ...entry, createdAt: cur.items[idx].createdAt || entry.createdAt };
    else next.unshift(entry);
    const saved = this.saveRegistry({ items: next });
    return { registry: saved, entry: saved.items.find(it => it.id === entry.id) || entry };
  }

  deleteItem(id: string): DiyRegistryData {
    const cur = this.getRegistry();
    return this.saveRegistry({ items: cur.items.filter(it => it.id !== id) });
  }

  importBundle(bundle: Partial<DiyRegistryData>): {
    registry: DiyRegistryData;
    added: { characters: number; species: number; moves: number; abilities: number; items: number };
  } {
    const cur = this.getRegistry();
    const mergeById = <T extends { id: string }>(
      existing: T[],
      incoming?: T[],
      normalizer?: (x: T) => T,
    ): { list: T[]; count: number } => {
      if (!Array.isArray(incoming) || incoming.length === 0) return { list: existing, count: 0 };
      const map = new Map<string, T>(existing.map(x => [x.id, x]));
      let added = 0;
      for (const rawItem of incoming) {
        if (!rawItem) continue;
        const item = normalizer ? normalizer(rawItem) : rawItem;
        if (!item.id) continue;
        if (!map.has(item.id)) added++;
        map.set(item.id, item);
      }
      return { list: Array.from(map.values()), count: added };
    };

    const ch = mergeById<DiyCharacterEntry>(cur.characters, bundle.characters, c => normalizeCharacter(c));
    const sp = mergeById<DiySpeciesEntry>(cur.species, bundle.species, s => normalizeSpecies(s));
    const mv = mergeById<DiyMoveEntry>(cur.moves, bundle.moves, m => normalizeMove(m));
    const ab = mergeById<DiyAbilityEntry>(cur.abilities, bundle.abilities, a => normalizeAbility(a));
    const it = mergeById<DiyItemEntry>(cur.items, bundle.items, x => normalizeItem(x));

    const saved = this.saveRegistry({
      characters: ch.list,
      species: sp.list,
      moves: mv.list,
      abilities: ab.list,
      items: it.list,
    });
    return {
      registry: saved,
      added: {
        characters: ch.count,
        species: sp.count,
        moves: mv.count,
        abilities: ab.count,
        items: it.count,
      },
    };
  }
}

export const diyRegistry = new DiyRegistryService();
