import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookMarked,
  Download,
  Edit3,
  FileCode2,
  ImagePlus,
  Plus,
  Save,
  Sparkles,
  Swords,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  AURA_HOOK_CATALOG,
  BATTLE_AI_DIFFICULTY_META,
  BATTLE_AI_DIFFICULTY_ORDER,
  DYNAMIC_FIELDS,
  TYPE_CN,
  TYPE_COLORS,
} from '@shared/constants';
import type {
  AuraHookType,
  AuraRank,
  BattleAiDifficulty,
  DiyAbilityEffectType,
  DiyAbilityEntry,
  DiyCharacterEntry,
  DiyCharacterPokemonSpec,
  DiyItemEffectType,
  DiyItemEntry,
  DiyMoveEffectType,
  DiyMoveEntry,
  DiyRegistryData,
  DiySpeciesEntry,
  WorldbookInspectEntry,
} from '@shared/types';
import { api } from '../api';
import { useAppStore } from '../store';
import { PokemonSprite, refreshDiySpriteCache } from './PokemonSprite';

interface Props {
  diyData?: DiyRegistryData | null;
  isPixel: boolean;
  inBattle: boolean;
  onRegistryUpdated?: (next: DiyRegistryData) => void;
  onClosePhone?: () => void;
  showToast: (msg: string) => void;
}

interface DlcTemplateSpec {
  id: string;
  label: string;
  prefix: string;
  recommendedOrder: number;
  orderRange: string;
  defaultConstant: boolean;
  sampleKeys: string;
  template: string;
}

const DLC_WORLDBOOK_TEMPLATES: DlcTemplateSpec[] = [
  {
    id: 'character',
    label: '👤 角色',
    prefix: '【DLC角色】',
    recommendedOrder: 150,
    orderRange: '140 ~ 175',
    defaultConstant: false,
    sampleKeys: '角色名, 称号或昵称',
    template: `【角色档案】\n- 姓名：\n- 身份 / 所属地区：\n- 外貌与穿搭特征：\n- 性格底色与说话习惯：\n- 代表宝可梦阵容（含王牌与擅长战术）：\n- 气场 / 羁绊机制（可选）：\n- 与主角互动契机 / 情感态度：`,
  },
  {
    id: 'pokemon',
    label: '🐾 宝可梦',
    prefix: '【DLC宝可梦】',
    recommendedOrder: 185,
    orderRange: '180 ~ 195',
    defaultConstant: false,
    sampleKeys: '物种名, 地区形态名',
    template: `【原创 / 扩展宝可梦图鉴】\n- 名称与分类：\n- 属性：\n- 种族值定位与常见特性：\n- 栖息地与生态习性：\n- 招牌招式与进化条件：\n- 外观与叫声描写要点：`,
  },
  {
    id: 'ability',
    label: '🧬 特性',
    prefix: '【DLC特性】',
    recommendedOrder: 198,
    orderRange: '196 ~ 205',
    defaultConstant: false,
    sampleKeys: '特性名称, 代表持有者',
    template: `【自定义特性规则】\n- 特性名称：\n- 持有宝可梦：\n- 触发时机：\n- 战场与叙事表现效果：\n- 弱点或反制方式：`,
  },
  {
    id: 'move',
    label: '⚔️ 技能',
    prefix: '【DLC技能】',
    recommendedOrder: 210,
    orderRange: '206 ~ 215',
    defaultConstant: false,
    sampleKeys: '招式名称',
    template: `【自定义招式设定】\n- 招式名称：\n- 属性 / 分类（物理·特殊·变化）：\n- 参考威力 / 命中 / PP：\n- 招式视觉演出与环境交互效果：\n- 可习得宝可梦或领悟条件：`,
  },
  {
    id: 'region',
    label: '🗺️ 地区',
    prefix: '【DLC地区】',
    recommendedOrder: 75,
    orderRange: '60 ~ 95',
    defaultConstant: false,
    sampleKeys: '地区名, 核心城市名, 道路/秘境名',
    template: `【扩展地区 / 秘境风物志】\n- 地区 / 地标名称：\n- 地理气候与人文风貌：\n- 主要城镇、道馆或试炼设施：\n- 常见栖息野生宝可梦与稀有刷新点：\n- 潜藏传说或当地支线传闻：`,
  },
  {
    id: 'faction',
    label: '🏴 组织',
    prefix: '【DLC组织】',
    recommendedOrder: 110,
    orderRange: '100 ~ 125',
    defaultConstant: false,
    sampleKeys: '组织名, 首领名, 干部名',
    template: `【扩展组织 / 势力档案】\n- 组织名称与标志：\n- 核心理念与真实目的：\n- 活动地区与据点：\n- 首领、核心干部及主力宝可梦配置：\n- 对联盟及普通训练家的行事风格：`,
  },
  {
    id: 'mechanic',
    label: '⚙️ 机制',
    prefix: '【DLC机制】',
    recommendedOrder: 35,
    orderRange: '20 ~ 45',
    defaultConstant: true,
    sampleKeys: '机制名称',
    template: `【扩展世界法则 / 特殊机制】\n- 机制名称：\n- 适用范围与开启条件：\n- 核心运作规则（叙事与判定基准）：\n- 限制条件与代价：`,
  },
];

const ALL_TYPES = Object.keys(TYPE_CN);

function fileToDataUrl(file: File, maxBytes = 1024 * 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > maxBytes) {
      reject(new Error(`图片体积超过 ${(maxBytes / (1024 * 1024)).toFixed(1)} MB，请先压缩或换小一点的图片`));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });
}

function makeEmptyCharacterDraft(): Partial<DiyCharacterEntry> {
  return {
    id: '',
    name: '',
    aliases: [],
    title: '原创旅行训练家',
    gender: '女',
    age: '18',
    region: '神奥地区',
    locations: [],
    summary: '',
    loreContent: '',
    keys: [],
    constant: false,
    enabled: true,
    isDlc: false,
    dlcPackName: '',
    avatarDataUrl: '',
    visualAnchor: '',
    defaultAffinity: 40,
    sampleLines: [],
    aiDifficulty: 'tactical',
    fieldId: 'standard',
    aura: undefined,
    team: [{ speciesId: 'pikachu', level: 25, nickname: '', isPartner: true }],
  };
}

function makeEmptySpeciesDraft(): Partial<DiySpeciesEntry> {
  return {
    id: '',
    nameCn: '',
    nameEn: '',
    types: ['Water'],
    baseStats: { hp: 85, atk: 90, def: 80, spa: 95, spd: 85, spe: 95 },
    abilities: ['torrent'],
    hiddenAbility: '',
    learnset: ['surf', 'icebeam', 'protect', 'quickattack', 'recover', 'psychic'],
    spriteDataUrl: '',
    flavorCn: '',
    weightkg: 32,
    heightm: 1.1,
    enabled: true,
  };
}

const DIY_MOVE_EFFECT_OPTIONS: { id: DiyMoveEffectType; label: string }[] = [
  { id: 'none', label: '无额外特效' },
  { id: 'burn', label: '附加灼伤' },
  { id: 'paralyze', label: '附加麻痹' },
  { id: 'poison', label: '附加剧毒' },
  { id: 'sleep', label: '附加催眠' },
  { id: 'freeze', label: '附加冰冻' },
  { id: 'drain_half', label: '吸取造成伤害的 50% 回复 HP' },
  { id: 'recoil_quarter', label: '反伤造成伤害的 25%' },
  { id: 'boost_atk_1', label: '自身物攻 +1 阶' },
  { id: 'boost_spa_1', label: '自身特攻 +1 阶' },
  { id: 'boost_spe_1', label: '自身速度 +1 阶' },
  { id: 'boost_all_1', label: '自身全能力 +1 阶' },
  { id: 'heal_half', label: '回复自身 50% 最大 HP' },
];

const DIY_ABILITY_EFFECT_OPTIONS: { id: DiyAbilityEffectType; label: string; defaultVal?: number }[] = [
  { id: 'none', label: '纯叙事特性（无数值改动）' },
  { id: 'power_boost', label: '全攻击招式威力倍率（如 1.2）', defaultVal: 1.2 },
  { id: 'stab_boost', label: '本系招式额外增幅（如 1.25）', defaultVal: 1.25 },
  { id: 'damage_reduction', label: '所受直接伤害减免比例（如 0.15=减伤15%）', defaultVal: 0.15 },
  { id: 'speed_boost', label: '常驻速度倍率（如 1.3）', defaultVal: 1.3 },
  { id: 'end_turn_heal', label: '回合末自动回血比例（如 0.08=8%HP）', defaultVal: 0.08 },
  { id: 'entry_atk_up', label: '登场自动物攻 +1 阶' },
  { id: 'entry_spa_up', label: '登场自动特攻 +1 阶' },
  { id: 'entry_def_up', label: '登场自动物防 +1 阶' },
  { id: 'contact_recoil', label: '受击反伤对手最大 HP 比例（如 0.125=1/8）', defaultVal: 0.125 },
];

const DIY_ITEM_EFFECT_OPTIONS: { id: DiyItemEffectType; label: string; defaultVal?: number }[] = [
  { id: 'none', label: '纯剧情道具（无战斗数值）' },
  { id: 'power_boost', label: '携带增伤倍率（如 1.2）', defaultVal: 1.2 },
  { id: 'damage_reduction', label: '携带减伤比例（如 0.15=减伤15%）', defaultVal: 0.15 },
  { id: 'speed_boost', label: '携带速度倍率（如 1.3）', defaultVal: 1.3 },
  { id: 'end_turn_heal', label: '回合末回血比例（如 0.0625=1/16）', defaultVal: 0.0625 },
  { id: 'focus_survive', label: '满血受到致命伤时保留 1 HP（限1次）' },
];

function makeEmptyMoveDraft(): Partial<DiyMoveEntry> {
  return {
    id: '',
    nameCn: '',
    nameEn: '',
    type: 'Dragon',
    category: 'Special',
    basePower: 95,
    accuracy: 100,
    pp: 15,
    priority: 0,
    effectType: 'none',
    effectChance: 30,
    descCn: '',
    enabled: true,
  };
}

function makeEmptyAbilityDraft(): Partial<DiyAbilityEntry> {
  return {
    id: '',
    nameCn: '',
    nameEn: '',
    effectType: 'power_boost',
    effectValue: 1.2,
    descCn: '',
    enabled: true,
  };
}

function makeEmptyItemDraft(): Partial<DiyItemEntry> {
  return {
    id: '',
    nameCn: '',
    nameEn: '',
    category: 'held',
    price: 4000,
    effectType: 'power_boost',
    effectValue: 1.2,
    descCn: '',
    enabled: true,
  };
}

export const DiyWorkshopPanel: React.FC<Props> = ({
  diyData: externalDiyData,
  isPixel,
  inBattle,
  onRegistryUpdated: externalOnRegistryUpdated,
  onClosePhone,
  showToast,
}) => {
  const currentSave = useAppStore(s => s.currentSave);
  const [localDiyData, setLocalDiyData] = useState<DiyRegistryData | null>(externalDiyData ?? null);
  const [subTab, setSubTab] = useState<'characters' | 'species' | 'moves' | 'abilities' | 'items' | 'worldbook_dlc' | 'bundle'>('characters');
  const [busy, setBusy] = useState(false);

  // Worldbook custom DLC entries (regions / factions / mechanics / freeform lore + overview)
  const [wbCustomEntries, setWbCustomEntries] = useState<WorldbookInspectEntry[]>([]);
  const [wbDlcModalOpen, setWbDlcModalOpen] = useState(false);
  const [wbEditingEntryId, setWbEditingEntryId] = useState<string | null>(null);
  const [wbCatId, setWbCatId] = useState<string>('region');
  const [wbComment, setWbComment] = useState('');
  const [wbKeys, setWbKeys] = useState('');
  const [wbContent, setWbContent] = useState('');
  const [wbConstant, setWbConstant] = useState(false);
  const [wbOrder, setWbOrder] = useState<number>(75);

  const loadWbCustomEntries = useCallback(async () => {
    try {
      const res = await api.getWorldbook(currentSave?.id, '');
      setWbCustomEntries(res.entries.filter(e => e.isCustom));
    } catch {
      // ignore
    }
  }, [currentSave?.id]);

  useEffect(() => {
    if (externalDiyData !== undefined) {
      setLocalDiyData(externalDiyData);
    } else {
      api.getDiyRegistry().then(setLocalDiyData).catch(() => {});
    }
    void loadWbCustomEntries();
  }, [externalDiyData, loadWbCustomEntries]);

  const diyData = externalDiyData !== undefined ? externalDiyData : localDiyData;
  const onRegistryUpdated = (next: DiyRegistryData) => {
    setLocalDiyData(next);
    externalOnRegistryUpdated?.(next);
    void loadWbCustomEntries();
  };

  // Character editor state
  const [editingCharOpen, setEditingCharOpen] = useState(false);
  const [charDraft, setCharDraft] = useState<Partial<DiyCharacterEntry>>(makeEmptyCharacterDraft());
  const [charAliasesText, setCharAliasesText] = useState('');
  const [charLocationsText, setCharLocationsText] = useState('');
  const [charKeysText, setCharKeysText] = useState('');
  const [charSampleLinesText, setCharSampleLinesText] = useState('');
  const [charHasAura, setCharHasAura] = useState(false);
  const [charAuraRank, setCharAuraRank] = useState<AuraRank>('C');
  const [charAuraTitle, setCharAuraTitle] = useState('');
  const [charAuraDesc, setCharAuraDesc] = useState('');
  const [charAuraHook, setCharAuraHook] = useState<AuraHookType>('stab_power_boost');
  const [charAuraValue, setCharAuraValue] = useState<number>(1.2);

  // SillyTavern Worldbook importer picker
  const [stPickerEntries, setStPickerEntries] = useState<
    { uid: string; comment: string; keys: string[]; content: string; constant: boolean; enabled: boolean }[] | null
  >(null);

  // DIY Species editor state
  const [editingSpOpen, setEditingSpOpen] = useState(false);
  const [spDraft, setSpDraft] = useState<Partial<DiySpeciesEntry>>(makeEmptySpeciesDraft());
  const [spAbilitiesText, setSpAbilitiesText] = useState('torrent');
  const [spLearnsetText, setSpLearnsetText] = useState('surf, icebeam, protect, quickattack, recover');

  // DIY Moves / Abilities / Items editor state
  const [editingMoveOpen, setEditingMoveOpen] = useState(false);
  const [moveDraft, setMoveDraft] = useState<Partial<DiyMoveEntry>>(makeEmptyMoveDraft());
  const [editingAbilityOpen, setEditingAbilityOpen] = useState(false);
  const [abilityDraft, setAbilityDraft] = useState<Partial<DiyAbilityEntry>>(makeEmptyAbilityDraft());
  const [editingItemOpen, setEditingItemOpen] = useState(false);
  const [itemDraft, setItemDraft] = useState<Partial<DiyItemEntry>>(makeEmptyItemDraft());

  const bundleImportRef = useRef<HTMLInputElement>(null);
  const stWorldImportRef = useRef<HTMLInputElement>(null);
  const charAvatarInputRef = useRef<HTMLInputElement>(null);
  const spSpriteInputRef = useRef<HTMLInputElement>(null);

  const characters = diyData?.characters || [];
  const speciesList = diyData?.species || [];
  const movesList = diyData?.moves || [];
  const abilitiesList = diyData?.abilities || [];
  const itemsList = diyData?.items || [];

  const openEditCharacter = (ch?: DiyCharacterEntry) => {
    if (ch) {
      setCharDraft({ ...ch, team: ch.team.map(t => ({ ...t })) });
      setCharAliasesText((ch.aliases || []).join(', '));
      setCharLocationsText((ch.locations || []).join(', '));
      setCharKeysText((ch.keys || []).join(', '));
      setCharSampleLinesText((ch.sampleLines || []).join('\n'));
      if (ch.aura && ch.aura.title) {
        setCharHasAura(true);
        setCharAuraRank(ch.aura.rank || 'C');
        setCharAuraTitle(ch.aura.title);
        setCharAuraDesc(ch.aura.description || '');
        setCharAuraHook((ch.aura.hooks?.[0]?.type as AuraHookType) || 'stab_power_boost');
        setCharAuraValue(ch.aura.hooks?.[0]?.value ?? 1.2);
      } else {
        setCharHasAura(false);
        setCharAuraRank('C');
        setCharAuraTitle('');
        setCharAuraDesc('');
      }
    } else {
      setCharDraft(makeEmptyCharacterDraft());
      setCharAliasesText('');
      setCharLocationsText('');
      setCharKeysText('');
      setCharSampleLinesText('');
      setCharHasAura(false);
      setCharAuraRank('C');
      setCharAuraTitle('');
      setCharAuraDesc('');
    }
    setEditingCharOpen(true);
  };

  const handleSaveCharacter = async () => {
    if (!charDraft.name?.trim()) {
      showToast('请先填写角色姓名！');
      return;
    }
    setBusy(true);
    try {
      const splitComma = (s: string) =>
        s
          .split(/[,，、;；]/)
          .map(x => x.trim())
          .filter(Boolean);
      const auraPayload =
        charHasAura && charAuraTitle.trim()
          ? {
              id: charDraft.aura?.id || `aura_diy_${Date.now().toString(36)}`,
              ownerName: charDraft.name.trim(),
              rank: charAuraRank,
              title: charAuraTitle.trim(),
              description: charAuraDesc.trim() || `① 触发 ${charAuraHook}（×${charAuraValue}，全队生效）`,
              statMultipliers: {},
              hooks: [{ type: charAuraHook, label: charAuraTitle.trim(), value: Number(charAuraValue) || 1.2 }],
            }
          : undefined;

      const res = await api.saveDiyCharacter({
        ...charDraft,
        aliases: splitComma(charAliasesText),
        locations: splitComma(charLocationsText),
        keys: splitComma(charKeysText),
        sampleLines: charSampleLinesText
          .split(/\r?\n/)
          .map(x => x.trim())
          .filter(Boolean),
        aura: auraPayload,
      });
      onRegistryUpdated(res.registry);
      setEditingCharOpen(false);
      showToast(`✅ 已保存角色「${res.entry.name}」，已自动同步世界书、通讯录与对战引擎！`);
    } catch (err: any) {
      showToast(`保存失败：${err?.message || err}`);
    } finally {
      setBusy(false);
    }
  };

  const handleBattleCharacter = async (ch: DiyCharacterEntry) => {
    if (inBattle) {
      showToast('当前已有进行中的战斗，请先完成当前对战！');
      return;
    }
    if (!ch.team || ch.team.length === 0) {
      showToast(`角色「${ch.name}」尚未配置宝可梦队伍，请先点击「编辑」为其配置至少 1 只宝可梦！`);
      return;
    }
    setBusy(true);
    try {
      await useAppStore.getState().startQuickBattle({ diyCharacterId: ch.id });
      onClosePhone?.();
      showToast(`⚔️ 已向 ${ch.name} 发起切磋对战！`);
    } catch (err: any) {
      showToast(`启动对战失败：${err?.message || err}`);
    } finally {
      setBusy(false);
    }
  };

  const handleQuickUploadCharAvatar = async (ch: DiyCharacterEntry, file: File) => {
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await api.saveDiyCharacter({ ...ch, avatarDataUrl: dataUrl });
      onRegistryUpdated(res.registry);
      showToast(`🖼️ 已更新「${ch.name}」的头像立绘！`);
    } catch (err: any) {
      showToast(err?.message || String(err));
    }
  };

  const openEditSpecies = (sp?: DiySpeciesEntry) => {
    if (sp) {
      setSpDraft({ ...sp, baseStats: { ...sp.baseStats }, types: [...sp.types] });
      setSpAbilitiesText((sp.abilities || []).join(', '));
      setSpLearnsetText((sp.learnset || []).join(', '));
    } else {
      setSpDraft(makeEmptySpeciesDraft());
      setSpAbilitiesText('torrent');
      setSpLearnsetText('surf, icebeam, protect, quickattack, recover');
    }
    setEditingSpOpen(true);
  };

  const handleSaveSpecies = async () => {
    if (!spDraft.nameCn?.trim()) {
      showToast('请填写 DIY 宝可梦中文名！');
      return;
    }
    setBusy(true);
    try {
      const splitTokens = (s: string) =>
        s
          .split(/[,，、\s]+/)
          .map(x => x.trim())
          .filter(Boolean);
      const res = await api.saveDiySpecies({
        ...spDraft,
        abilities: splitTokens(spAbilitiesText),
        learnset: splitTokens(spLearnsetText),
      });
      await refreshDiySpriteCache();
      onRegistryUpdated(res.registry);
      setEditingSpOpen(false);
      showToast(`✨ DIY 宝可梦「${res.entry.nameCn}」已入库，图鉴/开局/战斗引擎全部可用！`);
    } catch (err: any) {
      showToast(`保存失败：${err?.message || err}`);
    } finally {
      setBusy(false);
    }
  };

  const downloadJson = (obj: unknown, filename: string) => {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
  };

  const bs = spDraft.baseStats || { hp: 80, atk: 80, def: 80, spa: 80, spd: 80, spe: 80 };
  const spBst = bs.hp + bs.atk + bs.def + bs.spa + bs.spd + bs.spe;

  const pureWbDlcEntries = wbCustomEntries.filter(
    e =>
      !e.id.startsWith('diy_char_') &&
      !e.id.startsWith('diy_sp_') &&
      !e.id.startsWith('diy_mv_') &&
      !e.id.startsWith('diy_ab_') &&
      !e.id.startsWith('diy_it_'),
  );
  const totalDlcCount =
    characters.length +
    speciesList.length +
    movesList.length +
    abilitiesList.length +
    itemsList.length +
    pureWbDlcEntries.length;
  const enabledDlcCount =
    characters.filter(x => x.enabled !== false).length +
    speciesList.filter(x => x.enabled !== false).length +
    movesList.filter(x => x.enabled !== false).length +
    abilitiesList.filter(x => x.enabled !== false).length +
    itemsList.filter(x => x.enabled !== false).length +
    pureWbDlcEntries.filter(x => x.effectiveEnabled).length;
  const allDlcEnabled = totalDlcCount > 0 && enabledDlcCount === totalDlcCount;

  const handleToggleAllDlc = async (nextEnabled: boolean) => {
    setBusy(true);
    try {
      await api.toggleAllCustomWorldbookEntries(nextEnabled, currentSave?.id, '');
      const freshReg = await api.getDiyRegistry();
      onRegistryUpdated(freshReg);
      showToast(nextEnabled ? '🧩 已一键启用全部 DIY / DLC 扩展条目！' : '⏸️ 已暂停全部 DIY / DLC 扩展条目');
    } catch (err: any) {
      showToast(`切换失败：${err?.message || err}`);
    } finally {
      setBusy(false);
    }
  };

  const openCreateWbDlc = (catId = 'region') => {
    const spec = DLC_WORLDBOOK_TEMPLATES.find(c => c.id === catId) || DLC_WORLDBOOK_TEMPLATES[4];
    setWbEditingEntryId(null);
    setWbCatId(spec.id);
    setWbComment(`${spec.prefix} `);
    setWbKeys(spec.sampleKeys);
    setWbConstant(spec.defaultConstant);
    setWbOrder(spec.recommendedOrder);
    setWbContent(spec.template);
    setWbDlcModalOpen(true);
  };

  const openEditWbDlc = (entry: WorldbookInspectEntry) => {
    setWbEditingEntryId(entry.id);
    setWbComment(entry.comment);
    setWbKeys(entry.keys.join(', '));
    setWbConstant(entry.triggerMode === 'constant');
    setWbOrder(entry.order ?? 75);
    setWbContent(entry.rawContent);
    setWbDlcModalOpen(true);
  };

  const handleSaveWbDlc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wbComment.trim() || !wbContent.trim()) {
      showToast('请填写 DLC 条目标题与正文内容');
      return;
    }
    setBusy(true);
    try {
      const keysArr = wbKeys
        .split(/[,，、\n]/)
        .map(s => s.trim())
        .filter(Boolean);
      if (wbEditingEntryId) {
        await api.updateWorldbookEntry(wbEditingEntryId, {
          comment: wbComment.trim(),
          keys: keysArr,
          content: wbContent,
          constant: wbConstant,
          order: wbOrder,
          saveId: currentSave?.id,
        });
        const freshReg = await api.getDiyRegistry();
        onRegistryUpdated(freshReg);
        showToast(`✅ 已更新 DLC 世界书条目「${wbComment.trim()}」`);
      } else {
        await api.createWorldbookEntry({
          comment: wbComment.trim(),
          keys: keysArr,
          content: wbContent,
          constant: wbConstant,
          enabled: true,
          order: wbOrder,
          saveId: currentSave?.id,
        });
        await loadWbCustomEntries();
        showToast(`✅ 已新增 DLC 世界书条目「${wbComment.trim()}」`);
      }
      setWbDlcModalOpen(false);
    } catch (err: any) {
      showToast(`保存失败：${err?.message || err}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Top Banner & Mode Switch */}
      <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 15.5 }}>🧩 DIY / DLC 扩展创意工坊</strong>
              <span className="tag-badge" style={{ fontSize: 11, color: enabledDlcCount > 0 ? 'var(--success)' : 'var(--text-muted)' }}>
                已启用 {enabledDlcCount} / {totalDlcCount} 项扩展内容
              </span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
              统一管理所有 DLC 角色、宝可梦、招式、特性、道具与自定义世界书设定；启用后自动同步至 <strong>世界书动态注入 · 洛托姆手机通讯录 · 图鉴 · 回合制战斗引擎</strong>。
            </div>
          </div>
          {totalDlcCount > 0 && (
            <button
              type="button"
              className={`btn ${allDlcEnabled ? 'btn-gold' : 'btn-primary'}`}
              style={{ fontSize: 12, padding: '6px 12px', fontWeight: 800 }}
              disabled={busy}
              onClick={() => void handleToggleAllDlc(!allDlcEnabled)}
            >
              {allDlcEnabled ? '🟢 全部 DLC 运行中（点此一键暂停）' : '⚪ 一键启用全部 DLC'}
            </button>
          )}
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn ${subTab === 'characters' ? 'btn-primary' : ''}`}
            style={{ fontSize: 12, padding: '5px 10px' }}
            onClick={() => setSubTab('characters')}
          >
            <Users size={13} /> 角色 ({characters.length})
          </button>
          <button
            type="button"
            className={`btn ${subTab === 'species' ? 'btn-primary' : ''}`}
            style={{ fontSize: 12, padding: '5px 10px' }}
            onClick={() => setSubTab('species')}
          >
            <Sparkles size={13} /> 宝可梦 ({speciesList.length})
          </button>
          <button
            type="button"
            className={`btn ${subTab === 'moves' ? 'btn-primary' : ''}`}
            style={{ fontSize: 12, padding: '5px 10px' }}
            onClick={() => setSubTab('moves')}
          >
            <Swords size={13} /> 招式 ({movesList.length})
          </button>
          <button
            type="button"
            className={`btn ${subTab === 'abilities' ? 'btn-primary' : ''}`}
            style={{ fontSize: 12, padding: '5px 10px' }}
            onClick={() => setSubTab('abilities')}
          >
            ✨ 特性 ({abilitiesList.length})
          </button>
          <button
            type="button"
            className={`btn ${subTab === 'items' ? 'btn-primary' : ''}`}
            style={{ fontSize: 12, padding: '5px 10px' }}
            onClick={() => setSubTab('items')}
          >
            🎒 道具 ({itemsList.length})
          </button>
          <button
            type="button"
            className={`btn ${subTab === 'worldbook_dlc' ? 'btn-primary' : ''}`}
            style={{ fontSize: 12, padding: '5px 10px' }}
            onClick={() => setSubTab('worldbook_dlc')}
          >
            <BookMarked size={13} /> 世界书 DLC ({wbCustomEntries.length})
          </button>
          <button
            type="button"
            className={`btn ${subTab === 'bundle' ? 'btn-primary' : ''}`}
            style={{ fontSize: 12, padding: '5px 10px' }}
            onClick={() => setSubTab('bundle')}
          >
            <Download size={13} /> 导入/导出
          </button>
        </div>
      </div>

      {/* ==================== TAB 1: DLC / DIY CHARACTERS ==================== */}
      {subTab === 'characters' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              已启用 <strong>{characters.filter(c => c.enabled !== false).length}</strong> / {characters.length} 位扩展角色（启用后注入世界书供剧情自然邂逅，结识后自动同步至通讯录）
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <input
                ref={stWorldImportRef}
                type="file"
                accept=".json"
                style={{ display: 'none' }}
                onChange={async e => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const raw = JSON.parse(await file.text());
                    const res = await api.parseSillyTavernWorldbook(raw);
                    setStPickerEntries(res.entries);
                    showToast(`已从酒馆世界书解析出 ${res.entries.length} 条目，点击任一条导入为 DLC 角色！`);
                  } catch (err: any) {
                    showToast(`解析酒馆世界书失败：${err?.message || err}`);
                  } finally {
                    e.target.value = '';
                  }
                }}
              />
              <button
                type="button"
                className="btn"
                style={{ fontSize: 12, padding: '5px 10px' }}
                onClick={() => stWorldImportRef.current?.click()}
              >
                <FileCode2 size={13} /> 从酒馆世界书 JSON 导入
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ fontSize: 12, padding: '5px 10px' }}
                onClick={() => openEditCharacter()}
              >
                <UserPlus size={13} /> 新建 DIY / DLC 角色
              </button>
            </div>
          </div>

          {/* SillyTavern Worldbook Entry Picker */}
          {stPickerEntries && (
            <div className="card" style={{ padding: 12, borderColor: 'var(--accent)', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 13 }}>📜 选择要转化为 DLC 角色的酒馆世界书条目（共 {stPickerEntries.length} 条）</strong>
                <button type="button" className="btn" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => setStPickerEntries(null)}>
                  关闭
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 220, overflowY: 'auto' }}>
                {stPickerEntries.map(item => (
                  <div
                    key={item.uid}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      padding: '6px 9px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-subtle)',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: 12.5 }}>{item.comment}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        关键词：{item.keys.join(' / ') || '无'} · {item.content.length} 字
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ fontSize: 11, padding: '3px 8px', flexShrink: 0 }}
                      onClick={() => {
                        const cleanName = item.comment.replace(/^创意工坊人设[:：]\s*/, '').trim();
                        const regionMatch = item.content.match(/(关都|城都|丰缘|神奥|合众|卡洛斯|阿罗拉|伽勒尔|帕底亚|洗翠)/);
                        setCharDraft({
                          ...makeEmptyCharacterDraft(),
                          id: `dlc_${Date.now().toString(36)}`,
                          name: cleanName,
                          region: regionMatch ? `${regionMatch[1]}地区` : '神奥地区',
                          loreContent: item.content,
                          summary: item.content.replace(/\s+/g, ' ').slice(0, 100),
                          constant: item.constant,
                          isDlc: true,
                          dlcPackName: '酒馆世界书导入 DLC',
                        });
                        setCharAliasesText(item.keys.filter(k => k !== cleanName).join(', '));
                        setCharLocationsText('');
                        setCharKeysText(item.keys.join(', '));
                        setCharSampleLinesText('');
                        setCharHasAura(false);
                        setStPickerEntries(null);
                        setEditingCharOpen(true);
                        showToast(`已将「${cleanName}」完整设定载入编辑器，可补充队伍与气场后保存！`);
                      }}
                    >
                      载入编辑
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Character Create / Edit Form */}
          {editingCharOpen && (
            <div className="card" style={{ padding: 14, borderColor: 'var(--accent)', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 14 }}>
                  {charDraft.id ? `✏️ 编辑角色：${charDraft.name || charDraft.id}` : '✨ 新建 DLC / DIY 角色'}
                </strong>
                <button type="button" className="btn" style={{ padding: '2px 8px', fontSize: 11.5 }} onClick={() => setEditingCharOpen(false)}>
                  取消
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 8 }}>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700 }}>角色姓名 *</label>
                  <input className="input" value={charDraft.name || ''} onChange={e => setCharDraft({ ...charDraft, name: e.target.value })} placeholder="例如：小黄 / 原创训练家" />
                </div>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700 }}>身份 / 职业称号</label>
                  <input className="input" value={charDraft.title || ''} onChange={e => setCharDraft({ ...charDraft, title: e.target.value })} placeholder="常青之森旅行训练家 / 道馆学徒" />
                </div>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700 }}>常驻地区</label>
                  <input className="input" value={charDraft.region || ''} onChange={e => setCharDraft({ ...charDraft, region: e.target.value })} placeholder="神奥地区" />
                </div>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700 }}>别名 / 昵称（逗号分隔）</label>
                  <input className="input" value={charAliasesText} onChange={e => setCharAliasesText(e.target.value)} placeholder="常青少女, 小黄" />
                </div>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700 }}>活跃城镇（逗号分隔）</label>
                  <input className="input" value={charLocationsText} onChange={e => setCharLocationsText(e.target.value)} placeholder="双叶镇, 百代市, 湿原市" />
                </div>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700 }}>世界书触发关键词（逗号分隔）</label>
                  <input className="input" value={charKeysText} onChange={e => setCharKeysText(e.target.value)} placeholder="自动合并姓名/别名/城镇" />
                </div>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700 }}>角色身份对战 AI 原型</label>
                  <select
                    className="select"
                    value={charDraft.aiDifficulty || 'tactical'}
                    onChange={e => setCharDraft({ ...charDraft, aiDifficulty: e.target.value as BattleAiDifficulty })}
                  >
                    {BATTLE_AI_DIFFICULTY_ORDER.map(d => (
                      <option key={d} value={d}>
                        {BATTLE_AI_DIFFICULTY_META[d].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700 }}>偏好对战场地</label>
                  <select
                    className="select"
                    value={charDraft.fieldId || 'standard'}
                    onChange={e => setCharDraft({ ...charDraft, fieldId: e.target.value })}
                  >
                    {Object.values(DYNAMIC_FIELDS).map(f => (
                      <option key={f.id} value={f.id}>
                        {f.nameCn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Avatar Upload */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                {charDraft.avatarDataUrl ? (
                  <img
                    src={charDraft.avatarDataUrl}
                    alt="avatar"
                    style={{ width: 48, height: 48, borderRadius: 10, objectFit: 'cover', border: '2px solid var(--accent)' }}
                  />
                ) : (
                  <div style={{ width: 48, height: 48, borderRadius: 10, border: '1px dashed var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>
                    👤
                  </div>
                )}
                <input
                  ref={charAvatarInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={async e => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const dataUrl = await fileToDataUrl(file);
                      setCharDraft({ ...charDraft, avatarDataUrl: dataUrl });
                    } catch (err: any) {
                      showToast(err?.message || String(err));
                    } finally {
                      e.target.value = '';
                    }
                  }}
                />
                <button type="button" className="btn" style={{ fontSize: 11.5 }} onClick={() => charAvatarInputRef.current?.click()}>
                  <ImagePlus size={13} /> 上传头像 / 立绘（≤1MB）
                </button>
                <label style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <input type="checkbox" checked={Boolean(charDraft.isDlc)} onChange={e => setCharDraft({ ...charDraft, isDlc: e.target.checked })} />
                  标记为额外 DLC 角色
                </label>
                <label style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <input type="checkbox" checked={Boolean(charDraft.constant)} onChange={e => setCharDraft({ ...charDraft, constant: e.target.checked })} />
                  世界书常驻（不勾选则按关键词按需触发）
                </label>
              </div>

              {/* DIY Character Visual Anchor for Consistent NAI Illustrations */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 4 }}>
                  <label style={{ fontSize: 11.5, fontWeight: 700 }}>
                    🎨 固定视觉外观锚点（可选 · 英文 Tag，该角色出场时自动注入剧情插图提示词）
                  </label>
                  <button
                    type="button"
                    className="btn btn-gold"
                    style={{ padding: '2px 8px', fontSize: 11 }}
                    onClick={async () => {
                      const desc = `${charDraft.summary || ''}\n${charDraft.loreContent || ''}`.trim();
                      if (!desc) {
                        showToast('请先填写角色简介或完整人设后再一键提炼！');
                        return;
                      }
                      try {
                        const res = await api.compressAppearance({
                          name: charDraft.name || 'DIY角色',
                          gender: charDraft.gender,
                          description: desc,
                        });
                        setCharDraft({ ...charDraft, visualAnchor: res.visualAnchor });
                        showToast('已提炼 DIY 角色视觉锚点，记得点保存角色！');
                      } catch (err: any) {
                        showToast(`提炼失败：${err?.message || err}`);
                      }
                    }}
                  >
                    ✨ AI 提炼外观标签
                  </button>
                </div>
                <input
                  className="input"
                  value={charDraft.visualAnchor || ''}
                  onChange={e => setCharDraft({ ...charDraft, visualAnchor: e.target.value })}
                  placeholder="例：1girl, silver long hair, red eyes, black gothic coat, star hairpin"
                />
              </div>

              {/* Exclusive Aura */}
              <div style={{ padding: 10, borderRadius: 'var(--radius-sm)', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <label style={{ fontSize: 12, fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" checked={charHasAura} onChange={e => setCharHasAura(e.target.checked)} />
                  配置专属战斗气场
                </label>
                {charHasAura && (
                  <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '90px 1fr 1fr 90px', gap: 8 }}>
                    <select className="select" value={charAuraRank} onChange={e => setCharAuraRank(e.target.value as AuraRank)}>
                      <option value="C">C级</option>
                      <option value="B">B级</option>
                      <option value="A">A级</option>
                      <option value="S">S级</option>
                    </select>
                    <input className="input" value={charAuraTitle} onChange={e => setCharAuraTitle(e.target.value)} placeholder="气场名称" />
                    <select className="select" value={charAuraHook} onChange={e => setCharAuraHook(e.target.value as AuraHookType)}>
                      {AURA_HOOK_CATALOG.map(h => (
                        <option key={h.type} value={h.type}>
                          {h.label}
                        </option>
                      ))}
                    </select>
                    <input
                      className="input"
                      type="number"
                      step="0.05"
                      value={charAuraValue}
                      onChange={e => setCharAuraValue(Number(e.target.value) || 1.2)}
                    />
                    <input
                      className="input"
                      style={{ gridColumn: '1 / -1' }}
                      value={charAuraDesc}
                      onChange={e => setCharAuraDesc(e.target.value)}
                      placeholder="气场规范量化描述（例如：① 本方水系本系招式威力 ×1.2（全队生效））"
                    />
                  </div>
                )}
              </div>

              {/* Battle Team Editor */}
              <div style={{ padding: 10, borderRadius: 'var(--radius-sm)', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: 12 }}>⚔️ 角色预设队伍（最多 6 只 · 支持官方物种 ID/中文名 或 DIY 宝可梦 ID）</strong>
                  <button
                    type="button"
                    className="btn"
                    style={{ fontSize: 11, padding: '2px 8px' }}
                    disabled={(charDraft.team?.length || 0) >= 6}
                    onClick={() =>
                      setCharDraft({
                        ...charDraft,
                        team: [...(charDraft.team || []), { speciesId: 'pikachu', level: 25, nickname: '' }],
                      })
                    }
                  >
                    <Plus size={12} /> 加一只
                  </button>
                </div>
                {(charDraft.team || []).map((slot: DiyCharacterPokemonSpec, idx: number) => (
                  <div key={idx} className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 100px 68px 1.2fr auto', gap: 6, alignItems: 'center' }}>
                    <input
                      className="input"
                      style={{ padding: '4px 7px', fontSize: 11.5 }}
                      value={slot.speciesId}
                      onChange={e => {
                        const next = [...(charDraft.team || [])];
                        next[idx] = { ...slot, speciesId: e.target.value };
                        setCharDraft({ ...charDraft, team: next });
                      }}
                      placeholder="物种ID 如 prinplup"
                    />
                    <input
                      className="input"
                      style={{ padding: '4px 7px', fontSize: 11.5 }}
                      value={slot.nickname || ''}
                      onChange={e => {
                        const next = [...(charDraft.team || [])];
                        next[idx] = { ...slot, nickname: e.target.value };
                        setCharDraft({ ...charDraft, team: next });
                      }}
                      placeholder="昵称(可选)"
                    />
                    <input
                      className="input"
                      type="number"
                      min={1}
                      max={100}
                      style={{ padding: '4px 6px', fontSize: 11.5 }}
                      value={slot.level}
                      onChange={e => {
                        const next = [...(charDraft.team || [])];
                        next[idx] = { ...slot, level: Number(e.target.value) || 20 };
                        setCharDraft({ ...charDraft, team: next });
                      }}
                    />
                    <input
                      className="input"
                      style={{ padding: '4px 7px', fontSize: 11.5 }}
                      value={(slot.moves || []).join(', ')}
                      onChange={e => {
                        const next = [...(charDraft.team || [])];
                        const mvs = e.target.value
                          .split(/[,，、\s]+/)
                          .map(x => x.trim())
                          .filter(Boolean);
                        next[idx] = { ...slot, moves: mvs.length > 0 ? mvs : undefined };
                        setCharDraft({ ...charDraft, team: next });
                      }}
                      placeholder="招式ID逗号分隔(留空自动配招)"
                    />
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '4px 6px' }}
                      onClick={() => {
                        const next = (charDraft.team || []).filter((_, i) => i !== idx);
                        setCharDraft({ ...charDraft, team: next });
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>

              <div>
                <label style={{ fontSize: 11, fontWeight: 700 }}>完整角色世界书设定正文（剧情 AI 触发角色时自动读取）</label>
                <textarea
                  className="textarea"
                  rows={6}
                  value={charDraft.loreContent || ''}
                  onChange={e => setCharDraft({ ...charDraft, loreContent: e.target.value })}
                  placeholder="可填写完整人物外貌、服装、性格、背景故事、台词风格与羁绊设定……"
                />
              </div>

              <div>
                <label style={{ fontSize: 11, fontWeight: 700 }}>招牌示例台词（每行一条，用于角色卡片预览）</label>
                <textarea
                  className="textarea"
                  rows={2}
                  value={charSampleLinesText}
                  onChange={e => setCharSampleLinesText(e.target.value)}
                  placeholder="每行输入一句代表台词……"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn" onClick={() => setEditingCharOpen(false)}>
                  取消
                </button>
                <button type="button" className="btn btn-primary" disabled={busy} onClick={handleSaveCharacter}>
                  {busy ? '保存中...' : '💾 保存角色并同步全系统'}
                </button>
              </div>
            </div>
          )}

          {/* Character Cards List */}
          {characters.length === 0 ? (
            <div className="card" style={{ padding: 24, textAlign: 'center', color: 'var(--text-secondary)', fontSize: 13 }}>
              暂无额外 DLC / DIY 角色，点击上方「新建」或「从酒馆世界书 JSON 导入」即可立刻添加！
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {characters.map(ch => (
                <div
                  key={ch.id}
                  className="card"
                  style={{
                    padding: 13,
                    opacity: ch.enabled === false ? 0.6 : 1,
                    borderColor: ch.isDlc ? 'var(--accent)' : undefined,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 9,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', gap: 11, alignItems: 'flex-start', minWidth: 0, flex: '1 1 230px' }}>
                      <label
                        title="点击更换头像/立绘"
                        style={{
                          cursor: 'pointer',
                          width: 54,
                          height: 54,
                          borderRadius: 12,
                          overflow: 'hidden',
                          border: '2px solid var(--accent)',
                          background: 'var(--bg-subtle)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          fontSize: 22,
                        }}
                      >
                        {ch.avatarDataUrl ? (
                          <img src={ch.avatarDataUrl} alt={ch.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          '🎀'
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          style={{ display: 'none' }}
                          onChange={async e => {
                            const inputEl = e.currentTarget;
                            const f = inputEl.files?.[0];
                            try {
                              if (f) await handleQuickUploadCharAvatar(ch, f);
                            } finally {
                              inputEl.value = '';
                            }
                          }}
                        />
                      </label>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 15 }}>{ch.name}</strong>
                          {ch.isDlc && (
                            <span className="tag-badge" style={{ fontSize: 10.5, fontWeight: 800 }}>
                              ✨ {ch.dlcPackName || 'DLC 角色'}
                            </span>
                          )}
                          <span className="tag-badge" style={{ fontSize: 10.5 }}>
                            📍 {ch.region}
                          </span>
                          {ch.aura && (
                            <span className="tag-badge" style={{ fontSize: 10.5 }}>
                              ⚡ {ch.aura.rank}级气场·{ch.aura.title}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{ch.title}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3, lineHeight: 1.5 }}>
                          {ch.summary}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                      <button
                        type="button"
                        className={`btn ${ch.enabled !== false ? 'btn-primary' : ''}`}
                        style={{ padding: '4px 8px', fontSize: 11.5 }}
                        onClick={async () => {
                          const res = await api.toggleDiyCharacter(ch.id, ch.enabled === false);
                          onRegistryUpdated(res.registry);
                          showToast(ch.enabled === false ? `已启用 DLC 角色「${ch.name}」` : `已暂时停用「${ch.name}」`);
                        }}
                      >
                        {ch.enabled !== false ? '✓ 已启用' : '已停用'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-gold"
                        style={{ padding: '4px 9px', fontSize: 11.5 }}
                        disabled={busy || inBattle || ch.team.length === 0}
                        onClick={() => handleBattleCharacter(ch)}
                      >
                        <Swords size={12} /> 切磋对战
                      </button>
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '4px 7px', fontSize: 11.5 }}
                        title="导出单角色 DLC 分享包"
                        onClick={() =>
                          downloadJson(
                            { schemaVersion: 2, updatedAt: new Date().toISOString(), characters: [ch], species: [], moves: [], abilities: [], items: [] },
                            `dlc_${ch.id}.json`,
                          )
                        }
                      >
                        <Download size={12} />
                      </button>
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '4px 7px', fontSize: 11.5 }}
                        onClick={() => openEditCharacter(ch)}
                      >
                        <Edit3 size={12} />
                      </button>
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '4px 7px', fontSize: 11.5, color: 'var(--danger)' }}
                        onClick={async () => {
                          const res = await api.deleteDiyCharacter(ch.id);
                          onRegistryUpdated(res.registry);
                          showToast(`已移除角色「${ch.name}」`);
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>

                  {/* Team Strip */}
                  {ch.team.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {ch.team.map((tm, i) => (
                        <div
                          key={`${ch.id}_${i}`}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '3px 8px',
                            borderRadius: 'var(--radius-sm)',
                            background: 'var(--bg-subtle)',
                            border: '1px solid var(--border-color)',
                            fontSize: 11.5,
                          }}
                        >
                          <PokemonSprite speciesId={tm.speciesId} pixel={isPixel} size={22} />
                          <strong>{tm.nickname || tm.speciesId}</strong>
                          <span style={{ color: 'var(--text-muted)', fontSize: 10.5 }}>Lv.{tm.level}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {ch.sampleLines && ch.sampleLines.length > 0 && (
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', fontStyle: 'italic', borderLeft: '3px solid var(--accent)', paddingLeft: 8 }}>
                      “{ch.sampleLines[0]}”
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: DIY POKEMON SPECIES ==================== */}
      {subTab === 'species' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              自创宝可梦直接接入 <strong>全图鉴 · 开局配置 · 世界书 · 回合制真战斗引擎（真实六维与属性结算）</strong>
            </div>
            <button type="button" className="btn btn-primary" style={{ fontSize: 12, padding: '5px 10px' }} onClick={() => openEditSpecies()}>
              <Plus size={13} /> 新建 DIY 宝可梦
            </button>
          </div>

          {editingSpOpen && (
            <div className="card" style={{ padding: 14, borderColor: 'var(--accent)', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 14 }}>✨ {spDraft.id ? `编辑 DIY 宝可梦：${spDraft.nameCn}` : '新建 DIY 宝可梦'}</strong>
                <button type="button" className="btn" style={{ padding: '2px 8px', fontSize: 11.5 }} onClick={() => setEditingSpOpen(false)}>
                  取消
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 8 }}>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700 }}>英文 ID（小写字母数字）</label>
                  <input className="input" value={spDraft.id || ''} onChange={e => setSpDraft({ ...spDraft, id: e.target.value })} placeholder="例如：leiyi / starcat" />
                </div>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700 }}>中文名 *</label>
                  <input className="input" value={spDraft.nameCn || ''} onChange={e => setSpDraft({ ...spDraft, nameCn: e.target.value })} placeholder="例如：星汐喵" />
                </div>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700 }}>主属性</label>
                  <select
                    className="select"
                    value={spDraft.types?.[0] || 'Normal'}
                    onChange={e => {
                      const t2 = spDraft.types?.[1];
                      setSpDraft({ ...spDraft, types: t2 && t2 !== e.target.value ? [e.target.value, t2] : [e.target.value] });
                    }}
                  >
                    {ALL_TYPES.map(t => (
                      <option key={t} value={t}>
                        {TYPE_CN[t]} ({t})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700 }}>副属性（可选）</label>
                  <select
                    className="select"
                    value={spDraft.types?.[1] || ''}
                    onChange={e => {
                      const t1 = spDraft.types?.[0] || 'Normal';
                      setSpDraft({ ...spDraft, types: e.target.value && e.target.value !== t1 ? [t1, e.target.value] : [t1] });
                    }}
                  >
                    <option value="">无副属性</option>
                    {ALL_TYPES.map(t => (
                      <option key={t} value={t}>
                        {TYPE_CN[t]} ({t})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 6 Base Stats */}
              <div style={{ padding: 10, borderRadius: 'var(--radius-sm)', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>
                  六维种族值（总和 BST：<strong>{spBst}</strong>）
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 6 }}>
                  {(
                    [
                      ['hp', 'HP'],
                      ['atk', '物攻'],
                      ['def', '物防'],
                      ['spa', '特攻'],
                      ['spd', '特防'],
                      ['spe', '速度'],
                    ] as const
                  ).map(([k, lb]) => (
                    <div key={k}>
                      <label style={{ fontSize: 10.5, fontWeight: 700 }}>{lb}</label>
                      <input
                        className="input"
                        type="number"
                        min={10}
                        max={255}
                        style={{ padding: '4px 6px', fontSize: 12 }}
                        value={bs[k]}
                        onChange={e =>
                          setSpDraft({
                            ...spDraft,
                            baseStats: { ...bs, [k]: Number(e.target.value) || 80 },
                          })
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700 }}>特性 ID（逗号分隔，支持官方 319 特性）</label>
                  <input className="input" value={spAbilitiesText} onChange={e => setSpAbilitiesText(e.target.value)} placeholder="torrent, swiftSwim" />
                </div>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700 }}>可学招式 ID（逗号分隔，支持官方 935 招式）</label>
                  <input className="input" value={spLearnsetText} onChange={e => setSpLearnsetText(e.target.value)} placeholder="surf, icebeam, thunderbolt, protect" />
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                {spDraft.spriteDataUrl ? (
                  <img src={spDraft.spriteDataUrl} alt="sprite" style={{ width: 52, height: 52, objectFit: 'contain', borderRadius: 8, border: '1px solid var(--border-color)' }} />
                ) : (
                  <div style={{ width: 52, height: 52, borderRadius: 8, border: '1px dashed var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    ✨
                  </div>
                )}
                <input
                  ref={spSpriteInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={async e => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      const dataUrl = await fileToDataUrl(f);
                      setSpDraft({ ...spDraft, spriteDataUrl: dataUrl });
                    } catch (err: any) {
                      showToast(err?.message || String(err));
                    } finally {
                      e.target.value = '';
                    }
                  }}
                />
                <button type="button" className="btn" style={{ fontSize: 11.5 }} onClick={() => spSpriteInputRef.current?.click()}>
                  <ImagePlus size={13} /> 上传自定义精灵立绘（PNG / WebP / GIF）
                </button>
              </div>

              <div>
                <label style={{ fontSize: 11, fontWeight: 700 }}>图鉴生态介绍</label>
                <textarea className="textarea" rows={2} value={spDraft.flavorCn || ''} onChange={e => setSpDraft({ ...spDraft, flavorCn: e.target.value })} placeholder="描述这只 DIY 宝可梦的外观、习性与传说……" />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn" onClick={() => setEditingSpOpen(false)}>
                  取消
                </button>
                <button type="button" className="btn btn-primary" disabled={busy} onClick={handleSaveSpecies}>
                  {busy ? '保存中...' : '💾 保存 DIY 宝可梦'}
                </button>
              </div>
            </div>
          )}

          {speciesList.length === 0 ? (
            <div className="card" style={{ padding: 24, textAlign: 'center', color: 'var(--text-secondary)', fontSize: 13 }}>
              暂无 DIY 宝可梦，点击上方「新建 DIY 宝可梦」即可打造原创宠、赛尔号或数码宝贝并直接进战斗引擎对战！
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
              {speciesList.map(sp => {
                const total = sp.baseStats.hp + sp.baseStats.atk + sp.baseStats.def + sp.baseStats.spa + sp.baseStats.spd + sp.baseStats.spe;
                return (
                  <div key={sp.id} className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: '1 1 180px' }}>
                        <PokemonSprite speciesId={sp.id} pixel={isPixel} size={42} />
                        <div>
                          <div style={{ fontWeight: 900, fontSize: 14 }}>{sp.nameCn}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {sp.id} · BST {total}
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button type="button" className="btn" style={{ padding: '3px 6px' }} onClick={() => openEditSpecies(sp)}>
                          <Edit3 size={12} />
                        </button>
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '3px 6px', color: 'var(--danger)' }}
                          onClick={async () => {
                            const res = await api.deleteDiySpecies(sp.id);
                            await refreshDiySpriteCache();
                            onRegistryUpdated(res.registry);
                            showToast(`已删除 DIY 宝可梦「${sp.nameCn}」`);
                          }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {sp.types.map(t => (
                        <span key={t} className="type-pill" style={{ background: TYPE_COLORS[t] || '#64748b', fontSize: 10.5 }}>
                          {TYPE_CN[t] || t}
                        </span>
                      ))}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                      HP {sp.baseStats.hp} / 攻 {sp.baseStats.atk} / 防 {sp.baseStats.def} / 特攻 {sp.baseStats.spa} / 特防 {sp.baseStats.spd} / 速 {sp.baseStats.spe}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: BUNDLE IMPORT / EXPORT ==================== */}
      {/* ==================== TAB 3: DIY MOVES ==================== */}
      {subTab === 'moves' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              自创招式会自动同步进 <strong>图鉴招式库 · 世界书 · 回合制实战引擎</strong>（按真实属性/威力/特效生效）
            </div>
            <button
              type="button"
              className="btn btn-primary"
              style={{ fontSize: 12, padding: '5px 10px' }}
              onClick={() => {
                setMoveDraft(makeEmptyMoveDraft());
                setEditingMoveOpen(true);
              }}
            >
              <Plus size={13} /> 新建 DIY 招式
            </button>
          </div>

          {editingMoveOpen && (
            <div className="card" style={{ padding: 14, borderColor: 'var(--accent)', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 13.5 }}>{moveDraft.id ? `编辑招式：${moveDraft.nameCn}` : '新建原创 DIY 招式'}</strong>
                <button type="button" className="btn" style={{ fontSize: 11, padding: '2px 8px' }} onClick={() => setEditingMoveOpen(false)}>取消</button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 8 }}>
                <label style={{ fontSize: 11.5 }}>
                  中文招式名 *
                  <input className="input" value={moveDraft.nameCn || ''} onChange={e => setMoveDraft(d => ({ ...d, nameCn: e.target.value }))} placeholder="如：星穹裂空斩" />
                </label>
                <label style={{ fontSize: 11.5 }}>
                  英文 ID（留空自动生成）
                  <input className="input" value={moveDraft.id || ''} onChange={e => setMoveDraft(d => ({ ...d, id: e.target.value }))} placeholder="如：starlightslash" />
                </label>
                <label style={{ fontSize: 11.5 }}>
                  属性
                  <select className="select" value={moveDraft.type || 'Dragon'} onChange={e => setMoveDraft(d => ({ ...d, type: e.target.value }))}>
                    {ALL_TYPES.map(t => <option key={t} value={t}>{TYPE_CN[t]} ({t})</option>)}
                  </select>
                </label>
                <label style={{ fontSize: 11.5 }}>
                  分类
                  <select className="select" value={moveDraft.category || 'Special'} onChange={e => setMoveDraft(d => ({ ...d, category: e.target.value as any }))}>
                    <option value="Physical">物理</option>
                    <option value="Special">特殊</option>
                    <option value="Status">变化</option>
                  </select>
                </label>
                <label style={{ fontSize: 11.5 }}>
                  威力 (0~250)
                  <input className="input" type="number" min={0} max={250} value={moveDraft.category === 'Status' ? 0 : (moveDraft.basePower ?? 90)} disabled={moveDraft.category === 'Status'} onChange={e => setMoveDraft(d => ({ ...d, basePower: Number(e.target.value) }))} />
                </label>
                <label style={{ fontSize: 11.5 }}>
                  命中率 (0=必中)
                  <input className="input" type="number" min={0} max={100} value={moveDraft.accuracy === true ? 0 : Number(moveDraft.accuracy ?? 100)} onChange={e => { const v = Number(e.target.value); setMoveDraft(d => ({ ...d, accuracy: v <= 0 ? true : v })); }} />
                </label>
                <label style={{ fontSize: 11.5 }}>
                  先制度 (-6~+6)
                  <input className="input" type="number" min={-6} max={6} value={moveDraft.priority ?? 0} onChange={e => setMoveDraft(d => ({ ...d, priority: Number(e.target.value) }))} />
                </label>
                <label style={{ fontSize: 11.5 }}>
                  PP
                  <input className="input" type="number" min={1} max={40} value={moveDraft.pp ?? 15} onChange={e => setMoveDraft(d => ({ ...d, pp: Number(e.target.value) }))} />
                </label>
              </div>
              <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 8 }}>
                <label style={{ fontSize: 11.5 }}>
                  战斗附加特效
                  <select className="select" value={moveDraft.effectType || 'none'} onChange={e => setMoveDraft(d => ({ ...d, effectType: e.target.value as DiyMoveEffectType }))}>
                    {DIY_MOVE_EFFECT_OPTIONS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </select>
                </label>
                <label style={{ fontSize: 11.5 }}>
                  触发概率 (%)
                  <input className="input" type="number" min={1} max={100} value={moveDraft.effectChance ?? 30} onChange={e => setMoveDraft(d => ({ ...d, effectChance: Number(e.target.value) }))} />
                </label>
              </div>
              <label style={{ fontSize: 11.5 }}>
                招式描述（供战斗提示与剧情 AI 参考）
                <textarea className="textarea" rows={2} value={moveDraft.descCn || ''} onChange={e => setMoveDraft(d => ({ ...d, descCn: e.target.value }))} placeholder="描述招式的光影演出与机制效果..." />
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={async () => {
                    if (!moveDraft.nameCn?.trim()) { showToast('请先填写招式中文名'); return; }
                    setBusy(true);
                    try {
                      const res = await api.saveDiyMove(moveDraft);
                      onRegistryUpdated(res.registry);
                      setEditingMoveOpen(false);
                      showToast(`✅ 已保存 DIY 招式「${res.entry.nameCn}」（ID: ${res.entry.id}）`);
                    } catch (err: any) {
                      showToast(`保存失败：${err?.message || err}`);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  保存招式
                </button>
              </div>
            </div>
          )}

          {movesList.length === 0 ? (
            <div className="card" style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
              还没有自创招式，点击右上角「新建 DIY 招式」创建后即可直接给宝可梦或 DIY 角色配置并带入战斗！
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 9 }}>
              {movesList.map(mv => (
                <div key={mv.id} className="card" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 13.5, minWidth: 0, flex: '1 1 140px' }}>{mv.nameCn}</strong>
                    <span className="type-pill" style={{ background: TYPE_COLORS[mv.type] || '#64748b', fontSize: 10.5 }}>
                      {TYPE_CN[mv.type] || mv.type} · {mv.category === 'Physical' ? '物理' : mv.category === 'Special' ? '特殊' : '变化'}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    ID: <code>{mv.id}</code> · 威力 {mv.basePower} · 命中 {mv.accuracy === true ? '必中' : `${mv.accuracy}%`}
                    {mv.priority ? ` · 先制 ${mv.priority > 0 ? `+${mv.priority}` : mv.priority}` : ''}
                  </div>
                  {mv.effectType && mv.effectType !== 'none' && (
                    <div style={{ fontSize: 11, color: 'var(--accent)' }}>
                      特效：{DIY_MOVE_EFFECT_OPTIONS.find(o => o.id === mv.effectType)?.label}（{mv.effectChance ?? 30}%）
                    </div>
                  )}
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.4 }}>{mv.descCn}</div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                    <button type="button" className="btn" style={{ flex: 1, fontSize: 11, padding: '3px 7px' }} onClick={() => { setMoveDraft({ ...mv }); setEditingMoveOpen(true); }}>
                      <Edit3 size={11} /> 编辑
                    </button>
                    <button
                      type="button"
                      className="btn"
                      style={{ fontSize: 11, padding: '3px 7px', color: 'var(--danger)' }}
                      onClick={async () => {
                        const res = await api.deleteDiyMove(mv.id);
                        onRegistryUpdated(res.registry);
                        showToast(`已删除 DIY 招式「${mv.nameCn}」`);
                      }}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 4: DIY ABILITIES ==================== */}
      {subTab === 'abilities' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              自创特性可在 DIY 宝可梦/角色与自定义开局中填选，进入战斗时按设定钩子自动触发！
            </div>
            <button
              type="button"
              className="btn btn-primary"
              style={{ fontSize: 12, padding: '5px 10px' }}
              onClick={() => {
                setAbilityDraft(makeEmptyAbilityDraft());
                setEditingAbilityOpen(true);
              }}
            >
              <Plus size={13} /> 新建 DIY 特性
            </button>
          </div>

          {editingAbilityOpen && (
            <div className="card" style={{ padding: 14, borderColor: 'var(--accent)', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 13.5 }}>{abilityDraft.id ? `编辑特性：${abilityDraft.nameCn}` : '新建原创 DIY 特性'}</strong>
                <button type="button" className="btn" style={{ fontSize: 11, padding: '2px 8px' }} onClick={() => setEditingAbilityOpen(false)}>取消</button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
                <label style={{ fontSize: 11.5 }}>
                  中文特性名 *
                  <input className="input" value={abilityDraft.nameCn || ''} onChange={e => setAbilityDraft(d => ({ ...d, nameCn: e.target.value }))} placeholder="如：星辉共鸣" />
                </label>
                <label style={{ fontSize: 11.5 }}>
                  英文 ID（留空自动生成）
                  <input className="input" value={abilityDraft.id || ''} onChange={e => setAbilityDraft(d => ({ ...d, id: e.target.value }))} placeholder="如：starresonance" />
                </label>
                <label style={{ fontSize: 11.5 }}>
                  战斗触发效果
                  <select
                    className="select"
                    value={abilityDraft.effectType || 'none'}
                    onChange={e => {
                      const eff = e.target.value as DiyAbilityEffectType;
                      const defVal = DIY_ABILITY_EFFECT_OPTIONS.find(o => o.id === eff)?.defaultVal;
                      setAbilityDraft(d => ({ ...d, effectType: eff, effectValue: defVal }));
                    }}
                  >
                    {DIY_ABILITY_EFFECT_OPTIONS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </select>
                </label>
                <label style={{ fontSize: 11.5 }}>
                  数值参数（倍率或比例）
                  <input className="input" type="number" step={0.05} value={abilityDraft.effectValue ?? ''} onChange={e => setAbilityDraft(d => ({ ...d, effectValue: e.target.value ? Number(e.target.value) : undefined }))} placeholder="如 1.2 或 0.15" />
                </label>
              </div>
              <label style={{ fontSize: 11.5 }}>
                特性说明
                <textarea className="textarea" rows={2} value={abilityDraft.descCn || ''} onChange={e => setAbilityDraft(d => ({ ...d, descCn: e.target.value }))} placeholder="简述该特性在剧情与对战中的设定..." />
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={async () => {
                    if (!abilityDraft.nameCn?.trim()) { showToast('请先填写特性中文名'); return; }
                    setBusy(true);
                    try {
                      const res = await api.saveDiyAbility(abilityDraft);
                      onRegistryUpdated(res.registry);
                      setEditingAbilityOpen(false);
                      showToast(`✅ 已保存 DIY 特性「${res.entry.nameCn}」（ID: ${res.entry.id}）`);
                    } catch (err: any) {
                      showToast(`保存失败：${err?.message || err}`);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  保存特性
                </button>
              </div>
            </div>
          )}

          {abilitiesList.length === 0 ? (
            <div className="card" style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
              还没有自创特性，点击右上角「新建 DIY 特性」即可创建。
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 9 }}>
              {abilitiesList.map(ab => (
                <div key={ab.id} className="card" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 13.5, minWidth: 0, flex: '1 1 140px' }}>✨ {ab.nameCn}</strong>
                    <code style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{ab.id}</code>
                  </div>
                  {ab.effectType && ab.effectType !== 'none' && (
                    <div style={{ fontSize: 11, color: 'var(--accent)' }}>
                      实战钩子：{DIY_ABILITY_EFFECT_OPTIONS.find(o => o.id === ab.effectType)?.label}
                      {ab.effectValue !== undefined ? ` (${ab.effectValue})` : ''}
                    </div>
                  )}
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.4 }}>{ab.descCn}</div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                    <button type="button" className="btn" style={{ flex: 1, fontSize: 11, padding: '3px 7px' }} onClick={() => { setAbilityDraft({ ...ab }); setEditingAbilityOpen(true); }}>
                      <Edit3 size={11} /> 编辑
                    </button>
                    <button
                      type="button"
                      className="btn"
                      style={{ fontSize: 11, padding: '3px 7px', color: 'var(--danger)' }}
                      onClick={async () => {
                        const res = await api.deleteDiyAbility(ab.id);
                        onRegistryUpdated(res.registry);
                        showToast(`已删除 DIY 特性「${ab.nameCn}」`);
                      }}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 5: DIY ITEMS ==================== */}
      {subTab === 'items' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              自创道具会自动同步进 <strong>道具检索 · 世界书 · 回合制实战引擎</strong>（宝可梦携带上场即生效！）
            </div>
            <button
              type="button"
              className="btn btn-primary"
              style={{ fontSize: 12, padding: '5px 10px' }}
              onClick={() => {
                setItemDraft(makeEmptyItemDraft());
                setEditingItemOpen(true);
              }}
            >
              <Plus size={13} /> 新建 DIY 道具
            </button>
          </div>

          {editingItemOpen && (
            <div className="card" style={{ padding: 14, borderColor: 'var(--accent)', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 13.5 }}>{itemDraft.id ? `编辑道具：${itemDraft.nameCn}` : '新建原创 DIY 道具'}</strong>
                <button type="button" className="btn" style={{ fontSize: 11, padding: '2px 8px' }} onClick={() => setEditingItemOpen(false)}>取消</button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
                <label style={{ fontSize: 11.5 }}>
                  中文道具名 *
                  <input className="input" value={itemDraft.nameCn || ''} onChange={e => setItemDraft(d => ({ ...d, nameCn: e.target.value }))} placeholder="如：苍穹晶核" />
                </label>
                <label style={{ fontSize: 11.5 }}>
                  英文 ID（留空自动生成）
                  <input className="input" value={itemDraft.id || ''} onChange={e => setItemDraft(d => ({ ...d, id: e.target.value }))} placeholder="如：skycore" />
                </label>
                <label style={{ fontSize: 11.5 }}>
                  分类
                  <select className="select" value={itemDraft.category || 'held'} onChange={e => setItemDraft(d => ({ ...d, category: e.target.value }))}>
                    <option value="held">携带道具</option>
                    <option value="berry">树果</option>
                    <option value="mega">Mega/进化石</option>
                    <option value="key">关键/剧情道具</option>
                  </select>
                </label>
                <label style={{ fontSize: 11.5 }}>
                  参考售价 (₽)
                  <input className="input" type="number" min={0} step={100} value={itemDraft.price ?? 4000} onChange={e => setItemDraft(d => ({ ...d, price: Number(e.target.value) }))} />
                </label>
                <label style={{ fontSize: 11.5 }}>
                  携带战斗效果
                  <select
                    className="select"
                    value={itemDraft.effectType || 'none'}
                    onChange={e => {
                      const eff = e.target.value as DiyItemEffectType;
                      const defVal = DIY_ITEM_EFFECT_OPTIONS.find(o => o.id === eff)?.defaultVal;
                      setItemDraft(d => ({ ...d, effectType: eff, effectValue: defVal }));
                    }}
                  >
                    {DIY_ITEM_EFFECT_OPTIONS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </select>
                </label>
                <label style={{ fontSize: 11.5 }}>
                  数值参数
                  <input className="input" type="number" step={0.05} value={itemDraft.effectValue ?? ''} onChange={e => setItemDraft(d => ({ ...d, effectValue: e.target.value ? Number(e.target.value) : undefined }))} placeholder="如 1.2 或 0.0625" />
                </label>
              </div>
              <label style={{ fontSize: 11.5 }}>
                道具描述
                <textarea className="textarea" rows={2} value={itemDraft.descCn || ''} onChange={e => setItemDraft(d => ({ ...d, descCn: e.target.value }))} placeholder="描述道具来历与效果..." />
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={async () => {
                    if (!itemDraft.nameCn?.trim()) { showToast('请先填写道具中文名'); return; }
                    setBusy(true);
                    try {
                      const res = await api.saveDiyItem(itemDraft);
                      onRegistryUpdated(res.registry);
                      setEditingItemOpen(false);
                      showToast(`✅ 已保存 DIY 道具「${res.entry.nameCn}」（ID: ${res.entry.id}）`);
                    } catch (err: any) {
                      showToast(`保存失败：${err?.message || err}`);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  保存道具
                </button>
              </div>
            </div>
          )}

          {itemsList.length === 0 ? (
            <div className="card" style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
              还没有自创道具，点击右上角「新建 DIY 道具」即可创建。
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 9 }}>
              {itemsList.map(it => (
                <div key={it.id} className="card" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 13.5, minWidth: 0, flex: '1 1 140px' }}>🎒 {it.nameCn}</strong>
                    <span className="tag-badge" style={{ fontSize: 10.5 }}>₽{it.price ?? 0}</span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>ID: <code>{it.id}</code> · 分类：{it.category}</div>
                  {it.effectType && it.effectType !== 'none' && (
                    <div style={{ fontSize: 11, color: 'var(--accent)' }}>
                      实战效果：{DIY_ITEM_EFFECT_OPTIONS.find(o => o.id === it.effectType)?.label}
                      {it.effectValue !== undefined ? ` (${it.effectValue})` : ''}
                    </div>
                  )}
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.4 }}>{it.descCn}</div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                    <button type="button" className="btn" style={{ flex: 1, fontSize: 11, padding: '3px 7px' }} onClick={() => { setItemDraft({ ...it }); setEditingItemOpen(true); }}>
                      <Edit3 size={11} /> 编辑
                    </button>
                    <button
                      type="button"
                      className="btn"
                      style={{ fontSize: 11, padding: '3px 7px', color: 'var(--danger)' }}
                      onClick={async () => {
                        const res = await api.deleteDiyItem(it.id);
                        onRegistryUpdated(res.registry);
                        showToast(`已删除 DIY 道具「${it.nameCn}」`);
                      }}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 6: IMPORT / EXPORT BUNDLE ==================== */}
      {subTab === 'bundle' && (
        <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <strong style={{ fontSize: 14.5 }}>📦 DIY / DLC 分享包导入导出</strong>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                本地注册表存储在 <code>data/diy/registry.json</code>，支持与其他玩家一键分享 DLC 角色与 DIY 宝可梦包。
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                ref={bundleImportRef}
                type="file"
                accept=".json"
                style={{ display: 'none' }}
                onChange={async e => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const parsed = JSON.parse(await file.text());
                    const res = await api.importDiyBundle(parsed);
                    await refreshDiySpriteCache();
                    onRegistryUpdated(res.registry);
                    showToast(
                      `DLC/DIY 包导入成功（新增 角色${res.added.characters} / 宝可梦${res.added.species} / 招式${res.added.moves} / 特性${res.added.abilities} / 道具${res.added.items}）`,
                    );
                  } catch (err: any) {
                    showToast(`导入失败：${err?.message || err}`);
                  } finally {
                    e.target.value = '';
                  }
                }}
              />
              <button type="button" className="btn btn-primary" style={{ fontSize: 12 }} onClick={() => bundleImportRef.current?.click()}>
                <Upload size={13} /> 导入 DLC / DIY JSON
              </button>
              <button
                type="button"
                className="btn"
                style={{ fontSize: 12 }}
                onClick={() =>
                  downloadJson(
                    diyData || { schemaVersion: 2, characters: [], species: [], moves: [], abilities: [], items: [] },
                    'pokemon_diy_dlc_bundle.json',
                  )
                }
              >
                <Download size={13} /> 导出全量注册表
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 }}>
            {[
              ['DLC/DIY角色', diyData?.characters?.length ?? 0],
              ['自创宝可梦', diyData?.species?.length ?? 0],
              ['自创招式', diyData?.moves?.length ?? 0],
              ['自创特性', diyData?.abilities?.length ?? 0],
              ['自创道具', diyData?.items?.length ?? 0],
            ].map(([label, cnt]) => (
              <div key={String(label)} className="card" style={{ padding: 12, textAlign: 'center' }}>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{label}</div>
                <div style={{ fontSize: 22, fontWeight: 900, marginTop: 4 }}>{cnt}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== TAB 5B: WORLDBOOK DLC LORE ENTRIES (7 TEMPLATES) ==================== */}
      {subTab === 'worldbook_dlc' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              按 7 大标准 DLC 模板与推荐排序插入位（Order）新建世界书设定条目（适合扩展<strong>新地区、组织势力、世界机制</strong>或纯文本设定），也可在此统一开关所有已挂载的 DLC / DIY 世界书条目：
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {DLC_WORLDBOOK_TEMPLATES.map(cat => (
                <button
                  key={cat.id}
                  type="button"
                  className="btn"
                  style={{ padding: '4px 10px', fontSize: 11.5 }}
                  title={`推荐插入位 Order：${cat.orderRange}（默认填入 ${cat.recommendedOrder}）`}
                  onClick={() => openCreateWbDlc(cat.id)}
                >
                  <Plus size={12} /> {cat.label} <span style={{ fontSize: 10, opacity: 0.7 }}>Order {cat.recommendedOrder}</span>
                </button>
              ))}
            </div>
          </div>

          {wbCustomEntries.length === 0 ? (
            <div className="card" style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              暂无自定义世界书 DLC 条目。点击上方任意分类模板按钮，或在「角色 / 宝可梦 / 招式 / 特性 / 道具」分页创建扩展内容！
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {wbCustomEntries.map(entry => (
                <div
                  key={entry.id}
                  className="card"
                  style={{
                    padding: '10px 14px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    flexWrap: 'wrap',
                    opacity: entry.effectiveEnabled ? 1 : 0.62,
                  }}
                >
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 13.5 }}>{entry.comment}</strong>
                      <span className="tag-badge" style={{ fontSize: 10.5 }}>Order {entry.order}</span>
                      <span className="tag-badge" style={{ fontSize: 10.5, color: entry.triggerMode === 'constant' ? 'var(--accent)' : 'var(--gold)' }}>
                        {entry.triggerMode === 'constant' ? '🔵 蓝灯常驻' : `⚡ 关键词 (${entry.keys.length})`}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{entry.cleanedChars} 字</span>
                    </div>
                    {entry.keys.length > 0 && (
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                        触发词：{entry.keys.slice(0, 8).join(' / ')}{entry.keys.length > 8 ? ' …' : ''}
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <button
                      type="button"
                      className={`btn ${entry.effectiveEnabled ? 'btn-primary' : ''}`}
                      style={{ fontSize: 11.5, padding: '4px 10px' }}
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await api.updateWorldbookEntry(entry.id, {
                            enabled: !entry.effectiveEnabled,
                            saveId: currentSave?.id,
                          });
                          const freshReg = await api.getDiyRegistry();
                          onRegistryUpdated(freshReg);
                          showToast(`${!entry.effectiveEnabled ? '已启用' : '已禁用'}「${entry.comment}」`);
                        } catch (err: any) {
                          showToast(`操作失败：${err?.message || err}`);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      {entry.effectiveEnabled ? '已启用' : '已禁用'}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      style={{ fontSize: 11.5, padding: '4px 9px' }}
                      onClick={() => openEditWbDlc(entry)}
                    >
                      <Edit3 size={12} /> 编辑
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger"
                      style={{ fontSize: 11.5, padding: '4px 9px' }}
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await api.deleteOrRevertWorldbookEntry(entry.id, currentSave?.id);
                          const freshReg = await api.getDiyRegistry();
                          onRegistryUpdated(freshReg);
                          showToast(`已删除「${entry.comment}」`);
                        } catch (err: any) {
                          showToast(`删除失败：${err?.message || err}`);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      <Trash2 size={12} /> 删除
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Worldbook DLC Entry Create / Edit Modal */}
      {wbDlcModalOpen && (
        <div className="modal-backdrop" style={{ zIndex: 1100 }} onClick={() => setWbDlcModalOpen(false)}>
          <form
            className="modal-panel"
            style={{ width: 'min(640px, 94vw)', display: 'flex', flexDirection: 'column', gap: 12 }}
            onClick={e => e.stopPropagation()}
            onSubmit={handleSaveWbDlc}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 15 }}>{wbEditingEntryId ? '✏️ 编辑 DLC 世界书条目' : '🧩 新增 DLC 世界书条目'}</strong>
              <button type="button" className="btn" style={{ padding: '4px 9px', fontSize: 12 }} onClick={() => setWbDlcModalOpen(false)}>
                关闭
              </button>
            </div>
            {!wbEditingEntryId && (
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                {DLC_WORLDBOOK_TEMPLATES.map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    className={`btn ${wbCatId === cat.id ? 'btn-primary' : ''}`}
                    style={{ padding: '3px 8px', fontSize: 11.5 }}
                    onClick={() => {
                      setWbCatId(cat.id);
                      setWbComment(prev => `${cat.prefix} ${prev.replace(/^【DLC[^】]+】\s*/, '')}`);
                      setWbOrder(cat.recommendedOrder);
                      setWbConstant(cat.defaultConstant);
                      if (!wbContent.trim() || DLC_WORLDBOOK_TEMPLATES.some(c => c.template.trim() === wbContent.trim())) {
                        setWbContent(cat.template);
                      }
                      if (!wbKeys.trim() || DLC_WORLDBOOK_TEMPLATES.some(c => c.sampleKeys === wbKeys.trim())) {
                        setWbKeys(cat.sampleKeys);
                      }
                    }}
                  >
                    {cat.label} ({cat.orderRange})
                  </button>
                ))}
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 130px', gap: 10 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>条目标题 *</label>
                <input
                  className="input"
                  value={wbComment}
                  onChange={e => setWbComment(e.target.value)}
                  placeholder="例如：【DLC地区】橘子群岛 / 【DLC角色】小黄"
                  required
                />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>插入位 Order</label>
                <input
                  className="input"
                  type="number"
                  min={1}
                  max={999}
                  value={wbOrder}
                  onChange={e => setWbOrder(Number(e.target.value) || 150)}
                />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, alignItems: 'end' }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>触发关键词（逗号分隔）</label>
                <input
                  className="input"
                  value={wbKeys}
                  onChange={e => setWbKeys(e.target.value)}
                  placeholder="例如：橘子群岛, 夏干岛, 南十字星"
                />
              </div>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, paddingBottom: 8 }}>
                <input type="checkbox" checked={wbConstant} onChange={e => setWbConstant(e.target.checked)} />
                🔵 蓝灯常驻
              </label>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>条目设定正文 *</label>
              <textarea
                className="textarea"
                rows={9}
                value={wbContent}
                onChange={e => setWbContent(e.target.value)}
                required
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn" onClick={() => setWbDlcModalOpen(false)}>
                取消
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                <Save size={14} /> 保存 DLC 条目
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
