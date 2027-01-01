import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  Filter,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldOff,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import type { WorldbookInspectEntry, WorldbookInspectResponse } from '@shared/types';
import { api } from '../api';
import { useAppStore } from '../store';

type FilterMode = 'all' | 'injected' | 'constant' | 'keyword' | 'stripped' | 'custom';

interface DlcCategorySpec {
  id: string;
  label: string;
  prefix: string;
  recommendedOrder: number;
  orderRange: string;
  defaultConstant: boolean;
  sampleKeys: string;
  template: string;
}

const DLC_TEMPLATE_CATEGORIES: DlcCategorySpec[] = [
  {
    id: 'character',
    label: '👤 角色',
    prefix: '【DLC角色】',
    recommendedOrder: 150,
    orderRange: '140 ~ 175',
    defaultConstant: false,
    sampleKeys: '角色名, 称号或昵称',
    template: `【角色档案】
- 姓名：
- 身份 / 所属地区：
- 外貌与穿搭特征：
- 性格底色与说话习惯：
- 代表宝可梦阵容（含王牌与擅长战术）：
- 气场 / 羁绊机制（可选）：
- 与主角互动契机 / 情感态度：`,
  },
  {
    id: 'pokemon',
    label: '🐾 宝可梦',
    prefix: '【DLC宝可梦】',
    recommendedOrder: 185,
    orderRange: '180 ~ 195',
    defaultConstant: false,
    sampleKeys: '物种名, 地区形态名',
    template: `【原创 / 扩展宝可梦图鉴】
- 名称与分类：
- 属性：
- 种族值定位与常见特性：
- 栖息地与生态习性：
- 招牌招式与进化条件：
- 外观与叫声描写要点：`,
  },
  {
    id: 'ability',
    label: '🧬 特性',
    prefix: '【DLC特性】',
    recommendedOrder: 198,
    orderRange: '196 ~ 205',
    defaultConstant: false,
    sampleKeys: '特性名称, 代表持有者',
    template: `【自定义特性规则】
- 特性名称：
- 持有宝可梦：
- 触发时机：
- 战场与叙事表现效果：
- 弱点或反制方式：`,
  },
  {
    id: 'move',
    label: '⚔️ 技能',
    prefix: '【DLC技能】',
    recommendedOrder: 210,
    orderRange: '206 ~ 215',
    defaultConstant: false,
    sampleKeys: '招式名称',
    template: `【自定义招式设定】
- 招式名称：
- 属性 / 分类（物理·特殊·变化）：
- 参考威力 / 命中 / PP：
- 招式视觉演出与环境交互效果：
- 可习得宝可梦或领悟条件：`,
  },
  {
    id: 'region',
    label: '🗺️ 地区',
    prefix: '【DLC地区】',
    recommendedOrder: 75,
    orderRange: '60 ~ 95',
    defaultConstant: false,
    sampleKeys: '地区名, 核心城市名, 道路/秘境名',
    template: `【扩展地区 / 秘境风物志】
- 地区 / 地标名称：
- 地理气候与人文风貌：
- 主要城镇、道馆或试炼设施：
- 常见栖息野生宝可梦与稀有刷新点：
- 潜藏传说或当地支线传闻：`,
  },
  {
    id: 'faction',
    label: '🏴 组织',
    prefix: '【DLC组织】',
    recommendedOrder: 110,
    orderRange: '100 ~ 125',
    defaultConstant: false,
    sampleKeys: '组织名, 首领名, 干部名',
    template: `【扩展组织 / 势力档案】
- 组织名称与标志：
- 核心理念与真实目的：
- 活动地区与据点：
- 首领、核心干部及主力宝可梦配置：
- 对联盟及普通训练家的行事风格：`,
  },
  {
    id: 'mechanic',
    label: '⚙️ 机制',
    prefix: '【DLC机制】',
    recommendedOrder: 35,
    orderRange: '20 ~ 45',
    defaultConstant: true,
    sampleKeys: '机制名称',
    template: `【扩展世界法则 / 特殊机制】
- 机制名称：
- 适用范围与开启条件：
- 核心运作规则（叙事与判定基准）：
- 限制条件与代价：`,
  },
];

export const WorldbookView: React.FC = () => {
  const { currentSave, showToast } = useAppStore();
  const [data, setData] = useState<WorldbookInspectResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [probeInput, setProbeInput] = useState('');
  const [appliedProbe, setAppliedProbe] = useState('');

  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [categoryFilter, setCategoryFilter] = useState('全部');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>('');
  const [viewSourceMode, setViewSourceMode] = useState<'cleaned' | 'raw'>('cleaned');
  const [mobilePane, setMobilePane] = useState<'list' | 'detail'>('list');
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);

  // Inline editor state for selected entry
  const [editing, setEditing] = useState(false);
  const [editComment, setEditComment] = useState('');
  const [editKeys, setEditKeys] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editConstant, setEditConstant] = useState(false);
  const [editOrder, setEditOrder] = useState<number>(150);

  // Create custom entry modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [newDlcCatId, setNewDlcCatId] = useState<string>('character');
  const [newComment, setNewComment] = useState('');
  const [newKeys, setNewKeys] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newConstant, setNewConstant] = useState(false);
  const [newOrder, setNewOrder] = useState<number>(150);

  const loadWorldbook = useCallback(
    async (probe = appliedProbe) => {
      setLoading(true);
      try {
        const res = await api.getWorldbook(currentSave?.id, probe);
        setData(res);
        setSelectedId(prev => {
          if (prev && res.entries.some(e => e.id === prev)) return prev;
          const firstInjected = res.entries.find(e => e.matchedInCurrentSave);
          return firstInjected?.id || res.entries[0]?.id || '';
        });
      } catch (err: any) {
        showToast(`读取世界书失败：${err?.message || err}`);
      } finally {
        setLoading(false);
      }
    },
    [appliedProbe, currentSave?.id, showToast],
  );

  useEffect(() => {
    loadWorldbook(appliedProbe);
  }, [loadWorldbook, appliedProbe]);

  const categories = useMemo(() => {
    if (!data) return ['全部'];
    const set = new Set<string>();
    for (const e of data.entries) set.add(e.category);
    return ['全部', ...Array.from(set)];
  }, [data]);

  const filteredEntries = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.entries.filter(e => {
      if (filterMode === 'injected' && !e.matchedInCurrentSave) return false;
      if (filterMode === 'constant' && e.triggerMode !== 'constant') return false;
      if (filterMode === 'keyword' && e.triggerMode !== 'keyword') return false;
      if (filterMode === 'stripped' && e.triggerMode !== 'stripped_legacy') return false;
      if (filterMode === 'custom' && !e.isCustom) return false;
      if (categoryFilter !== '全部' && e.category !== categoryFilter) return false;
      if (q) {
        const hay = `${e.comment}\n${e.keys.join(' ')}\n${e.cleanedContent}\n${e.rawContent}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, filterMode, categoryFilter, searchQuery]);

  const selectedEntry: WorldbookInspectEntry | null = useMemo(() => {
    if (!data) return null;
    return data.entries.find(e => e.id === selectedId) || filteredEntries[0] || null;
  }, [data, selectedId, filteredEntries]);

  useEffect(() => {
    setEditing(false);
  }, [selectedEntry?.id]);

  const beginEdit = (entry: WorldbookInspectEntry) => {
    setEditComment(entry.comment);
    setEditKeys(entry.keys.join(', '));
    setEditContent(entry.rawContent);
    setEditConstant(entry.triggerMode === 'constant');
    setEditOrder(entry.order ?? 150);
    setEditing(true);
  };

  const openCreateWithDlcTemplate = (catId: string) => {
    const spec = DLC_TEMPLATE_CATEGORIES.find(c => c.id === catId) || DLC_TEMPLATE_CATEGORIES[0];
    setNewDlcCatId(spec.id);
    setNewComment(`${spec.prefix} `);
    setNewKeys(spec.sampleKeys);
    setNewConstant(spec.defaultConstant);
    setNewOrder(spec.recommendedOrder);
    setNewContent(spec.template);
    setCreateOpen(true);
  };

  const handleToggleAllCustomDlc = async (nextEnabled: boolean) => {
    try {
      const next = await api.toggleAllCustomWorldbookEntries(nextEnabled, currentSave?.id, appliedProbe);
      setData(next);
      showToast(nextEnabled ? '🧩 已一键启用全部自定义 DLC 扩展条目！' : '⏸️ 已暂停全部自定义 DLC 扩展条目');
    } catch (err: any) {
      showToast(`切换失败：${err?.message || err}`);
    }
  };

  const handleToggleEnabled = async (entry: WorldbookInspectEntry) => {
    try {
      const next = await api.updateWorldbookEntry(entry.id, {
        enabled: !entry.effectiveEnabled,
        saveId: currentSave?.id,
        probe: appliedProbe,
      });
      setData(next);
      showToast(`${!entry.effectiveEnabled ? '已启用' : '已禁用'}世界书条目「${entry.comment}」`);
    } catch (err: any) {
      showToast(`更新失败：${err?.message || err}`);
    }
  };

  const handleSaveEdit = async () => {
    if (!selectedEntry) return;
    try {
      const keysArr = editKeys
        .split(/[,，、\n]/)
        .map(s => s.trim())
        .filter(Boolean);
      const next = await api.updateWorldbookEntry(selectedEntry.id, {
        comment: editComment.trim() || selectedEntry.comment,
        keys: keysArr,
        content: editContent,
        constant: editConstant,
        order: editOrder,
        saveId: currentSave?.id,
        probe: appliedProbe,
      });
      setData(next);
      setEditing(false);
      showToast(`已保存世界书条目「${editComment.trim() || selectedEntry.comment}」`);
    } catch (err: any) {
      showToast(`保存失败：${err?.message || err}`);
    }
  };

  const handleRevertOrDeleteEntry = async (entry: WorldbookInspectEntry) => {
    try {
      const next = await api.deleteOrRevertWorldbookEntry(entry.id, currentSave?.id);
      setData(next);
      setEditing(false);
      showToast(entry.isCustom ? `已删除自定义条目「${entry.comment}」` : `已恢复「${entry.comment}」为默认`);
    } catch (err: any) {
      showToast(`操作失败：${err?.message || err}`);
    }
  };

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || !newContent.trim()) {
      showToast('请填写条目标题和正文内容');
      return;
    }
    try {
      const next = await api.createWorldbookEntry({
        comment: newComment.trim(),
        keys: newKeys
          .split(/[,，、\n]/)
          .map(s => s.trim())
          .filter(Boolean),
        content: newContent,
        constant: newConstant,
        enabled: true,
        order: newOrder,
        saveId: currentSave?.id,
        probe: appliedProbe,
      });
      setData(next);
      setCreateOpen(false);
      setNewComment('');
      setNewKeys('');
      setNewContent('');
      setNewConstant(false);
      if (next.entries.find(x => x.isCustom)) {
        setSelectedId(next.entries.find(x => x.isCustom)!.id);
        setMobilePane('detail');
      }
      showToast('已新增自定义世界书条目！');
    } catch (err: any) {
      showToast(`新增失败：${err?.message || err}`);
    }
  };

  const handleResetAll = async () => {
    try {
      const next = await api.resetWorldbookOverrides(currentSave?.id, appliedProbe);
      setData(next);
      setEditing(false);
      showToast('已恢复全部世界书为默认配置');
    } catch (err: any) {
      showToast(`重置失败：${err?.message || err}`);
    }
  };

  const handleCopyContent = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast('已复制该世界书条目正文到剪贴板');
    } catch {
      showToast('复制失败，请手动选中复制');
    }
  };

  return (
    <div className="wb-page">
      {/* Top Overview & Real-Time Trigger Simulator */}
      <div className="card wb-header-card">
        <div className="wb-header-top">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <BookMarked size={18} color="var(--accent)" />
              <strong style={{ fontSize: 16 }}>世界书观察器（全条目 + 实时触发检视）</strong>
              {data && (
                <span className="tag-badge" style={{ fontSize: 11.5, color: 'var(--success)', borderColor: 'var(--success)' }}>
                  本轮实注 {data.injectedCount} 条 · 约 {data.injectedChars.toLocaleString()} 字（~{data.injectedTokens.toLocaleString()} tok）
                </span>
              )}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
              当前观察上下文：<strong>{data?.saveLabel || '加载中…'}</strong>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" style={{ padding: '6px 11px', fontSize: 12 }} onClick={() => openCreateWithDlcTemplate('character')}>
              <Plus size={14} /> 新建 DLC 条目
            </button>
            <button type="button" className="btn" style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => loadWorldbook(appliedProbe)}>
              <RefreshCw size={13} /> 刷新
            </button>
            <button
              type="button"
              className="btn"
              style={{ padding: '6px 10px', fontSize: 12 }}
              title="清除所有自定义开关与覆写，恢复默认状态"
              onClick={handleResetAll}
            >
              <RotateCcw size={13} /> 恢复默认
            </button>
          </div>
        </div>

        {/* Prominent Custom DLC Master Control & 7-Category Template Bar */}
        {(() => {
          const customEntries = (data?.entries || []).filter(e => e.isCustom);
          const enabledCustomCount = customEntries.filter(e => e.effectiveEnabled).length;
          const allCustomOn = customEntries.length > 0 && enabledCustomCount === customEntries.length;
          return (
            <div
              className="card"
              style={{
                padding: '10px 12px',
                marginTop: 10,
                borderLeft: '4px solid var(--accent)',
                background: 'color-mix(in srgb, var(--accent) 7%, var(--bg-card))',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 13.5 }}>🧩 自定义 DLC 扩展总控台</strong>
                  <span className="tag-badge" style={{ fontSize: 11, color: enabledCustomCount > 0 ? 'var(--success)' : 'var(--text-muted)' }}>
                    已启用 {enabledCustomCount} / {customEntries.length} 项自定义 DLC
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  {customEntries.length > 0 && (
                    <button
                      type="button"
                      className={`btn ${allCustomOn ? 'btn-gold' : 'btn-primary'}`}
                      style={{ padding: '5px 12px', fontSize: 12, fontWeight: 800 }}
                      onClick={() => void handleToggleAllCustomDlc(!allCustomOn)}
                    >
                      {allCustomOn ? '🟢 自定义 DLC 总开关：运行中（点此一键暂停）' : '⚪ 自定义 DLC 总开关：一键全部启用'}
                    </button>
                  )}
                  <button
                    type="button"
                    className={`btn ${filterMode === 'custom' ? 'btn-primary' : ''}`}
                    style={{ padding: '5px 10px', fontSize: 11.5 }}
                    onClick={() => setFilterMode(filterMode === 'custom' ? 'all' : 'custom')}
                  >
                    {filterMode === 'custom' ? '显示全部世界书' : `仅看我的 DLC (${customEntries.length})`}
                  </button>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 11.5, color: 'var(--text-secondary)', fontWeight: 700 }}>
                  ➕ 按标准模板与推荐插入位新建：
                </span>
                {DLC_TEMPLATE_CATEGORIES.map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    className="btn"
                    style={{ padding: '3px 9px', fontSize: 11.5 }}
                    title={`推荐排序 Order：${cat.orderRange}（默认填入 ${cat.recommendedOrder}）`}
                    onClick={() => openCreateWithDlcTemplate(cat.id)}
                  >
                    {cat.label} <span style={{ fontSize: 10, opacity: 0.7 }}>Order {cat.recommendedOrder}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })()}

        {/* Always-visible search bar + mobile collapsible filter/probe tools */}
        <div className="wb-search-group">
          <div style={{ position: 'relative', flex: 1, minWidth: 160 }}>
            <Search size={13} style={{ position: 'absolute', left: 9, top: 9, opacity: 0.6 }} />
            <input
              className="input"
              style={{ paddingLeft: 28, fontSize: 12, paddingTop: 5, paddingBottom: 5 }}
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="搜标题 / 关键词 / 正文内容..."
            />
          </div>
          <button
            type="button"
            className={`btn wb-mobile-tools-toggle ${mobileToolsOpen ? 'btn-primary' : ''}`}
            style={{ padding: '5px 9px', fontSize: 11.5, whiteSpace: 'nowrap', flexShrink: 0 }}
            onClick={() => setMobileToolsOpen(v => !v)}
          >
            <Filter size={13} /> {mobileToolsOpen ? '收起筛选' : '筛选/测试 ▾'}
          </button>
        </div>

        <div className={`wb-collapsible-tools ${mobileToolsOpen ? 'is-open' : ''}`}>
          {/* Filter Pills + Category Select */}
          <div className="wb-toolbar-row">
            <div className="wb-filter-pills">
              {(
                [
                  ['all', `全部 (${data?.total ?? 0})`],
                  ['injected', `🟢 本轮实注 (${data?.injectedCount ?? 0})`],
                  ['constant', `🔵 蓝灯常驻 (${data?.constantCount ?? 0})`],
                  ['keyword', `⚡ 绿灯关键词 (${data?.keywordCount ?? 0})`],
                  ['stripped', `🚫 独立引擎剥离 (${data?.strippedCount ?? 0})`],
                  ['custom', `✨ 自定义 (${data?.customCount ?? 0})`],
                ] as [FilterMode, string][]
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  className={`btn ${filterMode === mode ? 'btn-primary' : ''}`}
                  style={{ padding: '4px 9px', fontSize: 11.5 }}
                  onClick={() => setFilterMode(mode)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <Filter size={13} style={{ opacity: 0.7 }} />
              <select
                className="select"
                style={{ width: 132, padding: '5px 8px', fontSize: 12 }}
                value={categoryFilter}
                onChange={e => setCategoryFilter(e.target.value)}
              >
                {categories.map(c => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Real-time keyword trigger simulator */}
          <form
            className="wb-probe-row"
            onSubmit={e => {
              e.preventDefault();
              setAppliedProbe(probeInput.trim());
            }}
          >
            <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--accent)', whiteSpace: 'nowrap' }}>
              <Zap size={13} style={{ verticalAlign: -2 }} /> 模拟输入触发测试：
            </span>
            <input
              className="input"
              style={{ fontSize: 12, padding: '5px 9px' }}
              value={probeInput}
              onChange={e => setProbeInput(e.target.value)}
              placeholder="输入一句打算发送的剧情（如：去百代道馆挑战菜种 / 参加华丽大赛 / 遇到火箭队），测试会触发哪些绿灯条目…"
            />
            <button type="submit" className="btn btn-gold" style={{ padding: '5px 11px', fontSize: 12, whiteSpace: 'nowrap' }}>
              测试命中
            </button>
            {appliedProbe && (
              <button
                type="button"
                className="btn"
                style={{ padding: '5px 9px', fontSize: 12, whiteSpace: 'nowrap' }}
                onClick={() => {
                  setProbeInput('');
                  setAppliedProbe('');
                }}
              >
                清空模拟
              </button>
            )}
          </form>
        </div>
      </div>

      {/* Mobile Master-Detail Switch Tabs (<= 900px only) */}
      <div className="wb-mobile-pane-tabs">
        <button
          type="button"
          className={`btn ${mobilePane === 'list' ? 'btn-primary' : ''}`}
          style={{ padding: '7px 10px', fontSize: 12.5, fontWeight: 800 }}
          onClick={() => setMobilePane('list')}
        >
          条目列表 ({filteredEntries.length})
        </button>
        <button
          type="button"
          className={`btn ${mobilePane === 'detail' ? 'btn-primary' : ''}`}
          style={{ padding: '7px 10px', fontSize: 12.5, fontWeight: 800 }}
          onClick={() => setMobilePane('detail')}
        >
          条目详情{selectedEntry ? '' : '（未选）'}
        </button>
      </div>

      {/* Main Split View: Left Entry List + Right Detail Inspector */}
      <div className="wb-split" data-mobile-pane={mobilePane}>
        <div className="card wb-list-pane">
          <div className="wb-pane-subhead">
            <span>匹配条目：{filteredEntries.length} 条</span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>点选查看正文与触发状态</span>
          </div>
          <div className="wb-entry-scroll">
            {loading && !data ? (
              <div style={{ padding: 24, textAlign: 'center', fontSize: 13, color: 'var(--text-muted)' }}>正在载入世界书条目…</div>
            ) : filteredEntries.length === 0 ? (
              <div style={{ padding: 24, textAlign: 'center', fontSize: 12.5, color: 'var(--text-muted)' }}>
                没有符合当前筛选条件的世界书条目。
              </div>
            ) : (
              filteredEntries.map(entry => {
                const isSelected = selectedEntry?.id === entry.id;
                const dotColor =
                  entry.triggerMode === 'stripped_legacy'
                    ? '#94a3b8'
                    : !entry.effectiveEnabled
                      ? '#64748b'
                      : entry.triggerMode === 'constant'
                        ? '#38bdf8'
                        : entry.matchedInCurrentSave
                          ? '#22c55e'
                          : '#eab308';
                return (
                  <div
                    key={entry.id}
                    className={`wb-entry-item ${isSelected ? 'selected' : ''} ${entry.matchedInCurrentSave ? 'is-hit' : ''} ${!entry.effectiveEnabled || entry.triggerMode === 'stripped_legacy' ? 'is-muted' : ''}`}
                    onClick={() => {
                      setSelectedId(entry.id);
                      setMobilePane('detail');
                    }}
                  >
                    <div className="wb-entry-item-top">
                      <span className="wb-light-dot" style={{ background: dotColor }} />
                      <span className="wb-entry-name" title={entry.comment}>
                        {entry.comment}
                      </span>
                      {entry.triggerMode !== 'stripped_legacy' && (
                        <input
                          type="checkbox"
                          checked={entry.effectiveEnabled}
                          title={entry.effectiveEnabled ? '点击禁用此条目' : '点击启用此条目'}
                          onClick={e => e.stopPropagation()}
                          onChange={() => handleToggleEnabled(entry)}
                        />
                      )}
                    </div>
                    <div className="wb-entry-item-meta">
                      <span>{entry.category}</span>
                      <span>· {entry.cleanedChars} 字</span>
                      {entry.matchedInCurrentSave && (
                        <span className="wb-hit-badge">
                          {entry.triggerMode === 'constant' ? '常驻注入' : `命中: ${entry.matchedKeys.slice(0, 2).join('/')}`}
                        </span>
                      )}
                      {entry.triggerMode === 'stripped_legacy' && <span className="wb-strip-badge">旧战斗已剥离</span>}
                      {entry.hasOverride && <span className="wb-ov-badge">已自定义</span>}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="card wb-detail-pane">
          <button
            type="button"
            className="btn wb-mobile-back-btn"
            style={{ padding: '5px 10px', fontSize: 12, fontWeight: 700 }}
            onClick={() => setMobilePane('list')}
          >
            ← 返回条目列表 ({filteredEntries.length} 条)
          </button>
          {!selectedEntry ? (
            <div style={{ margin: 'auto', fontSize: 13, color: 'var(--text-muted)' }}>请在左侧选择一条世界书条目查看详情</div>
          ) : (
            <>
              <div className="wb-detail-head">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 15.5 }}>{selectedEntry.comment}</strong>
                    <span className="tag-badge" style={{ fontSize: 11 }}>
                      {selectedEntry.category}
                    </span>
                    {selectedEntry.triggerMode === 'constant' && (
                      <span className="tag-badge" style={{ fontSize: 11, color: 'var(--accent)', borderColor: 'var(--accent)' }}>
                        🔵 蓝灯常驻
                      </span>
                    )}
                    {selectedEntry.triggerMode === 'keyword' && (
                      <span className="tag-badge" style={{ fontSize: 11, color: 'var(--gold)', borderColor: 'var(--gold)' }}>
                        ⚡ 绿灯关键词触发
                      </span>
                    )}
                    {selectedEntry.triggerMode === 'stripped_legacy' && (
                      <span className="tag-badge" style={{ fontSize: 11, color: 'var(--danger)', borderColor: 'var(--danger)' }}>
                        🚫 独立引擎已自动剥离
                      </span>
                    )}
                    {selectedEntry.matchedInCurrentSave && (
                      <span className="tag-badge" style={{ fontSize: 11, color: 'var(--success)', borderColor: 'var(--success)' }}>
                        <CheckCircle2 size={11} /> 本回合实际注入 AI
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                    排序 Order: {selectedEntry.order} · 清理后 {selectedEntry.cleanedChars} 字（约 {selectedEntry.estimatedTokens} tok）
                    {selectedEntry.rawChars !== selectedEntry.cleanedChars && ` · 原文 ${selectedEntry.rawChars} 字`}
                    {selectedEntry.hasEjs && ' · 含 EJS（已自动清理标签）'}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {selectedEntry.triggerMode !== 'stripped_legacy' && (
                    <button
                      type="button"
                      className={`btn ${selectedEntry.effectiveEnabled ? 'btn-primary' : ''}`}
                      style={{ padding: '4px 9px', fontSize: 11.5 }}
                      onClick={() => handleToggleEnabled(selectedEntry)}
                    >
                      {selectedEntry.effectiveEnabled ? '已启用' : '已禁用'}
                    </button>
                  )}
                  {!editing ? (
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '4px 9px', fontSize: 11.5 }}
                      onClick={() => beginEdit(selectedEntry)}
                    >
                      <Edit3 size={12} /> 编辑条目
                    </button>
                  ) : (
                    <>
                      <button type="button" className="btn btn-primary" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={handleSaveEdit}>
                        <Save size={12} /> 保存修改
                      </button>
                      <button type="button" className="btn" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={() => setEditing(false)}>
                        取消
                      </button>
                    </>
                  )}
                  {(selectedEntry.hasOverride || selectedEntry.isCustom) && (
                    <button
                      type="button"
                      className="btn btn-danger"
                      style={{ padding: '4px 9px', fontSize: 11.5 }}
                      onClick={() => handleRevertOrDeleteEntry(selectedEntry)}
                    >
                      <Trash2 size={12} /> {selectedEntry.isCustom ? '删除' : '撤回改写'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '4px 9px', fontSize: 11.5 }}
                    onClick={() =>
                      handleCopyContent(viewSourceMode === 'cleaned' ? selectedEntry.cleanedContent : selectedEntry.rawContent)
                    }
                  >
                    <Copy size={12} /> 复制
                  </button>
                </div>
              </div>

              {selectedEntry.strippedReason && (
                <div className="wb-strip-notice">
                  <ShieldOff size={14} style={{ flexShrink: 0 }} />
                  <span>{selectedEntry.strippedReason}（下方仍可切换「原文」查阅原设定）</span>
                </div>
              )}

              {/* Trigger Keys Display */}
              {!editing && (
                <div className="wb-keys-bar">
                  <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--text-secondary)' }}>触发关键词 ({selectedEntry.keys.length})：</span>
                  {selectedEntry.keys.length === 0 ? (
                    <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {selectedEntry.triggerMode === 'constant' ? '蓝灯常驻条目，无需关键词即每轮注入' : '无关键词'}
                    </span>
                  ) : (
                    selectedEntry.keys.map((k, i) => {
                      const hit = selectedEntry.matchedKeys.includes(k);
                      return (
                        <span key={k + i} className={`wb-key-chip ${hit ? 'hit' : ''}`}>
                          {hit ? '⚡ ' : ''}
                          {k}
                        </span>
                      );
                    })
                  )}
                </div>
              )}

              {/* View Mode Switcher or Inline Editor */}
              {editing ? (
                <div className="wb-editor-form">
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, alignItems: 'center' }}>
                    <div>
                      <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>条目标题</label>
                      <input className="input" value={editComment} onChange={e => setEditComment(e.target.value)} />
                    </div>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, paddingTop: 18 }}>
                      <input type="checkbox" checked={editConstant} onChange={e => setEditConstant(e.target.checked)} />
                      🔵 设为蓝灯常驻
                    </label>
                  </div>
                  <div>
                    <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>触发关键词（逗号分隔）</label>
                    <input
                      className="input"
                      value={editKeys}
                      onChange={e => setEditKeys(e.target.value)}
                      placeholder="例如：真新镇, 大木博士, 关都"
                    />
                  </div>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 260 }}>
                    <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>条目正文内容</label>
                    <textarea
                      className="textarea"
                      style={{ flex: 1, minHeight: 260, fontFamily: 'var(--font-mono)', fontSize: 12.5, lineHeight: 1.65 }}
                      value={editContent}
                      onChange={e => setEditContent(e.target.value)}
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className={`btn ${viewSourceMode === 'cleaned' ? 'btn-primary' : ''}`}
                        style={{ padding: '3px 10px', fontSize: 11.5 }}
                        onClick={() => setViewSourceMode('cleaned')}
                      >
                        <Eye size={12} /> 独立版清理后（实际发给 AI）
                      </button>
                      <button
                        type="button"
                        className={`btn ${viewSourceMode === 'raw' ? 'btn-primary' : ''}`}
                        style={{ padding: '3px 10px', fontSize: 11.5 }}
                        onClick={() => setViewSourceMode('raw')}
                      >
                        <Sparkles size={12} /> 原文
                      </button>
                    </div>
                  </div>
                  <pre className="wb-content-pre">
                    {viewSourceMode === 'cleaned'
                      ? selectedEntry.cleanedContent || '（清理后正文为空；可切换「原文」查看原始内容）'
                      : selectedEntry.rawContent || '（原文为空）'}
                  </pre>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {/* Create Custom Worldbook Entry Modal */}
      {createOpen && (
        <div className="modal-backdrop" style={{ zIndex: 1050 }} onClick={() => setCreateOpen(false)}>
          <form
            className="modal-panel"
            style={{ width: 'min(620px, 94vw)', display: 'flex', flexDirection: 'column', gap: 12 }}
            onClick={e => e.stopPropagation()}
            onSubmit={handleCreateCustom}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 15 }}>🧩 新增自定义 DLC / 世界书条目</strong>
              <button type="button" className="btn" style={{ padding: '4px 9px', fontSize: 12 }} onClick={() => setCreateOpen(false)}>
                取消
              </button>
            </div>
            <div>
              <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 5 }}>
                选择 DLC 分类模板（自动填入标准前缀与推荐插入位 Order）
              </label>
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                {DLC_TEMPLATE_CATEGORIES.map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    className={`btn ${newDlcCatId === cat.id ? 'btn-primary' : ''}`}
                    style={{ padding: '3px 8px', fontSize: 11.5 }}
                    onClick={() => {
                      setNewDlcCatId(cat.id);
                      setNewComment(prev => {
                        const stripped = prev.replace(/^【DLC[^】]+】\s*/, '');
                        return `${cat.prefix} ${stripped}`;
                      });
                      setNewOrder(cat.recommendedOrder);
                      setNewConstant(cat.defaultConstant);
                      if (!newContent.trim() || DLC_TEMPLATE_CATEGORIES.some(c => c.template.trim() === newContent.trim())) {
                        setNewContent(cat.template);
                      }
                      if (!newKeys.trim() || DLC_TEMPLATE_CATEGORIES.some(c => c.sampleKeys === newKeys.trim())) {
                        setNewKeys(cat.sampleKeys);
                      }
                    }}
                  >
                    {cat.label} ({cat.orderRange})
                  </button>
                ))}
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px', gap: 10 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>条目标题 *</label>
                <input
                  className="input"
                  value={newComment}
                  onChange={e => setNewComment(e.target.value)}
                  placeholder="例如：【DLC角色】天宫心 / 【DLC地区】星海群岛"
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
                  value={newOrder}
                  onChange={e => setNewOrder(Number(e.target.value) || 150)}
                />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, alignItems: 'end' }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>触发关键词（逗号分隔，蓝灯常驻可留空）</label>
                <input
                  className="input"
                  value={newKeys}
                  onChange={e => setNewKeys(e.target.value)}
                  placeholder="例如：星海镇, 艾琳"
                />
              </div>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, paddingBottom: 8 }}>
                <input type="checkbox" checked={newConstant} onChange={e => setNewConstant(e.target.checked)} />
                🔵 蓝灯常驻注入
              </label>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>条目正文 *</label>
              <textarea
                className="textarea"
                rows={8}
                value={newContent}
                onChange={e => setNewContent(e.target.value)}
                placeholder="输入希望注入给剧情 AI 的世界观、NPC 或地区设定内容…"
                required
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn" onClick={() => setCreateOpen(false)}>
                取消
              </button>
              <button type="submit" className="btn btn-primary">
                <Save size={14} /> 保存并加入世界书
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
