import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Backpack,
  BookMarked,
  Check,
  Download,
  Edit3,
  Heart,
  PackagePlus,
  Plus,
  RotateCcw,
  Save,
  ScrollText,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import {
  AURA_HOOK_CATALOG,
  BAG_ITEM_CATALOG,
  BUILTIN_AURAS,
  NATURES_CN,
  TYPE_CN,
} from '@shared/constants';
import type {
  AuraHook,
  AuraHookType,
  AuraMode,
  AuraRank,
  AuraSpec,
  BattleStatKey,
  BossKind,
  CustomRuleEntry,
  PartnerTier,
  PokedexAbility,
  PokedexItem,
  PokedexMove,
  PokedexSpecies,
  PokemonInstance,
  StatKey,
} from '@shared/types';
import { api } from '../api';
import { useAppStore } from '../store';
import { PokemonSprite } from './PokemonSprite';
import { ItemIcon } from './ItemIcon';

type CheatTab = 'pokemon' | 'trainer' | 'rules';

type ItemPreset = {
  key: string;
  nameCn: string;
  category: 'ball' | 'medicine' | 'status' | 'key' | 'shop_item' | 'stone' | 'berry' | 'tm';
  descCn: string;
  iconItemId?: string;
};

const STAT_KEYS: StatKey[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const STAT_LABELS: Record<StatKey, string> = {
  hp: 'HP',
  atk: '物攻',
  def: '物防',
  spa: '特攻',
  spd: '特防',
  spe: '速度',
};
const BATTLE_STAT_KEYS: BattleStatKey[] = ['atk', 'def', 'spa', 'spd', 'spe'];
const ALL_TERA_TYPES = Object.keys(TYPE_CN);

const STATUS_OPTIONS: { value: '' | 'par' | 'brn' | 'psn' | 'tox' | 'slp' | 'frz'; label: string }[] = [
  { value: '', label: '正常' },
  { value: 'par', label: '麻痹' },
  { value: 'brn', label: '灼伤' },
  { value: 'psn', label: '中毒' },
  { value: 'tox', label: '剧毒' },
  { value: 'slp', label: '睡眠' },
  { value: 'frz', label: '冰冻' },
];

const PARTNER_TIER_OPTIONS: { value: PartnerTier; label: string }[] = [
  { value: 'none', label: '普通 (无加成)' },
  { value: 'iv31', label: '6V 潜力' },
  { value: 'elite', label: '精英搭档' },
  { value: 'gym', label: '道馆主级' },
  { value: 'e4', label: '四天王级' },
  { value: 'champion', label: '冠军级' },
];

const BOSS_KIND_OPTIONS: { value: BossKind; label: string }[] = [
  { value: 'none', label: '普通' },
  { value: 'alpha', label: '头目 (HP×2)' },
  { value: 'totem', label: '霸主 (HP×2)' },
  { value: 'legendary', label: '传说神兽 (HP×2)' },
];

const RULE_PRESETS: { title: string; content: string }[] = [
  {
    title: '波导与超能力共鸣',
    content: '主角天生拥有顶尖波导之力与超能力感应，能直接听懂所有宝可梦的心声，并在危机时刻稳定发动精神护盾保护同伴。',
  },
  {
    title: '友善野生收服',
    content: '野外遇到的宝可梦大多对主角抱有强烈好感与信任，战斗削弱或友好沟通后更愿意主动跟随主角同行。',
  },
  {
    title: '自由挑战无视限制',
    content: '主角不受常规道馆顺序、地区通行证或联盟资历限制，随时可向任意馆主、天王、冠军或传说舞台发起挑战。',
  },
  {
    title: '轻松甜蜜旅途',
    content: '整体剧情氛围轻松温暖且充满冒险趣味，同伴之间羁绊深厚，避免无意义的恶趣味或憋屈刁难。',
  },
];

const BALL_OPTIONS = Object.entries(BAG_ITEM_CATALOG)
  .filter(([, info]) => info.category === 'ball')
  .map(([id, info]) => ({ id, nameCn: info.nameCn, desc: info.desc || '' }));

function cloneMon(mon: PokemonInstance): PokemonInstance {
  return {
    ...mon,
    ivs: { ...(mon.ivs || { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }) },
    evs: { ...(mon.evs || { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }) },
    moves: [...(mon.moves || [])],
    learnedMoves: [...(mon.learnedMoves || mon.moves || [])],
    partnerFocus: [...(mon.partnerFocus || [])],
  };
}

function makeEmptyCustomAura(ownerName: string): AuraSpec {
  return {
    id: 'custom_cheat_aura',
    ownerName,
    rank: 'A',
    title: '玩家自定义气场',
    description: '由作弊器赋予的专属气场，在所有战斗中生效。',
    statMultipliers: { atk: 1.15, def: 1.15, spa: 1.15, spd: 1.15, spe: 1.15 },
    hooks: [{ type: 'damage_multiplier_all', label: '常驻全招式增伤', value: 1.15 }],
  };
}

function resolveItemLabel(key: string, presets: ItemPreset[]): { nameCn: string; iconItemId: string; desc: string } {
  const fromCatalog = BAG_ITEM_CATALOG[key];
  if (fromCatalog) {
    return { nameCn: fromCatalog.nameCn, iconItemId: key, desc: fromCatalog.desc || '' };
  }
  const hit = presets.find(p => p.key === key);
  if (hit) {
    return { nameCn: hit.nameCn, iconItemId: hit.iconItemId || hit.key, desc: hit.descCn || '' };
  }
  return { nameCn: key, iconItemId: key, desc: '' };
}

interface CheatEngineModalProps {
  onClose: () => void;
}

export const CheatEngineModal: React.FC<CheatEngineModalProps> = ({ onClose }) => {
  const { currentSave, setCurrentSave, showToast } = useAppStore();
  const [activeTab, setActiveTab] = useState<CheatTab>('pokemon');
  const [busy, setBusy] = useState(false);

  // ---------------- Shared item presets (loaded from server) ----------------
  const [itemPresets, setItemPresets] = useState<ItemPreset[]>([]);
  useEffect(() => {
    api
      .getCheatItemPresets()
      .then(res => setItemPresets(res.items || []))
      .catch(() => {});
  }, []);

  // ---------------- Tab 1: Pokemon Editor state ----------------
  const [monLoc, setMonLoc] = useState<'party' | 'box'>('party');
  const [monSearch, setMonSearch] = useState('');
  const [selectedUid, setSelectedUid] = useState<string>('');
  const [monDraft, setMonDraft] = useState<PokemonInstance | null>(null);

  // Live search states inside Pokemon Editor
  const [speciesQuery, setSpeciesQuery] = useState('');
  const [speciesResults, setSpeciesResults] = useState<PokedexSpecies[]>([]);
  const [abilityQuery, setAbilityQuery] = useState('');
  const [abilityResults, setAbilityResults] = useState<PokedexAbility[]>([]);
  const [itemQuery, setItemQuery] = useState('');
  const [itemResults, setItemResults] = useState<PokedexItem[]>([]);
  const [moveQuery, setMoveQuery] = useState('');
  const [moveResults, setMoveResults] = useState<PokedexMove[]>([]);
  const [moveNameCache, setMoveNameCache] = useState<Record<string, string>>({});

  const monList = currentSave ? (monLoc === 'box' ? currentSave.state.box : currentSave.state.party) : [];
  const filteredMonList = useMemo(() => {
    const kw = monSearch.trim().toLowerCase();
    if (!kw) return monList;
    return monList.filter(
      m =>
        (m.nameCn || '').toLowerCase().includes(kw) ||
        (m.nickname || '').toLowerCase().includes(kw) ||
        (m.speciesId || '').toLowerCase().includes(kw),
    );
  }, [monList, monSearch]);

  const clearPokemonSubSearch = () => {
    setSpeciesQuery('');
    setSpeciesResults([]);
    setAbilityQuery('');
    setAbilityResults([]);
    setItemQuery('');
    setItemResults([]);
    setMoveQuery('');
    setMoveResults([]);
  };

  const handleBackToPicker = () => {
    setSelectedUid('');
    setMonDraft(null);
    clearPokemonSubSearch();
  };

  useEffect(() => {
    setSelectedUid('');
    setMonDraft(null);
    clearPokemonSubSearch();
  }, [currentSave?.id]);

  useEffect(() => {
    if (!currentSave || !selectedUid) return;
    const list = monLoc === 'box' ? currentSave.state.box : currentSave.state.party;
    const existing = list.find(m => m.uid === selectedUid);
    if (!existing) {
      setSelectedUid('');
      setMonDraft(null);
      return;
    }
    setMonDraft(cloneMon(existing));
  }, [currentSave?.id, monLoc, selectedUid]);

  // Keep move Chinese names populated for currently selected mon
  useEffect(() => {
    if (!currentSave || !selectedUid) return;
    api
      .getPokemonMoves(currentSave.id, selectedUid)
      .then(res => {
        const map: Record<string, string> = {};
        for (const m of [...(res.activeMoves || []), ...(res.learnedMoves || [])]) {
          if (m?.id && m?.nameCn) map[m.id] = m.nameCn;
        }
        if (Object.keys(map).length > 0) {
          setMoveNameCache(prev => ({ ...prev, ...map }));
        }
      })
      .catch(() => {});
  }, [currentSave?.id, selectedUid]);

  useEffect(() => {
    const q = speciesQuery.trim();
    if (!q) {
      setSpeciesResults([]);
      return;
    }
    const t = window.setTimeout(() => {
      api
        .searchPokedex({ q, limit: 12 })
        .then(res => setSpeciesResults(res.items || []))
        .catch(() => {});
    }, 180);
    return () => window.clearTimeout(t);
  }, [speciesQuery]);

  useEffect(() => {
    const q = abilityQuery.trim();
    if (!q) {
      setAbilityResults([]);
      return;
    }
    const t = window.setTimeout(() => {
      api
        .searchAbilities(q, 15)
        .then(res => setAbilityResults(res.items || []))
        .catch(() => {});
    }, 180);
    return () => window.clearTimeout(t);
  }, [abilityQuery]);

  useEffect(() => {
    const q = itemQuery.trim();
    if (!q) {
      setItemResults([]);
      return;
    }
    const t = window.setTimeout(() => {
      api
        .searchItems(q, 15)
        .then(res => setItemResults(res.items || []))
        .catch(() => {});
    }, 180);
    return () => window.clearTimeout(t);
  }, [itemQuery]);

  useEffect(() => {
    const q = moveQuery.trim();
    if (!q) {
      setMoveResults([]);
      return;
    }
    const t = window.setTimeout(() => {
      api
        .searchMoves(q, 20)
        .then(res => {
          const items = res.items || [];
          setMoveResults(items);
          setMoveNameCache(prev => {
            const next = { ...prev };
            for (const m of items) next[m.id] = m.nameCn;
            return next;
          });
        })
        .catch(() => {});
    }, 180);
    return () => window.clearTimeout(t);
  }, [moveQuery]);

  const handleSavePokemon = async () => {
    if (!currentSave || !monDraft) return;
    setBusy(true);
    try {
      const res = await api.cheatUpdatePokemon(currentSave.id, {
        uid: monDraft.uid,
        location: monLoc,
        action: 'update',
        patch: monDraft,
      });
      setCurrentSave(res.save);
      if (res.pokemon) setMonDraft(cloneMon(res.pokemon));
      showToast(`已保存 ${monDraft.nickname || monDraft.nameCn} 的全部修改！`);
    } catch (err: any) {
      showToast(`保存失败：${err?.message || err}`);
    } finally {
      setBusy(false);
    }
  };

  const handlePokemonAction = async (action: 'full_heal' | 'move' | 'delete') => {
    if (!currentSave || !monDraft) return;
    if (action === 'delete' && !window.confirm(`确定要放生删除「${monDraft.nickname || monDraft.nameCn}」吗？此操作无法撤销。`)) {
      return;
    }
    setBusy(true);
    try {
      const res = await api.cheatUpdatePokemon(currentSave.id, {
        uid: monDraft.uid,
        location: monLoc,
        action,
      });
      setCurrentSave(res.save);
      if (action === 'full_heal' && res.pokemon) {
        setMonDraft(cloneMon(res.pokemon));
        showToast(`💚 已将 ${monDraft.nickname || monDraft.nameCn} 回满 HP 并清除异常！`);
      } else if (action === 'move') {
        const nextLoc = monLoc === 'party' ? 'box' : 'party';
        setMonLoc(nextLoc);
        setSelectedUid(monDraft.uid);
        showToast(nextLoc === 'box' ? '📦 已移入电脑盒子' : '⚔️ 已调入当前队伍');
      } else {
        setSelectedUid('');
        setMonDraft(null);
        clearPokemonSubSearch();
        showToast('已删除该宝可梦');
      }
    } catch (err: any) {
      showToast(`操作失败：${err?.message || err}`);
    } finally {
      setBusy(false);
    }
  };

  // ---------------- Tab 2: Trainer Editor state ----------------
  const [moneyDraft, setMoneyDraft] = useState(0);
  const [vitDraft, setVitDraft] = useState(3);
  const [maxVitDraft, setMaxVitDraft] = useState(3);
  const [auraModeDraft, setAuraModeDraft] = useState<AuraMode>('ai_auto');
  const [builtinAuraId, setBuiltinAuraId] = useState<string>(BUILTIN_AURAS[0]?.id || '');
  const [customAuraDraft, setCustomAuraDraft] = useState<AuraSpec>(() => makeEmptyCustomAura('训练家'));
  const [bagFilter, setBagFilter] = useState('');
  const [addCat, setAddCat] = useState<'all' | 'ball' | 'medicine' | 'key' | 'stone' | 'berry' | 'tm' | 'custom'>('all');
  const [addQuery, setAddQuery] = useState('');
  const [addQty, setAddQty] = useState(10);
  const [customItemName, setCustomItemName] = useState('');

  useEffect(() => {
    if (!currentSave) return;
    const tr = currentSave.state.trainer;
    setMoneyDraft(tr.money ?? 0);
    setVitDraft(tr.vitality ?? 3);
    setMaxVitDraft(tr.maxVitality ?? 3);
    const mode: AuraMode = tr.auraMode || (tr.customAura ? 'custom' : tr.auraId ? 'preset' : 'ai_auto');
    setAuraModeDraft(mode);
    setBuiltinAuraId(
      BUILTIN_AURAS.some(a => a.id === tr.auraId) ? tr.auraId : BUILTIN_AURAS[0]?.id || '',
    );
    setCustomAuraDraft(
      tr.customAura
        ? {
            ...tr.customAura,
            statMultipliers: { ...(tr.customAura.statMultipliers || {}) },
            hooks: [...(tr.customAura.hooks || [])],
          }
        : makeEmptyCustomAura(tr.name || '训练家'),
    );
  }, [currentSave?.id, currentSave?.updatedAt]);

  const handleSaveTrainerCore = async () => {
    if (!currentSave) return;
    setBusy(true);
    try {
      const payload: Record<string, unknown> = {
        money: moneyDraft,
        vitality: vitDraft,
        maxVitality: maxVitDraft,
        auraMode: auraModeDraft,
      };
      if (auraModeDraft === 'preset') {
        payload.auraId = builtinAuraId;
      } else if (auraModeDraft === 'custom') {
        payload.customAura = customAuraDraft;
      }
      const res = await api.cheatUpdateTrainer(currentSave.id, payload);
      setCurrentSave(res.save);
      showToast('已保存训练家金钱、活力与气场设置！');
    } catch (err: any) {
      showToast(`保存失败：${err?.message || err}`);
    } finally {
      setBusy(false);
    }
  };

  const handleBagMutate = async (itemKey: string, nextQty: number) => {
    if (!currentSave) return;
    setBusy(true);
    try {
      const res = await api.cheatUpdateTrainer(currentSave.id, {
        bagPatch: { [itemKey]: Math.max(0, Math.round(nextQty)) },
      });
      setCurrentSave(res.save);
    } catch (err: any) {
      showToast(`道具修改失败：${err?.message || err}`);
    } finally {
      setBusy(false);
    }
  };

  const handleBagAdd = async (itemKey: string, delta: number, label?: string) => {
    if (!currentSave || !itemKey.trim() || !delta) return;
    setBusy(true);
    try {
      const res = await api.cheatUpdateTrainer(currentSave.id, {
        bagAdd: { itemKey: itemKey.trim(), delta: Math.round(delta) },
      });
      setCurrentSave(res.save);
      showToast(`背包已${delta > 0 ? '新增' : '减少'} ${label || itemKey} ×${Math.abs(delta)}`);
    } catch (err: any) {
      showToast(`道具添加失败：${err?.message || err}`);
    } finally {
      setBusy(false);
    }
  };

  const bagEntries = useMemo(() => {
    if (!currentSave) return [];
    const kw = bagFilter.trim().toLowerCase();
    return Object.entries(currentSave.state.bag || {})
      .filter(([, qty]) => qty > 0)
      .map(([key, qty]) => {
        const meta = resolveItemLabel(key, itemPresets);
        return { key, qty, ...meta };
      })
      .filter(it => !kw || it.nameCn.toLowerCase().includes(kw) || it.key.toLowerCase().includes(kw))
      .sort((a, b) => a.nameCn.localeCompare(b.nameCn, 'zh-CN'));
  }, [currentSave?.state.bag, bagFilter, itemPresets]);

  const filteredPresetItems = useMemo(() => {
    const kw = addQuery.trim().toLowerCase();
    return itemPresets.filter(it => {
      if (addCat === 'medicine' && it.category !== 'medicine' && it.category !== 'status') return false;
      if (addCat === 'stone' && it.category !== 'stone' && it.category !== 'shop_item') return false;
      if (addCat !== 'all' && addCat !== 'custom' && addCat !== 'medicine' && addCat !== 'stone' && it.category !== addCat) {
        return false;
      }
      if (!kw) return true;
      return (
        it.nameCn.toLowerCase().includes(kw) ||
        it.key.toLowerCase().includes(kw) ||
        it.descCn.toLowerCase().includes(kw)
      );
    });
  }, [itemPresets, addCat, addQuery]);

  // ---------------- Tab 3: Custom Rules Editor state (with persistent global library & localStorage mirror) ----------------
  const RULE_DRAFT_STORAGE_KEY = 'pokemon_rpg_cheat_rule_draft_v1';
  const [newRuleTitle, setNewRuleTitle] = useState(() => {
    try {
      const raw = window.localStorage.getItem(RULE_DRAFT_STORAGE_KEY);
      return raw ? JSON.parse(raw).title || '' : '';
    } catch {
      return '';
    }
  });
  const [newRuleContent, setNewRuleContent] = useState(() => {
    try {
      const raw = window.localStorage.getItem(RULE_DRAFT_STORAGE_KEY);
      return raw ? JSON.parse(raw).content || '' : '';
    } catch {
      return '';
    }
  });
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [editRuleTitle, setEditRuleTitle] = useState('');
  const [editRuleContent, setEditRuleContent] = useState('');
  const [rulesLibrary, setRulesLibrary] = useState<CustomRuleEntry[]>([]);
  const [lastSavedRuleAt, setLastSavedRuleAt] = useState<string | null>(null);
  const ruleImportFileRef = React.useRef<HTMLInputElement>(null);

  const rules: CustomRuleEntry[] = currentSave?.customRules || [];

  // Auto-persist unfinished draft in localStorage so closing modal or refreshing never loses typing
  useEffect(() => {
    try {
      if (newRuleTitle.trim() || newRuleContent.trim()) {
        window.localStorage.setItem(
          RULE_DRAFT_STORAGE_KEY,
          JSON.stringify({ title: newRuleTitle, content: newRuleContent }),
        );
      } else {
        window.localStorage.removeItem(RULE_DRAFT_STORAGE_KEY);
      }
    } catch {
      // ignore quota errors
    }
  }, [newRuleTitle, newRuleContent]);

  // Load persistent global custom rules library whenever modal opens
  useEffect(() => {
    api
      .getCustomRulesLibrary()
      .then(res => {
        if (Array.isArray(res.rules)) setRulesLibrary(res.rules);
      })
      .catch(() => {});
  }, [currentSave?.id]);

  // Read local browser mirror backup for current save (extra safety net across updates/syncs)
  const mirroredRulesForSave: CustomRuleEntry[] = useMemo(() => {
    if (!currentSave?.id) return [];
    try {
      const raw = window.localStorage.getItem(`pokemon_rpg_rules_mirror_${currentSave.id}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [currentSave?.id, rules.length, lastSavedRuleAt]);

  const writeMirrorBackup = (saveId: string, nextRules: CustomRuleEntry[]) => {
    try {
      window.localStorage.setItem(`pokemon_rpg_rules_mirror_${saveId}`, JSON.stringify(nextRules));
      window.localStorage.setItem('pokemon_rpg_rules_mirror_global', JSON.stringify(nextRules));
    } catch {
      // ignore storage errors
    }
  };

  const persistRules = async (nextRules: CustomRuleEntry[], msg?: string, syncToLibrary = true) => {
    if (!currentSave) return;
    setBusy(true);
    try {
      const res = await api.cheatSaveRules(currentSave.id, nextRules, syncToLibrary);
      setCurrentSave(res.save);
      writeMirrorBackup(currentSave.id, res.rules || nextRules);
      if (Array.isArray(res.library)) {
        setRulesLibrary(res.library);
      }
      setLastSavedRuleAt(new Date().toLocaleTimeString());
      if (msg) showToast(msg);
    } catch (err: any) {
      showToast(`规则保存失败：${err?.message || err}`);
    } finally {
      setBusy(false);
    }
  };

  const handleAddRule = async () => {
    const content = newRuleContent.trim();
    const title = newRuleTitle.trim() || '自定义规则';
    if (!content) {
      showToast('请先填写规则内容！');
      return;
    }
    const entry: CustomRuleEntry = {
      id: `rule_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      content,
      enabled: true,
      updatedAt: new Date().toISOString(),
    };
    setNewRuleTitle('');
    setNewRuleContent('');
    await persistRules([...rules, entry], `已添加并永久保存规则「${title}」（已同步备份至全局规则库）`, true);
  };

  /** Unified explicit Save button: commits any in-progress edit or draft + persists to both current save & global library */
  const handleSaveAllRulesNow = async () => {
    if (!currentSave) return;
    let nextList = [...rules];
    if (editingRuleId) {
      nextList = nextList.map(x =>
        x.id === editingRuleId
          ? {
              ...x,
              title: editRuleTitle.trim() || '自定义规则',
              content: editRuleContent.trim() || x.content,
              updatedAt: new Date().toISOString(),
            }
          : x,
      );
      setEditingRuleId(null);
    }
    if (newRuleContent.trim()) {
      const draftEntry: CustomRuleEntry = {
        id: `rule_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        title: newRuleTitle.trim() || '自定义规则',
        content: newRuleContent.trim(),
        enabled: true,
        updatedAt: new Date().toISOString(),
      };
      nextList.push(draftEntry);
      setNewRuleTitle('');
      setNewRuleContent('');
    }
    await persistRules(
      nextList,
      `✅ 已永久保存 ${nextList.length} 条规则至当前存档与全局规则库（版本更新与双端同步均不会丢失）！`,
      true,
    );
  };

  const handleImportRulesIntoSave = async (incoming: CustomRuleEntry[], sourceLabel: string) => {
    if (!currentSave || incoming.length === 0) return;
    const merged = [...rules];
    let added = 0;
    for (const r of incoming) {
      if (!r?.content?.trim()) continue;
      const dup = merged.some(
        x => x.id === r.id || (x.title.trim() === r.title.trim() && x.content.trim() === r.content.trim()),
      );
      if (!dup) {
        merged.push({
          ...r,
          id: r.id || `rule_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          enabled: r.enabled !== false,
          updatedAt: r.updatedAt || new Date().toISOString(),
        });
        added++;
      }
    }
    if (added === 0) {
      showToast('当前存档已包含全部所选规则，无需重复导入。');
      return;
    }
    await persistRules(merged, `已从${sourceLabel}恢复/导入 ${added} 条规则到当前存档！`, true);
  };

  const handleExportRulesJson = () => {
    const payload = {
      format: 'pokemon-rpg-custom-rules-v1',
      exportedAt: new Date().toISOString(),
      saveRules: rules,
      libraryRules: rulesLibrary,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pokemon-rpg-rules-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('已导出自定义规则备份 JSON！');
  };

  if (!currentSave) return null;

  const evTotal = monDraft
    ? STAT_KEYS.reduce((sum, k) => sum + (Number(monDraft.evs[k]) || 0), 0)
    : 0;
  const activeBuiltinAura = BUILTIN_AURAS.find(a => a.id === builtinAuraId);

  return (
    <div className="modal-backdrop" style={{ zIndex: 1120 }} onClick={onClose}>
      <div
        className="card"
        onClick={e => e.stopPropagation()}
        style={{
          width: 'min(980px, 96vw)',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          borderColor: 'var(--gold)',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '12px 16px',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
            background: 'var(--bg-subtle)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <Wrench size={18} color="var(--gold)" />
            <strong style={{ fontSize: 15, color: 'var(--gold)' }}>作弊器</strong>
            <span className="tag-badge" style={{ fontSize: 11 }}>{currentSave.name}</span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className={`btn ${activeTab === 'pokemon' ? 'btn-primary' : ''}`}
              style={{ padding: '5px 11px', fontSize: 12 }}
              onClick={() => setActiveTab('pokemon')}
            >
              <Sparkles size={13} /> 宝可梦修改器
            </button>
            <button
              type="button"
              className={`btn ${activeTab === 'trainer' ? 'btn-primary' : ''}`}
              style={{ padding: '5px 11px', fontSize: 12 }}
              onClick={() => setActiveTab('trainer')}
            >
              <Backpack size={13} /> 训练家修改器
            </button>
            <button
              type="button"
              className={`btn ${activeTab === 'rules' ? 'btn-gold' : ''}`}
              style={{ padding: '5px 11px', fontSize: 12 }}
              onClick={() => setActiveTab('rules')}
            >
              <ScrollText size={13} /> 规则修改器 ({rules.filter(r => r.enabled).length})
            </button>
            <button type="button" className="btn" style={{ padding: '5px 8px' }} onClick={onClose}>
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Scrollable Body (block wrapper avoids mobile WebView flex-shrink collapsing child strips) */}
        <div style={{ padding: 14, overflowY: 'auto', flex: 1, minHeight: 0 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* ================= TAB 1: POKEMON EDITOR ================= */}
          {activeTab === 'pokemon' && (
            <>
              {!monDraft ? (
                /* Step 1: Pokémon Picker View */
                <>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className={`btn ${monLoc === 'party' ? 'btn-primary' : ''}`}
                      style={{ padding: '5px 11px', fontSize: 12 }}
                      onClick={() => {
                        setMonLoc('party');
                        setMonSearch('');
                      }}
                    >
                      当前队伍 ({currentSave.state.party.length}/6)
                    </button>
                    <button
                      type="button"
                      className={`btn ${monLoc === 'box' ? 'btn-primary' : ''}`}
                      style={{ padding: '5px 11px', fontSize: 12 }}
                      onClick={() => {
                        setMonLoc('box');
                        setMonSearch('');
                      }}
                    >
                      电脑盒子 ({currentSave.state.box.length})
                    </button>
                  </div>

                  {monList.length > 6 && (
                    <div style={{ position: 'relative' }}>
                      <Search size={13} style={{ position: 'absolute', left: 9, top: 10, opacity: 0.6 }} />
                      <input
                        className="input"
                        style={{ paddingLeft: 28, fontSize: 12 }}
                        placeholder="搜索昵称 / 种族名筛选宝可梦..."
                        value={monSearch}
                        onChange={e => setMonSearch(e.target.value)}
                      />
                    </div>
                  )}

                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    点击任意宝可梦进入修改页面；如需新增任意宝可梦请前往「图鉴」详情页直接编入队伍。
                  </div>

                  {filteredMonList.length === 0 ? (
                    <div className="card" style={{ padding: 22, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                      {monList.length === 0
                        ? monLoc === 'box'
                          ? '电脑盒子暂时为空。'
                          : '队伍暂无宝可梦。'
                        : '没有匹配的宝可梦。'}
                    </div>
                  ) : (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                        gap: 8,
                      }}
                    >
                      {filteredMonList.map((m, idx) => {
                        const ballName = BAG_ITEM_CATALOG[m.ballId || 'pokeball']?.nameCn || m.ballId || '精灵球';
                        return (
                          <button
                            key={m.uid}
                            type="button"
                            className="card"
                            onClick={() => {
                              clearPokemonSubSearch();
                              setSelectedUid(m.uid);
                              setMonDraft(cloneMon(m));
                            }}
                            style={{
                              width: '100%',
                              padding: '10px 12px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 10,
                              textAlign: 'left',
                              cursor: 'pointer',
                              background: 'var(--bg-subtle)',
                              color: 'var(--text-primary)',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0, flex: 1 }}>
                              <span
                                className="tag-badge"
                                style={{ fontSize: 10.5, padding: '2px 5px', flexShrink: 0 }}
                              >
                                #{idx + 1}
                              </span>
                              <PokemonSprite
                                speciesId={m.speciesId}
                                num={m.speciesNum}
                                shiny={m.shiny}
                                pixel
                                size={44}
                                disableUserScale
                              />
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0, flex: 1 }}>
                                <div
                                  style={{
                                    fontSize: 13.5,
                                    fontWeight: 800,
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {m.nickname ? `${m.nickname}（${m.nameCn}）` : m.nameCn}
                                  {m.shiny ? ' ✨' : ''}
                                </div>
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    flexWrap: 'wrap',
                                    fontSize: 11.5,
                                    color: 'var(--text-secondary)',
                                  }}
                                >
                                  <span>Lv.{m.level}</span>
                                  <span>
                                    HP {m.currentHp ?? m.maxHp ?? '?'}/{m.maxHp ?? '?'}
                                  </span>
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                    <ItemIcon itemId={m.ballId || 'pokeball'} size={15} />
                                    {ballName}
                                  </span>
                                </div>
                              </div>
                            </div>
                            <span
                              style={{
                                fontSize: 12,
                                fontWeight: 700,
                                color: 'var(--accent)',
                                flexShrink: 0,
                              }}
                            >
                              编辑 →
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                /* Step 2: Pokémon Editor View */
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '5px 11px', fontSize: 12 }}
                      onClick={handleBackToPicker}
                    >
                      <ArrowLeft size={13} /> 返回选择宝可梦
                    </button>
                    <span className="tag-badge" style={{ fontSize: 11 }}>
                      当前位置：{monLoc === 'party' ? '当前队伍' : '电脑盒子'}
                    </span>
                  </div>

                  {/* Quick Action Toolbar */}
                  <div
                    className="card"
                    style={{
                      padding: '8px 12px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      flexWrap: 'wrap',
                      background: 'var(--bg-subtle)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <PokemonSprite
                        speciesId={monDraft.speciesId}
                        num={monDraft.speciesNum}
                        shiny={monDraft.shiny}
                        pixel
                        size={42}
                        disableUserScale
                      />
                      <div>
                        <strong style={{ fontSize: 14 }}>
                          {monDraft.nickname ? `${monDraft.nickname}（${monDraft.nameCn}）` : monDraft.nameCn}
                          {monDraft.shiny ? ' ✨' : ''}
                        </strong>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          Lv.{monDraft.level} · HP {monDraft.currentHp ?? monDraft.maxHp ?? '?'}/{monDraft.maxHp ?? '?'} · 球种：
                          {BAG_ITEM_CATALOG[monDraft.ballId || 'pokeball']?.nameCn || monDraft.ballId || '精灵球'}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" className="btn" style={{ padding: '5px 9px', fontSize: 12 }} disabled={busy} onClick={() => handlePokemonAction('full_heal')}>
                        <Heart size={13} /> 满血消异常
                      </button>
                      <button type="button" className="btn" style={{ padding: '5px 9px', fontSize: 12 }} disabled={busy} onClick={() => handlePokemonAction('move')}>
                        {monLoc === 'party' ? '📦 移入盒子' : '⚔️ 调入队伍'}
                      </button>
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '5px 9px', fontSize: 12, color: 'var(--danger)' }}
                        disabled={busy || (monLoc === 'party' && currentSave.state.party.length <= 1)}
                        onClick={() => handlePokemonAction('delete')}
                      >
                        <Trash2 size={13} /> 删除
                      </button>
                      <button type="button" className="btn btn-primary" style={{ padding: '5px 14px', fontSize: 12.5 }} disabled={busy} onClick={handleSavePokemon}>
                        <Save size={13} /> 保存宝可梦修改
                      </button>
                    </div>
                  </div>

                  {/* Section A: Identity & Ball */}
                  <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <strong style={{ fontSize: 13 }}>A. 种族、身份与球种</strong>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: 8 }}>
                      <label style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 3 }}>
                        昵称（留空用种族名）
                        <input
                          className="input"
                          value={monDraft.nickname || ''}
                          onChange={e => setMonDraft({ ...monDraft, nickname: e.target.value })}
                          placeholder={monDraft.nameCn}
                        />
                      </label>
                      <label style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 3 }}>
                        等级 (1-100)
                        <input
                          type="number"
                          className="input"
                          min={1}
                          max={100}
                          value={monDraft.level}
                          onChange={e => setMonDraft({ ...monDraft, level: Number(e.target.value) })}
                        />
                      </label>
                      <label style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 3 }}>
                        经验值 EXP
                        <input
                          type="number"
                          className="input"
                          min={0}
                          value={monDraft.exp || 0}
                          onChange={e => setMonDraft({ ...monDraft, exp: Number(e.target.value) })}
                        />
                      </label>
                      <label style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 3 }}>
                        性别
                        <select
                          className="select"
                          value={monDraft.gender}
                          onChange={e => setMonDraft({ ...monDraft, gender: e.target.value as 'M' | 'F' | 'N' })}
                        >
                          <option value="M">♂ 雄性</option>
                          <option value="F">♀ 雌性</option>
                          <option value="N">⚲ 无性别</option>
                        </select>
                      </label>
                      <label style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 3 }}>
                        亲密度 (0-255)
                        <input
                          type="number"
                          className="input"
                          min={0}
                          max={255}
                          value={monDraft.happiness ?? 70}
                          onChange={e => setMonDraft({ ...monDraft, happiness: Number(e.target.value) })}
                        />
                      </label>
                      <label style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 3 }}>
                        异常状态
                        <select
                          className="select"
                          value={monDraft.status || ''}
                          onChange={e => setMonDraft({ ...monDraft, status: e.target.value as any })}
                        >
                          {STATUS_OPTIONS.map(o => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                          ))}
                        </select>
                      </label>
                      <label style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 3 }}>
                        当前 HP（上限随属性重算）
                        <input
                          type="number"
                          className="input"
                          min={0}
                          value={monDraft.currentHp ?? monDraft.maxHp ?? 1}
                          onChange={e => setMonDraft({ ...monDraft, currentHp: Number(e.target.value) })}
                        />
                      </label>
                      <label style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 6, marginTop: 18, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={Boolean(monDraft.shiny)}
                          onChange={e => setMonDraft({ ...monDraft, shiny: e.target.checked })}
                        />
                        ✨ 闪光异色
                      </label>
                    </div>

                    {/* Species swap search */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                          当前种族：<strong>{monDraft.nameCn}</strong> ({monDraft.speciesId})
                        </span>
                        <div style={{ position: 'relative', flex: '1 1 200px' }}>
                          <Search size={13} style={{ position: 'absolute', left: 8, top: 9, opacity: 0.6 }} />
                          <input
                            className="input"
                            style={{ paddingLeft: 26, fontSize: 12 }}
                            placeholder="搜索更换种族/形态（如 烈咬陆鲨 / pikachu）"
                            value={speciesQuery}
                            onChange={e => setSpeciesQuery(e.target.value)}
                          />
                        </div>
                      </div>
                      {speciesResults.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                          {speciesResults.map(sp => (
                            <button
                              key={sp.id}
                              type="button"
                              className="btn"
                              style={{ padding: '3px 8px', fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                              onClick={() => {
                                setMonDraft({
                                  ...monDraft,
                                  speciesId: sp.id,
                                  speciesNum: sp.num,
                                  nameCn: sp.nameCn,
                                });
                                setSpeciesQuery('');
                                setSpeciesResults([]);
                              }}
                            >
                              <PokemonSprite speciesId={sp.id} num={sp.num} pixel size={20} disableUserScale />
                              {sp.nameCn}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Pokeball selector */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 11.5, fontWeight: 700 }}>捕获球种：</span>
                        <ItemIcon itemId={monDraft.ballId || 'pokeball'} size={22} />
                        <select
                          className="select"
                          style={{ width: 220 }}
                          value={monDraft.ballId || 'pokeball'}
                          onChange={e => setMonDraft({ ...monDraft, ballId: e.target.value })}
                        >
                          {BALL_OPTIONS.map(b => (
                            <option key={b.id} value={b.id}>{b.nameCn} ({b.id})</option>
                          ))}
                        </select>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {BAG_ITEM_CATALOG[monDraft.ballId || 'pokeball']?.desc}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Section B: Nature / Ability / Item / Tera */}
                  <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <strong style={{ fontSize: 13 }}>B. 性格、特性、携带道具与太晶</strong>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
                      <label style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 3 }}>
                        性格
                        <select
                          className="select"
                          value={monDraft.nature}
                          onChange={e => setMonDraft({ ...monDraft, nature: e.target.value })}
                        >
                          {Object.entries(NATURES_CN).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v.cn} ({k}){v.plus && v.minus ? ` +${STAT_LABELS[v.plus as StatKey]}/-${STAT_LABELS[v.minus as StatKey]}` : ' 均衡'}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 3 }}>
                        太晶属性
                        <select
                          className="select"
                          value={monDraft.teraType || 'Normal'}
                          onChange={e => setMonDraft({ ...monDraft, teraType: e.target.value })}
                        >
                          {ALL_TERA_TYPES.map(t => (
                            <option key={t} value={t}>{TYPE_CN[t]} ({t})</option>
                          ))}
                        </select>
                      </label>
                    </div>

                    {/* Ability picker */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 11.5 }}>
                          当前特性：<strong>{monDraft.abilityCn || monDraft.abilityId}</strong> ({monDraft.abilityId})
                        </span>
                        <label style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={Boolean(monDraft.isIllegalAbility)}
                            onChange={e => setMonDraft({ ...monDraft, isIllegalAbility: e.target.checked })}
                          />
                          标记为非法特性
                        </label>
                        <input
                          className="input"
                          style={{ flex: '1 1 200px', fontSize: 12 }}
                          placeholder="搜索 319+ 特性（如 大力士 / hugepower）"
                          value={abilityQuery}
                          onChange={e => setAbilityQuery(e.target.value)}
                        />
                      </div>
                      {abilityResults.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                          {abilityResults.map(ab => (
                            <button
                              key={ab.id}
                              type="button"
                              className="btn"
                              style={{ padding: '3px 8px', fontSize: 11.5 }}
                              title={ab.descCn}
                              onClick={() => {
                                setMonDraft({ ...monDraft, abilityId: ab.id, abilityCn: ab.nameCn });
                                setAbilityQuery('');
                                setAbilityResults([]);
                              }}
                            >
                              {ab.nameCn} ({ab.id})
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Held item picker */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          携带道具：
                          {monDraft.itemId ? (
                            <>
                              <ItemIcon itemId={monDraft.itemId} nameCn={monDraft.itemCn} size={18} />
                              <strong>{monDraft.itemCn || monDraft.itemId}</strong>
                            </>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>无</span>
                          )}
                        </span>
                        {monDraft.itemId && (
                          <button
                            type="button"
                            className="btn"
                            style={{ padding: '2px 7px', fontSize: 11 }}
                            onClick={() => setMonDraft({ ...monDraft, itemId: '', itemCn: '' })}
                          >
                            卸下
                          </button>
                        )}
                        <input
                          className="input"
                          style={{ flex: '1 1 200px', fontSize: 12 }}
                          placeholder="搜索携带道具（如 生命宝珠 / leftovers）"
                          value={itemQuery}
                          onChange={e => setItemQuery(e.target.value)}
                        />
                      </div>
                      {itemResults.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                          {itemResults.map(it => (
                            <button
                              key={it.id}
                              type="button"
                              className="btn"
                              style={{ padding: '3px 8px', fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                              onClick={() => {
                                setMonDraft({ ...monDraft, itemId: it.id, itemCn: it.nameCn });
                                setItemQuery('');
                                setItemResults([]);
                              }}
                            >
                              <ItemIcon itemId={it.id} nameCn={it.nameCn} size={16} />
                              {it.nameCn}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Section C: IVs & EVs */}
                  <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                      <strong style={{ fontSize: 13 }}>C. 个体值 IV (0-31)</strong>
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                        <button type="button" className="btn" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => setMonDraft({ ...monDraft, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 } })}>6V</button>
                        <button type="button" className="btn" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => setMonDraft({ ...monDraft, ivs: { hp: 31, atk: 0, def: 31, spa: 31, spd: 31, spe: 31 } })}>5V0攻</button>
                        <button type="button" className="btn" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => setMonDraft({ ...monDraft, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 0 } })}>5V0速</button>
                        <button type="button" className="btn" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => setMonDraft({ ...monDraft, ivs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } })}>全清 0</button>
                      </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(78px, 1fr))', gap: 6 }}>
                      {STAT_KEYS.map(k => (
                        <label key={k} style={{ fontSize: 11, display: 'flex', flexDirection: 'column', gap: 2 }}>
                          {STAT_LABELS[k]}
                          <input
                            type="number"
                            className="input"
                            style={{ padding: '4px 6px', fontSize: 12 }}
                            min={0}
                            max={31}
                            value={monDraft.ivs[k]}
                            onChange={e =>
                              setMonDraft({
                                ...monDraft,
                                ivs: { ...monDraft.ivs, [k]: Number(e.target.value) },
                              })
                            }
                          />
                        </label>
                      ))}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                      <strong style={{ fontSize: 13 }}>
                        努力值 EV (0-252 · 当前总和 <span style={{ color: evTotal > 510 ? 'var(--gold)' : 'inherit' }}>{evTotal}</span>)
                      </strong>
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                        <button type="button" className="btn" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => setMonDraft({ ...monDraft, evs: { hp: 4, atk: 252, def: 0, spa: 0, spd: 0, spe: 252 } })}>物攻速</button>
                        <button type="button" className="btn" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => setMonDraft({ ...monDraft, evs: { hp: 4, atk: 0, def: 0, spa: 252, spd: 0, spe: 252 } })}>特攻速</button>
                        <button type="button" className="btn" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => setMonDraft({ ...monDraft, evs: { hp: 252, atk: 0, def: 128, spa: 0, spd: 128, spe: 0 } })}>双防盾</button>
                        <button type="button" className="btn btn-gold" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => setMonDraft({ ...monDraft, evs: { hp: 252, atk: 252, def: 252, spa: 252, spd: 252, spe: 252 } })}>全满 252</button>
                        <button type="button" className="btn" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => setMonDraft({ ...monDraft, evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } })}>全清 0</button>
                      </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(78px, 1fr))', gap: 6 }}>
                      {STAT_KEYS.map(k => (
                        <label key={k} style={{ fontSize: 11, display: 'flex', flexDirection: 'column', gap: 2 }}>
                          {STAT_LABELS[k]}
                          <input
                            type="number"
                            className="input"
                            style={{ padding: '4px 6px', fontSize: 12 }}
                            min={0}
                            max={252}
                            value={monDraft.evs[k]}
                            onChange={e =>
                              setMonDraft({
                                ...monDraft,
                                evs: { ...monDraft.evs, [k]: Number(e.target.value) },
                              })
                            }
                          />
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Section D: Moves */}
                  <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <strong style={{ fontSize: 13 }}>D. 招式编辑器（出战 4 招 &amp; 已掌握招式池）</strong>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                      <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>当前出战：</span>
                      {monDraft.moves.map(mvId => (
                        <span
                          key={mvId}
                          className="tag-badge"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, padding: '3px 8px' }}
                        >
                          {moveNameCache[mvId] || mvId}
                          {monDraft.moves.length > 1 && (
                            <button
                              type="button"
                              style={{ border: 'none', background: 'none', cursor: 'pointer', padding: 0, color: 'var(--danger)' }}
                              onClick={() => setMonDraft({ ...monDraft, moves: monDraft.moves.filter(x => x !== mvId) })}
                            >
                              ×
                            </button>
                          )}
                        </span>
                      ))}
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
                      <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>已掌握池 ({(monDraft.learnedMoves || []).length})：</span>
                      {(monDraft.learnedMoves || []).map(mvId => {
                        const isActive = monDraft.moves.includes(mvId);
                        return (
                          <button
                            key={mvId}
                            type="button"
                            className={`btn ${isActive ? 'btn-primary' : ''}`}
                            style={{ padding: '2px 7px', fontSize: 11 }}
                            title={isActive ? '已在出战槽中' : '点击装入出战槽（若已满 4 招将替换最后 1 招）'}
                            onClick={() => {
                              if (isActive) return;
                              const nextActive = monDraft.moves.length < 4
                                ? [...monDraft.moves, mvId]
                                : [...monDraft.moves.slice(0, 3), mvId];
                              setMonDraft({ ...monDraft, moves: nextActive });
                            }}
                          >
                            {moveNameCache[mvId] || mvId}
                          </button>
                        );
                      })}
                    </div>

                    <div style={{ position: 'relative' }}>
                      <Search size={13} style={{ position: 'absolute', left: 8, top: 9, opacity: 0.6 }} />
                      <input
                        className="input"
                        style={{ paddingLeft: 26, fontSize: 12 }}
                        placeholder="搜索全 935+ 招式添加（支持任意跨代/非法招式，如 地震 / 断崖之剑 / vcreate）"
                        value={moveQuery}
                        onChange={e => setMoveQuery(e.target.value)}
                      />
                    </div>
                    {moveResults.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 200, overflowY: 'auto' }}>
                        {moveResults.map(mv => (
                          <div
                            key={mv.id}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 8,
                              padding: '4px 8px',
                              borderRadius: 6,
                              background: 'var(--bg-subtle)',
                              fontSize: 11.5,
                            }}
                          >
                            <span>
                              <strong>{mv.nameCn}</strong> ({mv.typeCn}·{mv.categoryCn}·威{mv.basePower || '-'})
                            </span>
                            <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                              <button
                                type="button"
                                className="btn btn-primary"
                                style={{ padding: '2px 7px', fontSize: 11 }}
                                onClick={() => {
                                  const pool = Array.from(new Set([...(monDraft.learnedMoves || []), mv.id]));
                                  const active = monDraft.moves.includes(mv.id)
                                    ? monDraft.moves
                                    : monDraft.moves.length < 4
                                      ? [...monDraft.moves, mv.id]
                                      : [...monDraft.moves.slice(0, 3), mv.id];
                                  setMonDraft({ ...monDraft, moves: active, learnedMoves: pool });
                                }}
                              >
                                装入出战
                              </button>
                              <button
                                type="button"
                                className="btn"
                                style={{ padding: '2px 7px', fontSize: 11 }}
                                onClick={() => {
                                  const pool = Array.from(new Set([...(monDraft.learnedMoves || []), mv.id]));
                                  setMonDraft({ ...monDraft, learnedMoves: pool });
                                }}
                              >
                                加入招式池
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Section E: Special RPG Flags */}
                  <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <strong style={{ fontSize: 13 }}>E. 特色 RPG 标记</strong>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8, alignItems: 'center' }}>
                      <label style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={Boolean(monDraft.isPartner)}
                          onChange={e => setMonDraft({ ...monDraft, isPartner: e.target.checked })}
                        />
                        设为搭档宝可梦
                      </label>
                      <label style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 3 }}>
                        搭档档位
                        <select
                          className="select"
                          value={monDraft.partnerTier || 'none'}
                          onChange={e => setMonDraft({ ...monDraft, partnerTier: e.target.value as PartnerTier })}
                        >
                          {PARTNER_TIER_OPTIONS.map(o => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                          ))}
                        </select>
                      </label>
                      <label style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 3 }}>
                        首领/神兽形态
                        <select
                          className="select"
                          value={monDraft.bossKind || 'none'}
                          onChange={e => setMonDraft({ ...monDraft, bossKind: e.target.value as BossKind })}
                        >
                          {BOSS_KIND_OPTIONS.map(o => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', fontSize: 11.5 }}>
                      <span>搭档特化属性：</span>
                      {STAT_KEYS.map(k => {
                        const on = (monDraft.partnerFocus || []).includes(k);
                        return (
                          <button
                            key={k}
                            type="button"
                            className={`btn ${on ? 'btn-gold' : ''}`}
                            style={{ padding: '2px 7px', fontSize: 11 }}
                            onClick={() => {
                              const cur = monDraft.partnerFocus || [];
                              setMonDraft({
                                ...monDraft,
                                partnerFocus: on ? cur.filter(x => x !== k) : [...cur, k],
                              });
                            }}
                          >
                            {STAT_LABELS[k]}
                          </button>
                        );
                      })}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
                      <label style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 3 }}>
                        先天遗传招式备注
                        <input
                          className="input"
                          value={monDraft.innateEggMoveNote || ''}
                          onChange={e => setMonDraft({ ...monDraft, innateEggMoveNote: e.target.value })}
                        />
                      </label>
                      <label style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 3 }}>
                        寄养/盒子备注
                        <input
                          className="input"
                          value={monDraft.boxNote || ''}
                          onChange={e => setMonDraft({ ...monDraft, boxNote: e.target.value })}
                        />
                      </label>
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {/* ================= TAB 2: TRAINER EDITOR ================= */}
          {activeTab === 'trainer' && (
            <>
              {/* Money & Vitality */}
              <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <strong style={{ fontSize: 13.5 }}>💰 金钱、活力与气场设置</strong>
                  <button type="button" className="btn btn-primary" style={{ padding: '5px 14px', fontSize: 12.5 }} disabled={busy} onClick={handleSaveTrainerCore}>
                    <Save size={13} /> 保存金钱 / 活力 / 气场
                  </button>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
                  <label style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 3, width: 170 }}>
                    当前金钱 (₽)
                    <input
                      type="number"
                      className="input"
                      min={0}
                      value={moneyDraft}
                      onChange={e => setMoneyDraft(Number(e.target.value))}
                    />
                  </label>
                  <button type="button" className="btn" style={{ padding: '5px 8px', fontSize: 11.5 }} onClick={() => setMoneyDraft(v => v + 10000)}>+1万</button>
                  <button type="button" className="btn" style={{ padding: '5px 8px', fontSize: 11.5 }} onClick={() => setMoneyDraft(v => v + 100000)}>+10万</button>
                  <button type="button" className="btn" style={{ padding: '5px 8px', fontSize: 11.5 }} onClick={() => setMoneyDraft(v => Math.max(0, v - 10000))}>-1万</button>
                  <button type="button" className="btn btn-gold" style={{ padding: '5px 8px', fontSize: 11.5 }} onClick={() => setMoneyDraft(999999)}>设为 999,999</button>
                  <button type="button" className="btn" style={{ padding: '5px 8px', fontSize: 11.5 }} onClick={() => setMoneyDraft(0)}>归零</button>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
                  <label style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 3, width: 120 }}>
                    当前活力
                    <input
                      type="number"
                      className="input"
                      min={0}
                      value={vitDraft}
                      onChange={e => setVitDraft(Number(e.target.value))}
                    />
                  </label>
                  <label style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 3, width: 120 }}>
                    活力上限
                    <input
                      type="number"
                      className="input"
                      min={1}
                      max={999}
                      value={maxVitDraft}
                      onChange={e => setMaxVitDraft(Number(e.target.value))}
                    />
                  </label>
                  <button type="button" className="btn" style={{ padding: '5px 10px', fontSize: 11.5 }} onClick={() => setVitDraft(maxVitDraft)}>
                    ⚡ 回满活力
                  </button>
                </div>

                {/* Aura editor */}
                <div style={{ paddingTop: 8, borderTop: '1px dashed var(--border-color)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span style={{ fontSize: 12, fontWeight: 700 }}>✨ 训练家气场：</span>
                    {(
                      [
                        ['ai_auto', '无固定气场'],
                        ['preset', '内置官方气场'],
                        ['custom', '自定义气场'],
                      ] as const
                    ).map(([m, label]) => (
                      <button
                        key={m}
                        type="button"
                        className={`btn ${auraModeDraft === m ? 'btn-gold' : ''}`}
                        style={{ padding: '3px 9px', fontSize: 11.5 }}
                        onClick={() => setAuraModeDraft(m)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {auraModeDraft === 'preset' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <select
                        className="select"
                        value={builtinAuraId}
                        onChange={e => setBuiltinAuraId(e.target.value)}
                      >
                        {BUILTIN_AURAS.map(a => (
                          <option key={a.id} value={a.id}>
                            [{a.rank}级] {a.title}（{a.ownerName}）
                          </option>
                        ))}
                      </select>
                      {activeBuiltinAura && (
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', padding: '6px 9px', background: 'var(--bg-subtle)', borderRadius: 6 }}>
                          {activeBuiltinAura.description}
                        </div>
                      )}
                    </div>
                  )}

                  {auraModeDraft === 'custom' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 10, borderRadius: 8, background: 'var(--bg-subtle)' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 8 }}>
                        <label style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 3 }}>
                          气场称号
                          <input
                            className="input"
                            value={customAuraDraft.title}
                            onChange={e => setCustomAuraDraft({ ...customAuraDraft, title: e.target.value })}
                          />
                        </label>
                        <label style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 3 }}>
                          品级
                          <select
                            className="select"
                            value={customAuraDraft.rank}
                            onChange={e => setCustomAuraDraft({ ...customAuraDraft, rank: e.target.value as AuraRank })}
                          >
                            <option value="C">C 级</option>
                            <option value="B">B 级</option>
                            <option value="A">A 级</option>
                            <option value="S">S 级</option>
                          </select>
                        </label>
                      </div>
                      <label style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 3 }}>
                        气场描述
                        <input
                          className="input"
                          value={customAuraDraft.description}
                          onChange={e => setCustomAuraDraft({ ...customAuraDraft, description: e.target.value })}
                        />
                      </label>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(84px, 1fr))', gap: 6 }}>
                        {BATTLE_STAT_KEYS.map(k => (
                          <label key={k} style={{ fontSize: 11, display: 'flex', flexDirection: 'column', gap: 2 }}>
                            {STAT_LABELS[k]} 倍率
                            <input
                              type="number"
                              step="0.05"
                              min="0.5"
                              max="5"
                              className="input"
                              style={{ padding: '4px 6px', fontSize: 12 }}
                              value={customAuraDraft.statMultipliers?.[k] ?? 1}
                              onChange={e =>
                                setCustomAuraDraft({
                                  ...customAuraDraft,
                                  statMultipliers: {
                                    ...(customAuraDraft.statMultipliers || {}),
                                    [k]: Number(e.target.value) || 1,
                                  },
                                })
                              }
                            />
                          </label>
                        ))}
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: 11.5, fontWeight: 700 }}>机制词条 ({(customAuraDraft.hooks || []).length})</span>
                          <button
                            type="button"
                            className="btn"
                            style={{ padding: '2px 8px', fontSize: 11 }}
                            onClick={() => {
                              const first = AURA_HOOK_CATALOG[0];
                              setCustomAuraDraft({
                                ...customAuraDraft,
                                hooks: [
                                  ...(customAuraDraft.hooks || []),
                                  { type: first.type, label: first.label, value: first.defaultValue },
                                ],
                              });
                            }}
                          >
                            <Plus size={11} /> 添加词条
                          </button>
                        </div>
                        {(customAuraDraft.hooks || []).map((hk: AuraHook, i: number) => (
                          <div key={`${hk.type}_${i}`} style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                            <select
                              className="select"
                              style={{ flex: '1 1 200px', fontSize: 11.5 }}
                              value={hk.type}
                              onChange={e => {
                                const found = AURA_HOOK_CATALOG.find(c => c.type === e.target.value);
                                const next = [...(customAuraDraft.hooks || [])];
                                next[i] = {
                                  type: e.target.value as AuraHookType,
                                  label: found?.label || e.target.value,
                                  value: found?.defaultValue,
                                };
                                setCustomAuraDraft({ ...customAuraDraft, hooks: next });
                              }}
                            >
                              {AURA_HOOK_CATALOG.map(c => (
                                <option key={c.type} value={c.type}>
                                  {c.label}（{c.effectText}）
                                </option>
                              ))}
                            </select>
                            <input
                              type="number"
                              step="0.05"
                              className="input"
                              style={{ width: 76, fontSize: 11.5 }}
                              placeholder="数值"
                              value={hk.value ?? ''}
                              onChange={e => {
                                const next = [...(customAuraDraft.hooks || [])];
                                next[i] = {
                                  ...next[i],
                                  value: e.target.value === '' ? undefined : Number(e.target.value),
                                };
                                setCustomAuraDraft({ ...customAuraDraft, hooks: next });
                              }}
                            />
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: '3px 7px', color: 'var(--danger)' }}
                              onClick={() =>
                                setCustomAuraDraft({
                                  ...customAuraDraft,
                                  hooks: (customAuraDraft.hooks || []).filter((_, idx) => idx !== i),
                                })
                              }
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Bag Items Manager */}
              <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <strong style={{ fontSize: 13.5 }}>🎒 所持道具修改（即时生效）</strong>
                  <input
                    className="input"
                    style={{ width: 200, fontSize: 12 }}
                    placeholder="筛选背包内已有道具..."
                    value={bagFilter}
                    onChange={e => setBagFilter(e.target.value)}
                  />
                </div>

                {bagEntries.length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>背包暂无道具，请从下方添加。</div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 6, maxHeight: 240, overflowY: 'auto' }}>
                    {bagEntries.map(it => (
                      <div
                        key={it.key}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                          padding: '5px 8px',
                          borderRadius: 6,
                          background: 'var(--bg-subtle)',
                          fontSize: 12,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                          <ItemIcon itemId={it.iconItemId} nameCn={it.nameCn} size={20} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={it.key}>
                            {it.nameCn}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
                          <button type="button" className="btn" style={{ padding: '2px 5px', fontSize: 11 }} disabled={busy} onClick={() => handleBagMutate(it.key, it.qty - 10)}>-10</button>
                          <button type="button" className="btn" style={{ padding: '2px 6px', fontSize: 11 }} disabled={busy} onClick={() => handleBagMutate(it.key, it.qty - 1)}>-</button>
                          <input
                            type="number"
                            className="input"
                            style={{ width: 52, padding: '2px 4px', fontSize: 11.5, textAlign: 'center' }}
                            value={it.qty}
                            onChange={e => handleBagMutate(it.key, Number(e.target.value))}
                          />
                          <button type="button" className="btn" style={{ padding: '2px 6px', fontSize: 11 }} disabled={busy} onClick={() => handleBagMutate(it.key, it.qty + 1)}>+</button>
                          <button type="button" className="btn" style={{ padding: '2px 5px', fontSize: 11 }} disabled={busy} onClick={() => handleBagMutate(it.key, it.qty + 10)}>+10</button>
                          <button type="button" className="btn" style={{ padding: '2px 5px', fontSize: 11, color: 'var(--danger)' }} disabled={busy} onClick={() => handleBagMutate(it.key, 0)}>×</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Add items */}
                <div style={{ paddingTop: 8, borderTop: '1px dashed var(--border-color)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <PackagePlus size={14} color="var(--accent)" />
                    <strong style={{ fontSize: 12.5 }}>新增道具：</strong>
                    {(
                      [
                        ['all', '全部'],
                        ['ball', '精灵球'],
                        ['medicine', '药剂/状态'],
                        ['key', '机制手环'],
                        ['stone', '进化石/携带'],
                        ['berry', '树果'],
                        ['tm', '技能机'],
                        ['custom', '自定义名称'],
                      ] as const
                    ).map(([cat, label]) => (
                      <button
                        key={cat}
                        type="button"
                        className={`btn ${addCat === cat ? 'btn-primary' : ''}`}
                        style={{ padding: '2px 7px', fontSize: 11 }}
                        onClick={() => setAddCat(cat)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <label style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      数量：
                      <input
                        type="number"
                        className="input"
                        style={{ width: 68, fontSize: 12 }}
                        min={1}
                        max={9999}
                        value={addQty}
                        onChange={e => setAddQty(Math.max(1, Number(e.target.value) || 1))}
                      />
                    </label>
                    {addCat === 'custom' ? (
                      <>
                        <input
                          className="input"
                          style={{ flex: '1 1 200px', fontSize: 12 }}
                          placeholder="输入任意道具名（如 技能机·地震 / 神秘船票）"
                          value={customItemName}
                          onChange={e => setCustomItemName(e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn btn-gold"
                          style={{ padding: '5px 12px', fontSize: 12 }}
                          disabled={busy || !customItemName.trim()}
                          onClick={async () => {
                            await handleBagAdd(customItemName.trim(), addQty, customItemName.trim());
                            setCustomItemName('');
                          }}
                        >
                          <Plus size={13} /> 添加到背包
                        </button>
                      </>
                    ) : (
                      <input
                        className="input"
                        style={{ flex: '1 1 200px', fontSize: 12 }}
                        placeholder="搜索道具名称或 ID..."
                        value={addQuery}
                        onChange={e => setAddQuery(e.target.value)}
                      />
                    )}
                  </div>

                  {addCat !== 'custom' && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, maxHeight: 190, overflowY: 'auto' }}>
                      {filteredPresetItems.map(it => (
                        <button
                          key={it.key}
                          type="button"
                          className="btn"
                          style={{ padding: '3px 8px', fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          title={it.descCn}
                          disabled={busy}
                          onClick={() => handleBagAdd(it.key, addQty, it.nameCn)}
                        >
                          <ItemIcon itemId={it.iconItemId || it.key} nameCn={it.nameCn} size={16} />
                          {it.nameCn} +{addQty}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* ================= TAB 3: SUPREME RULES EDITOR ================= */}
          {activeTab === 'rules' && (
            <>
              <div
                className="card"
                style={{
                  padding: '10px 14px',
                  borderColor: 'var(--gold)',
                  background: 'rgba(251, 191, 36, 0.12)',
                  fontSize: 12.5,
                  lineHeight: 1.65,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div>
                  <strong style={{ color: 'var(--gold)' }}>👑 最高法则说明：</strong>
                  所有已启用的自定义规则拥有<strong>本局最高优先级，凌驾于世界书设定、原作常识与预设规则之上</strong>。每回合推进剧情时都会在上下文前部与末尾双重强注入。保存后会自动写入当前存档、<strong>永久全局规则库（更新与双端同步均不会丢失）</strong>及本地防丢镜像。
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-gold"
                      style={{ padding: '5px 12px', fontSize: 12, fontWeight: 800 }}
                      disabled={busy}
                      onClick={() => void handleSaveAllRulesNow()}
                    >
                      <Save size={13} /> 保存当前全部规则（同步至永久规则库）
                    </button>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '5px 9px', fontSize: 11.5 }}
                      onClick={handleExportRulesJson}
                    >
                      <Download size={12} /> 导出规则备份
                    </button>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '5px 9px', fontSize: 11.5 }}
                      onClick={() => ruleImportFileRef.current?.click()}
                    >
                      <Upload size={12} /> 导入规则 JSON
                    </button>
                    <input
                      ref={ruleImportFileRef}
                      type="file"
                      accept=".json,application/json"
                      style={{ display: 'none' }}
                      onChange={async e => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        try {
                          const parsed = JSON.parse(await file.text());
                          const imported: CustomRuleEntry[] = Array.isArray(parsed)
                            ? parsed
                            : [
                                ...(Array.isArray(parsed?.saveRules) ? parsed.saveRules : []),
                                ...(Array.isArray(parsed?.libraryRules) ? parsed.libraryRules : []),
                              ];
                          await handleImportRulesIntoSave(imported, '规则备份文件');
                        } catch (err: any) {
                          showToast(`导入规则文件失败：${err?.message || err}`);
                        }
                      }}
                    />
                  </div>
                  {lastSavedRuleAt && (
                    <span style={{ fontSize: 11, color: 'var(--success)', fontWeight: 700 }}>
                      ✅ 已保存于 {lastSavedRuleAt}
                    </span>
                  )}
                </div>
              </div>

              {/* One-click restore banner when current save rules are empty but backup exists */}
              {rules.length === 0 && (mirroredRulesForSave.length > 0 || rulesLibrary.length > 0) && (
                <div
                  className="card"
                  style={{
                    padding: '9px 12px',
                    borderColor: 'var(--accent)',
                    background: 'rgba(59, 130, 246, 0.1)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 8,
                    fontSize: 12,
                  }}
                >
                  <span>
                    ♻️ 检测到本地已保存的规则备份（
                    {mirroredRulesForSave.length > 0
                      ? `本档镜像 ${mirroredRulesForSave.length} 条`
                      : `全局规则库 ${rulesLibrary.length} 条`}
                    ），可一键恢复到当前存档！
                  </span>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ padding: '4px 11px', fontSize: 12 }}
                    disabled={busy}
                    onClick={() =>
                      void handleImportRulesIntoSave(
                        mirroredRulesForSave.length > 0 ? mirroredRulesForSave : rulesLibrary,
                        mirroredRulesForSave.length > 0 ? '本地防丢镜像' : '全局规则库',
                      )
                    }
                  >
                    <RotateCcw size={12} /> 一键恢复规则
                  </button>
                </div>
              )}

              {/* Add rule composer */}
              <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <strong style={{ fontSize: 13 }}>新增绝对规则</strong>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center', fontSize: 11.5 }}>
                  <span style={{ color: 'var(--text-muted)' }}>快捷示例：</span>
                  {RULE_PRESETS.map(p => (
                    <button
                      key={p.title}
                      type="button"
                      className="btn"
                      style={{ padding: '2px 8px', fontSize: 11 }}
                      onClick={() => {
                        setNewRuleTitle(p.title);
                        setNewRuleContent(p.content);
                      }}
                    >
                      {p.title}
                    </button>
                  ))}
                </div>
                <input
                  className="input"
                  placeholder="规则标题（如：主角拥有波导之力）"
                  value={newRuleTitle}
                  onChange={e => setNewRuleTitle(e.target.value)}
                />
                <textarea
                  className="input"
                  rows={3}
                  style={{ resize: 'vertical', lineHeight: 1.5 }}
                  placeholder="详细规则内容（写得越具体清晰，模型越严格执行）"
                  value={newRuleContent}
                  onChange={e => setNewRuleContent(e.target.value)}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn btn-gold"
                    style={{ padding: '6px 14px', fontSize: 12.5 }}
                    disabled={busy || !newRuleContent.trim()}
                    onClick={handleAddRule}
                  >
                    <Plus size={14} /> 添加并启用规则
                  </button>
                </div>
              </div>

              {/* Existing rules list */}
              {rules.length === 0 ? (
                <div className="card" style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                  当前存档还没有自定义规则。添加后将立即作为最高优先级指令生效。
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {rules.map((r, idx) => {
                    const isEditing = editingRuleId === r.id;
                    return (
                      <div
                        key={r.id}
                        className="card"
                        style={{
                          padding: 12,
                          borderColor: r.enabled ? 'var(--gold)' : 'var(--border-color)',
                          opacity: r.enabled ? 1 : 0.7,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        {isEditing ? (
                          <>
                            <input
                              className="input"
                              value={editRuleTitle}
                              onChange={e => setEditRuleTitle(e.target.value)}
                            />
                            <textarea
                              className="input"
                              rows={3}
                              style={{ resize: 'vertical', lineHeight: 1.5 }}
                              value={editRuleContent}
                              onChange={e => setEditRuleContent(e.target.value)}
                            />
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                              <button type="button" className="btn" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setEditingRuleId(null)}>
                                取消
                              </button>
                              <button
                                type="button"
                                className="btn btn-primary"
                                style={{ padding: '4px 10px', fontSize: 12 }}
                                disabled={busy}
                                onClick={async () => {
                                  const next = rules.map(x =>
                                    x.id === r.id
                                      ? {
                                          ...x,
                                          title: editRuleTitle.trim() || '自定义规则',
                                          content: editRuleContent.trim(),
                                          updatedAt: new Date().toISOString(),
                                        }
                                      : x,
                                  );
                                  setEditingRuleId(null);
                                  await persistRules(next, '已更新规则');
                                }}
                              >
                                <Check size={13} /> 保存修改
                              </button>
                            </div>
                          </>
                        ) : (
                          <>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <strong style={{ fontSize: 13.5 }}>
                                  #{idx + 1} {r.title}
                                </strong>
                                <span
                                  className="tag-badge"
                                  style={{ fontSize: 10.5, color: r.enabled ? 'var(--success)' : 'var(--text-muted)' }}
                                >
                                  {r.enabled ? '已启用' : '已暂停'}
                                </span>
                              </div>
                              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                                <button
                                  type="button"
                                  className={`btn ${r.enabled ? 'btn-gold' : ''}`}
                                  style={{ padding: '3px 8px', fontSize: 11 }}
                                  disabled={busy}
                                  onClick={() =>
                                    persistRules(
                                      rules.map(x =>
                                        x.id === r.id ? { ...x, enabled: !x.enabled, updatedAt: new Date().toISOString() } : x,
                                      ),
                                    )
                                  }
                                >
                                  {r.enabled ? '暂停' : '启用'}
                                </button>
                                <button
                                  type="button"
                                  className="btn"
                                  style={{ padding: '3px 6px' }}
                                  disabled={busy || idx === 0}
                                  onClick={() => {
                                    const next = [...rules];
                                    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                    void persistRules(next);
                                  }}
                                >
                                  <ArrowUp size={12} />
                                </button>
                                <button
                                  type="button"
                                  className="btn"
                                  style={{ padding: '3px 6px' }}
                                  disabled={busy || idx === rules.length - 1}
                                  onClick={() => {
                                    const next = [...rules];
                                    [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                                    void persistRules(next);
                                  }}
                                >
                                  <ArrowDown size={12} />
                                </button>
                                <button
                                  type="button"
                                  className="btn"
                                  style={{ padding: '3px 7px' }}
                                  onClick={() => {
                                    setEditingRuleId(r.id);
                                    setEditRuleTitle(r.title);
                                    setEditRuleContent(r.content);
                                  }}
                                >
                                  <Edit3 size={12} />
                                </button>
                                <button
                                  type="button"
                                  className="btn"
                                  style={{ padding: '3px 7px', color: 'var(--danger)' }}
                                  disabled={busy}
                                  onClick={() => persistRules(rules.filter(x => x.id !== r.id), '已删除规则')}
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </div>
                            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
                              {r.content}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Persistent Global Saved Rules Library */}
              <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                  <strong style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <BookMarked size={14} color="var(--gold)" /> 全局已保存规则库 ({rulesLibrary.length}) · 跨存档永久保留
                  </strong>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {rules.length > 0 && (
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '3px 9px', fontSize: 11.5 }}
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            const mergedLib = [...rulesLibrary];
                            for (const r of rules) {
                              const idx = mergedLib.findIndex(
                                x => x.id === r.id || (x.title.trim() === r.title.trim() && x.content.trim() === r.content.trim()),
                              );
                              if (idx >= 0) mergedLib[idx] = r;
                              else mergedLib.push(r);
                            }
                            const res = await api.saveCustomRulesLibrary(mergedLib);
                            setRulesLibrary(res.rules);
                            showToast(`已将当前存档的 ${rules.length} 条规则保存到全局永久规则库！`);
                          } catch (err: any) {
                            showToast(`保存全局规则库失败：${err?.message || err}`);
                          } finally {
                            setBusy(false);
                          }
                        }}
                      >
                        <Save size={11} /> 归档本档规则入库
                      </button>
                    )}
                    {rulesLibrary.length > 0 && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ padding: '3px 9px', fontSize: 11.5 }}
                        disabled={busy}
                        onClick={() => void handleImportRulesIntoSave(rulesLibrary, '全局规则库')}
                      >
                        📥 全部导入当前存档
                      </button>
                    )}
                  </div>
                </div>
                {rulesLibrary.length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    添加或保存任意规则后，都会自动在此永久归档；以后换新开局、软件更新或双端同步后，随时可从这里一键载入。
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
                    {rulesLibrary.map(lr => {
                      const alreadyInSave = rules.some(
                        x => x.id === lr.id || (x.title.trim() === lr.title.trim() && x.content.trim() === lr.content.trim()),
                      );
                      return (
                        <div
                          key={lr.id}
                          style={{
                            padding: '7px 10px',
                            borderRadius: 'var(--radius-sm)',
                            background: 'var(--bg-subtle)',
                            border: '1px solid var(--border-color)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            gap: 8,
                          }}
                        >
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontWeight: 800, fontSize: 12.5 }}>{lr.title}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', whiteSpace: 'pre-wrap', marginTop: 2 }}>
                              {lr.content}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                            <button
                              type="button"
                              className={`btn ${alreadyInSave ? '' : 'btn-gold'}`}
                              style={{ padding: '3px 8px', fontSize: 11 }}
                              disabled={busy || alreadyInSave}
                              onClick={() => void handleImportRulesIntoSave([lr], '全局规则库')}
                            >
                              {alreadyInSave ? '已在档内' : '载入本档'}
                            </button>
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: '3px 6px', color: 'var(--danger)' }}
                              disabled={busy}
                              title="从全局规则库删除此条备份"
                              onClick={async () => {
                                setBusy(true);
                                try {
                                  const nextLib = rulesLibrary.filter(x => x.id !== lr.id);
                                  const res = await api.saveCustomRulesLibrary(nextLib);
                                  setRulesLibrary(res.rules);
                                  showToast('已从全局规则库移除该条备份');
                                } catch (err: any) {
                                  showToast(`移除失败：${err?.message || err}`);
                                } finally {
                                  setBusy(false);
                                }
                              }}
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
          </div>
        </div>
      </div>
    </div>
  );
};
