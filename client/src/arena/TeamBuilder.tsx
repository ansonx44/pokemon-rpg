import React, { useEffect, useState } from 'react';
import {
  Search,
  Plus,
  Trash2,
  Shuffle,
  Save,
  Swords,
  Sparkles,
  Copy,
  Shield,
  ArrowUp,
  ArrowDown,
  Lock,
  Unlock,
} from 'lucide-react';
import type { PartnerTier, PokedexAbility, PokedexItem, PokedexMove, PokemonInstance, StatsBlock } from '@shared/types';
import { TYPE_CN, TYPE_COLORS } from '@shared/constants';
import { PokemonSprite } from '../components/PokemonSprite';
import { ItemIcon } from '../components/ItemIcon';
import {
  arenaApi,
  type ArenaLearnsetMove,
  type ArenaMetaResponse,
  type ArenaSavedTeam,
  type ArenaSpeciesLite,
} from './arena-api';

interface TeamBuilderProps {
  meta: ArenaMetaResponse;
  isPixel: boolean;
  playerTeam: PokemonInstance[];
  enemyTeam: PokemonInstance[];
  savedTeams: ArenaSavedTeam[];
  onChangePlayerTeam: (team: PokemonInstance[]) => void;
  onChangeEnemyTeam: (team: PokemonInstance[]) => void;
  onTeamsUpdated: (teams: ArenaSavedTeam[]) => void;
  onGoBattle: (preferCustomEnemy?: boolean) => void;
  showToast: (msg: string) => void;
}

const STAT_KEYS: { key: keyof StatsBlock; label: string }[] = [
  { key: 'hp', label: 'HP' },
  { key: 'atk', label: '物攻' },
  { key: 'def', label: '物防' },
  { key: 'spa', label: '特攻' },
  { key: 'spd', label: '特防' },
  { key: 'spe', label: '速度' },
];

const EV_PRESETS: { label: string; evs: StatsBlock }[] = [
  { label: '物攻高速 (252A/252S)', evs: { hp: 4, atk: 252, def: 0, spa: 0, spd: 0, spe: 252 } },
  { label: '特攻高速 (252C/252S)', evs: { hp: 4, atk: 0, def: 0, spa: 252, spd: 0, spe: 252 } },
  { label: '重装物攻 (252H/252A)', evs: { hp: 252, atk: 252, def: 4, spa: 0, spd: 0, spe: 0 } },
  { label: '重装特攻 (252H/252C)', evs: { hp: 252, atk: 0, def: 4, spa: 252, spd: 0, spe: 0 } },
  { label: '物耐盾牌 (252H/252B)', evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 4, spe: 0 } },
  { label: '特耐盾牌 (252H/252D)', evs: { hp: 252, atk: 0, def: 4, spa: 0, spd: 252, spe: 0 } },
  { label: '清零努力值', evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } },
];

const PARTNER_TIERS: { id: PartnerTier; label: string }[] = [
  { id: 'none', label: '常规原版（无突破）' },
  { id: 'iv31', label: '搭档 · 满IV档' },
  { id: 'elite', label: '搭档 · 精英档 (510+10)' },
  { id: 'gym', label: '搭档 · 馆主档 (540+20)' },
  { id: 'e4', label: '搭档 · 天王档 (570+30)' },
  { id: 'champion', label: '搭档 · 冠军档 (600+40)' },
];

const METHOD_BADGE: Record<string, { label: string; color: string }> = {
  levelup: { label: '升级', color: '#22c55e' },
  tm: { label: '技能机', color: '#3b82f6' },
  tutor: { label: '教学', color: '#a855f7' },
  egg: { label: '遗传', color: '#f59e0b' },
  event: { label: '配信', color: '#ec4899' },
};

export const TeamBuilder: React.FC<TeamBuilderProps> = ({
  meta,
  isPixel,
  playerTeam,
  enemyTeam,
  savedTeams,
  onChangePlayerTeam,
  onChangeEnemyTeam,
  onTeamsUpdated,
  onGoBattle,
  showToast,
}) => {
  const [editingSide, setEditingSide] = useState<'player' | 'enemy'>('player');
  const activeTeam = editingSide === 'player' ? playerTeam : enemyTeam;
  const setActiveTeam = editingSide === 'player' ? onChangePlayerTeam : onChangeEnemyTeam;

  const [selectedIdx, setSelectedIdx] = useState(0);
  const selectedMon = activeTeam[selectedIdx] || activeTeam[0] || null;

  // Species picker state
  const [dexQuery, setDexQuery] = useState('');
  const [dexType, setDexType] = useState('');
  const [dexItems, setDexItems] = useState<ArenaSpeciesLite[]>([]);
  const [dexTotal, setDexTotal] = useState(0);

  // Selected mon detail (learnset + live calculated stats)
  const [learnset, setLearnset] = useState<ArenaLearnsetMove[]>([]);
  const [speciesInfo, setSpeciesInfo] = useState<any>(null);
  const [liveStats, setLiveStats] = useState<{ maxHp: number; atk: number; def: number; spa: number; spd: number; spe: number } | null>(null);

  // Move picker modal/drawer state
  const [moveSlotEditing, setMoveSlotEditing] = useState<number | null>(null);
  const [moveQuery, setMoveQuery] = useState('');
  const [moveTypeFilter, setMoveTypeFilter] = useState('');
  const [unlockAllMoves, setUnlockAllMoves] = useState(false);
  const [globalMoveResults, setGlobalMoveResults] = useState<PokedexMove[]>([]);

  // Ability & Item custom search state
  const [unlockIllegalAbility, setUnlockIllegalAbility] = useState(false);
  const [abilityQuery, setAbilityQuery] = useState('');
  const [abilityResults, setAbilityResults] = useState<PokedexAbility[]>([]);
  const [itemQuery, setItemQuery] = useState('');
  const [itemResults, setItemResults] = useState<PokedexItem[]>([]);

  // Save/random bar state
  const [saveName, setSaveName] = useState('');
  const [randomCount, setRandomCount] = useState(4);
  const [randomLevel, setRandomLevel] = useState(65);
  const [randomLegendaries, setRandomLegendaries] = useState(false);

  // Clamp selectedIdx when switching side or deleting
  useEffect(() => {
    if (selectedIdx >= activeTeam.length) {
      setSelectedIdx(Math.max(0, activeTeam.length - 1));
    }
  }, [activeTeam.length, editingSide]);

  // Search full National Dex
  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(async () => {
      try {
        const res = await arenaApi.searchSpecies(dexQuery, dexType, true, 60);
        if (alive) {
          setDexItems(res.items);
          setDexTotal(res.total);
        }
      } catch {
        // ignore transient errors
      }
    }, 120);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [dexQuery, dexType]);

  // Load selected species learnset
  useEffect(() => {
    if (!selectedMon) {
      setLearnset([]);
      setSpeciesInfo(null);
      return;
    }
    let alive = true;
    arenaApi
      .getSpeciesDetail(selectedMon.speciesId, selectedMon.level)
      .then(res => {
        if (!alive) return;
        setSpeciesInfo(res.species);
        setLearnset(res.learnset);
        setUnlockIllegalAbility(Boolean(selectedMon.isIllegalAbility));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [selectedMon?.speciesId]);

  // Recalculate live stats when selected mon changes
  useEffect(() => {
    if (!selectedMon) {
      setLiveStats(null);
      return;
    }
    let alive = true;
    const t = window.setTimeout(() => {
      arenaApi
        .calcStats(selectedMon)
        .then(res => {
          if (alive) setLiveStats(res.stats);
        })
        .catch(() => {});
    }, 80);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [
    selectedMon?.speciesId,
    selectedMon?.level,
    selectedMon?.nature,
    selectedMon?.isPartner,
    selectedMon?.partnerTier,
    JSON.stringify(selectedMon?.ivs),
    JSON.stringify(selectedMon?.evs),
  ]);

  // Global move search when unlockAllMoves enabled
  useEffect(() => {
    if (moveSlotEditing === null || !unlockAllMoves) return;
    let alive = true;
    const t = window.setTimeout(() => {
      arenaApi
        .searchMoves(moveQuery, moveTypeFilter)
        .then(r => {
          if (alive) setGlobalMoveResults(r.items);
        })
        .catch(() => {});
    }, 120);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [moveSlotEditing, unlockAllMoves, moveQuery, moveTypeFilter]);

  // Illegal ability search
  useEffect(() => {
    if (!unlockIllegalAbility) return;
    let alive = true;
    const t = window.setTimeout(() => {
      arenaApi
        .searchAbilities(abilityQuery)
        .then(r => {
          if (alive) setAbilityResults(r.items);
        })
        .catch(() => {});
    }, 120);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [unlockIllegalAbility, abilityQuery]);

  // Item search
  useEffect(() => {
    if (!itemQuery.trim()) {
      setItemResults([]);
      return;
    }
    let alive = true;
    const t = window.setTimeout(() => {
      arenaApi
        .searchItems(itemQuery)
        .then(r => {
          if (alive) setItemResults(r.items);
        })
        .catch(() => {});
    }, 120);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [itemQuery]);

  const patchSelected = (patch: Partial<PokemonInstance>) => {
    if (!selectedMon) return;
    const next = activeTeam.map((m, i) => (i === selectedIdx ? { ...m, ...patch } : m));
    setActiveTeam(next);
  };

  const handleAddSpecies = async (sp: ArenaSpeciesLite) => {
    if (activeTeam.length >= 6) {
      showToast('每支队伍最多 6 只宝可梦，请先删掉一只再添加');
      return;
    }
    try {
      const detail = await arenaApi.getSpeciesDetail(sp.id, randomLevel);
      const next = [...activeTeam, detail.defaultInstance];
      setActiveTeam(next);
      setSelectedIdx(next.length - 1);
      showToast(`已将 Lv.${randomLevel} ${sp.nameCn} 加入${editingSide === 'player' ? '我方' : '自定义敌方'}队伍！`);
    } catch (err: any) {
      showToast(`添加失败：${err?.message || err}`);
    }
  };

  const handleRemoveSlot = (idx: number) => {
    if (activeTeam.length <= 1) {
      showToast('队伍至少保留 1 只宝可梦');
      return;
    }
    const next = activeTeam.filter((_, i) => i !== idx);
    setActiveTeam(next);
    if (selectedIdx >= next.length) setSelectedIdx(next.length - 1);
  };

  const handleMoveOrder = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= activeTeam.length) return;
    const next = [...activeTeam];
    [next[idx], next[target]] = [next[target], next[idx]];
    setActiveTeam(next);
    setSelectedIdx(target);
  };

  const handleRandomize = async () => {
    try {
      const res = await arenaApi.generateRandomTeam(randomCount, randomLevel, randomLegendaries);
      setActiveTeam(res.team);
      setSelectedIdx(0);
      showToast(`已随机生成 ${res.team.length} 只 Lv.${randomLevel} 实战配队！`);
    } catch (err: any) {
      showToast(`随机生成失败：${err?.message || err}`);
    }
  };

  const handleSaveTeam = async () => {
    const name = saveName.trim() || `${editingSide === 'player' ? '我方' : '敌方'}测试队 ${new Date().toLocaleTimeString()}`;
    try {
      const res = await arenaApi.saveTeam({ name, team: activeTeam });
      onTeamsUpdated(res.teams);
      setSaveName('');
      showToast(`队伍「${res.saved.name}」已保存到本地！`);
    } catch (err: any) {
      showToast(`保存失败：${err?.message || err}`);
    }
  };

  const handleLoadPreset = (preset: ArenaSavedTeam) => {
    const cloned = preset.team.map(m => ({ ...m, uid: `arena_${Math.random().toString(36).slice(2, 9)}` }));
    setActiveTeam(cloned);
    setSelectedIdx(0);
    showToast(`已载入「${preset.name}」到${editingSide === 'player' ? '我方' : '自定义敌方'}槽位！`);
  };

  const handleCopyToOtherSide = () => {
    const cloned = activeTeam.map(m => ({ ...m, uid: `arena_${Math.random().toString(36).slice(2, 9)}` }));
    if (editingSide === 'player') {
      onChangeEnemyTeam(cloned);
      showToast('已把当前我方队伍完整镜像复制到「自定义敌方队伍」！');
    } else {
      onChangePlayerTeam(cloned);
      showToast('已把当前敌方队伍复制到「我方队伍」！');
    }
  };

  const evTotal = selectedMon ? Object.values(selectedMon.evs).reduce((a, b) => a + (b || 0), 0) : 0;

  const filteredLearnset = learnset.filter(m => {
    if (moveTypeFilter && m.type !== moveTypeFilter) return false;
    if (!moveQuery.trim()) return true;
    const q = moveQuery.trim().toLowerCase();
    return m.nameCn.toLowerCase().includes(q) || m.name.toLowerCase().includes(q) || m.id.includes(q);
  });

  const pickMoveForSlot = (moveId: string) => {
    if (moveSlotEditing === null || !selectedMon) return;
    const nextMoves = [...selectedMon.moves];
    while (nextMoves.length <= moveSlotEditing) nextMoves.push('tackle');
    nextMoves[moveSlotEditing] = moveId;
    patchSelected({ moves: nextMoves.slice(0, 4) });
    setMoveSlotEditing(null);
  };

  const getMoveDisplay = (mvId: string) => {
    const found = learnset.find(m => m.id === mvId);
    if (found) return found;
    return {
      id: mvId,
      nameCn: mvId,
      type: 'Normal',
      typeCn: '一般',
      categoryCn: '物理',
      basePower: 0,
    };
  };

  return (
    <div className="page-scroll">
      <div style={{ maxWidth: 1380, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* Top Action & Side Toggle Bar */}
        <div className="card" style={{ padding: '10px 14px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn ${editingSide === 'player' ? 'btn-primary' : ''}`}
              onClick={() => setEditingSide('player')}
            >
              🟦 编辑我方队伍 ({playerTeam.length}/6)
            </button>
            <button
              type="button"
              className={`btn ${editingSide === 'enemy' ? 'btn-danger' : ''}`}
              onClick={() => setEditingSide('enemy')}
            >
              🟥 编辑自定义敌方 ({enemyTeam.length}/6)
            </button>
            <button type="button" className="btn" onClick={handleCopyToOtherSide} title="一键镜像复制做同阵容测试">
              <Copy size={13} /> 镜像复制到对面
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
              <span>随机:</span>
              <select className="select" style={{ width: 64, padding: '3px 6px', fontSize: 12 }} value={randomCount} onChange={e => setRandomCount(Number(e.target.value))}>
                {[1, 2, 3, 4, 5, 6].map(n => (
                  <option key={n} value={n}>{n}只</option>
                ))}
              </select>
              <select className="select" style={{ width: 78, padding: '3px 6px', fontSize: 12 }} value={randomLevel} onChange={e => setRandomLevel(Number(e.target.value))}>
                {[30, 50, 65, 75, 100].map(lv => (
                  <option key={lv} value={lv}>Lv.{lv}</option>
                ))}
              </select>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 3, cursor: 'pointer', fontSize: 11.5 }}>
                <input type="checkbox" checked={randomLegendaries} onChange={e => setRandomLegendaries(e.target.checked)} />
                含一级神
              </label>
              <button type="button" className="btn" style={{ padding: '4px 9px', fontSize: 12 }} onClick={handleRandomize}>
                <Shuffle size={13} /> 随机生成
              </button>
            </div>

            <button
              type="button"
              className="btn btn-gold"
              onClick={() => onGoBattle(editingSide === 'enemy')}
            >
              <Swords size={14} /> 带着队伍去开战！
            </button>
          </div>
        </div>

        {/* Presets & Saved Teams Strip */}
        <div className="card" style={{ padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <strong style={{ fontSize: 12.5, color: 'var(--accent)' }}>
              📦 快捷测试预制队 & 本地自存队（点击一键载入到当前{editingSide === 'player' ? '我方' : '敌方'}槽位）
            </strong>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input
                className="input"
                style={{ width: 190, padding: '4px 8px', fontSize: 12 }}
                placeholder="输入新队名保存到本地..."
                value={saveName}
                onChange={e => setSaveName(e.target.value)}
              />
              <button type="button" className="btn btn-primary" style={{ padding: '4px 10px', fontSize: 12 }} onClick={handleSaveTeam}>
                <Save size={12} /> 存当前队
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
            {savedTeams.map(t => (
              <div
                key={t.id}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '4px 8px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-color)',
                  background: t.isBuiltin ? 'rgba(56,189,248,0.08)' : 'rgba(168,85,247,0.1)',
                  fontSize: 12,
                }}
                title={t.description || t.name}
              >
                <button
                  type="button"
                  style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: 700, padding: 0 }}
                  onClick={() => handleLoadPreset(t)}
                >
                  {t.name} ({t.team.length}只)
                </button>
                {!t.isBuiltin && (
                  <button
                    type="button"
                    title="删除此自存队"
                    style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: '0 2px' }}
                    onClick={async () => {
                      const res = await arenaApi.deleteTeam(t.id);
                      onTeamsUpdated(res.teams);
                      showToast(`已删除队伍「${t.name}」`);
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Main 3-Column Workspace: Left Pokedex Search | Mid Current Team Roster | Right Detailed Config */}
        <div style={{ display: 'grid', gridTemplateColumns: '300px 230px 1fr', gap: 12, alignItems: 'start' }}>
          {/* Column 1: Full National Dex Picker */}
          <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontWeight: 800, fontSize: 13 }}>
              📘 全图鉴选宠（共 {meta.stats.speciesCount} 种形态）
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search size={13} style={{ position: 'absolute', left: 8, top: 9, opacity: 0.6 }} />
                <input
                  className="input"
                  style={{ paddingLeft: 26, fontSize: 12 }}
                  placeholder="中文名 / 英文 / 编号..."
                  value={dexQuery}
                  onChange={e => setDexQuery(e.target.value)}
                />
              </div>
              <select className="select" style={{ width: 84, fontSize: 12 }} value={dexType} onChange={e => setDexType(e.target.value)}>
                <option value="">全属性</option>
                {meta.types.map(t => (
                  <option key={t.id} value={t.id}>{t.nameCn}</option>
                ))}
              </select>
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              匹配 {dexTotal} 项（点 `+` 加入队伍，最多显示前 60 条）
            </div>
            <div style={{ maxHeight: 540, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5 }}>
              {dexItems.map(sp => {
                const bst = sp.baseStats.hp + sp.baseStats.atk + sp.baseStats.def + sp.baseStats.spa + sp.baseStats.spd + sp.baseStats.spe;
                return (
                  <div
                    key={sp.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 7,
                      padding: '5px 7px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-color)',
                      background: 'rgba(128,128,128,0.06)',
                    }}
                  >
                    <PokemonSprite speciesId={sp.id} num={sp.num} alt={sp.nameCn} size={36} pixel={isPixel} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        #{sp.num} {sp.nameCn}
                      </div>
                      <div style={{ display: 'flex', gap: 3, alignItems: 'center', marginTop: 2, flexWrap: 'wrap' }}>
                        {sp.types.map((t, idx) => (
                          <span key={t + idx} className="type-pill" style={{ background: TYPE_COLORS[t] || '#64748b', fontSize: 9.5, padding: '0 4px' }}>
                            {sp.typesCn[idx] || t}
                          </span>
                        ))}
                        <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>种族 {bst}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ padding: '4px 7px', fontSize: 11 }}
                      onClick={() => handleAddSpecies(sp)}
                      title={`加入${editingSide === 'player' ? '我方' : '敌方'}队伍`}
                    >
                      <Plus size={12} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Column 2: Active 6-Slot Team Roster */}
          <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontWeight: 800, fontSize: 13, color: editingSide === 'player' ? 'var(--accent)' : 'var(--danger)' }}>
              {editingSide === 'player' ? '🟦 我方出战阵容' : '🟥 自定义敌方阵容'} ({activeTeam.length}/6)
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>第 1 位为首发；点选即可精细调配</div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {activeTeam.map((mon, idx) => {
                const isSel = idx === selectedIdx;
                return (
                  <div
                    key={mon.uid + idx}
                    onClick={() => setSelectedIdx(idx)}
                    style={{
                      cursor: 'pointer',
                      padding: '7px 8px',
                      borderRadius: 'var(--radius-sm)',
                      border: `2px solid ${isSel ? (editingSide === 'player' ? 'var(--accent)' : 'var(--danger)') : 'var(--border-color)'}`,
                      background: isSel ? 'rgba(56,189,248,0.12)' : 'rgba(128,128,128,0.05)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                      <PokemonSprite speciesId={mon.speciesId} num={mon.speciesNum} alt={mon.nameCn} shiny={mon.shiny} size={38} pixel={isPixel} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 800, fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 4 }}>
                          {idx === 0 && <span className="tag-badge" style={{ fontSize: 9.5, padding: '0 4px' }}>首发</span>}
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{mon.nameCn}</span>
                          {mon.shiny && <span>✨</span>}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                          Lv.{mon.level} · {mon.abilityCn || mon.abilityId}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                      <div style={{ display: 'flex', gap: 4, alignItems: 'center', fontSize: 10.5, color: 'var(--text-muted)' }}>
                        {mon.itemId ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                            <ItemIcon itemId={mon.itemId} size={14} />
                            {mon.itemCn || mon.itemId}
                          </span>
                        ) : (
                          <span>无道具</span>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: 2 }}>
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '2px 4px' }}
                          disabled={idx === 0}
                          onClick={e => {
                            e.stopPropagation();
                            handleMoveOrder(idx, -1);
                          }}
                          title="上移"
                        >
                          <ArrowUp size={11} />
                        </button>
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '2px 4px' }}
                          disabled={idx === activeTeam.length - 1}
                          onClick={e => {
                            e.stopPropagation();
                            handleMoveOrder(idx, 1);
                          }}
                          title="下移"
                        >
                          <ArrowDown size={11} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger"
                          style={{ padding: '2px 5px' }}
                          onClick={e => {
                            e.stopPropagation();
                            handleRemoveSlot(idx);
                          }}
                          title="移出队伍"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Column 3: Detailed Single-Pokemon Editor */}
          {selectedMon ? (
            <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
              {/* Header + Live Stats */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border-color)', paddingBottom: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <PokemonSprite
                    speciesId={selectedMon.speciesId}
                    num={selectedMon.speciesNum}
                    alt={selectedMon.nameCn}
                    shiny={selectedMon.shiny}
                    size={76}
                    pixel={isPixel}
                  />
                  <div>
                    <div style={{ fontSize: 18, fontWeight: 900, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span>{selectedMon.nameCn}</span>
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>#{selectedMon.speciesNum}</span>
                      {speciesInfo?.types?.map((t: string, i: number) => (
                        <span key={t + i} className="type-pill" style={{ background: TYPE_COLORS[t] || '#64748b' }}>
                          {speciesInfo.typesCn?.[i] || TYPE_CN[t] || t}
                        </span>
                      ))}
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap', alignItems: 'center', fontSize: 12 }}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={selectedMon.shiny}
                          onChange={e => patchSelected({ shiny: e.target.checked })}
                        />
                        ✨ 闪光异色
                      </label>
                      {editingSide === 'enemy' && (
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer', color: 'var(--danger)', fontWeight: 700 }}>
                          <input
                            type="checkbox"
                            checked={selectedMon.bossKind === 'legendary'}
                            onChange={e => patchSelected({ bossKind: e.target.checked ? 'legendary' : 'none' })}
                          />
                          🛡️ 14.5 神兽锁血破盾(HP×2)
                        </label>
                      )}
                    </div>
                  </div>
                </div>

                {liveStats && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 12 }}>
                    {[
                      ['HP', liveStats.maxHp],
                      ['物攻', liveStats.atk],
                      ['物防', liveStats.def],
                      ['特攻', liveStats.spa],
                      ['特防', liveStats.spd],
                      ['速度', liveStats.spe],
                    ].map(([k, v]) => (
                      <div key={String(k)} style={{ padding: '4px 8px', borderRadius: 'var(--radius-sm)', background: 'rgba(128,128,128,0.1)', textAlign: 'center', minWidth: 46 }}>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{k}</div>
                        <strong style={{ fontSize: 13 }}>{v}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Core Attributes Row */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                    等级 (Lv.{selectedMon.level})
                  </label>
                  <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      className="input"
                      style={{ width: 72, padding: '4px 6px' }}
                      value={selectedMon.level}
                      onChange={e => patchSelected({ level: Math.max(1, Math.min(100, Number(e.target.value) || 50)) })}
                    />
                    {[50, 65, 100].map(lv => (
                      <button
                        key={lv}
                        type="button"
                        className="btn"
                        style={{ padding: '3px 6px', fontSize: 11 }}
                        onClick={() => patchSelected({ level: lv })}
                      >
                        {lv}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>性格修正</label>
                  <select
                    className="select"
                    value={selectedMon.nature}
                    onChange={e => patchSelected({ nature: e.target.value })}
                  >
                    {meta.natures.map(n => (
                      <option key={n.id} value={n.id}>{n.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>太晶属性</label>
                  <select
                    className="select"
                    value={selectedMon.teraType}
                    onChange={e => patchSelected({ teraType: e.target.value })}
                  >
                    {meta.types.map(t => (
                      <option key={t.id} value={t.id}>{t.nameCn} ({t.id})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>14.5 搭档种族突破档</label>
                  <select
                    className="select"
                    value={selectedMon.isPartner ? selectedMon.partnerTier : 'none'}
                    onChange={e => {
                      const v = e.target.value as PartnerTier;
                      patchSelected({ isPartner: v !== 'none', partnerTier: v });
                    }}
                  >
                    {PARTNER_TIERS.map(pt => (
                      <option key={pt.id} value={pt.id}>{pt.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Ability & Held Item Row */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div style={{ padding: 10, borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <strong style={{ fontSize: 12 }}>⚡ 特性：{selectedMon.abilityCn || selectedMon.abilityId}</strong>
                    <button
                      type="button"
                      className={`btn ${unlockIllegalAbility ? 'btn-gold' : ''}`}
                      style={{ padding: '2px 7px', fontSize: 11 }}
                      onClick={() => setUnlockIllegalAbility(v => !v)}
                    >
                      {unlockIllegalAbility ? <Unlock size={11} /> : <Lock size={11} />}
                      {unlockIllegalAbility ? '已解锁全特性(含非法)' : '🔓 选14.5非法特性'}
                    </button>
                  </div>
                  {!unlockIllegalAbility ? (
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      {(speciesInfo?.abilities || []).map((ab: string, idx: number) => {
                        const abId = ab.toLowerCase().replace(/[^a-z0-9]/g, '');
                        const abCn = speciesInfo?.abilitiesCn?.[idx] || ab;
                        const active = selectedMon.abilityId === abId;
                        return (
                          <button
                            key={abId + idx}
                            type="button"
                            className={`btn ${active ? 'btn-primary' : ''}`}
                            style={{ padding: '3px 8px', fontSize: 11.5 }}
                            onClick={() => patchSelected({ abilityId: abId, abilityCn: abCn, isIllegalAbility: false })}
                          >
                            {abCn}
                          </button>
                        );
                      })}
                      {speciesInfo?.hiddenAbility && (
                        <button
                          type="button"
                          className={`btn ${selectedMon.abilityId === speciesInfo.hiddenAbility.toLowerCase().replace(/[^a-z0-9]/g, '') ? 'btn-gold' : ''}`}
                          style={{ padding: '3px 8px', fontSize: 11.5 }}
                          onClick={() =>
                            patchSelected({
                              abilityId: speciesInfo.hiddenAbility.toLowerCase().replace(/[^a-z0-9]/g, ''),
                              abilityCn: speciesInfo.hiddenAbilityCn || speciesInfo.hiddenAbility,
                              isIllegalAbility: false,
                            })
                          }
                        >
                          梦特·{speciesInfo.hiddenAbilityCn || speciesInfo.hiddenAbility}
                        </button>
                      )}
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <input
                        className="input"
                        style={{ fontSize: 12, padding: '4px 8px' }}
                        placeholder="搜索全部 319 种特性（如 蓄电 / 大力士 / 漂浮 / 神奇守护）..."
                        value={abilityQuery}
                        onChange={e => setAbilityQuery(e.target.value)}
                      />
                      <div style={{ maxHeight: 110, overflowY: 'auto', display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {abilityResults.map(a => (
                          <button
                            key={a.id}
                            type="button"
                            className={`btn ${selectedMon.abilityId === a.id ? 'btn-gold' : ''}`}
                            style={{ padding: '2px 7px', fontSize: 11 }}
                            title={a.descCn || a.shortDesc}
                            onClick={() => patchSelected({ abilityId: a.id, abilityCn: a.nameCn, isIllegalAbility: true })}
                          >
                            {a.nameCn}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div style={{ padding: 10, borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <strong style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      🎒 携带道具：
                      {selectedMon.itemId ? (
                        <>
                          <ItemIcon itemId={selectedMon.itemId} size={16} />
                          <span>{selectedMon.itemCn || selectedMon.itemId}</span>
                        </>
                      ) : (
                        <span style={{ opacity: 0.7 }}>无</span>
                      )}
                    </strong>
                    {selectedMon.itemId && (
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '2px 6px', fontSize: 10.5 }}
                        onClick={() => patchSelected({ itemId: '', itemCn: '' })}
                      >
                        卸下
                      </button>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 5, marginBottom: 6 }}>
                    <select
                      className="select"
                      style={{ flex: 1, fontSize: 12, padding: '4px 6px' }}
                      value={meta.popularItems.some(i => i.id === selectedMon.itemId) ? selectedMon.itemId : ''}
                      onChange={e => {
                        const found = meta.popularItems.find(i => i.id === e.target.value);
                        patchSelected({ itemId: e.target.value, itemCn: found?.nameCn || e.target.value });
                      }}
                    >
                      <option value="">-- 常用对战道具快捷选 --</option>
                      {meta.popularItems.map(it => (
                        <option key={it.id} value={it.id}>{it.nameCn}</option>
                      ))}
                    </select>
                    <input
                      className="input"
                      style={{ width: 130, fontSize: 11.5, padding: '4px 7px' }}
                      placeholder="搜全部道具..."
                      value={itemQuery}
                      onChange={e => setItemQuery(e.target.value)}
                    />
                  </div>
                  {itemResults.length > 0 && (
                    <div style={{ maxHeight: 75, overflowY: 'auto', display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {itemResults.slice(0, 24).map(it => (
                        <button
                          key={it.id}
                          type="button"
                          className="btn"
                          style={{ padding: '2px 6px', fontSize: 11 }}
                          title={it.descCn || it.shortDesc}
                          onClick={() => {
                            patchSelected({ itemId: it.id, itemCn: it.nameCn });
                            setItemQuery('');
                          }}
                        >
                          {it.nameCn}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* 4-Move Configuration */}
              <div style={{ padding: 10, borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <strong style={{ fontSize: 12.5 }}>⚔️ 战斗 4 招配置（点击任意槽位从完整招式池更换）</strong>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>合法学习池共 {learnset.length} 招</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                  {[0, 1, 2, 3].map(slotIdx => {
                    const mvId = selectedMon.moves[slotIdx] || '';
                    const mvInfo = mvId ? getMoveDisplay(mvId) : null;
                    const editing = moveSlotEditing === slotIdx;
                    return (
                      <button
                        key={slotIdx}
                        type="button"
                        onClick={() => {
                          setMoveSlotEditing(editing ? null : slotIdx);
                          setMoveQuery('');
                        }}
                        className="card"
                        style={{
                          cursor: 'pointer',
                          padding: '8px 10px',
                          textAlign: 'left',
                          color: 'var(--text-primary)',
                          borderColor: editing ? 'var(--gold)' : mvInfo ? TYPE_COLORS[mvInfo.type] || 'var(--border-color)' : 'var(--border-color)',
                          background: editing ? 'rgba(245,158,11,0.12)' : undefined,
                        }}
                      >
                        <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>招式槽 {slotIdx + 1}</div>
                        <div style={{ fontWeight: 800, fontSize: 13, marginTop: 2 }}>{mvInfo ? mvInfo.nameCn : '点击选招'}</div>
                        {mvInfo && (
                          <div style={{ display: 'flex', gap: 4, alignItems: 'center', marginTop: 4, fontSize: 10.5 }}>
                            <span className="type-pill" style={{ background: TYPE_COLORS[mvInfo.type] || '#64748b', fontSize: 9.5, padding: '0 4px' }}>
                              {mvInfo.typeCn}
                            </span>
                            <span>{mvInfo.categoryCn}</span>
                            {mvInfo.basePower > 0 && <span>威{mvInfo.basePower}</span>}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Inline Move Picker Panel */}
                {moveSlotEditing !== null && (
                  <div style={{ marginTop: 10, padding: 10, borderRadius: 'var(--radius-sm)', background: 'rgba(128,128,128,0.08)', border: '1px dashed var(--gold)' }}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
                      <strong style={{ fontSize: 12, color: 'var(--gold)' }}>为槽位 {moveSlotEditing + 1} 选择招式：</strong>
                      <input
                        className="input"
                        style={{ flex: 1, minWidth: 160, padding: '4px 8px', fontSize: 12 }}
                        placeholder="搜索招式中文/英文名..."
                        value={moveQuery}
                        onChange={e => setMoveQuery(e.target.value)}
                      />
                      <select className="select" style={{ width: 92, fontSize: 12 }} value={moveTypeFilter} onChange={e => setMoveTypeFilter(e.target.value)}>
                        <option value="">全属性</option>
                        {meta.types.map(t => (
                          <option key={t.id} value={t.id}>{t.nameCn}</option>
                        ))}
                      </select>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5, cursor: 'pointer' }}>
                        <input type="checkbox" checked={unlockAllMoves} onChange={e => setUnlockAllMoves(e.target.checked)} />
                        解锁全图鉴 935 招（自由测试）
                      </label>
                      <button type="button" className="btn" style={{ padding: '3px 8px', fontSize: 11.5 }} onClick={() => setMoveSlotEditing(null)}>
                        收起
                      </button>
                    </div>

                    <div style={{ maxHeight: 200, overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 5 }}>
                      {(unlockAllMoves ? globalMoveResults : filteredLearnset).slice(0, 80).map((mv: any) => (
                        <button
                          key={mv.id}
                          type="button"
                          onClick={() => pickMoveForSlot(mv.id)}
                          style={{
                            cursor: 'pointer',
                            textAlign: 'left',
                            padding: '5px 8px',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--border-color)',
                            background: selectedMon.moves.includes(mv.id) ? 'rgba(56,189,248,0.18)' : 'var(--bg-card)',
                            color: 'inherit',
                          }}
                          title={mv.descCn || mv.shortDesc}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                            <strong style={{ fontSize: 12 }}>{mv.nameCn}</strong>
                            <span className="type-pill" style={{ background: TYPE_COLORS[mv.type] || '#64748b', fontSize: 9.5, padding: '0 4px' }}>
                              {mv.typeCn || TYPE_CN[mv.type]}
                            </span>
                          </div>
                          <div style={{ fontSize: 10.5, color: 'var(--text-secondary)', marginTop: 2, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <span>{mv.categoryCn}</span>
                            <span>威力 {mv.basePower || '-'}</span>
                            <span>命中 {mv.accuracy === true ? '必中' : `${mv.accuracy}%`}</span>
                            {Array.isArray(mv.methods) &&
                              mv.methods.slice(0, 2).map((md: string) => (
                                <span key={md} style={{ color: METHOD_BADGE[md]?.color || 'var(--text-muted)', fontWeight: 700 }}>
                                  {METHOD_BADGE[md]?.label || md}
                                </span>
                              ))}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* IVs & EVs Editor */}
              <div style={{ padding: 10, borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                  <strong style={{ fontSize: 12 }}>
                    📊 个体值 IVs & 努力值 EVs（当前总努力 {evTotal}/510）
                  </strong>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '2px 6px', fontSize: 10.5 }}
                      onClick={() => patchSelected({ ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 } })}
                    >
                      一键6V
                    </button>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '2px 6px', fontSize: 10.5 }}
                      onClick={() => patchSelected({ ivs: { ...selectedMon.ivs, atk: 0 } })}
                    >
                      0攻
                    </button>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '2px 6px', fontSize: 10.5 }}
                      onClick={() => patchSelected({ ivs: { ...selectedMon.ivs, spe: 0 } })}
                    >
                      0速
                    </button>
                    {EV_PRESETS.map(p => (
                      <button
                        key={p.label}
                        type="button"
                        className="btn"
                        style={{ padding: '2px 6px', fontSize: 10.5 }}
                        onClick={() => patchSelected({ evs: { ...p.evs } })}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 6 }}>
                  {STAT_KEYS.map(({ key, label }) => (
                    <div key={key} style={{ padding: 6, borderRadius: 'var(--radius-sm)', background: 'rgba(128,128,128,0.06)', textAlign: 'center' }}>
                      <div style={{ fontWeight: 800, fontSize: 11.5 }}>{label}</div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 3 }}>IV (0~31)</div>
                      <input
                        type="number"
                        min={0}
                        max={31}
                        className="input"
                        style={{ padding: '2px 4px', textAlign: 'center', fontSize: 11.5, marginTop: 2 }}
                        value={selectedMon.ivs[key]}
                        onChange={e =>
                          patchSelected({
                            ivs: { ...selectedMon.ivs, [key]: Math.max(0, Math.min(31, Number(e.target.value) || 0)) },
                          })
                        }
                      />
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 4 }}>EV (0~252)</div>
                      <input
                        type="number"
                        min={0}
                        max={252}
                        step={4}
                        className="input"
                        style={{ padding: '2px 4px', textAlign: 'center', fontSize: 11.5, marginTop: 2 }}
                        value={selectedMon.evs[key]}
                        onChange={e => {
                          const raw = Math.max(0, Math.min(252, Number(e.target.value) || 0));
                          const others = evTotal - (selectedMon.evs[key] || 0);
                          const capped = Math.min(raw, Math.max(0, 510 - others));
                          patchSelected({ evs: { ...selectedMon.evs, [key]: capped } });
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="card" style={{ padding: 24, textAlign: 'center', color: 'var(--text-secondary)' }}>
              请从左侧全图鉴选择宝可梦加入队伍
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
