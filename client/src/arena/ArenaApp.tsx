import React, { useEffect, useMemo, useState } from 'react';
import { Swords, Users, Gamepad2, ShieldCheck, Sun, Moon, Box } from 'lucide-react';
import type { PokemonInstance, PokemonSpriteStyle, UiTheme, UiThemeMode } from '@shared/types';
import {
  POKEMON_UI_THEMES,
  normalizeUiAppearance,
  resolveActiveUiAppearance,
} from '@shared/ui-themes';
import { arenaApi, type ArenaMetaResponse, type ArenaSavedTeam } from './arena-api';
import { TeamBuilder } from './TeamBuilder';
import { ArenaBattleStage } from './ArenaBattleStage';
import { UpdateCheckButton } from '../components/UpdateCheckButton';

const LS_ARENA_THEME = 'pokemon_arena_ui_theme';
const LS_ARENA_MODE = 'pokemon_arena_ui_mode';
const LS_ARENA_SPRITE = 'pokemon_arena_sprite_style';

export const ArenaApp: React.FC = () => {
  const [tab, setTab] = useState<'builder' | 'battle'>('builder');
  const initialUi = useMemo(() => {
    try {
      return normalizeUiAppearance({
        theme: localStorage.getItem(LS_ARENA_THEME),
        themeMode: localStorage.getItem(LS_ARENA_MODE),
        spriteStyle: localStorage.getItem(LS_ARENA_SPRITE),
      });
    } catch {
      return normalizeUiAppearance({});
    }
  }, []);

  const [theme, setTheme] = useState<UiTheme>(initialUi.theme);
  const [themeMode, setThemeMode] = useState<UiThemeMode>(initialUi.themeMode);
  const [spriteStyle, setSpriteStyle] = useState<PokemonSpriteStyle>(initialUi.spriteStyle);

  const [meta, setMeta] = useState<ArenaMetaResponse | null>(null);
  const [savedTeams, setSavedTeams] = useState<ArenaSavedTeam[]>([]);
  const [playerTeam, setPlayerTeam] = useState<PokemonInstance[]>([]);
  const [enemyTeam, setEnemyTeam] = useState<PokemonInstance[]>([]);
  const [preferCustomEnemy, setPreferCustomEnemy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const ui = useMemo(
    () => resolveActiveUiAppearance({ theme, themeMode }),
    [theme, themeMode],
  );
  const themeDef = ui.themeDef;
  const isRetro = ui.isRetro;
  const usePixelSprite = spriteStyle === 'pixel';
  const themeVars = ui.cssVars as React.CSSProperties;

  useEffect(() => {
    try {
      localStorage.setItem(LS_ARENA_THEME, theme);
      localStorage.setItem(LS_ARENA_MODE, themeMode);
      localStorage.setItem(LS_ARENA_SPRITE, spriteStyle);
    } catch {
      // ignore
    }
  }, [theme, themeMode, spriteStyle]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast(cur => (cur === msg ? null : cur));
    }, 3200);
  };

  useEffect(() => {
    Promise.all([arenaApi.getMeta(), arenaApi.getTeams()])
      .then(([m, t]) => {
        setMeta(m);
        setSavedTeams(t.teams);
        if (t.teams.length > 0) {
          setPlayerTeam(t.teams[0].team);
          setEnemyTeam((t.teams[2] || t.teams[0]).team.map(x => ({ ...x, uid: `enemy_${x.uid}` })));
        }
      })
      .catch(err => setLoadError(err?.message || String(err)));
  }, []);

  const shellProps = {
    className: 'app-shell',
    'data-theme': themeDef.id,
    'data-era': ui.era,
    'data-topbar-family': ui.topbarFamily,
    'data-card-family': ui.cardFamily,
    'data-hud-family': ui.hudFamily,
    'data-hp-family': ui.hpBarFamily,
    'data-btn-family': ui.buttonFamily,
    'data-retro': isRetro ? '1' : '0',
    'data-mode': themeMode,
    'data-pattern': ui.pattern,
    'data-sprite': spriteStyle,
    style: themeVars,
  };

  if (loadError) {
    return (
      <div {...shellProps}>
        <div style={{ margin: 'auto', padding: 40, textAlign: 'center', color: 'var(--danger)' }}>
          <h2>对战核心初始化失败</h2>
          <p>{loadError}</p>
        </div>
      </div>
    );
  }

  return (
    <div {...shellProps}>
      <header className="topbar">
        <div className="brand">
          <span className="pokeball-dot" />
          <span>{isRetro ? 'POKEMON ARENA TEST' : '宝可梦全图鉴对战测试版'}</span>
          <span className="tag-badge" style={{ fontSize: 10.5, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
            <ShieldCheck size={11} /> 6档公平暗牌AI
          </span>
        </div>

        <nav className="nav-tabs">
          <button
            type="button"
            className={`nav-tab ${tab === 'builder' ? 'active' : ''}`}
            onClick={() => setTab('builder')}
          >
            <Users size={15} />
            <span>全图鉴自由配队</span>
          </button>
          <button
            type="button"
            className={`nav-tab ${tab === 'battle' ? 'active' : ''}`}
            onClick={() => setTab('battle')}
          >
            <Swords size={15} />
            <span>6档AI对战竞技场</span>
          </button>
        </nav>

        <div className="topbar-quick-actions">
          <UpdateCheckButton apiBase="/api/arena/update" showToast={showToast} />
          <select
            className="theme-toggle"
            style={{ padding: '5px 8px' }}
            value={theme}
            onChange={e => setTheme(e.target.value as UiTheme)}
            title="选择九世代宝可梦版本界面主题"
          >
            {POKEMON_UI_THEMES.map(t => (
              <option key={t.id} value={t.id} style={{ color: '#111', background: '#fff' }}>
                G{t.gen} · {t.nameCn}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="theme-toggle"
            onClick={() => setThemeMode(m => (m === 'night' ? 'day' : 'night'))}
          >
            {themeMode === 'night' ? <Moon size={13} /> : <Sun size={13} />}
            <span>{themeMode === 'night' ? '夜间' : '日间'}</span>
          </button>
          <button
            type="button"
            className="theme-toggle"
            onClick={() => setSpriteStyle(s => (s === 'pixel' ? '3d' : 'pixel'))}
          >
            {usePixelSprite ? <Gamepad2 size={13} /> : <Box size={13} />}
            <span>{usePixelSprite ? '像素图标' : '3D图标'}</span>
          </button>
        </div>
      </header>

      <main className="main-body">
        {!meta ? (
          <div style={{ margin: 'auto', fontSize: 15, color: 'var(--text-secondary)' }}>
            正在加载全图鉴离线数据与 6 档公平暗牌对战 AI 核心……
          </div>
        ) : tab === 'builder' ? (
          <TeamBuilder
            meta={meta}
            isPixel={usePixelSprite}
            playerTeam={playerTeam}
            enemyTeam={enemyTeam}
            savedTeams={savedTeams}
            onChangePlayerTeam={setPlayerTeam}
            onChangeEnemyTeam={setEnemyTeam}
            onTeamsUpdated={setSavedTeams}
            onGoBattle={customEnemy => {
              setPreferCustomEnemy(Boolean(customEnemy));
              setTab('battle');
            }}
            showToast={showToast}
          />
        ) : (
          <ArenaBattleStage
            meta={meta}
            isPixel={usePixelSprite}
            playerTeam={playerTeam}
            enemyTeam={enemyTeam}
            defaultCustomEnemy={preferCustomEnemy}
            onBackToBuilder={() => setTab('builder')}
            showToast={showToast}
          />
        )}
      </main>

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
