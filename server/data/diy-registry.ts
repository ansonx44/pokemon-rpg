import fs from 'node:fs';
import path from 'node:path';
import type {
  DiyAbilityEntry,
  DiyItemEntry,
  DiyMoveEntry,
  DiyRegistryData,
  DiySpeciesEntry,
} from '../../shared/types';
import { DATA_DIR } from './store';

const DIY_DIR = path.join(DATA_DIR, 'diy');
const DIY_REGISTRY_PATH = path.join(DIY_DIR, 'registry.json');

function emptyRegistry(): DiyRegistryData {
  return {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    species: [],
    moves: [],
    abilities: [],
    items: [],
  };
}

/**
 * Reserved local DIY Registry layer for custom Pokémon / Moves / Abilities / Items.
 * Exposes full read / write / import / export contracts so a future DIY editor or
 * workshop importer can plug directly into Pokedex, Team Builder, and ModdedPokemonBattle.
 */
class DiyRegistryService {
  getRegistry(): DiyRegistryData {
    if (!fs.existsSync(DIY_REGISTRY_PATH)) {
      return emptyRegistry();
    }
    try {
      const raw = JSON.parse(fs.readFileSync(DIY_REGISTRY_PATH, 'utf-8'));
      return {
        schemaVersion: Number(raw.schemaVersion) || 1,
        updatedAt: raw.updatedAt || new Date().toISOString(),
        species: Array.isArray(raw.species) ? raw.species : [],
        moves: Array.isArray(raw.moves) ? raw.moves : [],
        abilities: Array.isArray(raw.abilities) ? raw.abilities : [],
        items: Array.isArray(raw.items) ? raw.items : [],
      };
    } catch {
      return emptyRegistry();
    }
  }

  saveRegistry(data: Partial<DiyRegistryData>): DiyRegistryData {
    const cur = this.getRegistry();
    const merged: DiyRegistryData = {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      species: Array.isArray(data.species) ? data.species : cur.species,
      moves: Array.isArray(data.moves) ? data.moves : cur.moves,
      abilities: Array.isArray(data.abilities) ? data.abilities : cur.abilities,
      items: Array.isArray(data.items) ? data.items : cur.items,
    };
    fs.mkdirSync(DIY_DIR, { recursive: true });
    fs.writeFileSync(DIY_REGISTRY_PATH, JSON.stringify(merged, null, 2), 'utf-8');
    return merged;
  }

  importBundle(bundle: Partial<DiyRegistryData>): {
    registry: DiyRegistryData;
    added: { species: number; moves: number; abilities: number; items: number };
  } {
    const cur = this.getRegistry();
    const mergeById = <T extends { id: string }>(existing: T[], incoming?: T[]): { list: T[]; count: number } => {
      if (!Array.isArray(incoming) || incoming.length === 0) return { list: existing, count: 0 };
      const map = new Map<string, T>(existing.map(x => [x.id, x]));
      let added = 0;
      for (const item of incoming) {
        if (!item || !item.id) continue;
        if (!map.has(item.id)) added++;
        map.set(item.id, item);
      }
      return { list: Array.from(map.values()), count: added };
    };

    const sp = mergeById<DiySpeciesEntry>(cur.species, bundle.species);
    const mv = mergeById<DiyMoveEntry>(cur.moves, bundle.moves);
    const ab = mergeById<DiyAbilityEntry>(cur.abilities, bundle.abilities);
    const it = mergeById<DiyItemEntry>(cur.items, bundle.items);

    const saved = this.saveRegistry({
      species: sp.list,
      moves: mv.list,
      abilities: ab.list,
      items: it.list,
    });
    return {
      registry: saved,
      added: { species: sp.count, moves: mv.count, abilities: ab.count, items: it.count },
    };
  }
}

export const diyRegistry = new DiyRegistryService();
