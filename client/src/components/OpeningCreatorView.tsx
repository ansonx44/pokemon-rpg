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
  AURA_HOOK_CATALOG,
  AURA_RANK_SPECS,
  BAG_ITEM_CATALOG,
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
  normalizeAuraSpec,
} from '@shared/constants';
import { resolveIdentityUiProfile } from '@shared/identity-ui';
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

function makeEmptyDraft(defaultSpecies = ''): OpeningPokemonDraft {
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
    ballId: 'pokeball',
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
    if (!draft.speciesId || useCustomSpecies) {
      setSpeciesDetail(null);
      return;
    }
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
          {!useCustomSpecies && draft.speciesId ? (
            <PokemonSprite
              speciesId={draft.speciesId}
              num={speciesDetail?.num || 0}
              shiny={draft.shiny}
              pixel={isPixel}
              size={52}
            />
          ) : (
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: 'var(--radius-sm)',
                border: '1.5px dashed var(--border-strong)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 20,
                color: 'var(--text-muted)',
                background: 'rgba(148, 163, 184, 0.08)',
                flexShrink: 0,
              }}
              title={useCustomSpecies ? '自定义物种' : '尚未选择宝可梦'}
            >
              {useCustomSpecies ? '✨' : '?'}
            </div>
          )}
          <div>
            <strong style={{ fontSize: 14 }}>
              {title} ·{' '}
              {useCustomSpecies
                ? draft.customSpeciesName?.trim() || '未填写自定义物种'
                : speciesDetail?.nameCn || draft.speciesId || '未选择宝可梦'}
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
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3, gap: 6 }}>
              <label style={{ fontSize: 11.5, fontWeight: 700 }}>
                从全世代 1416 宝可梦图鉴检索选择（当前：{speciesDetail?.nameCn || draft.speciesId || '未选择，请搜索'}）
              </label>
              {draft.speciesId && (
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '1px 6px', fontSize: 10.5 }}
                  onClick={() => {
                    onChange({ ...draft, speciesId: '', abilityId: '', customAbilityName: '' });
                    setSpeciesDetail(null);
                  }}
                >
                  清空
                </button>
              )}
            </div>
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
          <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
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

          {/* Poké Ball Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <label style={{ fontSize: 11.5, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span>捕获/持有精灵球：</span>
              <ItemIcon
                itemId={draft.ballId || 'pokeball'}
                nameCn={BAG_ITEM_CATALOG[draft.ballId || 'pokeball']?.nameCn || '精灵球'}
                size={20}
              />
            </label>
            <select
              className="select"
              style={{ width: 260, padding: '5px 8px', fontSize: 12 }}
              value={draft.ballId || 'pokeball'}
              onChange={e => onChange({ ...draft, ballId: e.target.value })}
            >
              {Object.entries(BAG_ITEM_CATALOG)
                .filter(([, v]) => v.category === 'ball')
                .map(([id, info]) => (
                  <option key={id} value={id}>
                    {info.nameCn} — {info.desc.slice(0, 22)}
                  </option>
                ))}
            </select>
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
          <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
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
  { value: '', label: '按气场描述自动推断最匹配的战斗引擎挂钩（推荐）' },
  ...AURA_HOOK_CATALOG.slice(0, 14).map(item => ({
    value: item.type,
    label: `${item.label}（${item.trigger} → ${item.effectText}）`,
  })),
];

const CANON_RIVAL_OPTIONS: { name: string; region: string; starter: string; note: string }[] = [
  { name: '青绿', region: '关都地区', starter: '水箭龟 / 风速狗', note: '大木博士之孙，自信高傲的天才宿敌' },
  { name: '小银', region: '城都地区', starter: '大力鳄 / 狃拉', note: '冷峻孤傲，在碰撞中学会信任伙伴' },
  { name: '小光', region: '丰缘地区', starter: '艾路雷朵', note: '从体弱少年蜕变为坚韧劲敌' },
  { name: '小遥', region: '丰缘地区', starter: '火焰鸡', note: '小田卷博士之女，开朗热情的旅伴劲敌' },
  { name: '阿驯', region: '神奥地区', starter: '帝王拿波', note: '风风火火、动辄喊罚款十万的青梅竹马' },
  { name: '真司', region: '神奥地区', starter: '电击魔兽', note: '崇尚纯粹强度的冷酷实力派劲敌' },
  { name: '黑连', region: '合众地区', starter: '君主蛇', note: '追求力量意义的理性竹马劲敌' },
  { name: '贝尔', region: '合众地区', starter: '炎武王', note: '温柔迷糊却努力追寻自我的竹马' },
  { name: 'N', region: '合众地区', starter: '索罗亚克', note: '能倾听宝可梦心声的理想与真实追问者' },
  { name: '莎莉娜', region: '卡洛斯地区', starter: '妖火红狐 / 仙子伊布', note: '优雅时尚、默契十足的邻家劲敌' },
  { name: '艾岚', region: '卡洛斯地区', starter: '喷火龙(Mega X)', note: '执着登顶最强Mega进化巅峰的青年' },
  { name: '哈乌', region: '阿罗拉地区', starter: '狙射树枭 / 阿罗拉雷丘', note: '乐观贪吃马拉萨达的太阳般劲敌' },
  { name: '格拉吉欧', region: '阿罗拉地区', starter: '银伴战兽', note: '外冷内热、守护妹妹与搭档的孤狼剑士' },
  { name: '赫普', region: '伽勒尔地区', starter: '轰擂金刚猩 / 藏玛然特', note: '冠军丹帝之弟，热血钻研属性克制' },
  { name: '玛俐', region: '伽勒尔地区', starter: '长毛巨魔 / 莫鲁贝可', note: '尖钉镇冷静酷飒的恶系小偶像劲敌' },
  { name: '彼特', region: '伽勒尔地区', starter: '布莉姆温', note: '自尊极高、后转型妖精道馆继承人的天才' },
  { name: '妮莫', region: '帕底亚地区', starter: '魔幻假面喵 / 土王', note: '帕底亚最年轻冠军级对战狂热学姐' },
  { name: '派帕', region: '帕底亚地区', starter: '獒教父', note: '擅长秘传料理、为搭档奔走的可靠学长' },
  { name: '牡丹', region: '帕底亚地区', starter: '仙子伊布', note: '内向毒舌的伊布控黑客少女' },
  { name: '乌栗', region: '北上乡/蓝莓学园', starter: '蜜集大蛇', note: '从羞怯憧憬到执念燃烧的蓝莓前冠军' },
  { name: '丹瑜', region: '北上乡/蓝莓学园', starter: '斯魔茶', note: '心直口快却重情重义的北上乡姐姐' },
];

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
  const isPixel = config.spriteStyle === 'pixel';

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
  const [startDate, setStartDate] = useState('4月1日');

  // Rival Setup State
  const [rivalMode, setRivalMode] = useState<'auto' | 'canon' | 'custom' | 'none'>('auto');
  const [selectedCanonRivals, setSelectedCanonRivals] = useState<string[]>([]);
  const [customRivalName, setCustomRivalName] = useState('');
  const [customRivalGender, setCustomRivalGender] = useState('女');
  const [customRivalTitle, setCustomRivalTitle] = useState('宿命劲敌');
  const [customRivalPersona, setCustomRivalPersona] = useState('');
  const [customRivalStarter, setCustomRivalStarter] = useState('伊布');

  const [partyMode, setPartyMode] = useState<'none' | 'auto' | 'manual'>('auto');
  const [selfPokemon, setSelfPokemon] = useState<OpeningPokemonDraft>(() => makeEmptyDraft(''));
  const [partyDrafts, setPartyDrafts] = useState<OpeningPokemonDraft[]>(() => [makeEmptyDraft('')]);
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

  const previewIdProfile = useMemo(
    () => resolveIdentityUiProfile(finalIdentity || identityKey),
    [finalIdentity, identityKey],
  );

  const formatDraftSummary = (label: string, d: OpeningPokemonDraft) => {
    const spName = d.customSpeciesName?.trim() || d.speciesId || '（未选择物种）';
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
    return normalizeAuraSpec({
      id: `aura_custom_${Date.now()}`,
      ownerName: playerName.trim() || '主角',
      rank: customAuraRank,
      title: customAuraTitle.trim(),
      description: customAuraDesc.trim() || `① ${AURA_HOOK_CATALOG.find(h => h.type === customAuraHook)?.effectText || '全招式伤害 ×1.15'}`,
      statMultipliers: {},
      hooks: customAuraHook
        ? [{ type: customAuraHook, label: AURA_HOOK_CATALOG.find(h => h.type === customAuraHook)?.label || customAuraTitle.trim() }]
        : [],
    });
  }, [auraMode, customAuraTitle, customAuraRank, customAuraDesc, customAuraHook, playerName]);

  const startCmdLv = getStartingCommandLevelByIdentity(useCustomIdentity ? '自定义' : identityKey, useCustomIdentity ? customIdentity : finalIdentity);
  const startPartnerTierLabel = getPartnerTierLabelCn(getPartnerTierByCommandLevel(startCmdLv));
  const expectedAiAuraRank = getDefaultAiAuraRankByIdentity(useCustomIdentity ? '自定义' : identityKey, useCustomIdentity ? customIdentity : finalIdentity);

  const openingPromptText = useMemo(() => {
    const presetAuraObj = BUILTIN_AURAS.find(a => a.id === auraId);
    const auraLine =
      auraMode === 'ai_auto'
        ? `留空（请结合主角人设、身份与开局契机由 AI 自然生成 1 个【${expectedAiAuraRank}级】初始气场${
            expectedAiAuraRank === 'C' ? '，严格遵循 C 级仅含①单一招牌效果、无②能力加成规范' : ''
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
      `启程日期: ${startDate.trim() || '4月1日'}`,
    ];
    if (startLocation.trim()) lines.push(`初始地点: ${startLocation.trim()}`);
    if (rivalMode === 'canon' && selectedCanonRivals.length > 0) {
      lines.push(`宿命劲敌: 原作劲敌【${selectedCanonRivals.join('、')}】（请按其原作性格与动态成长梯队自然融入旅途竞争与重逢）`);
    } else if (rivalMode === 'custom' && customRivalName.trim()) {
      lines.push(
        `宿命劲敌: 自定义劲敌【${customRivalName.trim()}】（${customRivalGender} · ${customRivalTitle.trim() || '劲敌'} · 初始搭档：${customRivalStarter.trim() || '待定'} · 人设：${customRivalPersona.trim() || '与主角互相追赶的同辈劲敌'}）`,
      );
    } else if (rivalMode === 'none') {
      lines.push('宿命劲敌: 暂不指定固定劲敌');
    } else {
      lines.push('宿命劲敌: 由 AI 结合所选地区与剧情契机自然安排劲敌邂逅');
    }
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
    startDate,
    rivalMode,
    selectedCanonRivals,
    customRivalName,
    customRivalGender,
    customRivalTitle,
    customRivalPersona,
    customRivalStarter,
    isPokemonSelf,
    selfPokemon,
    partyMode,
    partyDrafts,
    extraNotes,
  ]);

  const hasDraftSpecies = (d: OpeningPokemonDraft) => Boolean(d.speciesId.trim() || d.customSpeciesName?.trim());

  const validate = (): string[] => {
    const miss: string[] = [];
    if (!playerName.trim()) miss.push('玩家名字');
    if (!finalIdentity) miss.push('身份');
    if (!finalRegion) miss.push('初始地区');
    if (!finalCity) miss.push('初始城市');
    if (isPokemonSelf && !hasDraftSpecies(selfPokemon)) miss.push('主角自身的宝可梦物种');
    if (partyMode === 'manual') {
      const validDrafts = partyDrafts.filter(hasDraftSpecies);
      if (!isPokemonSelf && validDrafts.length === 0) {
        miss.push('至少选择 1 只初始宝可梦');
      } else if (validDrafts.length < partyDrafts.length) {
        miss.push('手动配置的宝可梦尚未选择物种（请搜索选宠或移除空槽）');
      }
    }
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
        startDate: startDate.trim() || '4月1日',
        fieldId: 'standard',
        auraMode,
        auraId: auraMode === 'preset' ? auraId : '',
        customAura: builtCustomAura,
        startingMoney,
        commandLevel: startCmdLv,
        selfPokemon: isPokemonSelf ? selfPokemon : undefined,
        partyMode,
        partyDrafts: partyMode === 'manual' ? partyDrafts.filter(hasDraftSpecies) : [],
        rivalMode,
        selectedCanonRivals: rivalMode === 'canon' ? selectedCanonRivals : undefined,
        customRival:
          rivalMode === 'custom' && customRivalName.trim()
            ? {
                name: customRivalName.trim(),
                gender: customRivalGender,
                title: customRivalTitle.trim() || '宿命劲敌',
                persona: customRivalPersona.trim() || '与主角在旅途中不断切磋成长的宿命劲敌',
                starterSpeciesId: customRivalStarter.trim() || 'eevee',
              }
            : undefined,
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
            <h2 style={{ margin: '2px 0 4px' }}>🎒 自定义开局创建器（继承全配置）</h2>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              全地区全城市自由选择或手填 · 全世代 1416 宝可梦精细配招/性格/特性/IV/EV · 不强塞默认开局，一切由你定义！
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-gold"
              style={{ padding: '6px 10px', fontSize: 12 }}
              title="播放同款红绿蓝无缝循环开局主题曲"
              onClick={() =>
                useAppStore.getState().requestBgmTrack({
                  id: 'enls_rby_opening',
                  source: 'enls',
                  title: 'Opening (Part 2) · 红绿蓝经典开局曲',
                  artist: '増田順一 (Pre-Looped)',
                  album: 'Pokémon Red / Blue / Yellow OST',
                  directUrl: 'https://enls.eu/prelooped/downloads/RBY/RBY%20102%20Opening%20(Part%202).ogg',
                })
              }
            >
              🎵 开局BGM
            </button>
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

        {/* STEP 0: Credits & Guide (Original Card Full Credits + 8-Section Guide + Standalone Note) */}
        {step === 0 && (
          <div className="card guide-box" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="guide-standalone-banner">
              <strong>🎮 独立跨平台客户端说明（开发者：HKG3 / ansonx44）：</strong>
              本客户端为独立运行的桌面（Windows Electron）与移动端（Android APK）双端宝可梦 RPG 引擎。内置 <strong>100% 原创自研旗舰剧情预设《阿尔宙斯v1》</strong> 与 <strong>生图分镜预设《图图犬v1》</strong>（亦支持在「AI 与预设」自由导入任意自定义酒馆预设 JSON）；战斗数值、28 种动态场地、双轨制馆主 AI 与努力值结算由本地魔改 <code>@pkmn/sim</code> 引擎精确驱动并自动回流给 AI 续写演出；顶部栏支持版本区间日志预览与一键无损增量更新。
            </div>

            <div className="thanks-box">
              <div className="thanks-title">📜 原酒馆角色卡《宝可梦战斗爽》世界观与共创致谢</div>
              <div className="thanks-author-note">
                原酒馆角色卡作者：<strong>飞仙儿</strong>（原角色卡发布于类脑子站；以下为原酒馆卡《宝可梦战斗爽》的历史制作与共创致谢名单）
              </div>
              <div className="thanks-content">
                <p>
                  <strong>【原卡二创说明】</strong>原卡基于 <strong>南居巷</strong> 大佬的宝可梦大世界卡二创制作，所有条目均经过重制重构。
                </p>
                <p><strong>【原卡共创】</strong></p>
                <p>• <strong>HKG3（暨本独立跨平台客户端开发者）</strong>：将原版文字状态栏全面 MVU 化并梳理世界书分类结构（是所有后续修改的基础），补充大量绿灯人物与联盟大会世界书基础，并独立架构开发本跨平台 RPG 引擎与原生《阿尔宙斯v1》/《图图犬v1》预设体系。</p>
                <p>• <strong>弦九</strong>：原卡全新 MVU 状态栏，增加了图鉴、属性克制查询、徽章盒、DIY 宝可梦/技能/道具/特性等大量提升游玩体验的功能。</p>
                <p>• <strong>duuujr</strong>：原卡【同层论坛小手机】的原作者，包含论坛、通讯录、群聊与德文商店等功能；后由<strong>狮子酱~</strong>接手并整合。</p>
                <p>• <strong>狮子酱~</strong>：原卡【宝可梦小手机整合】，整合维护论坛、训练家通讯录、得文云仓、得文培育中心、得文商店、宝可梦后院、创意工坊与通讯交换等设计。</p>
                <p>• <strong>浩二</strong>：原卡剑盾风和黑白2风状态栏 UI 设计。</p>
                <p>• <strong>掌机</strong>：原卡情境框与战斗框配色美化设计。</p>
                <p>• <strong>猫皮过长</strong>：原卡宝可梦风思维链美化。</p>
                <p>• <strong>ΛΣƬ-骨科杯！你们知道吗？</strong>：原卡宝可梦风格变量更新美化。</p>
                <p>• <strong>龙傲天</strong> &amp; <strong>烟海</strong>：原卡试玩阶段高强度测试与大量优化建议反馈。</p>
                <p><strong>【原卡致谢】</strong></p>
                <p>• <strong>梦星</strong> 大佬的【归墟】核心架构思路 · <strong>柏柏</strong> 大佬的音乐盒灵感 · <strong>Michael0421</strong> 大佬的战斗激活思路 · <strong>akiyama43</strong> 大佬的现代文风去古风思路 · <strong>鏡ノはな</strong> 大佬的智能触发结构参考。（注：本独立版已完全采用自研原生《阿尔宙斯v1》预设，未使用任何原卡拼合预设文本）</p>
              </div>
            </div>

            <div className="guide-title">📖 核心系统与玩法指南（v1.10 独立引擎完整版 · 点击标题可收起）</div>

            <details className="guide-details" open>
              <summary>⭐ 1. 羁绊指令、临场羁绊进化与搭档觉醒</summary>
              <div className="guide-content">
                <p>
                  <span className="guide-tag">羁绊指令</span>{' '}
                  <strong>亲密度 ≥ 100 时在对战面板激活，每只宝可梦每场战斗限 1 次：</strong>
                </p>
                <p>• <strong>「坚持住」</strong>：清除全部异常状态 ＋ 物防/特防各+1阶 ＋ 恢复 30% 最大 HP</p>
                <p>• <strong>「站起来」</strong>：倒下濒死时以 1 HP 复苏 ＋ 物攻/特攻各+1阶 ＋ 本回合绝对锁血</p>
                <p>• <strong>「快躲开」</strong>：对手本次攻击必定 MISS ＋ 速度+1阶 ＋ 闪避+1阶</p>
                <p>• <strong>「趁现在」</strong>：本次行动必定先手 ＋ 必定暴击（伤害×1.5且无视防御增益）</p>
                <p>• <strong>🌟 逆境临场羁绊进化</strong>：满足进化等级/亲密度的未进化伙伴在战斗 HP ≤ 50% 时，可直接点击对战栏【羁绊临场进化】当场进化重算种族值并回复活力；亲密≥200可无需钥石触发【羁绊 Mega 进化】。</p>

                <p style={{ marginTop: 8 }}>
                  <span className="guide-tag">搭档觉醒 &amp; 努力值(EV)</span>{' '}
                  <strong>亲密度 ≥ 200 觉醒为「搭档」后，可在队伍详情自由指定六维培育偏向，随实战与特训一路补足种族值（可放心玩真爱宝宝队）：</strong>
                </p>
                <p>• <strong>出战制努力值（EV）</strong>：严格遵循原作——仅<strong>本场实际登场参战</strong>或携带<strong>学习装置</strong>的宝可梦在击倒对手后获得对应物种努力值（总上限 510，单项上限 252）；日常【特训】与性格薄荷/王冠/胶囊/膏药亦可在背包与剧情中精确塑造六维。</p>
                <p>• <strong>搭档成长阶梯（随【可命令等级】解锁；原种族不足上限者补足至上限，已达标者获额外加值）：</strong></p>
                <div className="guide-subtable">
                  <div className="tier-chip">Lv ≤ 28：补至 <strong>440</strong>（或 <strong>+15</strong>）</div>
                  <div className="tier-chip">Lv 29~43：补至 <strong>480</strong>（或 <strong>+20</strong>）</div>
                  <div className="tier-chip">Lv 44~54：补至 <strong>510</strong>（或 <strong>+30</strong>）</div>
                  <div className="tier-chip">Lv 55~69：补至 <strong>540</strong>（或 <strong>+40</strong>）</div>
                  <div className="tier-chip">Lv 70~100：补至 <strong>550</strong>（或 <strong>+50</strong>）</div>
                </div>
              </div>
            </details>

            <details className="guide-details" open>
              <summary>⭐ 2. 28 种动态场地、招式对抗与气场觉醒三选一</summary>
              <div className="guide-content">
                <p><span className="guide-tag">28 种动态场地</span> 涵盖森林、浅滩、深海、熔岩火山、雷暴平原、冰雪冻原、钟乳洞窟、幽灵古堡、都市街巷、流星瀑布、反转世界等 28 类实装环境修正（属性威力增减、特定球种如潜水球/黑暗球真实场景加成、场地专属特效显示）。</p>
                <p><span className="guide-tag">招式对抗 &amp; 口糊战术</span> 支持对波拼招（差值 ≤20% 僵持反冲，&gt;20% 贯穿命中）与战中自由口糊战术输入框（借掩体、高低差俯冲、环境导电等由裁判小模型实时裁决为引擎数值修正）。</p>
                <p><span className="guide-tag">14 款 C 级新手气场 &amp; 事迹觉醒</span> 开局提供 14 款严格平衡的 C 级新手气场（仅含①单一招牌效果，无②额外能力倍率）；当你在旅途中达成关键事迹（夺取徽章、击败干部、平息异变等）时，将触发<strong>【新气场觉醒三选一】</strong>，由你自己拍板收录进个人气场库并随时切换！</p>
              </div>
            </details>

            <details className="guide-details" open>
              <summary>⭐ 3. 双轨制道馆挑战、王牌 AI 与联盟守擂职务</summary>
              <div className="guide-content">
                <p><span className="guide-tag">双轨制馆主阵容</span> 自由顺序挑战全地区道馆！系统为 163 位官方馆主/队长/天王/冠军/干部/劲敌配置了专属战术风格与代表阵容：</p>
                <p>• <strong>道馆考核模式</strong>：根据你当前地区持有的【徽章数（0~7枚）】动态匹配 Lv.14 ~ Lv.56 的代表宝可梦进化阶段与出战只数（2~6只）。</p>
                <p>• <strong>馆主全力主力队 &amp; 王牌机制 AI</strong>：非考核切磋、再战或高阶赛事中，馆主将派出 Lv.66+ 满编 6 只王牌主力；对战 AI 会智能保留 Mega / Z招式 / 极巨化 / 太晶化至其<strong>王牌宝可梦（Ace）</strong>或绝境时刻再行爆发，绝不首回合乱交底牌。</p>
                <p>• <strong>地区大会 vs 联盟本部双轨荣誉</strong>：各地区「联盟大会（16强/8强/4强/季军/亚军/优胜）」与「联盟本部挑战（突破四天王 / 登顶地区冠军）」独立授予专属奖章；18 属性专家大师章需培育满 <strong>6 只 Lv.50+ 对应属性不同宝可梦</strong>方可加冕！</p>
                <p>• <strong>🏛️ 玩家馆主 / 天王 / 冠军守擂台</strong>：以官方职务开局或夺冠晋升后，可在剧情侧栏开启【联盟职务守擂台】，每周领取联盟津贴并迎战登门挑战者刷新连胜纪录！</p>
              </div>
            </details>

            <details className="guide-details" open>
              <summary>⭐ 4. 树果宝芬料理、双轨制技能机与楼层同步背包</summary>
              <div className="guide-content">
                <p><span className="guide-tag">🍲 可视化宝芬料理</span> 任何身份均可在背包内点击【宝芬料理】挑选 2~5 颗树果开锅（培育家身份享额外火候检定与收益加成）！依据辣/涩/甜/苦/酸五味提升对应个体值与亲密度，<strong>大成功可直接令个体值突破 31 上限（最高至 45）</strong>。</p>
                <p><span className="guide-tag">💿 技能机双轨制</span> 默认采用推荐双轨制：冲浪、地震、十万伏特、守住等经典核心技能机<strong>永久无限复用</strong>；其余招式记录单次教学消耗 1 张，但会<strong>永久解锁洛托姆手机「友好商店 → 招式记录蓝图复刻」（₽3,000 随时重印）</strong>。亦可在「UI 外观」切换为全部无限或全部消耗。</p>
                <p><span className="guide-tag">↩️ 可撤回场外行动 &amp; 楼层回滚</span> 在 UI 内使用道具、进化、做宝芬、导入模块、交换或发小手机私信都会生成待同步记录（发送下一幕前支持<strong>一键撤回还原</strong>），随下一轮行动精准同步给剧情 AI，并在该层气泡下折叠归档；删除或回滚任意历史楼层时，好感度、进化与背包状态均会精确回溯不留脏数据。</p>
              </div>
            </details>

            <details className="guide-details">
              <summary>⭐ 5. 竞速大赛与华丽大赛（点击展开）</summary>
              <div className="guide-content">
                <p>• <strong>竞速比赛</strong>：支持陆地、冲浪、飞行、接力赛制；先制/提速/改地/干扰/攻击招式各自转化为赛道位移与检定阈值修正，偶数回合触发赛道环境事件骰。</p>
                <p>• <strong>华丽大赛</strong>：包含【初审单人表演】与【华丽对决】（双方 100 华丽点，限时 4 轮），结合招式视觉演出分、双招连携与借招反制决出华丽缎带得主。</p>
              </div>
            </details>

            <details className="guide-details">
              <summary>⭐ 6. 由克希世界书 &amp; 设置内 DIY / DLC 扩展创意工坊（点击展开）</summary>
              <div className="guide-content">
                <p>• <strong>由克希 · 世界书知识库</strong>：内置全地区/人物/机制动态知识条目与实时关键词触发模拟器；位于顶栏【AI与预设】设置内的【🧩 DIY / DLC 工坊】统一管理原创角色、多形态宝可梦、招式、特性、道具以及 7 大标准模板 DLC 条目。</p>
              </div>
            </details>

            <details className="guide-details">
              <summary>⭐ 7. 洛托姆手机 &amp; 11 款世代便携扩展模块（点击展开）</summary>
              <div className="guide-content">
                <p>• <strong>核心终端</strong>：常驻侧栏底部的洛托姆手机整合了表/里双区论坛、NPC 私信通讯录（人际栏一键直达并同步至下一幕剧情）、<strong>友好商店</strong>（按当前所在地区特产与可命令等级分级解锁货架，含招式蓝图复刻）、<strong>宝可梦培育屋</strong>、<strong>宝可梦HOME</strong>、宝可梦后院与<strong>🔄 通讯交换终端</strong>（奇迹交换 &amp; 高好感 NPC 交换；通信进化保留给道具「连接绳」）。</p>
                <p>• <strong>⌚ 世代扩展插件舱</strong>：旅途中获得或购买神奥宝可表扩展（亲密检查器 / 寻宝探测仪 / 培育屋监视器 / 属性相克表）、城都宝可齿轮电台、丰缘赛事领航员、合众即时通讯器、卡洛斯全息通讯器、伽勒尔洛托姆自行车涡轮等 11 款模块道具后，在背包点【📲 导入小手机】即可永久解锁对应实用功能！</p>
              </div>
            </details>
          </div>
        )}

        {/* STEP 1: Identity */}
        {step === 1 && (
          <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h3 style={{ margin: 0 }}>🪪 第 2 步：主角档案与身份</h3>
            <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 180px', gap: 12 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                  {isPokemonSelf ? '主角名字（宝可梦昵称）*' : '玩家名字 *'}
                </label>
                <input
                  className="input"
                  value={playerName}
                  onChange={e => setPlayerName(e.target.value)}
                  placeholder="例如：赤红 / 叶子 / 小智 / 小光 / 自定义姓名"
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
                <label style={{ fontSize: 12, fontWeight: 700 }}>主线身份（8 大类 17 种身份，或自定义手填）*</label>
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
                      const nextKey = e.target.value;
                      setIdentityKey(nextKey);
                      setIdentityExtra('');
                      if (nextKey === '野生宝可梦') {
                        setStartingMoney(0);
                      } else if (identityKey === '野生宝可梦' && startingMoney === 0) {
                        setStartingMoney(3000);
                      }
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

              {/* Live Route / Organization / Pokemon-Self UI & Medal System Preview Banner */}
              <div
                className="identity-route-banner"
                style={{
                  marginTop: 10,
                  borderLeftColor: previewIdProfile.bannerAccent,
                  background: previewIdProfile.bannerBg,
                  padding: '9px 12px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                  <strong style={{ fontSize: 12.5, color: 'var(--text-primary)' }}>
                    {previewIdProfile.badgeEmblem} {previewIdProfile.bannerLabel}
                  </strong>
                  <span className="tag-badge" style={{ fontSize: 10.5 }}>
                    默认荣誉盒：{previewIdProfile.badgeCaseButtonLabel}
                  </span>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.55 }}>
                  <span>当前阶段：{previewIdProfile.rankHintFn(0)}</span>
                  <span style={{ marginLeft: 10 }}>
                    · 界面自动适配：{previewIdProfile.partyTabLabel} / {previewIdProfile.bagTabLabel} / {previewIdProfile.boxShortLabel} / {previewIdProfile.commandLabel}
                  </span>
                </div>
                {previewIdProfile.isOrgMember && (
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 3 }}>
                    🏴 组织阶梯：0~1 枚徽记下层成员 → 2~3 枚行动队长 → 4 枚干部候补 → ≥5 枚核心干部（直属首领）
                  </div>
                )}
                {previewIdProfile.isWildPokemon && (
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 3 }}>
                    🐾 荒野规则：无初始金钱（以物易物）、自身固定占 1 号位本体、超 6 只同伴自动回巢穴；收集 5 枚族群护符解锁「霸主」形态！
                  </div>
                )}
              </div>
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
                  {expectedAiAuraRank === 'C' ? '（严格遵循 C 级仅含①单效果规范）' : ''}
                  ，自动记入气场库并实时生效！
                </div>
              )}

              {auraMode === 'preset' && (
                <div>
                  <select className="select" value={auraId} onChange={e => setAuraId(e.target.value)}>
                    <optgroup label="🌱 默认旅人可选 C 级气场（共 14 款 · 严格平衡起步）">
                      {BUILTIN_AURAS.filter(a => a.ownerName === '默认旅人').map(a => (
                        <option key={a.id} value={a.id}>
                          [{a.rank}级] {a.title} — {a.description}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="👑 原作传奇人物经典气场体验">
                      {BUILTIN_AURAS.filter(a => a.ownerName !== '默认旅人').map(a => (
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
                <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: 10 }}>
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
                    <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>
                      气场效果描述（按规范填写「① 触发时机 + 精确量化效果」，全队生效）
                    </label>
                    <input
                      className="input"
                      value={customAuraDesc}
                      onChange={e => setCustomAuraDesc(e.target.value)}
                      placeholder="例如：① 使用接触/近身攻击招式时，威力 ×1.2（全队生效）"
                    />
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                      当前 {customAuraRank} 级规范：{AURA_RANK_SPECS[customAuraRank].effect1Rule} ｜ {AURA_RANK_SPECS[customAuraRank].effect2Rule}
                    </div>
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

            <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: 12, alignItems: 'center' }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                  {previewIdProfile.isWildPokemon
                    ? '初始金钱 / 交换物价值 (₽，野生默认 0)'
                    : `初始${previewIdProfile.moneyLabel} (₽)`}
                </label>
                <input className="input" type="number" min={0} step={500} value={startingMoney} onChange={e => setStartingMoney(Number(e.target.value) || 0)} />
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.6, paddingTop: 14 }}>
                <strong style={{ color: 'var(--accent)' }}>
                  当前身份初始{previewIdProfile.commandLabel}等级：Lv.{startCmdLv}（搭档自动定档：{startPartnerTierLabel}）
                </strong>
                <div>
                  按身份定级自动分配（常规新手 Lv.15 起步覆盖首馆 ｜ 馆主 Lv.65 持8徽章 ｜ 天王 Lv.75 ｜ 冠军 Lv.90），后续随{previewIdProfile.approvalNoun}按递减公式成长（&lt;30 +10 ｜ 30~49 +7 ｜ 50~69 +4 ｜ ≥70 +2，上限 100）。
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: Full Regions & Full Cities + Custom */}
        {step === 2 && (
          <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h3 style={{ margin: 0 }}>🗺️ 第 3 步：全地区与全城市选择（支持自定义手填）</h3>

            <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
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

            <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 180px', gap: 12 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>具体初始地点（可选自定义）</label>
                <input
                  className="input"
                  value={startLocation}
                  onChange={e => setStartLocation(e.target.value)}
                  placeholder="例如：大木研究所门口 / 港口栈桥 / 宝可梦中心二楼 / 常青森林入口"
                />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>📅 启程历法日期</label>
                <input
                  className="input"
                  value={startDate}
                  onChange={e => setStartDate(e.target.value)}
                  placeholder="例如：4月1日"
                />
              </div>
            </div>

            {/* Rival Setup Block */}
            <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <label style={{ fontSize: 12.5, fontWeight: 800 }}>🔥 宿命劲敌配置（动态成长阵容 · 记录交手胜负）</label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(
                    [
                      ['auto', 'AI 按地区自然安排（默认）'],
                      ['canon', '选择原作劲敌'],
                      ['custom', '自定义专属劲敌'],
                      ['none', '暂不设劲敌'],
                    ] as const
                  ).map(([m, label]) => (
                    <button
                      key={m}
                      type="button"
                      className={`btn ${rivalMode === m ? 'btn-primary' : ''}`}
                      style={{ padding: '4px 10px', fontSize: 11.5 }}
                      onClick={() => setRivalMode(m)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {rivalMode === 'auto' && (
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  旅途中将由剧情 AI 结合你所在的<strong>{finalRegion || '当前地区'}</strong>自然安排同辈劲敌邂逅，也可在进入游戏后随时于右侧「人际」面板登记劲敌。
                </div>
              )}

              {rivalMode === 'canon' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    勾选 1~3 位你希望在本周目重点交锋的原作劲敌（优先高亮当前所选地区劲敌，支持跨地区多选）：
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
                    {[...CANON_RIVAL_OPTIONS]
                      .sort((a, b) => (a.region === finalRegion ? -1 : 1) - (b.region === finalRegion ? -1 : 1))
                      .map(rv => {
                        const checked = selectedCanonRivals.includes(rv.name);
                        const isSameRegion = rv.region === finalRegion;
                        return (
                          <label
                            key={rv.name}
                            className="card"
                            style={{
                              padding: '6px 9px',
                              display: 'flex',
                              alignItems: 'flex-start',
                              gap: 7,
                              cursor: 'pointer',
                              borderColor: checked ? 'var(--accent)' : isSameRegion ? 'var(--gold)' : 'var(--border-color)',
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedCanonRivals(prev =>
                                  prev.includes(rv.name) ? prev.filter(x => x !== rv.name) : [...prev, rv.name],
                                )
                              }
                              style={{ marginTop: 3 }}
                            />
                            <div style={{ fontSize: 11.5, lineHeight: 1.4 }}>
                              <strong>{rv.name}</strong>{' '}
                              <span style={{ fontSize: 10.5, color: isSameRegion ? 'var(--gold)' : 'var(--text-muted)' }}>
                                ({rv.region.replace('地区', '')} · {rv.starter})
                              </span>
                              <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{rv.note}</div>
                            </div>
                          </label>
                        );
                      })}
                  </div>
                </div>
              )}

              {rivalMode === 'custom' && (
                <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 110px 150px 160px', gap: 8 }}>
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 3 }}>劲敌姓名 *</label>
                    <input className="input" value={customRivalName} onChange={e => setCustomRivalName(e.target.value)} placeholder="例如：凛 / 苍真" />
                  </div>
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 3 }}>性别</label>
                    <select className="select" value={customRivalGender} onChange={e => setCustomRivalGender(e.target.value)}>
                      <option value="女">女</option>
                      <option value="男">男</option>
                      <option value="其他">其他</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 3 }}>头衔定位</label>
                    <input className="input" value={customRivalTitle} onChange={e => setCustomRivalTitle(e.target.value)} placeholder="青梅竹马劲敌" />
                  </div>
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 3 }}>初始搭档宝可梦</label>
                    <input className="input" value={customRivalStarter} onChange={e => setCustomRivalStarter(e.target.value)} placeholder="例如：利欧路 / 六尾" />
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 3 }}>劲敌性格与羁绊背景</label>
                    <input
                      className="input"
                      value={customRivalPersona}
                      onChange={e => setCustomRivalPersona(e.target.value)}
                      placeholder="例如：表面傲娇毒舌、实则每次大赛都会在观众席偷偷记录主角战术的世家大小姐..."
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 3: Full Pokemon Team Config */}
        {step === 3 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {isPokemonSelf && (
              <PokemonDraftCard
                title="★ 玩家自身本体（1号槽 · 不可离队）"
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
                    onClick={() => setPartyDrafts(arr => [...arr, makeEmptyDraft('')])}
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
