import React, { useEffect, useState } from 'react';
import {
  X,
  Home,
  RefreshCw,
  Send,
  Pin,
  ShoppingBag,
  Sparkles,
  CloudUpload,
  CloudDownload,
  Heart,
  Plus,
  Users,
  Trees,
  Sun,
  Swords,
  Lock,
} from 'lucide-react';
import type {
  DevonShopItem,
  GameSave,
  HomeStoredPokemon,
  PastureBiomeId,
  PastureFacilityId,
  PhoneAppPluginDescriptor,
  PhoneAppSlotId,
  PhoneForumBoardId,
  PhoneForumType,
  SavePhoneData,
} from '@shared/types';
import { resolveIdentityUiProfile } from '@shared/identity-ui';
import { PHONE_EXPANSION_MODULES } from '@shared/items-extra-meta';
import { resolvePokeMartInventory } from '@shared/pokemart-region';
import { api } from '../api';
import { useAppStore } from '../store';
import { PokemonSprite } from './PokemonSprite';
import { ItemIcon } from './ItemIcon';

interface PhoneModalProps {
  save: GameSave;
  isPixel: boolean;
  inBattle: boolean;
  initialApp?: ActiveApp;
  initialContactName?: string;
  onClose: () => void;
  onSaveUpdated: (save: GameSave) => void;
  showToast: (msg: string) => void;
}

type ActiveApp = 'home_screen' | PhoneAppSlotId;

interface PhoneMetaData {
  plugins: PhoneAppPluginDescriptor[];
  forumBoards: { id: PhoneForumBoardId; forumType: PhoneForumType; label: string; desc: string }[];
  shopCatalog: DevonShopItem[];
  pastureBiomes: { id: PastureBiomeId; name: string; icon: string; desc: string; rewards: string[] }[];
  pastureFacilities: { id: PastureFacilityId; name: string; bonusDesc: string }[];
  diyCounts: { characters?: number; species: number; moves: number; abilities: number; items: number };
}

const SHOP_CAT_LABELS: Record<string, string> = {
  all: '全部货架',
  rare: '✨ 跨区稀有',
  specialty: '地区特产',
  tm: '技能机',
  ball: '精灵球',
  medicine: '回复伤药',
  status: '状态药',
  stone: '进化之石',
  held: '对战/培育道具',
  berry: '树果',
};

export const PhoneModal: React.FC<PhoneModalProps> = ({
  save,
  isPixel,
  inBattle,
  initialApp,
  initialContactName,
  onClose,
  onSaveUpdated,
  showToast,
}) => {
  const [activeApp, setActiveApp] = useState<ActiveApp>(() =>
    initialContactName ? 'contacts' : initialApp || 'home_screen',
  );
  const idProfile = resolveIdentityUiProfile(save.state.trainer.identity, save.state.trainer.origin);
  const phoneDeviceTitle = idProfile.isWildPokemon
    ? '荒野见闻 & 目击终端'
    : idProfile.isOrgMember && idProfile.orgMeta
      ? `${idProfile.orgMeta.name} · 加密行动终端`
      : idProfile.routeKind === 'officer'
        ? '国际警察 / 君莎警务终端'
        : '洛托姆手机';
  const phoneDeviceIcon = idProfile.isWildPokemon
    ? '🐾'
    : idProfile.isOrgMember && idProfile.orgMeta
      ? idProfile.orgMeta.emblem
      : idProfile.routeKind === 'officer'
        ? '🚓'
        : '📱';
  const [meta, setMeta] = useState<PhoneMetaData | null>(null);
  const [phone, setPhone] = useState<SavePhoneData | null>(save.phone || null);
  const [homeMons, setHomeMons] = useState<HomeStoredPokemon[]>([]);
  const [busy, setBusy] = useState(false);

  // Forum state
  const [forumType, setForumType] = useState<PhoneForumType>('safe');
  const [boardId, setBoardId] = useState<PhoneForumBoardId>('all');
  const [openThreadId, setOpenThreadId] = useState<string | null>(null);
  const [newPostOpen, setNewPostOpen] = useState(false);
  const [postTitle, setPostTitle] = useState('');
  const [postContent, setPostContent] = useState('');
  const [replyDraft, setReplyDraft] = useState('');
  const [forumError, setForumError] = useState<string | null>(null);

  // Contacts & Chat state
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [addContactOpen, setAddContactOpen] = useState(false);
  const [newCtName, setNewCtName] = useState('');
  const [newCtRole, setNewCtRole] = useState('');
  const [groupPickMode, setGroupPickMode] = useState(false);
  const [groupSelectedIds, setGroupSelectedIds] = useState<string[]>([]);
  const [groupTitle, setGroupTitle] = useState('');

  // Shop state
  const [shopTab, setShopTab] = useState<'buy' | 'sell' | 'reprint'>('buy');
  const [shopCat, setShopCat] = useState<string>('all');
  const [shopQty, setShopQty] = useState<number>(1);
  const [shopShowLocked, setShopShowLocked] = useState<boolean>(false);
  const cheatMode = useAppStore(s => Boolean(s.config.cheatMode));

  // Trade & Expansion state
  const [tradeMode, setTradeMode] = useState<'wonder' | 'npc'>('wonder');
  const [tradeOfferUid, setTradeOfferUid] = useState<string>('');
  const [tradeNpcName, setTradeNpcName] = useState<string>('');
  const [lastTradeMsg, setLastTradeMsg] = useState<string>('');
  const [expansionOutput, setExpansionOutput] = useState<string>('');

  // Nursery state
  const [parentAUid, setParentAUid] = useState('');
  const [parentBUid, setParentBUid] = useState('');
  const [useDestinyKnot, setUseDestinyKnot] = useState(false);
  const [lockNatureFrom, setLockNatureFrom] = useState<'none' | 'A' | 'B'>('none');
  const [compatResult, setCompatResult] = useState<{
    compatible: boolean;
    reason: string;
    childNameCn?: string;
    eggMovesCnPreview?: string[];
  } | null>(null);

  // Pasture state
  const [pastureBiome, setPastureBiome] = useState<PastureBiomeId>('meadow');
  const [pastureFacility, setPastureFacility] = useState<PastureFacilityId>('none');

  // Home note state
  const [homeNote, setHomeNote] = useState('');

  useEffect(() => {
    Promise.all([api.getPhoneMeta(), api.getSavePhone(save.id)])
      .then(async ([m, pRes]) => {
        setMeta(m);
        setPhone(pRes.phone);
        setHomeMons(pRes.home || []);
        onSaveUpdated(pRes.save);

        if (initialContactName?.trim()) {
          const targetName = initialContactName.trim();
          setActiveApp('contacts');
          let curPhone = pRes.phone;
          let ct = curPhone.contacts.find(c => c.name === targetName);
          if (!ct) {
            const rel = pRes.save.state.relationships[targetName];
            const added = await api.phoneAddContact(save.id, {
              name: targetName,
              roleTitle: rel?.note ? rel.note.slice(0, 24) : '结识伙伴',
            });
            onSaveUpdated(added.save);
            if (added.save.phone) {
              curPhone = added.save.phone;
              setPhone(curPhone);
            }
            ct = added.contact;
          }
          if (ct) {
            const chatRes = await api.phoneCreateChat(save.id, { memberIds: [ct.id], isGroup: false });
            onSaveUpdated(chatRes.save);
            if (chatRes.save.phone) setPhone(chatRes.save.phone);
            setActiveChatId(chatRes.thread.id);
          }
        }
      })
      .catch(err => showToast(`洛托姆手机加载失败：${err?.message || err}`));
  }, [save.id, initialContactName]);

  // Check breeding compatibility when parents change
  useEffect(() => {
    if (activeApp !== 'nursery' || !parentAUid || !parentBUid || parentAUid === parentBUid) {
      setCompatResult(null);
      return;
    }
    api
      .phoneNurseryCheck(save.id, parentAUid, parentBUid)
      .then(setCompatResult)
      .catch(() => setCompatResult(null));
  }, [activeApp, parentAUid, parentBUid, save.id]);

  const applySave = (nextSave: GameSave) => {
    onSaveUpdated(nextSave);
    if (nextSave.phone) setPhone(nextSave.phone);
  };

  const allOwnedMons = [
    ...save.state.party.map(m => ({ mon: m, source: 'party' as const })),
    ...save.state.box.map(m => ({ mon: m, source: 'box' as const })),
  ];

  const curBoardList = (meta?.forumBoards || []).filter(b => b.forumType === forumType);
  const visibleThreads = (phone?.forumThreads || []).filter(
    t => t.forumType === forumType && (boardId === 'all' || boardId === 'm_all' || t.boardId === boardId),
  );
  const openedThread = (phone?.forumThreads || []).find(t => t.id === openThreadId) || null;
  const activeChat = (phone?.chatThreads || []).find(c => c.id === activeChatId) || null;

  const currentAppMeta = meta?.plugins.find(p => p.id === activeApp);

  return (
    <div className="modal-backdrop" style={{ zIndex: 1050 }} onClick={onClose}>
      <div
        className="modal-panel"
        style={{
          width: 'min(960px, 96vw)',
          height: 'min(84vh, 760px)',
          padding: 0,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Rotom Phone Top Status Bar */}
        <div
          style={{
            padding: '10px 14px',
            borderBottom: '1px solid var(--border-color)',
            background: 'var(--bg-panel-solid)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {activeApp !== 'home_screen' && (
              <button
                type="button"
                className="btn"
                style={{ padding: '4px 9px', fontSize: 12 }}
                onClick={() => {
                  setActiveApp('home_screen');
                  setOpenThreadId(null);
                }}
              >
                <Home size={13} /> 桌面
              </button>
            )}
            <strong style={{ fontSize: 15, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span>{currentAppMeta ? currentAppMeta.icon : phoneDeviceIcon}</span>
              <span>{currentAppMeta ? currentAppMeta.title : phoneDeviceTitle}</span>
            </strong>
            <span className="tag-badge" style={{ fontSize: 11 }}>
              📍 {save.state.environment.location} · {save.state.environment.time}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="tag-badge" style={{ color: 'var(--gold)', fontWeight: 800 }}>
              {idProfile.hideMoneyInCompact && (save.state.trainer.money || 0) <= 0
                ? '🍃 荒野以物易物'
                : `💰 ${idProfile.moneyLabel !== '资金' ? `${idProfile.moneyLabel} ` : ''}₽${(save.state.trainer.money || 0).toLocaleString()}`}
            </span>
            <button type="button" className="btn" style={{ padding: '4px 8px' }} onClick={onClose}>
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Phone Screen Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 14 }}>
          {!meta || !phone ? (
            <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-secondary)' }}>
              正在连接洛托姆手机网络……
            </div>
          ) : activeApp === 'home_screen' ? (
            /* ==================== HOME DESKTOP ==================== */
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Welcome Header */}
              <div
                className="card"
                style={{
                  padding: '12px 16px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                  borderColor: idProfile.bannerAccent,
                  background: idProfile.routeKind !== 'trainer' ? idProfile.bannerBg : undefined,
                }}
              >
                <div>
                  <div style={{ fontWeight: 900, fontSize: 15 }}>
                    {phoneDeviceIcon}{' '}
                    {idProfile.isWildPokemon
                      ? `荒野频道 · ${save.state.trainer.name}（人类论坛目击与族群动态）`
                      : idProfile.isOrgMember && idProfile.orgMeta
                        ? `${idProfile.orgMeta.name}加密频道 · 欢迎归队，${save.state.trainer.name}`
                        : `你好，${save.state.trainer.name}！今天也和伙伴一起出发吧`}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                    {idProfile.partyTabLabel} {save.state.party.length}/6 · {idProfile.boxShortLabel} {save.state.box.length} 只 · 孵蛋 {phone.nurseryEggs.length} 枚 · 后院 {phone.pastureEntries.length} 只 · 宝可梦HOME {homeMons.length} 只
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(phone.forumThreads.filter(t => t.injectedToStory).length > 0 ||
                    phone.chatThreads.filter(c => c.syncToStory).length > 0) && (
                    <span className="tag-badge" style={{ color: 'var(--success)' }}>
                      📌 已有手机动态挂载到下轮剧情
                    </span>
                  )}
                </div>
              </div>

              {/* Core Local Apps Grid */}
              <div>
                <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-secondary)', marginBottom: 8 }}>
                  常用本地应用
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
                  {meta.plugins
                    .filter(p => p.section === 'local' && p.id !== 'diy')
                    .map(p => {
                      const badge =
                        p.id === 'nursery' && phone.nurseryEggs.length > 0
                          ? `🥚 ${phone.nurseryEggs.length}枚`
                          : p.id === 'contacts'
                            ? `${phone.contacts.length}人`
                            : p.id === 'forum'
                              ? `${phone.forumThreads.length}帖`
                              : '';
                      return (
                        <button
                          key={p.id}
                          type="button"
                          className="card"
                          onClick={() => setActiveApp(p.id as ActiveApp)}
                          style={{
                            cursor: 'pointer',
                            textAlign: 'left',
                            color: 'var(--text-primary)',
                            padding: 14,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 6,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontSize: 26 }}>{p.icon}</span>
                            {badge && <span className="tag-badge" style={{ fontSize: 10.5 }}>{badge}</span>}
                          </div>
                          <div style={{ fontWeight: 900, fontSize: 14.5 }}>{p.title}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>{p.subtitle}</div>
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* Cloud HOME Box Banner (Moved below Local Apps!) */}
              {meta.plugins
                .filter(p => p.section === 'home_banner')
                .map(p => (
                  <button
                    key={p.id}
                    type="button"
                    className="card"
                    onClick={() => setActiveApp(p.id as ActiveApp)}
                    style={{
                      cursor: 'pointer',
                      textAlign: 'left',
                      color: 'var(--text-primary)',
                      padding: '12px 16px',
                      borderColor: '#38bdf8',
                      background: 'rgba(56, 189, 248, 0.1)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span style={{ fontSize: 28 }}>{p.icon}</span>
                      <div>
                        <div style={{ fontWeight: 900, fontSize: 15 }}>{p.title}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{p.subtitle}</div>
                      </div>
                    </div>
                    <span className="tag-badge" style={{ fontSize: 12, fontWeight: 800 }}>
                      宝可梦HOME {homeMons.length} 只 ›
                    </span>
                  </button>
                ))}

              {/* Pasture Banner */}
              {meta.plugins
                .filter(p => p.section === 'pasture_banner')
                .map(p => (
                  <button
                    key={p.id}
                    type="button"
                    className="card"
                    onClick={() => setActiveApp(p.id as ActiveApp)}
                    style={{
                      cursor: 'pointer',
                      textAlign: 'left',
                      color: 'var(--text-primary)',
                      padding: '12px 16px',
                      borderColor: '#22c55e',
                      background: 'rgba(34, 197, 94, 0.1)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span style={{ fontSize: 26 }}>{p.icon}</span>
                      <div>
                        <div style={{ fontWeight: 900, fontSize: 14.5 }}>{p.title}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{p.subtitle}</div>
                      </div>
                    </div>
                    <span className="tag-badge" style={{ fontSize: 12, color: 'var(--success)' }}>
                      放养中 {phone.pastureEntries.length} 只 ›
                    </span>
                  </button>
                ))}

              {/* Reserved plugin slots intentionally hidden until enabled */}
              {meta.plugins.some(p => p.section === 'reserved') && (
                <div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: 8 }}>
                    {meta.plugins
                      .filter(p => p.section === 'reserved')
                      .map(p => (
                        <button
                          key={p.id}
                          type="button"
                          className="card"
                          onClick={() => {
                            if (p.status === 'active') setActiveApp(p.id as ActiveApp);
                          }}
                          style={{
                            cursor: 'pointer',
                            textAlign: 'left',
                            color: 'var(--text-primary)',
                            padding: 11,
                          }}
                        >
                          <div style={{ fontWeight: 800, fontSize: 13 }}>{p.icon} {p.title}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>{p.subtitle}</div>
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>
          ) : activeApp === 'forum' ? (
            /* ==================== 1. POKEMON FORUM (SAFE + 91) ==================== */
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className={`btn ${forumType === 'safe' ? 'btn-primary' : ''}`}
                    onClick={() => {
                      setForumType('safe');
                      setBoardId('all');
                      setOpenThreadId(null);
                      setForumError(null);
                    }}
                  >
                    ⚡ 宝可萌大师论坛
                  </button>
                  <button
                    type="button"
                    className={`btn ${forumType === 'mature91' ? 'btn-danger' : ''}`}
                    onClick={() => {
                      setForumType('mature91');
                      setBoardId('m_all');
                      setOpenThreadId(null);
                      setForumError(null);
                    }}
                  >
                    🌙 91 暗面论坛
                  </button>
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setNewPostOpen(v => !v)}
                  >
                    <Plus size={13} /> 发新帖
                  </button>
                  {boardId !== 'all' && boardId !== 'm_all' && (
                    <button
                      type="button"
                      className="btn"
                      disabled={busy}
                      title="仅针对当前选中的子板块多刷 2~3 条新帖"
                      onClick={async () => {
                        setBusy(true);
                        setForumError(null);
                        try {
                          const res = await api.phoneForumRefresh(save.id, forumType, boardId, 'single');
                          applySave(res.save);
                          if (res.source === 'fallback') {
                            showToast('⚠️ 未配置 AI 接口，已生成本版离线示例帖');
                          } else {
                            showToast(`✨ 已为本版刷出 ${res.added.length} 条特色新帖！`);
                          }
                        } catch (err: any) {
                          const msg = err?.message || String(err);
                          setForumError(msg);
                          showToast(msg);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      <RefreshCw size={12} /> 刷本版
                    </button>
                  )}
                  <button
                    type="button"
                    className={`btn ${forumType === 'mature91' ? 'btn-danger' : 'btn-gold'}`}
                    disabled={busy}
                    title={
                      forumType === 'mature91'
                        ? '一键为 91 里论坛全部 4 个子板块（黑市委托 / R18同人 / XP交流 / 里世界情报）各刷 1 条热帖'
                        : '一键为大师论坛全部 5 个子板块（战术 / 培育 / 世界 / 奇闻 / 速报）各刷 1 条热帖'
                    }
                    onClick={async () => {
                      setBusy(true);
                      setForumError(null);
                      try {
                        const res = await api.phoneForumRefresh(save.id, forumType, boardId, 'all_boards');
                        applySave(res.save);
                        if (res.source === 'fallback') {
                          showToast(`⚠️ 未配置 AI 接口，已为全区 ${res.added.length} 个子版各生成 1 条离线示例帖`);
                        } else {
                          showToast(`✨ 已一键为${forumType === 'mature91' ? ' 91 里论坛' : '大师论坛'}全部 ${res.added.length} 个子板块刷出新帖！`);
                        }
                      } catch (err: any) {
                        const msg = err?.message || String(err);
                        setForumError(msg);
                        showToast(msg);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    <RefreshCw size={13} />{' '}
                    {busy
                      ? '全区生成中...'
                      : forumType === 'mature91'
                        ? '🔥 一键刷 91 全区'
                        : '⚡ 一键刷全区热帖'}
                  </button>
                </div>
              </div>

              {forumError && (
                <div
                  className="card"
                  style={{
                    padding: '8px 12px',
                    fontSize: 12,
                    borderColor: 'var(--danger)',
                    color: 'var(--danger)',
                    background: 'rgba(244, 63, 94, 0.08)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 8,
                  }}
                >
                  <div style={{ lineHeight: 1.5, wordBreak: 'break-word' }}>⚠️ {forumError}</div>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '1px 6px', fontSize: 11, flexShrink: 0 }}
                    onClick={() => setForumError(null)}
                  >
                    关闭
                  </button>
                </div>
              )}

              {/* Board Filter Strip with live per-board counts & icons */}
              {(() => {
                const boardBadgeMeta: Record<string, { icon: string; color: string }> = {
                  all: { icon: '📋', color: 'var(--accent)' },
                  battle: { icon: '⚔️', color: '#ef4444' },
                  breed: { icon: '🥚', color: '#10b981' },
                  world: { icon: '🌍', color: '#0ea5e9' },
                  weird: { icon: '👻', color: '#a855f7' },
                  news: { icon: '📰', color: '#f59e0b' },
                  m_all: { icon: '🌙', color: '#f43f5e' },
                  m_bounty: { icon: '💰', color: '#f59e0b' },
                  m_fanart: { icon: '🔞', color: '#ec4899' },
                  m_xp: { icon: '🔥', color: '#ef4444' },
                  m_secret: { icon: '🕶️', color: '#8b5cf6' },
                };
                return (
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    {curBoardList.map(b => {
                      const count = (phone?.forumThreads || []).filter(
                        t => t.forumType === forumType && (b.id === 'all' || b.id === 'm_all' || t.boardId === b.id),
                      ).length;
                      const bm = boardBadgeMeta[b.id] || { icon: '•', color: 'var(--accent)' };
                      return (
                        <button
                          key={b.id}
                          type="button"
                          className={`btn ${boardId === b.id ? (forumType === 'mature91' ? 'btn-danger' : 'btn-primary') : ''}`}
                          style={{ padding: '3px 9px', fontSize: 11.5 }}
                          onClick={() => {
                            setBoardId(b.id);
                            setOpenThreadId(null);
                          }}
                        >
                          {bm.icon} {b.label}
                          <span style={{ opacity: 0.78, marginLeft: 3 }}>({count})</span>
                        </button>
                      );
                    })}
                  </div>
                );
              })()}

              {/* New Thread Composer */}
              {newPostOpen && (
                <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8, borderColor: 'var(--accent)' }}>
                  <input
                    className="input"
                    placeholder="输入帖子标题..."
                    value={postTitle}
                    onChange={e => setPostTitle(e.target.value)}
                  />
                  <textarea
                    className="textarea"
                    rows={3}
                    placeholder="写下你的求助、战报炫耀、委托或吐槽..."
                    value={postContent}
                    onChange={e => setPostContent(e.target.value)}
                  />
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                    <button type="button" className="btn" onClick={() => setNewPostOpen(false)}>取消</button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={async () => {
                        if (!postTitle.trim() || !postContent.trim()) return;
                        setForumError(null);
                        try {
                          const res = await api.phoneForumPost(save.id, {
                            forumType,
                            boardId,
                            title: postTitle,
                            content: postContent,
                          });
                          applySave(res.save);
                          setPostTitle('');
                          setPostContent('');
                          setNewPostOpen(false);
                          setOpenThreadId(res.thread.id);
                          showToast('发帖成功！正在召唤网友围观回复…');
                          setBusy(true);
                          try {
                            const repRes = await api.phoneForumAiReplies(save.id, res.thread.id);
                            applySave(repRes.save);
                            if (repRes.source !== 'fallback') {
                              showToast(`✨ 收到 ${repRes.addedCount || 1} 条网友新回复！`);
                            }
                          } catch (repErr: any) {
                            setForumError(`自动召唤网友跟帖失败：${repErr?.message || repErr}（可稍后点「刷 NPC 跟帖」重试）`);
                          } finally {
                            setBusy(false);
                          }
                        } catch (err: any) {
                          setForumError(err?.message || String(err));
                        }
                      }}
                    >
                      发布帖子
                    </button>
                  </div>
                </div>
              )}

              {/* Thread Detail View OR Thread List */}
              {openedThread ? (
                <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <button type="button" className="btn" style={{ padding: '3px 8px', fontSize: 12 }} onClick={() => setOpenThreadId(null)}>
                      ← 返回帖子列表
                    </button>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className={`btn ${openedThread.injectedToStory ? 'btn-gold' : ''}`}
                        style={{ padding: '4px 10px', fontSize: 12 }}
                        onClick={async () => {
                          const res = await api.phoneForumToggleInject(save.id, openedThread.id, !openedThread.injectedToStory);
                          applySave(res.save);
                          showToast(res.thread.injectedToStory ? '已标记注入正文：下一轮剧情 AI 将联动此帖！' : '已取消正文注入');
                        }}
                      >
                        <Pin size={12} /> {openedThread.injectedToStory ? '已注入正文（点取消）' : '注入正文联动剧情'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ padding: '4px 10px', fontSize: 12 }}
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          setForumError(null);
                          try {
                            const res = await api.phoneForumAiReplies(save.id, openedThread.id);
                            applySave(res.save);
                            if (res.source === 'fallback') {
                              showToast('⚠️ 未配置 AI 接口，已补充 1 条离线示例跟帖');
                            } else {
                              showToast(`✨ 刷出 ${res.addedCount || 1} 条网友新跟帖！`);
                            }
                          } catch (err: any) {
                            const msg = err?.message || String(err);
                            setForumError(msg);
                            showToast(msg);
                          } finally {
                            setBusy(false);
                          }
                        }}
                      >
                        <RefreshCw size={12} /> {busy ? '生成中...' : '刷 NPC 跟帖'}
                      </button>
                    </div>
                  </div>

                  <div style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: 10 }}>
                    {(() => {
                      const bMeta: Record<string, { label: string; icon: string; color: string }> = {
                        battle: { label: '战术交流', icon: '⚔️', color: '#ef4444' },
                        breed: { label: '培育一条龙', icon: '🥚', color: '#10b981' },
                        world: { label: '世界之大', icon: '🌍', color: '#0ea5e9' },
                        weird: { label: '奇闻异事', icon: '👻', color: '#a855f7' },
                        news: { label: '速报资讯', icon: '📰', color: '#f59e0b' },
                        m_bounty: { label: '黑市委托', icon: '💰', color: '#f59e0b' },
                        m_fanart: { label: 'R18同人阁', icon: '🔞', color: '#ec4899' },
                        m_xp: { label: 'XP交流协会', icon: '🔥', color: '#ef4444' },
                        m_secret: { label: '里世界情报', icon: '🕶️', color: '#8b5cf6' },
                      };
                      const bm = bMeta[openedThread.boardId];
                      return (
                        <div style={{ display: 'flex', gap: 5, alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
                          {bm && (
                            <span
                              className="tag-badge"
                              style={{ fontSize: 10.5, borderColor: bm.color, color: bm.color }}
                            >
                              {bm.icon} {bm.label}
                            </span>
                          )}
                          {(openedThread.tags || []).map((tg, ti) => (
                            <span key={ti} className="tag-badge" style={{ fontSize: 10.5 }}>
                              #{tg}
                            </span>
                          ))}
                        </div>
                      );
                    })()}
                    <h3 style={{ margin: '4px 0 6px', fontSize: 16 }}>{openedThread.title}</h3>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 8 }}>
                      楼主：<strong>{openedThread.author}</strong> · 👍 {openedThread.likes}
                    </div>
                    <div style={{ fontSize: 13.5, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{openedThread.content}</div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    {openedThread.replies.map((r, idx) => (
                      <div key={r.id} style={{ padding: '8px 10px', borderRadius: 'var(--radius-sm)', background: 'rgba(128,128,128,0.08)' }}>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 3 }}>
                          #{idx + 2} <strong style={{ color: r.isPlayer ? 'var(--accent)' : 'var(--text-primary)' }}>{r.author}</strong>
                        </div>
                        <div style={{ fontSize: 13, lineHeight: 1.55 }}>{r.content}</div>
                      </div>
                    ))}
                  </div>

                  <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                    <input
                      className="input"
                      placeholder="回一楼参与讨论..."
                      value={replyDraft}
                      onChange={e => setReplyDraft(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter' && replyDraft.trim()) {
                          api.phoneForumReply(save.id, openedThread.id, replyDraft).then(res => {
                            applySave(res.save);
                            setReplyDraft('');
                          });
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={async () => {
                        if (!replyDraft.trim()) return;
                        const res = await api.phoneForumReply(save.id, openedThread.id, replyDraft);
                        applySave(res.save);
                        setReplyDraft('');
                      }}
                    >
                      <Send size={13} /> 回复
                    </button>
                  </div>
                </div>
              ) : visibleThreads.length === 0 ? (
                <div className="card" style={{ padding: 28, textAlign: 'center', color: 'var(--text-secondary)' }}>
                  本板块暂时还没有帖子，点右上角 <strong>「{forumType === 'mature91' ? '🔥 一键刷 91 全区' : '⚡ 一键刷全区热帖'}」</strong> 或 <strong>「发新帖」</strong> 吧！
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {visibleThreads.map(th => {
                    const bMeta: Record<string, { label: string; icon: string; color: string }> = {
                      battle: { label: '战术', icon: '⚔️', color: '#ef4444' },
                      breed: { label: '培育', icon: '🥚', color: '#10b981' },
                      world: { label: '见闻', icon: '🌍', color: '#0ea5e9' },
                      weird: { label: '奇闻', icon: '👻', color: '#a855f7' },
                      news: { label: '速报', icon: '📰', color: '#f59e0b' },
                      m_bounty: { label: '黑市委托', icon: '💰', color: '#f59e0b' },
                      m_fanart: { label: 'R18同人', icon: '🔞', color: '#ec4899' },
                      m_xp: { label: 'XP协会', icon: '🔥', color: '#ef4444' },
                      m_secret: { label: '里世界', icon: '🕶️', color: '#8b5cf6' },
                    };
                    const bm = bMeta[th.boardId];
                    return (
                    <div
                      key={th.id}
                      className="card"
                      onClick={() => setOpenThreadId(th.id)}
                      style={{
                        cursor: 'pointer',
                        padding: '10px 13px',
                        borderColor: th.injectedToStory ? 'var(--gold)' : bm ? bm.color : undefined,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                          {bm && (
                            <span
                              className="tag-badge"
                              style={{ fontSize: 10.5, borderColor: bm.color, color: bm.color, flexShrink: 0 }}
                            >
                              {bm.icon} {bm.label}
                            </span>
                          )}
                          <strong style={{ fontSize: 14, wordBreak: 'break-word' }}>{th.title}</strong>
                        </div>
                        <div style={{ display: 'flex', gap: 5, alignItems: 'center', flexShrink: 0 }}>
                          {th.injectedToStory && <span className="tag-badge" style={{ color: 'var(--gold)', fontSize: 10.5 }}>📌 已注入正文</span>}
                          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>💬 {th.replies.length}</span>
                        </div>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.5 }}>
                        {th.content.slice(0, 120)}{th.content.length > 120 ? '...' : ''}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 5, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                        <span>{th.author} · 👍 {th.likes}</span>
                        {(th.tags || []).slice(0, 2).map((tg, ti) => (
                          <span key={ti} style={{ opacity: 0.78 }}>#{tg}</span>
                        ))}
                      </div>
                    </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : activeApp === 'contacts' ? (
            /* ==================== 2. TRAINER CONTACTS & GROUP CHAT ==================== */
            <div
              className="phone-contacts-split"
              data-has-chat={activeChat ? '1' : '0'}
              style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 12, height: '100%' }}
            >
              {/* Left Sidebar: Contacts & Threads */}
              <div className="phone-contacts-sidebar" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', gap: 5 }}>
                  <button type="button" className="btn btn-primary" style={{ flex: 1, fontSize: 11.5, padding: '5px 6px' }} onClick={() => setAddContactOpen(v => !v)}>
                    <Plus size={12} /> 加联系人
                  </button>
                  <button
                    type="button"
                    className={`btn ${groupPickMode ? 'btn-gold' : ''}`}
                    style={{ flex: 1, fontSize: 11.5, padding: '5px 6px' }}
                    onClick={() => {
                      setGroupPickMode(v => !v);
                      setGroupSelectedIds([]);
                    }}
                  >
                    <Users size={12} /> 建群聊
                  </button>
                </div>

                {addContactOpen && (
                  <div className="card" style={{ padding: 9, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <input className="input" style={{ fontSize: 12, padding: '4px 7px' }} placeholder="角色名（如 小光/竹兰/山梨博士）" value={newCtName} onChange={e => setNewCtName(e.target.value)} />
                    <input className="input" style={{ fontSize: 12, padding: '4px 7px' }} placeholder="身份备注（可选）" value={newCtRole} onChange={e => setNewCtRole(e.target.value)} />
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ fontSize: 11.5, padding: '4px 8px' }}
                      onClick={async () => {
                        if (!newCtName.trim()) return;
                        try {
                          const res = await api.phoneAddContact(save.id, { name: newCtName, roleTitle: newCtRole });
                          applySave(res.save);
                          setNewCtName('');
                          setNewCtRole('');
                          setAddContactOpen(false);
                          showToast(`已添加联系人「${res.contact.name}」`);
                        } catch (err: any) {
                          showToast(err?.message || String(err));
                        }
                      }}
                    >
                      确认添加
                    </button>
                  </div>
                )}

                {groupPickMode && (
                  <div className="card" style={{ padding: 9, display: 'flex', flexDirection: 'column', gap: 6, borderColor: 'var(--gold)' }}>
                    <input className="input" style={{ fontSize: 12, padding: '4px 7px' }} placeholder="群聊名称（留空自动命名）" value={groupTitle} onChange={e => setGroupTitle(e.target.value)} />
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>点击下方联系人勾选成员（已选 {groupSelectedIds.length} 人）</div>
                    <button
                      type="button"
                      className="btn btn-gold"
                      style={{ fontSize: 11.5, padding: '4px 8px' }}
                      disabled={groupSelectedIds.length < 2}
                      onClick={async () => {
                        const res = await api.phoneCreateChat(save.id, { memberIds: groupSelectedIds, isGroup: true, title: groupTitle });
                        applySave(res.save);
                        setActiveChatId(res.thread.id);
                        setGroupPickMode(false);
                        setGroupTitle('');
                        setGroupSelectedIds([]);
                      }}
                    >
                      发起群聊
                    </button>
                  </div>
                )}

                {/* Existing Chat Threads */}
                {phone.chatThreads.length > 0 && (
                  <div className="card" style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-muted)' }}>最近会话</div>
                    {phone.chatThreads.map(th => (
                      <button
                        key={th.id}
                        type="button"
                        className={`btn ${activeChatId === th.id ? 'btn-primary' : ''}`}
                        style={{ justifyContent: 'space-between', padding: '6px 8px', fontSize: 12 }}
                        onClick={() => setActiveChatId(th.id)}
                      >
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {th.isGroup ? '👥 ' : '💬 '}
                          {th.title}
                        </span>
                        {th.syncToStory && <span style={{ fontSize: 10 }}>📌</span>}
                      </button>
                    ))}
                  </div>
                )}

                {/* Contacts Roster */}
                <div className="card" style={{ padding: 8, display: 'flex', flexDirection: 'column', gap: 5, flex: 1, overflowY: 'auto' }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-muted)' }}>
                    通讯录 ({phone.contacts.length} 人 · 自动同步好感度)
                  </div>
                  {phone.contacts.length === 0 ? (
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', padding: 8 }}>
                      暂无联系人，可在剧情中结识角色自动同步，或点上方「加联系人」手动添加！
                    </div>
                  ) : (
                    phone.contacts.map(ct => {
                      const picked = groupSelectedIds.includes(ct.id);
                      return (
                        <button
                          key={ct.id}
                          type="button"
                          className={`btn ${picked ? 'btn-gold' : ''}`}
                          style={{ justifyContent: 'space-between', padding: '6px 8px', fontSize: 12 }}
                          onClick={async () => {
                            if (groupPickMode) {
                              setGroupSelectedIds(prev => (prev.includes(ct.id) ? prev.filter(x => x !== ct.id) : [...prev, ct.id]));
                              return;
                            }
                            const res = await api.phoneCreateChat(save.id, { memberIds: [ct.id], isGroup: false });
                            applySave(res.save);
                            setActiveChatId(res.thread.id);
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7, textAlign: 'left', overflow: 'hidden', flex: 1 }}>
                            {ct.avatarDataUrl && (
                              <img
                                src={ct.avatarDataUrl}
                                alt={ct.name}
                                style={{ width: 26, height: 26, borderRadius: 6, objectFit: 'cover', flexShrink: 0 }}
                              />
                            )}
                            <div style={{ overflow: 'hidden' }}>
                              <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 4 }}>
                                <span>{ct.name}</span>
                                {ct.isDlc && (
                                  <span className="tag-badge" style={{ fontSize: 9.5, padding: '0 4px' }}>
                                    DLC
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: 10.5, opacity: 0.75, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {ct.roleTitle || '训练家'}
                              </div>
                            </div>
                          </div>
                          {ct.lastSyncedAffinity !== undefined && (
                            <span style={{ fontSize: 10.5, color: 'var(--danger)', flexShrink: 0 }}>❤️{ct.lastSyncedAffinity}</span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right Chat Pane */}
              <div className="card phone-contacts-chat" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10, minHeight: 460 }}>
                {!activeChat ? (
                  <div style={{ margin: 'auto', textAlign: 'center', color: 'var(--text-secondary)', fontSize: 13 }}>
                    在左侧点击任意联系人开启私聊，或点「建群聊」拉多人聊天！
                  </div>
                ) : (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap', borderBottom: '1px solid var(--border-color)', paddingBottom: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        <button
                          type="button"
                          className="btn phone-contacts-back-btn"
                          style={{ padding: '3px 8px', fontSize: 11.5, flexShrink: 0 }}
                          onClick={() => setActiveChatId('')}
                        >
                          ← 返回
                        </button>
                        <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {activeChat.isGroup ? '👥 ' : '💬 '}{activeChat.title}
                        </strong>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {(() => {
                          const diyContact = !activeChat.isGroup
                            ? phone.contacts.find(c => c.id === activeChat.memberIds[0] && c.diyCharacterId)
                            : undefined;
                          if (!diyContact?.diyCharacterId) return null;
                          return (
                            <button
                              type="button"
                              className="btn btn-primary"
                              style={{ padding: '3px 9px', fontSize: 11.5 }}
                              disabled={inBattle || busy}
                              onClick={async () => {
                                setBusy(true);
                                try {
                                  await useAppStore.getState().startQuickBattle({ diyCharacterId: diyContact.diyCharacterId });
                                  onClose();
                                  showToast(`⚔️ 已向 ${diyContact.name} 发起切磋对战！`);
                                } catch (err: any) {
                                  showToast(`发起对战失败：${err?.message || err}`);
                                } finally {
                                  setBusy(false);
                                }
                              }}
                            >
                              <Swords size={12} /> 邀请切磋
                            </button>
                          );
                        })()}
                      <button
                        type="button"
                        className={`btn ${activeChat.syncToStory ? 'btn-gold' : ''}`}
                        style={{ padding: '3px 9px', fontSize: 11.5 }}
                        onClick={async () => {
                          const res = await api.phoneChatToggleSync(save.id, activeChat.id, !activeChat.syncToStory);
                          applySave(res.save);
                          showToast(res.thread.syncToStory ? '已开启剧情同步：下轮主线 AI 会记得你们短信里的约定！' : '已关闭此会话剧情同步');
                        }}
                      >
                        <Pin size={12} /> {activeChat.syncToStory ? '已同步主线' : '同步到主线剧情'}
                      </button>
                      </div>
                    </div>

                    <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {activeChat.messages.length === 0 ? (
                        <div style={{ margin: 'auto', fontSize: 12, color: 'var(--text-muted)' }}>发条消息打个招呼吧~</div>
                      ) : (
                        activeChat.messages.map(m => (
                          <div
                            key={m.id}
                            style={{
                              alignSelf: m.isPlayer ? 'flex-end' : 'flex-start',
                              maxWidth: '80%',
                              padding: '8px 11px',
                              borderRadius: 'var(--radius-md)',
                              background: m.isPlayer ? 'var(--accent)' : 'rgba(128,128,128,0.14)',
                              color: m.isPlayer ? 'var(--accent-text)' : 'var(--text-primary)',
                            }}
                          >
                            <div style={{ fontSize: 10.5, opacity: 0.8, marginBottom: 2, fontWeight: 700 }}>{m.sender}</div>
                            <div style={{ fontSize: 13, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{m.content}</div>
                          </div>
                        ))
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        className="input"
                        style={{ flex: 1, minWidth: 0 }}
                        disabled={busy}
                        placeholder={`给 ${activeChat.title} 发消息...`}
                        value={chatInput}
                        onChange={e => setChatInput(e.target.value)}
                        onKeyDown={async e => {
                          if (e.key === 'Enter' && chatInput.trim() && !busy) {
                            setBusy(true);
                            try {
                              const res = await api.phoneSendChat(save.id, activeChat.id, chatInput);
                              applySave(res.save);
                              setChatInput('');
                            } catch (err: any) {
                              showToast(err?.message || String(err));
                            } finally {
                              setBusy(false);
                            }
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ flexShrink: 0 }}
                        disabled={busy || !chatInput.trim()}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            const res = await api.phoneSendChat(save.id, activeChat.id, chatInput);
                            applySave(res.save);
                            setChatInput('');
                          } catch (err: any) {
                            showToast(err?.message || String(err));
                          } finally {
                            setBusy(false);
                          }
                        }}
                      >
                        <Send size={13} /> {busy ? '发送中...' : '发送'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          ) : activeApp === 'shop' ? (
            /* ==================== 3. DEVON SHOP ==================== */
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" className={`btn ${shopTab === 'buy' ? 'btn-primary' : ''}`} onClick={() => setShopTab('buy')}>
                    <ShoppingBag size={13} /> 购买商品（快龙特快）
                  </button>
                  <button type="button" className={`btn ${shopTab === 'sell' ? 'btn-gold' : ''}`} onClick={() => setShopTab('sell')}>
                    💰 出售背包物资
                  </button>
                  <button type="button" className={`btn ${shopTab === 'reprint' ? 'btn-primary' : ''}`} onClick={() => setShopTab('reprint')}>
                    📀 招式记录蓝图复刻 ({phone?.unlockedTmRecipes?.length || 0})
                  </button>
                </div>
                {shopTab === 'buy' && (
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                    <span>单次购买数量：</span>
                    {[1, 5, 10].map(q => (
                      <button key={q} type="button" className={`btn ${shopQty === q ? 'btn-primary' : ''}`} style={{ padding: '2px 8px', fontSize: 11.5 }} onClick={() => setShopQty(q)}>
                        ×{q}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {shopTab === 'buy' ? (() => {
                const curCmd = Math.max(0, Math.floor(save.state.trainer.commandLevel || 15));
                const tierName =
                  curCmd >= 75
                    ? '殿堂大师货架'
                    : curCmd >= 60
                      ? '天王/高阶货架'
                      : curCmd >= 55
                        ? '馆主/联盟货架'
                        : curCmd >= 45
                          ? '精英货架'
                          : curCmd >= 35
                            ? '中坚货架'
                            : curCmd >= 25
                              ? '进阶货架'
                              : '新手货架';
                const envAny = save.state.environment as any;
                const dateKey =
                  String(envAny?.date || envAny?.calendarDate || '').trim() ||
                  `D${Math.max(1, Math.floor(Number(envAny?.day || 1)))}`;
                const rollSeed = phone?.shopRollSeed ?? save.phone?.shopRollSeed ?? 1001;
                const martSnap = resolvePokeMartInventory(meta.shopCatalog, {
                  region: save.state.environment?.region,
                  location: save.state.environment?.location,
                  commandLevel: curCmd,
                  cheatMode,
                  rollSeed,
                  dateKey,
                });
                const { branch } = martSnap;
                const freeKey = `${branch.townCode}|${dateKey}`;
                const refreshIsFree = cheatMode || (phone?.shopLastFreeRefreshKey || save.phone?.shopLastFreeRefreshKey) !== freeKey;

                const unlockedByCat: Record<string, number> = { all: martSnap.unlockedCount, rare: 0 };
                for (const entry of martSnap.items) {
                  if (entry.unlocked) {
                    unlockedByCat[entry.item.category] = (unlockedByCat[entry.item.category] || 0) + 1;
                    if (entry.isCrossRegionRare) unlockedByCat.rare += 1;
                  }
                }
                const sortWeight = (x: typeof martSnap.items[number]) => {
                  if (x.unlocked && x.isCrossRegionRare) return 0; // 跨区稀有置顶高光！
                  if (x.unlocked) return 1;
                  if (x.inTownStock) return 2; // 本批已刷出但可命令等级不够
                  if (x.inRegion) return 3; // 本地区本批未刷出
                  return 4; // 其他地区
                };
                const filteredList = martSnap.items
                  .filter(x => {
                    if (shopCat === 'all') return true;
                    if (shopCat === 'rare') return Boolean(x.isCrossRegionRare);
                    return x.item.category === shopCat;
                  })
                  .filter(x => shopShowLocked || x.unlocked)
                  .sort((a, b) => sortWeight(a) - sortWeight(b));

                return (
                  <>
                    {/* Poké Mart Region/Area Code + Random Roll Seed + Cross-Region Rare Banner */}
                    <div
                      className="card"
                      style={{
                        padding: '9px 12px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 8,
                        background: 'rgba(56, 189, 248, 0.08)',
                        borderColor: 'rgba(56, 189, 248, 0.35)',
                        fontSize: 12,
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1, minWidth: 220 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <strong>🏪 友好商店</strong>
                          <span
                            className="tag-badge"
                            style={{
                              fontSize: 11,
                              fontFamily: 'monospace',
                              fontWeight: 800,
                              color: '#0284c7',
                              borderColor: 'rgba(2, 132, 199, 0.45)',
                              background: 'rgba(56, 189, 248, 0.14)',
                            }}
                          >
                            {branch.townCode}
                          </span>
                          <strong style={{ fontSize: 12.5 }}>
                            {branch.regionName} · {branch.townName}
                          </strong>
                          <span className="tag-badge" style={{ fontSize: 10.5 }}>
                            {branch.isDynamicWildCode ? '🌿 野外快龙配送' : `📍 ${branch.biomeLabel}`}
                          </span>
                          <span className="tag-badge" style={{ fontSize: 10.5, fontFamily: 'monospace' }}>
                            🎲 批号 #{rollSeed % 10000}
                          </span>
                          <span className="tag-badge" style={{ fontSize: 10.5 }}>
                            🎖️ 可命令 Lv.{curCmd} · {tierName}
                          </span>
                          {cheatMode && (
                            <span className="tag-badge" style={{ fontSize: 10.5, color: 'var(--gold)', borderColor: 'var(--gold)' }}>
                              ⚡ 作弊模式全目录免限
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 11.2, color: 'var(--text-secondary)' }}>
                          本批可购 <strong>{martSnap.unlockedCount}</strong> 件（含{' '}
                          <strong style={{ color: '#d97706' }}>✨ {unlockedByCat.rare} 件跨区稀有进货</strong>
                          {' '}· 本批货架共 {martSnap.inStockCount} 件）· 城镇与野外皆可使用，按地区/区域编号 + 随机数动态刷货，主产本地区并稀有刷出外地珍品！
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-gold"
                          style={{ padding: '4px 10px', fontSize: 11.5 }}
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              const res = await api.phoneShopRefresh(save.id);
                              applySave(res.save);
                              const rareCnt = res.shopInventory?.rareCrossRegionCount || 0;
                              showToast(
                                `🎲 已刷新友好商店目录${res.cost > 0 ? `（调货费 ₽${res.cost}）` : '（今日首次免费）'}！本批刷出 ${rareCnt} 件跨区稀有商品！`,
                              );
                            } catch (err: any) {
                              showToast(err?.message || String(err));
                            } finally {
                              setBusy(false);
                            }
                          }}
                        >
                          <RefreshCw size={12} /> 换一批货架（{refreshIsFree ? '免费' : '₽200'}）
                        </button>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={shopShowLocked}
                            onChange={e => setShopShowLocked(e.target.checked)}
                          />
                          <span>预览未刷出 / 未解锁目录</span>
                        </label>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      {Object.entries(SHOP_CAT_LABELS).map(([k, label]) => {
                        const cnt = unlockedByCat[k] || 0;
                        const isRareTab = k === 'rare';
                        return (
                          <button
                            key={k}
                            type="button"
                            className={`btn ${shopCat === k ? (isRareTab ? 'btn-gold' : 'btn-primary') : ''}`}
                            style={{
                              padding: '3px 9px',
                              fontSize: 11.5,
                              ...(isRareTab && shopCat !== k && cnt > 0
                                ? { borderColor: '#f59e0b', color: '#d97706' }
                                : {}),
                            }}
                            onClick={() => setShopCat(k)}
                          >
                            {label} ({cnt})
                          </button>
                        );
                      })}
                    </div>

                    {filteredList.length === 0 ? (
                      <div className="card" style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12.5 }}>
                        当前批次【{branch.townCode} #{rollSeed % 10000}】在 Lv.{curCmd} 档位下该分类暂无商品，可点右上角「🎲 换一批货架」或勾选「预览未刷出 / 未解锁目录」查看！
                      </div>
                    ) : (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: 8 }}>
                        {filteredList.map(entry => {
                          const it = entry.item;
                          const owned = save.state.bag[it.bagKey] || 0;
                          const total = it.price * shopQty;
                          const afford = (save.state.trainer.money || 0) >= total;
                          const reqCmd = it.minCommandLevel ?? 15;
                          const isRare = Boolean(entry.isCrossRegionRare);
                          const badgeColor = isRare
                            ? '#d97706'
                            : entry.stockTag === '地区特产'
                              ? '#ea580c'
                              : entry.stockTag === '地区技能机'
                                ? '#7c3aed'
                                : entry.stockTag === '本区随机'
                                  ? '#0284c7'
                                  : undefined;
                          return (
                            <div
                              key={it.id}
                              className="card"
                              style={{
                                padding: 10,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 6,
                                opacity: entry.unlocked ? 1 : 0.62,
                                ...(isRare && entry.unlocked
                                  ? {
                                      borderColor: 'rgba(245, 158, 11, 0.72)',
                                      background: 'rgba(245, 158, 11, 0.07)',
                                    }
                                  : {}),
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <ItemIcon itemId={it.iconItemId || it.id} nameCn={it.nameCn} moveType={it.moveType} size={26} />
                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <div style={{ fontWeight: 800, fontSize: 13, display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
                                    <span>{it.nameCn}</span>
                                    {entry.stockTag !== '常备' && (
                                      <span
                                        className="tag-badge"
                                        style={{
                                          fontSize: 9.5,
                                          padding: '0 5px',
                                          color: badgeColor,
                                          borderColor: badgeColor,
                                          ...(isRare ? { background: 'rgba(245, 158, 11, 0.16)', fontWeight: 800 } : {}),
                                        }}
                                      >
                                        {isRare ? `✨ 跨区稀有·${entry.originRegionLabel || '外地'}` : entry.stockTag}
                                      </span>
                                    )}
                                    {!isRare && it.regions && it.regions.length > 0 && it.regions.length <= 3 && (
                                      <span className="tag-badge" style={{ fontSize: 9.5, padding: '0 5px', opacity: 0.88 }}>
                                        {it.regions.join('/')}
                                      </span>
                                    )}
                                    {reqCmd > 15 && (
                                      <span className="tag-badge" style={{ fontSize: 9.5, padding: '0 5px', opacity: 0.85 }}>
                                        Lv.{reqCmd}+
                                      </span>
                                    )}
                                  </div>
                                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>背包持有：{owned}</div>
                                </div>
                                <strong style={{ color: 'var(--gold)', fontSize: 13 }}>₽{it.price}</strong>
                              </div>
                              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', flex: 1 }}>{it.descCn}</div>
                              <button
                                type="button"
                                className={`btn ${entry.unlocked ? (isRare ? 'btn-gold' : 'btn-primary') : ''}`}
                                style={{ padding: '4px 8px', fontSize: 11.5 }}
                                disabled={!entry.unlocked || !afford}
                                onClick={async () => {
                                  try {
                                    const res = await api.phoneShopBuy(save.id, it.id, shopQty);
                                    applySave(res.save);
                                    showToast(`已购入${isRare ? '【跨区稀有】' : ''} ${it.nameCn} ×${shopQty}（花费 ₽${res.totalCost}）！`);
                                  } catch (err: any) {
                                    showToast(err?.message || String(err));
                                  }
                                }}
                              >
                                {!entry.unlocked
                                  ? `${entry.inTownStock ? '🔒' : !entry.inRegion ? '🗺️' : '🎲'} ${entry.lockReason}`
                                  : afford
                                    ? `下单 ×${shopQty} (₽${total})`
                                    : `余额不足 (需 ₽${total})`}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                );
              })() : shopTab === 'reprint' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div className="card" style={{ padding: 12, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                    💿 <strong>双轨制招式蓝图库：</strong>凡在旅途中教学消耗过的单次「招式记录」，都会自动录入友好商店云端蓝图库，随时可支付 <strong>₽3,000</strong> 重新刻录 1 张送回背包！
                  </div>
                  {!phone?.unlockedTmRecipes || phone.unlockedTmRecipes.length === 0 ? (
                    <div className="card" style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12.5 }}>
                      暂未登记已消耗的招式记录蓝图。在背包给宝可梦使用招式记录后将自动解锁对应蓝图！
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 8 }}>
                      {phone.unlockedTmRecipes.map(moveName => {
                        const afford = (save.state.trainer.money || 0) >= 3000;
                        const bagCount = save.state.bag[`招式记录·${moveName}`] || save.state.bag[`技能机·${moveName}`] || 0;
                        return (
                          <div key={moveName} className="card" style={{ padding: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <ItemIcon nameCn={`招式记录·${moveName}`} size={24} />
                              <div>
                                <div style={{ fontWeight: 800, fontSize: 13 }}>招式记录·{moveName}</div>
                                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>当前持有：{bagCount} · 刻录费 ₽3,000</div>
                              </div>
                            </div>
                            <button
                              type="button"
                              className="btn btn-primary"
                              style={{ padding: '4px 10px', fontSize: 11.5 }}
                              disabled={!afford || busy}
                              onClick={async () => {
                                setBusy(true);
                                try {
                                  const res = await api.phoneShopReprintTm(save.id, moveName);
                                  applySave(res.save);
                                  showToast(res.message);
                                } catch (err: any) {
                                  showToast(err?.message || String(err));
                                } finally {
                                  setBusy(false);
                                }
                              }}
                            >
                              {afford ? '刻录 ×1' : '余额不足'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 8 }}>
                  {Object.entries(save.state.bag)
                    .filter(([k, v]) => v > 0 && !['phone', 'pokedex_device', 'megaring', 'zpowerring', 'dynamaxband', 'teraorb'].includes(k))
                    .map(([k, count]) => {
                      const found = meta.shopCatalog.find(i => i.bagKey === k || i.id === k);
                      const unitSell = found?.sellPrice || 150;
                      return (
                        <div key={k} className="card" style={{ padding: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <ItemIcon itemId={found?.iconItemId || k} nameCn={found?.nameCn || k} moveType={found?.moveType} size={24} />
                            <div>
                              <div style={{ fontWeight: 800, fontSize: 12.5 }}>{found?.nameCn || k}</div>
                              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>持有 ×{count} · 回收价 ₽{unitSell}</div>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="btn btn-gold"
                            style={{ padding: '4px 8px', fontSize: 11.5 }}
                            onClick={async () => {
                              try {
                                const res = await api.phoneShopSell(save.id, k, 1);
                                applySave(res.save);
                                showToast(`出售成功，获得 ₽${res.earned}！`);
                              } catch (err: any) {
                                showToast(err?.message || String(err));
                              }
                            }}
                          >
                            卖 1 个
                          </button>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          ) : activeApp === 'nursery' ? (
            /* ==================== 4. DEVON NURSERY ==================== */
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <strong style={{ fontSize: 14 }}>🥚 亲本配对与产蛋（支持百变怪万能配对、红线 5V 遗传、父母招式自动遗传）</strong>
                <div className="mobile-stack-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>亲本 A</label>
                    <select className="select" value={parentAUid} onChange={e => setParentAUid(e.target.value)}>
                      <option value="">-- 选择亲本 A（队伍/盒子）--</option>
                      {allOwnedMons.map(({ mon, source }) => (
                        <option key={mon.uid} value={mon.uid}>
                          [{source === 'party' ? '队' : '盒'}] {mon.nickname || mon.nameCn} Lv.{mon.level} ({mon.gender}·{mon.nature})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>亲本 B</label>
                    <select className="select" value={parentBUid} onChange={e => setParentBUid(e.target.value)}>
                      <option value="">-- 选择亲本 B（队伍/盒子）--</option>
                      {allOwnedMons.map(({ mon, source }) => (
                        <option key={mon.uid} value={mon.uid}>
                          [{source === 'party' ? '队' : '盒'}] {mon.nickname || mon.nameCn} Lv.{mon.level} ({mon.gender}·{mon.nature})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', fontSize: 12 }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                    <input type="checkbox" checked={useDestinyKnot} onChange={e => setUseDestinyKnot(e.target.checked)} />
                    🧵 红线精育服务（遗传 5 项个体值，服务费 ₽1500；普通 ₽500）
                  </label>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', maxWidth: '100%' }}>
                    <span>🪨 不变之石锁性格：</span>
                    <select className="select" style={{ width: 'auto', minWidth: 135, maxWidth: '100%', padding: '2px 6px', fontSize: 11.5 }} value={lockNatureFrom} onChange={e => setLockNatureFrom(e.target.value as any)}>
                      <option value="none">随机性格</option>
                      <option value="A">锁定亲本 A 性格</option>
                      <option value="B">锁定亲本 B 性格</option>
                    </select>
                  </div>
                </div>

                {compatResult && (
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 'var(--radius-sm)',
                      background: compatResult.compatible ? 'rgba(34,197,94,0.12)' : 'rgba(244,63,94,0.12)',
                      fontSize: 12,
                    }}
                  >
                    <strong>{compatResult.compatible ? '✅ ' : '❌ '}{compatResult.reason}</strong>
                    {compatResult.eggMovesCnPreview && compatResult.eggMovesCnPreview.length > 0 && (
                      <div style={{ marginTop: 3, color: 'var(--gold)' }}>
                        ✨ 可直接继承父母遗传招式：{compatResult.eggMovesCnPreview.join('、')}
                      </div>
                    )}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!compatResult?.compatible}
                    onClick={async () => {
                      try {
                        const res = await api.phoneNurseryBreed(save.id, {
                          parentAUid,
                          parentBUid,
                          useDestinyKnot,
                          lockNatureFrom,
                        });
                        applySave(res.save);
                        showToast(`培育成功！获得了【${res.egg.nameCn}的精灵蛋】！`);
                      } catch (err: any) {
                        showToast(err?.message || String(err));
                      }
                    }}
                  >
                    <Sparkles size={13} /> 委托产蛋（₽{useDestinyKnot ? 1500 : 500}）
                  </button>
                </div>
              </div>

              {/* Active Eggs Incubator */}
              <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <strong style={{ fontSize: 13.5 }}>🐣 孵蛋器 ({phone.nurseryEggs.length}/6 · 推进剧情自动计步)</strong>
                {phone.nurseryEggs.length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>当前没有托管中的精灵蛋</div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 8 }}>
                    {phone.nurseryEggs.map(egg => {
                      const pct = Math.round(((egg.stepsTotal - egg.stepsRemaining) / Math.max(1, egg.stepsTotal)) * 100);
                      return (
                        <div key={egg.id} className="card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong>🥚 {egg.nameCn}的蛋 {egg.shiny ? '✨' : ''}</strong>
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              {egg.stepsRemaining <= 0 ? '已就绪!' : `剩 ${egg.stepsRemaining} 步`}
                            </span>
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                            双亲：{egg.parentAName} × {egg.parentBName} · 性格：{egg.inheritedNature}
                          </div>
                          <div className="hp-track">
                            <div className="hp-fill hp-high" style={{ width: `${pct}%` }} />
                          </div>
                          <button
                            type="button"
                            className={`btn ${egg.stepsRemaining <= 0 ? 'btn-gold' : 'btn-primary'}`}
                            style={{ padding: '4px 8px', fontSize: 11.5 }}
                            disabled={inBattle}
                            onClick={async () => {
                              try {
                                const res = await api.phoneNurseryHatch(save.id, egg.id, egg.stepsRemaining > 0);
                                applySave(res.save);
                                showToast(
                                  `🎊 孵化成功！Lv.1 ${res.child.shiny ? '✨闪光' : ''}${res.child.nameCn} 已送入${res.destination === 'party' ? '同行队伍' : '电脑盒子'}！`,
                                );
                              } catch (err: any) {
                                showToast(err?.message || String(err));
                              }
                            }}
                          >
                            {egg.stepsRemaining <= 0 ? '🐣 立即孵化！' : '🔥 培育屋恒温加速孵化'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Pedigree Records */}
              {phone.nurseryPedigree.length > 0 && (
                <div className="card" style={{ padding: 12 }}>
                  <strong style={{ fontSize: 13 }}>📜 培育家谱档案（最近 {phone.nurseryPedigree.length} 条）</strong>
                  <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--text-secondary)' }}>
                    {phone.nurseryPedigree.slice(0, 10).map(p => (
                      <div key={p.id}>
                        • <strong>{p.childNameCn}</strong>（双亲：{p.parentAName} × {p.parentBName}
                        {p.inheritedEggMoves.length > 0 ? ` · 遗传招式：${p.inheritedEggMoves.join('、')}` : ''}）
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : activeApp === 'pasture' ? (
            /* ==================== 5. POKEMON PASTURE ==================== */
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <strong style={{ fontSize: 14 }}>🌿 宝可梦后院生态区（当前放养 {phone.pastureEntries.length}/12）</strong>
                  <button
                    type="button"
                    className="btn btn-gold"
                    disabled={phone.pastureEntries.length === 0}
                    onClick={async () => {
                      try {
                        const res = await api.phonePastureSimulate(save.id);
                        applySave(res.save);
                        showToast(
                          `巡视完毕！更新 ${res.newLogs} 条放养日记${res.rewards.length > 0 ? `，伙伴们捡回了：${res.rewards.join('、')}！` : '，伙伴亲密度上升！'}`,
                        );
                      } catch (err: any) {
                        showToast(err?.message || String(err));
                      }
                    }}
                  >
                    <Sun size={13} /> 巡视后院 / 模拟放养一天
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>放养生态区</label>
                    <select className="select" value={pastureBiome} onChange={e => setPastureBiome(e.target.value as PastureBiomeId)}>
                      {meta.pastureBiomes.map(b => (
                        <option key={b.id} value={b.id}>{b.icon} {b.name} — {b.desc}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 11.5, fontWeight: 700, display: 'block', marginBottom: 4 }}>配套设施</label>
                    <select className="select" value={pastureFacility} onChange={e => setPastureFacility(e.target.value as PastureFacilityId)}>
                      {meta.pastureFacilities.map(f => (
                        <option key={f.id} value={f.id}>{f.name}（{f.bonusDesc}）</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Quick Send From Party/Box */}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>点选送入后院：</span>
                  {allOwnedMons.slice(0, 12).map(({ mon, source }) => (
                    <button
                      key={mon.uid}
                      type="button"
                      className="btn"
                      style={{ padding: '3px 8px', fontSize: 11.5 }}
                      disabled={inBattle || (source === 'party' && save.state.party.length <= 1)}
                      onClick={async () => {
                        try {
                          const res = await api.phonePastureSend(save.id, {
                            source,
                            uid: mon.uid,
                            biomeId: pastureBiome,
                            facilityId: pastureFacility,
                          });
                          applySave(res.save);
                          showToast(`已将 ${mon.nickname || mon.nameCn} 送入后院放养！`);
                        } catch (err: any) {
                          showToast(err?.message || String(err));
                        }
                      }}
                    >
                      <Trees size={11} /> [{source === 'party' ? '队' : '盒'}] {mon.nickname || mon.nameCn}
                    </button>
                  ))}
                </div>
              </div>

              {/* Active Pasture Residents */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 8 }}>
                {phone.pastureEntries.map(entry => {
                  const biome = meta.pastureBiomes.find(b => b.id === entry.biomeId);
                  return (
                    <div key={entry.pokemon.uid} className="card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <PokemonSprite speciesId={entry.pokemon.speciesId} num={entry.pokemon.speciesNum} alt={entry.pokemon.nameCn} shiny={entry.pokemon.shiny} size={44} pixel={isPixel} />
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 800, fontSize: 13 }}>
                            {entry.pokemon.nickname || entry.pokemon.nameCn} Lv.{entry.pokemon.level}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                            {biome?.icon} {biome?.name} · 心情：{entry.mood}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--danger)' }}>
                            <Heart size={10} /> 亲密 {entry.pokemon.happiness} · 已放养 {entry.daysStayed} 天
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 5 }}>
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ flex: 1, padding: '4px 6px', fontSize: 11.5 }}
                          disabled={inBattle}
                          onClick={async () => {
                            const res = await api.phonePastureRecall(save.id, entry.pokemon.uid, 'party');
                            applySave(res.save);
                            showToast(`已将伙伴召回至${res.destination === 'party' ? '同行队伍' : '电脑盒子'}！`);
                          }}
                        >
                          召回队伍
                        </button>
                        <button
                          type="button"
                          className="btn"
                          style={{ flex: 1, padding: '4px 6px', fontSize: 11.5 }}
                          disabled={inBattle}
                          onClick={async () => {
                            const res = await api.phonePastureRecall(save.id, entry.pokemon.uid, 'box');
                            applySave(res.save);
                            showToast('已将伙伴送回电脑盒子！');
                          }}
                        >
                          送回盒子
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pasture Logs */}
              <div className="card" style={{ padding: 12 }}>
                <strong style={{ fontSize: 13 }}>📓 后院生态日记</strong>
                <div style={{ marginTop: 6, maxHeight: 170, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: 'var(--text-secondary)' }}>
                  {phone.pastureLogs.length === 0 ? (
                    <div>暂无放养日记</div>
                  ) : (
                    phone.pastureLogs.slice(0, 20).map(log => (
                      <div key={log.id}>• {log.text}</div>
                    ))
                  )}
                </div>
              </div>
            </div>
          ) : activeApp === 'home' ? (
            /* ==================== 6. CROSS-SAVE POKEMON HOME ==================== */
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              {/* Left: Current Save -> Upload */}
              <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <strong style={{ fontSize: 13.5, color: 'var(--accent)' }}>
                  ⬆️ 当前存档「{save.name}」上传至宝可梦HOME
                </strong>
                <input
                  className="input"
                  style={{ fontSize: 12, padding: '5px 8px' }}
                  placeholder="可选寄放备注（如：神奥通关王牌留念）..."
                  value={homeNote}
                  onChange={e => setHomeNote(e.target.value)}
                />
                <div style={{ maxHeight: 460, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {allOwnedMons.map(({ mon, source }) => (
                    <div
                      key={mon.uid}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '6px 8px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-color)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <PokemonSprite speciesId={mon.speciesId} num={mon.speciesNum} alt={mon.nameCn} shiny={mon.shiny} size={36} pixel={isPixel} />
                        <div>
                          <div style={{ fontWeight: 800, fontSize: 12.5 }}>
                            [{source === 'party' ? '队' : '盒'}] {mon.nickname || mon.nameCn} {mon.shiny ? '✨' : ''}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Lv.{mon.level} · {mon.abilityCn}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ padding: '4px 8px', fontSize: 11.5 }}
                        disabled={inBattle || (source === 'party' && save.state.party.length <= 1)}
                        onClick={async () => {
                          try {
                            const res = await api.phoneHomeUpload(save.id, { source, uid: mon.uid, note: homeNote });
                            applySave(res.save);
                            setHomeMons(res.home);
                            setHomeNote('');
                            showToast(`已将 ${mon.nickname || mon.nameCn} 上传至宝可梦HOME！`);
                          } catch (err: any) {
                            showToast(err?.message || String(err));
                          }
                        }}
                      >
                        <CloudUpload size={12} /> 上传
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right: Global Cross-Save HOME -> Withdraw */}
              <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8, borderColor: '#38bdf8' }}>
                <strong style={{ fontSize: 13.5, color: '#38bdf8' }}>
                  ☁️ 宝可梦HOME ({homeMons.length} 只 · 全部存档通用)
                </strong>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  存在本地独立文件 <code>pokemon_home.json</code>，切换任意新旧存档都可以直接取回使用！
                </div>
                <div style={{ maxHeight: 460, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {homeMons.length === 0 ? (
                    <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12.5 }}>
                      云仓暂时空空的，从左侧上传一只爱宠即可跨存档传递！
                    </div>
                  ) : (
                    homeMons.map(item => (
                      <div
                        key={item.homeId}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: '7px 9px',
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid var(--border-color)',
                          background: 'rgba(56,189,248,0.06)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <PokemonSprite speciesId={item.pokemon.speciesId} num={item.pokemon.speciesNum} alt={item.pokemon.nameCn} shiny={item.pokemon.shiny} size={38} pixel={isPixel} />
                          <div>
                            <div style={{ fontWeight: 800, fontSize: 12.5 }}>
                              {item.pokemon.nickname || item.pokemon.nameCn} Lv.{item.pokemon.level} {item.pokemon.shiny ? '✨' : ''}
                            </div>
                            <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                              来自：{item.sourceSaveName}（{item.sourceTrainerName}）{item.note ? ` · ${item.note}` : ''}
                            </div>
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button
                            type="button"
                            className="btn btn-gold"
                            style={{ padding: '4px 7px', fontSize: 11 }}
                            disabled={inBattle}
                            onClick={async () => {
                              try {
                                const res = await api.phoneHomeWithdraw(save.id, item.homeId, 'party');
                                applySave(res.save);
                                setHomeMons(res.home);
                                showToast(`已取回 ${res.pokemon.nameCn} 至${res.destination === 'party' ? '同行队伍' : '电脑盒子'}！`);
                              } catch (err: any) {
                                showToast(err?.message || String(err));
                              }
                            }}
                          >
                            <CloudDownload size={11} /> 入队
                          </button>
                          <button
                            type="button"
                            className="btn"
                            style={{ padding: '4px 7px', fontSize: 11 }}
                            disabled={inBattle}
                            onClick={async () => {
                              try {
                                const res = await api.phoneHomeWithdraw(save.id, item.homeId, 'box');
                                applySave(res.save);
                                setHomeMons(res.home);
                                showToast(`已取回 ${res.pokemon.nameCn} 至电脑盒子！`);
                              } catch (err: any) {
                                showToast(err?.message || String(err));
                              }
                            }}
                          >
                            入盒
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          ) : activeApp === 'trade' ? (
            /* ==================== 8. TRADE TERMINAL (NO FREE TRADE-EVO) ==================== */
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <strong style={{ fontSize: 14 }}>🔄 GTS 远程通讯交换终端</strong>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className={`btn ${tradeMode === 'wonder' ? 'btn-primary' : ''}`}
                      style={{ padding: '4px 10px', fontSize: 12 }}
                      onClick={() => setTradeMode('wonder')}
                    >
                      🌐 奇迹随机交换
                    </button>
                    <button
                      type="button"
                      className={`btn ${tradeMode === 'npc' ? 'btn-gold' : ''}`}
                      style={{ padding: '4px 10px', fontSize: 12 }}
                      onClick={() => setTradeMode('npc')}
                    >
                      🤝 挚友 NPC 定向交换（好感 ≥ 50）
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                  {tradeMode === 'wonder'
                    ? '将选中的宝可梦送入全球奇迹交换网络，随机换回一只同等级段异国训练家培育的宝可梦（保底含高个体项）。'
                    : '与人际好感度 ≥ 50 的熟识训练家远程交换宝可梦，对方会回赠符合其擅长属性或地区特色的宝可梦。'}
                  <span style={{ color: 'var(--gold)', marginLeft: 6 }}>
                    （注：通信进化请使用实体道具【连接绳】，本终端不触发免费通信进化）
                  </span>
                </div>

                {tradeMode === 'npc' && (
                  <div>
                    <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>选择交换对象（需好感度 ≥ 50）：</label>
                    {(() => {
                      const highAffNpcs = Object.entries(save.state.relationships).filter(([, r]) => (r.affinity || 0) >= 50);
                      return highAffNpcs.length === 0 ? (
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          当前尚无好感度达到 50 的结识角色，多在旅途中互动建立羁绊后再来邀约交换吧！
                        </div>
                      ) : (
                        <select className="select" value={tradeNpcName} onChange={e => setTradeNpcName(e.target.value)}>
                          <option value="">请选择挚友角色…</option>
                          {highAffNpcs.map(([name, r]) => (
                            <option key={name} value={name}>
                              {name}（❤️ 好感度 {r.affinity}）
                            </option>
                          ))}
                        </select>
                      );
                    })()}
                  </div>
                )}

                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, display: 'block', marginBottom: 4 }}>
                    选择要送出交换的宝可梦（若送出同行宝可梦，队伍需至少保留 2 只）：
                  </label>
                  <select className="select" value={tradeOfferUid} onChange={e => setTradeOfferUid(e.target.value)}>
                    <option value="">请选择宝可梦…</option>
                    {allOwnedMons.map(({ mon, source }) => (
                      <option key={mon.uid} value={mon.uid} disabled={source === 'party' && save.state.party.length <= 1}>
                        [{source === 'party' ? '同行' : '盒子'}] {mon.nickname || mon.nameCn} Lv.{mon.level}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy || inBattle || !tradeOfferUid || (tradeMode === 'npc' && !tradeNpcName)}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        const res = await api.phoneTrade(save.id, {
                          offerUid: tradeOfferUid,
                          mode: tradeMode,
                          npcName: tradeMode === 'npc' ? tradeNpcName : undefined,
                        });
                        applySave(res.save);
                        setTradeOfferUid('');
                        setLastTradeMsg(res.message);
                        showToast(res.message);
                      } catch (err: any) {
                        showToast(err?.message || String(err));
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    <RefreshCw size={13} /> {busy ? '通讯传送中…' : '确认发起通讯交换'}
                  </button>
                </div>
              </div>

              {lastTradeMsg && (
                <div className="card" style={{ padding: 12, borderColor: 'var(--success)', fontSize: 12.5 }}>
                  ✨ {lastTradeMsg}（已记入本层场外同步记录）
                </div>
              )}
            </div>
          ) : activeApp === 'expansion' ? (
            /* ==================== 9. GENERATIONAL PORTABLE EXPANSION MODULES ==================== */
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="card" style={{ padding: 12, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                ⌚ <strong>历代便携终端扩展舱：</strong>整合城都宝可齿轮、丰缘宝可领航员、神奥宝可表、合众即时通讯器、卡洛斯全息通讯器与伽勒尔洛托姆扩展卡。在旅途中获得或于各地区友好商店购入对应模块芯片后，在<strong>背包点击【📲 导入小手机】</strong>即可永久激活！
              </div>

              {expansionOutput && (
                <div
                  className="card"
                  style={{
                    padding: 12,
                    borderColor: 'var(--gold)',
                    background: 'color-mix(in srgb, var(--gold) 8%, var(--bg-card))',
                    fontSize: 12.5,
                    whiteSpace: 'pre-wrap',
                    lineHeight: 1.6,
                  }}
                >
                  <strong>📡 模块运行报告：</strong>
                  <div style={{ marginTop: 4 }}>{expansionOutput}</div>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(265px, 1fr))', gap: 9 }}>
                {Object.values(PHONE_EXPANSION_MODULES).map(mod => {
                  const unlocked = (phone?.unlockedModules || []).includes(mod.moduleId);
                  return (
                    <div
                      key={mod.moduleId}
                      className="card"
                      style={{
                        padding: 11,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                        opacity: unlocked ? 1 : 0.72,
                        borderColor: unlocked ? 'var(--accent)' : 'var(--border-color)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <strong style={{ fontSize: 13 }}>{mod.icon} {mod.title}</strong>
                        <span className="tag-badge" style={{ fontSize: 10, color: unlocked ? 'var(--success)' : 'var(--text-muted)' }}>
                          {unlocked ? '✓ 已激活' : '🔒 未导入'}
                        </span>
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--gold)' }}>{mod.eraTag} · 芯片：{mod.itemNameCn}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', flex: 1, lineHeight: 1.5 }}>{mod.desc}</div>
                      {unlocked ? (
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ padding: '4px 10px', fontSize: 11.5 }}
                          disabled={busy || inBattle}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              const res = await api.phoneExpansionAction(save.id, mod.moduleId);
                              applySave(res.save);
                              setExpansionOutput(res.message);
                              showToast(res.message);
                            } catch (err: any) {
                              showToast(err?.message || String(err));
                            } finally {
                              setBusy(false);
                            }
                          }}
                        >
                          ▶ 启动模块功能
                        </button>
                      ) : (
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          获取「{mod.itemNameCn}」后在背包点【📲 导入小手机】激活
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="card" style={{ padding: 28, textAlign: 'center', color: 'var(--text-secondary)' }}>
              <Lock size={24} style={{ marginBottom: 8, opacity: 0.6 }} />
              <div>该模块为预留插件插槽，后续版本可直接注册接入！</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
