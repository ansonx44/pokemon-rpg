export type Gen4ChoreographyKind =
  | 'beam'
  | 'fire_kanji'
  | 'thunder_sky'
  | 'tidal_wave'
  | 'meteor_shower'
  | 'slash_cross'
  | 'fang_bite'
  | 'fist_barrage'
  | 'dash_tackle'
  | 'projectile_barrage'
  | 'orb_pulse'
  | 'moon_pillar'
  | 'psychic_warp'
  | 'shockwave_rings'
  | 'earthquake_fissure'
  | 'vortex_storm'
  | 'drain_absorb'
  | 'powder_spore'
  | 'swords_dance'
  | 'stat_stream'
  | 'heal_sparkle'
  | 'shield_barrier'
  | 'explosion_nova'
  | 'whip_lash';

export type Gen4ParticleShape =
  | 'flame'
  | 'droplet'
  | 'bolt'
  | 'leaf'
  | 'crystal'
  | 'fist'
  | 'bubble'
  | 'shard'
  | 'feather'
  | 'ring'
  | 'star'
  | 'orb'
  | 'petal'
  | 'note'
  | 'gear';

export interface Gen4MoveVfxRecipe {
  choreography: Gen4ChoreographyKind;
  primaryColor: string;
  secondaryColor: string;
  coreColor: string;
  backdropColor: string;
  particleShape: Gen4ParticleShape;
  dimBackdrop: number; // 0..0.82 (Gen 4 dramatic dark background on signature/high-BP moves)
  speedLines: 'none' | 'horizontal' | 'radial' | 'vertical_up' | 'vertical_down';
  screenShake: 'none' | 'light' | 'medium' | 'heavy';
  targetTint: 'none' | 'burn' | 'shock' | 'freeze' | 'poison' | 'shadow' | 'holy';
  particleCount: number;
  beamWidth: number;
  isZOverlay?: boolean;
  isMaxOverlay?: boolean;
  statDirection?: 'up' | 'down';
}

interface TypePaletteSpec {
  primary: string;
  secondary: string;
  core: string;
  backdrop: string;
  shape: Gen4ParticleShape;
  tint: Gen4MoveVfxRecipe['targetTint'];
}

export const GEN4_TYPE_PALETTES: Record<string, TypePaletteSpec> = {
  Normal: {
    primary: '#f8fafc',
    secondary: '#fde68a',
    core: '#ffffff',
    backdrop: '#1e293b',
    shape: 'star',
    tint: 'none',
  },
  Fire: {
    primary: '#f97316',
    secondary: '#ef4444',
    core: '#fef08a',
    backdrop: '#3b0a06',
    shape: 'flame',
    tint: 'burn',
  },
  Water: {
    primary: '#0ea5e9',
    secondary: '#38bdf8',
    core: '#e0f2fe',
    backdrop: '#051e3e',
    shape: 'droplet',
    tint: 'none',
  },
  Electric: {
    primary: '#facc15',
    secondary: '#38bdf8',
    core: '#ffffff',
    backdrop: '#0a0f1f',
    shape: 'bolt',
    tint: 'shock',
  },
  Grass: {
    primary: '#22c55e',
    secondary: '#86efac',
    core: '#fef08a',
    backdrop: '#052e16',
    shape: 'leaf',
    tint: 'none',
  },
  Ice: {
    primary: '#67e8f9',
    secondary: '#38bdf8',
    core: '#ffffff',
    backdrop: '#082f49',
    shape: 'crystal',
    tint: 'freeze',
  },
  Fighting: {
    primary: '#f97316',
    secondary: '#dc2626',
    core: '#fef3c7',
    backdrop: '#2e1005',
    shape: 'fist',
    tint: 'burn',
  },
  Poison: {
    primary: '#a855f7',
    secondary: '#84cc16',
    core: '#f3e8ff',
    backdrop: '#24073b',
    shape: 'bubble',
    tint: 'poison',
  },
  Ground: {
    primary: '#d97706',
    secondary: '#a16207',
    core: '#fde68a',
    backdrop: '#291705',
    shape: 'shard',
    tint: 'none',
  },
  Flying: {
    primary: '#7dd3fc',
    secondary: '#e0f2fe',
    core: '#ffffff',
    backdrop: '#0c2d48',
    shape: 'feather',
    tint: 'none',
  },
  Psychic: {
    primary: '#ec4899',
    secondary: '#a855f7',
    core: '#fdf4ff',
    backdrop: '#2a0838',
    shape: 'ring',
    tint: 'holy',
  },
  Bug: {
    primary: '#84cc16',
    secondary: '#fde047',
    core: '#f7fee7',
    backdrop: '#1a2e05',
    shape: 'orb',
    tint: 'none',
  },
  Rock: {
    primary: '#b45309',
    secondary: '#a8a29e',
    core: '#fef3c7',
    backdrop: '#231c16',
    shape: 'shard',
    tint: 'none',
  },
  Ghost: {
    primary: '#8b5cf6',
    secondary: '#312e81',
    core: '#ddd6fe',
    backdrop: '#0d0620',
    shape: 'orb',
    tint: 'shadow',
  },
  Dragon: {
    primary: '#6366f1',
    secondary: '#ec4899',
    core: '#e0e7ff',
    backdrop: '#130b38',
    shape: 'flame',
    tint: 'holy',
  },
  Dark: {
    primary: '#64748b',
    secondary: '#9333ea',
    core: '#e2e8f0',
    backdrop: '#05050a',
    shape: 'ring',
    tint: 'shadow',
  },
  Steel: {
    primary: '#cbd5e1',
    secondary: '#38bdf8',
    core: '#ffffff',
    backdrop: '#111827',
    shape: 'gear',
    tint: 'holy',
  },
  Fairy: {
    primary: '#f472b6',
    secondary: '#fde047',
    core: '#fff1f2',
    backdrop: '#330a24',
    shape: 'petal',
    tint: 'holy',
  },
};

type PartialRecipe = Partial<Gen4MoveVfxRecipe> & { choreography: Gen4ChoreographyKind };

/**
 * Hand-crafted Gen 4 DP/Pt/HGSS signature choreographies for 185+ iconic moves.
 */
const SIGNATURE_MOVE_OVERRIDES: Record<string, PartialRecipe> = {
  // === FIRE ===
  fireblast: { choreography: 'fire_kanji', dimBackdrop: 0.65, screenShake: 'heavy', particleCount: 52 },
  flamethrower: { choreography: 'beam', beamWidth: 16, dimBackdrop: 0.42, screenShake: 'medium' },
  overheat: { choreography: 'explosion_nova', dimBackdrop: 0.68, screenShake: 'heavy', speedLines: 'radial' },
  blastburn: { choreography: 'explosion_nova', dimBackdrop: 0.72, screenShake: 'heavy', speedLines: 'radial' },
  flareblitz: { choreography: 'dash_tackle', primaryColor: '#38bdf8', secondaryColor: '#f97316', dimBackdrop: 0.58, speedLines: 'horizontal', screenShake: 'heavy' },
  flamewheel: { choreography: 'dash_tackle', particleCount: 28 },
  flamecharge: { choreography: 'dash_tackle', speedLines: 'horizontal' },
  ember: { choreography: 'projectile_barrage', particleCount: 16, dimBackdrop: 0.1 },
  willowisp: { choreography: 'powder_spore', primaryColor: '#60a5fa', secondaryColor: '#a855f7', coreColor: '#e0f2fe', particleShape: 'flame', dimBackdrop: 0.45 },
  sacredfire: { choreography: 'meteor_shower', primaryColor: '#facc15', secondaryColor: '#ec4899', dimBackdrop: 0.65, screenShake: 'heavy' },
  magmastorm: { choreography: 'vortex_storm', dimBackdrop: 0.58, screenShake: 'heavy' },
  firespin: { choreography: 'vortex_storm', dimBackdrop: 0.32 },
  heatwave: { choreography: 'vortex_storm', speedLines: 'horizontal', dimBackdrop: 0.45 },
  eruption: { choreography: 'meteor_shower', dimBackdrop: 0.68, screenShake: 'heavy' },
  lavaplume: { choreography: 'earthquake_fissure', primaryColor: '#ef4444', secondaryColor: '#f97316', dimBackdrop: 0.52, screenShake: 'heavy' },
  mysticalfire: { choreography: 'orb_pulse', secondaryColor: '#ec4899', dimBackdrop: 0.35 },
  pyroball: { choreography: 'orb_pulse', dimBackdrop: 0.55, screenShake: 'heavy' },
  armorcanon: { choreography: 'beam', beamWidth: 20, dimBackdrop: 0.6, screenShake: 'heavy' },
  bitterblade: { choreography: 'slash_cross', primaryColor: '#ef4444', secondaryColor: '#a855f7', dimBackdrop: 0.48 },

  // === WATER ===
  hydropump: { choreography: 'beam', beamWidth: 22, dimBackdrop: 0.58, speedLines: 'horizontal', screenShake: 'heavy' },
  hydrocannon: { choreography: 'beam', beamWidth: 26, dimBackdrop: 0.7, speedLines: 'horizontal', screenShake: 'heavy' },
  surf: { choreography: 'tidal_wave', dimBackdrop: 0.42, screenShake: 'medium' },
  muddywater: { choreography: 'tidal_wave', primaryColor: '#78350f', secondaryColor: '#0284c7', dimBackdrop: 0.44, screenShake: 'medium' },
  originpulse: { choreography: 'orb_pulse', primaryColor: '#2563eb', secondaryColor: '#67e8f9', dimBackdrop: 0.7, screenShake: 'heavy' },
  waterspout: { choreography: 'meteor_shower', dimBackdrop: 0.62, screenShake: 'heavy' },
  scald: { choreography: 'beam', primaryColor: '#7dd3fc', secondaryColor: '#f8fafc', targetTint: 'burn', beamWidth: 15, dimBackdrop: 0.38 },
  steameruption: { choreography: 'beam', primaryColor: '#e0f2fe', secondaryColor: '#f97316', targetTint: 'burn', beamWidth: 22, dimBackdrop: 0.62 },
  waterfall: { choreography: 'dash_tackle', dimBackdrop: 0.38, speedLines: 'horizontal', screenShake: 'medium' },
  liquidation: { choreography: 'slash_cross', dimBackdrop: 0.4, screenShake: 'medium' },
  aquajet: { choreography: 'dash_tackle', speedLines: 'horizontal', dimBackdrop: 0.22 },
  waterpulse: { choreography: 'shockwave_rings', dimBackdrop: 0.28 },
  bubblebeam: { choreography: 'projectile_barrage', particleShape: 'bubble', particleCount: 24 },
  watershuriken: { choreography: 'projectile_barrage', particleShape: 'star', particleCount: 22, speedLines: 'horizontal' },
  whirlpool: { choreography: 'vortex_storm', dimBackdrop: 0.35 },
  lifedew: { choreography: 'heal_sparkle', primaryColor: '#38bdf8', secondaryColor: '#6ee7b7' },
  aquaring: { choreography: 'heal_sparkle', primaryColor: '#38bdf8', secondaryColor: '#bae6fd' },

  // === ELECTRIC ===
  thunderbolt: { choreography: 'thunder_sky', dimBackdrop: 0.58, screenShake: 'medium', particleCount: 36 },
  thunder: { choreography: 'thunder_sky', dimBackdrop: 0.75, screenShake: 'heavy', particleCount: 54, beamWidth: 22 },
  discharge: { choreography: 'thunder_sky', dimBackdrop: 0.55, speedLines: 'radial', screenShake: 'medium' },
  volttackle: { choreography: 'dash_tackle', dimBackdrop: 0.65, speedLines: 'horizontal', screenShake: 'heavy' },
  wildcharge: { choreography: 'dash_tackle', dimBackdrop: 0.48, speedLines: 'horizontal', screenShake: 'medium' },
  voltswitch: { choreography: 'orb_pulse', speedLines: 'horizontal', dimBackdrop: 0.3 },
  electroball: { choreography: 'orb_pulse', dimBackdrop: 0.38 },
  zapcannon: { choreography: 'orb_pulse', dimBackdrop: 0.6, screenShake: 'heavy' },
  chargebeam: { choreography: 'beam', beamWidth: 11, dimBackdrop: 0.32 },
  thunderwave: { choreography: 'powder_spore', particleShape: 'bolt', dimBackdrop: 0.28 },
  nuzzle: { choreography: 'dash_tackle', particleCount: 16 },
  electroweb: { choreography: 'shockwave_rings', dimBackdrop: 0.32 },
  zingzap: { choreography: 'dash_tackle', dimBackdrop: 0.38 },

  // === GRASS ===
  solarbeam: { choreography: 'beam', primaryColor: '#fde047', secondaryColor: '#4ade80', beamWidth: 24, dimBackdrop: 0.68, speedLines: 'horizontal', screenShake: 'heavy' },
  solarblade: { choreography: 'slash_cross', primaryColor: '#fde047', secondaryColor: '#22c55e', dimBackdrop: 0.65, screenShake: 'heavy' },
  frenzyplant: { choreography: 'earthquake_fissure', primaryColor: '#15803d', secondaryColor: '#86efac', dimBackdrop: 0.68, screenShake: 'heavy' },
  leafstorm: { choreography: 'vortex_storm', dimBackdrop: 0.6, speedLines: 'radial', screenShake: 'medium', particleCount: 52 },
  petaldance: { choreography: 'vortex_storm', primaryColor: '#f472b6', secondaryColor: '#4ade80', particleShape: 'petal', dimBackdrop: 0.45 },
  petalblizzard: { choreography: 'vortex_storm', primaryColor: '#f9a8d4', secondaryColor: '#86efac', particleShape: 'petal', dimBackdrop: 0.5 },
  leafblade: { choreography: 'slash_cross', dimBackdrop: 0.42, screenShake: 'medium' },
  razorleaf: { choreography: 'projectile_barrage', particleShape: 'leaf', particleCount: 24 },
  magicalleaf: { choreography: 'projectile_barrage', primaryColor: '#4ade80', secondaryColor: '#f472b6', particleShape: 'leaf', dimBackdrop: 0.32 },
  energyball: { choreography: 'orb_pulse', dimBackdrop: 0.42 },
  seedflare: { choreography: 'explosion_nova', primaryColor: '#4ade80', secondaryColor: '#fef08a', dimBackdrop: 0.72, screenShake: 'heavy' },
  gigadrain: { choreography: 'drain_absorb', dimBackdrop: 0.38, particleCount: 28 },
  megadrain: { choreography: 'drain_absorb', dimBackdrop: 0.25, particleCount: 20 },
  absorb: { choreography: 'drain_absorb', particleCount: 14 },
  hornleech: { choreography: 'drain_absorb', screenShake: 'medium' },
  leechseed: { choreography: 'drain_absorb', particleCount: 16 },
  vinewhip: { choreography: 'whip_lash' },
  powerwhip: { choreography: 'whip_lash', dimBackdrop: 0.48, screenShake: 'heavy' },
  bulletseed: { choreography: 'projectile_barrage', particleShape: 'orb', particleCount: 26 },
  spore: { choreography: 'powder_spore', primaryColor: '#fde047', secondaryColor: '#86efac', dimBackdrop: 0.35 },
  sleeppowder: { choreography: 'powder_spore', primaryColor: '#67e8f9', secondaryColor: '#86efac' },
  stunspore: { choreography: 'powder_spore', primaryColor: '#facc15', secondaryColor: '#bef264' },
  synthesis: { choreography: 'heal_sparkle', primaryColor: '#fde047', secondaryColor: '#4ade80' },
  flowertrick: { choreography: 'orb_pulse', primaryColor: '#f472b6', secondaryColor: '#4ade80', dimBackdrop: 0.42 },

  // === ICE ===
  icebeam: { choreography: 'beam', beamWidth: 15, dimBackdrop: 0.48, screenShake: 'medium' },
  blizzard: { choreography: 'meteor_shower', dimBackdrop: 0.65, speedLines: 'horizontal', screenShake: 'heavy', particleCount: 58 },
  sheercold: { choreography: 'moon_pillar', primaryColor: '#38bdf8', secondaryColor: '#e0f2fe', dimBackdrop: 0.76, screenShake: 'heavy' },
  iciclecrash: { choreography: 'meteor_shower', dimBackdrop: 0.46, screenShake: 'medium' },
  iceshard: { choreography: 'projectile_barrage', speedLines: 'horizontal', particleCount: 18 },
  iciclespear: { choreography: 'projectile_barrage', particleCount: 26 },
  icywind: { choreography: 'vortex_storm', speedLines: 'horizontal', dimBackdrop: 0.3 },
  freezedry: { choreography: 'beam', beamWidth: 13, dimBackdrop: 0.42 },
  tripleaxel: { choreography: 'slash_cross', dimBackdrop: 0.45, screenShake: 'medium' },
  auroraveil: { choreography: 'shield_barrier', primaryColor: '#67e8f9', secondaryColor: '#f472b6', dimBackdrop: 0.4 },

  // === FIGHTING ===
  closecombat: { choreography: 'fist_barrage', dimBackdrop: 0.65, speedLines: 'radial', screenShake: 'heavy', particleCount: 44 },
  aurasphere: { choreography: 'orb_pulse', primaryColor: '#38bdf8', secondaryColor: '#60a5fa', coreColor: '#ffffff', dimBackdrop: 0.48 },
  focusblast: { choreography: 'orb_pulse', primaryColor: '#f97316', secondaryColor: '#facc15', dimBackdrop: 0.56, screenShake: 'heavy' },
  machpunch: { choreography: 'fist_barrage', speedLines: 'horizontal', particleCount: 18 },
  vacuumwave: { choreography: 'shockwave_rings', speedLines: 'horizontal' },
  drainpunch: { choreography: 'drain_absorb', primaryColor: '#f97316', secondaryColor: '#fde047', screenShake: 'medium' },
  brickbreak: { choreography: 'slash_cross', screenShake: 'medium' },
  crosschop: { choreography: 'slash_cross', dimBackdrop: 0.45, screenShake: 'heavy' },
  sacredsword: { choreography: 'slash_cross', primaryColor: '#38bdf8', secondaryColor: '#facc15', dimBackdrop: 0.46 },
  highjumpkick: { choreography: 'dash_tackle', dimBackdrop: 0.52, screenShake: 'heavy' },
  bodypress: { choreography: 'dash_tackle', dimBackdrop: 0.42, screenShake: 'heavy' },
  bulkup: { choreography: 'swords_dance', statDirection: 'up' },

  // === POISON ===
  sludgebomb: { choreography: 'orb_pulse', dimBackdrop: 0.4, screenShake: 'medium' },
  sludgewave: { choreography: 'tidal_wave', primaryColor: '#7e22ce', secondaryColor: '#a855f7', dimBackdrop: 0.48, screenShake: 'medium' },
  gunkshot: { choreography: 'meteor_shower', dimBackdrop: 0.55, screenShake: 'heavy' },
  toxic: { choreography: 'powder_spore', primaryColor: '#9333ea', secondaryColor: '#a3e635', dimBackdrop: 0.42 },
  poisonjab: { choreography: 'fist_barrage', dimBackdrop: 0.35 },
  crosspoison: { choreography: 'slash_cross', dimBackdrop: 0.36 },
  venoshock: { choreography: 'projectile_barrage', dimBackdrop: 0.35 },

  // === GROUND ===
  earthquake: { choreography: 'earthquake_fissure', dimBackdrop: 0.55, screenShake: 'heavy', particleCount: 48 },
  earthpower: { choreography: 'earthquake_fissure', primaryColor: '#f59e0b', secondaryColor: '#ef4444', dimBackdrop: 0.52, screenShake: 'heavy' },
  precipiceblades: { choreography: 'earthquake_fissure', primaryColor: '#dc2626', secondaryColor: '#facc15', dimBackdrop: 0.75, screenShake: 'heavy' },
  headlongrush: { choreography: 'dash_tackle', dimBackdrop: 0.62, screenShake: 'heavy' },
  highhorsepower: { choreography: 'dash_tackle', dimBackdrop: 0.45, screenShake: 'medium' },
  bulldoze: { choreography: 'earthquake_fissure', screenShake: 'medium' },
  dig: { choreography: 'earthquake_fissure', dimBackdrop: 0.35, screenShake: 'medium' },
  fissure: { choreography: 'earthquake_fissure', dimBackdrop: 0.75, screenShake: 'heavy' },

  // === FLYING ===
  bravebird: { choreography: 'dash_tackle', primaryColor: '#38bdf8', secondaryColor: '#facc15', dimBackdrop: 0.62, speedLines: 'horizontal', screenShake: 'heavy' },
  skyattack: { choreography: 'dash_tackle', primaryColor: '#fde047', secondaryColor: '#38bdf8', dimBackdrop: 0.7, speedLines: 'horizontal', screenShake: 'heavy' },
  hurricane: { choreography: 'vortex_storm', dimBackdrop: 0.6, screenShake: 'heavy', particleCount: 54 },
  aeroblast: { choreography: 'beam', primaryColor: '#67e8f9', secondaryColor: '#ffffff', beamWidth: 20, dimBackdrop: 0.66, speedLines: 'horizontal', screenShake: 'heavy' },
  dragonascent: { choreography: 'dash_tackle', primaryColor: '#10b981', secondaryColor: '#fde047', dimBackdrop: 0.76, speedLines: 'horizontal', screenShake: 'heavy' },
  airslash: { choreography: 'slash_cross', dimBackdrop: 0.36 },
  aerialace: { choreography: 'slash_cross', dimBackdrop: 0.42, speedLines: 'horizontal' },
  acrobatics: { choreography: 'dash_tackle', speedLines: 'radial', dimBackdrop: 0.38 },
  dualwingbeat: { choreography: 'slash_cross', dimBackdrop: 0.32 },
  tailwind: { choreography: 'vortex_storm', dimBackdrop: 0.22, speedLines: 'horizontal' },
  roost: { choreography: 'heal_sparkle', particleShape: 'feather' },

  // === PSYCHIC ===
  psychic: { choreography: 'psychic_warp', dimBackdrop: 0.58, screenShake: 'medium', particleCount: 40 },
  psyshock: { choreography: 'psychic_warp', dimBackdrop: 0.5, screenShake: 'medium' },
  psybeam: { choreography: 'beam', beamWidth: 12, dimBackdrop: 0.35 },
  psystrike: { choreography: 'psychic_warp', dimBackdrop: 0.72, screenShake: 'heavy' },
  photongeyser: { choreography: 'moon_pillar', primaryColor: '#fde047', secondaryColor: '#ec4899', dimBackdrop: 0.75, screenShake: 'heavy' },
  lusterpurge: { choreography: 'explosion_nova', primaryColor: '#fdf4ff', secondaryColor: '#38bdf8', dimBackdrop: 0.68 },
  mistball: { choreography: 'orb_pulse', primaryColor: '#f9a8d4', secondaryColor: '#7dd3fc', dimBackdrop: 0.62 },
  psychocut: { choreography: 'slash_cross', dimBackdrop: 0.38 },
  zenheadbutt: { choreography: 'dash_tackle', dimBackdrop: 0.4, screenShake: 'medium' },
  expandingforce: { choreography: 'psychic_warp', dimBackdrop: 0.58, speedLines: 'radial' },
  futuresight: { choreography: 'moon_pillar', dimBackdrop: 0.55 },
  calmmind: { choreography: 'swords_dance', statDirection: 'up', dimBackdrop: 0.35 },
  agility: { choreography: 'stat_stream', statDirection: 'up', speedLines: 'horizontal' },
  trickroom: { choreography: 'psychic_warp', dimBackdrop: 0.55 },
  lightscreen: { choreography: 'shield_barrier', primaryColor: '#f472b6', secondaryColor: '#fde047' },
  reflect: { choreography: 'shield_barrier', primaryColor: '#38bdf8', secondaryColor: '#c084fc' },
  rest: { choreography: 'heal_sparkle', primaryColor: '#c084fc', secondaryColor: '#93c5fd' },

  // === BUG ===
  xscissor: { choreography: 'slash_cross', dimBackdrop: 0.42, screenShake: 'medium' },
  megahorn: { choreography: 'dash_tackle', dimBackdrop: 0.55, speedLines: 'horizontal', screenShake: 'heavy' },
  bugbuzz: { choreography: 'shockwave_rings', dimBackdrop: 0.42, screenShake: 'medium' },
  uturn: { choreography: 'dash_tackle', speedLines: 'horizontal' },
  firstimpression: { choreography: 'dash_tackle', dimBackdrop: 0.5, speedLines: 'horizontal', screenShake: 'heavy' },
  leechlife: { choreography: 'drain_absorb', dimBackdrop: 0.35 },
  quiverdance: { choreography: 'swords_dance', primaryColor: '#fde047', secondaryColor: '#f472b6', particleShape: 'petal', statDirection: 'up', dimBackdrop: 0.4 },
  stickyweb: { choreography: 'powder_spore', primaryColor: '#e2e8f0', secondaryColor: '#cbd5e1' },

  // === ROCK ===
  stoneedge: { choreography: 'earthquake_fissure', primaryColor: '#38bdf8', secondaryColor: '#a8a29e', dimBackdrop: 0.58, screenShake: 'heavy' },
  rockslide: { choreography: 'meteor_shower', dimBackdrop: 0.42, screenShake: 'medium' },
  powergem: { choreography: 'beam', primaryColor: '#f43f5e', secondaryColor: '#fde047', beamWidth: 14, dimBackdrop: 0.42 },
  meteorbeam: { choreography: 'beam', primaryColor: '#a855f7', secondaryColor: '#facc15', beamWidth: 22, dimBackdrop: 0.68, screenShake: 'heavy' },
  rockwrecker: { choreography: 'meteor_shower', dimBackdrop: 0.68, screenShake: 'heavy' },
  headsmash: { choreography: 'dash_tackle', dimBackdrop: 0.64, screenShake: 'heavy' },
  ancientpower: { choreography: 'meteor_shower', primaryColor: '#cbd5e1', secondaryColor: '#eab308', dimBackdrop: 0.36 },
  rocktomb: { choreography: 'meteor_shower', dimBackdrop: 0.3 },
  accelerock: { choreography: 'dash_tackle', speedLines: 'horizontal' },
  stealthrock: { choreography: 'projectile_barrage', particleShape: 'shard' },

  // === GHOST ===
  shadowball: { choreography: 'orb_pulse', dimBackdrop: 0.5, screenShake: 'medium' },
  shadowclaw: { choreography: 'slash_cross', dimBackdrop: 0.42, screenShake: 'medium' },
  shadowforce: { choreography: 'slash_cross', primaryColor: '#312e81', secondaryColor: '#ef4444', dimBackdrop: 0.78, screenShake: 'heavy' },
  phantomforce: { choreography: 'slash_cross', dimBackdrop: 0.6, screenShake: 'heavy' },
  moongeistbeam: { choreography: 'moon_pillar', primaryColor: '#8b5cf6', secondaryColor: '#38bdf8', dimBackdrop: 0.74, screenShake: 'heavy' },
  astralbarrage: { choreography: 'projectile_barrage', primaryColor: '#7c3aed', secondaryColor: '#38bdf8', dimBackdrop: 0.72, screenShake: 'heavy', particleCount: 48 },
  poltergeist: { choreography: 'vortex_storm', dimBackdrop: 0.55, screenShake: 'heavy' },
  hex: { choreography: 'psychic_warp', primaryColor: '#7c3aed', secondaryColor: '#ec4899', dimBackdrop: 0.45 },
  shadowsneak: { choreography: 'dash_tackle', dimBackdrop: 0.3 },

  // === DRAGON ===
  dracometeor: { choreography: 'meteor_shower', primaryColor: '#f97316', secondaryColor: '#6366f1', dimBackdrop: 0.76, screenShake: 'heavy', particleCount: 56 },
  roaroftime: { choreography: 'explosion_nova', primaryColor: '#2563eb', secondaryColor: '#67e8f9', dimBackdrop: 0.8, speedLines: 'radial', screenShake: 'heavy' },
  spacialrend: { choreography: 'slash_cross', primaryColor: '#ec4899', secondaryColor: '#a855f7', dimBackdrop: 0.76, screenShake: 'heavy' },
  outrage: { choreography: 'fist_barrage', primaryColor: '#ef4444', secondaryColor: '#6366f1', dimBackdrop: 0.64, speedLines: 'radial', screenShake: 'heavy' },
  dragonpulse: { choreography: 'beam', primaryColor: '#6366f1', secondaryColor: '#2dd4bf', beamWidth: 18, dimBackdrop: 0.5, screenShake: 'medium' },
  dragonclaw: { choreography: 'slash_cross', primaryColor: '#38bdf8', secondaryColor: '#22c55e', dimBackdrop: 0.44, screenShake: 'medium' },
  dragonrush: { choreography: 'dash_tackle', dimBackdrop: 0.56, speedLines: 'horizontal', screenShake: 'heavy' },
  glaiverush: { choreography: 'dash_tackle', dimBackdrop: 0.64, speedLines: 'horizontal', screenShake: 'heavy' },
  clangingscales: { choreography: 'shockwave_rings', dimBackdrop: 0.55, screenShake: 'heavy' },
  dragondance: { choreography: 'swords_dance', primaryColor: '#6366f1', secondaryColor: '#ef4444', statDirection: 'up', dimBackdrop: 0.42 },

  // === DARK ===
  darkpulse: { choreography: 'shockwave_rings', primaryColor: '#1e1b4b', secondaryColor: '#a855f7', dimBackdrop: 0.56, screenShake: 'medium' },
  crunch: { choreography: 'fang_bite', dimBackdrop: 0.42, screenShake: 'medium' },
  bite: { choreography: 'fang_bite', dimBackdrop: 0.24 },
  knockoff: { choreography: 'slash_cross', dimBackdrop: 0.4, screenShake: 'medium' },
  nightslash: { choreography: 'slash_cross', primaryColor: '#9333ea', secondaryColor: '#0f172a', dimBackdrop: 0.48 },
  kowtowcleave: { choreography: 'slash_cross', dimBackdrop: 0.52, screenShake: 'heavy' },
  suckerpunch: { choreography: 'fist_barrage', dimBackdrop: 0.42, speedLines: 'horizontal' },
  darkestlariat: { choreography: 'vortex_storm', primaryColor: '#ef4444', secondaryColor: '#1e1b4b', dimBackdrop: 0.48, screenShake: 'heavy' },
  snarl: { choreography: 'shockwave_rings', dimBackdrop: 0.3 },
  nastyplot: { choreography: 'swords_dance', primaryColor: '#9333ea', secondaryColor: '#ef4444', statDirection: 'up', dimBackdrop: 0.4 },

  // === STEEL ===
  flashcannon: { choreography: 'beam', beamWidth: 18, dimBackdrop: 0.48, screenShake: 'medium' },
  steelbeam: { choreography: 'beam', beamWidth: 26, dimBackdrop: 0.72, speedLines: 'horizontal', screenShake: 'heavy' },
  makeitrain: { choreography: 'projectile_barrage', primaryColor: '#facc15', secondaryColor: '#fef08a', particleShape: 'star', dimBackdrop: 0.6, particleCount: 48 },
  gigatonhammer: { choreography: 'meteor_shower', primaryColor: '#f472b6', secondaryColor: '#cbd5e1', dimBackdrop: 0.68, screenShake: 'heavy' },
  sunsteelstrike: { choreography: 'dash_tackle', primaryColor: '#f97316', secondaryColor: '#facc15', dimBackdrop: 0.72, speedLines: 'horizontal', screenShake: 'heavy' },
  meteormash: { choreography: 'fist_barrage', primaryColor: '#38bdf8', secondaryColor: '#e2e8f0', dimBackdrop: 0.55, screenShake: 'heavy' },
  ironhead: { choreography: 'dash_tackle', dimBackdrop: 0.42, screenShake: 'medium' },
  bulletpunch: { choreography: 'fist_barrage', speedLines: 'horizontal', particleCount: 20 },
  smartstrike: { choreography: 'slash_cross', speedLines: 'horizontal' },
  metalclaw: { choreography: 'slash_cross' },
  irondefense: { choreography: 'shield_barrier', statDirection: 'up' },

  // === FAIRY ===
  moonblast: { choreography: 'moon_pillar', dimBackdrop: 0.6, screenShake: 'medium', particleCount: 42 },
  lightofruin: { choreography: 'beam', primaryColor: '#f43f5e', secondaryColor: '#fbcfe8', beamWidth: 26, dimBackdrop: 0.75, screenShake: 'heavy' },
  dazzlinggleam: { choreography: 'explosion_nova', primaryColor: '#f472b6', secondaryColor: '#38bdf8', dimBackdrop: 0.48, speedLines: 'radial' },
  playrough: { choreography: 'fist_barrage', dimBackdrop: 0.44, screenShake: 'medium' },
  drainingkiss: { choreography: 'drain_absorb', particleShape: 'petal' },
  alluringvoice: { choreography: 'shockwave_rings', particleShape: 'note', dimBackdrop: 0.36 },
  disarmingvoice: { choreography: 'shockwave_rings', particleShape: 'note' },
  moonlight: { choreography: 'moon_pillar', dimBackdrop: 0.45 },

  // === NORMAL & ICONIC UTILITY ===
  hyperbeam: { choreography: 'beam', primaryColor: '#f97316', secondaryColor: '#a855f7', coreColor: '#fef08a', beamWidth: 26, dimBackdrop: 0.76, speedLines: 'horizontal', screenShake: 'heavy' },
  gigaimpact: { choreography: 'dash_tackle', primaryColor: '#f59e0b', secondaryColor: '#a855f7', dimBackdrop: 0.74, speedLines: 'horizontal', screenShake: 'heavy' },
  judgment: { choreography: 'moon_pillar', primaryColor: '#fde047', secondaryColor: '#ffffff', dimBackdrop: 0.78, screenShake: 'heavy' },
  explosion: { choreography: 'explosion_nova', primaryColor: '#f97316', secondaryColor: '#fef08a', dimBackdrop: 0.78, speedLines: 'radial', screenShake: 'heavy', particleCount: 64 },
  selfdestruct: { choreography: 'explosion_nova', primaryColor: '#f97316', secondaryColor: '#fde047', dimBackdrop: 0.68, speedLines: 'radial', screenShake: 'heavy' },
  extremespeed: { choreography: 'dash_tackle', dimBackdrop: 0.5, speedLines: 'horizontal', screenShake: 'medium' },
  quickattack: { choreography: 'dash_tackle', speedLines: 'horizontal' },
  doubleedge: { choreography: 'dash_tackle', dimBackdrop: 0.48, screenShake: 'heavy' },
  bodyslam: { choreography: 'dash_tackle', screenShake: 'medium' },
  slash: { choreography: 'slash_cross' },
  swift: { choreography: 'projectile_barrage', primaryColor: '#facc15', secondaryColor: '#fef08a', particleShape: 'star', particleCount: 28 },
  triattack: { choreography: 'beam', primaryColor: '#ef4444', secondaryColor: '#38bdf8', coreColor: '#facc15', beamWidth: 16, dimBackdrop: 0.45 },
  hypervoice: { choreography: 'shockwave_rings', dimBackdrop: 0.44, screenShake: 'medium' },
  boomburst: { choreography: 'shockwave_rings', dimBackdrop: 0.66, speedLines: 'radial', screenShake: 'heavy' },
  swordsdance: { choreography: 'swords_dance', statDirection: 'up', dimBackdrop: 0.42 },
  shellsmash: { choreography: 'swords_dance', statDirection: 'up', dimBackdrop: 0.48 },
  bellydrum: { choreography: 'swords_dance', statDirection: 'up', dimBackdrop: 0.45 },
  protect: { choreography: 'shield_barrier', primaryColor: '#34d399', secondaryColor: '#a7f3d0' },
  detect: { choreography: 'shield_barrier', primaryColor: '#38bdf8', secondaryColor: '#bae6fd' },
  kingsshield: { choreography: 'shield_barrier', primaryColor: '#eab308', secondaryColor: '#94a3b8' },
  spikyshield: { choreography: 'shield_barrier', primaryColor: '#22c55e', secondaryColor: '#bef264' },
  substitute: { choreography: 'shield_barrier', primaryColor: '#86efac', secondaryColor: '#fde047' },
  recover: { choreography: 'heal_sparkle', primaryColor: '#fde047', secondaryColor: '#86efac' },
  softboiled: { choreography: 'heal_sparkle', primaryColor: '#fde68a', secondaryColor: '#fbcfe8' },
  wish: { choreography: 'heal_sparkle', primaryColor: '#fef08a', secondaryColor: '#93c5fd', dimBackdrop: 0.3 },
  morningsun: { choreography: 'heal_sparkle', primaryColor: '#fb923c', secondaryColor: '#fef08a' },
  slackoff: { choreography: 'heal_sparkle' },
};

/**
 * Resolve a complete, authentic Gen 4 DP/Pt/HGSS visual animation recipe for ANY of the 935+ Pokémon moves
 * (including Z-Moves, Max/G-Max Moves, and DIY Custom Moves!).
 */
export function resolveGen4MoveVfxRecipe(params: {
  moveId?: string;
  moveNameCn?: string;
  moveType?: string;
  category?: 'Physical' | 'Special' | 'Status' | string;
  basePower?: number;
  isZMove?: boolean;
  isMaxMove?: boolean;
  statDirection?: 'up' | 'down';
}): Gen4MoveVfxRecipe {
  const id = String(params.moveId || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const nameCn = String(params.moveNameCn || '');
  const type = params.moveType && GEN4_TYPE_PALETTES[params.moveType] ? params.moveType : 'Normal';
  const pal = GEN4_TYPE_PALETTES[type];
  const cat = params.category === 'Special' || params.category === 'Status' ? params.category : 'Physical';
  const bp = Math.max(0, Number(params.basePower) || 0);

  // Max Guard explicit check
  if (params.isMaxMove && (cat === 'Status' || nameCn.includes('极巨防壁'))) {
    return {
      choreography: 'shield_barrier',
      primaryColor: '#f43f5e',
      secondaryColor: '#fda4af',
      coreColor: '#ffffff',
      backdropColor: '#2e0514',
      particleShape: 'ring',
      dimBackdrop: 0.55,
      speedLines: 'none',
      screenShake: 'light',
      targetTint: 'none',
      particleCount: 34,
      beamWidth: 16,
      isMaxOverlay: true,
    };
  }

  const sig = id ? SIGNATURE_MOVE_OVERRIDES[id] : undefined;

  // Smart semantic fallback choreography across all 935 moves + DIY moves
  let inferredChoreo: Gen4ChoreographyKind = 'dash_tackle';
  if (sig) {
    inferredChoreo = sig.choreography;
  } else if (cat === 'Status') {
    if (/守|防壁|防|幕|壁|罩|替身|protect|shield|guard|screen|veil|barrier/.test(id + nameCn)) {
      inferredChoreo = 'shield_barrier';
    } else if (/再生|回复|治疗|治愈|晨光|月光|祈愿|睡觉|羽栖|水滴|牛奶|heal|recover|wish|rest|roost|synthesis/.test(id + nameCn)) {
      inferredChoreo = 'heal_sparkle';
    } else if (/舞|冥想|诡计|磨|强化|聚气|dance|plot|mind|polish|sharpen|curse|coil|up/.test(id + nameCn)) {
      inferredChoreo = 'swords_dance';
    } else if (/粉|孢|毒|火|麻痹|睡眠|种子|丝|网|雾|powder|spore|poison|toxic|wave|web|gas|mist|haze/.test(id + nameCn)) {
      inferredChoreo = 'powder_spore';
    } else if (/叫|吼|音|歌|睨|瞪|诱惑|威吓|挑衅|growl|leer|roar|sing|screech|taunt|charm/.test(id + nameCn)) {
      inferredChoreo = 'shockwave_rings';
    } else {
      inferredChoreo = params.statDirection ? 'stat_stream' : 'swords_dance';
    }
  } else {
    // Damaging Physical / Special move semantic classifier
    const key = `${id}_${nameCn}`;
    if (/fang|bite|crunch|jaw|牙|咬|啃/.test(key)) {
      inferredChoreo = 'fang_bite';
    } else if (/claw|slash|cut|blade|sword|scissor|cleave|rend|爪|斩|切|刃|剑|镰|剪|劈/.test(key)) {
      inferredChoreo = 'slash_cross';
    } else if (/punch|fist|palm|chop|kick|combat|slap|拳|掌|踢|脚|打|揍/.test(key)) {
      inferredChoreo = 'fist_barrage';
    } else if (/whip|vine|lash|lick|舌|鞭|藤/.test(key)) {
      inferredChoreo = 'whip_lash';
    } else if (/drain|absorb|leech|kiss|吸取|汲取|寄生/.test(key)) {
      inferredChoreo = 'drain_absorb';
    } else if (/beam|ray|laser|cannon|jet|stream|光线|光束|激光|炮|喷射/.test(key)) {
      inferredChoreo = 'beam';
    } else if (/thunder|bolt|lightning|雷|伏特|电击/.test(key) && type === 'Electric' && bp >= 75) {
      inferredChoreo = 'thunder_sky';
    } else if (/wave|surf|muddy|tsunami|浪|潮|冲浪|波/.test(key) && type === 'Water' && cat === 'Special') {
      inferredChoreo = 'tidal_wave';
    } else if (/quake|fissure|bulldoze|earth|magnitude|地震|地裂|重踏|大地/.test(key)) {
      inferredChoreo = 'earthquake_fissure';
    } else if (/meteor|rock|stone|slide|hail|blizzard|rain|shower|星群|陨|岩崩|落石|暴风雪|冰雹/.test(key)) {
      inferredChoreo = 'meteor_shower';
    } else if (/wind|storm|hurricane|tornado|twister|vortex|spin|风|暴|漩涡|龙卷/.test(key)) {
      inferredChoreo = 'vortex_storm';
    } else if (/voice|sound|buzz|roar|snarl|burst|echo|song|音|鸣|吼|唱|咆哮/.test(key)) {
      inferredChoreo = 'shockwave_rings';
    } else if (/psy|confusion|extrasensory|tele|念力|精神|神通/.test(key) && type === 'Psychic') {
      inferredChoreo = 'psychic_warp';
    } else if (/moon|judgment|light|heaven|月|圣|裁决/.test(key)) {
      inferredChoreo = 'moon_pillar';
    } else if (/explo|destruct|nova|boom|爆炸|自爆/.test(key)) {
      inferredChoreo = 'explosion_nova';
    } else if (/seed|leaf|needle|pin|spear|shard|star|dart|shuriken|throw|针|叶|种|砾|星|弹|投/.test(key) && bp <= 85) {
      inferredChoreo = 'projectile_barrage';
    } else if (cat === 'Special') {
      inferredChoreo = bp >= 95 ? 'beam' : 'orb_pulse';
    } else {
      inferredChoreo = 'dash_tackle';
    }
  }

  const autoDim =
    params.isZMove || params.isMaxMove
      ? 0.76
      : bp >= 120
        ? 0.65
        : bp >= 90
          ? 0.45
          : bp >= 70
            ? 0.25
            : cat === 'Status'
              ? 0.18
              : 0.08;

  const autoShake: Gen4MoveVfxRecipe['screenShake'] =
    params.isZMove || params.isMaxMove || bp >= 110
      ? 'heavy'
      : bp >= 80
        ? 'medium'
        : bp > 0
          ? 'light'
          : 'none';

  const autoCount =
    params.isZMove || params.isMaxMove
      ? 58
      : bp >= 110
        ? 44
        : bp >= 80
          ? 32
          : 22;

  const autoSpeedLines: Gen4MoveVfxRecipe['speedLines'] =
    params.statDirection === 'up'
      ? 'vertical_up'
      : params.statDirection === 'down'
        ? 'vertical_down'
        : params.isZMove || bp >= 120
          ? 'horizontal'
          : 'none';

  return {
    choreography: inferredChoreo,
    primaryColor: sig?.primaryColor || pal.primary,
    secondaryColor: sig?.secondaryColor || pal.secondary,
    coreColor: sig?.coreColor || pal.core,
    backdropColor: sig?.backdropColor || pal.backdrop,
    particleShape: sig?.particleShape || pal.shape,
    dimBackdrop: sig?.dimBackdrop ?? autoDim,
    speedLines: sig?.speedLines || autoSpeedLines,
    screenShake: sig?.screenShake || autoShake,
    targetTint: cat === 'Status' ? 'none' : (sig?.targetTint || pal.tint),
    particleCount: sig?.particleCount ?? autoCount,
    beamWidth: sig?.beamWidth ?? (params.isZMove || params.isMaxMove ? 28 : bp >= 110 ? 20 : 14),
    isZOverlay: Boolean(params.isZMove),
    isMaxOverlay: Boolean(params.isMaxMove),
    statDirection: sig?.statDirection || params.statDirection,
  };
}
