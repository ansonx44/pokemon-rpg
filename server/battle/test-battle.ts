import { ModdedPokemonBattle } from './modded-engine';
import { BUILTIN_AURAS } from '../../shared/constants';
import type { BattleConfig, PokemonInstance } from '../../shared/types';

function mkMon(partial: Partial<PokemonInstance> & { speciesId: string; nameCn: string; level: number; moves: string[] }): PokemonInstance {
  return {
    uid: `mon_${Math.random().toString(36).slice(2, 8)}`,
    gender: 'M',
    shiny: false,
    abilityId: '',
    nature: 'Jolly',
    ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
    evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    itemId: '',
    ballId: 'pokeball',
    happiness: 220,
    teraType: 'Electric',
    isPartner: false,
    partnerTier: 'none',
    partnerFocus: [],
    bossKind: 'none',
    exp: 0,
    nextLevelExp: 1000,
    ...partial,
  };
}

const cfg: BattleConfig = {
  kind: 'boss_legendary',
  format: 'singles',
  allowNoPP: true,
  allowMultiMechanics: true,
  playerName: '小旭',
  playerCommandLevel: 80,
  playerVitality: 3,
  playerMaxVitality: 3,
  playerAura: BUILTIN_AURAS.find(a => a.id === 'aura_misty'),
  playerMechanicsLimit: 3,
  playerTeam: [
    mkMon({
      speciesId: 'pikachu',
      nameCn: '皮卡丘',
      level: 75,
      abilityId: 'hugepower',
      isIllegalAbility: true,
      isPartner: true,
      partnerTier: 'champion',
      partnerFocus: ['atk', 'spe'],
      moves: ['volttackle', 'playrough', 'ironhead', 'quickattack'],
      teraType: 'Fairy',
    }),
    mkMon({
      speciesId: 'charizard',
      nameCn: '喷火龙',
      level: 75,
      abilityId: 'blaze',
      isPartner: true,
      partnerTier: 'champion',
      partnerFocus: ['spa', 'spe'],
      moves: ['flamethrower', 'airslash', 'dragonpulse', 'roost'],
      teraType: 'Fire',
    }),
  ],
  opponentName: '帝牙卢卡',
  opponentTitle: '时间之神',
  opponentTactic: '神兽领域压制',
  opponentAura: BUILTIN_AURAS.find(a => a.id === 'aura_dialga'),
  opponentMechanicsLimit: 2,
  opponentTeam: [
    mkMon({
      speciesId: 'dialga',
      nameCn: '帝牙卢卡',
      level: 85,
      abilityId: 'pressure',
      bossKind: 'legendary',
      moves: ['roaroftime', 'flashcannon', 'earthpower', 'thunder'],
      teraType: 'Steel',
    }),
  ],
  fieldId: 'ancient_ruins',
  canCatch: true,
  canRun: true,
  aiDifficulty: 'champion',
  bagItems: { ultraball: 5, fullrestore: 3 },
};

const battle = new ModdedPokemonBattle(cfg);
let snap = battle.getSnapshot();
console.log('=== START ===');
console.log('Player:', snap.playerActive.nameCn, 'HP:', snap.playerActive.hp, 'Stats:', snap.playerActive.stats);
console.log('Boss:', snap.opponentActive.nameCn, 'HP:', snap.opponentActive.hp, 'Stats:', snap.opponentActive.stats);

// Turn 1: Unofficial Universal Mega Pikachu + Bond 'now' + Volt Tackle!
snap = battle.submitAction({ type: 'move', moveIndex: 0, mechanic: 'mega', bond: 'now' });
console.log('\n=== AFTER TURN 1 (Universal Mega + Bond Now) ===');
console.log('Player:', snap.playerActive.nameCn, 'HP:', snap.playerActive.hp, '/', snap.playerActive.maxHp, 'Mega:', snap.playerActive.isMega, 'Ability:', snap.playerActive.abilityCn);
console.log('Boss:', snap.opponentActive.nameCn, 'HP:', snap.opponentActive.hp, '/', snap.opponentActive.maxHp, 'Shields:', snap.opponentActive.shieldStacks);

// Turn 2: Terastallize Fairy + Play Rough
snap = battle.submitAction({ type: 'move', moveIndex: 1, mechanic: 'tera', teraType: 'Fairy' });
console.log('\n=== AFTER TURN 2 (Tera Fairy stacked with Mega!) ===');
console.log('Player:', snap.playerActive.nameCn, 'Types:', snap.playerActive.typesCn, 'HP:', snap.playerActive.hp, '/', snap.playerActive.maxHp);
console.log('Boss:', snap.opponentActive.nameCn, 'HP:', snap.opponentActive.hp, '/', snap.opponentActive.maxHp, 'Shields:', snap.opponentActive.shieldStacks);

console.log('\n=== CHINESE BATTLE LOG ===');
for (const l of snap.logs) console.log(`[T${l.turn}][${l.kind}] ${l.text}`);
