import React, { useMemo, useState } from 'react';
import { Globe, Users, ShieldAlert, MapPin, Swords, Search, X, Map as MapIcon } from 'lucide-react';
import { api } from '../api';
import { useAppStore } from '../store';
import { RegionMapViewer } from './RegionMapViewer';

export const WorldView: React.FC = () => {
  const { worldData, currentSave, setCurrentSave, startQuickBattle, showToast, setTab } = useAppStore();
  const [section, setSection] = useState<'map' | 'regions' | 'characters' | 'factions'>('map');
  const [charQuery, setCharQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState('');
  const [tierFilter, setTierFilter] = useState('');
  const [detailModal, setDetailModal] = useState<{ title: string; subtitle?: string; content: string; actionLabel?: string; onAction?: () => void } | null>(null);

  const regions = worldData?.regions || [];
  const specialLocations = worldData?.specialLocations || [];
  const characters = worldData?.characters || [];
  const factions = worldData?.factions || [];

  const filteredChars = useMemo(() => {
    const q = charQuery.trim().toLowerCase();
    return characters.filter((c: any) => {
      if (regionFilter && c.region !== regionFilter) return false;
      if (tierFilter && c.tier !== tierFilter) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.title.toLowerCase().includes(q) && !(c.keys || []).join(' ').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [characters, charQuery, regionFilter, tierFilter]);

  const travelTo = async (regionName: string, locationName: string) => {
    if (!currentSave) return;
    const updated = await api.saveGame({
      ...currentSave,
      state: {
        ...currentSave.state,
        environment: {
          ...currentSave.state.environment,
          region: regionName,
          location: locationName,
        },
      },
    });
    setCurrentSave(updated);
    showToast(`已启程前往【${regionName} · ${locationName}】！`);
    setDetailModal(null);
    setTab('story');
  };

  const challengeCharacter = async (char: any) => {
    setDetailModal(null);
    const kind = char.tier === '冠军' ? 'champion' : char.tier === '天王' ? 'e4' : char.tier === '馆主' ? 'gym' : 'trainer';
    const auraId =
      char.name.includes('小刚') ? 'aura_brock' :
      char.name.includes('小霞') ? 'aura_misty' :
      char.name.includes('阿桔') ? 'aura_koga' :
      char.name.includes('希巴') ? 'aura_bruno' :
      char.name.includes('科拿') ? 'aura_lorelei' :
      char.name.includes('渡') ? 'aura_lance' :
      char.name.includes('竹兰') || char.name.includes('希罗娜') ? 'aura_cynthia' :
      'aura_rookie';

    await startQuickBattle({
      kind,
      opponentName: char.name,
      opponentTitle: `${char.region} · ${char.tier}`,
      auraId,
      speciesIds:
        char.tier === '冠军'
          ? ['garchomp', 'milotic', 'lucario']
          : char.tier === '天王'
            ? ['dragonite', 'scizor', 'gardevoir']
            : ['starmie', 'gyarados'],
    });
  };

  return (
    <div className="page-scroll">
      <div style={{ maxWidth: 1280, margin: '0 auto' }}>
        <div className="page-canvas-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          <div>
            <h2 style={{ margin: 0, color: 'var(--text-on-app)' }}>🗺️ 全地区 · 全人物 · 全势力百科（清洗自 14.5 完整世界书）</h2>
            <div style={{ fontSize: 12.5, color: 'var(--text-on-app-secondary)' }}>
              已自动剔除 ACU 存档残留 · 共收录 {regions.length} 大地区、{specialLocations.length} 处特别地标、{characters.length} 位原作人物与 {factions.length} 大势力
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button className={`btn ${section === 'map' ? 'btn-primary' : ''}`} onClick={() => setSection('map')}>
              <MapIcon size={14} /> 互动大地图
            </button>
            <button className={`btn ${section === 'regions' ? 'btn-primary' : ''}`} onClick={() => setSection('regions')}>
              <Globe size={14} /> 全地区 ({regions.length + specialLocations.length})
            </button>
            <button className={`btn ${section === 'characters' ? 'btn-primary' : ''}`} onClick={() => setSection('characters')}>
              <Users size={14} /> 全人物 ({characters.length})
            </button>
            <button className={`btn ${section === 'factions' ? 'btn-primary' : ''}`} onClick={() => setSection('factions')}>
              <ShieldAlert size={14} /> 势力组织 ({factions.length})
            </button>
          </div>
        </div>

        {section === 'map' && <RegionMapViewer />}

        {section === 'regions' && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: 12 }}>
              {regions.map((r: any) => (
                <div
                  key={r.id}
                  className="card"
                  style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8, cursor: 'pointer' }}
                  onClick={() =>
                    setDetailModal({
                      title: r.name,
                      subtitle: `地标关键词：${(r.keys || []).slice(0, 8).join(' / ')}`,
                      content: r.content,
                      actionLabel: `✈️ 前往 ${r.name}`,
                      onAction: () => travelTo(r.name, r.keys?.[2] || `${r.name}中心城镇`),
                    })
                  }
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: 16 }}>{r.name}</strong>
                    <span className="tag-badge">
                      <MapPin size={11} /> {r.keys?.length || 0} 地标
                    </span>
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                    {r.summary}...
                  </div>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 'auto' }}>
                    {(r.keys || []).slice(0, 5).map((k: string) => (
                      <span key={k} className="tag-badge" style={{ fontSize: 10.5 }}>
                        {k}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <h3 className="page-canvas-header" style={{ marginTop: 22, marginBottom: 10, color: 'var(--text-on-app)' }}>✨ 剧场版与特殊地点</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))', gap: 12 }}>
              {specialLocations.map((loc: any) => (
                <div
                  key={loc.id}
                  className="card"
                  style={{ padding: 13, cursor: 'pointer' }}
                  onClick={() =>
                    setDetailModal({
                      title: loc.name,
                      subtitle: `所属区域：${loc.region}`,
                      content: loc.content,
                      actionLabel: `✈️ 前往 ${loc.name}`,
                      onAction: () => travelTo(loc.region, loc.name),
                    })
                  }
                >
                  <strong style={{ fontSize: 15 }}>{loc.name}</strong>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
                    {loc.content.slice(0, 110)}...
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {section === 'characters' && (
          <>
            <div className="card" style={{ padding: 12, display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
              <div style={{ flex: '1 1 240px', position: 'relative' }}>
                <Search size={15} style={{ position: 'absolute', left: 10, top: 10, opacity: 0.6 }} />
                <input
                  className="input"
                  style={{ paddingLeft: 32 }}
                  placeholder="搜索人物名或城镇（如 竹兰 / 莎莉娜 / 小霞 / 坂木 / 奇树）..."
                  value={charQuery}
                  onChange={e => setCharQuery(e.target.value)}
                />
              </div>
              <select className="select" style={{ width: 150 }} value={regionFilter} onChange={e => setRegionFilter(e.target.value)}>
                <option value="">全部地区</option>
                {['关都', '城都', '丰缘', '神奥', '合众', '卡洛斯', '阿罗拉', '伽勒尔', '帕底亚', '跨地区/其他'].map(r => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <select className="select" style={{ width: 140 }} value={tierFilter} onChange={e => setTierFilter(e.target.value)}>
                <option value="">全部身份</option>
                {['冠军', '天王', '馆主', '劲敌', '反派/组织', '学者/导师', '重要人物'].map(t => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(235px, 1fr))', gap: 10 }}>
              {filteredChars.map((c: any) => (
                <div
                  key={c.id}
                  className="card"
                  style={{ padding: 12, cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 6 }}
                  onClick={() =>
                    setDetailModal({
                      title: c.name,
                      subtitle: `${c.region} · ${c.tier}${c.subtitle ? ` · ${c.subtitle}` : ''}`,
                      content: c.content,
                      actionLabel: `⚔️ 向 ${c.name} 发起切磋对战`,
                      onAction: () => challengeCharacter(c),
                    })
                  }
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <strong style={{ fontSize: 14.5 }}>{c.name}</strong>
                    <span className="tag-badge" style={{ fontSize: 10.5 }}>{c.tier}</span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--accent)' }}>
                    {c.region}{c.subtitle ? ` · ${c.subtitle}` : ''}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {c.content.slice(0, 76).replace(/\n/g, ' ')}...
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {section === 'factions' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 12 }}>
            {factions.map((fac: any) => (
              <div
                key={fac.id}
                className="card"
                style={{ padding: 14, cursor: 'pointer' }}
                onClick={() =>
                  setDetailModal({
                    title: fac.name,
                    subtitle: `活跃地区：${fac.region}`,
                    content: fac.content,
                  })
                }
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: 15 }}>{fac.name}</strong>
                  <span className="tag-badge">{fac.region}</span>
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 8, lineHeight: 1.6 }}>
                  {fac.content.slice(0, 140)}...
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {detailModal && (
        <div className="modal-backdrop" onClick={() => setDetailModal(null)}>
          <div className="modal-panel" onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div>
                <h2 style={{ margin: 0 }}>{detailModal.title}</h2>
                {detailModal.subtitle && (
                  <div style={{ fontSize: 12.5, color: 'var(--accent)', marginTop: 4 }}>{detailModal.subtitle}</div>
                )}
              </div>
              <button className="btn" style={{ padding: 6 }} onClick={() => setDetailModal(null)}>
                <X size={16} />
              </button>
            </div>

            <pre
              style={{
                marginTop: 14,
                fontFamily: 'var(--font-main)',
                fontSize: 13,
                lineHeight: 1.75,
                whiteSpace: 'pre-wrap',
                color: 'var(--text-primary)',
              }}
            >
              {detailModal.content}
            </pre>

            {detailModal.actionLabel && detailModal.onAction && (
              <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end' }}>
                <button className="btn btn-primary" onClick={detailModal.onAction}>
                  <Swords size={14} /> {detailModal.actionLabel}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
