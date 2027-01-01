import React, { useEffect, useState } from 'react';
import { Search, Shield } from 'lucide-react';
import { TYPE_CHART, TYPE_CN, TYPE_COLORS, getTypeEffectiveness } from '@shared/constants';
import type { PokedexAbility, PokedexItem, PokedexMove } from '@shared/types';
import { api } from '../api';
import { ItemIcon } from './ItemIcon';
import { ItemDetailModal, type EnrichedPokedexItem } from './ItemDetailModal';

const TYPES_18 = Object.keys(TYPE_CHART);

export const MovesEncyclopediaTab: React.FC = () => {
  const [q, setQ] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<PokedexMove[]>([]);
  const [total, setTotal] = useState(0);
  const [activeMove, setActiveMove] = useState<PokedexMove | null>(null);
  const PAGE_SIZE = 48;

  useEffect(() => {
    const t = setTimeout(async () => {
      const res = await api.searchMoves(q, PAGE_SIZE, {
        type: typeFilter || undefined,
        category: catFilter || undefined,
        offset: page * PAGE_SIZE,
      });
      setItems(res.items);
      setTotal(res.total);
    }, 100);
    return () => clearTimeout(t);
  }, [q, typeFilter, catFilter, page]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="card" style={{ padding: 12, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ flex: '1 1 240px', position: 'relative' }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: 10, opacity: 0.6 }} />
          <input
            className="input"
            style={{ paddingLeft: 30 }}
            placeholder="搜索招式中文名、英文名或效果关键词（如 地震 / 暴风雪 / 畏缩）..."
            value={q}
            onChange={e => {
              setQ(e.target.value);
              setPage(0);
            }}
          />
        </div>
        <select
          className="select"
          style={{ width: 130 }}
          value={typeFilter}
          onChange={e => {
            setTypeFilter(e.target.value);
            setPage(0);
          }}
        >
          <option value="">全部属性</option>
          {TYPES_18.map(t => (
            <option key={t} value={t}>{TYPE_CN[t]}</option>
          ))}
        </select>
        <select
          className="select"
          style={{ width: 120 }}
          value={catFilter}
          onChange={e => {
            setCatFilter(e.target.value);
            setPage(0);
          }}
        >
          <option value="">全部分类</option>
          <option value="Physical">物理</option>
          <option value="Special">特殊</option>
          <option value="Status">变化</option>
        </select>
        <span className="tag-badge" style={{ alignSelf: 'center' }}>共 {total} 招</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: 8 }}>
        {items.map(mv => (
          <div
            key={mv.id}
            className="card"
            style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 5, cursor: 'pointer' }}
            title="点击查看完整招式说明与全图鉴可习得宝可梦"
            onClick={() => setActiveMove(mv)}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <strong style={{ fontSize: 13.5 }}>
                {mv.nameCn} <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500 }}>({mv.name})</span>
              </strong>
              <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                <span className="type-pill" style={{ background: TYPE_COLORS[mv.type] || '#64748b', fontSize: 10.5 }}>
                  {mv.typeCn}
                </span>
                <span className="tag-badge" style={{ fontSize: 10 }}>{mv.categoryCn}</span>
              </div>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <span>威力：<strong>{mv.basePower || '—'}</strong></span>
              <span>命中：<strong>{mv.accuracy === true ? '必中' : `${mv.accuracy}%`}</strong></span>
              <span>PP：<strong>{mv.pp}</strong></span>
              {mv.priority !== 0 && (
                <span style={{ color: mv.priority > 0 ? 'var(--gold)' : 'var(--danger)' }}>
                  优先度 {mv.priority > 0 ? `+${mv.priority}` : mv.priority}
                </span>
              )}
            </div>
            {mv.descCn && (
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>{mv.descCn}</div>
            )}
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', gap: 10, alignItems: 'center' }}>
        <button className="btn" disabled={page <= 0} onClick={() => setPage(p => Math.max(0, p - 1))}>上一页</button>
        <span style={{ fontSize: 12.5 }}>第 {page + 1} / {Math.max(1, Math.ceil(total / PAGE_SIZE))} 页</span>
        <button className="btn" disabled={(page + 1) * PAGE_SIZE >= total} onClick={() => setPage(p => p + 1)}>下一页</button>
      </div>
      {activeMove && <ItemDetailModal move={activeMove} onClose={() => setActiveMove(null)} />}
    </div>
  );
};

export const AbilitiesEncyclopediaTab: React.FC = () => {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<PokedexAbility[]>([]);
  const [total, setTotal] = useState(0);
  const PAGE_SIZE = 48;

  useEffect(() => {
    const t = setTimeout(async () => {
      const res = await api.searchAbilities(q, PAGE_SIZE, page * PAGE_SIZE);
      setItems(res.items);
      setTotal(res.total);
    }, 100);
    return () => clearTimeout(t);
  }, [q, page]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="card" style={{ padding: 12, display: 'flex', gap: 10, alignItems: 'center' }}>
        <div style={{ flex: 1, position: 'relative' }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: 10, opacity: 0.6 }} />
          <input
            className="input"
            style={{ paddingLeft: 30 }}
            placeholder="搜索特性中文名、英文名或战斗效果（如 威吓 / 大力士 / 降雨）..."
            value={q}
            onChange={e => {
              setQ(e.target.value);
              setPage(0);
            }}
          />
        </div>
        <span className="tag-badge">共 {total} 项特性</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: 8 }}>
        {items.map(ab => (
          <div key={ab.id} className="card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <strong style={{ fontSize: 13.5 }}>{ab.nameCn}</strong>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{ab.name}</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {ab.descCn || ab.shortDesc || '暂无详细描述'}
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', gap: 10, alignItems: 'center' }}>
        <button className="btn" disabled={page <= 0} onClick={() => setPage(p => Math.max(0, p - 1))}>上一页</button>
        <span style={{ fontSize: 12.5 }}>第 {page + 1} / {Math.max(1, Math.ceil(total / PAGE_SIZE))} 页</span>
        <button className="btn" disabled={(page + 1) * PAGE_SIZE >= total} onClick={() => setPage(p => p + 1)}>下一页</button>
      </div>
    </div>
  );
};

export const ItemsEncyclopediaTab: React.FC = () => {
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<EnrichedPokedexItem[]>([]);
  const [total, setTotal] = useState(0);
  const [selectedItem, setSelectedItem] = useState<EnrichedPokedexItem | null>(null);
  const PAGE_SIZE = 48;

  useEffect(() => {
    const t = setTimeout(async () => {
      const res = await api.searchItems(q, PAGE_SIZE, { kind: kind || undefined, offset: page * PAGE_SIZE });
      setItems(res.items);
      setTotal(res.total);
    }, 100);
    return () => clearTimeout(t);
  }, [q, kind, page]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="card" style={{ padding: 12, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <div style={{ flex: '1 1 240px', position: 'relative' }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: 10, opacity: 0.6 }} />
          <input
            className="input"
            style={{ paddingLeft: 30 }}
            placeholder="搜索道具中文名、英文名或效果（如 吃剩的东西 / 气势披带 / 进化石）..."
            value={q}
            onChange={e => {
              setQ(e.target.value);
              setPage(0);
            }}
          />
        </div>
        {(
          [
            ['', '全部道具'],
            ['ball', '精灵球'],
            ['berry', '树果'],
            ['held', '对战携带'],
            ['mega', '进化石 / Z纯晶'],
            ['tm', '💿 技能机 / 记录'],
            ['module', '⌚ 扩展模块'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            className={`btn ${kind === k ? 'btn-primary' : ''}`}
            style={{ padding: '5px 10px', fontSize: 12 }}
            onClick={() => {
              setKind(k);
              setPage(0);
            }}
          >
            {label}
          </button>
        ))}
        <span className="tag-badge">共 {total} 件</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: 8 }}>
        {items.map(it => (
          <div
            key={it.id}
            className="card"
            style={{ padding: 10, display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer' }}
            title="点击查看道具详细效果、获取地点参考或技能机可习得宝可梦"
            onClick={() => setSelectedItem(it)}
          >
            <ItemIcon itemId={it.id} nameCn={it.nameCn} size={30} />
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 13.5 }}>{it.nameCn}</strong>
                <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                  {it.isTm && (
                    <span
                      className="tag-badge"
                      style={{ fontSize: 10, padding: '0 5px', color: it.isPermanentTm ? 'var(--success)' : 'var(--gold)' }}
                    >
                      {it.isPermanentTm ? '永久TM' : '招式记录'}
                    </span>
                  )}
                  {it.locationHintCn && (
                    <span className="tag-badge" style={{ fontSize: 10, padding: '0 5px', color: 'var(--gold)' }}>
                      📍 地点参考
                    </span>
                  )}
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{it.name}</span>
                </div>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                {it.descCn || it.shortDesc || '点击查看详细效果与习得宝可梦'}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', gap: 10, alignItems: 'center' }}>
        <button className="btn" disabled={page <= 0} onClick={() => setPage(p => Math.max(0, p - 1))}>上一页</button>
        <span style={{ fontSize: 12.5 }}>第 {page + 1} / {Math.max(1, Math.ceil(total / PAGE_SIZE))} 页</span>
        <button className="btn" disabled={(page + 1) * PAGE_SIZE >= total} onClick={() => setPage(p => p + 1)}>下一页</button>
      </div>
      {selectedItem && <ItemDetailModal item={selectedItem} onClose={() => setSelectedItem(null)} />}
    </div>
  );
};

export const TypeChartCalculatorTab: React.FC = () => {
  const [mode, setMode] = useState<'def' | 'atk'>('def');
  const [def1, setDef1] = useState('Dragon');
  const [def2, setDef2] = useState('Ground');
  const [atk1, setAtk1] = useState('Ice');
  const [hoverCell, setHoverCell] = useState<{ r: string; c: string } | null>(null);

  const defList = [def1, def2].filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i);
  const defGroups = { x4: [] as string[], x2: [] as string[], x05: [] as string[], x025: [] as string[], x0: [] as string[] };
  if (defList.length > 0) {
    for (const atk of TYPES_18) {
      const m = getTypeEffectiveness(atk, defList);
      if (m >= 4) defGroups.x4.push(atk);
      else if (m === 2) defGroups.x2.push(atk);
      else if (m === 0.5) defGroups.x05.push(atk);
      else if (m > 0 && m <= 0.25) defGroups.x025.push(atk);
      else if (m === 0) defGroups.x0.push(atk);
    }
  }

  const atkGroups = { x2: [] as string[], x05: [] as string[], x0: [] as string[] };
  if (atk1) {
    for (const df of TYPES_18) {
      const m = getTypeEffectiveness(atk1, [df]);
      if (m === 2) atkGroups.x2.push(df);
      else if (m === 0.5) atkGroups.x05.push(df);
      else if (m === 0) atkGroups.x0.push(df);
    }
  }

  const renderGroupRow = (label: string, color: string, list: string[]) => {
    if (list.length === 0) return null;
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0', borderBottom: '1px dashed var(--border-color)' }}>
        <span style={{ minWidth: 74, fontWeight: 800, fontSize: 12.5, color }}>{label}</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {list.map(t => (
            <span key={t} className="type-pill" style={{ background: TYPE_COLORS[t] || '#64748b', fontSize: 11.5 }}>
              {TYPE_CN[t]}
            </span>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <strong style={{ fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Shield size={16} color="var(--accent)" /> 属性克制交互计算器
          </strong>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className={`btn ${mode === 'def' ? 'btn-primary' : ''}`} style={{ padding: '5px 12px', fontSize: 12 }} onClick={() => setMode('def')}>
              作为防御方（支持双属性）
            </button>
            <button type="button" className={`btn ${mode === 'atk' ? 'btn-primary' : ''}`} style={{ padding: '5px 12px', fontSize: 12 }} onClick={() => setMode('atk')}>
              作为攻击方
            </button>
          </div>
        </div>

        {mode === 'def' ? (
          <>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <select className="select" style={{ width: 160 }} value={def1} onChange={e => setDef1(e.target.value)}>
                <option value="">第一属性（无）</option>
                {TYPES_18.map(t => <option key={t} value={t}>{TYPE_CN[t]} ({t})</option>)}
              </select>
              <select className="select" style={{ width: 160 }} value={def2} onChange={e => setDef2(e.target.value)}>
                <option value="">第二属性（无）</option>
                {TYPES_18.map(t => <option key={t} value={t}>{TYPE_CN[t]} ({t})</option>)}
              </select>
              <div style={{ display: 'flex', gap: 5 }}>
                {defList.map(t => (
                  <span key={t} className="type-pill" style={{ background: TYPE_COLORS[t] || '#64748b' }}>
                    {TYPE_CN[t]}
                  </span>
                ))}
              </div>
            </div>
            <div>
              {renderGroupRow('4× 极弱', 'var(--danger)', defGroups.x4)}
              {renderGroupRow('2× 弱点', '#f97316', defGroups.x2)}
              {renderGroupRow('½× 抵抗', 'var(--success)', defGroups.x05)}
              {renderGroupRow('¼× 强抗', '#14b8a6', defGroups.x025)}
              {renderGroupRow('0× 免疫', 'var(--purple)', defGroups.x0)}
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <select className="select" style={{ width: 180 }} value={atk1} onChange={e => setAtk1(e.target.value)}>
                {TYPES_18.map(t => <option key={t} value={t}>{TYPE_CN[t]} ({t})</option>)}
              </select>
              {atk1 && (
                <span className="type-pill" style={{ background: TYPE_COLORS[atk1] || '#64748b' }}>
                  {TYPE_CN[atk1]}系招式
                </span>
              )}
            </div>
            <div>
              {renderGroupRow('2× 效果拔群', 'var(--danger)', atkGroups.x2)}
              {renderGroupRow('½× 效果不好', 'var(--accent)', atkGroups.x05)}
              {renderGroupRow('0× 没有效果', 'var(--purple)', atkGroups.x0)}
            </div>
          </>
        )}
      </div>

      {/* Interactive 18x18 Full Type Matrix */}
      <div className="card" style={{ padding: 12, overflowX: 'auto' }}>
        <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 8 }}>
          📊 完整 18×18 属性相克速查表（行 = 攻击方，列 = 防御方）
        </div>
        <table className="type-matrix-table">
          <thead>
            <tr>
              <th>攻＼防</th>
              {TYPES_18.map(df => (
                <th key={df} className={hoverCell?.c === df ? 'hl' : ''}>
                  <span className="type-matrix-head" style={{ background: TYPE_COLORS[df] }}>
                    {TYPE_CN[df].slice(0, 2)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {TYPES_18.map(atk => (
              <tr key={atk}>
                <th className={hoverCell?.r === atk ? 'hl' : ''}>
                  <span className="type-matrix-head" style={{ background: TYPE_COLORS[atk] }}>
                    {TYPE_CN[atk].slice(0, 2)}
                  </span>
                </th>
                {TYPES_18.map(df => {
                  const m = getTypeEffectiveness(atk, [df]);
                  const isHl = hoverCell?.r === atk || hoverCell?.c === df;
                  const cls =
                    m === 2 ? 'eff-2' : m === 0.5 ? 'eff-05' : m === 0 ? 'eff-0' : '';
                  return (
                    <td
                      key={df}
                      className={`${cls} ${isHl ? 'hl' : ''}`}
                      onMouseEnter={() => setHoverCell({ r: atk, c: df })}
                      onMouseLeave={() => setHoverCell(null)}
                      title={`${TYPE_CN[atk]} → ${TYPE_CN[df]}：${m}×`}
                    >
                      {m === 2 ? '2' : m === 0.5 ? '½' : m === 0 ? '0' : ''}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
