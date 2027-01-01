import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Backpack,
  BookOpen,
  Eye,
  Grid,
  List,
  Plus,
  Search,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { TYPE_CN, TYPE_COLORS } from '@shared/constants';
import type { PokedexSpecies } from '@shared/types';
import { api } from '../api';
import { useAppStore } from '../store';
import { PokemonSprite } from './PokemonSprite';
import { SpriteFramingModal } from './SpriteFramingModal';
import {
  AbilitiesEncyclopediaTab,
  ItemsEncyclopediaTab,
  MovesEncyclopediaTab,
  TypeChartCalculatorTab,
} from './PokedexEncyclopediaTabs';

const TYPES_LIST = Object.keys(TYPE_CN).filter(t => t !== 'Stellar');

type DexMainTab = 'pokemon' | 'moves' | 'abilities' | 'items' | 'typechart';

function calcStatRangeAtLevel(base: number, lv: number, isHp: boolean, isShedinja: boolean): string {
  if (isHp && isShedinja) return '1';
  if (!base || base <= 0) return '—';
  let min = Math.floor((2 * base * lv) / 100) + (isHp ? lv + 10 : 5);
  let max = Math.floor(((2 * base + 31 + 63) * lv) / 100) + (isHp ? lv + 10 : 5);
  if (!isHp) {
    min = Math.max(1, Math.floor(min * 0.9));
    max = Math.max(1, Math.floor(max * 1.1));
  }
  return `${min} ~ ${max}`;
}

function formatGenderRatio(rate?: number): { text: string; malePct?: number; femalePct?: number } {
  if (rate === undefined || rate === null || rate < 0) return { text: '无性别' };
  if (rate === 0) return { text: '♂ 100%', malePct: 100, femalePct: 0 };
  if (rate === 8) return { text: '♀ 100%', malePct: 0, femalePct: 100 };
  const fPct = Number(((rate / 8) * 100).toFixed(1));
  const mPct = Number((100 - fPct).toFixed(1));
  return { text: `♂ ${mPct}% / ♀ ${fPct}%`, malePct: mPct, femalePct: fPct };
}

export const PokedexView: React.FC = () => {
  const { config, currentSave, setCurrentSave, setPendingStoryDraft, setTab, showToast } = useAppStore();
  const [mainTab, setMainTab] = useState<DexMainTab>('pokemon');
  const [meta, setMeta] = useState<{
    regions: { name: string; count: number }[];
    totalSpeciesWithForms: number;
    movesCount: number;
    abilitiesCount: number;
    itemsCount: number;
  } | null>(null);

  const [region, setRegion] = useState('全国');
  const [collectionFilter, setCollectionFilter] = useState<'all' | 'caught' | 'seen' | 'unknown'>('all');
  const [silhouetteMode, setSilhouetteMode] = useState(false); // false = 百科全览, true = 剪影收集
  const [listOnly, setListOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [genFilter, setGenFilter] = useState(0);
  const [baseOnly, setBaseOnly] = useState(true);
  const [items, setItems] = useState<PokedexSpecies[]>([]);
  const [total, setTotal] = useState(0);
  const [regionStats, setRegionStats] = useState({ regionTotal: 0, caughtCount: 0, seenCount: 0 });
  const [page, setPage] = useState(0);

  // Detail modal + navigation history stack (for clicking evolution chains)
  const [selected, setSelected] = useState<any | null>(null);
  const [historyStack, setHistoryStack] = useState<string[]>([]);
  const [detailShiny, setDetailShiny] = useState(false);
  const [previewLevel, setPreviewLevel] = useState(50);
  const [playingCry, setPlayingCry] = useState(false);
  const [moveFilterTab, setMoveFilterTab] = useState<'all' | 'levelup' | 'tm' | 'tutor' | 'egg' | 'event'>('all');
  const [moveSearch, setMoveSearch] = useState('');
  const [inspectedMove, setInspectedMove] = useState<any | null>(null);
  const [framingModalOpen, setFramingModalOpen] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Cheat Add-to-party form state
  const [addLevel, setAddLevel] = useState(35);
  const [addPartner, setAddPartner] = useState(false);
  const [addShiny, setAddShiny] = useState(false);
  const [addIllegalAb, setAddIllegalAb] = useState('');

  const isPixel = config.spriteStyle === 'pixel';
  const PAGE_SIZE = listOnly ? 96 : 48;

  useEffect(() => {
    api.getPokedexMeta().then(setMeta).catch(() => {});
  }, []);

  useEffect(() => {
    if (mainTab !== 'pokemon') return;
    const timer = setTimeout(async () => {
      const res = await api.searchPokedex({
        q: query,
        type: typeFilter,
        gen: region === '全国' ? genFilter : 0,
        region,
        collection: collectionFilter,
        saveId: currentSave?.id,
        baseOnly: region === '全国' ? baseOnly : true,
        offset: page * PAGE_SIZE,
        limit: PAGE_SIZE,
      });
      setItems(res.items);
      setTotal(res.total);
      setRegionStats({
        regionTotal: res.regionTotal,
        caughtCount: res.caughtCount,
        seenCount: res.seenCount,
      });
    }, 100);
    return () => clearTimeout(timer);
  }, [mainTab, query, typeFilter, genFilter, region, collectionFilter, currentSave?.id, currentSave?.state.party.length, currentSave?.state.box.length, baseOnly, page, PAGE_SIZE]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const loadSpeciesDetail = async (speciesId: string, opts?: { pushCurrentToHistory?: boolean; preserveLevel?: boolean }) => {
    try {
      const detail = await api.getSpeciesDetail(speciesId);
      if (opts?.pushCurrentToHistory && selected?.id && selected.id !== detail.id) {
        setHistoryStack(prev => [...prev.slice(-15), selected.id]);
      } else if (!opts?.pushCurrentToHistory) {
        setHistoryStack([]);
      }
      setSelected(detail);
      setInspectedMove(null);
      setMoveFilterTab('all');
      setMoveSearch('');
      if (!opts?.preserveLevel) {
        setDetailShiny(false);
        setPreviewLevel(50);
        setAddLevel(35);
        setAddPartner(false);
        setAddShiny(false);
        setAddIllegalAb('');
      }
    } catch (err: any) {
      showToast(`读取宝可梦图鉴失败：${err?.message || err}`);
    }
  };

  const handleGoBackDetail = async () => {
    if (historyStack.length === 0) return;
    const prevId = historyStack[historyStack.length - 1];
    const nextStack = historyStack.slice(0, -1);
    try {
      const detail = await api.getSpeciesDetail(prevId);
      setHistoryStack(nextStack);
      setSelected(detail);
      setInspectedMove(null);
    } catch {
      setHistoryStack(nextStack);
    }
  };

  const handlePlayCry = (cryId: number) => {
    if (!cryId) return;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    const sources = [
      `https://cdn.jsdelivr.net/gh/xianjiu0926/Pokemon@main/cries/${cryId}.ogg`,
      `https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest/${cryId}.ogg`,
      `https://raw.githubusercontent.com/xianjiu0926/Pokemon/main/cries/${cryId}.ogg`,
    ];
    let idx = 0;
    const tryPlay = () => {
      if (idx >= sources.length) {
        setPlayingCry(false);
        showToast('叫声音频加载失败（请检查网络连接）');
        return;
      }
      const audio = new Audio(sources[idx++]);
      audioRef.current = audio;
      setPlayingCry(true);
      audio.onended = () => setPlayingCry(false);
      audio.onerror = () => tryPlay();
      audio.play().catch(() => tryPlay());
    };
    tryPlay();
  };

  const handleAddToParty = async () => {
    if (!currentSave || !selected) return;
    const updated = await api.addPokemonToSave(currentSave.id, {
      speciesId: selected.id,
      level: addLevel,
      isPartner: addPartner,
      shiny: addShiny,
      abilityId: addIllegalAb.trim() || undefined,
    });
    setCurrentSave(updated);
    showToast(`已将 Lv.${addLevel} ${addPartner ? '搭档' : ''}${selected.nameCn} 加入${updated.state.party.length <= 6 ? '同行队伍' : '电脑盒子'}！`);
    setSelected(null);
  };

  const renderWeaknessRow = (label: string, color: string, list: string[]) => {
    if (!list || list.length === 0) return null;
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '3px 0' }}>
        <span style={{ minWidth: 62, fontSize: 11.5, fontWeight: 800, color }}>{label}</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {list.map(t => (
            <span key={t} className="type-pill" style={{ background: TYPE_COLORS[t] || '#64748b', fontSize: 10.5 }}>
              {TYPE_CN[t] || t}
            </span>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="page-scroll">
      <div style={{ maxWidth: 1320, margin: '0 auto' }}>
        {/* Top Encyclopedia Mode Bar */}
        <div className="page-canvas-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
          <div>
            <h2 style={{ margin: 0, color: 'var(--text-on-app)' }}>📘 宝可梦全能图鉴大百科</h2>
            <div style={{ fontSize: 12, color: 'var(--text-on-app-secondary)', marginTop: 2 }}>
              内置全国 + 13 大地区图鉴 · 全形态切换 · 官方叫声 · 等级能力区间 · 属性相克 · 中文进化链 · 全招式 / 特性 / 道具百科
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {(
              [
                ['pokemon', BookOpen, `宝可梦图鉴`],
                ['moves', Zap, `招式百科 (${meta?.movesCount ?? 935})`],
                ['abilities', Sparkles, `特性百科 (${meta?.abilitiesCount ?? 319})`],
                ['items', Backpack, `道具百科 (${meta?.itemsCount ?? 585})`],
                ['typechart', Shield, `属性克制表`],
              ] as const
            ).map(([k, Icon, label]) => (
              <button
                key={k}
                type="button"
                className={`btn ${mainTab === k ? 'btn-primary' : ''}`}
                style={{ padding: '6px 11px', fontSize: 12.5 }}
                onClick={() => setMainTab(k)}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
        </div>

        {/* ==================== SUB-TABS: MOVES / ABILITIES / ITEMS / TYPECHART ==================== */}
        {mainTab === 'moves' && <MovesEncyclopediaTab />}
        {mainTab === 'abilities' && <AbilitiesEncyclopediaTab />}
        {mainTab === 'items' && <ItemsEncyclopediaTab />}
        {mainTab === 'typechart' && <TypeChartCalculatorTab />}

        {/* ==================== MAIN TAB: POKEMON DEX ==================== */}
        {mainTab === 'pokemon' && (
          <>
            {/* Regional Dex Tabs + Collection Progress */}
            <div className="card" style={{ padding: 11, marginBottom: 12, display: 'flex', flexDirection: 'column', gap: 9 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {(meta?.regions || [{ name: '全国', count: 1025 }]).map(r => (
                  <button
                    key={r.name}
                    type="button"
                    className={`btn ${region === r.name ? 'btn-primary' : ''}`}
                    style={{ padding: '4px 10px', fontSize: 12 }}
                    onClick={() => {
                      setRegion(r.name);
                      setPage(0);
                    }}
                  >
                    {r.name} <span style={{ opacity: 0.72, fontSize: 11 }}>({r.count})</span>
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, fontSize: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 800, color: 'var(--accent)' }}>📍 {region}图鉴进度：</span>
                  <span>
                    <strong style={{ color: 'var(--success)' }}>已捕捉 {regionStats.caughtCount}</strong> ·{' '}
                    <strong style={{ color: 'var(--accent)' }}>已见过 {regionStats.seenCount}</strong> ·{' '}
                    总数 <strong>{regionStats.regionTotal}</strong>
                  </span>
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={`btn ${!silhouetteMode ? 'btn-primary' : ''}`}
                    style={{ padding: '3px 9px', fontSize: 11.5 }}
                    title="直接展示全部宝可梦并高亮已捕捉/已见过进度"
                    onClick={() => setSilhouetteMode(false)}
                  >
                    <Eye size={12} /> 百科全览
                  </button>
                  <button
                    type="button"
                    className={`btn ${silhouetteMode ? 'btn-gold' : ''}`}
                    style={{ padding: '3px 9px', fontSize: 11.5 }}
                    title="经典收集模式：未见过的宝可梦显示黑色剪影与 ？？？"
                    onClick={() => setSilhouetteMode(true)}
                  >
                    <Trophy size={12} /> 收集剪影
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '3px 9px', fontSize: 11.5 }}
                    onClick={() => {
                      setListOnly(v => !v);
                      setPage(0);
                    }}
                  >
                    {listOnly ? <><Grid size={12} /> 缩略图</> : <><List size={12} /> 仅列表</>}
                  </button>
                </div>
              </div>
            </div>

            {/* Search & Filters */}
            <div className="card" style={{ padding: 11, display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14, alignItems: 'center' }}>
              <div style={{ flex: '1 1 220px', position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: 10, top: 10, opacity: 0.6 }} />
                <input
                  className="input"
                  style={{ paddingLeft: 30 }}
                  placeholder="搜索中文名、英文名、图鉴编号或分类（如 烈咬陆鲨 / 387 / 嫩叶）..."
                  value={query}
                  onChange={e => {
                    setQuery(e.target.value);
                    setPage(0);
                  }}
                />
              </div>

              <div style={{ display: 'flex', gap: 4 }}>
                {(
                  [
                    ['all', '全部'],
                    ['caught', '已捕捉'],
                    ['seen', '已见过'],
                    ['unknown', '未见过'],
                  ] as const
                ).map(([cf, label]) => (
                  <button
                    key={cf}
                    type="button"
                    className={`btn ${collectionFilter === cf ? 'btn-primary' : ''}`}
                    style={{ padding: '5px 9px', fontSize: 11.5 }}
                    onClick={() => {
                      setCollectionFilter(cf);
                      setPage(0);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <select
                className="select"
                style={{ width: 120 }}
                value={typeFilter}
                onChange={e => {
                  setTypeFilter(e.target.value);
                  setPage(0);
                }}
              >
                <option value="">全部属性</option>
                {TYPES_LIST.map(t => (
                  <option key={t} value={t}>{TYPE_CN[t]}</option>
                ))}
              </select>

              {region === '全国' && (
                <>
                  <select
                    className="select"
                    style={{ width: 125 }}
                    value={genFilter}
                    onChange={e => {
                      setGenFilter(Number(e.target.value));
                      setPage(0);
                    }}
                  >
                    <option value={0}>全部世代</option>
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(g => (
                      <option key={g} value={g}>第 {g} 世代</option>
                    ))}
                  </select>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={!baseOnly}
                      onChange={e => {
                        setBaseOnly(!e.target.checked);
                        setPage(0);
                      }}
                    />
                    展开全部形态
                  </label>
                </>
              )}
            </div>

            {/* Grid / Compact List */}
            {items.length === 0 ? (
              <div className="card" style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>
                当前筛选条件下没有匹配的宝可梦条目。
              </div>
            ) : listOnly ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 6 }}>
                {items.map((sp, i) => {
                  const st = sp.collectionStatus || 'unknown';
                  const masked = silhouetteMode && st === 'unknown';
                  return (
                    <div
                      key={`${sp.id}_${sp.regionalNo || i}`}
                      className={`card dex-card-${st}`}
                      style={{
                        padding: '7px 10px',
                        cursor: masked ? 'not-allowed' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                      onClick={() => {
                        if (masked) {
                          showToast('收集剪影模式下未遇见的宝可梦暂未记录；切换「百科全览」可随时查阅！');
                          return;
                        }
                        loadSpeciesDetail(sp.id);
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                          #{sp.regionalNo || String(sp.num).padStart(4, '0')}
                        </span>
                        <strong style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {masked ? '？？？' : sp.nameCn}
                        </strong>
                      </div>
                      {!masked && (
                        <div style={{ display: 'flex', gap: 3, flexShrink: 0 }}>
                          {sp.types.map((t, ti) => (
                            <span key={t + ti} className="type-pill" style={{ background: TYPE_COLORS[t] || '#64748b', fontSize: 10 }}>
                              {sp.typesCn[ti] || t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="dex-grid">
                {items.map((sp, i) => {
                  const st = sp.collectionStatus || 'unknown';
                  const masked = silhouetteMode && st === 'unknown';
                  return (
                    <div
                      key={`${sp.id}_${sp.regionalNo || i}`}
                      className={`card dex-card-${st}`}
                      style={{
                        padding: 11,
                        cursor: masked ? 'not-allowed' : 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 5,
                      }}
                      onClick={() => {
                        if (masked) {
                          showToast('收集剪影模式下未遇见的宝可梦暂未记录；切换「百科全览」可随时查阅！');
                          return;
                        }
                        loadSpeciesDetail(sp.id);
                      }}
                    >
                      <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--text-muted)' }}>
                        <span>#{sp.regionalNo || String(sp.num).padStart(4, '0')}</span>
                        {st === 'caught' ? (
                          <span style={{ color: 'var(--success)', fontWeight: 800, fontSize: 10.5 }}>● 已捕捉</span>
                        ) : st === 'seen' ? (
                          <span style={{ color: 'var(--accent)', fontWeight: 800, fontSize: 10.5 }}>◎ 见过</span>
                        ) : (
                          <span>{masked ? '???' : `BST ${sp.bst}`}</span>
                        )}
                      </div>
                      <div style={masked ? { filter: 'brightness(0) opacity(0.42)' } : undefined}>
                        <PokemonSprite speciesId={sp.id} num={sp.num} pixel={isPixel} size={74} alt={masked ? '未知宝可梦' : sp.nameCn} />
                      </div>
                      <div style={{ fontWeight: 900, fontSize: 13.5, textAlign: 'center' }}>{masked ? '？？？' : sp.nameCn}</div>
                      {!masked && (
                        <div style={{ display: 'flex', gap: 4 }}>
                          {sp.types.map((t, ti) => (
                            <span key={t + ti} className="type-pill" style={{ background: TYPE_COLORS[t] || '#64748b' }}>
                              {sp.typesCn[ti] || t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pagination */}
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 18, alignItems: 'center' }}>
              <button className="btn" disabled={page <= 0} onClick={() => setPage(p => Math.max(0, p - 1))}>
                上一页
              </button>
              <span style={{ fontSize: 13 }}>
                第 {page + 1} / {Math.max(1, Math.ceil(total / PAGE_SIZE))} 页（共 {total} 条）
              </span>
              <button className="btn" disabled={(page + 1) * PAGE_SIZE >= total} onClick={() => setPage(p => p + 1)}>
                下一页
              </button>
            </div>
          </>
        )}
      </div>

      {/* ==================== FULL ENCYCLOPEDIA SPECIES DETAIL MODAL ==================== */}
      {selected && (
        <div className="modal-backdrop" style={{ zIndex: 1050 }} onClick={() => setSelected(null)}>
          <div
            className="modal-panel"
            style={{ width: 'min(860px, 95vw)', maxHeight: '90vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 13 }}
            onClick={e => e.stopPropagation()}
          >
            {/* Top Bar with Back Stack + Close */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {historyStack.length > 0 && (
                  <button type="button" className="btn" style={{ padding: '4px 9px', fontSize: 12 }} onClick={handleGoBackDetail}>
                    <ArrowLeft size={13} /> 返回上一只
                  </button>
                )}
                <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 700 }}>
                  全国图鉴 #{String(selected.num).padStart(4, '0')} · {selected.name} · 第 {selected.gen} 世代
                </span>
                {selected.isLegendary && <span className="tag-badge" style={{ color: 'var(--gold)', fontSize: 10.5 }}>✦ 传说</span>}
                {selected.isMythical && <span className="tag-badge" style={{ color: 'var(--purple)', fontSize: 10.5 }}>✦ 幻之宝可梦</span>}
                {selected.isBaby && <span className="tag-badge" style={{ fontSize: 10.5 }}>🥚 幼年</span>}
              </div>
              <button type="button" className="btn" style={{ padding: '4px 9px' }} onClick={() => setSelected(null)}>
                <X size={16} />
              </button>
            </div>

            {/* Multi-Form Switcher Bar (Same National Dex Number: Base / Mega / Regional / Gmax...) */}
            {selected.forms && selected.forms.length > 1 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {selected.forms.map((f: any) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`btn ${f.id === selected.id ? 'btn-primary' : ''}`}
                    style={{ padding: '4px 10px', fontSize: 11.5 }}
                    onClick={() => loadSpeciesDetail(f.id, { preserveLevel: true })}
                  >
                    {f.nameCn}
                  </button>
                ))}
              </div>
            )}

            {/* Hero Card: Clickable Shiny Preview + Cry + Core Ecology */}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(150px, 180px) 1fr', gap: 16, alignItems: 'center' }}>
              <div
                className="card"
                style={{
                  padding: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 8,
                  cursor: 'pointer',
                  position: 'relative',
                }}
                title="点击大图一键切换 普通 / ✦ 闪光 预览"
                onClick={() => setDetailShiny(s => !s)}
              >
                <span
                  className="tag-badge"
                  style={{
                    position: 'absolute',
                    top: 6,
                    right: 6,
                    fontSize: 10,
                    color: detailShiny ? 'var(--gold)' : 'var(--text-muted)',
                  }}
                >
                  {detailShiny ? '✦ 闪光' : '普通'}
                </span>
                <PokemonSprite speciesId={selected.id} num={selected.num} shiny={detailShiny} pixel={isPixel} size={114} />
                <button
                  type="button"
                  className={`btn ${playingCry ? 'btn-gold' : ''}`}
                  style={{ padding: '3px 10px', fontSize: 11.5, width: '100%' }}
                  onClick={e => {
                    e.stopPropagation();
                    handlePlayCry(selected.cryId || selected.num);
                  }}
                >
                  <Volume2 size={13} /> {playingCry ? '播放叫声中…' : '🔊 播放叫声'}
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '3px 10px', fontSize: 11, width: '100%' }}
                  title="单独微调该宝可梦在固定头像框内的放大倍率与居中偏移"
                  onClick={e => {
                    e.stopPropagation();
                    setFramingModalOpen(true);
                  }}
                >
                  🔍 调整显示范围
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <h2 style={{ margin: 0 }}>{selected.nameCn}</h2>
                  {selected.genusCn && (
                    <span className="tag-badge" style={{ fontSize: 11.5 }}>{selected.genusCn}</span>
                  )}
                  {selected.types.map((t: string, i: number) => (
                    <span key={t + i} className="type-pill" style={{ background: TYPE_COLORS[t] || '#64748b' }}>
                      {selected.typesCn[i]}
                    </span>
                  ))}
                </div>

                {selected.flavorCn && (
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.65 }}>
                    {selected.flavorCn}
                  </div>
                )}

                {/* Full Ecology Grid */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
                    gap: 6,
                    fontSize: 12,
                  }}
                >
                  <div className="card" style={{ padding: '6px 9px' }}>
                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>身高 / 体重</div>
                    <strong>{selected.heightm} m / {selected.weightkg} kg</strong>
                  </div>
                  <div className="card" style={{ padding: '6px 9px' }}>
                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>蛋组</div>
                    <strong>{(selected.eggGroupsCn || []).join(' / ') || '未发现'}</strong>
                  </div>
                  <div className="card" style={{ padding: '6px 9px' }}>
                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>捕获度（红白球满血）</div>
                    <strong>
                      {selected.catchRate != null
                        ? `${Math.min(100, Math.pow(selected.catchRate / 765, 0.75) * 100).toFixed(1)}% (捕获度 ${selected.catchRate})`
                        : '—'}
                    </strong>
                  </div>
                  <div className="card" style={{ padding: '6px 9px' }}>
                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>基础亲密 / 孵化步数</div>
                    <strong>{selected.baseHappiness ?? 50} · {selected.hatchSteps ?? 5120} 步</strong>
                  </div>
                </div>

                {/* Gender Ratio Bar */}
                {(() => {
                  const gr = formatGenderRatio(selected.genderRate);
                  return (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 11.5 }}>
                      <span style={{ color: 'var(--text-muted)' }}>性别比例：</span>
                      <strong>{gr.text}</strong>
                      {gr.malePct !== undefined && (
                        <div style={{ flex: 1, maxWidth: 160, height: 7, borderRadius: 999, overflow: 'hidden', display: 'flex', background: 'rgba(128,128,128,0.2)' }}>
                          <div style={{ width: `${gr.malePct}%`, background: '#38bdf8' }} />
                          <div style={{ width: `${gr.femalePct}%`, background: '#f472b6' }} />
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Type Defense Weaknesses & Resistances */}
            {selected.typeWeaknesses && (
              <div className="card" style={{ padding: 11 }}>
                <div style={{ fontWeight: 800, fontSize: 12.5, marginBottom: 4 }}>🛡️ 防御属性相克（弱点 / 抵抗 / 免疫）</div>
                {renderWeaknessRow('4× 极弱', 'var(--danger)', selected.typeWeaknesses.x4)}
                {renderWeaknessRow('2× 弱点', '#f97316', selected.typeWeaknesses.x2)}
                {renderWeaknessRow('½× 抵抗', 'var(--success)', selected.typeWeaknesses.x05)}
                {renderWeaknessRow('¼× 强抗', '#14b8a6', selected.typeWeaknesses.x025)}
                {renderWeaknessRow('0× 免疫', 'var(--purple)', selected.typeWeaknesses.x0)}
              </div>
            )}

            {/* Base Stats + Interactive Level Slider (Lv.1 ~ Lv.100 Min~Max Range) */}
            <div className="card" style={{ padding: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 8 }}>
                <strong style={{ fontSize: 13 }}>📊 六维种族值与能力区间（总和 BST {selected.bst}）</strong>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                  <span style={{ color: 'var(--text-muted)' }}>模拟等级</span>
                  <input
                    type="range"
                    min={1}
                    max={100}
                    value={previewLevel}
                    onChange={e => setPreviewLevel(Number(e.target.value))}
                    style={{ width: 130, cursor: 'pointer' }}
                  />
                  <strong style={{ minWidth: 42, color: 'var(--accent)' }}>Lv.{previewLevel}</strong>
                </div>
              </div>
              {(
                [
                  ['hp', 'HP', '#22c55e', true],
                  ['atk', '物攻', '#f97316', false],
                  ['def', '物防', '#eab308', false],
                  ['spa', '特攻', '#38bdf8', false],
                  ['spd', '特防', '#a855f7', false],
                  ['spe', '速度', '#ec4899', false],
                ] as const
              ).map(([k, label, col, isHp]) => {
                const v = selected.baseStats[k];
                const isShed = selected.num === 292;
                return (
                  <div
                    key={k}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '46px 38px 1fr 94px',
                      alignItems: 'center',
                      gap: 8,
                      marginBottom: 5,
                      fontSize: 12.5,
                    }}
                  >
                    <span style={{ fontWeight: 700 }}>{label}</span>
                    <strong style={{ textAlign: 'right' }}>{v}</strong>
                    <div className="mon-stat-bar-track">
                      <div className="mon-stat-bar-fill" style={{ width: `${Math.min(100, Math.round((v / 200) * 100))}%`, background: col }} />
                    </div>
                    <span style={{ textAlign: 'right', fontSize: 11.5, color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
                      {calcStatRangeAtLevel(v, previewLevel, isHp, isShed)}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Abilities (Normal vs Hidden) */}
            <div className="card" style={{ padding: 12 }}>
              <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 7 }}>✨ 特性一览</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {(selected.abilitiesDetailed || []).map((ab: any) => (
                  <div
                    key={ab.id}
                    style={{
                      padding: '7px 10px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-color)',
                      fontSize: 12,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <strong>{ab.nameCn}</strong>
                      <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>({ab.name})</span>
                      {ab.isHidden && (
                        <span className="tag-badge" style={{ fontSize: 10, color: 'var(--purple)' }}>隐藏特性</span>
                      )}
                    </div>
                    <div style={{ color: 'var(--text-secondary)', marginTop: 3, lineHeight: 1.5 }}>{ab.descCn}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Full Clickable Chinese Evolution Chain */}
            <div className="card" style={{ padding: 12 }}>
              <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 8 }}>🧬 进化链与形态分支（点击名称直接跳转查阅）</div>
              {selected.evolutionChain && selected.evolutionChain.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {selected.evolutionChain.map((step: any, idx: number) => {
                    const hlFrom = step.fromId === selected.id || step.fromNum === selected.num;
                    const hlTo = step.toId === selected.id || (!step.isFormChange && step.toNum === selected.num);
                    return (
                      <div key={idx} className="evo-chain-row">
                        <button
                          type="button"
                          className={`btn ${hlFrom ? 'btn-primary' : ''}`}
                          style={{ padding: '4px 9px', fontSize: 12 }}
                          disabled={!step.fromId}
                          onClick={() => step.fromId && loadSpeciesDetail(step.fromId, { pushCurrentToHistory: true })}
                        >
                          #{String(step.fromNum).padStart(3, '0')} {step.fromNameCn}
                        </button>
                        <div className="evo-chain-cond">
                          <span>→</span>
                          <span>{step.cond || '进化'}</span>
                          <span>→</span>
                        </div>
                        <button
                          type="button"
                          className={`btn ${hlTo ? 'btn-primary' : ''}`}
                          style={{ padding: '4px 9px', fontSize: 12 }}
                          disabled={!step.toId}
                          onClick={() => step.toId && loadSpeciesDetail(step.toId, { pushCurrentToHistory: true })}
                        >
                          #{String(step.toNum).padStart(3, '0')} {step.toNameCn}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>该宝可梦暂无进化链数据（独立形态或无进化）。</div>
              )}
            </div>

            {/* Cheat Mode Add-to-Party Panel */}
            {config.cheatMode && currentSave && (
              <div className="card" style={{ padding: 12, borderColor: 'var(--gold)' }}>
                <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 10, color: 'var(--gold)' }}>
                  <Sparkles size={14} style={{ verticalAlign: 'middle' }} /> [作弊模式] 将此宝可梦编入当前存档队伍（支持 搭档 &amp; 非法特性）
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                  <label style={{ fontSize: 12.5 }}>
                    等级：
                    <input
                      type="number"
                      className="input"
                      style={{ width: 70, display: 'inline-block', marginLeft: 4 }}
                      min={1}
                      max={100}
                      value={addLevel}
                      onChange={e => setAddLevel(Number(e.target.value))}
                    />
                  </label>
                  <label style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <input type="checkbox" checked={addPartner} onChange={e => setAddPartner(e.target.checked)} /> 设为搭档
                  </label>
                  <label style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <input
                      type="checkbox"
                      checked={addShiny}
                      onChange={e => {
                        setAddShiny(e.target.checked);
                        setDetailShiny(e.target.checked);
                      }}
                    />{' '}
                    闪光异色
                  </label>
                  <input
                    className="input"
                    style={{ width: 170 }}
                    placeholder="可选非法特性ID (如 hugepower)"
                    value={addIllegalAb}
                    onChange={e => setAddIllegalAb(e.target.value)}
                  />
                  <button className="btn btn-primary" onClick={handleAddToParty}>
                    <Plus size={14} /> 加入队伍
                  </button>
                </div>
              </div>
            )}

            {/* Full Learnset & Acquisition Methods + Clickable Move Inspector */}
            {selected.allMovesDetailed?.length > 0 && (() => {
              const counts = selected.moveMethodCounts || { all: selected.allMovesDetailed.length, levelup: 0, tm: 0, tutor: 0, egg: 0, event: 0 };
              const kw = moveSearch.trim().toLowerCase();
              const filteredMoves = (selected.allMovesDetailed as any[]).filter(mv => {
                if (moveFilterTab !== 'all' && !(mv.methods || []).includes(moveFilterTab)) return false;
                if (kw && !mv.nameCn.toLowerCase().includes(kw) && !mv.name.toLowerCase().includes(kw) && !mv.typeCn.includes(kw)) return false;
                return true;
              });
              const ownedMon = [...(currentSave?.state.party || []), ...(currentSave?.state.box || [])].find(
                p => p.speciesId === selected.id || p.nameCn === selected.nameCn,
              );

              const sendLearnIntentToStory = (mv: any) => {
                const monName = ownedMon?.nickname || ownedMon?.nameCn || selected.nameCn;
                const methods: string[] = mv.methods || [];
                const labels: string[] = mv.methodLabelsCn || [];
                // If player already owns a matching TM in bag and this move is TM-learnable, route directly to bag TM story action
                const bagEntries = Object.entries(currentSave?.state.bag || {}).filter(([, c]) => c > 0);
                const ownedTmKey = methods.includes('tm')
                  ? bagEntries.find(([k]) => {
                      const trimmed = k.trim();
                      const m = trimmed.match(/^(?:技能机|招式学习器|招式记录|TM\d*|TR\d*)\s*[·・:：\-_\s]+(.+)$/i);
                      if (!m) return false;
                      const movePart = m[1].trim().toLowerCase();
                      return movePart === String(mv.nameCn || '').toLowerCase() || movePart === String(mv.name || '').toLowerCase();
                    })?.[0]
                  : undefined;

                if (ownedTmKey) {
                  setPendingStoryDraft(
                    `我从背包里取出【${ownedTmKey}】，准备让【${monName}】学习招式【${mv.nameCn}】，请演绎学习过程并结算变量。`,
                  );
                  setSelected(null);
                  setTab('story');
                  showToast(`检测到背包已有「${ownedTmKey}」，已填入剧情使用行动！`);
                  return;
                }

                const howParts: string[] = [];
                if (methods.includes('tm')) howParts.push('寻找/购买对应技能机学习');
                if (methods.includes('tutor')) howParts.push('拜访城镇招式教学狂或导师传授');
                if (methods.includes('egg')) howParts.push('通过前辈切磋、模仿香草特训或培育屋指导领悟遗传招式');
                if (methods.includes('event')) howParts.push('通过特别秘境传承或专属特训领悟特别招式');
                const how = howParts.length > 0 ? howParts.join('，或') : '按原本途径学习';
                setPendingStoryDraft(
                  `我想安排${monName}按原版途径（${labels.join(' / ') || '全世代可学'}）${how}【${mv.nameCn}】。`,
                );
                setSelected(null);
                setTab('story');
                showToast(`已按原获得方式填入剧情学招行动：「${mv.nameCn}」`);
              };

              return (
                <div className="card" style={{ padding: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                    <div style={{ fontWeight: 800, fontSize: 13 }}>
                      📖 全世代（G1-G9）可学招式与原本获得方式（共 {counts.all} 招 · 点击招式查看详情）
                    </div>
                    <input
                      className="input"
                      style={{ width: 190, padding: '4px 8px', fontSize: 12 }}
                      placeholder="筛选招式名或属性..."
                      value={moveSearch}
                      onChange={e => setMoveSearch(e.target.value)}
                    />
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>
                    {(
                      [
                        ['all', `全部 (${counts.all})`],
                        ['levelup', `⬆️ 升级 (${counts.levelup})`],
                        ['tm', `💿 技能机 (${counts.tm})`],
                        ['tutor', `🎓 招式教学 (${counts.tutor})`],
                        ['egg', `🥚 遗传招式 (${counts.egg})`],
                        ...(counts.event > 0 ? ([['event', `✨ 特别/专属 (${counts.event})`]] as const) : []),
                      ] as const
                    ).map(([tk, label]) => (
                      <button
                        key={tk}
                        type="button"
                        className={`btn ${moveFilterTab === tk ? 'btn-primary' : ''}`}
                        style={{ padding: '4px 9px', fontSize: 11.5 }}
                        onClick={() => setMoveFilterTab(tk)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* Click-inspected Move Detail Card */}
                  {inspectedMove && (
                    <div
                      className="card"
                      style={{
                        padding: 10,
                        marginBottom: 8,
                        borderColor: 'var(--accent)',
                        background: 'var(--bg-subtle)',
                        fontSize: 12,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 13.5 }}>{inspectedMove.nameCn}</strong>
                          <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>({inspectedMove.name})</span>
                          <span className="type-pill" style={{ background: TYPE_COLORS[inspectedMove.type] || '#64748b', fontSize: 10.5 }}>
                            {inspectedMove.typeCn}
                          </span>
                          <span className="tag-badge" style={{ fontSize: 10.5 }}>{inspectedMove.categoryCn}</span>
                          {inspectedMove.gensLabel && (
                            <span className="tag-badge" style={{ fontSize: 10.5 }}>{inspectedMove.gensLabel}</span>
                          )}
                        </div>
                        <button type="button" className="btn" style={{ padding: '1px 6px', fontSize: 11 }} onClick={() => setInspectedMove(null)}>
                          ✕
                        </button>
                      </div>
                      <div style={{ marginTop: 5, display: 'flex', gap: 12, flexWrap: 'wrap', color: 'var(--text-secondary)' }}>
                        <span>威力：<strong>{inspectedMove.basePower || '—'}</strong></span>
                        <span>命中：<strong>{inspectedMove.accuracy === true ? '必中' : `${inspectedMove.accuracy}%`}</strong></span>
                        <span>PP：<strong>{inspectedMove.pp || '—'}</strong></span>
                        {inspectedMove.priority !== 0 && inspectedMove.priority != null && (
                          <span>优先度：<strong>{inspectedMove.priority > 0 ? `+${inspectedMove.priority}` : inspectedMove.priority}</strong></span>
                        )}
                      </div>
                      {(inspectedMove.methodLabelsCn || []).length > 0 && (
                        <div style={{ marginTop: 5, display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>获得方式：</span>
                          {(inspectedMove.methodLabelsCn as string[]).map(lb => (
                            <span key={lb} className="tag-badge" style={{ fontSize: 10.5 }}>{lb}</span>
                          ))}
                        </div>
                      )}
                      {inspectedMove.descCn && (
                        <div style={{ marginTop: 5, color: 'var(--text-primary)', lineHeight: 1.55 }}>{inspectedMove.descCn}</div>
                      )}
                    </div>
                  )}

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(244px, 1fr))', gap: 6, maxHeight: 300, overflowY: 'auto' }}>
                    {filteredMoves.map((mv: any) => {
                      const canStoryLearn = Boolean(
                        currentSave &&
                          (mv.methods || []).some((mt: string) => mt === 'tm' || mt === 'tutor' || mt === 'egg' || mt === 'event'),
                      );
                      const isInspected = inspectedMove?.id === mv.id;
                      return (
                        <div
                          key={mv.id}
                          style={{
                            padding: '6px 9px',
                            borderRadius: 'var(--radius-sm)',
                            border: `1px solid ${isInspected ? 'var(--accent)' : 'var(--border-color)'}`,
                            background: isInspected ? 'var(--bg-subtle)' : undefined,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 4,
                            fontSize: 12,
                            cursor: 'pointer',
                          }}
                          onClick={() => setInspectedMove(isInspected ? null : mv)}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                            <strong style={{ fontSize: 12.5 }}>{mv.nameCn}</strong>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              {mv.gensLabel && (
                                <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{mv.gensLabel}</span>
                              )}
                              <span className="type-pill" style={{ background: TYPE_COLORS[mv.type] || '#64748b', fontSize: 10 }}>
                                {mv.typeCn}
                              </span>
                            </div>
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                            {mv.categoryCn} · 威力 {mv.basePower || '—'} · 命中 {mv.accuracy === true ? '必中' : `${mv.accuracy}%`} · PP {mv.pp || '—'}
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
                              {(mv.methodLabelsCn || []).map((lb: string) => (
                                <span key={lb} className="tag-badge" style={{ fontSize: 10, padding: '1px 5px' }}>
                                  {lb}
                                </span>
                              ))}
                            </div>
                            {canStoryLearn && (
                              <button
                                type="button"
                                className="btn"
                                style={{ padding: '1px 6px', fontSize: 10 }}
                                title="按该招式原本获得方式填入剧情行动框，由剧情 LLM 演绎与内置骰子检定"
                                onClick={e => {
                                  e.stopPropagation();
                                  sendLearnIntentToStory(mv);
                                }}
                              >
                                去剧情学招
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
      {framingModalOpen && selected && (
        <SpriteFramingModal
          speciesId={selected.id}
          speciesNum={selected.num}
          nameCn={selected.nameCn}
          shiny={detailShiny}
          onClose={() => setFramingModalOpen(false)}
        />
      )}
    </div>
  );
};
