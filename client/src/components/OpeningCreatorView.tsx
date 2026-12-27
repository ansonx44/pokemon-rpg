import React, { useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  Plus,
  Trash2,
  ChevronRight,
  ChevronLeft,
  Rocket,
  Save,
  Wand2,
  Search,
  Edit3,
} from 'lucide-react';
import {
  ALL_REGIONS_CITIES,
  BUILTIN_AURAS,
  CREATOR_IDENTITY_GROUPS,
  NATURES_CN,
  TYPE_CN,
  evaluateIvPotential,
  getDefaultAiAuraRankByIdentity,
  getPartnerTierByCommandLevel,
  getPartnerTierLabelCn,
  getStartingCommandLevelByIdentity,
  isAiProviderConfigured,
} from '@shared/constants';
import type {
  AuraHookType,
  AuraMode,
  AuraRank,
  AuraSpec,
  OpeningConfig,
  OpeningPokemonDraft,
  PartnerTier,
  PokedexSpecies,
  StatKey,
} from '@shared/types';
import { api } from '../api';
import { useAppStore } from '../store';
import { ItemIcon } from './ItemIcon';
import { PokemonSprite } from './PokemonSprite';

const STAT_LABELS: { key: StatKey; label: string }[] = [
  { key: 'hp', label: 'HP' },
  { key: 'atk', label: '物攻' },
  { key: 'def', label: '物防' },
  { key: 'spa', label: '特攻' },
  { key: 'spd', label: '特防' },
  { key: 'spe', label: '速度' },
];

const ALL_TYPES = Object.keys(TYPE_CN).filter(t => t !== 'Stellar');
const ALL_NATURES = Object.keys(NATURES_CN);

/** Roll realistic 1d100 potential IVs matching backend rollPokemonPotentialIvs */
function rollDraftPotentialIvs(): { hp: number; atk: number; def: number; spa: number; spd: number; spe: number } {
  const roll = Math.floor(Math.random() * 100) + 1;
  let guaranteedV = 0;
  let floorVal = 0;
  if (roll === 100) {
    guaranteedV = 6;
    floorVal = 31;
  } else if (roll >= 98) {
    guaranteedV = 5;
    floorVal = 18;
  } else if (roll >= 91) {
    guaranteedV = 4;
    floorVal = 14;
  } else if (roll >= 76) {
    guaranteedV = 3;
    floorVal = 10;
  } else if (roll >= 46) {
    guaranteedV = 2;
    floorVal = 6;
  }
  const randStat = () => floorVal + Math.floor(Math.random() * (32 - floorVal));
  const ivs = { hp: randStat(), atk: randStat(), def: randStat(), spa: randStat(), spd: randStat(), spe: randStat() };
  if (guaranteedV > 0) {
    const keys: StatKey[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
    for (let i = keys.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [keys[i], keys[j]] = [keys[j], keys[i]];
    }
    for (let i = 0; i < guaranteedV; i++) ivs[keys[i]] = 31;
  }
  return ivs;
}

function makeEmptyDraft(defaultSpecies = 'pikachu'): OpeningPokemonDraft {
  return {
    uid: `draft_${Math.random().toString(36).slice(2, 9)}`,
    speciesId: defaultSpecies,
    customSpeciesName: '',
    nickname: '',
    gender: Math.random() < 0.5 ? 'M' : 'F',
    level: 5,
    nature: ALL_NATURES[Math.floor(Math.random() * ALL_NATURES.length)] || 'Hardy',
    abilityId: '',
    customAbilityName: '',
    isIllegalAbility: false,
    itemId: '',
    customItemName: '',
    moves: ['', '', '', ''],
    ivs: rollDraftPotentialIvs(),
    evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    happiness: 70,
    shiny: false,
    isPartner: false,
    partnerTier: 'elite',
    teraType: 'Normal',
    notes: '',
  };
}

/** Rich per-Pokemon editor: supports searching all 1416 species/935 moves/319 abilities/585 items AND custom free-text */
const PokemonDraftCard: React.FC<{
  title: string;
  draft: OpeningPokemonDraft;
  isPixel: boolean;
  onChange: (next: OpeningPokemonDraft) => void;
  onRemove?: () => void;
}> = ({ title, draft, isPixel, onChange, onRemove }) => {
  const [speciesSearch, setSpeciesSearch] = useState('');
  const [speciesResults, setSpeciesResults] = useState<PokedexSpecies[]>([]);
  const [speciesDetail, setSpeciesDetail] = useState<any | null>(null);
  const [useCustomSpecies, setUseCustomSpecies] = useState(Boolean(draft.customSpeciesName));

  const [moveSearchIdx, setMoveSearchIdx] = useState<number | null>(null);
  const [moveQuery, setMoveQuery] = useState('');
  const [moveResults, setMoveResults] = useState<any[]>([]);

  const [abilityQuery, setAbilityQuery] = useState('');
  const [abilityResults, setAbilityResults] = useState<any[]>([]);
  const [itemQuery, setItemQuery] = useState('');
  const [itemResults, setItemResults] = useState<any[]>([]);
  const [showAdvanced, setShowAdvanced] = useState(true);

  useEffect(() => {
    if (!draft.speciesId || useCustomSpecies) return;
    api
      .getSpeciesDetail(draft.speciesId)
      .then(d => {
        setSpeciesDetail(d);
        if (!draft.abilityId && d.abilitiesDetailed?.[0]) {
          onChange({
            ...draft,
            abilityId: d.abilitiesDetailed[0].id,
            teraType: d.types?.[0] || 'Normal',
          });
        }
      })
      .catch(() => {});
  }, [draft.speciesId, useCustomSpecies]);

  useEffect(() => {
    if (!speciesSearch.trim()) {
      setSpeciesResults([]);
      return;
    }
    const t = setTimeout(() => {
      api.searchPokedex({ q: speciesSearch, limit: 12 }).then(r => setSpeciesResults(r.items)).catch(() => {});
    }, 150);
    return () => clearTimeout(t);
  }, [speciesSearch]);

  useEffect(() => {
    if (moveSearchIdx === null || !moveQuery.trim()) {
      setMoveResults([]);
      return;
    }
    const t = setTimeout(() => {
      api.searchMoves(moveQuery, 12).then(r => setMoveResults(r.items)).catch(() => {});
    }, 150);
    return () => clearTimeout(t);
  }, [moveSearchIdx, moveQuery]);

  useEffect(() => {
    if (!abilityQuery.trim()) {
      setAbilityResults([]);
      return;
    }
    const t = setTimeout(() => {
      api.searchAbilities(abilityQuery, 12).then(r => setAbilityResults(r.items)).catch(() => {});
    }, 150);
    return () => clearTimeout(t);
  }, [abilityQuery]);

  useEffect(() => {
    if (!itemQuery.trim()) {
      setItemResults([]);
      return;
    }
    const t = setTimeout(() => {
      api.searchItems(itemQuery, 12).then(r => setItemResults(r.items)).catch(() => {});
    }, 150);
    return () => clearTimeout(t);
  }, [itemQuery]);

  const evTotal = STAT_LABELS.reduce((acc, s) => acc + (Number(draft.evs[s.key]) || 0), 0);

  const autoFillMovesByLevel = () => {
    if (!speciesDetail?.levelUpMovesDetailed) return;
    const learned = speciesDetail.levelUpMovesDetailed
      .filter((m: any) => m.level <= draft.level)
      .slice(-4)
      .map((m: any) => m.nameCn || m.id);
    const padded = [learned[0] || '', learned[1] || '', learned[2] || '', learned[3] || ''];
    onChange({ ...draft, moves: padded });
  };

  return (
    <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {!useCustomSpecies && (
            <PokemonSprite
              speciesId={draft.speciesId}
              num={speciesDetail?.num || 25}
              shiny={draft.shiny}
              pixel={isPixel}
              size={52}
            />
          )}
          <div>
            <strong style={{ fontSize: 14 }}>
              {title} · {useCustomSpecies ? (draft.customSpeciesName || '自定义宝可梦') : (speciesDetail?.nameCn || draft.speciesId)}
            </strong>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
              Lv.{draft.level} · {NATURES_CN[draft.nature]?.cn || draft.nature} · 亲密 {draft.happiness}
              {draft.isPartner ? ' · ★搭档' : ''}
              {draft.shiny ? ' · ✨闪光' : ''}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            className="btn"
            style={{ padding: '4px 8px', fontSize: 11.5 }}
            onClick={() => setShowAdvanced(s => !s)}
          >
            {showAdvanced ? '收起详细项' : '展开招式/IV/EV'}
          </button>
          {onRemove && (
            <button type="button" className="btn" style={{ padding: '4px 8px' }} onClick={onRemove}>
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Species Selector: Full 1416 Pokedex search OR Custom free text */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, alignItems: 'end' }}>
        {useCustomSpecies ? (
          <div>
            <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>自定义宝可梦种族名（支持 DIY 物种）</label>
            <input
              className="input"
              value={draft.customSpeciesName || ''}
              onChange={e => onChange({ ...draft, customSpeciesName: e.target.value })}
              placeholder="输入任意自定义或特殊形态宝可梦名..."
            />
          </div>
        ) : (
          <div style={{ position: 'relative' }}>
            <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>
              从全世代 1416 宝可梦图鉴检索选择（当前：{speciesDetail?.nameCn || draft.speciesId}）
            </label>
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: 9, top: 10, opacity: 0.6 }} />
              <input
                className="input"
                style={{ paddingLeft: 30 }}
                value={speciesSearch}
                onChange={e => setSpeciesSearch(e.target.value)}
                placeholder="搜中文/英文/编号（如 烈咬陆鲨 / 伊布 / 苍响 / 658）..."
              />
            </div>
            {speciesResults.length > 0 && (
              <div
                className="card"
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: '100%',
                  zIndex: 30,
                  maxHeight: 220,
                  overflowY: 'auto',
                  padding: 4,
                  background: 'var(--bg-panel-solid)',
                }}
              >
                {speciesResults.map(sp => (
                  <button
                    key={sp.id}
                    type="button"
                    className="btn"
                    style={{ width: '100%', justifyContent: 'space-between', marginBottom: 3, padding: '5px 8px', fontSize: 12 }}
                    onClick={() => {
                      onChange({
                        ...draft,
                        speciesId: sp.id,
                        customSpeciesName: '',
                        abilityId: (sp.abilities[0] || '').toLowerCase().replace(/[^a-z0-9]/g, ''),
                        teraType: sp.types[0] || 'Normal',
                      });
                      setSpeciesSearch('');
                      setSpeciesResults([]);
                    }}
                  >
                    <span>
                      #{sp.num} <strong>{sp.nameCn}</strong> <small style={{ opacity: 0.7 }}>{sp.name}</small>
                    </span>
                    <small>{sp.typesCn.join('/')} · BST {sp.bst}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          className={`btn ${useCustomSpecies ? 'btn-gold' : ''}`}
          style={{ padding: '8px 10px', fontSize: 12 }}
          onClick={() => setUseCustomSpecies(v => !v)}
        >
          <Edit3 size={13} /> {useCustomSpecies ? '切回图鉴选择' : '自定义手填物种'}
        </button>
      </div>

      {/* Core Row: Nickname / Level / Gender / Nature / Tera / Happiness */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8 }}>
        <div>
          <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 2 }}>昵称（可选）</label>
          <input className="input" value={draft.nickname || ''} onChange={e => onChange({ ...draft, nickname: e.target.value })} placeholder="默认种族名" />
        </div>
        <div>
          <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 2 }}>等级 (1-100)</label>
          <input
            className="input"
            type="number"
            min={1}
            max={100}
            value={draft.level}
            onChange={e => onChange({ ...draft, level: Math.max(1, Math.min(100, Number(e.target.value) || 1)) })}
          />
        </div>
        <div>
          <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 2 }}>性别</label>
          <select className="select" value={draft.gender} onChange={e => onChange({ ...draft, gender: e.target.value as any })}>
            <option value="M">♂ 雄性</option>
            <option value="F">♀ 雌性</option>
            <option value="N">无性别</option>
          </select>
        </div>
        <div>
          <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 2 }}>性格 (全25种)</label>
          <select className="select" value={draft.nature} onChange={e => onChange({ ...draft, nature: e.target.value })}>
            {ALL_NATURES.map(n => {
              const info = NATURES_CN[n];
              const mod = info.plus ? ` (+${info.plus.toUpperCase()}/-${info.minus?.toUpperCase()})` : ' (平衡)';
              return (
                <option key={n} value={n}>
                  {info.cn}{mod}
                </option>
              );
            })}
          </select>
        </div>
        <div>
          <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 2 }}>太晶属性</label>
          <select className="select" value={draft.teraType} onChange={e => onChange({ ...draft, teraType: e.target.value })}>
            {ALL_TYPES.map(t => (
              <option key={t} value={t}>
                {TYPE_CN[t]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 2 }}>初始亲密度</label>
          <input
            className="input"
            type="number"
            min={0}
            max={255}
            value={draft.happiness}
            onChange={e => onChange({ ...draft, happiness: Math.max(0, Math.min(255, Number(e.target.value) || 0)) })}
          />
        </div>
      </div>

      {/* Flags: Shiny / Partner / Tier / Illegal Ability */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', fontSize: 12.5 }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <input type="checkbox" checked={draft.shiny} onChange={e => onChange({ ...draft, shiny: e.target.checked })} /> ✨ 闪光异色
        </label>
        <label
          style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
          title="初始宝可梦默认并非搭档（潜力靠 Roll）；旅途中亲密度≥200 触发羁绊后可觉醒为搭档"
        >
          <input type="checkbox" checked={draft.isPartner} onChange={e => onChange({ ...draft, isPartner: e.target.checked })} /> ★ 搭档宝可梦（非必选，默认旅途觉醒）
        </label>
        {draft.isPartner && (
          <select
            className="select"
            style={{ width: 150, padding: '4px 6px', fontSize: 12 }}
            value={draft.partnerTier}
            onChange={e => onChange({ ...draft, partnerTier: e.target.value as PartnerTier })}
          >
            <option value="iv31">初觉醒 (满IV)</option>
            <option value="elite">精英档 (510/+10)</option>
            <option value="gym">馆主档 (540/+20)</option>
            <option value="e4">天王档 (570/+30)</option>
            <option value="champion">冠军档 (600/+40)</option>
          </select>
        )}
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <input
            type="checkbox"
            checked={Boolean(draft.isIllegalAbility)}
            onChange={e => onChange({ ...draft, isIllegalAbility: e.target.checked })}
          />
          ⚡ 允许非法/特殊特性（全民Mega保留）
        </label>
      </div>

      {showAdvanced && (
        <>
          {/* Ability & Held Item */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div style={{ position: 'relative' }}>
              <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>
                特性（可点选本种合法特性，也可搜索全319特性或直接手填自定义）
              </label>
              {speciesDetail?.abilitiesDetailed?.length > 0 && (
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 4 }}>
                  {speciesDetail.abilitiesDetailed.map((ab: any) => (
                    <button
                      key={ab.id}
                      type="button"
                      className={`btn ${draft.abilityId === ab.id ? 'btn-primary' : ''}`}
                      style={{ padding: '2px 7px', fontSize: 11 }}
                      onClick={() => onChange({ ...draft, abilityId: ab.id, customAbilityName: '' })}
                    >
                      {ab.nameCn}
                    </button>
                  ))}
                </div>
              )}
              <input
                className="input"
                value={draft.customAbilityName || abilityQuery || draft.abilityId}
                onChange={e => {
                  setAbilityQuery(e.target.value);
                  onChange({ ...draft, abilityId: e.target.value, customAbilityName: e.target.value });
                }}
                placeholder="搜全特性或直接手填（如 大力士 / hugepower）..."
              />
              {abilityResults.length > 0 && (
                <div className="card" style={{ position: 'absolute', left: 0, right: 0, top: '100%', zIndex: 25, maxHeight: 160, overflowY: 'auto', padding: 4, background: 'var(--bg-panel-solid)' }}>
                  {abilityResults.map(a => (
                    <button
                      key={a.id}
                      type="button"
                      className="btn"
                      style={{ width: '100%', justifyContent: 'space-between', marginBottom: 2, padding: '4px 7px', fontSize: 11.5 }}
                      onClick={() => {
                        onChange({ ...draft, abilityId: a.id, customAbilityName: a.nameCn });
                        setAbilityQuery('');
                        setAbilityResults([]);
                      }}
                    >
                      <strong>{a.nameCn}</strong>
                      <small style={{ opacity: 0.7 }}>{a.id}</small>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div style={{ position: 'relative' }}>
              <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>
                携带道具（可搜全585道具或直接手填，留空为无）
              </label>
              <input
                className="input"
                value={draft.customItemName || itemQuery || draft.itemId}
                onChange={e => {
                  setItemQuery(e.target.value);
                  onChange({ ...draft, itemId: e.target.value, customItemName: e.target.value });
                }}
                placeholder="如 气势披带 / 生命宝珠 / 吃剩的东西 / 留空..."
              />
              {itemResults.length > 0 && (
                <div className="card" style={{ position: 'absolute', left: 0, right: 0, top: '100%', zIndex: 25, maxHeight: 160, overflowY: 'auto', padding: 4, background: 'var(--bg-panel-solid)' }}>
                  {itemResults.map(it => (
                    <button
                      key={it.id}
                      type="button"
                      className="btn"
                      style={{ width: '100%', justifyContent: 'space-between', marginBottom: 2, padding: '4px 7px', fontSize: 11.5 }}
                      onClick={() => {
                        onChange({ ...draft, itemId: it.id, customItemName: it.nameCn });
                        setItemQuery('');
                        setItemResults([]);
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <ItemIcon itemId={it.id} nameCn={it.nameCn} size={20} />
                        <strong>{it.nameCn}</strong>
                      </span>
                      <small style={{ opacity: 0.7 }}>{it.id}</small>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 4 Moves Selector (Search 935 moves + Auto-fill by level + Free custom text) */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <label style={{ fontSize: 11.5, fontWeight: 700 }}>招式配置（最多 4 招 · 可搜索全935招式或自由手填，留空按等级自动生成）</label>
              {speciesDetail && (
                <button type="button" className="btn" style={{ padding: '2px 8px', fontSize: 11 }} onClick={autoFillMovesByLevel}>
                  <Wand2 size={11} /> 按 Lv.{draft.level} 自动填官学招式
                </button>
              )}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6 }}>
              {[0, 1, 2, 3].map(idx => (
                <div key={idx} style={{ position: 'relative' }}>
                  <input
                    className="input"
                    value={draft.moves[idx] || ''}
                    onFocus={() => {
                      setMoveSearchIdx(idx);
                      setMoveQuery(draft.moves[idx] || '');
                    }}
                    onChange={e => {
                      const nextMoves = [...draft.moves];
                      nextMoves[idx] = e.target.value;
                      onChange({ ...draft, moves: nextMoves });
                      setMoveSearchIdx(idx);
                      setMoveQuery(e.target.value);
                    }}
                    placeholder={`招式 ${idx + 1}（搜中文/英文或手填）`}
                  />
                  {moveSearchIdx === idx && moveResults.length > 0 && (
                    <div className="card" style={{ position: 'absolute', left: 0, right: 0, top: '100%', zIndex: 25, maxHeight: 160, overflowY: 'auto', padding: 4, background: 'var(--bg-panel-solid)' }}>
                      {moveResults.map(m => (
                        <button
                          key={m.id}
                          type="button"
                          className="btn"
                          style={{ width: '100%', justifyContent: 'space-between', marginBottom: 2, padding: '4px 7px', fontSize: 11.5 }}
                          onClick={() => {
                            const nextMoves = [...draft.moves];
                            nextMoves[idx] = m.nameCn;
                            onChange({ ...draft, moves: nextMoves });
                            setMoveResults([]);
                            setMoveSearchIdx(null);
                          }}
                        >
                          <strong>{m.nameCn}</strong>
                          <small>{m.typeCn}·{m.categoryCn} {m.basePower || '变化'}</small>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* IVs & EVs Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="card" style={{ padding: 9 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 6, flexWrap: 'wrap' }}>
                {(() => {
                  const grade = evaluateIvPotential(draft.ivs);
                  return (
                    <strong style={{ fontSize: 11.5 }}>
                      个体值 IV · <span style={{ color: grade.color }}>{grade.shortLabel} ({grade.total}/186)</span>
                    </strong>
                  );
                })()}
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ padding: '2px 7px', fontSize: 10.5 }}
                    onClick={() => onChange({ ...draft, ivs: rollDraftPotentialIvs() })}
                  >
                    🎲 Roll 潜力
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '2px 6px', fontSize: 10.5 }}
                    onClick={() => onChange({ ...draft, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 } })}
                  >
                    全31(6V)
                  </button>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5 }}>
                {STAT_LABELS.map(s => (
                  <label key={s.key} style={{ fontSize: 11 }}>
                    {s.label}
                    <input
                      className="input"
                      style={{ padding: '4px 6px', fontSize: 12 }}
                      type="number"
                      min={0}
                      max={60}
                      value={draft.ivs[s.key]}
                      onChange={e => onChange({ ...draft, ivs: { ...draft.ivs, [s.key]: Number(e.target.value) || 0 } })}
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="card" style={{ padding: 9 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <strong style={{ fontSize: 11.5, color: evTotal > 510 ? 'var(--danger)' : undefined }}>
                  努力值 EV ({evTotal}/510)
                </strong>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '2px 5px', fontSize: 10.5 }}
                    onClick={() => onChange({ ...draft, evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } })}
                  >
                    清零
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '2px 5px', fontSize: 10.5 }}
                    onClick={() => onChange({ ...draft, evs: { hp: 4, atk: 252, def: 0, spa: 0, spd: 0, spe: 252 } })}
                  >
                    物攻速
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '2px 5px', fontSize: 10.5 }}
                    onClick={() => onChange({ ...draft, evs: { hp: 4, atk: 0, def: 0, spa: 252, spd: 0, spe: 252 } })}
                  >
                    特攻速
                  </button>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5 }}>
                {STAT_LABELS.map(s => (
                  <label key={s.key} style={{ fontSize: 11 }}>
                    {s.label}
                    <input
                      className="input"
                      style={{ padding: '4px 6px', fontSize: 12 }}
                      type="number"
                      min={0}
                      max={252}
                      value={draft.evs[s.key]}
                      onChange={e => onChange({ ...draft, evs: { ...draft.evs, [s.key]: Math.max(0, Math.min(252, Number(e.target.value) || 0)) } })}
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 2 }}>背景与性格补充说明（可选，会写进开局文本发给 AI）</label>
            <input
              className="input"
              value={draft.notes || ''}
              onChange={e => onChange({ ...draft, notes: e.target.value })}
              placeholder="例如：从小一起长大的青梅竹马、怕鬼、特别喜欢吃辣味树果..."
            />
          </div>
        </>
      )}
    </div>
  );
};

const CUSTOM_AURA_HOOKS: { value: '' | AuraHookType; label: string }[] = [
  { value: '', label: '仅叙事/按气场描述演出（无强制额外战斗倍率）' },
  { value: 'damage_multiplier_all', label: '全招式伤害轻微提升（×1.10）' },
  { value: 'entry_speed_x2_first_turn', label: '宝可梦登场首回合速度 ×2' },
  { value: 'contact_recoil_third', label: '受到接触招式攻击时反弹 1/3 伤害' },
  { value: 'end_turn_team_heal_8_acc_drop', label: '每回合末回复 8% 最大 HP 并扰乱对手命中' },
  { value: 'entry_stealth_rock', label: '开局自动在敌方场地铺设隐形岩' },
  { value: 'entry_sticky_web', label: '开局自动在敌方场地铺设黏黏网' },
  { value: 'entry_dragon_dance', label: '登场时自动获得一次龙之舞（攻/速 +1）' },
  { value: 'faster_bonus_hit_30', label: '速度高于对手时额外追加 30% 追击伤害' },
];

const STARTER_AURA_IDS = new Set(['aura_rookie', 'aura_swift_wind', 'aura_iron_heart', 'aura_steady_healer']);

export const OpeningCreatorView: React.FC = () => {
  const {
    config,
    personas,
    activePersonaId,
    refreshPersonas,
    setCurrentSave,
    refreshSaves,
    setPendingOpeningPrompt,
    setTab,
    showToast,
  } = useAppStore();
  const isPixel = config.theme === 'pixel';

  const activePersonaObj = personas.find(p => p.id === activePersonaId) || personas[0] || null;

  const [step, setStep] = useState(1); // 0..4 (default 1: Identity right away, step 0 is Guide)
  const [selectedPersonaId, setSelectedPersonaId] = useState<string>(() => activePersonaObj?.id || '');
  const [playerName, setPlayerName] = useState(() => (activePersonaObj?.name && activePersonaObj.name !== '旅人' ? activePersonaObj.name : ''));
  const [playerGender, setPlayerGender] = useState(() => activePersonaObj?.gender || '男');
  const [playerPersona, setPlayerPersona] = useState(() => activePersonaObj?.description || config.defaultUserPersona || '');
  const [personaTouched, setPersonaTouched] = useState(false);

  useEffect(() => {
    if (!personaTouched && activePersonaObj) {
      if (!selectedPersonaId) setSelectedPersonaId(activePersonaObj.id);
      if (!playerName && activePersonaObj.name && activePersonaObj.name !== '旅人') setPlayerName(activePersonaObj.name);
      if (!playerPersona && activePersonaObj.description) setPlayerPersona(activePersonaObj.description);
    }
  }, [activePersonaObj, personaTouched, selectedPersonaId, playerName, playerPersona]);
  const [identityKey, setIdentityKey] = useState('训练家');
  const [identityExtra, setIdentityExtra] = useState('');
  const [useCustomIdentity, setUseCustomIdentity] = useState(false);
  const [customIdentity, setCustomIdentity] = useState('');
  const [auraMode, setAuraMode] = useState<AuraMode>('ai_auto');
  const [auraId, setAuraId] = useState('aura_rookie');
  const [customAuraTitle, setCustomAuraTitle] = useState('');
  const [customAuraRank, setCustomAuraRank] = useState<AuraRank>('C');
  const [customAuraDesc, setCustomAuraDesc] = useState('');
  const [customAuraHook, setCustomAuraHook] = useState<'' | AuraHookType>('');
  const [startingMoney, setStartingMoney] = useState(3000);

  const [region, setRegion] = useState('关都地区');
  const [useCustomRegion, setUseCustomRegion] = useState(false);
  const [customRegion, setCustomRegion] = useState('');
  const [city, setCity] = useState('真新镇');
  const [useCustomCity, setUseCustomCity] = useState(false);
  const [customCity, setCustomCity] = useState('');
  const [startLocation, setStartLocation] = useState('');

  const [partyMode, setPartyMode] = useState<'none' | 'auto' | 'manual'>('auto');
  const [selfPokemon, setSelfPokemon] = useState<OpeningPokemonDraft>(() => makeEmptyDraft('pikachu'));
  const [partyDrafts, setPartyDrafts] = useState<OpeningPokemonDraft[]>([makeEmptyDraft('pikachu')]);
  const [extraNotes, setExtraNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const allIdentities = useMemo(
    () => CREATOR_IDENTITY_GROUPS.flatMap(g => g.items),
    [],
  );
  const selectedIdObj = allIdentities.find(i => i.key === identityKey);
  const isPokemonSelf = !useCustomIdentity && Boolean(selectedIdObj?.self);

  const regionNames = Object.keys(ALL_REGIONS_CITIES);
  const currentRegionCities = ALL_REGIONS_CITIES[region]?.cities || [];

  const finalRegion = useCustomRegion ? customRegion.trim() : region;
  const finalCity = useCustomCity ? customCity.trim() : city;
  const finalIdentity = useCustomIdentity
    ? customIdentity.trim()
    : selectedIdObj?.extra && identityExtra.trim()
      ? `${identityKey}（${identityExtra.trim()}${selectedIdObj.extra.suffix || ''}）`
      : identityKey;

  const formatDraftSummary = (label: string, d: OpeningPokemonDraft) => {
    const spName = d.customSpeciesName?.trim() || d.speciesId;
    const movesStr = d.moves.filter(Boolean).join('/');
    const evSum = STAT_LABELS.reduce((a, s) => a + (d.evs[s.key] || 0), 0);
    const parts = [
      `${spName}${d.nickname ? `「${d.nickname}」` : ''}`,
      `Lv.${d.level}`,
      d.gender === 'M' ? '♂' : d.gender === 'F' ? '♀' : '无性别',
      `性格:${NATURES_CN[d.nature]?.cn || d.nature}`,
      d.customAbilityName || d.abilityId ? `特性:${d.customAbilityName || d.abilityId}` : '',
      d.customItemName || d.itemId ? `道具:${d.customItemName || d.itemId}` : '',
      movesStr ? `招式:${movesStr}` : '',
      `太晶:${TYPE_CN[d.teraType] || d.teraType}`,
      d.shiny ? '闪光' : '',
      d.isPartner ? '搭档' : '',
      `IV:${d.ivs.hp}/${d.ivs.atk}/${d.ivs.def}/${d.ivs.spa}/${d.ivs.spd}/${d.ivs.spe}`,
      evSum > 0 ? `EV:${d.evs.hp}/${d.evs.atk}/${d.evs.def}/${d.evs.spa}/${d.evs.spd}/${d.evs.spe}` : '',
      d.notes ? `补充:${d.notes}` : '',
    ].filter(Boolean);
    return `${label}: ${parts.join(' / ')}`;
  };

  const builtCustomAura: AuraSpec | null = useMemo(() => {
    if (auraMode !== 'custom' || !customAuraTitle.trim()) return null;
    return {
      id: `aura_custom_${Date.now()}`,
      ownerName: playerName.trim() || '主角',
      rank: customAuraRank,
      title: customAuraTitle.trim(),
      description: customAuraDesc.trim() || '玩家自定义专属气场',
      statMultipliers: {},
      hooks: customAuraHook
        ? [{ type: customAuraHook, label: customAuraTitle.trim(), value: customAuraHook === 'damage_multiplier_all' ? 1.1 : undefined }]
        : [],
    };
  }, [auraMode, customAuraTitle, customAuraRank, customAuraDesc, customAuraHook, playerName]);

  const startCmdLv = getStartingCommandLevelByIdentity(useCustomIdentity ? '自定义' : identityKey, useCustomIdentity ? customIdentity : finalIdentity);
  const startPartnerTierLabel = getPartnerTierLabelCn(getPartnerTierByCommandLevel(startCmdLv));
  const expectedAiAuraRank = getDefaultAiAuraRankByIdentity(useCustomIdentity ? '自定义' : identityKey, useCustomIdentity ? customIdentity : finalIdentity);

  const openingPromptText = useMemo(() => {
    const presetAuraObj = BUILTIN_AURAS.find(a => a.id === auraId);
    const auraLine =
      auraMode === 'ai_auto'
        ? `留空（请结合主角人设、身份与开局契机由 AI 自然生成 1 个【${expectedAiAuraRank}级】初始气场${
            expectedAiAuraRank === 'C' ? '，严格遵循原卡 C 级仅含①单一招牌效果、无②能力加成规范' : ''
          }，并通过 <state_patch> 的 customAura 写回）`
        : auraMode === 'preset'
          ? `[${presetAuraObj?.rank || 'C'}级] ${presetAuraObj?.title || auraId}（${presetAuraObj?.description || ''}）`
          : customAuraTitle.trim()
            ? `[${customAuraRank}级] ${customAuraTitle.trim()}（${customAuraDesc.trim() || '自定义气场'}）`
            : `自定义（未填名称，交由 AI 补充为【${expectedAiAuraRank}级】初始气场）`;

    const lines = [
      `玩家名字: ${playerName.trim() || '（未填写）'}`,
      `玩家性别: ${playerGender}`,
      `身份: ${finalIdentity || '（未填写）'}`,
      `初始气场: ${auraLine}`,
      `初始地区: ${finalRegion || '（未填写）'}`,
      `初始城市: ${finalCity || '（未填写）'}`,
    ];
    if (startLocation.trim()) lines.push(`初始地点: ${startLocation.trim()}`);
    if (playerPersona.trim()) lines.push('', `玩家详细人设 / 补充档案:\n${playerPersona.trim()}`);
    if (isPokemonSelf) {
      lines.push('', formatDraftSummary('玩家自身(占队伍1号槽)', selfPokemon));
    }
    const partyTitle = isPokemonSelf ? '同伴宝可梦' : '初始宝可梦';
    lines.push('');
    if (partyMode === 'none') {
      lines.push(`${partyTitle}: 无，从零开始`);
    } else if (partyMode === 'auto') {
      lines.push(`${partyTitle}: 按身份·地区·剧情合理生成（获得时请通过 <state_patch> 的 partyAdd 写回引擎队伍）`);
    } else {
      lines.push(`${partyTitle}: 如下`);
      partyDrafts.forEach((d, i) => {
        lines.push(formatDraftSummary(isPokemonSelf ? `同伴.${i + 2}` : `队伍.${i + 1}`, d));
      });
    }
    if (extraNotes.trim()) lines.push('', `补充要求: ${extraNotes.trim()}`);
    return [
      '【开局配置】',
      '```',
      lines.join('\n'),
      '```',
      '请严格按以上【开局配置】撰写旅途开局第一幕剧情，自然融入当地风物与在场角色/宝可梦的鲜活互动。战斗数值由独立回合制引擎负责，若首幕进入对战请在末尾输出 `<battle_trigger>`，同步初始位置/事件/AI生成气场或初始宝可梦请输出 `<state_patch>`。',
    ].join('\n');
  }, [
    playerName,
    playerGender,
    playerPersona,
    finalIdentity,
    auraMode,
    auraId,
    customAuraTitle,
    customAuraRank,
    customAuraDesc,
    finalRegion,
    finalCity,
    startLocation,
    isPokemonSelf,
    selfPokemon,
    partyMode,
    partyDrafts,
    extraNotes,
  ]);

  const validate = (): string[] => {
    const miss: string[] = [];
    if (!playerName.trim()) miss.push('玩家名字');
    if (!finalIdentity) miss.push('身份');
    if (!finalRegion) miss.push('初始地区');
    if (!finalCity) miss.push('初始城市');
    if (partyMode === 'manual' && !isPokemonSelf && partyDrafts.length === 0) miss.push('至少 1 只初始宝可梦');
    return miss;
  };

  const handleLaunch = async (autoSendToAi: boolean) => {
    const miss = validate();
    if (miss.length > 0) {
      showToast(`请先完善：${miss.join('、')}`);
      return;
    }
    setSubmitting(true);
    try {
      const payload: OpeningConfig = {
        playerName: playerName.trim(),
        playerGender,
        personaId: selectedPersonaId || undefined,
        playerPersona: playerPersona.trim() || undefined,
        identityKey: useCustomIdentity ? '自定义' : identityKey,
        identityExtra: identityExtra.trim() || undefined,
        customIdentity: useCustomIdentity ? customIdentity.trim() : undefined,
        isPokemonSelf,
        region: finalRegion,
        city: finalCity,
        startLocation: startLocation.trim() || undefined,
        fieldId: 'standard',
        auraMode,
        auraId: auraMode === 'preset' ? auraId : '',
        customAura: builtCustomAura,
        startingMoney,
        commandLevel: startCmdLv,
        selfPokemon: isPokemonSelf ? selfPokemon : undefined,
        partyMode,
        partyDrafts: partyMode === 'manual' ? partyDrafts : [],
        extraNotes: extraNotes.trim() || undefined,
        openingPromptText,
      };
      const created = await api.createSaveFromOpening(payload);
      setCurrentSave(created);
      await refreshSaves();
      if (autoSendToAi) {
        setPendingOpeningPrompt(openingPromptText);
      }
      setTab('story');
      showToast(`开局存档「${created.name}」创建成功！`);
    } catch (err: any) {
      showToast(`创建开局失败：${err?.message || err}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-scroll">
      <div style={{ maxWidth: 980, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {!isAiProviderConfigured(config.ai) && (
          <div
            className="card"
            style={{
              padding: '11px 15px',
              borderColor: 'var(--gold)',
              background: 'rgba(251, 191, 36, 0.1)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <div style={{ fontSize: 12.5, lineHeight: 1.55 }}>
              <strong style={{ color: 'var(--gold)' }}>⚠️ 尚未配置 AI 接口：</strong>
              开局前请先在「AI 与预设」设置 <strong>主剧情 AI</strong>；同时可按需设置 <strong>对战用小 AI</strong>（默认不设置，可选随主 AI 或单独高速小模型，用于口糊裁决与战前对手套路生成）。
            </div>
            <button type="button" className="btn btn-gold" style={{ padding: '5px 12px', fontSize: 12 }} onClick={() => setTab('settings')}>
              ⚙️ 去配置 AI
            </button>
          </div>
        )}
        <div className="card" style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--accent)', fontWeight: 800 }}>POKEMON OPENING CREATOR v14.5 · STANDALONE</div>
            <h2 style={{ margin: '2px 0 4px' }}>🎒 自定义开局创建器（继承原卡 14.5 全配置）</h2>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              全地区全城市自由选择或手填 · 全世代 1416 宝可梦精细配招/性格/特性/IV/EV · 不强塞默认开局，一切由你定义！
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {[
              [0, '1. 玩法说明'],
              [1, '2. 身份档案'],
              [2, '3. 地区城市'],
              [3, '4. 宝可梦配队'],
              [4, '5. 预览启程'],
            ].map(([idx, label]) => (
              <button
                key={idx as number}
                className={`btn ${step === idx ? 'btn-primary' : ''}`}
                style={{ padding: '6px 11px', fontSize: 12 }}
                onClick={() => setStep(idx as number)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* STEP 0: Guide */}
        {step === 0 && (
          <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13, lineHeight: 1.75 }}>
            <h3 style={{ margin: 0 }}>📖 独立版核心玩法说明（继承 14.5 特色 × 真回合制战斗）</h3>
            <div>• <strong>AI 专注剧情 + 真引擎跑战斗</strong>：剧情由你配置的 AI 接口与预设包（如精炼版 Utaha 1029）执笔，不再让 AI 手算六维与伤害；触发对战时自动切入魔改 <code>@pkmn/sim</code> 原版回合制舞台，战后真实战报自动回流给 AI 续写演出！</div>
            <div>• <strong>14.5 特色战斗全保留</strong>：搭档种族值档位突破（510/540/570/600）、全民 Mega（含非官方 Mega）、多机制池共存（Mega / 极巨化 / Z招式 / 任选太晶）、C/B/A/S 气场挂钩、神兽两阶段锁血破盾、羁绊指令（快躲开/站起来/坚持住/趁现在/羁绊Mega）以及逐拍慢放演出 + 逐招详细伤害计算报表。</div>
            <div>• <strong>自由开局</strong>：既可以扮演训练家/馆主/天王/冠军/协调家/研究员/组织成员，也可以直接选择「野生宝可梦 / 某人的宝可梦」亲自化身宝可梦开启旅途！所有选项既可从内置全库挑选，也都支持自由手填自定义。</div>
          </div>
        )}

        {/* STEP 1: Identity */}
        {step === 1 && (
          <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h3 style={{ margin: 0 }}>🪪 第 2 步：主角档案与身份</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 180px', gap: 12 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                  {isPokemonSelf ? '主角名字（宝可梦昵称）*' : '玩家名字 *'}
                </label>
                <input
                  className="input"
                  value={playerName}
                  onChange={e => setPlayerName(e.target.value)}
                  placeholder="例如：赤 / 叶子 / 小辉 / 自定义姓名"
                />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>性别</label>
                <select className="select" value={playerGender} onChange={e => setPlayerGender(e.target.value)}>
                  <option value="男">男</option>
                  <option value="女">女</option>
                  <option value="其他/不指定">其他/不指定</option>
                </select>
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <label style={{ fontSize: 12, fontWeight: 700 }}>主线身份（原卡 8 大类 17 种身份，或自定义手填）*</label>
                <button
                  type="button"
                  className={`btn ${useCustomIdentity ? 'btn-gold' : ''}`}
                  style={{ padding: '3px 9px', fontSize: 11.5 }}
                  onClick={() => setUseCustomIdentity(v => !v)}
                >
                  <Edit3 size={12} /> {useCustomIdentity ? '切回预设身份' : '自定义手填身份'}
                </button>
              </div>

              {useCustomIdentity ? (
                <input
                  className="input"
                  value={customIdentity}
                  onChange={e => setCustomIdentity(e.target.value)}
                  placeholder="输入任意自定义身份（如：宝可梦摄影师 / 异界旅人 / 对战开拓区首脑）"
                />
              ) : (
                <>
                  <select
                    className="select"
                    value={identityKey}
                    onChange={e => {
                      setIdentityKey(e.target.value);
                      setIdentityExtra('');
                    }}
                  >
                    {CREATOR_IDENTITY_GROUPS.map(g => (
                      <optgroup key={g.group} label={g.group}>
                        {g.items.map(it => (
                          <option key={it.key} value={it.key}>
                            {it.key}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  {selectedIdObj?.brief && (
                    <div style={{ fontSize: 12, color: 'var(--accent)', marginTop: 6 }}>{selectedIdObj.brief}</div>
                  )}
                  {selectedIdObj?.extra && (
                    <div style={{ marginTop: 10 }}>
                      <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                        {selectedIdObj.extra.label}（可选下拉或直接填写）
                      </label>
                      {selectedIdObj.extra.options ? (
                        <div style={{ display: 'flex', gap: 8 }}>
                          <select
                            className="select"
                            style={{ width: 200 }}
                            value={selectedIdObj.extra.options.includes(identityExtra) ? identityExtra : ''}
                            onChange={e => setIdentityExtra(e.target.value)}
                          >
                            <option value="">选择预设组织...</option>
                            {selectedIdObj.extra.options.map(o => (
                              <option key={o} value={o}>{o}</option>
                            ))}
                          </select>
                          <input
                            className="input"
                            value={identityExtra}
                            onChange={e => setIdentityExtra(e.target.value)}
                            placeholder={selectedIdObj.extra.placeholder}
                          />
                        </div>
                      ) : (
                        <input
                          className="input"
                          value={identityExtra}
                          onChange={e => setIdentityExtra(e.target.value)}
                          placeholder={selectedIdObj.extra.placeholder}
                        />
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Independent User Persona Profile Picker + Freeform Box */}
            <div className="card" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <label style={{ fontSize: 12, fontWeight: 800 }}>
                  👤 独立 User 档案 / User Persona（与游戏存档独立 · 可随时切换）
                </label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  {personas.length > 0 && (
                    <select
                      className="select"
                      style={{ width: 170, padding: '3px 8px', fontSize: 11.5 }}
                      value={selectedPersonaId}
                      onChange={e => {
                        const pid = e.target.value;
                        setSelectedPersonaId(pid);
                        const found = personas.find(p => p.id === pid);
                        if (found) {
                          setPersonaTouched(true);
                          if (found.name && found.name !== '旅人') setPlayerName(found.name);
                          if (found.gender) setPlayerGender(found.gender);
                          setPlayerPersona(found.description || '');
                          showToast(`已载入独立 User 档「${found.name}」`);
                        }
                      }}
                    >
                      {personas.map(p => (
                        <option key={p.id} value={p.id}>
                          User档：{p.name} ({p.gender})
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '3px 9px', fontSize: 11 }}
                    onClick={async () => {
                      const created = await api.createPersona({
                        name: playerName.trim() || `玩家档案 ${personas.length + 1}`,
                        gender: playerGender,
                        description: playerPersona,
                      });
                      await refreshPersonas();
                      setSelectedPersonaId(created.persona.id);
                      showToast(`已另存为独立 User 档「${created.persona.name}」！`);
                    }}
                  >
                    <Save size={11} /> 另存为新 User 档
                  </button>
                </div>
              </div>
              <textarea
                className="textarea"
                rows={4}
                value={playerPersona}
                onChange={e => {
                  setPersonaTouched(true);
                  setPlayerPersona(e.target.value);
                }}
                placeholder="自由填写你的主角外貌、性格、身世背景、衣着习惯、口癖、随身物品或隐藏秘密……"
              />
            </div>

            {/* 3-Mode Initial Aura Selector (Default: AI Auto-Generate) */}
            <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <label style={{ fontSize: 12.5, fontWeight: 800 }}>✨ 初始气场配置（战斗引擎实时生效）</label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(
                    [
                      ['ai_auto', '留空交由 AI 生成（默认）'],
                      ['preset', '选择默认 / 原作气场'],
                      ['custom', '自定义填写气场'],
                    ] as const
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      className={`btn ${auraMode === mode ? 'btn-primary' : ''}`}
                      style={{ padding: '4px 10px', fontSize: 11.5 }}
                      onClick={() => setAuraMode(mode)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {auraMode === 'ai_auto' && (
                <div style={{ fontSize: 12, color: 'var(--accent)' }}>
                  ✦ 当前留空：开局后将由 AI 结合主角人设与身份自然觉醒 <strong>{expectedAiAuraRank} 级</strong> 初始气场
                  {expectedAiAuraRank === 'C' ? '（严格遵循原卡 C 级仅含①单效果规范）' : ''}
                  ，自动记入气场库并实时生效！
                </div>
              )}

              {auraMode === 'preset' && (
                <div>
                  <select className="select" value={auraId} onChange={e => setAuraId(e.target.value)}>
                    <optgroup label="🌱 默认旅人可选气场（平衡起步）">
                      {BUILTIN_AURAS.filter(a => STARTER_AURA_IDS.has(a.id)).map(a => (
                        <option key={a.id} value={a.id}>
                          [{a.rank}级] {a.title} — {a.description}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="👑 原作角色经典气场体验">
                      {BUILTIN_AURAS.filter(a => !STARTER_AURA_IDS.has(a.id)).map(a => (
                        <option key={a.id} value={a.id}>
                          [{a.rank}级] {a.ownerName} · {a.title}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                  {(() => {
                    const sel = BUILTIN_AURAS.find(a => a.id === auraId);
                    return sel ? (
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 5 }}>
                        效果说明：{sel.description}
                      </div>
                    ) : null;
                  })()}
                </div>
              )}

              {auraMode === 'custom' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>自定义气场名称</label>
                    <input
                      className="input"
                      value={customAuraTitle}
                      onChange={e => setCustomAuraTitle(e.target.value)}
                      placeholder="例如：星海共鸣 / 逆境反骨 / 疾雷直觉"
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>气场评级</label>
                    <select className="select" value={customAuraRank} onChange={e => setCustomAuraRank(e.target.value as AuraRank)}>
                      <option value="C">C 级（新星）</option>
                      <option value="B">B 级（资深）</option>
                      <option value="A">A 级（馆主/天王）</option>
                      <option value="S">S 级（冠军/传说）</option>
                    </select>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>气场效果描述（注入剧情与战斗显示）</label>
                    <input
                      className="input"
                      value={customAuraDesc}
                      onChange={e => setCustomAuraDesc(e.target.value)}
                      placeholder="例如：越处于劣势越冷静，能敏锐察觉对手招式间隙……"
                    />
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>附加实战引擎数值挂钩（可选）</label>
                    <select className="select" value={customAuraHook} onChange={e => setCustomAuraHook(e.target.value as any)}>
                      {CUSTOM_AURA_HOOKS.map(h => (
                        <option key={h.value} value={h.value}>{h.label}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: 12, alignItems: 'center' }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>初始金钱 (₽)</label>
                <input className="input" type="number" min={0} step={500} value={startingMoney} onChange={e => setStartingMoney(Number(e.target.value) || 0)} />
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.6, paddingTop: 14 }}>
                <strong style={{ color: 'var(--accent)' }}>
                  当前身份初始可命令等级：Lv.{startCmdLv}（搭档自动定档：{startPartnerTierLabel}）
                </strong>
                <div>
                  按原卡 14.5 身份定级自动分配（常规新手 Lv.15 起步覆盖首馆 ｜ 馆主 Lv.65 持8徽章 ｜ 天王 Lv.75 ｜ 冠军 Lv.90），后续随认可按递减公式成长（&lt;30 +10 ｜ 30~49 +7 ｜ 50~69 +4 ｜ ≥70 +2，上限 100）。
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: Full Regions & Full Cities + Custom */}
        {step === 2 && (
          <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h3 style={{ margin: 0 }}>🗺️ 第 3 步：全地区与全城市选择（支持自定义手填）</h3>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <label style={{ fontSize: 12, fontWeight: 700 }}>初始地区（全 13 地区组）*</label>
                  <button
                    type="button"
                    className={`btn ${useCustomRegion ? 'btn-gold' : ''}`}
                    style={{ padding: '2px 8px', fontSize: 11 }}
                    onClick={() => setUseCustomRegion(v => !v)}
                  >
                    {useCustomRegion ? '切回列表' : '自定义地区'}
                  </button>
                </div>
                {useCustomRegion ? (
                  <input className="input" value={customRegion} onChange={e => setCustomRegion(e.target.value)} placeholder="手填任意地区名..." />
                ) : (
                  <select
                    className="select"
                    value={region}
                    onChange={e => {
                      const nextReg = e.target.value;
                      setRegion(nextReg);
                      const cities = ALL_REGIONS_CITIES[nextReg]?.cities || [];
                      setCity(cities[0] || '');
                    }}
                  >
                    {regionNames.map(r => (
                      <option key={r} value={r}>
                        {r} ({ALL_REGIONS_CITIES[r].cities.length} 城镇)
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <label style={{ fontSize: 12, fontWeight: 700 }}>初始城市 / 小镇 *</label>
                  <button
                    type="button"
                    className={`btn ${useCustomCity || useCustomRegion ? 'btn-gold' : ''}`}
                    style={{ padding: '2px 8px', fontSize: 11 }}
                    onClick={() => setUseCustomCity(v => !v)}
                  >
                    {useCustomCity ? '切回列表' : '自定义城市'}
                  </button>
                </div>
                {useCustomCity || useCustomRegion ? (
                  <input className="input" value={customCity} onChange={e => setCustomCity(e.target.value)} placeholder="手填任意城镇/村落名..." />
                ) : (
                  <select className="select" value={city} onChange={e => setCity(e.target.value)}>
                    {currentRegionCities.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div>
              <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>具体初始地点（可选自定义）</label>
              <input
                className="input"
                value={startLocation}
                onChange={e => setStartLocation(e.target.value)}
                placeholder="例如：大木研究所门口 / 港口栈桥 / 宝可梦中心二楼 / 常青森林入口"
              />
            </div>
          </div>
        )}

        {/* STEP 3: Full Pokemon Team Config */}
        {step === 3 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {isPokemonSelf && (
              <PokemonDraftCard
                title="玩家自身（1号槽）"
                draft={selfPokemon}
                isPixel={isPixel}
                onChange={setSelfPokemon}
              />
            )}

            <div className="card" style={{ padding: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <strong style={{ fontSize: 14 }}>{isPokemonSelf ? '同伴宝可梦（2~6号槽）' : '初始同行宝可梦（最多 6 只）'}</strong>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  可选择从零开始、交由 AI 剧情生成，或在这里精细定制每一只的物种、等级、性格、特性、道具、招式、个体值与努力值
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {(
                  [
                    ['auto', '由 AI 合理生成（默认）'],
                    ['none', '无，从零开始'],
                    ['manual', '精细自定义配置'],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    className={`btn ${partyMode === m ? 'btn-primary' : ''}`}
                    style={{ padding: '6px 12px', fontSize: 12 }}
                    onClick={() => setPartyMode(m)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {partyMode === 'manual' && (
              <>
                {partyDrafts.map((d, idx) => (
                  <PokemonDraftCard
                    key={d.uid}
                    title={isPokemonSelf ? `同伴 #${idx + 2}` : `队伍 #${idx + 1}`}
                    draft={d}
                    isPixel={isPixel}
                    onChange={next => setPartyDrafts(arr => arr.map((x, i) => (i === idx ? next : x)))}
                    onRemove={
                      partyDrafts.length > 1
                        ? () => setPartyDrafts(arr => arr.filter((_, i) => i !== idx))
                        : undefined
                    }
                  />
                ))}
                {partyDrafts.length < (isPokemonSelf ? 5 : 6) && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setPartyDrafts(arr => [...arr, makeEmptyDraft('eevee')])}
                  >
                    <Plus size={15} /> 添加第 {partyDrafts.length + 1} 只宝可梦
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {/* STEP 4: Extra Notes & Preview & Launch */}
        {step === 4 && (
          <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h3 style={{ margin: 0 }}>✨ 第 5 步：补充要求 & 确认开局配置</h3>
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>额外剧情要求（可选）</label>
              <textarea
                className="textarea"
                rows={3}
                value={extraNotes}
                onChange={e => setExtraNotes(e.target.value)}
                placeholder="例如：开局氛围轻松欢脱、家庭背景、想要最先遇到的原作角色或主线方向..."
              />
            </div>

            <div>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>将发送给 AI 的【开局配置】原文预览：</div>
              <pre
                className="card"
                style={{
                  margin: 0,
                  padding: 12,
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12,
                  whiteSpace: 'pre-wrap',
                  maxHeight: 280,
                  overflowY: 'auto',
                }}
              >
                {openingPromptText}
              </pre>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={submitting}
                onClick={() => handleLaunch(true)}
              >
                <Rocket size={15} /> {submitting ? '建档中...' : '创建存档并让 AI 生成开局第一幕！'}
              </button>
              <button
                type="button"
                className="btn"
                disabled={submitting}
                onClick={() => handleLaunch(false)}
              >
                <Save size={15} /> 仅创建存档进入游戏（稍后手动发送）
              </button>
            </div>
          </div>
        )}

        {/* Step Navigation Footer */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button className="btn" disabled={step <= 0} onClick={() => setStep(s => Math.max(0, s - 1))}>
            <ChevronLeft size={15} /> 上一步
          </button>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>步骤 {step + 1} / 5</span>
          {step < 4 ? (
            <button className="btn btn-primary" onClick={() => setStep(s => Math.min(4, s + 1))}>
              下一步 <ChevronRight size={15} />
            </button>
          ) : (
            <button className="btn btn-gold" disabled={submitting} onClick={() => handleLaunch(true)}>
              <Sparkles size={15} /> 立刻开启旅途！
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
