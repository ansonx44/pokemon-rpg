import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Dices,
  Download,
  Edit3,
  Gamepad2,
  Moon,
  Palette,
  Sparkles,
  Sun,
  Box,
  RotateCw,
  Swords,
  Layers,
  Sliders,
  Save,
  Trash2,
  RotateCcw,
  Upload,
  Volume2,
  VolumeX,
  Music,
} from 'lucide-react';
import type {
  CustomUiColors,
  CustomUiConfig,
  CustomUiSavedSlot,
  TmRuleMode,
  UiFontPreset,
  UiStyleFamily,
  UiTheme,
} from '@shared/types';
import {
  DEFAULT_SPRITE_SCALE,
  DEFAULT_STORY_FONT_SIZE,
  GENERATION_META,
  MAX_SPRITE_SCALE,
  MAX_STORY_FONT_SIZE,
  MIN_SPRITE_SCALE,
  MIN_STORY_FONT_SIZE,
  POKEMON_UI_THEMES,
  UI_PATTERN_OPTIONS,
  UI_STYLE_FAMILY_OPTIONS,
  createDefaultCustomUi,
  getUiThemeDef,
  normalizeSpriteScale,
  normalizeStoryFontSize,
  resolveActiveUiAppearance,
  type PokemonUiThemeDef,
} from '@shared/ui-themes';
import { useAppStore } from '../store';
import { sfx } from '../utils/sfx';
import { PokemonSprite } from './PokemonSprite';

const PREVIEW_MONS = [
  { speciesId: 'pikachu', num: 25, label: '皮卡丘' },
  { speciesId: 'charizard', num: 6, label: '喷火龙' },
  { speciesId: 'gardevoir', num: 282, label: '沙奈朵' },
  { speciesId: 'miraidon', num: 1008, label: '密勒顿' },
];

const QUICK_ARCH_PRESETS: { id: UiTheme; label: string }[] = [
  { id: 'g1_green', label: 'G1 绿·L框' },
  { id: 'g3_ruby', label: 'G3 红宝石' },
  { id: 'g3_firered', label: 'G3 火红' },
  { id: 'g3_leafgreen', label: 'G3 叶绿' },
  { id: 'g4_diamond', label: 'G4 钻石' },
  { id: 'g4_platinum', label: 'G4 白金(实机)' },
  { id: 'g5_black', label: 'G5 黑' },
  { id: 'g5_black2', label: 'G5 黑2' },
  { id: 'g6_x', label: 'G6 X·椭圆' },
  { id: 'g6_omegaruby', label: 'G6 Ω红·粗框' },
  { id: 'g7_sun', label: 'G7 太阳' },
  { id: 'g7_ultramoon', label: 'G7 究极月·多边形' },
  { id: 'g8_sword', label: 'G8 剑·斜广播' },
  { id: 'g8_pla', label: 'G8 阿尔宙斯' },
  { id: 'g9_violet', label: 'G9 紫·浮空' },
];

const COLOR_FIELDS: { key: keyof CustomUiColors; label: string; varName: string }[] = [
  { key: 'accent', label: '主强调色', varName: '--accent' },
  { key: 'secondary', label: '辅助点缀色', varName: '--secondary' },
  { key: 'topbarBg', label: '顶栏底色', varName: '--topbar-bg' },
  { key: 'topbarInset', label: '顶栏下饰条', varName: '--topbar-inset' },
  { key: 'bgApp', label: '页面大背景', varName: '--bg-app' },
  { key: 'bgPanel', label: '面板/侧栏底色', varName: '--bg-panel-solid' },
  { key: 'bgCard', label: '卡片/气泡底色', varName: '--bg-card' },
  { key: 'borderStrong', label: '主边框色', varName: '--border-strong' },
  { key: 'frameInner', label: '内嵌细框色', varName: '--frame-inner' },
  { key: 'textPrimary', label: '正文文字色', varName: '--text-primary' },
];

function toPickerHex(raw: string | undefined, fallback = '#38bdf8'): string {
  if (!raw) return fallback;
  const m = raw.trim().match(/^#([0-9a-fA-F]{6})$/);
  if (m) return raw.trim();
  const m3 = raw.trim().match(/^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/);
  if (m3) return `#${m3[1]}${m3[1]}${m3[2]}${m3[2]}${m3[3]}${m3[3]}`;
  return fallback;
}

/** Authentic miniature preview grounded in real hardware screenshots */
const MiniThemeCardPreview: React.FC<{ def: PokemonUiThemeDef; isNight: boolean }> = ({ def, isNight }) => {
  const pal = isNight ? def.night : def.day;
  const fam = def.styleFamily;

  const isGb = fam === 'gb_rby';
  const isGbc = fam === 'gbc_gsc';
  const isRse = fam === 'gba_rse';
  const isFrlg = fam === 'gba_frlg';
  const isDp = fam === 'nds_dp';
  const isPt = fam === 'nds_pt';
  const isBw2 = fam === 'nds_bw2';
  const isXy = fam === '3ds_xy';
  const isOras = fam === '3ds_oras';
  const isSm = fam === '3ds_sm';
  const isUsum = fam === '3ds_usum';
  const isLgpe = fam === 'switch_lgpe';
  const isSwsh = fam === 'switch_swsh';
  const isPla = fam === 'switch_pla';
  const isSv = fam === 'switch_sv';

  const hudStyle: React.CSSProperties = {
    width: '100%',
    padding: '5px 7px',
    background: isSv ? pal.bgPanel : pal.bgCard,
    color: pal.textPrimary,
    position: 'relative',
  };

  if (isGb || isGbc) {
    hudStyle.background = pal.bgPanel;
    hudStyle.borderLeft = `4px solid ${pal.borderStrong}`;
    hudStyle.borderBottom = `4px solid ${pal.borderStrong}`;
    if (isGbc) hudStyle.boxShadow = '0 3px 0 #2563eb';
  } else if (isPt) {
    // 1:1 Platinum screenshot: dark olive-charcoal box + crisp inner silver line + brown angled base!
    hudStyle.background = '#3d423e';
    hudStyle.color = '#ffffff';
    hudStyle.border = '2px solid #181a18';
    hudStyle.borderBottom = '5px solid #6b523e';
    hudStyle.boxShadow = 'inset 0 0 0 1px #a8aba2';
    hudStyle.borderRadius = 2;
  } else if (isDp) {
    hudStyle.border = `2px solid ${pal.borderStrong}`;
    hudStyle.borderBottom = '5px solid #4b5563';
    hudStyle.borderRadius = '3px 9px 2px 2px';
  } else if (isFrlg) {
    hudStyle.borderTop = `3px solid ${pal.topbarInset}`;
    hudStyle.borderBottom = `3px solid ${pal.accent}`;
    hudStyle.borderLeft = `6px solid ${pal.accent}`;
    hudStyle.borderRight = `6px solid ${pal.topbarInset}`;
    hudStyle.borderRadius = 3;
  } else if (isRse) {
    hudStyle.border = `3px solid ${pal.accent}`;
    hudStyle.boxShadow = `inset 0 0 0 1.5px ${pal.borderStrong}`;
    hudStyle.borderRadius = '10px 3px 10px 2px';
  } else if (isBw2) {
    hudStyle.border = `2px solid ${pal.borderStrong}`;
    hudStyle.borderTop = `4px solid ${pal.accent}`;
    hudStyle.clipPath = 'polygon(9px 0, 100% 0, calc(100% - 9px) 100%, 0 100%)';
    hudStyle.padding = '5px 12px';
  } else if (isXy) {
    hudStyle.border = '2px solid #cbd5e1';
    hudStyle.borderRadius = 999;
    hudStyle.padding = '5px 10px';
    hudStyle.backgroundImage = 'linear-gradient(180deg, rgba(255,255,255,0.35) 0%, transparent 50%)';
  } else if (isOras) {
    hudStyle.border = '2.5px solid #14181f';
    hudStyle.boxShadow = 'inset 0 0 0 1.5px rgba(255,255,255,0.7)';
    hudStyle.borderRadius = 10;
  } else if (isSm) {
    hudStyle.border = `2.5px solid ${pal.borderStrong}`;
    hudStyle.borderRadius = '12px 3px 12px 3px';
    hudStyle.boxShadow = `3px 3px 0 ${pal.borderStrong}`;
  } else if (isUsum) {
    hudStyle.border = `2px solid ${pal.borderStrong}`;
    hudStyle.clipPath = 'polygon(8px 0, calc(100% - 8px) 0, 100% 50%, calc(100% - 8px) 100%, 8px 100%, 0 50%)';
    hudStyle.padding = '5px 12px';
  } else if (isLgpe) {
    hudStyle.border = `1.5px solid ${isNight ? 'rgba(255,255,255,0.2)' : '#ffffff'}`;
    hudStyle.backgroundImage = `linear-gradient(90deg, transparent 52%, ${pal.tagBg} 100%)`;
    hudStyle.borderRadius = 14;
  } else if (isSwsh) {
    hudStyle.clipPath = 'polygon(12px 0, 100% 0, 100% 100%, 0 100%)';
    hudStyle.borderRight = `3px solid ${pal.accent}`;
    hudStyle.padding = '5px 8px 5px 16px';
  } else if (isPla) {
    hudStyle.background = 'rgba(18, 28, 38, 0.86)';
    hudStyle.color = '#f6f1e4';
    hudStyle.border = `1.5px solid ${pal.gold}`;
    hudStyle.borderRadius = '16px 16px 4px 4px';
  } else if (isSv) {
    hudStyle.border = 'none';
    hudStyle.borderBottom = `2px solid ${pal.accent}`;
    hudStyle.borderRadius = 6;
  } else {
    hudStyle.border = `2px solid ${pal.borderStrong}`;
    hudStyle.boxShadow = `inset 0 0 0 1px ${pal.frameInner}`;
    hudStyle.borderRadius = 8;
  }

  return (
    <div
      className="ui-mini-preview"
      style={{
        background: pal.bgApp,
        borderColor: pal.borderStrong,
        borderRadius: isGb || isGbc || isBw2 || isUsum ? 0 : isLgpe ? 14 : 9,
      }}
    >
      <div
        className="ui-mini-bar"
        style={{
          background: pal.topbarBg,
          color: pal.topbarText,
          borderBottom: `3px solid ${pal.topbarInset}`,
        }}
      >
        <span
          className="ui-mini-ball"
          style={{
            background: `linear-gradient(180deg, ${pal.pokeballTop} 0%, ${pal.pokeballTop} 46%, #111 46%, #111 54%, #fff 54%, #fff 100%)`,
            borderRadius: isGb || isGbc || isFrlg ? 0 : '50%',
          }}
        />
        <span style={{ fontSize: 10, fontWeight: 900, fontFamily: isPla ? 'serif' : undefined }}>
          {def.shortCn} · {isNight ? '夜' : '昼'}
        </span>
        <span
          style={{
            marginLeft: 'auto',
            fontSize: 8.5,
            padding: '1px 5px',
            background: pal.navActiveBg,
            color: pal.navActiveText,
            borderRadius: isXy || isLgpe ? 999 : isGb || isGbc ? 0 : 3,
            fontWeight: 800,
          }}
        >
          {def.era.toUpperCase()}
        </span>
      </div>

      <div className="ui-mini-body">
        <div style={hudStyle}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
            <span
              style={{
                fontSize: 9.5,
                fontWeight: 800,
                color: isPt || isPla ? '#ffffff' : pal.textPrimary,
                fontFamily: isPla ? 'serif' : undefined,
              }}
            >
              {isGb || isFrlg ? '▶ ' : isSv ? '◆ ' : ''}
              {def.styleFamilyLabel}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 4, marginTop: 5 }}>
            <span
              style={{
                flex: 1,
                height: isSv || isXy || isPla ? 4 : isSm ? 7 : 5,
                borderRadius: isGb || isGbc || isPt || isBw2 || isUsum ? 0 : 99,
                background: isGb
                  ? `repeating-linear-gradient(90deg, ${pal.textPrimary} 0 4px, transparent 4px 6px)`
                  : isPt
                    ? '#4ade80'
                    : pal.accent,
              }}
            />
            <span
              style={{
                width: 20,
                height: isSv || isXy || isPla ? 4 : isSm ? 7 : 5,
                borderRadius: isGb || isGbc || isPt || isBw2 || isUsum ? 0 : 99,
                background: pal.secondary,
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export const UiSettingsView: React.FC = () => {
  const {
    config,
    currentSave,
    updateConfig,
    setTheme,
    setThemeMode,
    setSpriteStyle,
    setSpriteScale,
    setStoryFontSize,
    setBgmPlayerEnabled,
    setLanguage,
    setCustomUi,
    saveCustomUiSlots,
    showToast,
  } = useAppStore();

  const [subTab, setSubTab] = useState<'presets' | 'custom'>(() =>
    config.customUi?.enabled ? 'custom' : 'presets',
  );
  const [selectedGen, setSelectedGen] = useState<number>(0);
  const [previewShiny, setPreviewShiny] = useState(false);
  const [previewBack, setPreviewBack] = useState(false);
  const [slotNameInput, setSlotNameInput] = useState('');
  const [renamingSlotId, setRenamingSlotId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [sfxEnabled, setSfxEnabled] = useState(() => sfx.isEnabled());
  const importUiInputRef = useRef<HTMLInputElement | null>(null);

  const ui = useMemo(
    () =>
      resolveActiveUiAppearance({
        theme: config.theme,
        themeMode: config.themeMode,
        customUi: config.customUi,
      }),
    [config.theme, config.themeMode, config.customUi],
  );
  const activeDef = ui.themeDef;
  const isNight = config.themeMode === 'night';
  const usePixelSprite = config.spriteStyle === 'pixel';
  const spriteScale = normalizeSpriteScale(config.spriteScale);
  const storyFontSize = normalizeStoryFontSize(config.storyFontSize);
  const storyLineHeight = storyFontSize >= 18 ? 1.85 : 1.8;
  const bgmPlayerEnabled = config.bgmPlayerEnabled !== false;
  const isTraditional = config.language === 'zh-TW';

  const currentCustom: CustomUiConfig = useMemo(
    () => config.customUi || createDefaultCustomUi(config.theme),
    [config.customUi, config.theme],
  );

  const savedSlots: CustomUiSavedSlot[] = config.customUiSlots || [];

  const visibleGens = useMemo(() => {
    return selectedGen === 0
      ? GENERATION_META
      : GENERATION_META.filter(g => g.gen === selectedGen);
  }, [selectedGen]);

  const handleSelectTheme = async (def: PokemonUiThemeDef) => {
    await setTheme(def.id);
    showToast(`🎨 已切换【${def.nameCn} · ${def.styleFamilyLabel}（${isNight ? '夜间' : '日间'}）】`);
  };

  const handleRandomTheme = async () => {
    const others = POKEMON_UI_THEMES.filter(t => t.id !== config.theme);
    const pick = others[Math.floor(Math.random() * others.length)] || POKEMON_UI_THEMES[0];
    await handleSelectTheme(pick);
  };

  const patchCustom = async (patch: Partial<CustomUiConfig>) => {
    const next: CustomUiConfig = {
      ...currentCustom,
      ...patch,
      enabled: true,
      colors: { ...(currentCustom.colors || {}), ...(patch.colors || {}) },
    };
    await setCustomUi(next);
  };

  const handleLoadBaseIntoCustom = async (baseId: UiTheme) => {
    const fresh = createDefaultCustomUi(baseId);
    await setCustomUi({ ...fresh, enabled: true });
    const d = getUiThemeDef(baseId);
    showToast(`🛠️ 已载入【${d.nameCn}】为自定义 UI 初始配方，现在可逐部件自由替换与调色！`);
  };

  const handleUpdateCustomColor = async (key: keyof CustomUiColors, value: string | undefined) => {
    const nextColors: CustomUiColors = { ...(currentCustom.colors || {}) };
    if (!value) delete nextColors[key];
    else nextColors[key] = value;
    await setCustomUi({
      ...currentCustom,
      enabled: true,
      colors: nextColors,
    });
  };

  const handleClearAllCustomColors = async () => {
    await setCustomUi({
      ...currentCustom,
      enabled: true,
      colors: {},
    });
    showToast('已清除全部自定义颜色，恢复基底版本的日/夜原色');
  };

  const handleSaveSlot = async () => {
    const name = slotNameInput.trim() || `我的混搭方案 #${savedSlots.length + 1}`;
    const slot: CustomUiSavedSlot = {
      id: `ui_slot_${Date.now()}`,
      name,
      config: { ...currentCustom, enabled: true },
      updatedAt: new Date().toISOString(),
    };
    await saveCustomUiSlots([slot, ...savedSlots]);
    setSlotNameInput('');
    showToast(`💾 已保存自定义 UI 方案「${name}」`);
  };

  const handleLoadSlot = async (slot: CustomUiSavedSlot) => {
    await setCustomUi({ ...slot.config, enabled: true });
    showToast(`✨ 已应用方案「${slot.name}」`);
  };

  const handleDeleteSlot = async (id: string) => {
    await saveCustomUiSlots(savedSlots.filter(s => s.id !== id));
    showToast('已删除该自定义方案');
  };

  const handleRenameSlot = async (id: string) => {
    const trimmed = renameText.trim();
    if (!trimmed) {
      setRenamingSlotId(null);
      return;
    }
    const next = savedSlots.map(s =>
      s.id === id ? { ...s, name: trimmed, updatedAt: new Date().toISOString() } : s,
    );
    await saveCustomUiSlots(next);
    setRenamingSlotId(null);
    setRenameText('');
    showToast(`✏️ 已重命名方案为「${trimmed}」`);
  };

  const handleOverwriteSlot = async (slot: CustomUiSavedSlot) => {
    const next = savedSlots.map(s =>
      s.id === slot.id
        ? { ...s, config: { ...currentCustom, enabled: true }, updatedAt: new Date().toISOString() }
        : s,
    );
    await saveCustomUiSlots(next);
    showToast(`🔄 已将当前 UI 外观配置覆盖更新至「${slot.name}」`);
  };

  const handleExportUiSlots = (slotsToExport: CustomUiSavedSlot[], fileLabel: string) => {
    const payload = {
      type: 'pokemon_rpg_custom_ui_schemes',
      version: 1,
      exportedAt: new Date().toISOString(),
      slots: slotsToExport,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileLabel}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`📤 已导出 UI 方案文件 ${fileLabel}.json`);
  };

  const handleImportUiSlotsFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const rawList: any[] = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.slots)
          ? parsed.slots
          : parsed?.config
            ? [parsed]
            : parsed?.baseTheme
              ? [{ name: file.name.replace(/\.json$/i, ''), config: parsed }]
              : [];
      const imported: CustomUiSavedSlot[] = rawList
        .filter(it => it && typeof it === 'object' && it.config && typeof it.config === 'object')
        .map((it, idx) => ({
          id: `ui_slot_${Date.now()}_${idx}`,
          name: String(it.name || `导入方案 #${idx + 1}`).slice(0, 48),
          config: { ...createDefaultCustomUi(it.config.baseTheme || config.theme), ...it.config, enabled: true },
          updatedAt: new Date().toISOString(),
        }));
      if (imported.length === 0) {
        showToast('⚠️ 未识别到有效的自定义 UI 方案 JSON 格式');
        return;
      }
      await saveCustomUiSlots([...imported, ...savedSlots]);
      await setCustomUi({ ...imported[0].config, enabled: true });
      showToast(`📥 成功导入并应用 ${imported.length} 套自定义 UI 方案！`);
    } catch {
      showToast('⚠️ 导入失败：JSON 文件解析错误');
    }
  };

  return (
    <div className="ui-settings-page">
      {/* Top Control & Real-Time Architecture Sandbox */}
      <div className="ui-hero-grid">
        {/* Left: Active Theme + Day/Night + Independent Sprite Switch */}
        <div className="card ui-control-card">
          <div className="ui-control-head">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                <Palette size={17} color="var(--accent)" />
                <strong style={{ fontSize: 16 }}>UI 外观中心（实机考据 × 模块化自定义）</strong>
                <span className="tag-badge">
                  {ui.isCustom ? '🛠️ 自定义混搭模式' : `Gen ${activeDef.gen} · ${activeDef.styleFamilyLabel}`}
                </span>
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                当前基底：<strong style={{ color: 'var(--text-primary)' }}>{activeDef.nameCn}</strong> · {isNight ? '🌙 夜间风格' : '☀️ 日间风格'} · 图标：{usePixelSprite ? '👾 复古像素' : '🧊 3D 动图'} · 大小：{spriteScale}% · 字号：{storyFontSize}px · 音乐盒：{bgmPlayerEnabled ? '开' : '关'}
              </div>
            </div>
            <button type="button" className="btn" style={{ padding: '5px 10px', fontSize: 12 }} onClick={handleRandomTheme}>
              <Dices size={14} /> 随机版本
            </button>
          </div>

          <div className="ui-signature-banner">
            <Layers size={15} color="var(--gold)" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              {ui.isCustom ? (
                <>
                  <strong>当前自定义混搭组合：</strong>
                  顶栏 <code>{ui.topbarFamily}</code> · 对话窗 <code>{ui.cardFamily}</code> · 战斗HUD <code>{ui.hudFamily}</code> · 血条 <code>{ui.hpBarFamily}</code> · 按键 <code>{ui.buttonFamily}</code>
                </>
              ) : (
                <>
                  <strong>实机截图架构特征（{activeDef.styleFamilyLabel}）：</strong>
                  {activeDef.architectureNote}
                </>
              )}
            </div>
          </div>

          {/* Language Mode Toggle (Simplified / Traditional Chinese) */}
          <div className="ui-toggle-group" style={{ marginBottom: 10 }}>
            <div className="ui-toggle-label">界面与 AI 剧情语言（离线简繁转换 + 术语校对）</div>
            <div className="ui-seg-row" data-no-tconv="1">
              <button
                type="button"
                className={`btn ${!isTraditional ? 'btn-primary' : ''}`}
                style={{ flex: 1, padding: '7px 10px', fontSize: 12.5 }}
                onClick={async () => {
                  sfx.play('click');
                  await setLanguage('zh-CN');
                  showToast('已切换为简体中文模式');
                }}
              >
                简体中文
              </button>
              <button
                type="button"
                className={`btn ${isTraditional ? 'btn-primary' : ''}`}
                style={{ flex: 1, padding: '7px 10px', fontSize: 12.5 }}
                onClick={async () => {
                  sfx.play('click');
                  await setLanguage('zh-TW');
                  showToast('已切換為繁體中文模式（AI 劇情與論壇亦將以繁體輸出）');
                }}
              >
                繁體中文
              </button>
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
              开启繁体后，全界面、图鉴、战斗、小手机即时转为繁体中文，并通知 AI 使用繁体中文撰写剧情与论坛内容。
            </div>
          </div>

          {/* Two decoupled control rows: Day/Night + Sprite Style */}
          <div className="ui-toggle-grid">
            <div className="ui-toggle-group">
              <div className="ui-toggle-label">昼夜风格（38 款全版本 & 自定义方案均适配）</div>
              <div className="ui-seg-row">
                <button
                  type="button"
                  className={`btn ${!isNight ? 'btn-primary' : ''}`}
                  style={{ flex: 1, padding: '7px 10px', fontSize: 12.5 }}
                  onClick={() => setThemeMode('day')}
                >
                  <Sun size={15} /> 日间明亮
                </button>
                <button
                  type="button"
                  className={`btn ${isNight ? 'btn-primary' : ''}`}
                  style={{ flex: 1, padding: '7px 10px', fontSize: 12.5 }}
                  onClick={() => setThemeMode('night')}
                >
                  <Moon size={15} /> 夜间护眼
                </button>
              </div>
            </div>

            <div className="ui-toggle-group">
              <div className="ui-toggle-label">宝可梦图标风格（与 UI 主题完全脱钩）</div>
              <div className="ui-seg-row">
                <button
                  type="button"
                  className={`btn ${usePixelSprite ? 'btn-primary' : ''}`}
                  style={{ flex: 1, padding: '7px 10px', fontSize: 12.5 }}
                  onClick={() => setSpriteStyle('pixel')}
                >
                  <Gamepad2 size={15} /> 像素点阵
                </button>
                <button
                  type="button"
                  className={`btn ${!usePixelSprite ? 'btn-primary' : ''}`}
                  style={{ flex: 1, padding: '7px 10px', fontSize: 12.5 }}
                  onClick={() => setSpriteStyle('3d')}
                >
                  <Box size={15} /> 3D 动图
                </button>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                💡 手机端建议选「像素点阵」并按需关闭音乐盒，可明显降低发热与耗电。
              </div>
            </div>
          </div>

          {/* Pokemon Sprite Size Control (decoupled from theme) */}
          <div className="ui-sprite-preview-box" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--text-secondary)' }}>
                  宝可梦框内显示缩放（固定头像外框，自动裁边放大精灵主体）
                </span>
                <span className="tag-badge" style={{ fontSize: 11, padding: '1px 7px' }}>
                  {spriteScale}%
                </span>
              </div>
              <button
                type="button"
                className={`btn ${spriteScale !== DEFAULT_SPRITE_SCALE ? 'btn-gold' : ''}`}
                style={{ padding: '2px 8px', fontSize: 11 }}
                disabled={spriteScale === DEFAULT_SPRITE_SCALE}
                onClick={() => {
                  sfx.play('click');
                  void setSpriteScale(DEFAULT_SPRITE_SCALE);
                }}
              >
                <RotateCcw size={11} /> 恢复默认
              </button>
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              💡 引擎已自动扫描去除小型宝可梦透明留白；如需针对某只特定宝可梦单独调倍率与位置，可在「图鉴详情」或「队伍详情」点 <strong>🔍 调整显示范围</strong>。
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[
                { label: '精致', scale: 80 },
                { label: '默认', scale: 100 },
                { label: '放大', scale: 120 },
                { label: '超大', scale: 145 },
              ].map(preset => (
                <button
                  key={preset.scale}
                  type="button"
                  className={`btn ${spriteScale === preset.scale ? 'btn-primary' : ''}`}
                  style={{ padding: '4px 10px', fontSize: 11.5 }}
                  onClick={() => {
                    sfx.play('click');
                    void setSpriteScale(preset.scale);
                  }}
                >
                  {preset.label} {preset.scale}%
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className="btn"
                style={{ padding: '3px 10px', fontSize: 13, fontWeight: 800 }}
                disabled={spriteScale <= MIN_SPRITE_SCALE}
                onClick={() => {
                  sfx.play('click');
                  void setSpriteScale(spriteScale - 5);
                }}
              >
                −
              </button>
              <input
                type="range"
                min={MIN_SPRITE_SCALE}
                max={MAX_SPRITE_SCALE}
                step={5}
                value={spriteScale}
                onChange={e => void setSpriteScale(Number(e.target.value), { persist: false })}
                onMouseUp={e => void setSpriteScale(Number((e.target as HTMLInputElement).value), { persist: true })}
                onTouchEnd={e => void setSpriteScale(Number((e.target as HTMLInputElement).value), { persist: true })}
                onKeyUp={e => void setSpriteScale(Number((e.target as HTMLInputElement).value), { persist: true })}
                style={{ flex: 1, accentColor: 'var(--accent)', cursor: 'pointer' }}
                aria-label="宝可梦图标大小"
              />
              <button
                type="button"
                className="btn"
                style={{ padding: '3px 10px', fontSize: 13, fontWeight: 800 }}
                disabled={spriteScale >= MAX_SPRITE_SCALE}
                onClick={() => {
                  sfx.play('click');
                  void setSpriteScale(spriteScale + 5);
                }}
              >
                +
              </button>
            </div>
          </div>

          {/* Story Prose Font Size Control (decoupled from theme) */}
          <div className="ui-sprite-preview-box" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--text-secondary)' }}>
                  💿 技能机与招式记录消耗规则（全局存档通用）
                </span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(
                [
                  { mode: 'dual_track' as TmRuleMode, label: '双轨制（推荐）', hint: '核心/秘传TM永久复用；招式记录消耗1张并解锁德文商店蓝图复刻' },
                  { mode: 'infinite' as TmRuleMode, label: '全部无限复用', hint: '所有技能机与招式记录教学后均不消耗' },
                  { mode: 'consumable' as TmRuleMode, label: '全部单次消耗', hint: '硬核复古模式：教学即消耗1张（仍解锁商店复刻）' },
                ]
              ).map(opt => {
                const active = (config.tmRuleMode || 'dual_track') === opt.mode;
                return (
                  <button
                    key={opt.mode}
                    type="button"
                    className={`btn ${active ? 'btn-primary' : ''}`}
                    style={{ padding: '4px 10px', fontSize: 11.5 }}
                    title={opt.hint}
                    onClick={() => {
                      sfx.play('click');
                      void updateConfig({ tmRuleMode: opt.mode });
                      showToast(`💿 技能机消耗规则已切换为：${opt.label}`);
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {config.tmRuleMode === 'infinite'
                ? '当前：所有技能机与招式记录均可无限次给队伍宝可梦使用。'
                : config.tmRuleMode === 'consumable'
                  ? '当前：使用任何技能机均消耗 1 张，同时自动登记至小手机德文商店支持 ₽3,000 蓝图复刻。'
                  : '当前（推荐）：冲浪/十万伏特/地震/守住等经典核心技能机永久复用；其余招式记录单次消耗后自动解锁小手机德文商店 ₽3,000 复刻。'}
            </div>
          </div>

          {/* Story Prose Font Size Control (decoupled from theme) */}
          <div className="ui-sprite-preview-box" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--text-secondary)' }}>
                  剧情正文字体大小（独立于 UI 主题，实时生效）
                </span>
                <span className="tag-badge" style={{ fontSize: 11, padding: '1px 7px' }}>
                  {storyFontSize}px
                </span>
              </div>
              <button
                type="button"
                className={`btn ${storyFontSize !== DEFAULT_STORY_FONT_SIZE ? 'btn-gold' : ''}`}
                style={{ padding: '2px 8px', fontSize: 11 }}
                disabled={storyFontSize === DEFAULT_STORY_FONT_SIZE}
                onClick={() => {
                  sfx.play('click');
                  void setStoryFontSize(DEFAULT_STORY_FONT_SIZE);
                }}
              >
                <RotateCcw size={11} /> 恢复默认
              </button>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[
                { label: '小', size: 13 },
                { label: '默认', size: 14.5 },
                { label: '舒适', size: 16 },
                { label: '大号', size: 18 },
                { label: '特大', size: 21 },
              ].map(preset => (
                <button
                  key={preset.size}
                  type="button"
                  className={`btn ${storyFontSize === preset.size ? 'btn-primary' : ''}`}
                  style={{ padding: '4px 10px', fontSize: 11.5 }}
                  onClick={() => {
                    sfx.play('click');
                    void setStoryFontSize(preset.size);
                  }}
                >
                  {preset.label} {preset.size}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className="btn"
                style={{ padding: '3px 9px', fontSize: 12, fontWeight: 800 }}
                disabled={storyFontSize <= MIN_STORY_FONT_SIZE}
                onClick={() => {
                  sfx.play('click');
                  void setStoryFontSize(storyFontSize - 0.5);
                }}
              >
                A-
              </button>
              <input
                type="range"
                min={MIN_STORY_FONT_SIZE}
                max={MAX_STORY_FONT_SIZE}
                step={0.5}
                value={storyFontSize}
                onChange={e => void setStoryFontSize(Number(e.target.value), { persist: false })}
                onMouseUp={e => void setStoryFontSize(Number((e.target as HTMLInputElement).value), { persist: true })}
                onTouchEnd={e => void setStoryFontSize(Number((e.target as HTMLInputElement).value), { persist: true })}
                onKeyUp={e => void setStoryFontSize(Number((e.target as HTMLInputElement).value), { persist: true })}
                style={{ flex: 1, accentColor: 'var(--accent)', cursor: 'pointer' }}
                aria-label="剧情正文字体大小"
              />
              <button
                type="button"
                className="btn"
                style={{ padding: '3px 9px', fontSize: 12, fontWeight: 800 }}
                disabled={storyFontSize >= MAX_STORY_FONT_SIZE}
                onClick={() => {
                  sfx.play('click');
                  void setStoryFontSize(storyFontSize + 0.5);
                }}
              >
                A+
              </button>
            </div>

            <div
              className="msg-prose"
              style={{
                padding: '8px 11px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                fontSize: storyFontSize,
                lineHeight: storyLineHeight,
                color: 'var(--text-primary)',
              }}
            >
              <p>微风掠过常磐森林的树梢，肩头的皮卡丘竖起耳朵，朝前方草丛轻快地叫了一声。</p>
              <p>「准备好了吗？今天的目标，是挑战尼比道馆。」</p>
            </div>
          </div>

          {/* Audio & Floating BGM Player Toggle Row */}
          <div className="ui-toggle-grid">
            <div className="ui-toggle-group">
              <div className="ui-toggle-label">正文音乐播放器（洛托姆音乐盒）</div>
              <div className="ui-seg-row">
                <button
                  type="button"
                  className={`btn ${bgmPlayerEnabled ? 'btn-primary' : ''}`}
                  style={{ flex: 1, padding: '7px 10px', fontSize: 12.5 }}
                  onClick={async () => {
                    sfx.play('click');
                    await setBgmPlayerEnabled(true);
                    showToast('🎵 已启用正文音乐播放器与楼层 BGM 点歌按钮');
                  }}
                >
                  <Music size={15} /> 已启用
                </button>
                <button
                  type="button"
                  className={`btn ${!bgmPlayerEnabled ? 'btn-primary' : ''}`}
                  style={{ flex: 1, padding: '7px 10px', fontSize: 12.5 }}
                  onClick={async () => {
                    sfx.play('click');
                    await setBgmPlayerEnabled(false);
                    showToast('🔇 已关闭正文音乐播放器（已隐藏工具栏与楼层点歌按钮，停止自动切歌）');
                  }}
                >
                  <VolumeX size={15} /> 已关闭
                </button>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                💡 默认不会自动开播；停用后完全隐藏悬浮球并停止后台音频加载，更省电。
              </div>
            </div>

            <div className="ui-toggle-group">
              <div className="ui-toggle-label">掌机交互音效（WebAudio · 独立于音乐盒）</div>
              <div className="ui-seg-row">
                <button
                  type="button"
                  className={`btn ${sfxEnabled ? 'btn-primary' : ''}`}
                  style={{ flex: 1, padding: '7px 10px', fontSize: 12.5 }}
                  onClick={() => {
                    sfx.setEnabled(true);
                    setSfxEnabled(true);
                    sfx.play('confirm');
                    showToast('🔊 已开启掌机交互音效');
                  }}
                >
                  <Volume2 size={15} /> 已开启
                </button>
                <button
                  type="button"
                  className={`btn ${!sfxEnabled ? 'btn-primary' : ''}`}
                  style={{ flex: 1, padding: '7px 10px', fontSize: 12.5 }}
                  onClick={() => {
                    sfx.setEnabled(false);
                    setSfxEnabled(false);
                    showToast('🔇 已静音掌机交互音效');
                  }}
                >
                  <VolumeX size={15} /> 已静音
                </button>
              </div>
            </div>
          </div>

          {/* Live Sprite Style Preview Strip */}
          <div className="ui-sprite-preview-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--text-secondary)' }}>
                实时宝可梦图标预览（{usePixelSprite ? '👾 复古像素点阵' : '🧊 3D 模型动图'}）
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={`btn ${previewShiny ? 'btn-gold' : ''}`}
                  style={{ padding: '2px 8px', fontSize: 11 }}
                  onClick={() => setPreviewShiny(v => !v)}
                >
                  ✦ 闪光
                </button>
                <button
                  type="button"
                  className={`btn ${previewBack ? 'btn-primary' : ''}`}
                  style={{ padding: '2px 8px', fontSize: 11 }}
                  onClick={() => setPreviewBack(v => !v)}
                >
                  <RotateCw size={11} /> {previewBack ? '背面' : '正面'}
                </button>
              </div>
            </div>
            <div className="ui-sprite-row">
              {PREVIEW_MONS.map(m => (
                <div key={m.speciesId} className="ui-sprite-chip">
                  <PokemonSprite
                    speciesId={m.speciesId}
                    num={m.num}
                    pixel={usePixelSprite}
                    shiny={previewShiny}
                    back={previewBack}
                    size={46}
                    zoom={usePixelSprite ? 1.38 : 1.05}
                  />
                  <span>{m.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Live Screenshot-Accurate Component Sandbox */}
        <div className="card ui-sandbox-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 13.5 }}>⚡ 实时界面沙盒（修改部件/颜色即时生效）</strong>
            <span className="ui-family-tag">HUD: {ui.hudFamily}</span>
          </div>

          <div className="ui-compare-strip">
            {QUICK_ARCH_PRESETS.map(p => (
              <button
                key={p.id}
                type="button"
                className={`btn ${!ui.isCustom && config.theme === p.id ? 'btn-primary' : ''}`}
                style={{ padding: '2.5px 6.5px', fontSize: 10.5 }}
                onClick={() => handleSelectTheme(getUiThemeDef(p.id))}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="ui-sandbox-stage">
            <div className="mon-hud-box" style={{ width: '100%', maxWidth: '100%' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                <strong style={{ fontSize: 12.5 }}>
                  {ui.hudFamily === 'gb_rby' ? 'GROTLE :L25' : '树林龟 Lv.25 ♂'}
                </strong>
                <span className="tag-badge">草</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 10, fontWeight: 900, letterSpacing: '0.04em', opacity: 0.9 }}>HP</span>
                <div className="hp-track" style={{ flex: 1 }}>
                  <div className="hp-fill hp-high" style={{ width: '76%' }} />
                </div>
              </div>
            </div>

            <div className="ui-sandbox-moves">
              <button type="button" className="move-btn btn-primary" style={{ padding: '7px 11px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', fontSize: 12 }}>
                  <strong>飞叶快刀</strong>
                  <span>55</span>
                </div>
              </button>
              <button type="button" className="move-btn" style={{ padding: '7px 11px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', fontSize: 12 }}>
                  <strong>咬住</strong>
                  <span style={{ color: 'var(--text-secondary)' }}>60</span>
                </div>
              </button>
            </div>

            <div className="msg-bubble assistant" style={{ padding: '9px 13px', fontSize: 12, lineHeight: 1.5 }}>
              <span style={{ color: 'var(--accent)', fontWeight: 800 }}>
                <Swords size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                树林龟 要做什么？
              </span>
              上方直接复用真实战斗 HUD、HP 槽、指令键与对话窗样式，切白金/XY/ORAS/究极日月/剑盾/阿尔宙斯或在下方「自定义工坊」混搭部件都能秒看效果！
            </div>
          </div>
        </div>
      </div>

      {/* Main Mode Switch: 9-Gen Gallery vs Modular Custom UI Workbench */}
      <div className="ui-mode-tabs">
        <button
          type="button"
          className={`btn ${subTab === 'presets' ? 'btn-primary' : ''}`}
          style={{ padding: '6px 14px', fontSize: 12.5 }}
          onClick={() => setSubTab('presets')}
        >
          <Sparkles size={14} /> 九世代全版本（38 款 · 18 套实拍架构）
        </button>
        <button
          type="button"
          className={`btn ${subTab === 'custom' ? 'btn-primary' : ''}`}
          style={{ padding: '6px 14px', fontSize: 12.5 }}
          onClick={() => setSubTab('custom')}
        >
          <Sliders size={14} /> 自定义 UI 拼装工坊（逐部件选版本 + 自定义颜色）
          {ui.isCustom && <span className="ui-active-pill" style={{ marginLeft: 4 }}>生效中</span>}
        </button>
        {ui.isCustom && (
          <button
            type="button"
            className="btn"
            style={{ padding: '6px 11px', fontSize: 12 }}
            onClick={() => setTheme(config.theme)}
            title="退出自定义混搭，恢复使用纯正统版本预设"
          >
            <RotateCcw size={13} /> 切回纯正统版本
          </button>
        )}
      </div>

      {/* ==================== TAB 1: NINE GENERATIONS GALLERY ==================== */}
      {subTab === 'presets' && (
        <>
          <div className="ui-gen-filter-bar">
            <button
              type="button"
              className={`btn ${selectedGen === 0 ? 'btn-primary' : ''}`}
              style={{ padding: '4px 10px', fontSize: 11.5 }}
              onClick={() => setSelectedGen(0)}
            >
              全部 9 世代 ({POKEMON_UI_THEMES.length})
            </button>
            {GENERATION_META.map(g => {
              const count = POKEMON_UI_THEMES.filter(t => t.gen === g.gen).length;
              return (
                <button
                  key={g.gen}
                  type="button"
                  className={`btn ${selectedGen === g.gen ? 'btn-primary' : ''}`}
                  style={{ padding: '4px 9px', fontSize: 11.5 }}
                  onClick={() => setSelectedGen(g.gen)}
                >
                  Gen {g.gen} · {g.title.split('·')[1]?.trim()} ({count})
                </button>
              );
            })}
          </div>

          <div className="ui-gallery-scroll">
            {visibleGens.map(genMeta => {
              const themesInGen = POKEMON_UI_THEMES.filter(t => t.gen === genMeta.gen);
              return (
                <section key={genMeta.gen} className="ui-gen-section">
                  <div className="ui-gen-section-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className="ui-gen-pill">GEN {genMeta.gen}</span>
                      <strong style={{ fontSize: 14.5 }}>{genMeta.title}</strong>
                      <span style={{ fontSize: 12, color: 'var(--text-on-app-secondary)' }}>{genMeta.subtitle}</span>
                      {genMeta.gen === 1 && (
                        <span className="tag-badge">实机说明：初代 4 版结构一致，仅区别 DMG 绿屏 / SGB 染色</span>
                      )}
                    </div>
                    <span className="tag-badge">{genMeta.hardware}</span>
                  </div>

                  <div className="ui-theme-grid">
                    {themesInGen.map(def => {
                      const selected = !ui.isCustom && config.theme === def.id;
                      return (
                        <button
                          key={def.id}
                          type="button"
                          className={`ui-theme-card ${selected ? 'is-selected' : ''}`}
                          onClick={() => handleSelectTheme(def)}
                        >
                          <MiniThemeCardPreview def={def} isNight={isNight} />
                          <div className="ui-theme-card-meta">
                            <div className="ui-theme-card-top">
                              <div style={{ minWidth: 0 }}>
                                <div className="ui-theme-card-name">
                                  {def.nameCn}
                                  {selected && (
                                    <span className="ui-active-pill">
                                      <Check size={10} /> 使用中
                                    </span>
                                  )}
                                </div>
                                <div className="ui-theme-card-en">
                                  {def.styleFamilyLabel} · {def.nameEn}
                                </div>
                              </div>
                              <div className="ui-swatch-dots">
                                {def.swatches.map((hex, i) => (
                                  <span key={i} className="ui-swatch-dot" style={{ background: hex }} />
                                ))}
                              </div>
                            </div>
                            <div className="ui-theme-card-desc">{def.architectureNote}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}

      {/* ==================== TAB 2: MODULAR CUSTOM UI WORKBENCH ==================== */}
      {subTab === 'custom' && (
        <div className="ui-gallery-scroll">
          <div className="ui-custom-grid">
            {/* Column 1: Modular Per-Part Version Picker */}
            <div className="card ui-custom-section">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 14 }}>🧩 1. 各部件独立混搭（全 18 套实机版本架构任选）</strong>
                <button
                  type="button"
                  className={`btn ${ui.isCustom ? 'btn-gold' : 'btn-primary'}`}
                  style={{ padding: '4px 10px', fontSize: 11.5 }}
                  onClick={() => patchCustom({ enabled: true })}
                >
                  {ui.isCustom ? '✓ 自定义模式已启用' : '启用当前自定义配置'}
                </button>
              </div>

              <div className="ui-part-row">
                <span className="ui-part-label">快速载入基底版本</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <select
                    className="select"
                    style={{ fontSize: 12, padding: '6px 8px' }}
                    value={currentCustom.baseTheme}
                    onChange={e => handleLoadBaseIntoCustom(e.target.value as UiTheme)}
                  >
                    {POKEMON_UI_THEMES.map(t => (
                      <option key={t.id} value={t.id}>
                        Gen {t.gen} · {t.nameCn}（{t.styleFamilyLabel}）
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {(
                [
                  ['topbarFamily', '顶栏与导航样式'],
                  ['cardFamily', '对话窗与卡片边框'],
                  ['hudFamily', '战斗状态栏 HUD'],
                  ['hpBarFamily', 'HP 血条造型'],
                  ['buttonFamily', '按钮与指令按键'],
                ] as const
              ).map(([field, label]) => (
                <div key={field} className="ui-part-row">
                  <span className="ui-part-label">{label}</span>
                  <select
                    className="select"
                    style={{ fontSize: 12, padding: '6px 8px' }}
                    value={currentCustom[field]}
                    onChange={e => patchCustom({ [field]: e.target.value as UiStyleFamily })}
                  >
                    {UI_STYLE_FAMILY_OPTIONS.map(opt => (
                      <option key={opt.family} value={opt.family}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              ))}

              <div className="ui-part-row">
                <span className="ui-part-label">背景底纹材质</span>
                <select
                  className="select"
                  style={{ fontSize: 12, padding: '6px 8px' }}
                  value={currentCustom.pattern}
                  onChange={e => patchCustom({ pattern: e.target.value })}
                >
                  {UI_PATTERN_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="ui-part-row">
                <span className="ui-part-label">全局字体风格</span>
                <select
                  className="select"
                  style={{ fontSize: 12, padding: '6px 8px' }}
                  value={currentCustom.fontPreset || 'auto'}
                  onChange={e => patchCustom({ fontPreset: e.target.value as UiFontPreset })}
                >
                  <option value="auto">跟随基底版本默认字体</option>
                  <option value="pixel">复古掌机像素点阵（DotGothic16）</option>
                  <option value="sans">现代清爽无衬线（Noto Sans）</option>
                  <option value="serif">洗翠古卷轴衬线宋体（Noto Serif）</option>
                </select>
              </div>
            </div>

            {/* Column 2: Free Color Overrides + Personal Saved Slots */}
            <div className="card ui-custom-section">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 14 }}>🎨 2. 自定义自由调色盘（留空自动继承基底日/夜色）</strong>
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '4px 9px', fontSize: 11.5 }}
                  onClick={handleClearAllCustomColors}
                >
                  <RotateCcw size={12} /> 恢复全部默认色
                </button>
              </div>

              <div className="ui-color-grid">
                {COLOR_FIELDS.map(cf => {
                  const customVal = currentCustom.colors?.[cf.key];
                  const effectiveHex = toPickerHex(customVal || ui.cssVars[cf.varName], '#38bdf8');
                  return (
                    <div key={cf.key} className="ui-color-cell">
                      <input
                        type="color"
                        value={effectiveHex}
                        onChange={e => handleUpdateCustomColor(cf.key, e.target.value)}
                        title={`自定义${cf.label}`}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 11.5, fontWeight: 800 }}>{cf.label}</div>
                        <div style={{ fontSize: 10.5, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                          {customVal ? customVal.toUpperCase() : '跟随基底'}
                        </div>
                      </div>
                      {customVal && (
                        <button
                          type="button"
                          className="btn"
                          style={{ padding: '2px 5px', fontSize: 10 }}
                          title="还原为基底版本默认色"
                          onClick={() => handleUpdateCustomColor(cf.key, undefined)}
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Save / Load / Edit / Import / Export Personal Custom UI Presets */}
              <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 13 }}>💾 3. 保存、编辑与导入/导出个人自定义方案</strong>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <input
                      ref={importUiInputRef}
                      type="file"
                      accept=".json,application/json"
                      style={{ display: 'none' }}
                      onChange={handleImportUiSlotsFile}
                    />
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '4px 9px', fontSize: 11.5 }}
                      onClick={() => importUiInputRef.current?.click()}
                    >
                      <Upload size={12} /> 导入方案 JSON
                    </button>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '4px 9px', fontSize: 11.5 }}
                      onClick={() =>
                        handleExportUiSlots(
                          savedSlots.length > 0
                            ? savedSlots
                            : [
                                {
                                  id: `ui_slot_${Date.now()}`,
                                  name: slotNameInput.trim() || '当前自定义UI方案',
                                  config: { ...currentCustom, enabled: true },
                                  updatedAt: new Date().toISOString(),
                                },
                              ],
                          'pokemon-rpg-custom-ui-schemes',
                        )
                      }
                    >
                      <Download size={12} /> 导出{savedSlots.length > 1 ? '全部方案' : '当前方案'}
                    </button>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    className="input"
                    style={{ fontSize: 12, padding: '6px 9px' }}
                    placeholder="输入方案名称（如：白金HUD + 洗翠和纸 + 樱花粉）..."
                    value={slotNameInput}
                    onChange={e => setSlotNameInput(e.target.value)}
                  />
                  <button type="button" className="btn btn-primary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={handleSaveSlot}>
                    <Save size={13} /> 新建保存
                  </button>
                </div>

                {savedSlots.length === 0 ? (
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                    暂未保存个人方案。调好你喜欢的各部件与配色后，点右侧「新建保存」即可永久存档一键切换，也可导入他人分享的 UI 方案 JSON！
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {savedSlots.map(slot => {
                      const isRenaming = renamingSlotId === slot.id;
                      const slotBase = getUiThemeDef(slot.config.baseTheme);
                      return (
                        <div
                          key={slot.id}
                          className="card"
                          style={{
                            padding: '7px 10px',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: 8,
                            fontSize: 12,
                          }}
                        >
                          {isRenaming ? (
                            <div style={{ display: 'flex', gap: 6, flex: 1, minWidth: 200 }}>
                              <input
                                className="input"
                                style={{ fontSize: 12, padding: '3px 8px' }}
                                value={renameText}
                                onChange={e => setRenameText(e.target.value)}
                                onKeyDown={e => {
                                  if (e.key === 'Enter') void handleRenameSlot(slot.id);
                                  if (e.key === 'Escape') setRenamingSlotId(null);
                                }}
                                autoFocus
                              />
                              <button
                                type="button"
                                className="btn btn-primary"
                                style={{ padding: '3px 8px', fontSize: 11 }}
                                onClick={() => void handleRenameSlot(slot.id)}
                              >
                                <Check size={12} /> 确定
                              </button>
                            </div>
                          ) : (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="btn btn-primary"
                                style={{ padding: '3px 10px', fontSize: 11.5 }}
                                title="点击应用此方案"
                                onClick={() => handleLoadSlot(slot)}
                              >
                                {slot.name}
                              </button>
                              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                基底：{slotBase.nameCn}
                              </span>
                            </div>
                          )}

                          <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: '3px 7px', fontSize: 11 }}
                              title="重命名方案"
                              onClick={() => {
                                setRenamingSlotId(slot.id);
                                setRenameText(slot.name);
                              }}
                            >
                              <Edit3 size={12} /> 改名
                            </button>
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: '3px 7px', fontSize: 11 }}
                              title="用当前正在编辑的外观配置覆盖更新此槽位"
                              onClick={() => void handleOverwriteSlot(slot)}
                            >
                              <Save size={12} /> 更新配置
                            </button>
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: '3px 7px', fontSize: 11 }}
                              title="单独导出此方案为 .json 文件"
                              onClick={() =>
                                handleExportUiSlots(
                                  [slot],
                                  `ui-scheme-${slot.name.replace(/[\\/:*?"<>|\s]+/g, '_')}`,
                                )
                              }
                            >
                              <Download size={12} />
                            </button>
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: '3px 6px', fontSize: 11 }}
                              title="删除此方案"
                              onClick={() => handleDeleteSlot(slot.id)}
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
