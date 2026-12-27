import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Compass,
  Crosshair,
  Eye,
  EyeOff,
  MapPin,
  Minus,
  Navigation,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { api } from '../api';
import { useAppStore } from '../store';

const CDN_BASE = 'https://cdn.jsdelivr.net/gh/xianjiu0926/Pokemon@main/';
const RAW_BASE = 'https://raw.githubusercontent.com/xianjiu0926/Pokemon/main/';

interface MapSpot {
  name: string;
  alias?: string;
  x: number;
  y: number;
  cat: 'town' | 'road' | 'special';
  islandIdx?: number;
  islandName?: string;
}

interface MapIsland {
  name: string;
  img?: string;
  x: number;
  y: number;
  towns?: { name: string; alias?: string; x: number; y: number }[];
  roads?: { name: string; alias?: string; x: number; y: number }[];
  specials?: { name: string; alias?: string; x: number; y: number }[];
}

interface RegionMapData {
  name: string;
  img: string;
  towns?: { name: string; alias?: string; x: number; y: number }[];
  roads?: { name: string; alias?: string; x: number; y: number }[];
  specials?: { name: string; alias?: string; x: number; y: number }[];
  islands?: MapIsland[];
}

function cnNumToInt(s: string): number | null {
  if (/^\d+$/.test(s)) return parseInt(s, 10);
  if (!/^[零〇一二两三四五六七八九十百千万]+$/.test(s)) return null;
  const m: Record<string, number> = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
  const u: Record<string, number> = { 十: 10, 百: 100, 千: 1000, 万: 10000 };
  let total = 0;
  let section = 0;
  let num = 0;
  for (const c of s) {
    if (m[c] !== undefined) num = m[c];
    else if (u[c] !== undefined) {
      if (u[c] === 10000) {
        section = (section + num) * 10000;
        total += section;
        section = 0;
        num = 0;
      } else {
        if (num === 0) num = 1;
        section += num * u[c];
        num = 0;
      }
    }
  }
  return total + section + num;
}

function normLoc(s: string): string {
  return String(s || '')
    .trim()
    .replace(/[零〇一二两三四五六七八九十百千万]+/g, x => {
      const v = cnNumToInt(x);
      return v === null ? x : String(v);
    });
}

function spotKeywords(sp: { name: string; alias?: string }): string[] {
  const raw = [sp.name, ...(sp.alias ? sp.alias.split(/[|｜、/／]+/) : [])];
  return raw.map(normLoc).filter(Boolean);
}

function locNameHit(base: string, sub: string): boolean {
  if (!base || !sub) return false;
  let i = base.indexOf(sub);
  while (i >= 0) {
    const b = i > 0 ? base.charAt(i - 1) : '';
    const a = i + sub.length < base.length ? base.charAt(i + sub.length) : '';
    const cutHead = /\d/.test(sub.charAt(0)) && /\d/.test(b);
    const cutTail = /\d/.test(sub.charAt(sub.length - 1)) && /\d/.test(a);
    if (!cutHead && !cutTail) return true;
    i = base.indexOf(sub, i + 1);
  }
  return false;
}

function collectSpots(src: { towns?: any[]; roads?: any[]; specials?: any[] }): MapSpot[] {
  const out: MapSpot[] = [];
  for (const s of src.towns || []) out.push({ ...s, cat: 'town' });
  for (const s of src.roads || []) out.push({ ...s, cat: 'road' });
  for (const s of src.specials || []) out.push({ ...s, cat: 'special' });
  return out;
}

function findMatchingSpot(spots: MapSpot[], loc: string): MapSpot | null {
  const l = normLoc(loc);
  if (!l) return null;
  for (const sp of spots) {
    if (spotKeywords(sp).includes(l)) return sp;
  }
  for (const sp of spots) {
    for (const kw of spotKeywords(sp)) {
      if (kw.length >= 2 && (locNameHit(l, kw) || locNameHit(kw, l))) return sp;
    }
  }
  return null;
}

interface SpecialStageShortcut {
  id: string;
  icon: string;
  label: string;
  regionName?: string;
  islandName?: string;
  spotName?: string;
  travelRegion: string;
  travelLocation: string;
  desc: string;
  awardHint: string;
}

const SPECIAL_STAGE_SHORTCUTS: SpecialStageShortcut[] = [
  {
    id: 'alto_mare',
    icon: '💧',
    label: '水都奥多马雷',
    regionName: '城都',
    spotName: '奥多马雷',
    travelRegion: '城都地区',
    travelLocation: '水都奥多马雷',
    desc: '水上迷宫运河之城，可参加运河水上竞速赛、邂逅拉帝亚斯/拉帝欧斯并探访秘密花园与心之水滴。',
    awardHint: '水都心之水滴纪念章',
  },
  {
    id: 'orudoran',
    icon: '💠',
    label: '欧鲁德朗城 & 初始之树',
    regionName: '关都',
    spotName: '欧鲁德朗城',
    travelRegion: '关都地区',
    travelLocation: '欧鲁德朗城',
    desc: '波导勇者亚朗传说的古堡，每年举办古装波导庆典；城外矗立着由梦幻与雷吉三神柱守护的世界初始之树。',
    awardHint: '波导勇者纪念章',
  },
  {
    id: 'orange_islands',
    icon: '🌴',
    label: '橘子群岛',
    regionName: '关都',
    islandName: '橘子群岛',
    travelRegion: '橘子群岛',
    travelLocation: '柑橘岛',
    desc: '热带群岛南十字星四道馆（小茜/丹帝/阿义/琉璃）与橘子联盟首席训练家勇次的专属舞台。',
    awardHint: '橘子群岛南十字星奖杯',
  },
  {
    id: 'battle_frontier',
    icon: '🗼',
    label: '对战开拓区',
    regionName: '城都',
    spotName: '对战开拓区',
    travelRegion: '城都地区',
    travelLocation: '对战开拓区',
    desc: '汇聚对战塔、工厂、金字塔等顶尖设施的高阶竞技圣地，可挑战达拉、莉拉、神代、桄榔等开拓首脑。',
    awardHint: '开拓象征 / 开拓印花',
  },
  {
    id: 'fula_city',
    icon: '🍃',
    label: '风来城（风节）',
    travelRegion: '风来城',
    travelLocation: '风来城 · 圣火广场',
    desc: '依赖风力与洛奇亚之风运转的滨海小城，举办热闹的风节捉宝大会，隐藏着幻之宝可梦捷拉奥拉与永燃圣火事件。',
    awardHint: '风来城永火之风纪念章',
  },
  {
    id: 'orre_region',
    icon: '🔮',
    label: '欧雷地区（暗影）',
    travelRegion: '欧雷地区',
    travelLocation: '法纳克市',
    desc: '黄沙漫天、几乎无野生宝可梦的外传沙漠大区，暗影兵团密码团出没，可在阿盖特村圣石祭坛净化暗影宝可梦。',
    awardHint: '欧雷净化者纪念章',
  },
  {
    id: 'ranger_regions',
    icon: '🧭',
    label: '巡护员地区',
    travelRegion: '菲欧雷地区',
    travelLocation: '秋风镇 · 巡护员联盟',
    desc: '菲欧雷 / 阿尔米亚 / 奥卜利比亚三大巡护员舞台，以捕猎游标与自然协作守护生态、协助传说宝可梦。',
    awardHint: '自然保护 / 巡护员特别功勋',
  },
];

interface RegionMapViewerProps {
  compact?: boolean;
  onCloseModal?: () => void;
}

export const RegionMapViewer: React.FC<RegionMapViewerProps> = ({ compact = false, onCloseModal }) => {
  const { currentSave, config, setCurrentSave, setPendingStoryDraft, setTab, showToast } = useAppStore();
  const [maps, setMaps] = useState<RegionMapData[]>([]);
  const [regionsIndex, setRegionsIndex] = useState<Record<string, string>>({});
  const [activeRegion, setActiveRegion] = useState('');
  const [subIslandIdx, setSubIslandIdx] = useState<number>(-1);
  const [showSpots, setShowSpots] = useState(true);
  const [catFilter, setCatFilter] = useState({ town: true, road: false, special: false });
  const [labelSize, setLabelSize] = useState(11);
  const [selectedSpot, setSelectedSpot] = useState<MapSpot | null>(null);
  const [selectedSpecialStage, setSelectedSpecialStage] = useState<SpecialStageShortcut | null>(null);
  const pendingSpotJumpRef = useRef<MapSpot | null>(null);
  const [imgFallback, setImgFallback] = useState(false);

  // Pan & zoom transform state
  const [scale, setScale] = useState(1);
  const [tx, setTx] = useState(0);
  const [ty, setTy] = useState(0);
  const draggingRef = useRef<{ active: boolean; sx: number; sy: number; ox: number; oy: number }>({
    active: false,
    sx: 0,
    sy: 0,
    ox: 0,
    oy: 0,
  });

  const curRegionRaw = currentSave?.state.environment.region || '';
  const curLocationRaw = currentSave?.state.environment.location || '';

  useEffect(() => {
    api
      .getWorldMaps()
      .then(res => {
        const list = res.maps || [];
        setMaps(list);
        setRegionsIndex(res.regions || {});
        if (list.length > 0) {
          // Auto-select player's current region
          const cleanReg = curRegionRaw.replace(/地区|地方/g, '').trim();
          const direct = list.find(m => m.name === cleanReg || curRegionRaw.includes(m.name));
          if (direct) {
            setActiveRegion(direct.name);
          } else {
            // Try matching location against regionsIndex or all map spots
            const headLoc = curLocationRaw.split(/[·・\-－—\s]+/)[0]?.trim() || curLocationRaw;
            const byIdx = res.regions?.[curLocationRaw] || res.regions?.[headLoc];
            const foundByIdx = byIdx ? list.find(m => m.name === byIdx) : undefined;
            setActiveRegion(foundByIdx?.name || list[0].name);
          }
        }
      })
      .catch(() => {});
  }, [curRegionRaw, curLocationRaw]);

  const activeMap = useMemo(
    () => maps.find(m => m.name === activeRegion) || maps[0] || null,
    [maps, activeRegion],
  );

  const activeIsland: MapIsland | null = useMemo(() => {
    if (!activeMap?.islands || subIslandIdx < 0) return null;
    return activeMap.islands[subIslandIdx] || null;
  }, [activeMap, subIslandIdx]);

  // Reset transform when switching region/island
  useEffect(() => {
    setScale(1);
    setTx(0);
    setTy(0);
    setImgFallback(false);
    if (pendingSpotJumpRef.current) {
      setSelectedSpot(pendingSpotJumpRef.current);
      pendingSpotJumpRef.current = null;
    } else {
      setSelectedSpot(null);
    }
  }, [activeRegion, subIslandIdx]);

  // Determine if current player location matches a spot in the current map view
  const detectedPlayerLocation = useMemo(() => {
    if (!activeMap || !curLocationRaw) return { spot: null as MapSpot | null, islandIdx: -1, regionMatches: false };
    const cleanCurReg = curRegionRaw.replace(/地区|地方/g, '').trim();
    const headLoc = curLocationRaw.split(/[·・\-－—\s]+/)[0]?.trim() || curLocationRaw;
    const mappedReg = regionsIndex[curLocationRaw] || regionsIndex[headLoc] || cleanCurReg;
    const regionMatches = !mappedReg || mappedReg === activeMap.name || activeMap.name.includes(mappedReg);

    if (!regionMatches) return { spot: null, islandIdx: -1, regionMatches: false };

    if (activeIsland) {
      const sp = findMatchingSpot(collectSpots(activeIsland), curLocationRaw);
      return { spot: sp, islandIdx: subIslandIdx, regionMatches: true };
    }

    const mainSpot = findMatchingSpot(collectSpots(activeMap), curLocationRaw);
    if (mainSpot) return { spot: mainSpot, islandIdx: -1, regionMatches: true };

    if (activeMap.islands) {
      for (let i = 0; i < activeMap.islands.length; i++) {
        const is = activeMap.islands[i];
        if (locNameHit(normLoc(curLocationRaw), normLoc(is.name))) {
          return { spot: { name: is.name, x: is.x, y: is.y, cat: 'town', islandIdx: i, islandName: is.name }, islandIdx: i, regionMatches: true };
        }
        const sp = findMatchingSpot(collectSpots(is), curLocationRaw);
        if (sp) return { spot: { ...sp, islandIdx: i, islandName: is.name }, islandIdx: i, regionMatches: true };
      }
    }
    return { spot: null, islandIdx: -1, regionMatches: true };
  }, [activeMap, activeIsland, subIslandIdx, curLocationRaw, curRegionRaw, regionsIndex]);

  const currentViewSpots = useMemo(() => {
    if (!activeMap) return [];
    if (activeIsland) return collectSpots(activeIsland);
    return collectSpots(activeMap);
  }, [activeMap, activeIsland]);

  const visibleSpots = useMemo(() => {
    if (!showSpots) return [];
    return currentViewSpots.filter(sp => catFilter[sp.cat]);
  }, [currentViewSpots, showSpots, catFilter]);

  const currentImgPath = activeIsland?.img || activeMap?.img || '';
  const currentImgUrl = currentImgPath
    ? `${imgFallback ? RAW_BASE : CDN_BASE}${encodeURI(currentImgPath)}`
    : '';

  const resetView = () => {
    setScale(1);
    setTx(0);
    setTy(0);
  };

  const adjustZoom = (factor: number) => {
    setScale(s => Math.max(0.85, Math.min(5, Number((s * factor).toFixed(2)))));
  };

  const handlePlanTravel = (spotName: string) => {
    const regTitle = activeMap ? `${activeMap.name}地区` : curRegionRaw || '当前地区';
    const subPrefix = activeIsland ? `${activeIsland.name} · ` : '';
    setPendingStoryDraft(`我查看了地区地图，决定启程前往【${regTitle} · ${subPrefix}${spotName}】。`);
    showToast(`已将前往「${spotName}」的意向填入行动框！`);
    setSelectedSpot(null);
    if (onCloseModal) onCloseModal();
    setTab('story');
  };

  const handleCheatTeleport = async (spotName: string) => {
    if (!currentSave || !activeMap) return;
    const regTitle = `${activeMap.name}地区`;
    const fullLoc = activeIsland ? `${activeIsland.name} · ${spotName}` : spotName;
    const updated = await api.saveGame({
      ...currentSave,
      state: {
        ...currentSave.state,
        environment: {
          ...currentSave.state.environment,
          region: regTitle,
          location: fullLoc,
        },
      },
    });
    setCurrentSave(updated);
    showToast(`[作弊瞬移] 已抵达【${regTitle} · ${fullLoc}】！`);
    setSelectedSpot(null);
    if (onCloseModal) onCloseModal();
    setTab('story');
  };

  const handleJumpSpecialStage = (stage: SpecialStageShortcut) => {
    setSelectedSpecialStage(stage);
    if (stage.regionName) {
      const targetMap = maps.find(m => m.name === stage.regionName);
      if (targetMap) {
        if (stage.islandName && targetMap.islands) {
          const idx = targetMap.islands.findIndex(is => is.name.includes(stage.islandName!));
          setActiveRegion(targetMap.name);
          setSubIslandIdx(idx >= 0 ? idx : -1);
          setSelectedSpot(null);
          return;
        }
        const spots = collectSpots(targetMap);
        const hit = stage.spotName ? spots.find(sp => sp.name === stage.spotName || sp.name.includes(stage.spotName!)) : null;
        setShowSpots(true);
        if (hit && hit.cat === 'special') {
          setCatFilter(f => ({ ...f, special: true }));
        }
        if (targetMap.name === activeRegion && subIslandIdx === -1) {
          setSelectedSpot(hit || null);
        } else {
          pendingSpotJumpRef.current = hit || null;
          setActiveRegion(targetMap.name);
          setSubIslandIdx(-1);
        }
        return;
      }
    }
    setSelectedSpot(null);
  };

  const handlePlanSpecialTravel = (stage: SpecialStageShortcut) => {
    setPendingStoryDraft(`我决定跨越航线/旅途，启程前往剧场版与特别舞台【${stage.travelRegion} · ${stage.travelLocation}】！`);
    showToast(`已将前往「${stage.label}」的意向填入行动框（将自动唤醒对应世界书设定）！`);
    setSelectedSpecialStage(null);
    if (onCloseModal) onCloseModal();
    setTab('story');
  };

  const handleCheatSpecialTeleport = async (stage: SpecialStageShortcut) => {
    if (!currentSave) return;
    const updated = await api.saveGame({
      ...currentSave,
      state: {
        ...currentSave.state,
        environment: {
          ...currentSave.state.environment,
          region: stage.travelRegion,
          location: stage.travelLocation,
        },
      },
    });
    setCurrentSave(updated);
    showToast(`[作弊瞬移] 已抵达【${stage.travelRegion} · ${stage.travelLocation}】！`);
    setSelectedSpecialStage(null);
    if (onCloseModal) onCloseModal();
    setTab('story');
  };

  if (maps.length === 0) {
    return (
      <div className="card" style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>
        正在载入全地区高清地图数据……
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* Top Region Tabs + Sub-Island Back Button */}
      <div className="card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
            {maps.map(m => {
              const isPlayerHere =
                curRegionRaw.includes(m.name) ||
                regionsIndex[curLocationRaw] === m.name ||
                regionsIndex[curLocationRaw.split(/[·・\-－—\s]+/)[0]?.trim() || ''] === m.name;
              return (
                <button
                  key={m.name}
                  type="button"
                  className={`btn ${activeRegion === m.name ? 'btn-primary' : ''}`}
                  style={{ padding: '4px 10px', fontSize: 12 }}
                  onClick={() => {
                    setActiveRegion(m.name);
                    setSubIslandIdx(-1);
                  }}
                >
                  {m.name}
                  {isPlayerHere && <span style={{ marginLeft: 3 }}>📍</span>}
                </button>
              );
            })}
          </div>

          {activeIsland && (
            <button
              type="button"
              className="btn btn-gold"
              style={{ padding: '4px 10px', fontSize: 12 }}
              onClick={() => setSubIslandIdx(-1)}
            >
              <ArrowLeft size={13} /> 返回{activeMap?.name}大图
            </button>
          )}
        </div>

        {/* Movie & Spin-off Special Stage Quick Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            flexWrap: 'wrap',
            paddingTop: 6,
            borderTop: '1px dashed var(--border-color)',
          }}
        >
          <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--accent)', marginRight: 2 }}>
            🎬 剧场版与特殊舞台速达：
          </span>
          {SPECIAL_STAGE_SHORTCUTS.map(st => (
            <button
              key={st.id}
              type="button"
              className={`btn ${selectedSpecialStage?.id === st.id ? 'btn-gold' : ''}`}
              style={{ padding: '2px 8px', fontSize: 11 }}
              title={st.desc}
              onClick={() => handleJumpSpecialStage(st)}
            >
              {st.icon} {st.label}
            </button>
          ))}
        </div>

        {selectedSpecialStage && (
          <div
            style={{
              padding: '8px 10px',
              borderRadius: 8,
              background: 'var(--bg-subtle)',
              border: '1px solid var(--accent)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
              fontSize: 12,
            }}
          >
            <div style={{ flex: 1, minWidth: 240 }}>
              <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span>{selectedSpecialStage.icon} {selectedSpecialStage.label}</span>
                <span className="tag-badge" style={{ fontSize: 10.5 }}>🏅 限定荣誉：{selectedSpecialStage.awardHint}</span>
                {!selectedSpecialStage.regionName && (
                  <span className="tag-badge" style={{ fontSize: 10.5 }}>📖 独立剧情舞台（无独立贴图）</span>
                )}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3, lineHeight: 1.45 }}>
                {selectedSpecialStage.desc}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: '4px 10px', fontSize: 11.5 }}
                onClick={() => handlePlanSpecialTravel(selectedSpecialStage)}
              >
                <Navigation size={12} /> 填入前往行动
              </button>
              {config.cheatMode && currentSave && (
                <button
                  type="button"
                  className="btn btn-gold"
                  style={{ padding: '4px 10px', fontSize: 11.5 }}
                  onClick={() => handleCheatSpecialTeleport(selectedSpecialStage)}
                >
                  ✈️ [作弊] 瞬移到此舞台
                </button>
              )}
              <button
                type="button"
                className="btn"
                style={{ padding: '3px 6px' }}
                onClick={() => setSelectedSpecialStage(null)}
              >
                <X size={12} />
              </button>
            </div>
          </div>
        )}

        {/* Map Filter & Zoom Controls */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: 12 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
            <button
              type="button"
              className={`btn ${showSpots ? 'btn-primary' : ''}`}
              style={{ padding: '3px 9px', fontSize: 11.5 }}
              onClick={() => setShowSpots(v => !v)}
            >
              {showSpots ? <><Eye size={12} /> 显示地标</> : <><EyeOff size={12} /> 隐藏地标</>}
            </button>
            {showSpots && currentViewSpots.length > 0 && (
              <>
                <button
                  type="button"
                  className={`btn ${catFilter.town ? 'btn-gold' : ''}`}
                  style={{ padding: '3px 8px', fontSize: 11.5 }}
                  onClick={() => setCatFilter(f => ({ ...f, town: !f.town }))}
                >
                  🏙 城镇
                </button>
                <button
                  type="button"
                  className={`btn ${catFilter.road ? 'btn-gold' : ''}`}
                  style={{ padding: '3px 8px', fontSize: 11.5 }}
                  onClick={() => setCatFilter(f => ({ ...f, road: !f.road }))}
                >
                  🛣 道路
                </button>
                <button
                  type="button"
                  className={`btn ${catFilter.special ? 'btn-gold' : ''}`}
                  style={{ padding: '3px 8px', fontSize: 11.5 }}
                  onClick={() => setCatFilter(f => ({ ...f, special: !f.special }))}
                >
                  ✨ 特殊地点
                </button>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginLeft: 4, fontSize: 11, color: 'var(--text-secondary)' }}>
                  字号
                  <input
                    type="range"
                    min={8}
                    max={18}
                    value={labelSize}
                    onChange={e => setLabelSize(Number(e.target.value))}
                    style={{ width: 64 }}
                  />
                </label>
              </>
            )}
          </div>

          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <button type="button" className="btn" style={{ padding: '3px 7px' }} title="缩小" onClick={() => adjustZoom(0.8)}>
              <Minus size={13} />
            </button>
            <span style={{ fontSize: 11.5, minWidth: 42, textAlign: 'center', fontFamily: 'monospace' }}>
              {Math.round(scale * 100)}%
            </span>
            <button type="button" className="btn" style={{ padding: '3px 7px' }} title="放大" onClick={() => adjustZoom(1.25)}>
              <Plus size={13} />
            </button>
            <button type="button" className="btn" style={{ padding: '3px 8px', fontSize: 11.5 }} title="复位视角" onClick={resetView}>
              <RotateCcw size={12} /> 复位
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Pannable / Zoomable Map Stage */}
      <div
        className="region-map-viewport"
        style={{ height: compact ? 'min(58vh, 520px)' : 'min(66vh, 620px)' }}
        onWheel={e => {
          e.preventDefault();
          adjustZoom(e.deltaY < 0 ? 1.15 : 0.87);
        }}
        onPointerDown={e => {
          if ((e.target as HTMLElement).closest('button, .region-map-spot, .region-map-island, .region-map-popover')) return;
          draggingRef.current = { active: true, sx: e.clientX, sy: e.clientY, ox: tx, oy: ty };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={e => {
          if (!draggingRef.current.active) return;
          setTx(draggingRef.current.ox + (e.clientX - draggingRef.current.sx));
          setTy(draggingRef.current.oy + (e.clientY - draggingRef.current.sy));
        }}
        onPointerUp={() => {
          draggingRef.current.active = false;
        }}
        onDoubleClick={resetView}
      >
        <div
          className="region-map-canvas"
          style={{
            transform: `translate(${tx}px, ${ty}px) scale(${scale})`,
          }}
        >
          <div className="region-map-stage">
            {currentImgUrl ? (
              <img
                src={currentImgUrl}
                alt={activeIsland?.name || activeMap?.name}
                className="region-map-img"
                draggable={false}
                onError={() => {
                  if (!imgFallback) setImgFallback(true);
                }}
              />
            ) : (
              <div style={{ padding: 60, color: 'var(--text-muted)' }}>该区域暂无子地图图片</div>
            )}

            {/* Sub-island / Sub-map clickable portals on main region map */}
            {!activeIsland &&
              activeMap?.islands?.map((is, idx) => {
                const isHere = detectedPlayerLocation.islandIdx === idx;
                return (
                  <button
                    key={is.name}
                    type="button"
                    className={`region-map-island ${isHere ? 'here' : ''}`}
                    style={{ left: `${is.x}%`, top: `${is.y}%`, fontSize: `${Math.max(10, labelSize)}px` }}
                    title={is.img ? `点击进入 ${is.name} 子地图` : `${is.name}（点击规划前往）`}
                    onClick={e => {
                      e.stopPropagation();
                      if (is.img) {
                        setSubIslandIdx(idx);
                      } else {
                        setSelectedSpot({ name: is.name, x: is.x, y: is.y, cat: 'special' });
                      }
                    }}
                  >
                    <Compass size={11} /> {is.name}
                    {is.img ? ' ▸' : ''}
                    {isHere ? ' 📍' : ''}
                  </button>
                );
              })}

            {/* Clickable Town / Road / Special Spot Labels */}
            {visibleSpots.map(sp => {
              const isHere =
                detectedPlayerLocation.spot &&
                detectedPlayerLocation.islandIdx === (activeIsland ? subIslandIdx : -1) &&
                normLoc(detectedPlayerLocation.spot.name) === normLoc(sp.name);
              if (isHere) return null; // rendered as pulsing player pin below
              return (
                <button
                  key={`${sp.cat}_${sp.name}_${sp.x}_${sp.y}`}
                  type="button"
                  className={`region-map-spot cat-${sp.cat} ${selectedSpot?.name === sp.name ? 'active' : ''}`}
                  style={{ left: `${sp.x}%`, top: `${sp.y}%`, fontSize: `${labelSize}px` }}
                  onClick={e => {
                    e.stopPropagation();
                    setSelectedSpot(sp);
                  }}
                >
                  {sp.name}
                </button>
              );
            })}

            {/* Current Player Location Pulsing Pin */}
            {detectedPlayerLocation.spot &&
              (activeIsland
                ? detectedPlayerLocation.islandIdx === subIslandIdx
                : detectedPlayerLocation.islandIdx === -1) && (
                <div
                  className="region-map-player-pin"
                  style={{
                    left: `${detectedPlayerLocation.spot.x}%`,
                    top: `${detectedPlayerLocation.spot.y}%`,
                  }}
                  title={`当前位置：${detectedPlayerLocation.spot.name}`}
                >
                  <div className="region-map-pin-label" style={{ fontSize: `${Math.max(11, labelSize + 1)}px` }}>
                    📍 {detectedPlayerLocation.spot.name}
                  </div>
                  <span className="region-map-pin-dot" />
                </div>
              )}
          </div>
        </div>

        {/* Floating Spot Action Popover */}
        {selectedSpot && (
          <div className="card region-map-popover" onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div>
                <strong style={{ fontSize: 13.5 }}>
                  <MapPin size={13} style={{ verticalAlign: 'middle', color: 'var(--accent)' }} /> {selectedSpot.name}
                </strong>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {activeMap?.name}地区{activeIsland ? ` · ${activeIsland.name}` : ''} ·{' '}
                  {selectedSpot.cat === 'town' ? '城镇' : selectedSpot.cat === 'road' ? '道路' : '特殊地点'}
                </div>
              </div>
              <button type="button" className="btn" style={{ padding: '2px 6px' }} onClick={() => setSelectedSpot(null)}>
                <X size={13} />
              </button>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: '4px 10px', fontSize: 12 }}
                onClick={() => handlePlanTravel(selectedSpot.name)}
              >
                <Navigation size={12} /> 填入前往行动
              </button>
              {config.cheatMode && currentSave && (
                <button
                  type="button"
                  className="btn btn-gold"
                  style={{ padding: '4px 10px', fontSize: 12 }}
                  onClick={() => handleCheatTeleport(selectedSpot.name)}
                >
                  ✈️ [作弊] 立即瞬移到此地
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Status & Hint Footer */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: 12, color: 'var(--text-secondary)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Crosshair size={13} color="var(--accent)" />
          <span>
            当前存档位置：<strong>{curRegionRaw || '未设定'} · {curLocationRaw || '未知'}</strong>
            {detectedPlayerLocation.spot && detectedPlayerLocation.islandIdx >= 0 && !activeIsland && activeMap?.islands?.[detectedPlayerLocation.islandIdx] && (
              <button
                type="button"
                className="btn"
                style={{ marginLeft: 8, padding: '2px 8px', fontSize: 11 }}
                onClick={() => setSubIslandIdx(detectedPlayerLocation.islandIdx)}
              >
                定位到 {activeMap.islands[detectedPlayerLocation.islandIdx].name} 子图 ▸
              </button>
            )}
          </span>
        </div>
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          鼠标拖拽平移 · 滚轮缩放 · 双击复位 · 点击任意地标可规划前往
        </span>
      </div>
    </div>
  );
};
