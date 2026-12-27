import React, { useEffect, useState } from 'react';
import { Swords, Users, Monitor, Gamepad2, ShieldCheck } from 'lucide-react';
import type { PokemonInstance, UiTheme } from '@shared/types';
import { arenaApi, type ArenaMetaResponse, type ArenaSavedTeam } from './arena-api';
import { TeamBuilder } from './TeamBuilder';
import { ArenaBattleStage } from './ArenaBattleStage';
import { UpdateCheckButton } from '../components/UpdateCheckButton';

export const ArenaApp: React.FC = () => {
  const [tab, setTab] = useState<'builder' | 'battle'>('builder');
  const [theme, setTheme] = useState<UiTheme>('modern');
  const [meta, setMeta] = useState<ArenaMetaResponse | null>(null);
  const [savedTeams, setSavedTeams] = useState<ArenaSavedTeam[]>([]);
  const [playerTeam, setPlayerTeam] = useState<PokemonInstance[]>([]);
  const [enemyTeam, setEnemyTeam] = useState<PokemonInstance[]>([]);
  const [preferCustomEnemy, setPreferCustomEnemy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const isPixel = theme === 'pixel';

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

  if (loadError) {
    return (
      <div className="app-shell" data-theme={theme}>
        <div style={{ margin: 'auto', padding: 40, textAlign: 'center', color: 'var(--danger)' }}>
          <h2>对战核心初始化失败</h2>
          <p>{loadError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell" data-theme={theme}>
      <header className="topbar">
        <div className="brand">
          <span className="pokeball-dot" />
          <span>{isPixel ? 'POKEMON ARENA TEST' : '宝可梦全图鉴对战测试版'}</span>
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

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <UpdateCheckButton endpoint="/api/arena/update/check" showToast={showToast} />
          <button
            type="button"
            className="theme-toggle"
            title="一键切换【现代洛托姆终端】与【怀旧像素掌机】双套 UI"
            onClick={() => setTheme(isPixel ? 'modern' : 'pixel')}
          >
            {isPixel ? <Monitor size={14} /> : <Gamepad2 size={14} />}
            <span>{isPixel ? '像素掌机 → 切现代' : '现代终端 → 切像素'}</span>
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
            isPixel={isPixel}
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
            isPixel={isPixel}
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
