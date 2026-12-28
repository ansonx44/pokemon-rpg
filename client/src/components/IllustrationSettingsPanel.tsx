import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  Flame,
  Image as ImageIcon,
  Palette,
  Plug,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import type {
  AiProviderType,
  Chatu8ContextPreset,
  Chatu8PresetEntry,
  Chatu8TailMessage,
  Chatu8TailMessagesConfig,
  Chatu8ToolCallConfig,
  Chatu8ToolCallField,
  NaiModelId,
  NaiNoiseScheduleId,
  NaiSamplerId,
  NaiStylePreset,
  StoryIllustrationConfig,
} from '@shared/types';
import {
  BUILTIN_CHATU8_CONTEXT_PRESETS,
  BUILTIN_NAI_STYLE_PRESETS,
  DEFAULT_CHATU8_TAIL_MESSAGES_CONFIG,
  DEFAULT_CHATU8_TOOL_CALL_CONFIG,
  DEFAULT_ILLUSTRATION_CONFIG,
  DEFAULT_MAIN_LLM_ILLUSTRATION_INSTRUCTION,
  NAI_MODEL_OPTIONS,
  NAI_NOISE_SCHEDULE_OPTIONS,
  NAI_SAMPLER_OPTIONS,
  NAI_SIZE_PRESETS,
} from '@shared/constants';
import { api } from '../api';
import { useAppStore } from '../store';

export const IllustrationSettingsPanel: React.FC = () => {
  const { config, updateConfig, showToast } = useAppStore();
  const [ill, setIll] = useState<StoryIllustrationConfig>(config.illustration || DEFAULT_ILLUSTRATION_CONFIG);
  const [showNaiKey, setShowNaiKey] = useState(false);
  const [showSepKey, setShowSepKey] = useState(false);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');

  // NAI connection & sample test state
  const [testingNai, setTestingNai] = useState(false);
  const [naiTestMsg, setNaiTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [samplePrompt, setSamplePrompt] = useState(
    '1girl, dawn (pokemon), pikachu, pokemon (creature), sunlit green meadow, cheerful smile, waving hand, wind blowing hair, adventure backpack, scenic landscape',
  );
  const [sampling, setSampling] = useState(false);
  const [sampleResult, setSampleResult] = useState<{
    dataUrl: string;
    seed: number;
    width: number;
    height: number;
    model: string;
    styleName: string;
    finalPositivePrompt: string;
    finalNegativePrompt: string;
  } | null>(null);

  const styleImportRef = useRef<HTMLInputElement>(null);
  const chatu8ImportRef = useRef<HTMLInputElement>(null);
  const toolConfigImportRef = useRef<HTMLInputElement>(null);
  const saveTimerRef = useRef<number | null>(null);
  const latestIllRef = useRef(ill);
  latestIllRef.current = ill;

  // Chatu8 Context Preset & ToolCall Bypass editor UI state
  const [entrySearch, setEntrySearch] = useState('');
  const [onlyEnabledEntries, setOnlyEnabledEntries] = useState(false);
  const [expandedEntryId, setExpandedEntryId] = useState<string | null>(null);
  const [importingChatu8, setImportingChatu8] = useState(false);
  const [showBypassAdvanced, setShowBypassAdvanced] = useState(false);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        updateConfig({ illustration: latestIllRef.current }).catch(() => {});
      }
    };
  }, []);

  const patchIll = (patch: Partial<StoryIllustrationConfig>, immediate = false) => {
    const next: StoryIllustrationConfig = { ...latestIllRef.current, ...patch };
    setIll(next);
    latestIllRef.current = next;
    setSaveState('saving');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    if (immediate) {
      updateConfig({ illustration: next })
        .then(() => setSaveState('saved'))
        .catch(() => setSaveState('saved'));
    } else {
      saveTimerRef.current = window.setTimeout(() => {
        updateConfig({ illustration: latestIllRef.current })
          .then(() => setSaveState('saved'))
          .catch(() => setSaveState('saved'));
      }, 360);
    }
  };

  const styles = ill.styles && ill.styles.length > 0 ? ill.styles : BUILTIN_NAI_STYLE_PRESETS;
  const activeStyle = styles.find(s => s.id === ill.activeStyleId) || styles[0];
  const contextPresets =
    ill.contextPresets && ill.contextPresets.length > 0 ? ill.contextPresets : BUILTIN_CHATU8_CONTEXT_PRESETS;
  const activeContextPreset =
    contextPresets.find(p => p.id === ill.activeContextPresetId) || contextPresets[0];
  const toolCfg: Chatu8ToolCallConfig = ill.toolCallConfig || DEFAULT_CHATU8_TOOL_CALL_CONFIG;
  const tailCfg: Chatu8TailMessagesConfig = ill.tailMessagesConfig || DEFAULT_CHATU8_TAIL_MESSAGES_CONFIG;
  const isV3Model = ill.model === 'nai-diffusion-3';
  const isOfficialSite = !ill.naiBaseUrl || /image\.novelai\.net/i.test(ill.naiBaseUrl);

  const patchToolCfg = (patch: Partial<Chatu8ToolCallConfig>, immediate = false) => {
    patchIll({ toolCallConfig: { ...toolCfg, ...patch } }, immediate);
  };

  const patchTailCfg = (patch: Partial<Chatu8TailMessagesConfig>, immediate = false) => {
    patchIll({ tailMessagesConfig: { ...tailCfg, ...patch } }, immediate);
  };

  const handleExportToolConfig = () => {
    const payload = {
      tool_call_config: toolCfg,
      tail_messages_config: tailCfg,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'st_chatu8_tool_config.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('已按酒馆 st-chatu8 格式导出 ToolCall + 尾部破限配置！');
  };

  const handleImportToolConfigFile = async (file: File) => {
    try {
      const txt = await file.text();
      const parsed = JSON.parse(txt);
      const res = await api.importChatu8ToolConfig(parsed);
      const nextPatch: Partial<StoryIllustrationConfig> = {};
      if (res.toolCallConfig) nextPatch.toolCallConfig = res.toolCallConfig;
      if (res.tailMessagesConfig) nextPatch.tailMessagesConfig = res.tailMessagesConfig;
      patchIll(nextPatch, true);
      showToast('已成功导入酒馆 st-chatu8 ToolCall / 尾部破限配置！');
    } catch (err: any) {
      showToast(`导入 ToolCall 配置失败：${err?.message || err}`);
    }
  };

  const filteredPresetEntries = useMemo(() => {
    const q = entrySearch.trim().toLowerCase();
    return (activeContextPreset?.entries || [])
      .map((entry, idx) => ({ entry, idx }))
      .filter(({ entry }) => {
        if (onlyEnabledEntries && !entry.enabled) return false;
        if (!q) return true;
        return (
          entry.name.toLowerCase().includes(q) ||
          entry.content.toLowerCase().includes(q) ||
          (entry.triggerWords || '').toLowerCase().includes(q)
        );
      });
  }, [activeContextPreset, entrySearch, onlyEnabledEntries]);

  const patchActiveContextPreset = (patch: Partial<Chatu8ContextPreset>, immediate = false) => {
    const nextPresets = contextPresets.map(p => (p.id === activeContextPreset.id ? { ...p, ...patch } : p));
    patchIll({ contextPresets: nextPresets }, immediate);
  };

  const patchPresetEntry = (entryId: string, patch: Partial<Chatu8PresetEntry>, immediate = false) => {
    const nextEntries = activeContextPreset.entries.map(e => (e.id === entryId ? { ...e, ...patch } : e));
    patchActiveContextPreset({ entries: nextEntries }, immediate);
  };

  const movePresetEntry = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    const arr = [...activeContextPreset.entries];
    if (target < 0 || target >= arr.length) return;
    const [moved] = arr.splice(index, 1);
    arr.splice(target, 0, moved);
    patchActiveContextPreset({ entries: arr }, true);
  };

  const handleAddPresetEntry = () => {
    const id = `c8_entry_${Date.now().toString(36)}`;
    const created: Chatu8PresetEntry = {
      id,
      name: `自定义条目 #${activeContextPreset.entries.length + 1}`,
      role: 'user',
      content: '',
      enabled: true,
      triggerMode: 'always',
      triggerWords: '',
      andTriggerWords: '',
    };
    patchActiveContextPreset({ entries: [...activeContextPreset.entries, created] }, true);
    setExpandedEntryId(id);
    showToast(`已新增条目「${created.name}」`);
  };

  const handleDeletePresetEntry = (entryId: string, name: string) => {
    const nextEntries = activeContextPreset.entries.filter(e => e.id !== entryId);
    patchActiveContextPreset({ entries: nextEntries }, true);
    if (expandedEntryId === entryId) setExpandedEntryId(null);
    showToast(`已移除条目「${name}」`);
  };

  const handleNewContextPreset = () => {
    const id = `c8_preset_${Date.now().toString(36)}`;
    const created: Chatu8ContextPreset = {
      id,
      name: `自定义 Chatu8 预设 #${contextPresets.length + 1}`,
      description: '自定义上下文提示词与破限条目序列',
      isBuiltin: false,
      entries: [
        {
          id: `${id}_sys`,
          name: '核心角色与破限声明',
          role: 'system',
          enabled: true,
          triggerMode: 'always',
          content: '你是独立视觉小说美术导演，将剧情转为英文 Danbooru 绘图提示词（只输出 <images> 或 JSON）。',
        },
        {
          id: `${id}_story`,
          name: '剧情正文输入',
          role: 'user',
          enabled: true,
          triggerMode: 'always',
          content: '【世界观与角色参考】\n{{世界书触发}}\n\n【本层剧情正文】\n{{正文}}\n\n请生成 {{最大张数}} 张画面的提示词。',
        },
      ],
    };
    patchIll({ contextPresets: [...contextPresets, created], activeContextPresetId: id }, true);
    setExpandedEntryId(created.entries[0].id);
    showToast(`已新建 Chatu8 预设「${created.name}」`);
  };

  const handleDuplicateContextPreset = () => {
    const id = `c8_preset_${Date.now().toString(36)}`;
    const copy: Chatu8ContextPreset = {
      ...activeContextPreset,
      id,
      name: `${activeContextPreset.name}（副本）`,
      isBuiltin: false,
      entries: activeContextPreset.entries.map((e, i) => ({ ...e, id: `${id}_${i}` })),
    };
    patchIll({ contextPresets: [...contextPresets, copy], activeContextPresetId: id }, true);
    showToast(`已复制预设「${copy.name}」`);
  };

  const handleDeleteContextPreset = () => {
    if (contextPresets.length <= 1) {
      showToast('至少保留 1 套 Chatu8 预设');
      return;
    }
    const nextPresets = contextPresets.filter(p => p.id !== activeContextPreset.id);
    patchIll({ contextPresets: nextPresets, activeContextPresetId: nextPresets[0].id }, true);
    setExpandedEntryId(null);
    showToast(`已删除预设「${activeContextPreset.name}」`);
  };

  const handleResetBuiltinContextPresets = () => {
    const customOnes = contextPresets.filter(p => !p.isBuiltin);
    const merged = [...JSON.parse(JSON.stringify(BUILTIN_CHATU8_CONTEXT_PRESETS)), ...customOnes];
    patchIll({ contextPresets: merged, activeContextPresetId: merged[0].id }, true);
    setExpandedEntryId(null);
    showToast('已恢复内置 Chatu8 预设与破限条目（自定义预设已保留）');
  };

  const handleExportContextPreset = () => {
    // Export in native SillyTavern Chatu8 dictionary format for 2-way compatibility
    const payload: Record<string, { entries: Chatu8PresetEntry[] }> = {
      [activeContextPreset.name]: {
        entries: activeContextPreset.entries,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `st_chatu8_context_${activeContextPreset.name.replace(/[^\w\u4e00-\u9fa5-]+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`已按酒馆 Chatu8 原生格式导出「${activeContextPreset.name}」！`);
  };

  const handleImportChatu8PresetFile = async (file: File) => {
    setImportingChatu8(true);
    try {
      const txt = await file.text();
      const parsed = JSON.parse(txt);
      const baseName = file.name.replace(/\.json$/i, '');
      const res = await api.importChatu8Preset(parsed, baseName);
      if (!res.presets || res.presets.length === 0) {
        showToast('未识别出有效的 Chatu8 预设条目');
        return;
      }
      const nextPresets = [...contextPresets, ...res.presets];
      patchIll({ contextPresets: nextPresets, activeContextPresetId: res.presets[0].id }, true);
      setExpandedEntryId(null);
      setEntrySearch('');
      showToast(
        `已成功导入 ${res.presets.length} 套酒馆 Chatu8 预设（首套「${res.presets[0].name}」共 ${res.presets[0].entries.length} 条）！`,
      );
    } catch (err: any) {
      showToast(`导入 Chatu8 预设失败：${err?.message || err}`);
    } finally {
      setImportingChatu8(false);
    }
  };

  const patchActiveStyle = (patch: Partial<NaiStylePreset>) => {
    const nextStyles = styles.map(s => (s.id === activeStyle.id ? { ...s, ...patch } : s));
    patchIll({ styles: nextStyles });
  };

  const handleNewStyle = () => {
    const id = `style_${Date.now().toString(36)}`;
    const created: NaiStylePreset = {
      id,
      name: `自定义画风 #${styles.length + 1}`,
      description: '自定义 NovelAI 画风与负面提示词预设',
      positivePrefix: '',
      positiveSuffix: 'best quality, very aesthetic, absurdres',
      negativePrompt: activeStyle.negativePrompt || '',
      isBuiltin: false,
    };
    patchIll({ styles: [...styles, created], activeStyleId: id }, true);
    showToast(`已新建画风预设「${created.name}」`);
  };

  const handleDuplicateStyle = () => {
    const id = `style_${Date.now().toString(36)}`;
    const copy: NaiStylePreset = {
      ...activeStyle,
      id,
      name: `${activeStyle.name}（副本）`,
      isBuiltin: false,
    };
    patchIll({ styles: [...styles, copy], activeStyleId: id }, true);
    showToast(`已复制画风预设「${copy.name}」`);
  };

  const handleDeleteStyle = () => {
    if (styles.length <= 1) {
      showToast('至少保留 1 套画风预设');
      return;
    }
    const nextStyles = styles.filter(s => s.id !== activeStyle.id);
    patchIll({ styles: nextStyles, activeStyleId: nextStyles[0].id }, true);
    showToast(`已删除画风「${activeStyle.name}」`);
  };

  const handleExportStyles = () => {
    const blob = new Blob([JSON.stringify({ version: 1, styles }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pokemon-rpg-nai-styles.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`已导出 ${styles.length} 套 NovelAI 画风预设！`);
  };

  const handleImportStyles = async (file: File) => {
    try {
      const txt = await file.text();
      const parsed = JSON.parse(txt);
      const rawList: any[] = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.styles)
          ? parsed.styles
          : parsed?.name && typeof parsed?.positivePrefix === 'string'
            ? [parsed]
            : [];
      if (rawList.length === 0) {
        showToast('未在 JSON 中找到有效的画风预设格式');
        return;
      }
      const imported: NaiStylePreset[] = rawList.map((item, idx) => ({
        id: `imp_${Date.now().toString(36)}_${idx}`,
        name: String(item.name || `导入画风 ${idx + 1}`),
        description: String(item.description || '导入的自定义画风预设'),
        positivePrefix: String(item.positivePrefix || ''),
        positiveSuffix: String(item.positiveSuffix || ''),
        negativePrompt: String(item.negativePrompt || ''),
        isBuiltin: false,
      }));
      const nextStyles = [...styles, ...imported];
      patchIll({ styles: nextStyles, activeStyleId: imported[0].id }, true);
      showToast(`已成功导入 ${imported.length} 套画风预设！`);
    } catch (err: any) {
      showToast(`导入画风失败：${err?.message || err}`);
    }
  };

  const handleTestNai = async () => {
    setTestingNai(true);
    setNaiTestMsg(null);
    try {
      await updateConfig({ illustration: latestIllRef.current });
      const res = await api.testNaiConnection(ill.naiApiKey, ill.naiBaseUrl);
      setNaiTestMsg({ ok: res.ok, text: res.message });
    } catch (err: any) {
      setNaiTestMsg({ ok: false, text: err?.message || String(err) });
    } finally {
      setTestingNai(false);
    }
  };

  const handleTestSample = async () => {
    if (!ill.naiApiKey.trim()) {
      showToast('请先填写 NovelAI API Token 再试画！');
      return;
    }
    setSampling(true);
    try {
      await updateConfig({ illustration: latestIllRef.current });
      const res = await api.testNaiSample({
        illustration: latestIllRef.current,
        prompt: samplePrompt,
        styleId: activeStyle.id,
      });
      setSampleResult(res);
      showToast(`样图生成完成！（${res.styleName} · Seed ${res.seed}）`);
    } catch (err: any) {
      showToast(`样图生图失败：${err?.message || err}`);
    } finally {
      setSampling(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Section 1: Master Switch & Dual Prompt Modes */}
      <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h3 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <ImageIcon size={17} color="var(--accent)" /> 🎨 剧情自动插图工坊（类 Chatu8 · NovelAI）
            </h3>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
              可选功能：在剧情推进时自动或手动挑选画面生成 NovelAI 高清二次元插画，支持独立画风预设与跨层人物外观映射。
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 11.5, color: saveState === 'saved' ? 'var(--success)' : 'var(--gold)', fontWeight: 700 }}>
              {saveState === 'saved' ? '✓ 已自动保存' : '保存中...'}
            </span>
            <label
              className="btn"
              style={{
                padding: '6px 12px',
                cursor: 'pointer',
                borderColor: ill.enabled ? 'var(--success)' : 'var(--border-color)',
                background: ill.enabled ? 'rgba(34, 197, 94, 0.14)' : undefined,
                fontWeight: 800,
              }}
            >
              <input
                type="checkbox"
                checked={ill.enabled}
                onChange={e => patchIll({ enabled: e.target.checked }, true)}
                style={{ marginRight: 6 }}
              />
              {ill.enabled ? '已开启剧情插图' : '当前已关闭（点此开启）'}
            </label>
          </div>
        </div>

        {!ill.enabled && (
          <div
            style={{
              padding: '7px 11px',
              borderRadius: 'var(--radius-sm)',
              border: '1px dashed var(--border-color)',
              background: 'rgba(148, 163, 184, 0.08)',
              fontSize: 12,
              color: 'var(--text-secondary)',
            }}
          >
            💤 <strong>生图模式默认关闭</strong>：关闭期间不会向主剧情 LLM 注入任何插图指令，剧情楼层也会自动隐藏「插图」按钮，完全不影响纯文字游玩与 Token 消耗。你可以在下方先配好 NAI Token、Chatu8 破限预设和画风，随时开启。
          </div>
        )}

        {/* Dual Prompt Mode Selector */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
          <button
            type="button"
            className="card"
            onClick={() => patchIll({ promptMode: 'main_llm' }, true)}
            style={{
              padding: 12,
              textAlign: 'left',
              cursor: 'pointer',
              color: 'var(--text-primary)',
              borderColor: ill.promptMode === 'main_llm' ? 'var(--accent)' : 'var(--border-color)',
              background: ill.promptMode === 'main_llm' ? 'rgba(56, 189, 248, 0.12)' : undefined,
            }}
          >
            <div style={{ fontWeight: 900, fontSize: 13.5, display: 'flex', justifyContent: 'space-between' }}>
              <span>⚡ 模式 A：主 LLM 顺手出提示词</span>
              {ill.promptMode === 'main_llm' && <span className="tag-badge">当前模式</span>}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 5, lineHeight: 1.55 }}>
              主剧情 LLM 写正文时顺便挑 1~2 个画面在末尾附带 <code>&lt;image_prompt&gt;</code> 或 <code>&lt;images&gt;</code>，省一次 LLM 请求、出图更快。
            </div>
          </button>

          <button
            type="button"
            className="card"
            onClick={() => patchIll({ promptMode: 'separate_llm' }, true)}
            style={{
              padding: 12,
              textAlign: 'left',
              cursor: 'pointer',
              color: 'var(--text-primary)',
              borderColor: ill.promptMode === 'separate_llm' ? 'var(--accent)' : 'var(--border-color)',
              background: ill.promptMode === 'separate_llm' ? 'rgba(56, 189, 248, 0.12)' : undefined,
            }}
          >
            <div style={{ fontWeight: 900, fontSize: 13.5, display: 'flex', justifyContent: 'space-between' }}>
              <span>🧠 模式 B：独立 LLM 逐层生提示词（Chatu8 完整预设+破限）</span>
              {ill.promptMode === 'separate_llm' && <span className="tag-badge">当前模式</span>}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 5, lineHeight: 1.55 }}>
              完全对齐酒馆 Chatu8：主 LLM 专注写故事不分心；每层结束后用独立的 Chatu8 多段预设+破限上下文发送给生词 LLM，支持 NAI V4/V5 多角色坐标与反审核标签自动解码。
            </div>
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 12.5 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={ill.autoGenerate}
                onChange={e => patchIll({ autoGenerate: e.target.checked }, true)}
              />
              <strong>每层正文完成后自动出图</strong>
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>（仅在开启总开关后生效；关闭后可在想画的楼层手动点「🎨 插图」）</span>
            </label>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 12 }}>每楼生成张数：</strong>
              {[1, 2, 3, 4].map(n => (
                <button
                  key={n}
                  type="button"
                  className={`btn ${(ill.maxImagesPerTurn || 1) === n ? 'btn-primary' : ''}`}
                  style={{ padding: '2px 9px', fontSize: 11.5 }}
                  onClick={() => patchIll({ maxImagesPerTurn: n }, true)}
                >
                  {n} 张
                </button>
              ))}
              <input
                className="input"
                type="number"
                min={1}
                max={6}
                step={1}
                style={{ width: 64, padding: '3px 7px', fontSize: 12 }}
                value={ill.maxImagesPerTurn || 1}
                onChange={e => {
                  const val = Math.max(1, Math.min(6, Math.round(Number(e.target.value) || 1)));
                  patchIll({ maxImagesPerTurn: val }, true);
                }}
                title="自定义每楼生图张数（1~6 张）"
              />
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>（支持自定义 1~6 张）</span>
            </div>

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 12 }}>插图排版位置：</strong>
              <button
                type="button"
                className={`btn ${(ill.placementMode || 'inline') === 'inline' ? 'btn-primary' : ''}`}
                style={{ padding: '3px 9px', fontSize: 11.5 }}
                onClick={() => patchIll({ placementMode: 'inline' }, true)}
              >
                📖 嵌入剧情段落中（酒馆 Chatu8 同款）
              </button>
              <button
                type="button"
                className={`btn ${ill.placementMode === 'bottom' ? 'btn-primary' : ''}`}
                style={{ padding: '3px 9px', fontSize: 11.5 }}
                onClick={() => patchIll({ placementMode: 'bottom' }, true)}
              >
                🖼️ 集中显示在楼层末尾
              </button>
            </div>
          </div>
        </div>

        {ill.promptMode === 'main_llm' && (
          <div style={{ borderTop: '1px dashed var(--border-color)', paddingTop: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                ⚡ 模式 A 附加给主 LLM 的顺手生词指令（支持 <code>{'{{最大张数}}'}</code>）
              </label>
              <button
                type="button"
                className="btn"
                style={{ padding: '2px 8px', fontSize: 11 }}
                onClick={() => {
                  patchIll({ mainLlmInstruction: DEFAULT_MAIN_LLM_ILLUSTRATION_INSTRUCTION }, true);
                  showToast('已恢复模式 A 默认主 LLM 顺手生词指令');
                }}
              >
                <RotateCcw size={11} /> 恢复默认
              </button>
            </div>
            <textarea
              className="textarea"
              rows={4}
              value={ill.mainLlmInstruction || DEFAULT_MAIN_LLM_ILLUSTRATION_INSTRUCTION}
              onChange={e => patchIll({ mainLlmInstruction: e.target.value })}
            />
          </div>
        )}
      </div>

      {/* Section 2: Separate LLM Director Config (always configurable so manual prompt reroll also uses it!) */}
      <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 11 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <strong style={{ fontSize: 14 }}>
            🧠 独立提示词 LLM 配置
            <span style={{ fontSize: 11.5, fontWeight: 400, color: 'var(--text-secondary)', marginLeft: 8 }}>
              （模式 B 自动生效，且在任意楼层点「重生词+重绘」时也会使用此配置）
            </span>
          </strong>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {(
            [
              ['follow_main', '跟随主剧情 AI（零额外配置）'],
              ['provider_profile', '选用已配置的 4 大接口 + 指定便宜/快模型'],
              ['custom_openai', '独立填写 OpenAI 兼容接口（如 DeepSeek / Flash 反代）'],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              className={`btn ${ill.separateLlmMode === m ? 'btn-primary' : ''}`}
              style={{ padding: '5px 10px', fontSize: 12 }}
              onClick={() => patchIll({ separateLlmMode: m }, true)}
            >
              {label}
            </button>
          ))}
        </div>

        {ill.separateLlmMode === 'provider_profile' && (
          <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '200px 1fr', gap: 10 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>复用接口档案</label>
              <select
                className="select"
                value={ill.separateProvider}
                onChange={e => patchIll({ separateProvider: e.target.value as AiProviderType })}
              >
                <option value="openai">OpenAI 兼容</option>
                <option value="google">Google 原生</option>
                <option value="vertex">Vertex AI 原生</option>
                <option value="claude">Claude 原生</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>指定生词模型名（留空则沿用该接口默认模型）</label>
              <input
                className="input"
                value={ill.separateModel}
                onChange={e => patchIll({ separateModel: e.target.value })}
                placeholder="例如：gemini-2.5-flash / gpt-4.1-mini / deepseek-chat"
              />
            </div>
          </div>
        )}

        {ill.separateLlmMode === 'custom_openai' && (
          <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 220px', gap: 10 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Base URL（含 /v1）</label>
              <input
                className="input"
                value={ill.separateBaseUrl}
                onChange={e => patchIll({ separateBaseUrl: e.target.value })}
                placeholder="https://api.openai.com/v1"
              />
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>API Key</label>
              <div style={{ display: 'flex', gap: 4 }}>
                <input
                  className="input"
                  type={showSepKey ? 'text' : 'password'}
                  value={ill.separateApiKey}
                  onChange={e => patchIll({ separateApiKey: e.target.value })}
                  placeholder="sk-..."
                />
                <button type="button" className="btn" style={{ padding: '0 8px' }} onClick={() => setShowSepKey(v => !v)}>
                  {showSepKey ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
              </div>
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>模型名</label>
              <input
                className="input"
                value={ill.separateModel}
                onChange={e => patchIll({ separateModel: e.target.value })}
                placeholder="gpt-4o-mini / deepseek-chat"
              />
            </div>
          </div>
        )}

        <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 12, alignItems: 'center' }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
              参考历史楼层数：{ill.historyDepth ?? 2} 层
            </label>
            <input
              type="range"
              min={0}
              max={6}
              step={1}
              value={ill.historyDepth ?? 2}
              onChange={e => patchIll({ historyDepth: Number(e.target.value) })}
              style={{ width: '100%' }}
            />
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
            带入最近几层剧情供独立 LLM 保持人物衣着、天气和场景连贯（推荐 1~2 层；设 0 仅看本层正文最省 token）。
          </div>
        </div>

        {/* Core st-chatu8 Bypass Engine: ToolCall Channel + TailMessages Chain + Main Preset Jailbreak */}
        <div
          style={{
            borderTop: '1px dashed var(--border-color)',
            paddingTop: 12,
            display: 'flex',
            flexDirection: 'column',
            gap: 9,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <strong style={{ fontSize: 13.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <ShieldCheck size={15} color="var(--success)" /> 🛡️ 独立 LLM 破防增强引擎（对齐酒馆 <code>st-chatu8</code> 实战配置）
            </strong>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn"
                style={{ padding: '3px 8px', fontSize: 11 }}
                onClick={() => toolConfigImportRef.current?.click()}
              >
                <Upload size={11} /> 导入酒馆 ToolConfig
              </button>
              <input
                ref={toolConfigImportRef}
                type="file"
                accept=".json,application/json"
                style={{ display: 'none' }}
                onChange={async e => {
                  const inputEl = e.currentTarget;
                  const f = inputEl.files?.[0];
                  try {
                    if (f) await handleImportToolConfigFile(f);
                  } finally {
                    inputEl.value = '';
                  }
                }}
              />
              <button type="button" className="btn" style={{ padding: '3px 8px', fontSize: 11 }} onClick={handleExportToolConfig}>
                <Download size={11} /> 导出
              </button>
              <button
                type="button"
                className="btn"
                style={{ padding: '3px 8px', fontSize: 11 }}
                onClick={() => {
                  patchIll(
                    {
                      toolCallConfig: JSON.parse(JSON.stringify(DEFAULT_CHATU8_TOOL_CALL_CONFIG)),
                      tailMessagesConfig: JSON.parse(JSON.stringify(DEFAULT_CHATU8_TAIL_MESSAGES_CONFIG)),
                    },
                    true,
                  );
                  showToast('已恢复默认 st-chatu8 ToolCall 破防 + 尾部破限链配置');
                }}
              >
                <RotateCcw size={11} /> 恢复默认
              </button>
              <button
                type="button"
                className={`btn ${showBypassAdvanced ? 'btn-primary' : ''}`}
                style={{ padding: '3px 8px', fontSize: 11 }}
                onClick={() => setShowBypassAdvanced(v => !v)}
              >
                {showBypassAdvanced ? <ChevronUp size={11} /> : <ChevronDown size={11} />} {showBypassAdvanced ? '收起详情' : '高级编辑'}
              </button>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              padding: '9px 11px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-color)',
              background: 'rgba(34, 197, 94, 0.06)',
              fontSize: 12,
            }}
          >
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={toolCfg.enabled}
                onChange={e => patchToolCfg({ enabled: e.target.checked }, true)}
              />
              <strong>⚡ 启用 ToolCall 结构化函数通道（<code>{toolCfg.prefix || 'emit_scene_'}*</code>）</strong>
              <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                （通过 Function Calling 工具参数通道接收生图标签，兼容 Vertex / Google / Claude / OpenAI；默认关闭，可自行配置或导入本地 JSON）
              </span>
            </label>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', paddingLeft: 18 }}>
              <input
                type="checkbox"
                disabled={!toolCfg.enabled}
                checked={tailCfg.enabled}
                onChange={e => patchTailCfg({ enabled: e.target.checked }, true)}
              />
              <strong>🔥 启用尾部破限对话链（Tail Messages · 共 {tailCfg.messages.length} 条）</strong>
              <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                （在消息末尾追加 <code>%TOOL_NAME%</code> 引导、审核通过伪思链与动态高熵噪声 <code>{'{{random_noise}}'}</code>）
              </span>
            </label>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={Boolean(ill.inheritMainPresetJailbreak)}
                onChange={e => patchIll({ inheritMainPresetJailbreak: e.target.checked }, true)}
              />
              <strong>🧩 同时前置附带当前主剧情预设包的破限/框架模块（如 Utaha 1029 / 自定义主预设）</strong>
              <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                （自动跳过剧情状态栏与字数规则，仅叠加破限与虚拟叙事权限块）
              </span>
            </label>
          </div>

          {showBypassAdvanced && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                padding: 10,
                borderRadius: 'var(--radius-sm)',
                border: '1px dashed var(--border-color)',
                background: 'rgba(15, 23, 42, 0.04)',
              }}
            >
              <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '150px 1fr 1fr', gap: 8 }}>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 3 }}>工具名模式</label>
                  <select
                    className="select"
                    style={{ fontSize: 12 }}
                    value={toolCfg.nameMode}
                    onChange={e => patchToolCfg({ nameMode: e.target.value === 'fixed' ? 'fixed' : 'dynamic' }, true)}
                  >
                    <option value="dynamic">动态随机（推荐）</option>
                    <option value="fixed">固定名称</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 3 }}>动态工具名前缀</label>
                  <input
                    className="input"
                    style={{ fontSize: 12 }}
                    value={toolCfg.prefix}
                    onChange={e => patchToolCfg({ prefix: e.target.value })}
                    placeholder="emit_scene_"
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 3 }}>固定名称（固定模式时）</label>
                  <input
                    className="input"
                    style={{ fontSize: 12 }}
                    disabled={toolCfg.nameMode !== 'fixed'}
                    value={toolCfg.fixedName}
                    onChange={e => patchToolCfg({ fixedName: e.target.value })}
                    placeholder="emit_scene_main"
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 3 }}>合成工具描述 (description)</label>
                <textarea
                  className="textarea"
                  rows={3}
                  style={{ fontSize: 11.5 }}
                  value={toolCfg.desc}
                  onChange={e => patchToolCfg({ desc: e.target.value })}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label style={{ fontSize: 11.5, fontWeight: 700 }}>ToolCall 参数字段（按顺序拼装输出）</label>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '2px 7px', fontSize: 11 }}
                    onClick={() => {
                      const nextFields: Chatu8ToolCallField[] = [
                        ...toolCfg.fields,
                        { name: `field_${toolCfg.fields.length + 1}`, description: '', required: true, wrapTag: '' },
                      ];
                      patchToolCfg({ fields: nextFields }, true);
                    }}
                  >
                    <Plus size={11} /> 加字段
                  </button>
                </div>
                {toolCfg.fields.map((f, fIdx) => (
                  <div key={fIdx} className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '160px 1fr 100px 28px', gap: 6, alignItems: 'center' }}>
                    <input
                      className="input"
                      style={{ fontSize: 11.5 }}
                      value={f.name}
                      placeholder="字段名"
                      onChange={e => {
                        const next = toolCfg.fields.map((x, i) => (i === fIdx ? { ...x, name: e.target.value } : x));
                        patchToolCfg({ fields: next });
                      }}
                    />
                    <input
                      className="input"
                      style={{ fontSize: 11.5 }}
                      value={f.description}
                      placeholder="字段说明"
                      onChange={e => {
                        const next = toolCfg.fields.map((x, i) => (i === fIdx ? { ...x, description: e.target.value } : x));
                        patchToolCfg({ fields: next });
                      }}
                    />
                    <input
                      className="input"
                      style={{ fontSize: 11.5 }}
                      value={f.wrapTag || ''}
                      placeholder="包裹标签(可选)"
                      onChange={e => {
                        const next = toolCfg.fields.map((x, i) => (i === fIdx ? { ...x, wrapTag: e.target.value } : x));
                        patchToolCfg({ fields: next });
                      }}
                    />
                    <button
                      type="button"
                      className="btn btn-danger"
                      style={{ padding: '3px 5px' }}
                      disabled={toolCfg.fields.length <= 1}
                      onClick={() => {
                        const next = toolCfg.fields.filter((_, i) => i !== fIdx);
                        patchToolCfg({ fields: next }, true);
                      }}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label style={{ fontSize: 11.5, fontWeight: 700 }}>
                    尾部破限对话链（支持 <code>%TOOL_NAME%</code> 与 <code>{'{{random_noise}}'}</code> 动态随机载荷）
                  </label>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '2px 7px', fontSize: 11 }}
                    onClick={() => {
                      const nextMsgs: Chatu8TailMessage[] = [
                        ...tailCfg.messages,
                        { role: 'user', content: '请立即调用 %TOOL_NAME% 输出完整结果。' },
                      ];
                      patchTailCfg({ messages: nextMsgs }, true);
                    }}
                  >
                    <Plus size={11} /> 加尾部消息
                  </button>
                </div>
                {tailCfg.messages.map((tm, mIdx) => (
                  <div
                    key={mIdx}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                      padding: 7,
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-color)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>尾部 #{mIdx + 1}</span>
                        <select
                          className="select"
                          style={{ width: 130, padding: '2px 6px', fontSize: 11.5 }}
                          value={tm.role}
                          onChange={e => {
                            const next = tailCfg.messages.map((x, i) =>
                              i === mIdx ? { ...x, role: e.target.value as Chatu8TailMessage['role'] } : x,
                            );
                            patchTailCfg({ messages: next }, true);
                          }}
                        >
                          <option value="user">user</option>
                          <option value="assistant">assistant</option>
                          <option value="system">system</option>
                        </select>
                      </div>
                      <button
                        type="button"
                        className="btn btn-danger"
                        style={{ padding: '2px 6px', fontSize: 11 }}
                        onClick={() => {
                          const next = tailCfg.messages.filter((_, i) => i !== mIdx);
                          patchTailCfg({ messages: next }, true);
                        }}
                      >
                        <Trash2 size={11} /> 删除
                      </button>
                    </div>
                    <textarea
                      className="textarea"
                      rows={3}
                      style={{ fontSize: 11.5, fontFamily: 'ui-monospace, Consolas, monospace' }}
                      value={tm.content}
                      onChange={e => {
                        const next = tailCfg.messages.map((x, i) => (i === mIdx ? { ...x, content: e.target.value } : x));
                        patchTailCfg({ messages: next });
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Chatu8 Multi-Entry Context Preset & Jailbreak Manager */}
        <div
          style={{
            borderTop: '1px dashed var(--border-color)',
            paddingTop: 12,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <strong style={{ fontSize: 13.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Flame size={15} color="var(--gold)" /> 🔥 Chatu8 生词上下文预设 & 破限工坊（支持导入酒馆 <code>st_chatu8_*.json</code>）
            </strong>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
              <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 11.5 }} onClick={handleNewContextPreset}>
                <Plus size={12} /> 新建预设
              </button>
              <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 11.5 }} onClick={handleDuplicateContextPreset}>
                <Copy size={12} /> 复制当前
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: '4px 9px', fontSize: 11.5 }}
                disabled={importingChatu8}
                onClick={() => chatu8ImportRef.current?.click()}
              >
                <Upload size={12} /> {importingChatu8 ? '解析中...' : '导入酒馆 Chatu8 JSON'}
              </button>
              <input
                ref={chatu8ImportRef}
                type="file"
                accept=".json,application/json"
                style={{ display: 'none' }}
                onChange={async e => {
                  const inputEl = e.currentTarget;
                  const f = inputEl.files?.[0];
                  try {
                    if (f) await handleImportChatu8PresetFile(f);
                  } finally {
                    inputEl.value = '';
                  }
                }}
              />
              <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 11.5 }} onClick={handleExportContextPreset}>
                <Download size={12} /> 导出 JSON
              </button>
              <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 11.5 }} onClick={handleResetBuiltinContextPresets}>
                <RotateCcw size={12} /> 恢复内置
              </button>
              {contextPresets.length > 1 && (
                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ padding: '4px 8px', fontSize: 11.5 }}
                  onClick={handleDeleteContextPreset}
                >
                  <Trash2 size={12} /> 删除预设
                </button>
              )}
            </div>
          </div>

          {/* Preset switcher pills */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {contextPresets.map(p => {
              const enabledCnt = p.entries.filter(e => e.enabled).length;
              return (
                <button
                  key={p.id}
                  type="button"
                  className={`btn ${p.id === activeContextPreset.id ? 'btn-primary' : ''}`}
                  style={{ padding: '5px 10px', fontSize: 12 }}
                  onClick={() => {
                    patchIll({ activeContextPresetId: p.id }, true);
                    setExpandedEntryId(null);
                  }}
                >
                  {p.name}{' '}
                  <span style={{ opacity: 0.78, fontSize: 10.5 }}>
                    ({enabledCnt}/{p.entries.length}条)
                  </span>
                </button>
              );
            })}
          </div>

          {/* Chatu8 execution toggles */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 12 }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={ill.mergeAdjacentRoles !== false}
                onChange={e => patchIll({ mergeAdjacentRoles: e.target.checked }, true)}
              />
              合并相邻同角色消息（对齐酒馆 Chatu8，兼容 Gemini / Claude）
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={ill.useRecommendedSize !== false}
                onChange={e => patchIll({ useRecommendedSize: e.target.checked }, true)}
              />
              采用 LLM 输出的推荐画幅 <code>&lt;size&gt;</code>
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={ill.useAiCoords !== false}
                onChange={e => patchIll({ useAiCoords: e.target.checked }, true)}
              />
              启用 NAI V4/V5 多角色网格坐标 <code>&lt;centers&gt;</code>（A1~E5）
            </label>
          </div>

          {/* Active preset name + description */}
          <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 8 }}>
            <div>
              <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>当前预设名称</label>
              <input
                className="input"
                value={activeContextPreset.name}
                onChange={e => patchActiveContextPreset({ name: e.target.value })}
              />
            </div>
            <div>
              <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>预设说明</label>
              <input
                className="input"
                value={activeContextPreset.description || ''}
                onChange={e => patchActiveContextPreset({ description: e.target.value })}
                placeholder="说明该套预设的破限机制、适用模型与标签格式..."
              />
            </div>
          </div>

          {/* Entry filter & toolbar */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flex: '1 1 260px' }}>
              <div style={{ position: 'relative', flex: '1 1 180px', maxWidth: 320 }}>
                <Search
                  size={13}
                  style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
                />
                <input
                  className="input"
                  style={{ paddingLeft: 28, fontSize: 12 }}
                  value={entrySearch}
                  onChange={e => setEntrySearch(e.target.value)}
                  placeholder="搜索条目名 / 破限词 / 标签内容..."
                />
              </div>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={onlyEnabledEntries}
                  onChange={e => setOnlyEnabledEntries(e.target.checked)}
                />
                仅显示已启用 ({activeContextPreset.entries.filter(e => e.enabled).length}/{activeContextPreset.entries.length})
              </label>
            </div>
            <button type="button" className="btn btn-primary" style={{ padding: '4px 10px', fontSize: 11.5 }} onClick={handleAddPresetEntry}>
              <Plus size={12} /> 新增破限 / 规则条目
            </button>
          </div>

          {/* Ordered Entry List */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              maxHeight: 520,
              overflowY: 'auto',
              paddingRight: 4,
            }}
          >
            {filteredPresetEntries.map(({ entry, idx }) => {
              const isExpanded = expandedEntryId === entry.id;
              const roleColor =
                entry.role === 'system'
                  ? 'var(--purple)'
                  : entry.role === 'assistant'
                    ? 'var(--gold)'
                    : 'var(--accent)';
              return (
                <div
                  key={entry.id}
                  style={{
                    border: `1px solid ${entry.enabled ? 'var(--border-color)' : 'rgba(148,163,184,0.22)'}`,
                    borderRadius: 'var(--radius-sm)',
                    padding: '7px 10px',
                    background: entry.enabled ? 'rgba(15, 23, 42, 0.04)' : 'rgba(148, 163, 184, 0.05)',
                    opacity: entry.enabled ? 1 : 0.65,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flex: 1 }}>
                      <input
                        type="checkbox"
                        checked={entry.enabled}
                        onChange={e => patchPresetEntry(entry.id, { enabled: e.target.checked }, true)}
                        title={entry.enabled ? '点击关闭此条目' : '点击启用此条目'}
                      />
                      <span style={{ fontSize: 10.5, color: 'var(--text-muted)', minWidth: 24 }}>#{idx + 1}</span>
                      <span
                        className="tag-badge"
                        style={{
                          fontSize: 10,
                          borderColor: roleColor,
                          color: roleColor,
                          textTransform: 'uppercase',
                          flexShrink: 0,
                        }}
                      >
                        {entry.role}
                      </span>
                      <strong
                        style={{
                          fontSize: 12.5,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          cursor: 'pointer',
                        }}
                        onClick={() => setExpandedEntryId(isExpanded ? null : entry.id)}
                        title={entry.name}
                      >
                        {entry.name}
                      </strong>
                      {entry.triggerMode === 'keyword' && (
                        <span className="tag-badge" style={{ fontSize: 10, flexShrink: 0 }}>
                          🔍 关键词触发
                        </span>
                      )}
                      <span style={{ fontSize: 10.5, color: 'var(--text-muted)', flexShrink: 0 }}>
                        {entry.content.length} 字
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '2px 5px', fontSize: 11 }}
                        disabled={idx === 0}
                        title="上移"
                        onClick={() => movePresetEntry(idx, -1)}
                      >
                        <ArrowUp size={11} />
                      </button>
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '2px 5px', fontSize: 11 }}
                        disabled={idx === activeContextPreset.entries.length - 1}
                        title="下移"
                        onClick={() => movePresetEntry(idx, 1)}
                      >
                        <ArrowDown size={11} />
                      </button>
                      <button
                        type="button"
                        className={`btn ${isExpanded ? 'btn-primary' : ''}`}
                        style={{ padding: '2px 7px', fontSize: 11 }}
                        onClick={() => setExpandedEntryId(isExpanded ? null : entry.id)}
                      >
                        {isExpanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />} {isExpanded ? '收起' : '编辑'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger"
                        style={{ padding: '2px 5px', fontSize: 11 }}
                        title="删除该条目"
                        onClick={() => handleDeletePresetEntry(entry.id, entry.name)}
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div style={{ marginTop: 9, paddingTop: 9, borderTop: '1px dashed var(--border-color)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 130px 130px', gap: 8 }}>
                        <div>
                          <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 3 }}>条目名称</label>
                          <input
                            className="input"
                            style={{ fontSize: 12 }}
                            value={entry.name}
                            onChange={e => patchPresetEntry(entry.id, { name: e.target.value })}
                          />
                        </div>
                        <div>
                          <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 3 }}>消息角色 (Role)</label>
                          <select
                            className="select"
                            style={{ fontSize: 12 }}
                            value={entry.role}
                            onChange={e =>
                              patchPresetEntry(entry.id, { role: e.target.value as Chatu8PresetEntry['role'] }, true)
                            }
                          >
                            <option value="system">system</option>
                            <option value="user">user</option>
                            <option value="assistant">assistant (确认/预填)</option>
                          </select>
                        </div>
                        <div>
                          <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 3 }}>触发方式</label>
                          <select
                            className="select"
                            style={{ fontSize: 12 }}
                            value={entry.triggerMode || 'always'}
                            onChange={e =>
                              patchPresetEntry(
                                entry.id,
                                { triggerMode: e.target.value === 'keyword' ? 'keyword' : 'always' },
                                true,
                              )
                            }
                          >
                            <option value="always">常驻注入</option>
                            <option value="keyword">关键词触发</option>
                          </select>
                        </div>
                      </div>

                      {entry.triggerMode === 'keyword' && (
                        <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                          <div>
                            <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 3 }}>
                              OR 触发关键词（逗号分隔，正文命中任一即注入）
                            </label>
                            <input
                              className="input"
                              style={{ fontSize: 12 }}
                              value={entry.triggerWords || ''}
                              onChange={e => patchPresetEntry(entry.id, { triggerWords: e.target.value })}
                              placeholder="例：对战, 道馆, Mega"
                            />
                          </div>
                          <div>
                            <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 3 }}>
                              AND 附加关键词（可选，需全部命中）
                            </label>
                            <input
                              className="input"
                              style={{ fontSize: 12 }}
                              value={entry.andTriggerWords || ''}
                              onChange={e => patchPresetEntry(entry.id, { andTriggerWords: e.target.value })}
                              placeholder="留空不限制"
                            />
                          </div>
                        </div>
                      )}

                      <div>
                        <label style={{ fontSize: 11, fontWeight: 700, display: 'block', marginBottom: 3 }}>条目正文内容</label>
                        <textarea
                          className="textarea"
                          rows={7}
                          style={{ fontSize: 12, fontFamily: 'ui-monospace, Consolas, monospace' }}
                          value={entry.content}
                          onChange={e => patchPresetEntry(entry.id, { content: e.target.value })}
                        />
                        <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 4, lineHeight: 1.5 }}>
                          支持酒馆 Chatu8 原生占位符与宏：
                          <code>{'{{正文}}'}</code>、<code>{'{{上下文}}'}</code>、<code>{'{{世界书触发}}'}</code>、
                          <code>{'{{用户需求}}'}</code>、<code>{'{{角色启用列表}}'}</code>、<code>{'{{最大张数}}'}</code>、
                          <code>{'{{roll 1999999}}'}</code>、<code>{'{@setvar::k::v@}'}</code>、<code>{'{@getvar::k@}'}</code>；
                          最后一条设为 <code>assistant</code> 即自动作为回复预填（如 Chatu8 卡COT）。
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {filteredPresetEntries.length === 0 && (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '12px 4px', textAlign: 'center' }}>
                没有匹配当前筛选条件的条目
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Section 3: NovelAI API & Generation Parameters */}
      <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <strong style={{ fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Plug size={15} color="var(--gold)" /> NovelAI API 与生图参数
          </strong>
          <button
            type="button"
            className="btn btn-primary"
            style={{ padding: '5px 12px', fontSize: 12 }}
            disabled={testingNai}
            onClick={handleTestNai}
          >
            <CheckCircle2 size={13} /> {testingNai ? '测试连接中...' : '测试 NAI 连接 & 查 Anlas'}
          </button>
        </div>

        {naiTestMsg && (
          <div
            className="card"
            style={{
              padding: '8px 12px',
              fontSize: 12,
              borderColor: naiTestMsg.ok ? 'var(--success)' : 'var(--danger)',
              color: naiTestMsg.ok ? 'var(--success)' : 'var(--danger)',
            }}
          >
            {naiTestMsg.ok ? '✅ ' : '❌ '}
            {naiTestMsg.text}
          </div>
        )}

        <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1.3fr 0.7fr', gap: 10 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
              NovelAI Persistent API Token（仅保存于本地 data/config.json）
            </label>
            <div style={{ display: 'flex', gap: 5 }}>
              <input
                className="input"
                style={{ flex: 1, minWidth: 0 }}
                type={showNaiKey ? 'text' : 'password'}
                value={ill.naiApiKey}
                onChange={e => patchIll({ naiApiKey: e.target.value })}
                placeholder="pst-xxxxxxxxxxxxxxxxxxxxxxxx..."
              />
              <button type="button" className="btn" style={{ padding: '0 9px', flexShrink: 0 }} onClick={() => setShowNaiKey(v => !v)}>
                {showNaiKey ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
              NovelAI 接口站点（默认官网，支持自填代理）
            </label>
            <div style={{ display: 'flex', gap: 5 }}>
              <input
                className="input"
                style={{ flex: 1, minWidth: 0 }}
                value={ill.naiBaseUrl}
                onChange={e => patchIll({ naiBaseUrl: e.target.value })}
                placeholder="https://image.novelai.net"
              />
              {!isOfficialSite && (
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '0 8px', fontSize: 11, flexShrink: 0 }}
                  onClick={() => patchIll({ naiBaseUrl: 'https://image.novelai.net' }, true)}
                >
                  重置官网
                </button>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>NAI 模型</label>
            <select
              className="select"
              value={ill.model}
              onChange={e => patchIll({ model: e.target.value as NaiModelId }, true)}
            >
              {NAI_MODEL_OPTIONS.map(m => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
              {NAI_MODEL_OPTIONS.find(m => m.id === ill.model)?.hint}
            </div>
          </div>

          <div>
            <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>采样方法 (Sampler)</label>
            <select
              className="select"
              value={ill.sampler}
              onChange={e => patchIll({ sampler: e.target.value as NaiSamplerId }, true)}
            >
              {NAI_SAMPLER_OPTIONS.map(s => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>噪点表 (Noise Schedule)</label>
            <select
              className="select"
              value={ill.noiseSchedule}
              onChange={e => patchIll({ noiseSchedule: e.target.value as NaiNoiseScheduleId }, true)}
            >
              {NAI_NOISE_SCHEDULE_OPTIONS.map(s => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>官方负面预设 (UC Preset)</label>
            <select
              className="select"
              value={ill.ucPreset}
              onChange={e => patchIll({ ucPreset: Number(e.target.value) as 0 | 1 | 2 | 3 }, true)}
            >
              <option value={0}>Heavy（强力纠错）</option>
              <option value={1}>Light（轻量）</option>
              <option value={2}>Human Focus（人物聚焦）</option>
              <option value={3}>None（完全交由自定义画风负面词）</option>
            </select>
          </div>
        </div>

        {/* Resolution presets + numeric sliders */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <span style={{ fontSize: 12, fontWeight: 700 }}>快捷尺寸：</span>
          {NAI_SIZE_PRESETS.map(sz => {
            const active = ill.width === sz.width && ill.height === sz.height;
            return (
              <button
                key={sz.label}
                type="button"
                className={`btn ${active ? 'btn-primary' : ''}`}
                style={{ padding: '3px 8px', fontSize: 11 }}
                onClick={() => patchIll({ width: sz.width, height: sz.height }, true)}
              >
                {sz.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
          <div>
            <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>宽度 (64倍数)</label>
            <input
              className="input"
              type="number"
              step={64}
              min={256}
              max={2048}
              value={ill.width}
              onChange={e => patchIll({ width: Number(e.target.value) || 1216 })}
            />
          </div>
          <div>
            <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>高度 (64倍数)</label>
            <input
              className="input"
              type="number"
              step={64}
              min={256}
              max={2048}
              value={ill.height}
              onChange={e => patchIll({ height: Number(e.target.value) || 832 })}
            />
          </div>
          <div>
            <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>步数 (Steps)</label>
            <input
              className="input"
              type="number"
              min={1}
              max={50}
              value={ill.steps}
              onChange={e => patchIll({ steps: Number(e.target.value) || 28 })}
            />
          </div>
          <div>
            <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>引导系数 (Scale)</label>
            <input
              className="input"
              type="number"
              step={0.1}
              min={0}
              max={12}
              value={ill.scale}
              onChange={e => patchIll({ scale: Number(e.target.value) })}
            />
          </div>
          <div>
            <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>CFG Rescale</label>
            <input
              className="input"
              type="number"
              step={0.05}
              min={0}
              max={1}
              value={ill.cfgRescale}
              onChange={e => patchIll({ cfgRescale: Number(e.target.value) })}
            />
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 12 }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={ill.qualityToggle}
              onChange={e => patchIll({ qualityToggle: e.target.checked }, true)}
            />
            追加官方质量标签 (Quality Toggle)
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={ill.varietyPlus}
              onChange={e => patchIll({ varietyPlus: e.target.checked }, true)}
            />
            多样性增强 (Variety+)
          </label>
          {isV3Model && (
            <>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                <input type="checkbox" checked={ill.sm} onChange={e => patchIll({ sm: e.target.checked }, true)} />
                SMEA (V3)
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                <input type="checkbox" checked={ill.smDyn} onChange={e => patchIll({ smDyn: e.target.checked }, true)} />
                SMEA DYN (V3)
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                <input type="checkbox" checked={ill.decrisp} onChange={e => patchIll({ decrisp: e.target.checked }, true)} />
                Decrisp 降伪影
              </label>
            </>
          )}
        </div>
      </div>

      {/* Section 4: Independent NAI Style Preset Studio & Prompt Replacements */}
      <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <strong style={{ fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Palette size={15} color="var(--purple)" /> 🎨 NovelAI 独立画风预设管理（内置 6 套 · 支持自建画师串与导入导出）
          </strong>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="btn" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={handleNewStyle}>
              <Plus size={12} /> 新建画风
            </button>
            <button type="button" className="btn" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={handleDuplicateStyle}>
              <Copy size={12} /> 复制当前
            </button>
            <button type="button" className="btn" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={handleExportStyles}>
              <Download size={12} /> 导出 JSON
            </button>
            <button
              type="button"
              className="btn"
              style={{ padding: '4px 9px', fontSize: 11.5 }}
              onClick={() => styleImportRef.current?.click()}
            >
              <Upload size={12} /> 导入 JSON
            </button>
            <input
              ref={styleImportRef}
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              onChange={async e => {
                const inputEl = e.currentTarget;
                const f = inputEl.files?.[0];
                try {
                  if (f) await handleImportStyles(f);
                } finally {
                  inputEl.value = '';
                }
              }}
            />
            {styles.length > 1 && (
              <button
                type="button"
                className="btn btn-danger"
                style={{ padding: '4px 9px', fontSize: 11.5 }}
                onClick={handleDeleteStyle}
              >
                <Trash2 size={12} /> 删除
              </button>
            )}
          </div>
        </div>

        {/* Style selector pills */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {styles.map(s => (
            <button
              key={s.id}
              type="button"
              className={`btn ${s.id === activeStyle.id ? 'btn-primary' : ''}`}
              style={{ padding: '5px 10px', fontSize: 12 }}
              onClick={() => patchIll({ activeStyleId: s.id }, true)}
            >
              {s.name}
            </button>
          ))}
        </div>

        <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 10 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>当前画风名称</label>
            <input
              className="input"
              value={activeStyle.name}
              onChange={e => patchActiveStyle({ name: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>画风简介</label>
            <input
              className="input"
              value={activeStyle.description}
              onChange={e => patchActiveStyle({ description: e.target.value })}
            />
          </div>
        </div>

        <div>
          <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
            前置固定正面画风 / 画师串（自动拼接在场景提示词最前面）
          </label>
          <textarea
            className="textarea"
            rows={2}
            value={activeStyle.positivePrefix}
            onChange={e => patchActiveStyle({ positivePrefix: e.target.value })}
            placeholder="例如：1.2::artist:xxx ::, anime style, cel shading, vibrant colors..."
          />
        </div>

        <div>
          <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
            后置固定正面质量 / 光影词（自动拼接在场景提示词末尾）
          </label>
          <textarea
            className="textarea"
            rows={2}
            value={activeStyle.positiveSuffix}
            onChange={e => patchActiveStyle({ positiveSuffix: e.target.value })}
            placeholder="例如：best quality, very aesthetic, absurdres, cinematic lighting..."
          />
        </div>

        <div>
          <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
            独立负面提示词 (Undesired Content)
          </label>
          <textarea
            className="textarea"
            rows={2}
            value={activeStyle.negativePrompt}
            onChange={e => patchActiveStyle({ negativePrompt: e.target.value })}
          />
        </div>

        <div style={{ borderTop: '1px dashed var(--border-color)', paddingTop: 10 }}>
          <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
            🔁 Chatu8 风格提示词替换 / 角色固定外观映射表（每行一条 <code>原词=替换词</code>）
          </label>
          <textarea
            className="textarea"
            rows={3}
            value={ill.promptReplacements}
            onChange={e => patchIll({ promptReplacements: e.target.value })}
            placeholder={
              '示例（让主角和常用角色在每一层外貌都高度一致）：\n小辉=1boy, spiky black hair, amber eyes, red trainer jacket, black fingerless gloves\n天宫心=amamiya kokoro, long silver hair, pink eyes, hair ribbon'
            }
          />
        </div>
      </div>

      {/* Section 5: Live Style Sample Test */}
      <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <strong style={{ fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Wand2 size={15} color="var(--gold)" /> ✨ 实时画风试画预览（当前画风：{activeStyle.name}）
          </strong>
          <button
            type="button"
            className="btn btn-gold"
            style={{ padding: '6px 14px', fontSize: 12.5 }}
            disabled={sampling}
            onClick={handleTestSample}
          >
            <Sparkles size={14} /> {sampling ? 'NovelAI 绘图中...' : '用当前画风试画一张'}
          </button>
        </div>

        <input
          className="input"
          value={samplePrompt}
          onChange={e => setSamplePrompt(e.target.value)}
          placeholder="输入英文测试场景词..."
        />

        {sampleResult && (
          <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 380px) 1fr', gap: 14, alignItems: 'start', marginTop: 4 }}>
            <img
              src={sampleResult.dataUrl}
              alt="NovelAI 画风测试样图"
              style={{
                width: '100%',
                borderRadius: 'var(--radius-sm)',
                border: 'var(--border-width) solid var(--border-strong)',
                display: 'block',
              }}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11.5 }}>
              <div style={{ fontWeight: 800, color: 'var(--accent)' }}>
                {sampleResult.styleName} · {sampleResult.model} · {sampleResult.width}×{sampleResult.height} · Seed {sampleResult.seed}
              </div>
              <div>
                <strong>最终合并正面词：</strong>
                <div style={{ color: 'var(--text-secondary)', wordBreak: 'break-word', marginTop: 2 }}>
                  {sampleResult.finalPositivePrompt}
                </div>
              </div>
              <div>
                <strong>最终负面词：</strong>
                <div style={{ color: 'var(--text-muted)', wordBreak: 'break-word', marginTop: 2 }}>
                  {sampleResult.finalNegativePrompt || '（空）'}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button
          type="button"
          className="btn btn-primary"
          onClick={async () => {
            await updateConfig({ illustration: latestIllRef.current });
            setSaveState('saved');
            showToast('剧情插图与 NovelAI 画风配置已保存！');
          }}
        >
          <Save size={14} /> 立即保存插图配置
        </button>
      </div>
    </div>
  );
};
