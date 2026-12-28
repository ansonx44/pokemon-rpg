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
        fieldId: 'standard',
        auraMode,
        auraId: auraMode === 'preset' ? auraId : '',
        customAura: builtCustomAura,
        startingMoney,
        commandLevel: startCmdLv,
        selfPokemon: isPokemonSelf ? selfPokemon : undefined,
        partyMode,
        partyDrafts: partyMode === 'manual' ? partyDrafts.filter(hasDraftSpecies) : [],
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
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-gold"
              style={{ padding: '6px 10px', fontSize: 12 }}
              title="播放原卡 14.5 同款红绿蓝无缝循环开局主题曲"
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

        {/* STEP 0: Credits & Guide (Original Card 14.5 Full Credits + 8-Section Guide + Standalone Note) */}
        {step === 0 && (
          <div className="card guide-box" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="guide-standalone-banner">
              <strong>🎮 独立桌面版说明：</strong>
              剧情由你配置的 AI 接口与预设执笔（内置完整版 <strong>宝可梦 Utaha 1029</strong>，亦可在「AI 与预设」导入任意自定义酒馆预设 JSON），战斗数值与回合结算由本地魔改 <code>@pkmn/sim</code> 引擎真实执行并生成详细伤害报表，战报自动回流给 AI 续写演出；顶部栏支持一键检查与无损增量更新。
            </div>

            <div className="thanks-box">
              <div className="thanks-title">📜 制作与共创致谢</div>
              <div className="thanks-author-note">
                原卡作者：<strong>飞仙儿</strong>（原角色卡发布于类脑子站，二改需要授权。喜欢的话点赞、回复支持一下，不然都没动力了。）
              </div>
              <div className="thanks-content">
                <p>
                  <strong>【二创说明】</strong>本卡基于 <strong>南居巷</strong> 大佬的宝可梦大世界卡二创制作，但所有条目都重做了，基本可以说是张新卡了。
                </p>
                <p><strong>【共创】</strong></p>
                <p>• <strong>HKG3</strong>：将原版文字状态栏全面MVU化并梳理世界书分类结构（是所有后续修改的基础），补充大量绿灯人物与联盟大会世界书基础。</p>
                <p>• <strong>弦九</strong>：全新MVU状态栏，增加了图鉴、属性克制查询、徽章盒、DIY宝可梦/技能/道具/特性等大量提升游玩体验的功能。其中点击道具、特性、招式就能一键显示效果的功能，意味着再也不用去网页搜索相关数据了，非常便利（而且图鉴这些完全不占用TOKEN，存在浏览器缓存中）。一天十更的勤奋更是恐怖如斯。目前还在改善图标和各项功能。</p>
                <p>• <strong>duuujr</strong>：【同层论坛小手机】的原作者，包含论坛、通讯录、群聊与德文商店等功能，可用于远程联系劲敌、查看论坛讨论和自定义论坛风格；现已由<strong>狮子酱~</strong>接手并整合。顺带本卡封面也是母怪力侠制作的（论坛可能有母怪力真实你哦）。</p>
                <p>• <strong>狮子酱~</strong>：【宝可梦小手机整合】：整合并持续维护论坛、训练家通讯录、得文云仓、得文培育中心、得文商店、宝可梦后院，以及创意工坊、训练家广场、通讯交换等功能；支持AI论坛与91论坛、宝可梦云端存取、繁育孵化与遗传、旅行养成、DIY作品发布导入、在线交流与指定/随机交换，并持续完善联机、安全、版本更新和手机端体验。</p>
                <p>• <strong>浩二</strong>：基于弦九状态栏，制作了剑盾风和黑白2风状态栏 UI，可下载后切换（状态栏只能开一个，注意状态栏菜单里更新为最新版）。</p>
                <p>• <strong>掌机</strong>：情境框与战斗框的美化，也是在酒馆助手的局部脚本（支持自定义配色方案，默认用的是我肘击出的图鉴方案，可以换纯色）。</p>
                <p>• <strong>猫皮过长</strong>：宝可梦风的思维链美化。</p>
                <p>• <strong>ΛΣƬ-骨科杯！你们知道吗？</strong>：宝可梦风格的变量更新美化。</p>
                <p>• <strong>龙傲天</strong>：高强度测试试玩版并反馈了大量bug，提供各方面的玩法优化建议以及GIF图封面的制作。</p>
                <p>• <strong>烟海</strong>：同样在试玩阶段熬夜测试并反馈了小手机等大量bug。</p>
                <p><strong>【感谢】</strong></p>
                <p>• <strong>梦星</strong> 大佬授权的【归墟】反篡改核心架构思路</p>
                <p>• <strong>Rhysz瑞</strong> 大佬授权的命一串【技能招式美化】</p>
                <p>• <strong>泉此方</strong> 大佬授权的二改预设</p>
                <p>• <strong>SoliUmbra</strong>：大佬授权的小猫之神预设二改权限</p>
                <p>• <strong>柏柏</strong> 大佬的音乐播放器</p>
                <p>• <strong>Michael0421</strong> 大佬授权的防止3.1偷懒提示词（全面激活战斗智力）</p>
                <p>• <strong>SheepSheep</strong> 大佬授权的咩咩预设二改</p>
                <p>• <strong>akiyama43</strong> 大佬授权的fuck红楼梦去古风提示词</p>
                <p>• <strong>鏡ノはな</strong> 大佬的都市宝可梦EJS条目参考（省TOKEN又智能触发，太好用了）</p>
              </div>
            </div>

            <div className="guide-title">📖 核心系统与玩法指南（默认展开，点击标题可收起）</div>

            <details className="guide-details" open>
              <summary>⭐ 1. 羁绊指令与搭档觉醒</summary>
              <div className="guide-content">
                <p>
                  <span className="guide-tag">羁绊指令</span>{' '}
                  <strong>亲密度 ≥ 100 时可发动（状态栏战场有快速指令），每只宝可梦每场战斗限 1 次：</strong>
                </p>
                <p>• <strong>「坚持住」</strong>：清除全部异常状态 ＋ 物防/特防各+1阶 ＋ 恢复30%最大HP</p>
                <p>• <strong>「站起来」</strong>：倒下濒死时以 1 HP 复苏 ＋ 物攻/特攻各+1阶 ＋ 本回合绝对锁血</p>
                <p>• <strong>「快躲开」</strong>：对手本次攻击必定 MISS ＋ 速度+1阶 ＋ 闪避+1阶</p>
                <p>• <strong>「趁现在」</strong>：本次行动必定先手 ＋ 必定暴击（伤害×1.5且无视防御增益）</p>
                <p>• <strong>逆境被动</strong>：亲密≥100可在危机时提前进化先手拦截；亲密≥200可无需钥石直接触发【羁绊Mega进化】。</p>

                <p style={{ marginTop: 8 }}>
                  <span className="guide-tag">搭档觉醒</span>{' '}
                  <strong>长期陪伴的宝可梦不用纠结种族值太低，亲密度 ≥ 200 觉醒为搭档（名字带「搭档」前缀）后，会随战斗与特训一路成长（可放心玩宝宝队）：</strong>
                </p>
                <p>• <strong>觉醒瞬间</strong>：六项个体值（IV）各 <strong>+10</strong>（上限 31，特训已突破 31 者保留）；并立刻按你的培育方向发放总成长点数的 <strong>30%</strong>（系统会列出六维分配方案供你确认）。</p>
                <p>• <strong>成长上限（随【可命令等级】解锁；原种族不足上限者补足至上限，原种族已达标者改获额外加值，二者取其一）：</strong></p>
                <div className="guide-subtable">
                  <div className="tier-chip">Lv ≤ 28：补至 <strong>440</strong>（或 <strong>+15</strong>）</div>
                  <div className="tier-chip">Lv 29~43：补至 <strong>480</strong>（或 <strong>+20</strong>）</div>
                  <div className="tier-chip">Lv 44~54：补至 <strong>510</strong>（或 <strong>+30</strong>）</div>
                  <div className="tier-chip">Lv 55~69：补至 <strong>540</strong>（或 <strong>+40</strong>）</div>
                  <div className="tier-chip">Lv 70~100：补至 <strong>550</strong>（或 <strong>+50</strong>）</div>
                </div>
                <p>• <strong>单项封顶与进化</strong>：单项加值后最高到 <strong>150</strong>（原本 ≥150 的项不再加）。进化后会按新形态重算上限，已经拿到手的加值会完整保留。</p>
                <p>• <strong>如何成长（击败对手或者特训会增长，但后备不涨；搭档觉醒前增长个体值，觉醒后同步增长种族值）：</strong></p>
                <p> - 打赢强敌（对手高你 3 级以上，或馆主/霸主/头目/神兽）：个体值 <strong>+3</strong>，搭档再加种族值 <strong>+6</strong></p>
                <p> - 打赢势均力敌的对手（等级差在 ±2 级内）：个体值 <strong>+2</strong>，搭档再加种族值 <strong>+4</strong></p>
                <p> - 打赢较弱的对手（低你 3~9 级）：个体值 <strong>+1</strong>，搭档再加种族值 <strong>+2</strong>（低 10 级以上不再增长）</p>
                <p> - 参加【特训】：参训宝可梦个体值大幅提升（且可突破 31 上限），搭档还能同步获得双倍种族值成长。</p>
                <p> - 携带力量系列道具：战斗时速度减半，但击倒对手或特训后，对应属性个体值额外 <strong>+2</strong>。</p>
              </div>
            </details>

            <details className="guide-details" open>
              <summary>⭐ 2. 动画真实对战、招式对抗与气场</summary>
              <div className="guide-content">
                <p><span className="guide-tag">招式对抗</span> 经典的对波或近身对抗情节，可通过招式对抗指令发动（无视先后手，不计属性克制）：</p>
                <p>• 两者伤害算式差值 ≤ 20% 时形成僵持，双方各承受【差值 + 5】的抵消反冲伤害。</p>
                <p>• 差值 ＞ 20% 时强方招式贯穿弱方招式，并以【两招差值伤害】直接命中弱方。</p>
                <p><span className="guide-tag">物理交互</span> 结合了【游戏精确回合制+动画战术灵活】，最大限度体现AI战斗的乐趣。所有战术都会给予数值化修正。复刻经典的高空躲技能、旋转水炮，跳起躲地震，打弱点加暴击，掩体减命中，拿武器进行招式变体（如拿石头岩石伤害，投掷汽水水属性伤害），甚至能盘外招 电光一闪抢敌人精灵球，让对方放不出底牌。（高低俯冲势能×1.2、掩体提供命中-20%、浸水后速度-1阶/电系×1.5/火系×0.5、着火每回合扣5点HP等）。</p>
                <p><span className="guide-tag">气场加成</span> 由训练家事迹或宝可梦身份决定的常驻加成：</p>
                <p>• <strong>① 招牌量化</strong>：C级(路人/小委托)单项×1.2或阶+1；B级(道馆/城镇级)单项×1.5；A级(天王/地区级)×1.8或双效果复合；S级(神兽/世界级)×2或全场规则。</p>
                <p>• <strong>② 阶级强化</strong>：馆主/劲敌单阶+1；天王/干部单阶+2；霸主/冠军全阶+1；神兽全阶+2。</p>
              </div>
            </details>

            <details className="guide-details" open>
              <summary>⭐ 3. 自由挑战制与道馆实力定档</summary>
              <div className="guide-content">
                <p>本世界无固定线性挑战顺序，可按任意顺序挑战各地道馆。馆主会根据你当前地区的【徽章数量】动态调整考核实力：</p>
                <p>• <strong>0 枚徽章</strong>：馆主等级 <strong>Lv.12~15</strong>｜出战 <strong>2</strong> 只｜搭档 <strong>0</strong> 只｜机制 <strong>0</strong> 种</p>
                <p>• <strong>1 枚徽章</strong>：馆主等级 <strong>Lv.18~21</strong>｜出战 <strong>2</strong> 只｜搭档 <strong>0</strong> 只｜机制 <strong>0</strong> 种</p>
                <p>• <strong>2~3 枚徽章</strong>：馆主等级 <strong>Lv.24~33</strong>｜出战 <strong>3</strong> 只｜搭档 <strong>2</strong> 只｜机制 <strong>1</strong> 种</p>
                <p>• <strong>4~5 枚徽章</strong>：馆主等级 <strong>Lv.36~45</strong>｜出战 <strong>4</strong> 只｜搭档 <strong>3</strong> 只｜机制 <strong>2</strong> 种</p>
                <p>• <strong>6 枚徽章</strong>：馆主等级 <strong>Lv.48~51</strong>｜出战 <strong>5</strong> 只｜搭档 <strong>4</strong> 只｜机制 <strong>2</strong> 种</p>
                <p>• <strong>7 枚徽章</strong>：馆主等级 <strong>Lv.54~57</strong>｜出战 <strong>6</strong> 只｜搭档 <strong>5</strong> 只｜机制 <strong>3</strong> 种</p>
                <p>• <strong>天王挑战</strong>：基准 <strong>Lv.75</strong>｜双方亮 6 选 <strong>3</strong> 出战，含 <strong>3</strong> 只搭档与 <strong>3</strong> 种机制（非挑战赛的全力模式为 <strong>6</strong> 只全战、<strong>6</strong> 搭档、<strong>4</strong> 机制）</p>
                <p>• <strong>冠军挑战</strong>：基准 <strong>Lv.80</strong>（全力模式 80+）｜出战 <strong>6</strong> 只｜搭档 <strong>6</strong> 只｜机制 <strong>5</strong> 种</p>
                <p>• <strong>阿罗拉诸岛巡礼</strong>（无道馆，按已完成大考验数 0~4 定级）：队长等级随考验数从 Lv.12 升至 Lv.36，岛屿之王/女王从 Lv.14 升至 Lv.62；出战队伍由 <strong>2 只（1 搭档 / 0 机制）</strong> 逐步升至 <strong>6 只（5 搭档 / 3 机制）</strong>，联盟战为 <strong>6 只全搭档 + 4~5 种机制</strong>。</p>
                <p>• <strong>神兽与幻兽铁律</strong>：野外遭遇传说宝可梦固定为 <strong>二级神与幻兽 Lv.65~70</strong>、<strong>一级神 Lv.90</strong>、<strong>创世神 Lv.100</strong>（全员 HP×2），绝不会因为玩家等级低而变弱。</p>
                <p>• <strong>机制道具获取</strong>：道馆战后无论胜负，馆主均会在结算时指点其所用机制道具（钥石/Z纯晶/太晶珠/极巨汤）的获取地点并记入支线。</p>
              </div>
            </details>

            <details className="guide-details" open>
              <summary>⭐ 4. 特训机遇与宝芬料理（动画风提升实力，避免打怪刷机）</summary>
              <div className="guide-content">
                <p><span className="guide-tag">特训机遇</span> 抵达新城镇或战斗失利后必定出现（以一集动画剧情展开）。</p>
                <p>• 可指定领悟新技能、赚取高额报酬、提升亲密度、获得机制线索。</p>
                <p>• 特训可使单项个体值<strong>突破 31 上限</strong>（如提升至 35/31），搭档还可同步提升种族值。</p>
                <p><span className="guide-tag">培育家宝芬</span> 仅培育家身份才能读取到对应提示词（所以身份没培育家用不了）。使用2~5颗树果烹饪，依口味提升属性个体值与亲密度：</p>
                <p>• 辣(物攻) / 涩(特攻) / 甜(速度) / 苦(特防) / 酸(物防) / 三味(HP)。大成功个体+5亲密+5；成功个体+2亲密+3；合口性格亲密度翻倍。每只宝可梦每日限食 5 份。</p>
              </div>
            </details>

            <details className="guide-details" open>
              <summary>⭐ 5. 竞速玩法</summary>
              <div className="guide-content">
                <p>动画里经典的各种竞速比赛玩法，有陆地、冲浪、飞行、接力等多种形式。通过跑团骰子的随机性和观众、场地、事件的变化提升可玩性。即使速度再快失败也会减速</p>
                <p><span className="guide-tag">招式和物理交互都会转化为对应效果</span>：</p>
                <p>• <strong>先制类（神速/冲岩）</strong>：检定阈值-10，本回合位移 × 1.3。</p>
                <p>• <strong>提速类（高速移动/顺风）</strong>：阶级增加下回合生效，出招当回合自身位移 × 0.7。</p>
                <p>• <strong>改地类（冰光铺冰/撒菱）</strong>：改写赛道地形，后方单位需掷检定否则滑倒减速或降速。</p>
                <p>• <strong>干扰类（吐丝/催眠粉/吼叫）</strong>：命中使目标本回合检定阈值 -10~20 点。</p>
                <p>• <strong>攻击类</strong>：移动出手命中率×0.7且自身位移×0.85。命中使目标位移×0.6；若伤害达到其最大HP的 1/4 则直接导致目标翻车（本回合位移归零）。</p>
                <p>• <strong>连续出招惩罚</strong>：同一招式连续使用第 2 次起，检定阈值 <strong>-20</strong> 累加，更换其他招式后消除惩罚。</p>
                <p><span className="guide-tag">赛程机制</span>：每回合动态变换赛道地形；偶数回合触发环境事件骰（野生群干扰/天气突变）；每回合末观众掷骰触发声援或喝倒彩。</p>
              </div>
            </details>

            <details className="guide-details" open>
              <summary>⭐ 6. 华丽大赛</summary>
              <div className="guide-content">
                <p>华丽大赛分为【初审单人表演】与【华丽对决】（双方各持 100 华丽点，限时 4 轮，招式伤害减半）。</p>
                <p>• <strong>演出分</strong> ＝ 招式威力÷10 ＋ 视觉分(基础4 + 场地交互6 + 光效特效4 + 本系2) ＋ 双招组合分(+8) × 亲密度倍率。</p>
                <p>• <strong>点数扣减</strong>：招式命中扣除对手等同于【演出分】的点数；自身检定失误扣除自身【演出分÷2】点数；借招反制或化解对方招式使本轮演出分 × 1.5；连续压制每轮追加扣除 10 点。</p>
                <p>• <strong>评委与观众</strong>：3 位评委每轮末独立掷骰增减华丽点（±5点）；观众席根据焦点产生沸腾加分或压力减分。</p>
              </div>
            </details>

            <details className="guide-details" open>
              <summary>⭐ 7. DIY自创（技能 / 特性 / 道具 / 宝可梦）</summary>
              <div className="guide-content">
                <p>【弦九】制作的一个能极大提升游玩体验的功能。点击状态栏菜单「DIY」即可DIY宝可梦、技能、特性（比如赛尔号等其他世界观的、或者单纯自己原创设定），<strong>保存后全自动写入世界书常驻生效</strong>，无需手动配置：</p>
                <p>• <strong>本地图源</strong>：宝可梦与道具图片必须从本地选择并保存，不支持图床或网络图片直链，以免作品发布、分享或导入后出现图片无法显示的问题。</p>
                <p>• <strong>多形态与进化链</strong>：支持添加多个形态页（基础形态/进化形态/超极巨/Mega），可自定义种族值六维、多属性、原有/自创特性与分支进化触发条件。</p>
                <p>• <strong>创意工坊</strong>：DIY作品可通过小手机发布到创意工坊，也能浏览、点赞、分享并导入其他人的作品。但状态栏的DIY数据和图标、图鉴见过宝可梦等保存在浏览器缓存中，更换设备和浏览器会丢失尚未导本地设置</p>
              </div>
            </details>

            <details className="guide-details" open>
              <summary>⭐ 8. 小手机（论坛 / 通讯录 / 云仓 / 培育 / 商店 / 后院 / 创意工坊 / 广场 / 通讯交换）</summary>
              <div className="guide-content">
                <p>• <strong>酒馆内更新提醒</strong>：小手机和状态栏均在酒馆内部更新——小手机顶部版本号变<strong>红色</strong>代表有更新；状态栏请在状态栏<strong>设置</strong>里检查更新。（本独立版可直接在顶部栏一键检查并应用更新）</p>
                <p>• <strong>论坛与通讯</strong>：内置宝宝宝可萌大师论坛与91论坛，可自定义板块名称和AI提示词；训练家通讯录用于管理联系人，训练家广场提供联网交流与社区互动。</p>
                <p>• <strong>得文云仓</strong>：可将宝可梦传送到“宝可梦之家”云端保存并安全取回，在云仓、队伍、盒子、后院与交换之间移动时保持原有个体身份。</p>
                <p>• <strong>得文培育中心</strong>：支持亲本配对、产蛋、孵化、连续繁殖与家谱记录，并包含IV、性格、精灵球、特性及父母技能遗传等培育机制。</p>
                <p>• <strong>宝可梦后院</strong>：可让暂时不随队的宝可梦外出旅行，记录生活、关系、成长与旅行经历，需要时可返回最近的宝可梦中心。</p>
                <p>• <strong>得文商店</strong>：提供游戏内道具、装备和分类商品，使用正文中的游戏货币购买，并支持活动与商店目录更新。</p>
                <p>• <strong>创意工坊与通讯交换</strong>：可发布、浏览、点赞、分享和导入DIY宝可梦、招式、特性与道具；通讯交换支持指定交换与随机交换。</p>
                <p>• <strong>整合体验</strong>：以上功能统一在小手机中使用，并支持本地优先保存、公共联机、联机线路切换、版本检查与更新。</p>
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
                      气场效果描述（按原卡 14.5 规范填写「① 触发时机 + 精确量化效果」，全队生效）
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
                  按原卡 14.5 身份定级自动分配（常规新手 Lv.15 起步覆盖首馆 ｜ 馆主 Lv.65 持8徽章 ｜ 天王 Lv.75 ｜ 冠军 Lv.90），后续随{previewIdProfile.approvalNoun}按递减公式成长（&lt;30 +10 ｜ 30~49 +7 ｜ 50~69 +4 ｜ ≥70 +2，上限 100）。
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
