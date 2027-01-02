import type {
  AuraSpec,
  BattleAiDifficulty,
  BattleDifficultyMode,
  BattlePlayerAction,
  BattleSnapshot,
  DynamicFieldSpec,
  PokedexAbility,
  PokedexItem,
  PokedexMove,
  PokedexSpecies,
  PokemonInstance,
} from '@shared/types';
import type { BattleAiDifficultySpec, BattleDifficultyModeSpec } from '@shared/constants';

export interface ArenaOfficialTrainerMeta {
  id: string;
  name: string;
  title: string;
  region: string;
  cityCn: string;
  kind: string;
  specialtyType: string;
  specialtyTypeCn: string;
  style: string;
  styleLabel: string;
  tacticCn: string;
  fieldId: string;
  fieldNameCn: string;
  mechanic: string;
  teamCount: number;
  aceSpeciesId: string;
  aceSpeciesNum: number;
  aceNameCn: string;
}

export interface ArenaMetaResponse {
  difficulties: BattleAiDifficultySpec[];
  difficultyModes?: BattleDifficultyModeSpec[];
  auras: AuraSpec[];
  fields: DynamicFieldSpec[];
  natures: { id: string; label: string }[];
  types: { id: string; nameCn: string }[];
  typeChart: Record<string, Record<string, number>>;
  popularItems: { id: string; nameCn: string; descCn: string }[];
  stats: {
    speciesCount: number;
    movesCount: number;
    abilitiesCount: number;
    itemsCount: number;
    trainersCount?: number;
  };
  officialTrainers?: ArenaOfficialTrainerMeta[];
}

export interface ArenaSavedTeam {
  id: string;
  name: string;
  description?: string;
  isBuiltin?: boolean;
  updatedAt: string;
  team: PokemonInstance[];
}

export interface ArenaSpeciesLite {
  id: string;
  num: number;
  name: string;
  nameCn: string;
  forme: string;
  types: string[];
  typesCn: string[];
  baseStats: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
  abilities: string[];
  abilitiesCn: string[];
  hiddenAbility?: string;
  hiddenAbilityCn?: string;
}

export interface ArenaLearnsetMove {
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
}

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data as T;
}

export const arenaApi = {
  getMeta: () => req<ArenaMetaResponse>('/api/arena/meta'),
  searchSpecies: (q: string, type = '', includeForms = true, limit = 60) => {
    const sp = new URLSearchParams();
    if (q) sp.set('q', q);
    if (type) sp.set('type', type);
    sp.set('forms', includeForms ? '1' : '0');
    sp.set('limit', String(limit));
    return req<{ total: number; items: ArenaSpeciesLite[] }>(`/api/arena/pokedex/species?${sp.toString()}`);
  },
  getSpeciesDetail: (id: string, level = 65) =>
    req<{ species: PokedexSpecies; learnset: ArenaLearnsetMove[]; defaultInstance: PokemonInstance }>(
      `/api/arena/pokedex/species/${encodeURIComponent(id)}/detail?level=${level}`,
    ),
  searchMoves: (q: string, type = '') => {
    const sp = new URLSearchParams();
    if (q) sp.set('q', q);
    if (type) sp.set('type', type);
    sp.set('limit', '80');
    return req<{ items: PokedexMove[] }>(`/api/arena/pokedex/moves?${sp.toString()}`);
  },
  searchAbilities: (q: string) =>
    req<{ items: PokedexAbility[] }>(`/api/arena/pokedex/abilities?q=${encodeURIComponent(q)}&limit=80`),
  searchItems: (q: string) =>
    req<{ items: PokedexItem[] }>(`/api/arena/pokedex/items?q=${encodeURIComponent(q)}&limit=80`),
  calcStats: (pokemon: Partial<PokemonInstance>) =>
    req<{
      pokemon: PokemonInstance;
      stats: { maxHp: number; atk: number; def: number; spa: number; spd: number; spe: number; bstUsed: number };
    }>('/api/arena/pokemon/stats', { method: 'POST', body: JSON.stringify({ pokemon }) }),
  getTeams: () => req<{ teams: ArenaSavedTeam[] }>('/api/arena/teams'),
  saveTeam: (payload: { id?: string; name: string; description?: string; team: PokemonInstance[] }) =>
    req<{ saved: ArenaSavedTeam; teams: ArenaSavedTeam[] }>('/api/arena/teams', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteTeam: (id: string) =>
    req<{ ok: boolean; teams: ArenaSavedTeam[] }>(`/api/arena/teams/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  generateRandomTeam: (count: number, level: number, allowLegendaries = false) =>
    req<{ team: PokemonInstance[] }>('/api/arena/random-team', {
      method: 'POST',
      body: JSON.stringify({ count, level, allowLegendaries }),
    }),
  startBattle: (payload: Record<string, unknown>) =>
    req<BattleSnapshot>('/api/arena/battle/start', { method: 'POST', body: JSON.stringify(payload) }),
  battleAction: (battleId: string, action: BattlePlayerAction) =>
    req<BattleSnapshot>(`/api/arena/battle/${encodeURIComponent(battleId)}/action`, {
      method: 'POST',
      body: JSON.stringify(action),
    }),
  setBattleDifficulty: (battleId: string, difficulty: BattleAiDifficulty) =>
    req<BattleSnapshot>(`/api/arena/battle/${encodeURIComponent(battleId)}/difficulty`, {
      method: 'PUT',
      body: JSON.stringify({ difficulty }),
    }),
  setBattleDifficultyMode: (battleId: string, difficultyMode: BattleDifficultyMode) =>
    req<BattleSnapshot>(`/api/arena/battle/${encodeURIComponent(battleId)}/difficulty`, {
      method: 'PUT',
      body: JSON.stringify({ difficultyMode }),
    }),
  closeBattle: (battleId: string) =>
    req<{ ok: boolean }>(`/api/arena/battle/${encodeURIComponent(battleId)}/close`, { method: 'POST' }),
};
