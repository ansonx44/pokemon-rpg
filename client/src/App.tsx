import React, { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  BookOpen,
  BookMarked,
  Swords,
  Database,
  Settings,
  Gamepad2,
  Sparkles,
  AlertTriangle,
  Palette,
  Sun,
  Moon,
  Box,
  Smartphone,
  Menu,
  X,
  Lock,
  Wrench,
} from 'lucide-react';
import { isAiProviderConfigured } from '@shared/constants';
import { normalizeSpriteScale, normalizeStoryFontSize, resolveActiveUiAppearance } from '@shared/ui-themes';
import { api, capturePairTokenFromUrl } from './api';
import { useAppStore, type ActiveTab } from './store';
import { OpeningCreatorView } from './components/OpeningCreatorView';
import { StoryView } from './components/StoryView';
import { BattleView } from './components/BattleView';
import { PokedexView } from './components/PokedexView';
import { WorldView } from './components/WorldView';
import { WorldbookView } from './components/WorldbookView';
import { UiSettingsView } from './components/UiSettingsView';
import { SettingsView } from './components/SettingsView';
import { UpdateCheckButton } from './components/UpdateCheckButton';
import { BgmPlayerWidget } from './components/BgmPlayerWidget';
import { CheatEngineModal } from './components/CheatEngineModal';
import { applyAppLanguageToDom, stopAppLanguageObserver } from './utils/tradChinese';
import { isMobileStandaloneMode } from './utils/mobile-runtime';

const NAV_ITEMS: { id: ActiveTab; label: string; icon: React.ReactNode }[] = [
  { id: 'opening', label: '开局', icon: <Sparkles size={15} /> },
  { id: 'story', label: '剧情', icon: <BookOpen size={15} /> },
  { id: 'battle', label: '战斗', icon: <Swords size={15} /> },
  { id: 'pokedex', label: '图鉴', icon: <Database size={15} /> },
  { id: 'worldbook', label: '由克希', icon: <BookMarked size={15} /> },
  { id: 'ui', label: 'UI外观', icon: <Palette size={15} /> },
  { id: 'settings', label: 'AI与预设', icon: <Settings size={15} /> },
];

export const App: React.FC = () => {
  const {
    tab,
    setTab,
    setSettingsSubTab,
    config,
    setThemeMode,
    setSpriteStyle,
    setLanguage,
    init,
    loading,
    battleEnded,
    hasBattle,
    storyStreaming,
    currentSaveId,
    cheatModalOpen,
    setCheatModalOpen,
    toast,
    showToast,
    refreshAfterExternalSync,
  } = useAppStore(
    useShallow(s => ({
      tab: s.tab,
      setTab: s.setTab,
      setSettingsSubTab: s.setSettingsSubTab,
      config: s.config,
      setThemeMode: s.setThemeMode,
      setSpriteStyle: s.setSpriteStyle,
      setLanguage: s.setLanguage,
      init: s.init,
      loading: s.loading,
      hasBattle: Boolean(s.battle),
      battleEnded: Boolean(s.battle?.ended),
      storyStreaming: s.storyGen.streaming,
      currentSaveId: s.currentSave?.id || null,
      cheatModalOpen: s.cheatModalOpen,
      setCheatModalOpen: s.setCheatModalOpen,
      toast: s.toast,
      showToast: s.showToast,
      refreshAfterExternalSync: s.refreshAfterExternalSync,
    })),
  );
  const lastSyncRevRef = React.useRef<number | null>(null);
  const [aiPromptDismissed, setAiPromptDismissed] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [mobileBottomOffset, setMobileBottomOffset] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('pkm_mobile_bottom_offset') || '0');
      return Number.isFinite(saved) ? Math.max(0, Math.min(72, Math.round(saved))) : 0;
    } catch {
      return 0;
    }
  });
  const [pairRequired, setPairRequired] = useState(false);

  useEffect(() => {
    document.documentElement.style.setProperty('--user-bottom-offset', `${mobileBottomOffset}px`);
    try {
      localStorage.setItem('pkm_mobile_bottom_offset', String(mobileBottomOffset));
    } catch {
      // ignore storage quota error
    }
  }, [mobileBottomOffset]);
  const [pinDraft, setPinDraft] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  useEffect(() => {
    const onPairReq = () => setPairRequired(true);
    window.addEventListener('pokemon-rpg-pair-required', onPairReq);
    void (async () => {
      await capturePairTokenFromUrl();
      await init();
    })();
    return () => {
      window.removeEventListener('pokemon-rpg-pair-required', onPairReq);
    };
  }, [init]);

  // Desktop host: automatically hot-refresh UI whenever a phone/LAN device pushes a sync update!
  useEffect(() => {
    if (loading || isMobileStandaloneMode()) return;
    let alive = true;
    const pollRevision = async () => {
      if (!alive || document.hidden) return;
      try {
        const res = await api.getSyncRevision();
        if (!alive) return;
        if (lastSyncRevRef.current === null) {
          lastSyncRevRef.current = res.revision;
          return;
        }
        if (res.revision > lastSyncRevRef.current) {
          lastSyncRevRef.current = res.revision;
          const summary = res.lastNotice?.summaryText || '双端数据已更新';
          await refreshAfterExternalSync(`📲 已收到局域网同步（${summary}），界面已自动刷新！`);
        }
      } catch {
        // ignore transient poll errors
      }
    };
    void pollRevision();
    const timer = window.setInterval(() => {
      void pollRevision();
    }, 3000);
    const onFocus = () => void pollRevision();
    window.addEventListener('focus', onFocus);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [loading, refreshAfterExternalSync]);

  const handleSubmitPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinDraft.trim()) return;
    setPinBusy(true);
    setPinError(null);
    try {
      await api.verifyPairPin(pinDraft.trim());
      setPairRequired(false);
      setPinDraft('');
      showToast('✅ 配对成功，正在载入游戏数据……');
      await init();
    } catch (err: any) {
      setPinError(err?.message || '配对码错误，请重新核对');
    } finally {
      setPinBusy(false);
    }
  };

  const ui = useMemo(
    () =>
      resolveActiveUiAppearance({
        theme: config.theme,
        themeMode: config.themeMode,
        customUi: config.customUi,
      }),
    [config.theme, config.themeMode, config.customUi],
  );
  const themeDef = ui.themeDef;
  const isRetro = ui.isRetro;
  const isNight = config.themeMode === 'night';
  const usePixelSprite = config.spriteStyle === 'pixel';
  const storyFontSize = normalizeStoryFontSize(config.storyFontSize);
  const storyLineHeight = storyFontSize >= 18 ? 1.85 : 1.8;
  const spriteScale = normalizeSpriteScale(config.spriteScale);
  const bgmPlayerEnabled = config.bgmPlayerEnabled !== false;
  const isTraditional = config.language === 'zh-TW';

  useEffect(() => {
    applyAppLanguageToDom(isTraditional ? 'zh-TW' : 'zh-CN');
    return () => {
      if (isTraditional) stopAppLanguageObserver();
    };
  }, [isTraditional]);
  const themeVars = {
    ...ui.cssVars,
    '--story-font-size': `${storyFontSize}px`,
    '--story-line-height': String(storyLineHeight),
    '--pokemon-sprite-scale': String(spriteScale / 100),
  } as React.CSSProperties;

  const mainAiReady = isAiProviderConfigured(config.ai);
  const showStartupAiModal = !loading && !mainAiReady && !aiPromptDismissed && tab !== 'settings' && tab !== 'ui';
  const isImmersiveStory = tab === 'story' && Boolean(config.readingPrefs?.immersiveMode);

  return (
    <div
      className={`app-shell ${isImmersiveStory ? 'is-immersive-story' : ''}`}
      data-theme={themeDef.id}
      data-era={ui.era}
      data-topbar-family={ui.topbarFamily}
      data-card-family={ui.cardFamily}
      data-hud-family={ui.hudFamily}
      data-hp-family={ui.hpBarFamily}
      data-btn-family={ui.buttonFamily}
      data-retro={isRetro ? '1' : '0'}
      data-mode={config.themeMode}
      data-pattern={ui.pattern}
      data-sprite={config.spriteStyle}
      style={themeVars}
    >
      <header className="topbar">
        <div className="brand">
          <span className="pokeball-dot" />
          <span>{isRetro ? 'POKEMON RPG' : '宝可梦RPG'}</span>
        </div>

        <nav className="nav-tabs">
          {NAV_ITEMS.map(item => (
            <button
              key={item.id}
              className={`nav-tab ${tab === item.id ? 'active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
              {item.id === 'battle' && hasBattle && !battleEnded && (
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: '#ef4444',
                    display: 'inline-block',
                  }}
                />
              )}
              {item.id === 'story' && storyStreaming && tab !== 'story' && (
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: 'var(--accent)',
                    display: 'inline-block',
                  }}
                />
              )}
            </button>
          ))}
        </nav>

        <div className="topbar-quick-actions">
          {config.cheatMode && currentSaveId && (
            <button
              type="button"
              className="theme-toggle"
              style={{ borderColor: 'var(--gold)', color: 'var(--gold)' }}
              title="打开作弊器（宝可梦修改器 / 训练家修改器 / 规则修改器）"
              onClick={() => setCheatModalOpen(true)}
            >
              <Wrench size={13} />
              <span>作弊器</span>
            </button>
          )}
          <button
            type="button"
            className="theme-toggle desktop-only-action"
            title="开启手机局域网扫码直连与双端同步"
            onClick={() => {
              setSettingsSubTab('mobile');
              setTab('settings');
            }}
          >
            <Smartphone size={13} />
            <span>手机同步</span>
          </button>
          <UpdateCheckButton apiBase="/api/update" showToast={showToast} compactOnMobile />
          <button
            type="button"
            className="theme-toggle desktop-only-action"
            data-no-tconv="1"
            title={isTraditional ? '目前：繁體中文（點擊切換為簡體中文）' : '当前：简体中文（点击切换为繁體中文）'}
            onClick={() => void setLanguage(isTraditional ? 'zh-CN' : 'zh-TW')}
          >
            <span style={{ fontWeight: 900, fontSize: 11.5 }}>{isTraditional ? '繁' : '简'}</span>
            <span className="topbar-hide-compact">{isTraditional ? '繁體' : '简体'}</span>
          </button>
          <button
            type="button"
            className="theme-toggle"
            title={`当前：${isNight ? '夜间风格' : '日间风格'}（点击一键切换昼夜风格）`}
            onClick={() => setThemeMode(isNight ? 'day' : 'night')}
          >
            {isNight ? <Moon size={13} /> : <Sun size={13} />}
            <span>{isNight ? '夜间' : '日间'}</span>
          </button>
          <button
            type="button"
            className="theme-toggle"
            title={`宝可梦图标当前为【${usePixelSprite ? '像素点阵' : '3D动图'}】，与 UI 主题完全脱钩，点击随时切换`}
            onClick={() => setSpriteStyle(usePixelSprite ? '3d' : 'pixel')}
          >
            {usePixelSprite ? <Gamepad2 size={13} /> : <Box size={13} />}
            <span>{usePixelSprite ? '像素图标' : '3D图标'}</span>
          </button>
          <button
            type="button"
            className="theme-toggle theme-version-chip"
            title={
              ui.isCustom
                ? `当前使用【自定义混搭 UI】（基底：${themeDef.nameCn}），点击进入自定义工坊`
                : `当前界面：Gen ${themeDef.gen} ${themeDef.nameCn}（点击进入 UI 外观与自定义工坊）`
            }
            onClick={() => setTab('ui')}
          >
            <Palette size={13} />
            <span>{ui.isCustom ? '自定义UI' : `G${themeDef.gen}·${themeDef.shortCn}`}</span>
          </button>
        </div>
      </header>

      <main className="main-body">
        {loading ? (
          <div style={{ margin: 'auto', fontSize: 15 }}>正在载入全国 1025+ 宝可梦数据与冒险世界观……</div>
        ) : (
          <>
            {tab === 'opening' && <OpeningCreatorView />}
            {(tab === 'story' || Boolean(currentSaveId)) && (
              <div style={{ display: tab === 'story' ? 'flex' : 'none', flex: 1, minHeight: 0, width: '100%' }}>
                <StoryView />
              </div>
            )}
            {tab === 'battle' && <BattleView />}
            {tab === 'pokedex' && <PokedexView />}
            {tab === 'world' && <WorldView />}
            {tab === 'worldbook' && <WorldbookView />}
            {tab === 'ui' && <UiSettingsView />}
            {tab === 'settings' && <SettingsView />}
          </>
        )}
      </main>

      {showStartupAiModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.62)',
            zIndex: 120,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div className="card" style={{ maxWidth: 520, width: '100%', padding: 20, borderColor: 'var(--gold)', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16, fontWeight: 900, color: 'var(--gold)' }}>
              <AlertTriangle size={18} /> 开局前提醒：尚未配置 AI 接口
            </div>
            <div style={{ fontSize: 13, lineHeight: 1.7, color: 'var(--text-primary)' }}>
              检测到当前还没有填写任何可用的 AI 凭证，建议先前往 <strong>「AI 与预设」</strong> 完成配置再开启冒险：
              <ul style={{ margin: '8px 0 0', paddingLeft: 18, color: 'var(--text-secondary)', fontSize: 12.5 }}>
                <li>
                  <strong style={{ color: 'var(--accent)' }}>主剧情 AI（必配）</strong>：负责推进世界剧情、NPC 互动与事件演绎（支持 OpenAI 兼容 / Google / Vertex / Claude）。
                </li>
                <li style={{ marginTop: 4 }}>
                  <strong style={{ color: 'var(--purple)' }}>对战用小 AI（可选 · 默认不设置）</strong>：负责战斗自由口糊裁决与战前生成对手招牌套路；支持 <strong>不设置（0 Token 纯本地）/ 随主 AI / 单独高速小模型</strong> 三档切换。
                </li>
              </ul>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
              <button type="button" className="btn" onClick={() => setAiPromptDismissed(true)}>
                稍后再说（先逛图鉴/配开局）
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setAiPromptDismissed(true);
                  setTab('settings');
                }}
              >
                <Settings size={14} /> 立即前往配置 AI
              </button>
            </div>
          </div>
        </div>
      )}

      {!loading && bgmPlayerEnabled && <BgmPlayerWidget />}

      {/* Mobile Fixed Bottom Navigation Bar (shown on <= 820px) */}
      <nav className="mobile-bottom-nav" aria-label="手机底部导航">
        {[
          { id: 'opening' as ActiveTab, label: '开局', icon: <Sparkles size={18} /> },
          { id: 'battle' as ActiveTab, label: '战斗', icon: <Swords size={18} />, dot: hasBattle && !battleEnded },
          { id: 'story' as ActiveTab, label: '剧情', icon: <BookOpen size={18} />, dotColor: storyStreaming && tab !== 'story' ? 'var(--accent)' : undefined },
          { id: 'pokedex' as ActiveTab, label: '图鉴', icon: <Database size={18} /> },
        ].map(item => (
          <button
            key={item.id}
            type="button"
            className={`mobile-bottom-btn ${tab === item.id ? 'active' : ''}`}
            onClick={() => {
              setMobileMoreOpen(false);
              setTab(item.id);
            }}
          >
            <span style={{ position: 'relative', display: 'inline-flex' }}>
              {item.icon}
              {(item.dot || item.dotColor) && (
                <span
                  style={{
                    position: 'absolute',
                    top: -2,
                    right: -4,
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: item.dotColor || '#ef4444',
                  }}
                />
              )}
            </span>
            <span>{item.label}</span>
          </button>
        ))}
        <button
          type="button"
          className={`mobile-bottom-btn ${mobileMoreOpen || tab === 'worldbook' || tab === 'ui' || tab === 'settings' ? 'active' : ''}`}
          onClick={() => setMobileMoreOpen(v => !v)}
        >
          {mobileMoreOpen ? <X size={18} /> : <Menu size={18} />}
          <span>更多</span>
        </button>
      </nav>

      {/* Mobile "More" Action Sheet */}
      {mobileMoreOpen && (
        <div className="mobile-sheet-backdrop" onClick={() => setMobileMoreOpen(false)}>
          <div className="mobile-more-sheet card" onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong style={{ fontSize: 14 }}>更多功能与快捷开关</strong>
              <button type="button" className="btn" style={{ padding: '4px 8px' }} onClick={() => setMobileMoreOpen(false)}>
                <X size={14} />
              </button>
            </div>
            <div className="mobile-more-grid">
              <button
                type="button"
                className={`btn ${tab === 'worldbook' ? 'btn-primary' : ''}`}
                onClick={() => { setMobileMoreOpen(false); setTab('worldbook'); }}
              >
                <BookMarked size={15} /> 由克希 · 世界书
              </button>
              <button
                type="button"
                className={`btn ${tab === 'ui' ? 'btn-primary' : ''}`}
                onClick={() => { setMobileMoreOpen(false); setTab('ui'); }}
              >
                <Palette size={15} /> UI外观与字号
              </button>
              <button
                type="button"
                className={`btn ${tab === 'settings' ? 'btn-primary' : ''}`}
                onClick={() => { setMobileMoreOpen(false); setSettingsSubTab('ai'); setTab('settings'); }}
              >
                <Settings size={15} /> AI 与预设
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => { setMobileMoreOpen(false); setSettingsSubTab('mobile'); setTab('settings'); }}
              >
                <Smartphone size={15} /> 手机与同步
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => void setThemeMode(isNight ? 'day' : 'night')}
              >
                {isNight ? <Moon size={15} /> : <Sun size={15} />} {isNight ? '夜间风格' : '日间风格'}
              </button>
              <button
                type="button"
                className="btn"
                data-no-tconv="1"
                onClick={() => void setLanguage(isTraditional ? 'zh-CN' : 'zh-TW')}
              >
                {isTraditional ? '繁體中文 → 简体' : '简体中文 → 繁體'}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => void setSpriteStyle(usePixelSprite ? '3d' : 'pixel')}
              >
                {usePixelSprite ? <Gamepad2 size={15} /> : <Box size={15} />} {usePixelSprite ? '像素图标' : '3D图标'}
              </button>
            </div>
            <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px dashed var(--border-color)', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  📱 底部栏防三键遮挡额外抬高：<strong>{mobileBottomOffset}px</strong>
                </span>
                <div style={{ display: 'flex', gap: 4 }}>
                  {[0, 16, 32, 48].map(px => (
                    <button
                      key={px}
                      type="button"
                      className={`btn ${mobileBottomOffset === px ? 'btn-primary' : ''}`}
                      style={{ padding: '2px 7px', fontSize: 10.5 }}
                      onClick={() => setMobileBottomOffset(px)}
                    >
                      {px === 0 ? '默认' : `+${px}`}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={72}
                step={2}
                value={mobileBottomOffset}
                onChange={e => setMobileBottomOffset(Number(e.target.value) || 0)}
                style={{ width: '100%', accentColor: 'var(--accent)' }}
              />
            </div>
            <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px dashed var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>软件版本与自动更新</span>
              <UpdateCheckButton apiBase="/api/update" showToast={showToast} />
            </div>
          </div>
        </div>
      )}

      {/* LAN Pairing PIN Unlock Modal (remote mobile devices without valid token) */}
      {pairRequired && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.78)',
            zIndex: 200,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <form onSubmit={handleSubmitPin} className="card" style={{ maxWidth: 380, width: '100%', padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16, fontWeight: 900 }}>
              <Lock size={18} color="var(--accent)" /> 请输入电脑端配对码
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              为保护你的存档与 API 密钥，请在电脑端「AI与预设 → 手机与同步」查看 6 位数字配对码（或直接用手机扫描二维码免输解锁）。
            </div>
            <input
              className="input"
              inputMode="numeric"
              autoFocus
              maxLength={6}
              placeholder="输入 6 位数字配对码"
              value={pinDraft}
              onChange={e => setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 6))}
              style={{ textAlign: 'center', fontSize: 22, letterSpacing: 6, fontWeight: 800 }}
            />
            {pinError && <div style={{ fontSize: 12, color: 'var(--danger)' }}>{pinError}</div>}
            <button type="submit" className="btn btn-primary" disabled={pinBusy || pinDraft.length < 6}>
              {pinBusy ? '正在校验……' : '解锁并进入游戏'}
            </button>
          </form>
        </div>
      )}

      {cheatModalOpen && currentSaveId && (
        <CheatEngineModal onClose={() => setCheatModalOpen(false)} />
      )}

      {toast && (
        <div
          className="card app-toast"
          style={{
            position: 'fixed',
            bottom: 22,
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '10px 18px',
            zIndex: 100,
            borderColor: 'var(--accent)',
            fontWeight: 700,
            fontSize: 13,
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
};
