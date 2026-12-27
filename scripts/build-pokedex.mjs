/**
 * Build complete offline Chinese + English Pokédex, Moves, Abilities, Items & Learnsets
 * from @pkmn/dex + @pkmn/sim + PokeAPI zh-Hans CSVs + Card 14.5 CN slug map.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Dex } from '@pkmn/sim';

const ROOT = 'E:\\pokemonRPG';
const OUT_DIR = path.join(ROOT, 'data', 'pokedex');
const CACHE_DIR = path.join(OUT_DIR, '_csv_cache');
const CARD_SLUG_MAP_PATH = path.join(ROOT, 'data', 'world', 'card_cn_slug_map.json');
fs.mkdirSync(CACHE_DIR, { recursive: true });

const CSV_MIRRORS = [
  'https://fastly.jsdelivr.net/gh/PokeAPI/pokeapi@master/data/v2/csv/',
  'https://cdn.jsdelivr.net/gh/PokeAPI/pokeapi@master/data/v2/csv/',
  'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/',
];

function toId(str) {
  return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

async function fetchCsv(filename) {
  const cached = path.join(CACHE_DIR, filename);
  if (fs.existsSync(cached) && fs.statSync(cached).size > 100) {
    return fs.readFileSync(cached, 'utf-8');
  }
  let lastErr;
  for (const base of CSV_MIRRORS) {
    try {
      const url = base + filename;
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      const txt = await res.text();
      fs.writeFileSync(cached, txt, 'utf-8');
      console.log(`  downloaded ${filename} (${(txt.length / 1024).toFixed(1)} KB)`);
      return txt;
    } catch (e) {
      lastErr = e;
    }
  }
  console.warn(`  [WARN] failed to download ${filename}: ${lastErr?.message}`);
  return '';
}

function parseCsv(text) {
  if (!text) return [];
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      continue;
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  if (rows.length < 2) return [];
  const header = rows[0];
  return rows.slice(1).filter(r => r.length >= header.length).map(r => {
    const obj = {};
    for (let i = 0; i < header.length; i++) obj[header[i]] = r[i];
    return obj;
  });
}

function buildLangMap(rows, idCol, nameCol) {
  const byNum = new Map();
  for (const r of rows) {
    const id = r[idCol];
    const lang = r.local_language_id || r.language_id;
    if (lang !== '9' && lang !== '12' && lang !== '4') continue;
    if (!byNum.has(id)) byNum.set(id, {});
    const entry = byNum.get(id);
    if (lang === '9') entry.en = r[nameCol];
    else if (lang === '12') entry.zhHans = r[nameCol];
    else if (lang === '4' && !entry.zhHant) entry.zhHant = r[nameCol];
  }
  const byEnId = new Map();
  const byNumId = new Map();
  for (const [num, v] of byNum) {
    const zh = v.zhHans || v.zhHant || '';
    if (zh) byNumId.set(Number(num), zh);
    if (v.en && zh) byEnId.set(toId(v.en), zh);
  }
  return { byEnId, byNumId };
}

const DEXIT_MOVE_PLACEHOLDER_RE =
  /无法使用这个招式|無法使用這個招式|无法使用此招式|建议忘记这个招式|建議忘記這個招式|This move can[’']t be used/i;

function buildFlavorMap(rows, idCol, textCol, opts = {}) {
  const skipDexitPlaceholder = Boolean(opts.skipDexitPlaceholder);
  const map = new Map();
  for (const r of rows) {
    const lang = r.language_id;
    if (lang !== '12' && lang !== '4') continue;
    const id = Number(r[idCol]);
    const clean = (r[textCol] || '')
      .replace(/\s+/g, ' ')
      .replace(/([\u4e00-\u9fff，。！？、；：（）「」])\s+([\u4e00-\u9fff])/g, '$1$2')
      .replace(/([\u4e00-\u9fff])\s+([\u4e00-\u9fff，。！？、；：（）「」])/g, '$1$2')
      .trim();
    if (!clean) continue;
    if (skipDexitPlaceholder && DEXIT_MOVE_PLACEHOLDER_RE.test(clean)) continue;
    const vg = Number(r.version_group_id || 0);
    const cur = map.get(id);
    if (!cur || (cur.lang !== '12' && lang === '12') || (cur.lang === lang && vg >= cur.vg)) {
      map.set(id, { lang, vg, text: clean });
    }
  }
  return new Map([...map.entries()].map(([k, v]) => [k, v.text]));
}

const FORM_SUFFIX_CN = [
  ['-Mega-X', '（超级进化X）'],
  ['-Mega-Y', '（超级进化Y）'],
  ['-Mega', '（超级进化）'],
  ['-Gmax', '（超极巨化）'],
  ['-Alola', '（阿罗拉）'],
  ['-Galar', '（伽勒尔）'],
  ['-Hisui', '（洗翠）'],
  ['-Paldea-Combat', '（帕底亚·斗战种）'],
  ['-Paldea-Blaze', '（帕底亚·火炽种）'],
  ['-Paldea-Aqua', '（帕底亚·水澜种）'],
  ['-Paldea', '（帕底亚）'],
  ['-Primal', '（原始回归）'],
  ['-Origin', '（起源形态）'],
  ['-Therian', '（灵兽形态）'],
  ['-Incarnate', '（化身形态）'],
  ['-Black', '（暗黑）'],
  ['-White', '（焰白）'],
  ['-Ash', '（小智版）'],
  ['-Dusk-Mane', '（黄昏之鬃）'],
  ['-Dawn-Wings', '（拂晓之翼）'],
  ['-Ultra', '（究极）'],
  ['-Crowned', '（剑/盾之王）'],
  ['-Ice', '（骑白马）'],
  ['-Shadow', '（骑黑马）'],
  ['-Rapid-Strike', '（连击流）'],
  ['-Single-Strike', '（一击流）'],
  ['-Bloodmoon', '（赫月）'],
  ['-Terastal', '（太晶形态）'],
  ['-Stellar', '（星晶形态）'],
  ['-Wellspring', '（水井面具）'],
  ['-Hearthflame', '（火灶面具）'],
  ['-Cornerstone', '（础石面具）'],
  ['-Wash', '（清洗洛托姆）'],
  ['-Heat', '（加热洛托姆）'],
  ['-Frost', '（结冰洛托姆）'],
  ['-Fan', '（旋转洛托姆）'],
  ['-Mow', '（切割洛托姆）'],
];

const TYPE_CN = {
  Normal: '一般', Fire: '火', Water: '水', Electric: '电', Grass: '草', Ice: '冰',
  Fighting: '格斗', Poison: '毒', Ground: '地面', Flying: '飞行', Psychic: '超能力',
  Bug: '虫', Rock: '岩石', Ghost: '幽灵', Dragon: '龙', Dark: '恶', Steel: '钢',
  Fairy: '妖精', Stellar: '星晶',
};

const EGG_GROUP_CN = {
  Monster: '怪兽',
  'Water 1': '水中1',
  Bug: '虫',
  Flying: '飞行',
  Field: '陆上',
  Fairy: '妖精',
  Grass: '植物',
  'Human-Like': '人形',
  'Water 3': '水中3',
  Mineral: '矿物',
  Amorphous: '不定形',
  'Water 2': '水中2',
  Ditto: '百变怪',
  Dragon: '龙',
  Undiscovered: '未发现',
};

const XIANJIU_MIRRORS = [
  'https://cdn.jsdelivr.net/gh/xianjiu0926/Pokemon@main/',
  'https://fastly.jsdelivr.net/gh/xianjiu0926/Pokemon@main/',
  'https://raw.githubusercontent.com/xianjiu0926/Pokemon/main/',
];

async function fetchXianjiuJson(filename) {
  const dest = path.join(OUT_DIR, filename);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 20) {
    return JSON.parse(fs.readFileSync(dest, 'utf-8'));
  }
  for (const base of XIANJIU_MIRRORS) {
    try {
      const res = await fetch(base + filename, { signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const parsed = JSON.parse(text);
      fs.writeFileSync(dest, JSON.stringify(parsed), 'utf-8');
      console.log(`  downloaded ${filename} (${(text.length / 1024).toFixed(1)} KB)`);
      return parsed;
    } catch {
      // try next mirror
    }
  }
  console.warn(`  [WARN] failed to download ${filename}`);
  return null;
}

function buildGenusMap(rows) {
  const map = new Map();
  for (const r of rows) {
    const lang = r.local_language_id || r.language_id;
    if (lang !== '12' && lang !== '4') continue;
    const id = Number(r.pokemon_species_id);
    const genus = String(r.genus || '').trim();
    if (!genus) continue;
    const cur = map.get(id);
    if (!cur || (cur.lang !== '12' && lang === '12')) {
      map.set(id, { lang, genus });
    }
  }
  return new Map([...map.entries()].map(([k, v]) => [k, v.genus]));
}

const CAT_CN = { Physical: '物理', Special: '特殊', Status: '变化' };

async function main() {
  console.log('Fetching PokeAPI zh-Hans localization CSVs & Card 14.5 regional/evolution data...');
  const [
    speciesNamesCsv, speciesFlavorCsv, speciesMetaCsv,
    moveNamesCsv, moveFlavorCsv, movesCsv,
    abilityNamesCsv, abilityFlavorCsv, abilitiesCsv,
    itemNamesCsv, itemFlavorCsv, itemsCsv,
  ] = await Promise.all([
    fetchCsv('pokemon_species_names.csv'),
    fetchCsv('pokemon_species_flavor_text.csv'),
    fetchCsv('pokemon_species.csv'),
    fetchCsv('move_names.csv'),
    fetchCsv('move_flavor_text.csv'),
    fetchCsv('moves.csv'),
    fetchCsv('ability_names.csv'),
    fetchCsv('ability_flavor_text.csv'),
    fetchCsv('abilities.csv'),
    fetchCsv('item_names.csv'),
    fetchCsv('item_flavor_text.csv'),
    fetchCsv('items.csv'),
  ]);

  await Promise.all([
    fetchXianjiuJson('regional-dex.json'),
    fetchXianjiuJson('evolution.json'),
    fetchXianjiuJson('form-cry-map.json'),
  ]);

  const cardSlugMap = fs.existsSync(CARD_SLUG_MAP_PATH)
    ? JSON.parse(fs.readFileSync(CARD_SLUG_MAP_PATH, 'utf-8'))
    : {};

  const speciesNameRows = parseCsv(speciesNamesCsv);
  const speciesMap = buildLangMap(speciesNameRows, 'pokemon_species_id', 'name');
  const speciesGenusMap = buildGenusMap(speciesNameRows);
  const speciesFlavor = buildFlavorMap(parseCsv(speciesFlavorCsv), 'species_id', 'flavor_text');
  const speciesMetaByNum = new Map();
  for (const r of parseCsv(speciesMetaCsv)) {
    const id = Number(r.id);
    if (!id) continue;
    speciesMetaByNum.set(id, {
      genderRate: r.gender_rate !== '' ? Number(r.gender_rate) : -1,
      captureRate: r.capture_rate !== '' ? Number(r.capture_rate) : 45,
      baseHappiness: r.base_happiness !== '' ? Number(r.base_happiness) : 50,
      hatchCounter: r.hatch_counter !== '' ? Number(r.hatch_counter) : 20,
      isBaby: r.is_baby === '1',
      isLegendary: r.is_legendary === '1',
      isMythical: r.is_mythical === '1',
    });
  }

  const moveNames = buildLangMap(parseCsv(moveNamesCsv), 'move_id', 'name');
  const moveFlavor = buildFlavorMap(parseCsv(moveFlavorCsv), 'move_id', 'flavor_text', { skipDexitPlaceholder: true });
  const moveIdBySlug = new Map();
  for (const r of parseCsv(movesCsv)) moveIdBySlug.set(toId(r.identifier), Number(r.id));

  const abilityNames = buildLangMap(parseCsv(abilityNamesCsv), 'ability_id', 'name');
  const abilityFlavor = buildFlavorMap(parseCsv(abilityFlavorCsv), 'ability_id', 'flavor_text');
  const abilityIdBySlug = new Map();
  for (const r of parseCsv(abilitiesCsv)) abilityIdBySlug.set(toId(r.identifier), Number(r.id));

  const itemNames = buildLangMap(parseCsv(itemNamesCsv), 'item_id', 'name');
  const itemFlavor = buildFlavorMap(parseCsv(itemFlavorCsv), 'item_id', 'flavor_text');
  const itemIdBySlug = new Map();
  for (const r of parseCsv(itemsCsv)) itemIdBySlug.set(toId(r.identifier), Number(r.id));

  // Use gen9nationaldex / base Dex for complete 1~9 gen species/moves/abilities/items
  const dex = Dex.forFormat('gen9nationaldex');

  // 1. Build Species
  const speciesList = [];
  const speciesById = {};
  for (const sp of dex.species.all()) {
    if (!sp.exists || sp.num <= 0 || sp.isNonstandard === 'CAP' || sp.isNonstandard === 'Custom') continue;
    const baseNum = sp.num;
    const baseCn = speciesMap.byNumId.get(baseNum)
      || speciesMap.byEnId.get(toId(sp.baseSpecies))
      || cardSlugMap[sp.id]
      || sp.baseSpecies;

    let nameCn = baseCn;
    if (sp.name !== sp.baseSpecies) {
      let matched = false;
      for (const [suf, cnSuf] of FORM_SUFFIX_CN) {
        if (sp.name.endsWith(suf)) {
          nameCn = baseCn + cnSuf;
          matched = true;
          break;
        }
      }
      if (!matched && sp.forme) {
        nameCn = `${baseCn}（${sp.forme}）`;
      }
    }

    const bst = sp.baseStats.hp + sp.baseStats.atk + sp.baseStats.def + sp.baseStats.spa + sp.baseStats.spd + sp.baseStats.spe;

    // Collect full Gen 1~9 level-up & TM learnsets across this species + its pre-evolution chain
    // (Respect regional formes: regional formes follow their own prevo chain rather than leaking Kantonian/base learnsets)
    const isRegionalForme = /(Alola|Galar|Hisui|Paldea)/i.test(sp.forme || '');
    const visitedLearn = new Set();
    const learnQueue = [sp.id];
    const levelMap = new Map();
    const tmSet = new Set();

    while (learnQueue.length > 0) {
      const curId = learnQueue.shift();
      if (!curId || visitedLearn.has(curId)) continue;
      visitedLearn.add(curId);

      const curLearnset = dex.data.Learnsets[curId]?.learnset;
      if (curLearnset) {
        for (const [moveId, sources] of Object.entries(curLearnset)) {
          if (!Array.isArray(sources)) continue;
          for (const src of sources) {
            const m = src.match(/^\d+L(\d+)$/i);
            if (m) {
              const lv = Number(m[1]);
              const prev = levelMap.get(moveId);
              if (prev === undefined || lv < prev) levelMap.set(moveId, lv);
            } else if (/^\d+M/i.test(src)) {
              tmSet.add(moveId);
            }
          }
        }
      }

      const curSp = dex.species.get(curId);
      if (curSp?.prevo) {
        const preId = dex.toID(curSp.prevo);
        if (preId && !visitedLearn.has(preId)) learnQueue.push(preId);
      }
      if (curSp?.changesFrom) {
        const cfId = dex.toID(curSp.changesFrom);
        if (cfId && !visitedLearn.has(cfId)) learnQueue.push(cfId);
      }
      if (!isRegionalForme && !curLearnset && curSp?.baseSpecies) {
        const baseId = dex.toID(curSp.baseSpecies);
        if (baseId && !visitedLearn.has(baseId)) learnQueue.push(baseId);
      }
    }

    const levelUpMoves = Array.from(levelMap.entries())
      .map(([moveId, lv]) => [lv, moveId])
      .sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]));
    const tmMoves = Array.from(tmSet);

    const meta = speciesMetaByNum.get(baseNum);
    const eggGroups = Array.isArray(sp.eggGroups) ? sp.eggGroups : [];
    const eggGroupsCn = eggGroups.map(eg => EGG_GROUP_CN[eg] || eg);
    const normalAbilities = [sp.abilities?.['0'], sp.abilities?.['1']].filter(Boolean);
    const hiddenAbility = sp.abilities?.H || sp.abilities?.S || '';

    const item = {
      id: sp.id,
      num: sp.num,
      name: sp.name,
      nameCn,
      genusCn: speciesGenusMap.get(baseNum) || '',
      baseSpecies: sp.baseSpecies,
      forme: sp.forme || '',
      types: sp.types,
      typesCn: sp.types.map(t => TYPE_CN[t] || t),
      baseStats: sp.baseStats,
      bst,
      abilities: Object.values(sp.abilities).filter(Boolean),
      normalAbilities,
      hiddenAbility,
      eggGroups,
      eggGroupsCn,
      catchRate: meta ? meta.captureRate : 45,
      genderRate: meta ? meta.genderRate : -1,
      baseHappiness: meta ? meta.baseHappiness : 50,
      hatchSteps: meta ? (meta.hatchCounter + 1) * 255 : 5120,
      isBaby: Boolean(meta?.isBaby),
      isLegendary: Boolean(meta?.isLegendary),
      isMythical: Boolean(meta?.isMythical),
      weightkg: sp.weightkg,
      heightm: sp.heightm,
      color: sp.color,
      gen: sp.gen,
      prevo: sp.prevo || '',
      evos: sp.evos || [],
      evoLevel: sp.evoLevel || null,
      evoType: sp.evoType || '',
      evoCondition: sp.evoCondition || '',
      evoItem: sp.evoItem || '',
      tags: sp.tags || [],
      tier: sp.tier || '',
      isMega: Boolean(sp.isMega),
      isPrimal: Boolean(sp.isPrimal),
      canGigantamax: sp.canGigantamax || '',
      flavorCn: speciesFlavor.get(baseNum) || '',
      levelUpMoves,
      tmCount: tmMoves.length,
    };
    speciesList.push(item);
    speciesById[sp.id] = item;
  }

  // Sort by dex num then base form first
  speciesList.sort((a, b) => a.num - b.num || (a.forme ? 1 : 0) - (b.forme ? 1 : 0) || a.id.localeCompare(b.id));

  // 2. Build Moves
  const movesById = {};
  for (const mv of dex.moves.all()) {
    if (!mv.exists || mv.isNonstandard === 'CAP') continue;
    const pokeNum = moveIdBySlug.get(mv.id);
    const nameCn = (pokeNum && moveNames.byNumId.get(pokeNum))
      || moveNames.byEnId.get(mv.id)
      || mv.name;
    const descCn = (pokeNum && moveFlavor.get(pokeNum)) || mv.shortDesc || mv.desc || '';
    movesById[mv.id] = {
      id: mv.id,
      num: mv.num,
      name: mv.name,
      nameCn,
      type: mv.type,
      typeCn: TYPE_CN[mv.type] || mv.type,
      category: mv.category,
      categoryCn: CAT_CN[mv.category] || mv.category,
      basePower: mv.basePower,
      accuracy: mv.accuracy,
      pp: mv.pp,
      priority: mv.priority,
      target: mv.target,
      isZ: mv.isZ || false,
      isMax: mv.isMax || false,
      shortDesc: mv.shortDesc || '',
      descCn,
    };
  }

  // 3. Build Abilities
  const abilitiesById = {};
  for (const ab of dex.abilities.all()) {
    if (!ab.exists || ab.isNonstandard === 'CAP') continue;
    const pokeNum = abilityIdBySlug.get(ab.id);
    const nameCn = (pokeNum && abilityNames.byNumId.get(pokeNum))
      || abilityNames.byEnId.get(ab.id)
      || ab.name;
    const descCn = (pokeNum && abilityFlavor.get(pokeNum)) || ab.shortDesc || ab.desc || '';
    abilitiesById[ab.id] = {
      id: ab.id,
      num: ab.num,
      name: ab.name,
      nameCn,
      shortDesc: ab.shortDesc || '',
      descCn,
    };
  }

  // 4. Build Items
  const itemsById = {};
  for (const it of dex.items.all()) {
    if (!it.exists || it.isNonstandard === 'CAP') continue;
    const pokeNum = itemIdBySlug.get(it.id);
    const nameCn = (pokeNum && itemNames.byNumId.get(pokeNum))
      || itemNames.byEnId.get(it.id)
      || it.name;
    const descCn = (pokeNum && itemFlavor.get(pokeNum)) || it.shortDesc || it.desc || '';
    itemsById[it.id] = {
      id: it.id,
      num: it.num,
      name: it.name,
      nameCn,
      megaStone: it.megaStone || '',
      zMove: it.zMove || false,
      isBerry: Boolean(it.isBerry),
      isPokeball: Boolean(it.isPokeball),
      shortDesc: it.shortDesc || '',
      descCn,
    };
  }

  fs.writeFileSync(path.join(OUT_DIR, 'species.json'), JSON.stringify(speciesList), 'utf-8');
  fs.writeFileSync(path.join(OUT_DIR, 'moves.json'), JSON.stringify(movesById), 'utf-8');
  fs.writeFileSync(path.join(OUT_DIR, 'abilities.json'), JSON.stringify(abilitiesById), 'utf-8');
  fs.writeFileSync(path.join(OUT_DIR, 'items.json'), JSON.stringify(itemsById), 'utf-8');

  // Count how many base species (num 1..1025) got Chinese names
  const baseOnly = speciesList.filter(s => !s.forme);
  const cnBaseCount = baseOnly.filter(s => /[\u4e00-\u9fff]/.test(s.nameCn)).length;
  const cnMoveCount = Object.values(movesById).filter(m => /[\u4e00-\u9fff]/.test(m.nameCn)).length;
  const cnAbCount = Object.values(abilitiesById).filter(a => /[\u4e00-\u9fff]/.test(a.nameCn)).length;
  const cnItemCount = Object.values(itemsById).filter(i => /[\u4e00-\u9fff]/.test(i.nameCn)).length;

  console.log(`\n[Pokedex Built Successfully]`);
  console.log(`  Species:   ${speciesList.length} total (${baseOnly.length} base, ${cnBaseCount} with CN names)`);
  console.log(`  Moves:     ${Object.keys(movesById).length} (${cnMoveCount} with CN names)`);
  console.log(`  Abilities: ${Object.keys(abilitiesById).length} (${cnAbCount} with CN names)`);
  console.log(`  Items:     ${Object.keys(itemsById).length} (${cnItemCount} with CN names)`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
