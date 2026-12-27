import React, { useEffect, useState } from 'react';
import { BookOpen, Swords, Database, Globe, Settings, Monitor, Gamepad2, Sparkles, AlertTriangle } from 'lucide-react';
import { isAiProviderConfigured } from '@shared/constants';
import { useAppStore, type ActiveTab } from './store';
import { OpeningCreatorView } from './components/OpeningCreatorView';
import { StoryView } from './components/StoryView';
import { BattleView } from './components/BattleView';
import { PokedexView } from './components/PokedexView';
import { WorldView } from './components/WorldView';
import { SettingsView } from './components/SettingsView';
import { UpdateCheckButton } from './components/UpdateCheckButton';
import { BgmPlayerWidget } from './components/BgmPlayerWidget';

const NAV_ITEMS: { id: ActiveTab; label: string; icon: React.ReactNode }[] = [
  { id: 'opening', label: '自定义开局', icon: <Sparkles size={15} /> },
  { id: 'story', label: 'AI 冒险剧情', icon: <BookOpen size={15} /> },
  { id: 'battle', label: '回合制战斗', icon: <Swords size={15} /> },
  { id: 'pokedex', label: '全宝可梦图鉴', icon: <Database size={15} /> },
  { id: 'world', label: '全地区与人物', icon: <Globe size={15} /> },
  { id: 'settings', label: 'AI与预设', icon: <Settings size={15} /> },
];

export const App: React.FC = () => {
  const { tab, setTab, config, setTheme, init, loading, battle, toast } = useAppStore();
  const [aiPromptDismissed, setAiPromptDismissed] = useState(false);

  useEffect(() => {
    init();
  }, [init]);

  const isPixel = config.theme === 'pixel';
  const mainAiReady = isAiProviderConfigured(config.ai);
  const showStartupAiModal = !loading && !mainAiReady && !aiPromptDismissed && tab !== 'settings';

  return (
    <div className="app-shell" data-theme={config.theme}>
      <header className="topbar">
        <div className="brand">
          <span className="pokeball-dot" />
          <span>{isPixel ? 'POKEMON RPG' : '宝可梦RPG'}</span>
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
              {item.id === 'battle' && battle && !battle.ended && (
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
            </button>
          ))}
        </nav>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <UpdateCheckButton apiBase="/api/update" showToast={useAppStore.getState().showToast} />
          <button
            className="theme-toggle"
            title="一键切换【现代洛托姆终端】与【怀旧像素掌机】双套 UI"
            onClick={() => setTheme(isPixel ? 'modern' : 'pixel')}
          >
            {isPixel ? <Monitor size={14} /> : <Gamepad2 size={14} />}
            <span>{isPixel ? '像素掌机 UI → 切现代' : '现代终端 UI → 切像素'}</span>
          </button>
        </div>
      </header>

      <main className="main-body">
        {loading ? (
          <div style={{ margin: 'auto', fontSize: 15 }}>正在载入全国 1025+ 宝可梦数据与 14.5 世界观……</div>
        ) : (
          <>
            {tab === 'opening' && <OpeningCreatorView />}
            {tab === 'story' && <StoryView />}
            {tab === 'battle' && <BattleView />}
            {tab === 'pokedex' && <PokedexView />}
            {tab === 'world' && <WorldView />}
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

      {!loading && <BgmPlayerWidget />}

      {toast && (
        <div
          className="card"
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
