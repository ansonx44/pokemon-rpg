import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Compass, Disc, Search, Sparkles, X } from 'lucide-react';
import { ALL_POKEDEX_ITEMS_META } from '@shared/items-extra-meta';
import { TYPE_CN, TYPE_COLORS } from '@shared/constants';
import type { PokedexItem, PokedexMove } from '@shared/types';
import { api } from '../api';
import { useAppStore } from '../store';
import { ItemIcon } from './ItemIcon';
import { PokemonSprite } from './PokemonSprite';

export type EnrichedPokedexItem = PokedexItem & {
  locationHintCn?: string;
  isTm?: boolean;
  isPermanentTm?: boolean;
  moveId?: string;
  moveType?: string;
  moveTypeCn?: string;
  moveCategory?: string;
  moveCategoryCn?: string;
  basePower?: number;
  accuracy?: number | true;
  pp?: number;
};

interface ItemDetailModalProps {
  item?: EnrichedPokedexItem | null;
  move?: PokedexMove | null;
  onClose: () => void;
}

export const ItemDetailModal: React.FC<ItemDetailModalProps> = ({ item, move, onClose }) => {
  const currentSave = useAppStore(s => s.currentSave);
  const config = useAppStore(s => s.config);
  const isPixel = config.spriteStyle === 'pixel';

  const targetMoveId = item?.moveId || move?.id || '';
  const [learnerFilter, setLearnerFilter] = useState('');
  const [loadingLearners, setLoadingLearners] = useState(false);
  const [learnersData, setLearnersData] = useState<{
    move: PokedexMove;
    totalLearners: number;
    isPermanentTm: boolean;
    learners: {
      id: string;
      num: number;
      name: string;
      nameCn: string;
      types: string[];
      forme?: string;
      methods: string[];
      level?: number;
      methodLabelsCn: string[];
    }[];
    ownedLearners: {
      uid: string;
      speciesId: string;
      speciesNum?: number;
      nameCn: string;
      nickname?: string;
      level: number;
      inBox: boolean;
      alreadyLearned: boolean;
      methodLabelsCn: string[];
    }[];
  } | null>(null);

  useEffect(() => {
    if (!targetMoveId) {
      setLearnersData(null);
      return;
    }
    let cancelled = false;
    setLoadingLearners(true);
    api
      .getMoveLearners(targetMoveId, currentSave?.id)
      .then(res => {
        if (!cancelled) setLearnersData(res);
      })
      .catch(() => {
        if (!cancelled) setLearnersData(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingLearners(false);
      });
    return () => {
      cancelled = true;
    };
  }, [targetMoveId, currentSave?.id]);

  const itemMeta = item ? ALL_POKEDEX_ITEMS_META[item.id] : undefined;
  const resolvedMove = learnersData?.move || move || null;
  const isPermanentTm = item?.isPermanentTm ?? learnersData?.isPermanentTm ?? false;

  const filteredLearners = useMemo(() => {
    const list = learnersData?.learners || [];
    const q = learnerFilter.trim().toLowerCase();
    if (!q) return list.slice(0, 180);
    return list
      .filter(
        sp =>
          sp.nameCn.toLowerCase().includes(q) ||
          sp.name.toLowerCase().includes(q) ||
          String(sp.num).includes(q) ||
          sp.methodLabelsCn.some(m => m.toLowerCase().includes(q)),
      )
      .slice(0, 180);
  }, [learnersData, learnerFilter]);

  if (!item && !move) return null;

  return (
    <div
      className="modal-backdrop"
      style={{ zIndex: 1200 }}
      onClick={onClose}
    >
      <div
        className="modal-panel"
        style={{ maxWidth: 740, width: '94vw', maxHeight: '88vh', overflowY: 'auto', padding: 18 }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {item ? (
              <div
                className="card"
                style={{
                  width: 54,
                  height: 54,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <ItemIcon itemId={item.id} nameCn={item.nameCn} size={38} />
              </div>
            ) : (
              <div
                className="card"
                style={{
                  width: 48,
                  height: 48,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Disc size={24} color="var(--accent)" />
              </div>
            )}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0, fontSize: 17 }}>
                  {item ? item.nameCn : resolvedMove?.nameCn}
                </h3>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {item ? item.name : resolvedMove?.name}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                {item?.isPokeball && <span className="tag-badge">🔴 精灵球</span>}
                {item?.isBerry && <span className="tag-badge">🍒 树果（可用于宝芬料理）</span>}
                {Boolean(item?.megaStone || item?.zMove) && <span className="tag-badge">💎 进化石 / Z纯晶</span>}
                {itemMeta?.eq && <span className="tag-badge" style={{ color: 'var(--accent)' }}>🎒 可让宝可梦携带</span>}
                {item?.id?.startsWith('module_') && (
                  <span className="tag-badge" style={{ color: 'var(--purple)' }}>⌚ 世代便携终端扩展模块</span>
                )}
                {item?.isTm && (
                  <span
                    className="tag-badge"
                    style={{ color: isPermanentTm ? 'var(--success)' : 'var(--gold)' }}
                  >
                    {isPermanentTm ? '💿 经典技能机（永久复用）' : '📀 招式记录（单次消耗后解锁德文商店蓝图复刻）'}
                  </span>
                )}
                {!item && resolvedMove && (
                  <span className="tag-badge">⚔️ 招式详情与可习得宝可梦图鉴</span>
                )}
              </div>
            </div>
          </div>
          <button type="button" className="btn" style={{ padding: '5px 8px' }} onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* Item Effect Description */}
        {item && (
          <div className="card" style={{ padding: 12, marginBottom: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 5, display: 'flex', alignItems: 'center', gap: 6 }}>
              <BookOpen size={13} color="var(--accent)" /> 道具效果与机制说明
            </div>
            <div style={{ fontSize: 13, lineHeight: 1.65, color: 'var(--text-primary)' }}>
              {item.descCn || item.shortDesc || '暂无详细描述'}
            </div>
          </div>
        )}

        {/* Canonical Key-Item Acquisition Location Hint (ONLY shown in Pokedex Encyclopedia!) */}
        {item?.locationHintCn && (
          <div
            className="card"
            style={{
              padding: 12,
              marginBottom: 12,
              borderLeft: '3px solid var(--gold)',
              background: 'color-mix(in srgb, var(--gold) 8%, var(--bg-card))',
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--gold)', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Compass size={13} /> 原作重要道具获取地点 / 途径考据参考
            </div>
            <div style={{ fontSize: 12.5, lineHeight: 1.6, color: 'var(--text-primary)' }}>
              {item.locationHintCn}
            </div>
          </div>
        )}

        {/* Move Parameters Block (for TMs/TRs or direct Move inspection) */}
        {(resolvedMove || item?.isTm) && (
          <div className="card" style={{ padding: 12, marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
              <strong style={{ fontSize: 13.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Sparkles size={14} color="var(--accent)" />
                招式参数：{resolvedMove?.nameCn || item?.nameCn?.replace(/^(技能机|招式记录)·/, '')}
              </strong>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                {(resolvedMove?.type || item?.moveType) && (
                  <span
                    className="type-pill"
                    style={{
                      background: TYPE_COLORS[(resolvedMove?.type || item?.moveType) as string] || '#64748b',
                      fontSize: 11.5,
                    }}
                  >
                    {resolvedMove?.typeCn || item?.moveTypeCn || TYPE_CN[(resolvedMove?.type || item?.moveType) as string]}
                  </span>
                )}
                {(resolvedMove?.categoryCn || item?.moveCategoryCn) && (
                  <span className="tag-badge" style={{ fontSize: 11 }}>
                    {resolvedMove?.categoryCn || item?.moveCategoryCn}
                  </span>
                )}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 6 }}>
              <span>威力：<strong style={{ color: 'var(--text-primary)' }}>{(resolvedMove?.basePower ?? item?.basePower) || '—'}</strong></span>
              <span>
                命中：
                <strong style={{ color: 'var(--text-primary)' }}>
                  {(resolvedMove?.accuracy ?? item?.accuracy) === true
                    ? '必中'
                    : `${resolvedMove?.accuracy ?? item?.accuracy ?? 100}%`}
                </strong>
              </span>
              <span>PP：<strong style={{ color: 'var(--text-primary)' }}>{resolvedMove?.pp ?? item?.pp ?? '—'}</strong></span>
              {resolvedMove && resolvedMove.priority !== 0 && (
                <span style={{ color: resolvedMove.priority > 0 ? 'var(--gold)' : 'var(--danger)', fontWeight: 700 }}>
                  优先度 {resolvedMove.priority > 0 ? `+${resolvedMove.priority}` : resolvedMove.priority}
                </span>
              )}
            </div>
            {resolvedMove?.descCn && (
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                {resolvedMove.descCn}
              </div>
            )}
          </div>
        )}

        {/* Current Save Owned Learners + Full National Dex Learners */}
        {targetMoveId && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {loadingLearners ? (
              <div className="card" style={{ padding: 16, textAlign: 'center', fontSize: 12.5, color: 'var(--text-muted)' }}>
                正在检索全国图鉴可习得该招式的宝可梦名单…
              </div>
            ) : learnersData ? (
              <>
                {currentSave && (
                  <div className="card" style={{ padding: 12 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 800, marginBottom: 8 }}>
                      🎯 当前存档队伍 / 电脑盒子中可习得的伙伴（{learnersData.ownedLearners.length} 只）
                    </div>
                    {learnersData.ownedLearners.length === 0 ? (
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        当前队伍与电脑盒子中暂无可习得此招式的宝可梦。
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {learnersData.ownedLearners.map(mon => (
                          <div
                            key={mon.uid}
                            className="card"
                            style={{
                              padding: '6px 10px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 8,
                              borderColor: mon.alreadyLearned ? 'var(--success)' : 'var(--border-color)',
                            }}
                          >
                            <PokemonSprite speciesId={mon.speciesId} num={mon.speciesNum} pixel={isPixel} size={34} />
                            <div>
                              <div style={{ fontSize: 12, fontWeight: 800 }}>
                                {mon.nickname || mon.nameCn}{' '}
                                <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500 }}>
                                  Lv.{mon.level} · {mon.inBox ? '盒中' : '同行'}
                                </span>
                              </div>
                              <div style={{ fontSize: 10.5, color: mon.alreadyLearned ? 'var(--success)' : 'var(--text-secondary)' }}>
                                {mon.alreadyLearned ? '✓ 已掌握该招式' : mon.methodLabelsCn.join(' / ')}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 13 }}>
                      📖 全国图鉴可学习宝可梦（共 {learnersData.totalLearners} 种）
                    </strong>
                    <div style={{ position: 'relative', width: 230 }}>
                      <Search size={13} style={{ position: 'absolute', left: 9, top: 8, opacity: 0.6 }} />
                      <input
                        className="input"
                        style={{ paddingLeft: 28, paddingRight: 8, paddingTop: 4, paddingBottom: 4, fontSize: 12 }}
                        placeholder="筛选宝可梦或途径（如 蛋招式）..."
                        value={learnerFilter}
                        onChange={e => setLearnerFilter(e.target.value)}
                      />
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))',
                      gap: 7,
                      maxHeight: 310,
                      overflowY: 'auto',
                      paddingRight: 2,
                    }}
                  >
                    {filteredLearners.map(sp => (
                      <div
                        key={sp.id}
                        className="card"
                        style={{ padding: '6px 8px', display: 'flex', alignItems: 'center', gap: 8 }}
                      >
                        <PokemonSprite speciesId={sp.id} num={sp.num} pixel={isPixel} size={36} alt={sp.nameCn} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            <span style={{ fontSize: 10.5, color: 'var(--text-muted)', marginRight: 4 }}>
                              #{String(sp.num).padStart(3, '0')}
                            </span>
                            {sp.nameCn}
                          </div>
                          <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap', marginTop: 2 }}>
                            {sp.methodLabelsCn.slice(0, 3).map(lb => (
                              <span key={lb} className="tag-badge" style={{ fontSize: 9.5, padding: '0 4px' }}>
                                {lb}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  {learnersData.totalLearners > filteredLearners.length && (
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center' }}>
                      当前展示前 {filteredLearners.length} 种，可在右上角输入名称进一步精准筛选。
                    </div>
                  )}
                </div>
              </>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
};
