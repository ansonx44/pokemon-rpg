import React, { useRef, useState } from 'react';
import {
  Download,
  Edit3,
  FileCode2,
  ImagePlus,
  Plus,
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
  DiyCharacterEntry,
  DiyCharacterPokemonSpec,
  DiyRegistryData,
  DiySpeciesEntry,
} from '@shared/types';
import { api } from '../api';
import { useAppStore } from '../store';
import { PokemonSprite, refreshDiySpriteCache } from './PokemonSprite';

interface Props {
  diyData: DiyRegistryData | null;
  isPixel: boolean;
  inBattle: boolean;
  onRegistryUpdated: (next: DiyRegistryData) => void;
  onClosePhone: () => void;
  showToast: (msg: string) => void;
}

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

export const DiyWorkshopPanel: React.FC<Props> = ({
  diyData,
  isPixel,
  inBattle,
  onRegistryUpdated,
  onClosePhone,
  showToast,
}) => {
  const [subTab, setSubTab] = useState<'characters' | 'species' | 'bundle'>('characters');
  const [busy, setBusy] = useState(false);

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

  const bundleImportRef = useRef<HTMLInputElement>(null);
  const stWorldImportRef = useRef<HTMLInputElement>(null);
  const charAvatarInputRef = useRef<HTMLInputElement>(null);
  const spSpriteInputRef = useRef<HTMLInputElement>(null);

  const characters = diyData?.characters || [];
  const speciesList = diyData?.species || [];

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
      onClosePhone();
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Top Banner & Mode Switch */}
      <div className="card" style={{ padding: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <strong style={{ fontSize: 15 }}>🧩 DIY / DLC 扩展创意工坊</strong>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
            新增或导入的角色与宝可梦会自动同步至 <strong>世界书动态注入 · 小手机通讯录 · 图鉴 · 回合制战斗引擎</strong>，支持一键开关与单文件分享。
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn ${subTab === 'characters' ? 'btn-primary' : ''}`}
            style={{ fontSize: 12, padding: '5px 10px' }}
            onClick={() => setSubTab('characters')}
          >
            <Users size={13} /> DLC / DIY 角色 ({characters.length})
          </button>
          <button
            type="button"
            className={`btn ${subTab === 'species' ? 'btn-primary' : ''}`}
            style={{ fontSize: 12, padding: '5px 10px' }}
            onClick={() => setSubTab('species')}
          >
            <Sparkles size={13} /> DIY 宝可梦 ({speciesList.length})
          </button>
          <button
            type="button"
            className={`btn ${subTab === 'bundle' ? 'btn-primary' : ''}`}
            style={{ fontSize: 12, padding: '5px 10px' }}
            onClick={() => setSubTab('bundle')}
          >
            <Download size={13} /> 导入 / 导出包
          </button>
        </div>
      </div>

      {/* ==================== TAB 1: DLC / DIY CHARACTERS ==================== */}
      {subTab === 'characters' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              已启用 <strong>{characters.filter(c => c.enabled !== false).length}</strong> / {characters.length} 位扩展角色（停用后自动从世界书与通讯录隐藏）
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
                  <input className="input" value={charDraft.name || ''} onChange={e => setCharDraft({ ...charDraft, name: e.target.value })} placeholder="例如：天宫心" />
                </div>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700 }}>身份 / 职业称号</label>
                  <input className="input" value={charDraft.title || ''} onChange={e => setCharDraft({ ...charDraft, title: e.target.value })} placeholder="纯水系旅行训练家 / 实况主" />
                </div>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700 }}>常驻地区</label>
                  <input className="input" value={charDraft.region || ''} onChange={e => setCharDraft({ ...charDraft, region: e.target.value })} placeholder="神奥地区" />
                </div>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700 }}>别名 / 昵称（逗号分隔）</label>
                  <input className="input" value={charAliasesText} onChange={e => setCharAliasesText(e.target.value)} placeholder="阿喵喵, あまみゃ" />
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
                  <label style={{ fontSize: 11, fontWeight: 700 }}>对战 AI 强度档位</label>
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

              {/* Exclusive Aura */}
              <div style={{ padding: 10, borderRadius: 'var(--radius-sm)', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <label style={{ fontSize: 12, fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" checked={charHasAura} onChange={e => setCharHasAura(e.target.checked)} />
                  配置专属战斗气场（原卡 14.5 规范，触发对战时真实生效）
                </label>
                {charHasAura && (
                  <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr 1fr 90px', gap: 8 }}>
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
                  <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 100px 68px 1.2fr auto', gap: 6, alignItems: 'center' }}>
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
                    <div style={{ display: 'flex', gap: 11, alignItems: 'flex-start', minWidth: 0, flex: 1 }}>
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
                          onChange={e => {
                            const f = e.target.files?.[0];
                            if (f) void handleQuickUploadCharAvatar(ch, f);
                            e.target.value = '';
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

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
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
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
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
    </div>
  );
};
