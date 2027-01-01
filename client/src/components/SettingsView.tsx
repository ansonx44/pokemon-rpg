import React, { useEffect, useRef, useState } from 'react';
import {
  Cpu,
  Sliders,
  Save,
  CheckCircle2,
  Trash2,
  PlusCircle,
  Sparkles,
  RefreshCw,
  Upload,
  Eye,
  Plus,
  RotateCcw,
  ArrowUp,
  ArrowDown,
  Plug,
  Image as ImageIcon,
  X,
  Copy,
  Download,
  Edit3,
  Smartphone,
  User,
  Wrench,
} from 'lucide-react';
import type {
  AiProfilesMap,
  AiProviderConfig,
  AiProviderType,
  BattleAiEngineInfo,
  BattleAiMode,
  JudgeAiConfig,
  JudgeAiMode,
  MemoryRecallMode,
  ModelTraceRecord,
  PresetPromptBlock,
  StoryPresetPack,
  SummaryAiConfig,
  SummaryAiMode,
} from '@shared/types';
import {
  BATTLE_AI_DIFFICULTY_META,
  BATTLE_AI_DIFFICULTY_ORDER,
  DEFAULT_JUDGE_AI_CONFIG,
  DEFAULT_SUMMARY_AI_CONFIG,
} from '@shared/constants';
import { api } from '../api';
import { useAppStore } from '../store';
import { IllustrationSettingsPanel } from './IllustrationSettingsPanel';
import { MobileSyncPanel } from './MobileSyncPanel';
import { DiyWorkshopPanel } from './DiyWorkshopPanel';
import { NpcAvatarModal } from './NpcAvatarModal';
import { buildSpeakerRegistry, compressAvatarImageFile } from '../utils/speakerAvatars';
import { sfx } from '../utils/sfx';

const PROVIDER_META: Record<AiProviderType, { label: string; hint: string; defaultBase: string }> = {
  openai: {
    label: 'OpenAI 兼容接口',
    defaultBase: 'https://api.openai.com/v1',
    hint: '支持 OpenAI 官方、DeepSeek、OpenRouter、NewAPI / OneAPI 等任意 OpenAI 兼容反代；修改任何字段自动保存。',
  },
  google: {
    label: 'Google 原生 (Gemini API)',
    defaultBase: 'https://generativelanguage.googleapis.com',
    hint: '直连 Google AI Studio 原生 v1beta 接口，支持原生 Thinking Budget 与全安全阈值关闭。',
  },
  vertex: {
    label: 'Vertex AI 原生 (GCP)',
    defaultBase: '',
    hint: '支持 Vertex Gemini 与 Vertex Claude 双模型族；Service Account JSON 会自动读取 project_id（无需手填）。',
  },
  claude: {
    label: 'Claude 原生 (Anthropic)',
    defaultBase: 'https://api.anthropic.com',
    hint: '直连 Anthropic Messages API，支持 Prompt Caching 省缓存与 Extended Thinking。',
  },
};

export const SettingsView: React.FC = () => {
  const {
    config,
    updateConfig,
    presetPacks,
    refreshPresets,
    personas,
    activePersonaId,
    refreshPersonas,
    customAvatars,
    setCustomAvatar,
    deleteCustomAvatar,
    saves,
    currentSave,
    battle,
    loadSave,
    refreshSaves,
    setCurrentSave,
    setTab,
    settingsSubTab,
    setSettingsSubTab,
    setCheatModalOpen,
    showToast,
  } = useAppStore();

  const [activeProvider, setActiveProvider] = useState<AiProviderType>(config.activeProvider || config.ai.provider);
  const [profiles, setProfiles] = useState<AiProfilesMap>(config.aiProfiles);
  const [judgeAi, setJudgeAi] = useState<JudgeAiConfig>(config.judgeAi || DEFAULT_JUDGE_AI_CONFIG);
  const [summaryAi, setSummaryAi] = useState<SummaryAiConfig>(config.summaryAi || DEFAULT_SUMMARY_AI_CONFIG);
  const [testingSummaryAi, setTestingSummaryAi] = useState(false);
  const [summaryTestOutput, setSummaryTestOutput] = useState<string | null>(null);
  const [selectedPersonaId, setSelectedPersonaId] = useState<string>(activePersonaId || personas[0]?.id || '');
  const [saveIndicator, setSaveIndicator] = useState<'saved' | 'saving'>('saved');

  useEffect(() => {
    if ((!selectedPersonaId || !personas.some(p => p.id === selectedPersonaId)) && personas.length > 0) {
      setSelectedPersonaId(activePersonaId || personas[0].id);
    }
  }, [personas, activePersonaId, selectedPersonaId]);

  // Fetched models cache per provider
  const [fetchedModels, setFetchedModels] = useState<Record<string, string[]>>({});
  const [fetchingModels, setFetchingModels] = useState(false);
  const [modelFetchNote, setModelFetchNote] = useState<string | null>(null);
  const [aiEngines, setAiEngines] = useState<BattleAiEngineInfo[]>([]);

  useEffect(() => {
    api.getBattleAiEngines().then(res => setAiEngines(res.engines || [])).catch(() => {});
  }, []);

  const [testing, setTesting] = useState(false);
  const [testOutput, setTestOutput] = useState<string | null>(null);
  const subTab = settingsSubTab;
  const setSubTab = setSettingsSubTab;

  // Extensible Preset Pack editing state
  const activePackFromStore =
    presetPacks.find(p => p.id === config.activePresetId) || presetPacks[0] || null;
  const [editingPack, setEditingPack] = useState<StoryPresetPack | null>(activePackFromStore);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [blockSearch, setBlockSearch] = useState('');
  const [blockFilter, setBlockFilter] = useState<'all' | 'enabled' | 'disabled' | 'before' | 'after' | 'style'>('enabled');
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [stripOnImport, setStripOnImport] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const saveImportRef = useRef<HTMLInputElement>(null);
  const [renamingSaveId, setRenamingSaveId] = useState<string | null>(null);
  const [renameSaveDraft, setRenameSaveDraft] = useState('');
  const [diagSummary, setDiagSummary] = useState<{
    traces: ModelTraceRecord[];
    storageHealth: {
      healthyCount: number;
      corruptedFiles: Array<{ fileName: string; error: string; sizeBytes: number }>;
      backupCount: number;
    };
    backups: Array<{ fileName: string; sizeBytes: number; mtime: string }>;
  } | null>(null);
  const [diagLoading, setDiagLoading] = useState(false);
  const [compressingPersona, setCompressingPersona] = useState(false);
  const personaAvatarInputRef = useRef<HTMLInputElement>(null);
  const customNpcAvatarInputRef = useRef<HTMLInputElement>(null);
  const [customAvatarNameInput, setCustomAvatarNameInput] = useState('');
  const [customAvatarUploading, setCustomAvatarUploading] = useState(false);
  const [npcAvatarEditorTarget, setNpcAvatarEditorTarget] = useState<string | null>(null);

  const loadDiagnostics = async () => {
    setDiagLoading(true);
    try {
      const res = await api.getDiagnosticsSummary();
      setDiagSummary(res);
    } catch {
      // ignore
    } finally {
      setDiagLoading(false);
    }
  };

  useEffect(() => {
    if (subTab === 'ai' || subTab === 'saves') {
      void loadDiagnostics();
    }
  }, [subTab]);

  const autoSaveTimer = useRef<number | null>(null);
  const latestStateRef = useRef({ activeProvider, profiles, judgeAi, summaryAi });
  latestStateRef.current = { activeProvider, profiles, judgeAi, summaryAi };

  // Keep editingPack synced when preset list / activePresetId updates
  useEffect(() => {
    const found = presetPacks.find(p => p.id === config.activePresetId) || presetPacks[0] || null;
    if (found && (!editingPack || editingPack.id !== found.id)) {
      setEditingPack(found);
    }
  }, [presetPacks, config.activePresetId]);

  // Flush any pending auto-save immediately on unmount so switching tabs NEVER loses edits!
  useEffect(() => {
    return () => {
      if (autoSaveTimer.current) {
        window.clearTimeout(autoSaveTimer.current);
        const { activeProvider: ap, profiles: pf, judgeAi: ja, summaryAi: sa } = latestStateRef.current;
        updateConfig({ activeProvider: ap, aiProfiles: pf, ai: pf[ap], judgeAi: ja, summaryAi: sa }).catch(() => {});
      }
    };
  }, []);

  const currentAi: AiProviderConfig = profiles[activeProvider];

  const scheduleAutoSave = (
    nextProvider: AiProviderType,
    nextProfiles: AiProfilesMap,
    nextJudge: JudgeAiConfig = judgeAi,
    nextSummary: SummaryAiConfig = summaryAi,
  ) => {
    setSaveIndicator('saving');
    if (autoSaveTimer.current) window.clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = window.setTimeout(async () => {
      autoSaveTimer.current = null;
      try {
        await updateConfig({
          activeProvider: nextProvider,
          aiProfiles: nextProfiles,
          ai: nextProfiles[nextProvider],
          judgeAi: nextJudge,
          summaryAi: nextSummary,
        });
        setSaveIndicator('saved');
      } catch (err: any) {
        showToast(`自动保存失败：${err?.message || err}`);
      }
    }, 350);
  };

  const patchJudgeAi = (patch: Partial<JudgeAiConfig>) => {
    const nextJudge = { ...judgeAi, ...patch };
    setJudgeAi(nextJudge);
    scheduleAutoSave(activeProvider, profiles, nextJudge, summaryAi);
  };

  const patchSummaryAi = (patch: Partial<SummaryAiConfig>) => {
    const nextSummary: SummaryAiConfig = { ...summaryAi, ...patch };
    setSummaryAi(nextSummary);
    setSummaryTestOutput(null);
    scheduleAutoSave(activeProvider, profiles, judgeAi, nextSummary);
  };

  const patchCurrentAi = (patch: Partial<AiProviderConfig>) => {
    const updatedProfile: AiProviderConfig = { ...currentAi, ...patch, provider: activeProvider };
    const nextProfiles: AiProfilesMap = { ...profiles, [activeProvider]: updatedProfile };
    setProfiles(nextProfiles);
    scheduleAutoSave(activeProvider, nextProfiles);
  };

  const handleProviderSwitch = (provider: AiProviderType) => {
    setActiveProvider(provider);
    setTestOutput(null);
    setModelFetchNote(null);
    scheduleAutoSave(provider, profiles);
  };

  const handleManualSaveNow = async () => {
    if (autoSaveTimer.current) {
      window.clearTimeout(autoSaveTimer.current);
      autoSaveTimer.current = null;
    }
    await updateConfig({
      activeProvider,
      aiProfiles: profiles,
      ai: profiles[activeProvider],
      judgeAi,
      summaryAi,
    });
    setSaveIndicator('saved');
    showToast('全部 4 套 AI 接口配置已保存到本地！');
  };

  const handleFetchModels = async () => {
    setFetchingModels(true);
    setModelFetchNote(null);
    try {
      await handleManualSaveNow();
      const res = await api.fetchAiModels(currentAi);
      if (res.ok) {
        setFetchedModels(prev => ({ ...prev, [activeProvider]: res.models }));
        setModelFetchNote(`✅ ${res.note || `已获取 ${res.models.length} 个模型`}`);
      } else {
        setModelFetchNote(`❌ ${res.error || '拉取失败'}`);
      }
    } catch (err: any) {
      setModelFetchNote(`❌ ${err?.message || err}`);
    } finally {
      setFetchingModels(false);
    }
  };

  const handleTestAi = async () => {
    setTesting(true);
    setTestOutput(null);
    try {
      await handleManualSaveNow();
      const res = await api.testAi(currentAi);
      if (res.ok) {
        setTestOutput(`✅ 连通成功！模型回复：${res.reply}`);
      } else {
        setTestOutput(`❌ 连接失败：${res.error}`);
      }
    } catch (err: any) {
      setTestOutput(`❌ 连接异常：${err?.message || err}`);
    } finally {
      setTesting(false);
    }
  };

  // ---------- Preset Pack Actions ----------
  const persistPack = async (nextPack: StoryPresetPack) => {
    setEditingPack(nextPack);
    await api.savePreset(nextPack);
    await refreshPresets();
  };

  const handleSwitchPreset = async (id: string) => {
    await updateConfig({ activePresetId: id });
    const found = presetPacks.find(p => p.id === id);
    if (found) setEditingPack(found);
    showToast(`已切换预设：${found?.name || id}`);
  };

  const handleCreatePreset = async () => {
    const created = await api.createPreset({ name: `我的自定义预设 ${presetPacks.length + 1}` });
    await updateConfig({ activePresetId: created.id });
    await refreshPresets();
    setEditingPack(created);
    showToast(`已新建预设包：${created.name}`);
  };

  const handleImportStFile = async (file: File) => {
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const imported = await api.importStPreset(json, file.name.replace(/\.json$/i, ''), stripOnImport);
      await refreshPresets();
      setEditingPack(imported);
      showToast(`已导入酒馆预设「${imported.name}」（共 ${imported.blocks.length} 模块）！`);
    } catch (err: any) {
      showToast(`导入预设失败：${err?.message || err}`);
    }
  };

  const handlePreviewPrompt = async () => {
    if (!editingPack) return;
    const res = await api.previewPresetPrompt(editingPack, currentSave?.id);
    setPreviewText(`（当前实际发送给 AI 的系统提示词总长度：${res.length} 字符）\n\n${res.preview}`);
  };

  const moveBlock = (index: number, delta: -1 | 1) => {
    if (!editingPack) return;
    const target = index + delta;
    if (target < 0 || target >= editingPack.blocks.length) return;
    const blocks = [...editingPack.blocks];
    const [item] = blocks.splice(index, 1);
    blocks.splice(target, 0, item);
    persistPack({ ...editingPack, blocks });
  };

  const addCustomBlock = () => {
    if (!editingPack) return;
    const newBlk: PresetPromptBlock = {
      id: `custom_${Date.now()}`,
      name: '新自定义提示词模块',
      category: 'custom',
      role: 'system',
      placement: 'before_history',
      enabled: true,
      content: '在此编写你想追加给索罗亚克导演的规则、文风或剧情偏好...',
    };
    persistPack({ ...editingPack, blocks: [...editingPack.blocks, newBlk] });
    setEditingBlockId(newBlk.id);
  };

  const handleDeleteSave = async (id: string) => {
    await api.deleteSave(id);
    await refreshSaves();
    if (currentSave?.id === id) {
      const remaining = saves.filter(s => s.id !== id);
      if (remaining.length > 0) await loadSave(remaining[0].id);
      else {
        setCurrentSave(null);
        setTab('opening');
      }
    }
    sfx.play('click');
    showToast('已删除存档');
  };

  const handleCommitRenameSave = async (id: string) => {
    const trimmed = renameSaveDraft.trim();
    if (!trimmed) {
      setRenamingSaveId(null);
      return;
    }
    try {
      const updated = await api.renameSave(id, trimmed);
      await refreshSaves();
      if (currentSave?.id === id) setCurrentSave(updated);
      setRenamingSaveId(null);
      sfx.play('confirm');
      showToast(`已将存档重命名为「${updated.name}」`);
    } catch (err: any) {
      showToast(`重命名失败：${err?.message || err}`);
    }
  };

  const handleDuplicateSave = async (id: string) => {
    try {
      const cloned = await api.duplicateSave(id);
      await refreshSaves();
      sfx.play('confirm');
      showToast(`✅ 已另存分支备份「${cloned.name}」`);
    } catch (err: any) {
      showToast(`复制分支失败：${err?.message || err}`);
    }
  };

  const handleExportSave = async (id: string) => {
    try {
      const data = await api.exportSave(id);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeName = (data.save?.name || id).replace(/[\\/:*?"<>|]/g, '_');
      a.download = `宝可梦RPG存档_${safeName}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      sfx.play('confirm');
      showToast(`已导出存档「${data.save?.name || id}」为 JSON 文件`);
    } catch (err: any) {
      showToast(`导出失败：${err?.message || err}`);
    }
  };

  const handleImportSaveFile = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      const imported = await api.importSave(parsed);
      await refreshSaves();
      await loadSave(imported.id);
      sfx.play('confirm');
      showToast(`✅ 已导入并切换至存档「${imported.name}」！`);
    } catch (err: any) {
      showToast(`导入存档失败：${err?.message || err}`);
    }
  };

  const providerModels = fetchedModels[activeProvider] || [];

  return (
    <div className="page-scroll">
      <div style={{ maxWidth: 1080, margin: '0 auto' }}>
        <div className="page-canvas-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h2 style={{ margin: 0, color: 'var(--text-on-app)' }}>⚙️ AI 接口 · 可扩展预设中枢 · 本地存档</h2>
            <span className="tag-badge">
              {saveIndicator === 'saved' ? '✓ 已自动保存' : '⏳ 正在保存...'}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button className={`btn ${subTab === 'ai' ? 'btn-primary' : ''}`} onClick={() => setSubTab('ai')}>
              <Cpu size={14} /> AI 接口配置
            </button>
            <button className={`btn ${subTab === 'illustration' ? 'btn-primary' : ''}`} onClick={() => setSubTab('illustration')}>
              <ImageIcon size={14} /> 剧情插图 (NAI)
              {config.illustration?.enabled && (
                <span className="tag-badge" style={{ marginLeft: 3, fontSize: 10, padding: '0 4px' }}>ON</span>
              )}
            </button>
            <button className={`btn ${subTab === 'presets' ? 'btn-primary' : ''}`} onClick={() => setSubTab('presets')}>
              <Sliders size={14} /> 预设包管理 ({presetPacks.length})
            </button>
            <button className={`btn ${subTab === 'diy' ? 'btn-primary' : ''}`} onClick={() => setSubTab('diy')}>
              🧩 DIY / DLC 工坊
            </button>
            <button className={`btn ${subTab === 'saves' ? 'btn-primary' : ''}`} onClick={() => setSubTab('saves')}>
              <Save size={14} /> 本地存档
            </button>
            <button className={`btn ${subTab === 'personas' ? 'btn-primary' : ''}`} onClick={() => setSubTab('personas')}>
              <User size={14} /> User 档案
            </button>
            <button className={`btn ${subTab === 'mobile' ? 'btn-primary' : ''}`} onClick={() => setSubTab('mobile')}>
              <Smartphone size={14} /> 手机与同步
            </button>
          </div>
        </div>

        {/* ==================== 1C. MOBILE LAN SHARE & DUAL-END SYNC ==================== */}
        {subTab === 'mobile' && <MobileSyncPanel />}

        {/* ==================== 1B. OPTIONAL STORY ILLUSTRATION (SCENE DIRECTOR + NOVELAI) ==================== */}
        {subTab === 'illustration' && <IllustrationSettingsPanel />}

        {/* ==================== 1D. DIY / DLC WORKSHOP (MOVED FROM ROTOM PHONE TO SETTINGS) ==================== */}
        {subTab === 'diy' && (
          <DiyWorkshopPanel
            isPixel={config.spriteStyle === 'pixel'}
            inBattle={Boolean(battle && !battle.ended)}
            onRegistryUpdated={() => {
              if (currentSave) {
                api
                  .getSavePhone(currentSave.id)
                  .then(pRes => setCurrentSave(pRes.save))
                  .catch(() => {});
              }
            }}
            showToast={showToast}
          />
        )}

        {/* ==================== 1. AI PROVIDERS (AUTO-SAVED PER PROVIDER + FETCH MODELS) ==================== */}
        {subTab === 'ai' && (
          <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
              {(Object.keys(PROVIDER_META) as AiProviderType[]).map(p => (
                <button
                  key={p}
                  className={`btn ${activeProvider === p ? 'btn-primary' : ''}`}
                  style={{ padding: '10px 12px', flexDirection: 'column', gap: 2 }}
                  onClick={() => handleProviderSwitch(p)}
                >
                  <span>{PROVIDER_META[p].label}</span>
                  <small style={{ fontSize: 10.5, opacity: 0.78 }}>
                    {profiles[p]?.model || '未填模型'}
                  </small>
                </button>
              ))}
            </div>

            <div style={{ fontSize: 12.5, color: 'var(--accent)' }}>
              💡 {PROVIDER_META[activeProvider].hint}
            </div>

            {/* Model input + Active Fetch Models button + Dropdown picker */}
            <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4, flexWrap: 'wrap', gap: 6 }}>
                  <label style={{ fontSize: 12, fontWeight: 700 }}>模型名称 (Model · 可主动获取或手填)</label>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '2px 8px', fontSize: 11.5 }}
                    disabled={fetchingModels}
                    onClick={handleFetchModels}
                  >
                    <RefreshCw size={12} /> {fetchingModels ? '获取中...' : '主动获取模型列表'}
                  </button>
                </div>
                <input
                  className="input"
                  value={currentAi.model}
                  onChange={e => patchCurrentAi({ model: e.target.value })}
                  placeholder="直接输入模型名，或点击右侧「主动获取模型列表」"
                />
                {providerModels.length > 0 && (
                  <select
                    className="select"
                    style={{ marginTop: 6 }}
                    value={providerModels.includes(currentAi.model) ? currentAi.model : ''}
                    onChange={e => {
                      if (e.target.value) patchCurrentAi({ model: e.target.value });
                    }}
                  >
                    <option value="">—— 从已获取的 {providerModels.length} 个模型中点选 ——</option>
                    {providerModels.map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                )}
                {modelFetchNote && (
                  <div style={{ fontSize: 11.5, marginTop: 4, color: modelFetchNote.startsWith('✅') ? 'var(--success)' : 'var(--danger)' }}>
                    {modelFetchNote}
                  </div>
                )}
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                  Base URL {activeProvider === 'vertex' ? '（留空按区域自动走 GCP 官方节点，填反代则覆盖）' : ''}
                </label>
                <input
                  className="input"
                  value={currentAi.baseUrl}
                  onChange={e => patchCurrentAi({ baseUrl: e.target.value })}
                  placeholder={PROVIDER_META[activeProvider].defaultBase || '留空自动使用官方节点'}
                />
              </div>

              {!(activeProvider === 'vertex' && currentAi.vertexAuthMode === 'serviceAccountJson') && (
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                    {activeProvider === 'vertex' && currentAi.vertexAuthMode === 'accessToken' ? 'GCP Access Token (Bearer)' : 'API Key'}
                  </label>
                  <input
                    className="input"
                    type="password"
                    value={currentAi.apiKey}
                    onChange={e => patchCurrentAi({ apiKey: e.target.value })}
                    placeholder="自动保存在本机 E:\\pokemonRPG\\data\\config.json，各接口独立记忆互不覆盖"
                  />
                </div>
              )}
            </div>

            {activeProvider === 'vertex' && (
              <div className="card mobile-stack-grid" style={{ padding: 14, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Vertex 模型家族</label>
                  <select className="select" value={currentAi.vertexModelFamily} onChange={e => patchCurrentAi({ vertexModelFamily: e.target.value as any })}>
                    <option value="gemini">Google Gemini on Vertex</option>
                    <option value="claude">Anthropic Claude on Vertex</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>鉴权模式</label>
                  <select className="select" value={currentAi.vertexAuthMode} onChange={e => patchCurrentAi({ vertexAuthMode: e.target.value as any })}>
                    <option value="serviceAccountJson">Service Account JSON (自动提取 project_id)</option>
                    <option value="apiKey">Vertex Express API Key</option>
                    <option value="accessToken">OAuth2 Access Token (gcloud)</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>GCP Project ID（Service Account 模式可留空自动读取）</label>
                  <input className="input" value={currentAi.vertexProjectId} onChange={e => patchCurrentAi({ vertexProjectId: e.target.value })} placeholder="留空自动读取 JSON 里的 project_id" />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Region / Location</label>
                  <input className="input" value={currentAi.vertexLocation} onChange={e => patchCurrentAi({ vertexLocation: e.target.value })} placeholder="global / us-central1 / us-east5" />
                </div>
                {currentAi.vertexAuthMode === 'serviceAccountJson' && (
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Service Account JSON 原文</label>
                    <textarea
                      className="textarea"
                      rows={4}
                      value={currentAi.vertexServiceAccountJson}
                      onChange={e => patchCurrentAi({ vertexServiceAccountJson: e.target.value })}
                      placeholder='{"type":"service_account","project_id":"...","private_key":"-----BEGIN PRIVATE KEY-----\n...","client_email":"..."}'
                    />
                  </div>
                )}
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: 10 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Temperature</label>
                <input className="input" type="number" step="0.05" min={0} max={2} value={currentAi.temperature} onChange={e => patchCurrentAi({ temperature: Number(e.target.value) })} />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Top P</label>
                <input className="input" type="number" step="0.05" min={0} max={1} value={currentAi.topP} onChange={e => patchCurrentAi({ topP: Number(e.target.value) })} />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>最大输出 Token</label>
                <input className="input" type="number" step={512} min={512} max={65536} value={currentAi.maxTokens} onChange={e => patchCurrentAi({ maxTokens: Number(e.target.value) })} />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>思考强度</label>
                <select className="select" value={currentAi.reasoningEffort} onChange={e => patchCurrentAi({ reasoningEffort: e.target.value as any })}>
                  <option value="none">关闭思考</option>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>Thinking Budget</label>
                <input className="input" type="number" step={512} min={0} max={32768} value={currentAi.thinkingBudget} onChange={e => patchCurrentAi({ thinkingBudget: Number(e.target.value) })} />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 13 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <input type="checkbox" checked={currentAi.stream} onChange={e => patchCurrentAi({ stream: e.target.checked })} /> 流式 SSE 逐字输出
              </label>
              <label
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                title="将主剧情请求封装为标准 Function Calling / Tool Call 输出，可显著降低部分模型（Gemini/Claude/Vertex）的误拦撞甲概率；若部分中转站不支持工具调用请关闭"
              >
                <input
                  type="checkbox"
                  checked={Boolean(currentAi.enableToolCall)}
                  onChange={e => patchCurrentAi({ enableToolCall: e.target.checked })}
                />{' '}
                🛡️ 防撞甲工具调用（Tool Call）
              </label>
              {(activeProvider === 'google' || activeProvider === 'vertex') && (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" checked={currentAi.disableSafetyFilters} onChange={e => patchCurrentAi({ disableSafetyFilters: e.target.checked })} /> Gemini 全安全过滤设为 OFF
                </label>
              )}
              {(activeProvider === 'claude' || (activeProvider === 'vertex' && currentAi.vertexModelFamily === 'claude')) && (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" checked={currentAi.enablePromptCache} onChange={e => patchCurrentAi({ enablePromptCache: e.target.checked })} /> 启用 Anthropic Prompt Cache
                </label>
              )}
            </div>

            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <button className="btn btn-primary" onClick={handleManualSaveNow}>
                <CheckCircle2 size={15} /> 立即保存（平时已自动保存）
              </button>
              <button className="btn" disabled={testing} onClick={handleTestAi}>
                <Sparkles size={15} /> {testing ? '测试中...' : '测试接口连通性'}
              </button>
            </div>

            {testOutput && (
              <div className="card" style={{ padding: 10, fontSize: 13, borderColor: testOutput.startsWith('✅') ? 'var(--success)' : 'var(--danger)' }}>
                {testOutput}
              </div>
            )}

            {/* 3-State Battle Small AI Card (Disabled by default / Follow Main AI / Separate Fast Model) */}
            <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10, borderColor: 'var(--purple)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <strong style={{ fontSize: 13.5, color: 'var(--purple)' }}>⚖️ 对战用小 AI 设置（自由口糊裁决 · 战前对手套路生成）</strong>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                    默认「不设置」（0 Token 纯本地兜底，支持能力阶升降与重复看穿衰减，绝不破免疫/不改属性）；按需可设为随主 AI 或单独高速小模型。
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(
                    [
                      ['disabled', '🚫 不设置（默认）'],
                      ['follow_main', '🔗 随主 AI'],
                      ['separate', '⚡ 单独小 AI'],
                    ] as [JudgeAiMode, string][]
                  ).map(([modeVal, label]) => {
                    const curMode: JudgeAiMode = judgeAi.mode || (judgeAi.useSeparateModel ? 'separate' : 'disabled');
                    const active = curMode === modeVal;
                    return (
                      <button
                        key={modeVal}
                        type="button"
                        className={`btn ${active ? 'btn-primary' : ''}`}
                        style={{ padding: '4px 10px', fontSize: 12 }}
                        onClick={() => patchJudgeAi({ mode: modeVal, useSeparateModel: modeVal === 'separate' })}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {(judgeAi.mode || (judgeAi.useSeparateModel ? 'separate' : 'disabled')) === 'separate' && (
                <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>小 AI 接口（自动复用该接口已存凭证）</label>
                    <select
                      className="select"
                      value={judgeAi.provider}
                      onChange={e => patchJudgeAi({ provider: e.target.value as AiProviderType })}
                    >
                      {(Object.keys(PROVIDER_META) as AiProviderType[]).map(p => (
                        <option key={p} value={p}>{PROVIDER_META[p].label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>小 AI 模型名（推荐 Flash / Mini 等高速低延迟模型）</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        className="input"
                        style={{ flex: 1, minWidth: 0 }}
                        value={judgeAi.model}
                        onChange={e => patchJudgeAi({ model: e.target.value })}
                        placeholder="如 gemini-3-flash-preview / gpt-4.1-mini / claude-haiku-4-5"
                      />
                      <button
                        type="button"
                        className="btn"
                        style={{ fontSize: 11.5, padding: '4px 9px', flexShrink: 0 }}
                        onClick={() => patchJudgeAi({ model: 'gemini-3-flash-preview' })}
                      >
                        填 Flash
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                <input
                  type="checkbox"
                  checked={judgeAi.enableEnemyPhysics}
                  onChange={e => patchJudgeAi({ enableEnemyPhysics: e.target.checked })}
                />
                默认开启「敌方战前招牌套路」（进战前按角色强度生成 1~4 条贴合人设的战术套路，数量与上限随强弱浮动）
              </label>
            </div>

            {/* Script-Driven Automatic Grand Story Summary Sub-LLM Card */}
            <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10, borderColor: 'var(--gold)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <strong style={{ fontSize: 13.5, color: 'var(--gold)' }}>📚 剧情自动大总结子 LLM 设置（脚本自动归档 · 长线防失忆编年史）</strong>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                    当滑出 10 轮近期原文窗口的旧楼层场记积累达到阈值时，后台脚本自动调用子 LLM 提炼为高密度【冒险编年史章节】，并省去已被覆盖的旧单轮流水账，大幅节省长档 Token 且彻底杜绝百楼吃书。
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(
                    [
                      ['disabled', '🚫 不启用'],
                      ['follow_main', '🔗 随主 AI（默认）'],
                      ['follow_judge', '⚖️ 随小 AI'],
                      ['separate', '⚡ 单独子 LLM'],
                    ] as [SummaryAiMode, string][]
                  ).map(([modeVal, label]) => {
                    const curMode: SummaryAiMode = summaryAi.mode || 'follow_main';
                    const active = curMode === modeVal;
                    return (
                      <button
                        key={modeVal}
                        type="button"
                        className={`btn ${active ? 'btn-gold' : ''}`}
                        style={{ padding: '4px 10px', fontSize: 12 }}
                        onClick={() => patchSummaryAi({ mode: modeVal })}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {summaryAi.mode !== 'disabled' && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', padding: '6px 10px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-subtle)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12 }}>
                    <span style={{ fontWeight: 700 }}>自动归档批次阈值：</span>
                    <span>每滑出窗口积累</span>
                    <input
                      type="number"
                      className="input"
                      min={5}
                      max={60}
                      style={{ width: 68, padding: '3px 8px', fontWeight: 800, textAlign: 'center' }}
                      value={summaryAi.batchTurns || 15}
                      onChange={e =>
                        patchSummaryAi({
                          batchTurns: Math.max(5, Math.min(60, Number(e.target.value) || 15)),
                        })
                      }
                    />
                    <span>轮旧剧情，后台自动总结 1 章编年史（也可在剧情顶栏「📚 编年史」随时手动归档/编辑）</span>
                  </div>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '4px 10px', fontSize: 12, flexShrink: 0 }}
                    disabled={testingSummaryAi}
                    onClick={async () => {
                      setTestingSummaryAi(true);
                      setSummaryTestOutput(null);
                      try {
                        await handleManualSaveNow();
                        const res = await api.testSummaryAi(summaryAi);
                        setSummaryTestOutput(`✅ ${res.model || '子模型'}：${res.reply || '连接成功'}`);
                        showToast('编年史大总结子模型连接正常！');
                      } catch (err: any) {
                        setSummaryTestOutput(`❌ 连接失败：${err?.message || err}`);
                      } finally {
                        setTestingSummaryAi(false);
                      }
                    }}
                  >
                    <Plug size={12} /> {testingSummaryAi ? '测试中…' : '测试总结子模型'}
                  </button>
                </div>
              )}

              {summaryAi.mode === 'separate' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 10 }}>
                    <div>
                      <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>子 LLM 接口（默认复用该接口已存凭证）</label>
                      <select
                        className="select"
                        value={summaryAi.provider}
                        onChange={e => patchSummaryAi({ provider: e.target.value as AiProviderType })}
                      >
                        {(Object.keys(PROVIDER_META) as AiProviderType[]).map(p => (
                          <option key={p} value={p}>{PROVIDER_META[p].label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>子 LLM 模型名（推荐 Gemini Flash / DeepSeek / Haiku 等高性价比模型）</label>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <input
                          className="input"
                          style={{ flex: 1, minWidth: 0 }}
                          value={summaryAi.model}
                          onChange={e => patchSummaryAi({ model: e.target.value })}
                          placeholder="如 gemini-3-flash-preview / deepseek-chat / claude-haiku-4-5"
                        />
                        <button
                          type="button"
                          className="btn"
                          style={{ fontSize: 11.5, padding: '4px 9px', flexShrink: 0 }}
                          onClick={() => patchSummaryAi({ model: 'gemini-3-flash-preview' })}
                        >
                          填 Flash
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div>
                      <label style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'block', marginBottom: 3 }}>
                        可选：独立 OpenAI 兼容反代 BaseURL（留空则直接复用上方所选接口）
                      </label>
                      <input
                        className="input"
                        value={summaryAi.customBaseUrl || ''}
                        onChange={e => patchSummaryAi({ customBaseUrl: e.target.value })}
                        placeholder="留空复用已存接口；填写如 https://api.deepseek.com/v1 则走独立端点"
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'block', marginBottom: 3 }}>
                        可选：独立反代 API Key（配合左侧独立 BaseURL 使用）
                      </label>
                      <input
                        type="password"
                        className="input"
                        value={summaryAi.customApiKey || ''}
                        onChange={e => patchSummaryAi({ customApiKey: e.target.value })}
                        placeholder="留空复用上方所选接口的已存凭证"
                      />
                    </div>
                  </div>
                </div>
              )}

              {summaryTestOutput && (
                <div style={{ fontSize: 12, padding: '6px 10px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-subtle)', color: summaryTestOutput.startsWith('✅') ? 'var(--success)' : 'var(--danger)' }}>
                  {summaryTestOutput}
                </div>
              )}
            </div>

            {/* Long-Term Memory Recall Mode & Context Token Budget Guard */}
            <div style={{ borderTop: '1px dashed var(--border-color)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div>
                <strong style={{ fontSize: 13.5, color: 'var(--accent)' }}>🧬 长线记忆本地召回 &amp; 上下文 Token 预算保护</strong>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                  混合算法本地召回会在玩家提及旧 NPC / 伏笔 / 地点时，纯脚本 0 Token 捞回最相关的 3~4 条历史场记；Token 预算保护会在上下文快超限时优先折叠旧细节，绝不截断核心规则、编年史与最近 4 轮对话。
                </div>
              </div>
              <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>长线记忆召回策略</label>
                  <select
                    className="select"
                    value={config.memoryRecallMode || 'hybrid_local'}
                    onChange={async e => {
                      const mode = e.target.value as MemoryRecallMode;
                      await updateConfig({ memoryRecallMode: mode });
                      showToast(mode === 'hybrid_local' ? '已启用 0-Token 混合算法本地记忆召回' : '已切换为仅编年史长线记忆模式');
                    }}
                  >
                    <option value="hybrid_local">⚡ 混合算法本地召回 + 编年史（推荐 · 0 Token 等待）</option>
                    <option value="chronicle_only">📚 仅使用编年史章节摘要（最省上下文）</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>上下文 Token 预算上限保护</label>
                  <select
                    className="select"
                    value={String(config.contextTokenBudget || 0)}
                    onChange={async e => {
                      const budget = Number(e.target.value) || 0;
                      await updateConfig({ contextTokenBudget: budget });
                      showToast(budget > 0 ? `上下文预算保护已设为 ${Math.round(budget / 1000)}K Tokens` : '上下文预算保护已设为自动（115K 安全帽）');
                    }}
                  >
                    <option value="0">✨ 自动保护（默认 115K Tokens 安全帽）</option>
                    <option value="32000">32K Tokens（紧凑省费）</option>
                    <option value="64000">64K Tokens（均衡推荐）</option>
                    <option value="96000">96K Tokens（长篇丰富）</option>
                    <option value="128000">128K Tokens（高容量模型）</option>
                    <option value="200000">200K Tokens（超大窗口模型）</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Streaming Diagnostics Trace & Redacted .md Report Export */}
            <div style={{ borderTop: '1px dashed var(--border-color)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <strong style={{ fontSize: 13.5, color: 'var(--accent)' }}>🔬 模型调用诊断追踪 &amp; 一键脱敏报告</strong>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                    自动记录首字延迟、思考耗时、估算 Token 与断流/思考耗尽原因；导出的 <code>.md</code> 报告会自动脱敏清除所有 API Key 与私钥。
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" className="btn" style={{ fontSize: 11.5, padding: '4px 10px' }} disabled={diagLoading} onClick={() => void loadDiagnostics()}>
                    <RefreshCw size={12} /> {diagLoading ? '刷新中...' : '刷新追踪'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ fontSize: 11.5, padding: '4px 10px' }}
                    onClick={async () => {
                      try {
                        const { markdown } = await api.getDiagnosticsReport();
                        const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `pokemon-rpg-diagnostics-${new Date().toISOString().slice(0, 10)}.md`;
                        a.click();
                        URL.revokeObjectURL(url);
                        showToast('已导出脱敏诊断报告 (.md)！');
                      } catch (err: any) {
                        showToast(`导出诊断报告失败：${err?.message || err}`);
                      }
                    }}
                  >
                    <Download size={12} /> 导出脱敏报告 (.md)
                  </button>
                  {(diagSummary?.traces?.length || 0) > 0 && (
                    <button
                      type="button"
                      className="btn"
                      style={{ fontSize: 11.5, padding: '4px 9px' }}
                      onClick={async () => {
                        await api.clearDiagnosticsTraces();
                        await loadDiagnostics();
                        showToast('已清空模型调用追踪记录');
                      }}
                    >
                      清空
                    </button>
                  )}
                </div>
              </div>
              {diagSummary && diagSummary.traces.length > 0 ? (
                <div style={{ maxHeight: 200, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {diagSummary.traces.slice(0, 10).map(tr => (
                    <div
                      key={tr.id}
                      style={{
                        fontSize: 11.5,
                        padding: '6px 9px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--bg-subtle)',
                        border: `1px solid ${tr.ok ? 'var(--border-color)' : 'var(--danger)'}`,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 2,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                        <span>
                          <strong>{tr.ok ? '✅' : '❌'} {tr.provider}/{tr.model}</strong>
                          {' · '}总耗时 {(tr.durationMs / 1000).toFixed(1)}s
                          {tr.firstContentMs != null ? ` · 正文首字 ${(tr.firstContentMs / 1000).toFixed(1)}s` : ''}
                          {tr.firstThoughtMs != null ? ` · 思考首字 ${(tr.firstThoughtMs / 1000).toFixed(1)}s` : ''}
                        </span>
                        <span style={{ color: 'var(--text-muted)' }}>
                          约 {tr.estPromptTokens} tok · 思考 {tr.thoughtChars}字 / 正文 {tr.textChars}字
                        </span>
                      </div>
                      {tr.errorMessage && (
                        <div style={{ color: 'var(--danger)', wordBreak: 'break-word' }}>
                          [{tr.errorCategory || 'error'}] {tr.errorMessage}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '6px 2px' }}>
                  本次会话尚未记录到模型调用追踪；发送一轮剧情或测试连接后会自动展示。
                </div>
              )}
            </div>

            {/* Local Tactical Battle AI Difficulty Tier Selector */}
            <div style={{ borderTop: '1px dashed var(--border-color)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <strong style={{ fontSize: 13.5, color: 'var(--accent)' }}>🧠 本地对战 AI 战术强度档位（纯离线 0 Token）</strong>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                    默认「自动按对手身份分档」还原原版体验；也可手动锁定任意 1~6 级强度（精确伤害 + 变化技/联防 + 2 层 Expectiminimax 博弈）进行试炼对比。
                  </div>
                </div>
                <select
                  className="select"
                  style={{ width: 240, fontWeight: 700 }}
                  value={config.battleAiMode || 'auto'}
                  onChange={async e => {
                    const nextMode = e.target.value as BattleAiMode;
                    await updateConfig({ battleAiMode: nextMode });
                    const label =
                      nextMode === 'auto'
                        ? '自动按对手身份分档'
                        : BATTLE_AI_DIFFICULTY_META[nextMode]?.label || nextMode;
                    showToast(`全局对战 AI 强度已设为：${label}`);
                  }}
                >
                  <option value="auto">✨ 自动按对手身份分档（推荐）</option>
                  {BATTLE_AI_DIFFICULTY_ORDER.map(id => (
                    <option key={id} value={id}>
                      锁定：{BATTLE_AI_DIFFICULTY_META[id].label}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 8 }}>
                {BATTLE_AI_DIFFICULTY_ORDER.map(id => {
                  const spec = BATTLE_AI_DIFFICULTY_META[id];
                  const active = config.battleAiMode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      className="card"
                      onClick={async () => {
                        await updateConfig({ battleAiMode: active ? 'auto' : id });
                        showToast(active ? '已切回：自动按对手身份分档' : `已锁定对战 AI 强度：${spec.label}`);
                      }}
                      style={{
                        textAlign: 'left',
                        padding: '8px 10px',
                        cursor: 'pointer',
                        borderColor: active ? spec.color : undefined,
                        background: active ? `${spec.color}18` : undefined,
                      }}
                    >
                      <div style={{ fontWeight: 800, fontSize: 12, color: spec.color }}>{spec.label}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 3, lineHeight: 1.45 }}>
                        {spec.summary}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Pluggable Battle AI Engine Registry Selector */}
              <div
                style={{
                  marginTop: 6,
                  paddingTop: 12,
                  borderTop: '1px dashed var(--border-color)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <strong style={{ fontSize: 13, color: 'var(--accent)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Plug size={13} /> 对战 AI 引擎插件（可拔插注册表）
                    </strong>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                      已解耦为统一 <code>BattleAiEngine</code> 接口（<code>server/battle/ai-registry.ts</code>），后续训练好神经网络 / ONNX 或外部模型可直接热插拔接入，无需改动对战引擎。
                    </div>
                  </div>
                  <select
                    className="select"
                    style={{ width: 250, fontWeight: 700 }}
                    value={config.battleAiEngineId || 'builtin_tactical_v2'}
                    onChange={async e => {
                      const nextId = e.target.value;
                      await updateConfig({ battleAiEngineId: nextId });
                      const found = aiEngines.find(x => x.id === nextId);
                      showToast(`已切换对战 AI 引擎：${found?.name || nextId}`);
                    }}
                  >
                    {aiEngines.length === 0 ? (
                      <option value="builtin_tactical_v2">内置 6 档公平暗牌战术引擎 (v2.0)</option>
                    ) : (
                      aiEngines.map(eng => (
                        <option key={eng.id} value={eng.id} disabled={!eng.isAvailable}>
                          {eng.name} (v{eng.version}){!eng.isAvailable ? ' [预留接口]' : ''}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                {aiEngines.length > 0 && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 8 }}>
                    {aiEngines.map(eng => {
                      const isSelected = (config.battleAiEngineId || 'builtin_tactical_v2') === eng.id;
                      const isReady = eng.isAvailable;
                      return (
                        <div
                          key={eng.id}
                          className="card"
                          style={{
                            padding: '9px 11px',
                            borderColor: isSelected ? 'var(--accent)' : undefined,
                            background: isSelected ? 'rgba(56,189,248,0.1)' : undefined,
                            opacity: isReady ? 1 : 0.72,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 4,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                            <strong style={{ fontSize: 12.5 }}>{eng.name}</strong>
                            <span
                              className="tag-badge"
                              style={{
                                fontSize: 10,
                                background: isSelected ? 'var(--accent)' : isReady ? 'rgba(34,197,94,0.18)' : 'rgba(148,163,184,0.2)',
                                color: isSelected ? '#fff' : isReady ? '#22c55e' : 'var(--text-muted)',
                              }}
                            >
                              {isSelected ? '当前生效' : isReady ? '可用' : '预留槽位'}
                            </span>
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                            {eng.description}
                          </div>
                          <div style={{ fontSize: 10.5, color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                            <span>ID: <code>{eng.id}</code></span>
                            <span>v{eng.version} · {eng.supportsDifficulties.length} 档强度</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== 2. EXTENSIBLE PRESET PACKS MANAGER ==================== */}
        {subTab === 'presets' && editingPack && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Top Preset Selector & Import Bar */}
            <div className="card" style={{ padding: 14, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 13 }}>当前预设包：</strong>
                <select
                  className="select"
                  style={{ width: 290 }}
                  value={editingPack.id}
                  onChange={e => handleSwitchPreset(e.target.value)}
                >
                  {presetPacks.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} (v{p.version})
                    </option>
                  ))}
                </select>
                <button className="btn" style={{ padding: '6px 10px', fontSize: 12 }} onClick={handleCreatePreset}>
                  <PlusCircle size={13} /> 新建
                </button>
                <button className="btn" style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => fileInputRef.current?.click()}>
                  <Upload size={13} /> 导入酒馆预设 JSON
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json"
                  style={{ display: 'none' }}
                  onChange={async e => {
                    const inputEl = e.currentTarget;
                    const f = inputEl.files?.[0];
                    try {
                      if (f) await handleImportStFile(f);
                    } finally {
                      inputEl.value = '';
                    }
                  }}
                />
                <label style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <input type="checkbox" checked={stripOnImport} onChange={e => setStripOnImport(e.target.checked)} /> 导入时自动剥离旧战斗计算
                </label>
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  className="btn btn-gold"
                  style={{ padding: '6px 10px', fontSize: 12 }}
                  title="将本预设推荐的 Temperature / Top-P / 最大输出 Token 一键同步到当前主剧情 AI 配置（可防长文截断）"
                  onClick={async () => {
                    const dp = editingPack.defaultParams;
                    await updateConfig({
                      ai: {
                        ...config.ai,
                        temperature: dp.temperature,
                        topP: dp.topP,
                        maxTokens: dp.maxTokens,
                      },
                    });
                    showToast(`已应用推荐参数：Temp ${dp.temperature} · Top-P ${dp.topP} · MaxTokens ${dp.maxTokens}`);
                  }}
                >
                  ⚡ 应用推荐参数 (MaxTokens {editingPack.defaultParams.maxTokens})
                </button>
                <button className="btn btn-primary" style={{ padding: '6px 10px', fontSize: 12 }} onClick={handlePreviewPrompt}>
                  <Eye size={13} /> 预览实际发送给 AI 的提示词
                </button>
                {editingPack.isBuiltin ? (
                  <button
                    className="btn"
                    style={{ padding: '6px 10px', fontSize: 12 }}
                    onClick={async () => {
                      const fresh = await api.resetBuiltinPreset(editingPack.id);
                      await refreshPresets();
                      setEditingPack(fresh);
                      showToast(`已重置内置预设「${fresh.name}」！`);
                    }}
                  >
                    <RotateCcw size={13} /> 重置内置版
                  </button>
                ) : (
                  <button
                    className="btn"
                    style={{ padding: '6px 10px', fontSize: 12 }}
                    onClick={async () => {
                      await api.deletePreset(editingPack.id);
                      await updateConfig({ activePresetId: 'pokemon_chronicle_v1' });
                      await refreshPresets();
                      showToast('已删除自定义预设包');
                    }}
                  >
                    <Trash2 size={13} /> 删除
                  </button>
                )}
              </div>
            </div>

            {/* Pack Features */}
            <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                <strong>{editingPack.name}</strong> — {editingPack.description}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>叙事人称（同步联动预设人称块）</label>
                  <select
                    className="select"
                    value={editingPack.features.perspective}
                    onChange={e => {
                      const persp = e.target.value as 'second' | 'third' | 'first_user';
                      const nextBlocks = editingPack.blocks.map(b => {
                        if (b.name.includes('人称-第二人称')) return { ...b, enabled: persp === 'second' };
                        if (b.name.includes('人称-第三人称')) return { ...b, enabled: persp === 'third' };
                        if (b.name.includes('人称-User第一人称')) return { ...b, enabled: persp === 'first_user' };
                        if (b.name.includes('人称-Char第一人称') || b.name.includes('人称-上帝全知视角')) return { ...b, enabled: false };
                        return b;
                      });
                      persistPack({ ...editingPack, features: { ...editingPack.features, perspective: persp }, blocks: nextBlocks });
                    }}
                  >
                    <option value="second">第二人称（你）</option>
                    <option value="third">第三人称（训练家全名）</option>
                    <option value="first_user">第一人称（我）</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>单轮目标字数</label>
                  <input
                    className="input"
                    type="number"
                    step={200}
                    min={400}
                    max={4000}
                    value={editingPack.features.minWords}
                    onChange={e => persistPack({ ...editingPack, features: { ...editingPack.features, minWords: Number(e.target.value) || 1200 } })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>历史摘要压缩窗口（轮）</label>
                  <input
                    className="input"
                    type="number"
                    min={4}
                    max={40}
                    value={editingPack.features.summaryWindowTurns}
                    onChange={e => persistPack({ ...editingPack, features: { ...editingPack.features, summaryWindowTurns: Number(e.target.value) || 10 } })}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: 12.5 }}>
                {(
                  [
                    ['stripLegacyBattleRules', '🧹 严格剥离旧战斗计算/骰子/MVU残留（强烈建议开启）'],
                    ['injectCleanWorldbook', '🌍 动态注入清洗后的 地区/人物世界书'],
                    ['enableNewSummary', '🏷 启用 10 轮外自动压缩为场记摘要（联动「新摘要」块）'],
                    ['enableSpecialStatusFemale', '👾 启用在场女性 NPC 专属状态栏（联动「特殊状态栏」块）'],
                    ['autoApplyTlPatch', '🛠️ 自动静默应用 <tl_patch> 文字自校与精修'],
                    ['enableBgmTag', '🎵 启用 <bgm> 宝可梦原曲点歌（联动「BGM点歌」块）'],
                    ['enableOptions', '⏩ 启用预设行动选项栏（联动「⏩选项栏」块，输出可点击选项）'],
                  ] as const
                ).map(([k, label]) => {
                  const isChecked =
                    k === 'enableOptions'
                      ? Boolean(
                          editingPack.blocks.some(b => /选项栏/.test(b.name) && b.enabled) ||
                            editingPack.features.enableOptions,
                        )
                      : Boolean(editingPack.features[k]);
                  return (
                  <label key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={e => {
                        const checked = e.target.checked;
                        const nextBlocks = editingPack.blocks.map(b => {
                          if (k === 'enableNewSummary' && b.name.trim() === '🏷新摘要') return { ...b, enabled: checked };
                          if (k === 'enableSpecialStatusFemale' && (b.name.includes('特殊状态栏-女性') || b.name.includes('特殊状态栏-前置'))) {
                            return { ...b, enabled: checked };
                          }
                          if (k === 'enableBgmTag' && b.name.includes('剧情BGM自动点歌')) return { ...b, enabled: checked };
                          if (k === 'enableOptions' && /选项栏/.test(b.name)) return { ...b, enabled: checked };
                          return b;
                        });
                        persistPack({ ...editingPack, features: { ...editingPack.features, [k]: checked }, blocks: nextBlocks });
                      }}
                    />
                    {label}
                  </label>
                  );
                })}
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={config.readingPrefs?.enableDialogueCards !== false}
                    onChange={async e => {
                      const checked = e.target.checked;
                      await updateConfig({
                        readingPrefs: {
                          ...(config.readingPrefs || {
                            enableDialogueCards: true,
                            enableAiPolish: true,
                            stripNumericLeaks: true,
                            enableSceneBackdrop: true,
                            immersiveMode: false,
                          }),
                          enableDialogueCards: checked,
                        },
                      });
                      const nextBlocks = editingPack.blocks.map(b =>
                        b.id === 'after_dialogue_card_format' ? { ...b, enabled: checked } : b,
                      );
                      setEditingPack({ ...editingPack, blocks: nextBlocks });
                    }}
                  />
                  💬 启用角色头像对话框（双向绑定「固定对话格式【说话人】：“台词”」模块与阅读卡片开关）
                </label>
              </div>
            </div>

            {/* Editable Prompt Blocks List with Search & Filter for Full 100%-Fidelity ST Presets */}
            <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <strong style={{ fontSize: 13.5 }}>
                  🧩 完整预设模块列表（共 {editingPack.blocks.length} 项 · 已启用 {editingPack.blocks.filter(b => b.enabled).length} 项 · 原生支持 setvar/getvar 与历史前后定位）
                </strong>
                <button className="btn btn-primary" style={{ padding: '5px 10px', fontSize: 12 }} onClick={addCustomBlock}>
                  <Plus size={13} /> 新增模块
                </button>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                <input
                  className="input"
                  style={{ width: 230, padding: '4px 8px', fontSize: 12 }}
                  placeholder="搜索模块名或关键词（如 文风/人称/宝可梦/破甲）..."
                  value={blockSearch}
                  onChange={e => setBlockSearch(e.target.value)}
                />
                {(
                  [
                    ['enabled', `已开启 (${editingPack.blocks.filter(b => b.enabled).length})`],
                    ['all', `全部 (${editingPack.blocks.length})`],
                    ['disabled', `未开启 (${editingPack.blocks.filter(b => !b.enabled).length})`],
                    ['before', '历史前'],
                    ['after', '历史后(思维链/破甲)'],
                    ['style', '文风与人称'],
                  ] as const
                ).map(([fk, label]) => (
                  <button
                    key={fk}
                    type="button"
                    className={`btn ${blockFilter === fk ? 'btn-primary' : ''}`}
                    style={{ padding: '3px 9px', fontSize: 11.5 }}
                    onClick={() => setBlockFilter(fk)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {editingPack.blocks
                .map((blk, idx) => ({ blk, idx }))
                .filter(({ blk }) => {
                  if (blockFilter === 'enabled' && !blk.enabled) return false;
                  if (blockFilter === 'disabled' && blk.enabled) return false;
                  if (blockFilter === 'before' && blk.placement === 'after_history') return false;
                  if (blockFilter === 'after' && blk.placement !== 'after_history') return false;
                  if (blockFilter === 'style' && blk.category !== 'style' && !/文风|人称|宝可梦/.test(blk.name)) return false;
                  const q = blockSearch.trim().toLowerCase();
                  if (q && !blk.name.toLowerCase().includes(q) && !blk.content.toLowerCase().includes(q)) return false;
                  return true;
                })
                .map(({ blk, idx }) => {
                const isEditing = editingBlockId === blk.id;
                return (
                  <div key={blk.id} className="card" style={{ padding: 10, opacity: blk.enabled ? 1 : 0.65 }}>
                    <div className="preset-block-row">
                      <label className="preset-block-title-wrap">
                        <input
                          type="checkbox"
                          checked={blk.enabled}
                          onChange={e => {
                            const nextBlocks = editingPack.blocks.map(b =>
                              b.id === blk.id ? { ...b, enabled: e.target.checked } : b,
                            );
                            persistPack({ ...editingPack, blocks: nextBlocks });
                          }}
                        />
                        <strong className="preset-block-title">{blk.name}</strong>
                      </label>
                      <div className="preset-block-meta-actions">
                        <span className="tag-badge preset-block-meta">
                          {blk.placement === 'after_history' ? '历史后' : '历史前'} · {blk.role} · {blk.content.length}字
                        </span>
                        <div className="preset-block-btns">
                          <button className="btn" style={{ padding: '3px 6px' }} disabled={idx === 0} onClick={() => moveBlock(idx, -1)}>
                            <ArrowUp size={12} />
                          </button>
                          <button className="btn" style={{ padding: '3px 6px' }} disabled={idx === editingPack.blocks.length - 1} onClick={() => moveBlock(idx, 1)}>
                            <ArrowDown size={12} />
                          </button>
                          <button
                            className="btn"
                            style={{ padding: '3px 8px', fontSize: 11.5 }}
                            onClick={() => setEditingBlockId(isEditing ? null : blk.id)}
                          >
                            {isEditing ? '收起' : '编辑'}
                          </button>
                          {blk.id !== 'engine_core_division' && (
                            <button
                              className="btn"
                              style={{ padding: '3px 6px' }}
                              onClick={() =>
                                persistPack({
                                  ...editingPack,
                                  blocks: editingPack.blocks.filter(b => b.id !== blk.id),
                                })
                              }
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {isEditing && (
                      <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 120px 130px', gap: 8 }}>
                          <input
                            className="input"
                            value={blk.name}
                            onChange={e => {
                              const nextBlocks = editingPack.blocks.map(b =>
                                b.id === blk.id ? { ...b, name: e.target.value } : b,
                              );
                              setEditingPack({ ...editingPack, blocks: nextBlocks });
                            }}
                            onBlur={() => persistPack(editingPack)}
                          />
                          <select
                            className="select"
                            value={blk.placement === 'after_history' ? 'after_history' : 'before_history'}
                            onChange={e => {
                              const nextBlocks = editingPack.blocks.map(b =>
                                b.id === blk.id ? { ...b, placement: e.target.value as any } : b,
                              );
                              persistPack({ ...editingPack, blocks: nextBlocks });
                            }}
                          >
                            <option value="before_history">历史前</option>
                            <option value="after_history">历史后(思维链)</option>
                          </select>
                          <select
                            className="select"
                            value={blk.role}
                            onChange={e => {
                              const nextBlocks = editingPack.blocks.map(b =>
                                b.id === blk.id ? { ...b, role: e.target.value as any } : b,
                              );
                              persistPack({ ...editingPack, blocks: nextBlocks });
                            }}
                          >
                            <option value="system">system</option>
                            <option value="user">user</option>
                            <option value="assistant">assistant</option>
                          </select>
                        </div>
                        <textarea
                          className="textarea"
                          rows={7}
                          value={blk.content}
                          onChange={e => {
                            const nextBlocks = editingPack.blocks.map(b =>
                              b.id === blk.id ? { ...b, content: e.target.value } : b,
                            );
                            setEditingPack({ ...editingPack, blocks: nextBlocks });
                          }}
                          onBlur={() => persistPack(editingPack)}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== 3. SAVES & INDEPENDENT USER PERSONAS ==================== */}
        {subTab === 'saves' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Independent Game Saves */}
            <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                <strong>💾 本地游戏存档 (data/saves)</strong>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <input
                    ref={saveImportRef}
                    type="file"
                    accept=".json"
                    style={{ display: 'none' }}
                    onChange={async e => {
                      const inputEl = e.currentTarget;
                      const f = inputEl.files?.[0];
                      try {
                        if (f) await handleImportSaveFile(f);
                      } finally {
                        inputEl.value = '';
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '5px 9px', fontSize: 12 }}
                    title="从导出的 JSON 文件导入恢复存档"
                    onClick={() => saveImportRef.current?.click()}
                  >
                    <Upload size={13} /> 导入 JSON
                  </button>
                  <button className="btn btn-primary" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => setTab('opening')}>
                    <PlusCircle size={13} /> 自定义开局建新档
                  </button>
                </div>
              </div>
              {saves.length === 0 && (
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: 12 }}>
                  暂无存档，请点击右上角「自定义开局」创建你的专属旅途，或导入 JSON 备份档！
                </div>
              )}
              {saves.map(s => (
                <div
                  key={s.id}
                  className="card"
                  style={{
                    padding: 10,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    flexWrap: 'wrap',
                    borderColor: currentSave?.id === s.id ? 'var(--accent)' : undefined,
                  }}
                >
                  <div style={{ flex: 1, minWidth: 160 }}>
                    {renamingSaveId === s.id ? (
                      <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                        <input
                          className="input"
                          style={{ padding: '3px 7px', fontSize: 12.5 }}
                          value={renameSaveDraft}
                          autoFocus
                          onChange={e => setRenameSaveDraft(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') void handleCommitRenameSave(s.id);
                            else if (e.key === 'Escape') setRenamingSaveId(null);
                          }}
                        />
                        <button type="button" className="btn btn-primary" style={{ padding: '3px 8px', fontSize: 11 }} onClick={() => handleCommitRenameSave(s.id)}>
                          保存
                        </button>
                        <button type="button" className="btn" style={{ padding: '3px 7px', fontSize: 11 }} onClick={() => setRenamingSaveId(null)}>
                          取消
                        </button>
                      </div>
                    ) : (
                      <div style={{ fontWeight: 800, fontSize: 13.5 }}>
                        {s.name} {currentSave?.id === s.id ? '（当前）' : ''}
                      </div>
                    )}
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      {s.trainerName} · {s.location} · 队伍 {s.partyCount} 只
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    {currentSave?.id !== s.id && (
                      <button className="btn btn-primary" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={() => { sfx.play('confirm'); loadSave(s.id); }}>
                        切换
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '4px 7px' }}
                      title="重命名存档"
                      onClick={() => {
                        setRenamingSaveId(s.id);
                        setRenameSaveDraft(s.name);
                      }}
                    >
                      <Edit3 size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '4px 7px' }}
                      title="复制一份分支备份存档"
                      onClick={() => handleDuplicateSave(s.id)}
                    >
                      <Copy size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '4px 7px' }}
                      title="导出为 JSON 备份"
                      onClick={() => handleExportSave(s.id)}
                    >
                      <Download size={13} />
                    </button>
                    <button className="btn" style={{ padding: '4px 7px', color: 'var(--danger)' }} title="删除存档" onClick={() => handleDeleteSave(s.id)}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Storage Health Inspection & Auto-Backup Restoration */}
            <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                <div>
                  <strong style={{ fontSize: 13 }}>🛡️ 存档健康体检 &amp; 自动防丢备份恢复</strong>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    {diagSummary
                      ? `正常存档 ${diagSummary.storageHealth.healthyCount} 份 · 异常损坏 ${diagSummary.storageHealth.corruptedFiles.length} 份 · 自动防丢备份 ${diagSummary.backups.length} 份`
                      : '正在检测本地存档存储健康度…'}
                  </div>
                </div>
                <button type="button" className="btn" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={() => void loadDiagnostics()}>
                  <RefreshCw size={12} /> 重新扫描
                </button>
              </div>
              {diagSummary && diagSummary.storageHealth.corruptedFiles.length > 0 && (
                <div style={{ padding: '8px 10px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--danger)', background: 'rgba(239,68,68,0.08)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <strong style={{ fontSize: 12, color: 'var(--danger)' }}>⚠️ 检测到以下损坏的存档 JSON（已自动隔离，不影响其他存档）：</strong>
                  {diagSummary.storageHealth.corruptedFiles.map(cf => (
                    <div key={cf.fileName} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 11.5 }}>
                      <span><code>{cf.fileName}</code> ({cf.sizeBytes}B) — {cf.error}</span>
                      <a className="btn" style={{ padding: '3px 8px', fontSize: 11 }} href={api.getCorruptedSaveRawUrl(cf.fileName)} download={cf.fileName}>
                        <Download size={11} /> 抢救下载原文件
                      </a>
                    </div>
                  ))}
                </div>
              )}
              {diagSummary && diagSummary.backups.length > 0 && (
                <details>
                  <summary style={{ cursor: 'pointer', fontSize: 12, fontWeight: 700, color: 'var(--accent)' }}>
                    查看可恢复的自动防丢备份（{diagSummary.backups.length} 份）
                  </summary>
                  <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 200, overflowY: 'auto' }}>
                    {diagSummary.backups.slice(0, 12).map(bk => (
                      <div
                        key={bk.fileName}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                          flexWrap: 'wrap',
                          padding: '6px 9px',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--bg-subtle)',
                          fontSize: 11.5,
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700 }}>{bk.fileName}</div>
                          <div style={{ color: 'var(--text-muted)' }}>
                            {(bk.sizeBytes / 1024).toFixed(1)} KB · {new Date(bk.mtime).toLocaleString()}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-gold"
                          style={{ padding: '3px 9px', fontSize: 11 }}
                          onClick={async () => {
                            try {
                              const res = await api.restoreSaveBackup(bk.fileName);
                              await refreshSaves();
                              setCurrentSave(res.save);
                              showToast(`已成功从备份恢复存档「${res.save.name}」！`);
                            } catch (err: any) {
                              showToast(`恢复备份失败：${err?.message || err}`);
                            }
                          }}
                        >
                          ♻️ 恢复此备份
                        </button>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </div>

            {/* Hidden / Collapsible Developer & Cheat Mode Drawer at bottom of Saves tab */}
            <details style={{ marginTop: 4, opacity: 0.85 }}>
              <summary style={{ cursor: 'pointer', fontSize: 12, color: 'var(--text-muted)', userSelect: 'none' }}>
                🔧 高级调试选项（作弊模式：{config.cheatMode ? '已开启' : '关闭'}）
              </summary>
              <div className="card" style={{ marginTop: 8, padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', flex: 1, minWidth: 220 }}>
                  <strong style={{ color: 'var(--gold)' }}>作弊模式</strong>：开启后将解锁「作弊器」（宝可梦全数据修改器、训练家修改器、凌驾世界观的规则修改器）与「图鉴直接将任意宝可梦编入队伍」。默认关闭以保持原汁原味冒险体验。
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  {config.cheatMode && currentSave && (
                    <button
                      type="button"
                      className="btn btn-gold"
                      style={{ padding: '5px 11px', fontSize: 12 }}
                      onClick={() => setCheatModalOpen(true)}
                    >
                      <Wrench size={13} /> 打开作弊器
                    </button>
                  )}
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 800, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(config.cheatMode)}
                      onChange={async e => {
                        await updateConfig({ cheatMode: e.target.checked });
                        showToast(e.target.checked ? '已开启作弊模式（作弊器与图鉴加队已解锁）' : '已关闭作弊模式，恢复正常冒险体验');
                      }}
                    />
                    启用作弊模式
                  </label>
                </div>
              </div>
            </details>
          </div>
        )}

        {subTab === 'personas' && (() => {
          const editingPersona = personas.find(p => p.id === selectedPersonaId) || personas[0] || null;
          const boundPersonaId = currentSave?.personaId || activePersonaId;
          return (
            <div className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 11 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <strong>👤 独立 User 档案库（User Persona）</strong>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    与游戏存档完全独立，可新建多份角色人设并随时切换，每轮自动注入 <code>&lt;user_persona&gt;</code>。
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: '5px 10px', fontSize: 12 }}
                  onClick={async () => {
                    const created = await api.createPersona({
                      name: `玩家档案 ${personas.length + 1}`,
                      gender: '男',
                      description: '',
                    });
                    await refreshPersonas();
                    setSelectedPersonaId(created.persona.id);
                    showToast(`已新建独立 User 档「${created.persona.name}」！`);
                  }}
                >
                  <Plus size={13} /> 新建 User 档
                </button>
              </div>

              {/* Persona Switcher Chips */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {personas.map(p => {
                  const isEditing = editingPersona?.id === p.id;
                  const isGlobalActive = activePersonaId === p.id;
                  const isCurrentSaveBound = Boolean(currentSave && boundPersonaId === p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`btn ${isEditing ? 'btn-primary' : ''}`}
                      style={{ padding: '4px 10px', fontSize: 12 }}
                      onClick={() => setSelectedPersonaId(p.id)}
                    >
                      {p.name}
                      {isGlobalActive && <span style={{ marginLeft: 4, fontSize: 10, opacity: 0.85 }}>★默认</span>}
                      {isCurrentSaveBound && <span style={{ marginLeft: 4, fontSize: 10, opacity: 0.85 }}>●当前档</span>}
                    </button>
                  );
                })}
              </div>

              {editingPersona && (
                <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 9 }}>
                  <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: 8 }}>
                    <div>
                      <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>User 档名称 / 主角名</label>
                      <input
                        className="input"
                        key={editingPersona.id + '_name'}
                        defaultValue={editingPersona.name}
                        onBlur={async e => {
                          const val = e.target.value.trim();
                          if (!val || val === editingPersona.name) return;
                          await api.updatePersona(editingPersona.id, { name: val });
                          await refreshPersonas();
                          showToast('User 档名称已保存');
                        }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>性别</label>
                      <select
                        className="select"
                        key={editingPersona.id + '_gender'}
                        defaultValue={editingPersona.gender || '男'}
                        onChange={async e => {
                          await api.updatePersona(editingPersona.id, { gender: e.target.value });
                          await refreshPersonas();
                          showToast('User 档性别已更新');
                        }}
                      >
                        <option value="男">男</option>
                        <option value="女">女</option>
                        <option value="其他">其他</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 3 }}>
                      玩家详细信息（外貌 / 性格 / 背景 / 服装 / 口癖，失焦自动保存）
                    </label>
                    <textarea
                      className="textarea"
                      rows={6}
                      key={editingPersona.id + '_desc'}
                      defaultValue={editingPersona.description || ''}
                      onBlur={async e => {
                        if (e.target.value === (editingPersona.description || '')) return;
                        await api.updatePersona(editingPersona.id, { description: e.target.value });
                        await refreshPersonas();
                        showToast(`User 档「${editingPersona.name}」已保存！`);
                      }}
                      placeholder="自由描述你的主角外貌、性格、身世、口癖、随身习惯……"
                    />
                  </div>

                  {/* Protagonist Dialogue Avatar + Fixed Visual Anchor for Consistent NAI Illustrations */}
                  <div style={{ padding: 10, borderRadius: 'var(--radius-sm)', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      {editingPersona.avatarDataUrl ? (
                        <img
                          src={editingPersona.avatarDataUrl}
                          alt={editingPersona.name}
                          style={{ width: 46, height: 46, borderRadius: 10, objectFit: 'cover', border: '2px solid var(--accent)' }}
                        />
                      ) : (
                        <div style={{ width: 46, height: 46, borderRadius: 10, border: '1px dashed var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>
                          🧢
                        </div>
                      )}
                      <input
                        ref={personaAvatarInputRef}
                        type="file"
                        accept="image/*"
                        style={{ display: 'none' }}
                        onChange={async e => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          try {
                            const dataUrl = await compressAvatarImageFile(file, 256);
                            await api.updatePersona(editingPersona.id, { avatarDataUrl: dataUrl });
                            await refreshPersonas();
                            showToast('主角对话头像已更新！');
                          } catch (err: any) {
                            showToast(`上传失败：${err?.message || err}`);
                          }
                        }}
                      />
                      <button type="button" className="btn" style={{ padding: '4px 10px', fontSize: 11.5 }} onClick={() => personaAvatarInputRef.current?.click()}>
                        <ImageIcon size={12} /> 上传主角头像（用于对话卡片）
                      </button>
                      {editingPersona.avatarDataUrl && (
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '4px 8px', fontSize: 11, color: 'var(--danger)' }}
                          onClick={async () => {
                            await api.updatePersona(editingPersona.id, { avatarDataUrl: '' });
                            await refreshPersonas();
                            showToast('已清除主角自定义头像');
                          }}
                        >
                          移除头像
                        </button>
                      )}
                    </div>

                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 4 }}>
                        <label style={{ fontSize: 11.5, fontWeight: 700 }}>
                          🎨 固定视觉外观锚点（英文 Danbooru Tag，锁定 NAI 剧情插图长相）
                        </label>
                        <button
                          type="button"
                          className="btn btn-gold"
                          style={{ padding: '3px 9px', fontSize: 11 }}
                          disabled={compressingPersona || !(editingPersona.description || '').trim()}
                          onClick={async () => {
                            setCompressingPersona(true);
                            try {
                              const res = await api.compressAppearance({
                                name: editingPersona.name,
                                gender: editingPersona.gender,
                                description: editingPersona.description || '',
                                outfit: currentSave?.state?.trainer?.outfit,
                              });
                              await api.updatePersona(editingPersona.id, { visualAnchor: res.visualAnchor });
                              await refreshPersonas();
                              showToast('已由 AI 提炼并保存主角视觉锚点！');
                            } catch (err: any) {
                              showToast(`视觉锚点提炼失败：${err?.message || err}`);
                            } finally {
                              setCompressingPersona(false);
                            }
                          }}
                        >
                          <Sparkles size={11} /> {compressingPersona ? '提炼中...' : 'AI 一键提炼外观标签'}
                        </button>
                      </div>
                      <input
                        className="input"
                        key={editingPersona.id + '_anchor_' + (editingPersona.visualAnchor || '')}
                        defaultValue={editingPersona.visualAnchor || ''}
                        onBlur={async e => {
                          const val = e.target.value.trim();
                          if (val === (editingPersona.visualAnchor || '')) return;
                          await api.updatePersona(editingPersona.id, { visualAnchor: val });
                          await refreshPersonas();
                          showToast('主角视觉锚点已保存！');
                        }}
                        placeholder="例：1boy, messy black hair, amber eyes, red trainer cap, navy jacket, fingerless gloves"
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {activePersonaId !== editingPersona.id && (
                        <button
                          type="button"
                          className="btn btn-gold"
                          style={{ padding: '4px 10px', fontSize: 11.5 }}
                          onClick={async () => {
                            await api.setActivePersona(editingPersona.id);
                            await refreshPersonas();
                            showToast(`已将「${editingPersona.name}」设为全局默认 User 档！`);
                          }}
                        >
                          ★ 设为全局默认
                        </button>
                      )}
                      {currentSave && boundPersonaId !== editingPersona.id && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ padding: '4px 10px', fontSize: 11.5 }}
                          onClick={async () => {
                            const res = await api.bindSavePersona(currentSave.id, editingPersona.id);
                            setCurrentSave(res.save);
                            showToast(`已将当前存档切换使用 User 档「${editingPersona.name}」！`);
                          }}
                        >
                          切换到当前存档使用
                        </button>
                      )}
                    </div>
                    {personas.length > 1 && (
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '4px 8px', fontSize: 11.5, color: 'var(--danger)' }}
                        onClick={async () => {
                          await api.deletePersona(editingPersona.id);
                          await refreshPersonas();
                          showToast(`已删除 User 档「${editingPersona.name}」`);
                        }}
                      >
                        <Trash2 size={12} /> 删除此档
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Global Custom NPC / Character Avatar Library */}
              <div className="card" style={{ padding: 13, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <strong style={{ fontSize: 13.5 }}>🖼️ 自定义 NPC / 角色头像库（全局持久化 · 双端同步）</strong>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                    可为任意 NPC（如乔伊小姐、竹兰、大吾、菜种）、原创路人或宝可梦昵称上传自定义头像，自动压缩保存并在剧情对话卡片与人际通讯录中全局生效；在剧情中直接点击任意对话头像也能一键更换。
                  </div>
                </div>

                <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, alignItems: 'center' }}>
                  <input
                    className="input"
                    value={customAvatarNameInput}
                    onChange={e => setCustomAvatarNameInput(e.target.value)}
                    placeholder="输入 NPC / 角色 / 宝可梦名称（如：乔伊小姐、竹兰、沙奈朵）"
                  />
                  <input
                    ref={customNpcAvatarInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={async e => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      const cleanName = customAvatarNameInput.trim();
                      if (!cleanName) {
                        showToast('请先输入角色或 NPC 名称！');
                        return;
                      }
                      setCustomAvatarUploading(true);
                      try {
                        const dataUrl = await compressAvatarImageFile(file, 256);
                        await setCustomAvatar(cleanName, dataUrl);
                        setCustomAvatarNameInput('');
                        showToast(`已为「${cleanName}」保存自定义头像！`);
                      } catch (err: any) {
                        showToast(`头像上传失败：${err?.message || err}`);
                      } finally {
                        setCustomAvatarUploading(false);
                      }
                    }}
                  />
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '7px 10px', fontSize: 12, whiteSpace: 'nowrap' }}
                      disabled={!customAvatarNameInput.trim()}
                      onClick={() => setNpcAvatarEditorTarget(customAvatarNameInput.trim())}
                      title="打开手动拖拽与缩放调框器（支持官方立绘和自定义图）"
                    >
                      ✂️ 拖拽调框
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ padding: '7px 12px', fontSize: 12, whiteSpace: 'nowrap' }}
                      disabled={customAvatarUploading || !customAvatarNameInput.trim()}
                      onClick={() => customNpcAvatarInputRef.current?.click()}
                    >
                      <ImageIcon size={13} /> {customAvatarUploading ? '处理中...' : '上传新图'}
                    </button>
                  </div>
                </div>

                {currentSave && Object.keys(currentSave.state.relationships || {}).length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>快速填入当前存档 NPC：</span>
                    {Object.keys(currentSave.state.relationships).slice(0, 14).map(npc => (
                      <button
                        key={npc}
                        type="button"
                        className={`btn ${customAvatarNameInput.trim() === npc ? 'btn-gold' : ''}`}
                        style={{ padding: '2px 8px', fontSize: 11 }}
                        onClick={() => setCustomAvatarNameInput(npc)}
                      >
                        {customAvatars[npc] ? '🖼️ ' : ''}
                        {npc}
                      </button>
                    ))}
                  </div>
                )}

                {Object.keys(customAvatars || {}).length > 0 ? (
                  <div className="custom-avatar-grid">
                    {Object.entries(customAvatars).map(([name, url]) => (
                      <div key={name} className="custom-avatar-tile">
                        <img src={url} alt={name} className="custom-avatar-thumb" />
                        <div className="custom-avatar-name" title={name}>{name}</div>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button
                            type="button"
                            className="btn"
                            style={{ padding: '2px 6px', fontSize: 10.5 }}
                            onClick={() => setNpcAvatarEditorTarget(name)}
                          >
                            调框
                          </button>
                          <button
                            type="button"
                            className="btn"
                            style={{ padding: '2px 6px', fontSize: 10.5 }}
                            onClick={() => {
                              setCustomAvatarNameInput(name);
                              window.setTimeout(() => customNpcAvatarInputRef.current?.click(), 10);
                            }}
                          >
                            更换
                          </button>
                          <button
                            type="button"
                            className="btn"
                            style={{ padding: '2px 6px', fontSize: 10.5, color: 'var(--danger)' }}
                            onClick={async () => {
                              await deleteCustomAvatar(name);
                              showToast(`已移除「${name}」的自定义头像`);
                            }}
                          >
                            删除
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    暂未上传自定义 NPC 头像；输入角色名上传或直接在剧情对话卡片点击头像即可快速设置。
                  </div>
                )}
                {npcAvatarEditorTarget !== null && (
                  <NpcAvatarModal
                    initialName={npcAvatarEditorTarget}
                    speakerRegistry={buildSpeakerRegistry(
                      currentSave,
                      personas.find(p => p.id === (currentSave?.personaId || activePersonaId)) || null,
                      [],
                      customAvatars,
                    )}
                    knownNpcs={Object.keys(currentSave?.state?.relationships || {})}
                    isPixelSprite={config.spriteStyle === 'pixel'}
                    onClose={() => setNpcAvatarEditorTarget(null)}
                  />
                )}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Full Prompt Preview Modal */}
      {previewText !== null && (
        <div className="modal-backdrop" onClick={() => setPreviewText(null)}>
          <div className="modal-panel" style={{ width: 'min(900px, 94vw)' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong>👁️ 实际发送给 AI 的完整 System Prompt 预览（已剥离旧战斗计算）</strong>
              <button className="btn" style={{ padding: 5 }} onClick={() => setPreviewText(null)}>
                <X size={15} />
              </button>
            </div>
            <pre
              style={{
                margin: 0,
                fontFamily: 'var(--font-mono)',
                fontSize: 11.5,
                whiteSpace: 'pre-wrap',
                lineHeight: 1.65,
                maxHeight: '72vh',
                overflowY: 'auto',
              }}
            >
              {previewText}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
