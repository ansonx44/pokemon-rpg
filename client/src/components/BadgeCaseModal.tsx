import React, { useEffect, useMemo, useState } from 'react';
import { Award, MapPin, Sparkles, Star, X } from 'lucide-react';
import {
  ALL_HONOR_MEDALS,
  BADGE_GALLERY_TABS,
  BADGE_REGION_GROUPS,
  TOTAL_ALL_COLLECTIBLE_BADGES,
  getBadgeIconCandidates,
  normalizeRegionShortName,
  resolveBadgeCase,
  type CareerSubGroupId,
  type HonorMedalDef,
  type OfficialBadgeDef,
} from '@shared/badges';
import { DYNAMIC_FIELDS, TYPE_COLORS } from '@shared/constants';
import { resolveIdentityUiProfile, type BadgeGalleryCategoryId } from '@shared/identity-ui';
import { evaluateMedalProgress, getMedalUnlockInfo } from '@shared/medal-evaluator';
import { findOfficialTrainerByBadgeId, TRAINER_BATTLE_STYLES } from '@shared/trainers-roster';
import type { GameSave } from '@shared/types';
import { api } from '../api';

const TYPE_CN_TO_EN: Record<string, string> = {
  一般: 'Normal',
  火: 'Fire',
  水: 'Water',
  电: 'Electric',
  草: 'Grass',
  冰: 'Ice',
  格斗: 'Fighting',
  毒: 'Poison',
  地面: 'Ground',
  飞行: 'Flying',
  超能力: 'Psychic',
  虫: 'Bug',
  岩石: 'Rock',
  幽灵: 'Ghost',
  龙: 'Dragon',
  恶: 'Dark',
  钢: 'Steel',
  妖精: 'Fairy',
};

const CAREER_SUBGROUP_TABS: { id: 'all' | CareerSubGroupId; label: string }[] = [
  { id: 'all', label: '全部路线 (27)' },
  { id: 'org', label: '🏴 组织徽记' },
  { id: 'wild', label: '🐾 荒野护符' },
  { id: 'academic', label: '🔬 学术学徽' },
  { id: 'care', label: '🥚 护育育成章' },
  { id: 'craft', label: '🏆 技艺奖章' },
  { id: 'order', label: '🚓 秩序勋章' },
];

type MemorialFilterId = 'all' | 'dex_tier' | 'dex_complete' | 'breeding' | 'type_master' | 'story_mem';

const MEMORIAL_SUBGROUP_TABS: { id: MemorialFilterId; label: string; matchSubGroups?: string[] }[] = [
  { id: 'all', label: '全部纪念与成就' },
  { id: 'dex_tier', label: '🔍 图鉴邂逅/捕捉', matchSubGroups: ['图鉴邂逅与捕捉成就'] },
  { id: 'dex_complete', label: '🗺️ 地区/全国图鉴', matchSubGroups: ['地区与全国图鉴制霸证书'] },
  { id: 'breeding', label: '🥚 育成与实战', matchSubGroups: ['宝可梦育成与实战成就'] },
  { id: 'type_master', label: '🔥 18属性专家', matchSubGroups: ['18属性专家大师奖章'] },
  {
    id: 'story_mem',
    label: '✨ 羁绊/剧场版',
    matchSubGroups: ['特别地区与传奇事件纪念', '搭档羁绊与成长纪念', '收藏与历险纪念', '剧场版与外传特别纪念'],
  },
];

export const BadgeIcon: React.FC<{
  dir: string;
  no: number;
  nameCn: string;
  owned: boolean;
  size?: number;
}> = ({ dir, no, nameCn, owned, size = 44 }) => {
  const urls = useMemo(() => getBadgeIconCandidates(dir, no), [dir, no]);
  const [idx, setIdx] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setIdx(0);
    setFailed(false);
  }, [dir, no]);

  if (failed) {
    return (
      <span
        style={{
          width: size,
          height: size,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: Math.round(size * 0.52),
          opacity: owned ? 1 : 0.35,
          filter: owned ? 'none' : 'grayscale(1)',
        }}
        title={nameCn}
      >
        🏅
      </span>
    );
  }

  return (
    <img
      src={urls[idx]}
      alt={nameCn}
      width={size}
      height={size}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => {
        if (idx + 1 < urls.length) setIdx(i => i + 1);
        else setFailed(true);
      }}
      style={{
        width: size,
        height: size,
        objectFit: 'contain',
        display: 'block',
        transition: 'transform 0.2s ease, filter 0.2s ease, opacity 0.2s ease',
        filter: owned
          ? 'drop-shadow(0 2px 6px rgba(251, 191, 36, 0.42))'
          : 'grayscale(1) brightness(0.45) contrast(1.1)',
        opacity: owned ? 1 : 0.42,
      }}
    />
  );
};

/** Crisp bespoke multi-shape SVG renderer for Ribbons, Champion Crowns, Battle Tower/Frontier Symbols, Org Insignias & Wild Charms */
export const HonorMedalIcon: React.FC<{
  medal: HonorMedalDef;
  owned: boolean;
  size?: number;
  accentOverride?: string;
}> = ({ medal, owned, size = 48, accentOverride }) => {
  const p = accentOverride || medal.primaryColor;
  const s = medal.secondaryColor;
  const gradId = `hg_${medal.id}_${size}`;
  const filterStyle: React.CSSProperties = {
    width: size,
    height: size,
    display: 'block',
    transition: 'transform 0.2s ease, filter 0.2s ease, opacity 0.2s ease',
    filter: owned ? `drop-shadow(0 2px 6px ${p}66)` : 'grayscale(1) brightness(0.46) contrast(1.1)',
    opacity: owned ? 1 : 0.42,
  };

  return (
    <svg viewBox="0 0 64 64" width={size} height={size} style={filterStyle} aria-label={medal.nameCn}>
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={s} />
          <stop offset="48%" stopColor={p} />
          <stop offset="100%" stopColor="#1e1b4b" stopOpacity="0.88" />
        </linearGradient>
      </defs>

      {medal.shape === 'ribbon' && (
        <>
          <polygon points="18,36 10,60 22,54 29,60 31,40" fill={p} stroke="#0f172a" strokeWidth="2.2" />
          <polygon points="46,36 54,60 42,54 35,60 33,40" fill={p} stroke="#0f172a" strokeWidth="2.2" />
          <circle cx="32" cy="26" r="19" fill={`url(#${gradId})`} stroke="#fef08a" strokeWidth="2.5" />
          <circle cx="32" cy="26" r="13.5" fill="rgba(255,255,255,0.18)" stroke="rgba(255,255,255,0.55)" strokeWidth="1.2" />
        </>
      )}

      {medal.shape === 'crown' && (
        <>
          <path
            d="M8,46 L12,18 L24,30 L32,12 L40,30 L52,18 L56,46 Z"
            fill={`url(#${gradId})`}
            stroke="#fef08a"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <rect x="10" y="46" width="44" height="9" rx="3" fill={p} stroke="#fef08a" strokeWidth="2" />
          <circle cx="32" cy="12" r="3.5" fill="#fef08a" />
          <circle cx="12" cy="18" r="3" fill={s} />
          <circle cx="52" cy="18" r="3" fill={s} />
        </>
      )}

      {medal.shape === 'tower' && (
        <>
          <polygon points="32,6 46,20 42,54 22,54 18,20" fill={`url(#${gradId})`} stroke="#e2e8f0" strokeWidth="2.3" strokeLinejoin="round" />
          <polygon points="14,54 50,54 54,60 10,60" fill={p} stroke="#e2e8f0" strokeWidth="2" />
          <line x1="23" y1="26" x2="41" y2="26" stroke="rgba(255,255,255,0.65)" strokeWidth="2" />
          <line x1="24" y1="36" x2="40" y2="36" stroke="rgba(255,255,255,0.5)" strokeWidth="1.8" />
        </>
      )}

      {medal.shape === 'trophy' && (
        <>
          <path d="M16,12 H48 V24 C48,36 40,42 32,42 C24,42 16,36 16,24 Z" fill={`url(#${gradId})`} stroke="#fef08a" strokeWidth="2.4" />
          <path d="M16,16 H9 C9,27 13,31 18,30" fill="none" stroke="#fef08a" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M48,16 H55 C55,27 51,31 46,30" fill="none" stroke="#fef08a" strokeWidth="2.8" strokeLinecap="round" />
          <rect x="28" y="42" width="8" height="10" fill={p} stroke="#fef08a" strokeWidth="2" />
          <rect x="19" y="52" width="26" height="6" rx="2" fill={s} stroke="#0f172a" strokeWidth="1.8" />
        </>
      )}

      {medal.shape === 'shield' && (
        <>
          <path
            d="M32,7 L54,15 V32 C54,46 43,54 32,59 C21,54 10,46 10,32 V15 Z"
            fill={`url(#${gradId})`}
            stroke="#f8fafc"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M32,13 L48,19 V31 C48,42 40,48 32,52 C24,48 16,42 16,31 V19 Z"
            fill="none"
            stroke="rgba(255,255,255,0.45)"
            strokeWidth="1.4"
          />
        </>
      )}

      {medal.shape === 'crest' && (
        <>
          <polygon
            points="32,6 54,19 54,45 32,58 10,45 10,19"
            fill={`url(#${gradId})`}
            stroke="#fde68a"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <polygon
            points="32,13 47,22 47,42 32,51 17,42 17,22"
            fill="rgba(255,255,255,0.14)"
            stroke="rgba(255,255,255,0.5)"
            strokeWidth="1.3"
          />
        </>
      )}

      {medal.shape === 'charm' && (
        <>
          <circle cx="32" cy="11" r="4" fill="none" stroke="#fde68a" strokeWidth="2.5" />
          <path
            d="M32,14 C46,18 52,32 48,45 C44,54 38,58 32,58 C26,58 20,54 16,45 C12,32 18,18 32,14 Z"
            fill={`url(#${gradId})`}
            stroke="#fef3c7"
            strokeWidth="2.4"
          />
          <ellipse cx="26" cy="28" rx="4" ry="7" fill="rgba(255,255,255,0.28)" transform="rotate(-18 26 28)" />
        </>
      )}

      {medal.shape === 'star' && (
        <>
          <polygon
            points="32,6 39,22 57,24 43,36 47,54 32,45 17,54 21,36 7,24 25,22"
            fill={`url(#${gradId})`}
            stroke="#fef08a"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </>
      )}

      <text
        x="32"
        y={medal.shape === 'ribbon' ? '32' : medal.shape === 'trophy' ? '32' : medal.shape === 'crown' ? '40' : '38'}
        textAnchor="middle"
        fontSize={size <= 24 ? '21' : '19'}
        style={{ userSelect: 'none' }}
      >
        {medal.glyph}
      </text>
    </svg>
  );
};

interface BadgeCaseModalProps {
  save: GameSave;
  initialCategory?: BadgeGalleryCategoryId;
  initialRegion?: string;
  onClose: () => void;
  onSaveUpdated: (save: GameSave) => void;
  showToast: (msg: string) => void;
}

type SelectedItem =
  | { kind: 'gym'; def: OfficialBadgeDef }
  | { kind: 'honor'; def: HonorMedalDef }
  | null;

export const BadgeCaseModal: React.FC<BadgeCaseModalProps> = ({
  save,
  initialCategory,
  initialRegion,
  onClose,
  showToast,
}) => {
  const idProfile = useMemo(
    () => resolveIdentityUiProfile(save.state.trainer.identity, save.state.trainer.origin),
    [save.state.trainer.identity, save.state.trainer.origin],
  );
  const currentRegionShort = normalizeRegionShortName(save.state.environment.region);

  const [activeCategory, setActiveCategory] = useState<BadgeGalleryCategoryId>(
    () => initialCategory || idProfile.defaultBadgeCategory || 'gym',
  );
  const [activeRegion, setActiveRegion] = useState<string>(() =>
    normalizeRegionShortName(initialRegion || save.state.environment.region),
  );
  const [careerFilter, setCareerFilter] = useState<'all' | CareerSubGroupId>(
    () => idProfile.defaultCareerSubGroup || 'all',
  );
  const [championRegionFilter, setChampionRegionFilter] = useState<string>(() => currentRegionShort || 'all');
  const [memorialFilter, setMemorialFilter] = useState<MemorialFilterId>('all');
  const [selected, setSelected] = useState<SelectedItem>(null);
  const [polishedId, setPolishedId] = useState<string | null>(null);

  const resolved = useMemo(
    () => resolveBadgeCase(save.state.trainer.badges, save.state.environment.region),
    [save.state.trainer.badges, save.state.environment.region],
  );

  const activeRegionGroup = useMemo(
    () => BADGE_REGION_GROUPS.find(g => g.region === activeRegion) || BADGE_REGION_GROUPS[0],
    [activeRegion],
  );

  const visibleHonors = useMemo(() => {
    if (activeCategory === 'gym') return [];
    let list = ALL_HONOR_MEDALS.filter(m => m.category === activeCategory);
    if (activeCategory === 'champion' && championRegionFilter !== 'all') {
      list = list.filter(m => m.regionTag === championRegionFilter);
    }
    if (activeCategory === 'career' && careerFilter !== 'all') {
      list = list.filter(m => m.careerSubGroup === careerFilter);
    }
    if (activeCategory === 'memorial' && memorialFilter !== 'all') {
      const tabDef = MEMORIAL_SUBGROUP_TABS.find(t => t.id === memorialFilter);
      if (tabDef?.matchSubGroups) {
        list = list.filter(m => tabDef.matchSubGroups!.includes(m.subGroup));
      }
    }
    return list;
  }, [activeCategory, championRegionFilter, careerFilter, memorialFilter]);

  // Group honors by subGroup preserving order
  const honorSubGroups = useMemo(() => {
    const map = new Map<string, HonorMedalDef[]>();
    for (const m of visibleHonors) {
      const label =
        m.careerSubGroup === 'org' && idProfile.orgMeta
          ? `${idProfile.orgMeta.emblem} ${idProfile.orgMeta.name} · 组织徽记`
          : m.subGroup;
      const arr = map.get(label) || [];
      arr.push(m);
      map.set(label, arr);
    }
    return Array.from(map.entries());
  }, [visibleHonors, idProfile.orgMeta]);

  useEffect(() => {
    if (activeCategory === 'gym') {
      setSelected(prev => {
        if (prev?.kind === 'gym' && prev.def.region === activeRegionGroup.region) return prev;
        const firstOwned = activeRegionGroup.badges.find(b => resolved.ownedBadgeIds.has(b.id));
        const pick = firstOwned || activeRegionGroup.badges[0];
        return pick ? { kind: 'gym', def: pick } : null;
      });
    } else {
      setSelected(prev => {
        if (prev?.kind === 'honor' && visibleHonors.some(h => h.id === prev.def.id)) return prev;
        const firstOwned = visibleHonors.find(h => resolved.ownedHonorIds.has(h.id));
        const pick = firstOwned || visibleHonors[0];
        return pick ? { kind: 'honor', def: pick } : null;
      });
    }
  }, [activeCategory, activeRegionGroup, visibleHonors, resolved.ownedBadgeIds, resolved.ownedHonorIds]);

  const triggerPolish = (id: string, isOwned: boolean) => {
    if (!isOwned) return;
    setPolishedId(id);
    window.setTimeout(() => {
      setPolishedId(cur => (cur === id ? null : cur));
    }, 650);
  };

  const totalPct = Math.round((resolved.totalOwned / TOTAL_ALL_COLLECTIBLE_BADGES) * 100);
  const activeTabMeta = BADGE_GALLERY_TABS.find(t => t.id === activeCategory) || BADGE_GALLERY_TABS[0];

  return (
    <div className="modal-backdrop" style={{ zIndex: 1050 }} onClick={onClose}>
      <div
        className="modal-panel badge-case-modal"
        style={{
          width: 'min(920px, 96vw)',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          gap: 11,
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <Award size={20} color="var(--gold)" />
            <div>
              <div style={{ fontWeight: 900, fontSize: 16, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span>{idProfile.badgeCaseTitle}</span>
                <span className="tag-badge" style={{ fontSize: 11.5 }}>
                  总计 {resolved.totalOwned} / {TOTAL_ALL_COLLECTIBLE_BADGES} ({totalPct}%)
                </span>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                {activeTabMeta.desc} · 点击已点亮勋章可擦亮 ✨
              </div>
            </div>
          </div>
          <button type="button" className="btn" style={{ padding: '4px 10px' }} onClick={onClose}>
            <X size={14} /> 关闭
          </button>
        </div>

        {/* Global Progress Bar */}
        <div style={{ height: 7, borderRadius: 99, background: 'var(--bg-subtle)', overflow: 'hidden', border: '1px solid var(--border-color)' }}>
          <div
            style={{
              width: `${Math.max(resolved.totalOwned > 0 ? 3 : 0, totalPct)}%`,
              height: '100%',
              background: 'linear-gradient(90deg, var(--gold), var(--accent))',
              transition: 'width 0.3s ease',
            }}
          />
        </div>

        {/* Top-Level 6 Gallery Category Tabs */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {BADGE_GALLERY_TABS.map(tab => {
            const st = resolved.byCategoryCounts[tab.id];
            const isActive = activeCategory === tab.id;
            const isRecommended = idProfile.defaultBadgeCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                className={`btn ${isActive ? 'btn-primary' : ''}`}
                style={{
                  padding: '5px 10px',
                  fontSize: 12,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  borderColor: !isActive && isRecommended ? 'var(--gold)' : undefined,
                }}
                onClick={() => setActiveCategory(tab.id)}
              >
                <span>{tab.icon}</span>
                <span>{tab.shortLabel}</span>
                <span style={{ opacity: 0.85, fontSize: 10.5 }}>
                  {st.owned}/{st.total}
                </span>
                {isRecommended && <span style={{ fontSize: 10 }}>★</span>}
              </button>
            );
          })}
        </div>

        {/* Sub-Filter Bar: 9 Regions (for Gym) OR 6 Career/Org/Wild Routes (for Career) */}
        {activeCategory === 'gym' && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {BADGE_REGION_GROUPS.map(grp => {
              const st = resolved.byRegionCounts[grp.region] || { owned: 0, total: grp.badges.length };
              const isActive = grp.region === activeRegionGroup.region;
              const isComplete = st.owned >= st.total && st.total > 0;
              const isHere = grp.region === currentRegionShort;
              return (
                <button
                  key={grp.id}
                  type="button"
                  className={`btn ${isActive ? 'btn-gold' : ''}`}
                  style={{ padding: '3px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  onClick={() => setActiveRegion(grp.region)}
                >
                  {isHere && <MapPin size={10} />}
                  <span>{grp.region}</span>
                  <span style={{ opacity: 0.85, fontSize: 10 }}>
                    {st.owned}/{st.total}
                  </span>
                  {isComplete && <Star size={10} fill="currentColor" />}
                </button>
              );
            })}
          </div>
        )}

        {activeCategory === 'champion' && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {['关都', '城都', '丰缘', '神奥', '合众', '卡洛斯', '阿罗拉', '伽勒尔', '帕底亚', '世界与殿堂', 'all'].map(reg => {
              const matching = ALL_HONOR_MEDALS.filter(
                m => m.category === 'champion' && (reg === 'all' || m.regionTag === reg),
              );
              const ownedCnt = matching.filter(m => resolved.ownedHonorIds.has(m.id)).length;
              const isActive = championRegionFilter === reg;
              const isHere = reg === currentRegionShort;
              return (
                <button
                  key={reg}
                  type="button"
                  className={`btn ${isActive ? 'btn-gold' : ''}`}
                  style={{ padding: '3px 8px', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  onClick={() => setChampionRegionFilter(reg)}
                >
                  {isHere && <MapPin size={10} />}
                  <span>{reg === 'all' ? '全部地区' : reg}</span>
                  <span style={{ opacity: 0.85, fontSize: 10 }}>
                    {ownedCnt}/{matching.length}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {activeCategory === 'career' && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {CAREER_SUBGROUP_TABS.map(sg => {
              const st = sg.id === 'all' ? resolved.byCategoryCounts.career : resolved.byCareerSubGroupCounts[sg.id];
              const isActive = careerFilter === sg.id;
              return (
                <button
                  key={sg.id}
                  type="button"
                  className={`btn ${isActive ? 'btn-gold' : ''}`}
                  style={{ padding: '3px 9px', fontSize: 11 }}
                  onClick={() => setCareerFilter(sg.id)}
                >
                  {sg.label} ({st.owned}/{st.total})
                </button>
              );
            })}
          </div>
        )}

        {activeCategory === 'memorial' && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {MEMORIAL_SUBGROUP_TABS.map(tab => {
              const matching = ALL_HONOR_MEDALS.filter(
                m => m.category === 'memorial' && (!tab.matchSubGroups || tab.matchSubGroups.includes(m.subGroup)),
              );
              const ownedCnt = matching.filter(m => resolved.ownedHonorIds.has(m.id)).length;
              const isActive = memorialFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={`btn ${isActive ? 'btn-gold' : ''}`}
                  style={{ padding: '3px 9px', fontSize: 11 }}
                  onClick={() => setMemorialFilter(tab.id)}
                >
                  {tab.label} ({ownedCnt}/{matching.length})
                </button>
              );
            })}
          </div>
        )}

        {/* Velvet Display Tray (Scrollable) */}
        <div className="badge-case-tray" style={{ maxHeight: 330, overflowY: 'auto' }}>
          {activeCategory === 'gym' ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <strong style={{ fontSize: 14 }}>
                    {activeRegionGroup.regionFull} · {activeRegionGroup.leagueCn}
                  </strong>
                  <span className="tag-badge" style={{ fontSize: 10.5 }}>
                    {activeRegionGroup.genCn}
                  </span>
                </div>
                <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--gold)' }}>
                  本地区：{resolved.byRegionCounts[activeRegionGroup.region]?.owned || 0} / {activeRegionGroup.badges.length}
                </span>
              </div>

              <div
                className="badge-case-grid"
                style={{
                  gridTemplateColumns:
                    activeRegionGroup.badges.length >= 10
                      ? 'repeat(auto-fill, minmax(126px, 1fr))'
                      : 'repeat(4, minmax(0, 1fr))',
                }}
              >
                {activeRegionGroup.badges.map(badge => {
                  const isOwned = resolved.ownedBadgeIds.has(badge.id);
                  const isSelected = selected?.kind === 'gym' && selected.def.id === badge.id;
                  const isPolished = polishedId === badge.id;
                  const primaryTypeEn = TYPE_CN_TO_EN[badge.typeCn.split('/')[0]] || 'Normal';
                  const typeColor = TYPE_COLORS[primaryTypeEn] || '#64748b';
                  return (
                    <button
                      key={badge.id}
                      type="button"
                      className={`badge-slot-card ${isOwned ? 'is-owned' : 'is-locked'} ${isSelected ? 'is-selected' : ''} ${isPolished ? 'is-polished' : ''}`}
                      onClick={() => {
                        setSelected({ kind: 'gym', def: badge });
                        triggerPolish(badge.id, isOwned);
                      }}
                    >
                      <div className="badge-slot-icon-wrap">
                        <BadgeIcon dir={badge.dir} no={badge.no} nameCn={badge.nameCn} owned={isOwned} size={48} />
                        {isPolished && (
                          <span className="badge-polish-sparkle">
                            <Sparkles size={16} />
                          </span>
                        )}
                      </div>
                      <div style={{ fontWeight: 800, fontSize: 12, lineHeight: 1.25 }}>{badge.nameCn}</div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <span>{badge.cityCn}</span>
                        <span style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: typeColor, opacity: isOwned ? 1 : 0.45 }} />
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {honorSubGroups.map(([subTitle, medals]) => (
                <div key={subTitle}>
                  <div style={{ fontSize: 12.5, fontWeight: 800, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>{subTitle}</span>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {medals.filter(m => resolved.ownedHonorIds.has(m.id)).length} / {medals.length}
                    </span>
                  </div>
                  <div className="badge-case-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(134px, 1fr))' }}>
                    {medals.map(medal => {
                      const isOwned = resolved.ownedHonorIds.has(medal.id);
                      const isSelected = selected?.kind === 'honor' && selected.def.id === medal.id;
                      const isPolished = polishedId === medal.id;
                      const accentOverride = medal.careerSubGroup === 'org' && idProfile.orgMeta ? idProfile.orgMeta.accentColor : undefined;
                      const autoProg = !isOwned ? evaluateMedalProgress(save, medal.id) : null;
                      return (
                        <button
                          key={medal.id}
                          type="button"
                          className={`badge-slot-card ${isOwned ? 'is-owned' : 'is-locked'} ${isSelected ? 'is-selected' : ''} ${isPolished ? 'is-polished' : ''}`}
                          onClick={() => {
                            setSelected({ kind: 'honor', def: medal });
                            triggerPolish(medal.id, isOwned);
                          }}
                        >
                          <div className="badge-slot-icon-wrap">
                            <HonorMedalIcon medal={medal} owned={isOwned} size={48} accentOverride={accentOverride} />
                            {isPolished && (
                              <span className="badge-polish-sparkle">
                                <Sparkles size={16} />
                              </span>
                            )}
                          </div>
                          <div style={{ fontWeight: 800, fontSize: 11.5, lineHeight: 1.25, textAlign: 'center' }}>
                            {medal.careerSubGroup === 'org' && idProfile.orgMeta
                              ? medal.nameCn.replace(/^组织/, idProfile.orgMeta.name)
                              : medal.nameCn}
                          </div>
                          <div style={{ fontSize: 10, color: autoProg ? 'var(--accent)' : 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}>
                            {autoProg ? `⚙️ ${autoProg.current}/${autoProg.target}` : medal.originCn.split('·')[0].trim()}
                          </div>
                          {autoProg && (
                            <div
                              style={{
                                width: '100%',
                                height: 3.5,
                                borderRadius: 99,
                                background: 'var(--bg-subtle)',
                                overflow: 'hidden',
                                marginTop: 2,
                              }}
                            >
                              <div
                                style={{
                                  width: `${Math.max(autoProg.current > 0 ? 5 : 0, autoProg.percent)}%`,
                                  height: '100%',
                                  background: autoProg.met ? 'var(--success)' : 'linear-gradient(90deg, var(--accent), var(--gold))',
                                }}
                              />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Selected Badge / Honor Medal Inspector Card */}
        {selected?.kind === 'gym' && (() => {
          const b = selected.def;
          const isOwned = resolved.ownedBadgeIds.has(b.id);
          const primaryTypeEn = TYPE_CN_TO_EN[b.typeCn.split('/')[0]] || 'Normal';
          const leader = findOfficialTrainerByBadgeId(b.id);
          const styleMeta = leader ? TRAINER_BATTLE_STYLES[leader.style] : null;
          const fieldMeta = leader ? DYNAMIC_FIELDS[leader.fieldId] : null;
          const mechLabel =
            leader?.mechanic === 'mega'
              ? 'Mega进化'
              : leader?.mechanic === 'zmove'
                ? 'Z招式'
                : leader?.mechanic === 'dynamax'
                  ? '极巨化'
                  : leader?.mechanic === 'tera'
                    ? `太晶化(${leader.teraType || b.typeCn})`
                    : '';
          return (
            <div className="card" style={{ padding: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 13, flex: 1, minWidth: 260 }}>
                <div
                  style={{
                    width: 66,
                    height: 66,
                    borderRadius: 14,
                    background: 'var(--bg-subtle)',
                    border: `2px solid ${isOwned ? 'var(--gold)' : 'var(--border-color)'}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <BadgeIcon dir={b.dir} no={b.no} nameCn={b.nameCn} owned={isOwned} size={50} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 15 }}>{b.nameCn}</strong>
                    {b.altNameCn && <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>({b.altNameCn})</span>}
                    <span className="type-pill" style={{ background: TYPE_COLORS[primaryTypeEn] || '#64748b', fontSize: 10.5 }}>
                      {b.typeCn}
                    </span>
                    <span className="tag-badge" style={{ fontSize: 10.5 }}>⚔️ 实战道馆挑战</span>
                    <span className="tag-badge" style={{ fontSize: 10.5, color: isOwned ? 'var(--success)' : 'var(--text-muted)', borderColor: isOwned ? 'var(--success)' : undefined }}>
                      {isOwned ? '✓ 已点亮收藏' : '未获得'}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {b.nameEn} · {b.nameJp}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                    <span>🏛️ 地点：<strong>{b.locationDetailCn}</strong></span>
                    <span>👤 颁发者：<strong>{b.giverCn || '道馆馆主'}</strong></span>
                    {styleMeta && (
                      <span>🎯 战术风格：<strong>{styleMeta.icon} {styleMeta.labelCn}</strong></span>
                    )}
                    {fieldMeta && (
                      <span>🏟️ 招牌场地：<strong>{fieldMeta.nameCn}</strong></span>
                    )}
                  </div>
                  {leader && (
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                      ⚔️ 预设配置（按当前队伍去最高/最低平均等级动态缩放 {leader.team.length} 只阵容{mechLabel ? ` · 招牌机制：${mechLabel}` : ''}）：{leader.tacticCn}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {selected?.kind === 'honor' && (() => {
          const m = selected.def;
          const isOwned = resolved.ownedHonorIds.has(m.id);
          const displayName =
            m.careerSubGroup === 'org' && idProfile.orgMeta
              ? m.nameCn.replace(/^组织/, idProfile.orgMeta.name)
              : m.nameCn;
          const accentOverride = m.careerSubGroup === 'org' && idProfile.orgMeta ? idProfile.orgMeta.accentColor : undefined;
          const unlockInfo = getMedalUnlockInfo(m);
          const progress = evaluateMedalProgress(save, m.id);
          return (
            <div className="card" style={{ padding: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 13, flex: 1, minWidth: 260 }}>
                <div
                  style={{
                    width: 66,
                    height: 66,
                    borderRadius: 14,
                    background: 'var(--bg-subtle)',
                    border: `2px solid ${isOwned ? 'var(--gold)' : 'var(--border-color)'}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <HonorMedalIcon medal={m} owned={isOwned} size={52} accentOverride={accentOverride} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 15 }}>{displayName}</strong>
                    <span className="tag-badge" style={{ fontSize: 10.5 }}>{m.subGroup}</span>
                    <span
                      className="tag-badge"
                      style={{
                        fontSize: 10.5,
                        color: unlockInfo.unlockMode === 'auto' ? 'var(--accent)' : unlockInfo.unlockMode === 'battle' ? 'var(--danger)' : 'var(--gold)',
                      }}
                    >
                      {unlockInfo.modeIcon} {unlockInfo.modeLabelCn}
                    </span>
                    <span className="tag-badge" style={{ fontSize: 10.5, color: isOwned ? 'var(--success)' : 'var(--text-muted)', borderColor: isOwned ? 'var(--success)' : undefined }}>
                      {isOwned ? '✓ 已点亮收藏' : '未获得'}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {m.nameEn} · 出处：{m.originCn} · 颁发：{m.giverCn}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.45 }}>{m.descCn}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-primary)', background: 'var(--bg-subtle)', padding: '5px 8px', borderRadius: 6, border: '1px solid var(--border-color)' }}>
                    <strong>🎯 获得条件：</strong>{unlockInfo.conditionCn}
                  </div>
                  {progress && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginTop: 2 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--text-secondary)', gap: 8, flexWrap: 'wrap' }}>
                        <span>
                          当前进度：<strong>{progress.current} / {progress.target} {progress.unit}</strong> ({progress.percent}%)
                        </span>
                        {progress.detailCn && <span style={{ color: 'var(--text-muted)' }}>{progress.detailCn}</span>}
                      </div>
                      <div style={{ height: 6, borderRadius: 99, background: 'var(--bg-subtle)', overflow: 'hidden', border: '1px solid var(--border-color)' }}>
                        <div
                          style={{
                            width: `${Math.max(progress.current > 0 ? 4 : 0, progress.percent)}%`,
                            height: '100%',
                            background: isOwned || progress.met ? 'var(--success)' : 'linear-gradient(90deg, var(--accent), var(--gold))',
                            transition: 'width 0.3s ease',
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Extra Custom Story Awards */}
        {resolved.extraCustomBadges.length > 0 && (
          <div className="card" style={{ padding: 11 }}>
            <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>
              ✨ 其他自定义 / 剧情专属纪念章（{resolved.extraCustomBadges.length}）
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {resolved.extraCustomBadges.map(b => (
                <span key={b} className="tag-badge" style={{ fontSize: 11.5 }}>
                  🏅 {b}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
