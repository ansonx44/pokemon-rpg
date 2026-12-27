import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Swords,
  Send,
  Music,
  ChevronDown,
  ChevronUp,
  Heart,
  Shield,
  Coins,
  MapPin,
  Backpack,
  ScrollText,
  Crown,
  Flame,
  Trees,
  RotateCcw,
  Trash2,
  BarChart3,
  Zap,
  Star,
  HardDrive,
  Map as MapIcon,
  Smartphone,
  X,
} from 'lucide-react';
import {
  BAG_ITEM_CATALOG,
  MOVE_TARGET_CN,
  NATURES_CN,
  TYPE_CN,
  TYPE_COLORS,
  evaluateIvPotential,
  getPartnerTierByCommandLevel,
  getPartnerTierLabelCn,
  resolveTrainerAuras,
} from '@shared/constants';
import type { ParsedStoryMessage, PokedexMove, PokemonInstance, StatKey } from '@shared/types';
import { api } from '../api';
import { useAppStore } from '../store';
import { PokemonSprite } from './PokemonSprite';
import { UtahaEventProgressCard, UtahaProofreadCard, UtahaSpecialStatusCard } from './UtahaWidgets';
import { BoxModal } from './BoxModal';
import { PhoneModal } from './PhoneModal';
import { ItemIcon, ensureItemMeta, getItemCategoryCn } from './ItemIcon';
import { RegionMapViewer } from './RegionMapViewer';

const STAT_META: { key: StatKey; label: string; short: string; color: string }[] = [
  { key: 'hp', label: 'HP', short: 'HP', color: '#22c55e' },
  { key: 'atk', label: '攻击', short: '攻', color: '#f97316' },
  { key: 'def', label: '防御', short: '防', color: '#eab308' },
  { key: 'spa', label: '特攻', short: '特攻', color: '#38bdf8' },
  { key: 'spd', label: '特防', short: '特防', color: '#a855f7' },
  { key: 'spe', label: '速度', short: '速', color: '#ec4899' },
];

const PARTNER_TIER_LABEL: Record<string, string> = {
  none: '普通',
  iv31: '搭档 · 6V 潜力',
  elite: '搭档 · 精英 510',
  gym: '搭档 · 道馆 540',
  e4: '搭档 · 天王 570',
  champion: '搭档 · 冠军 600',
};

const STATUS_BADGE_CN: Record<string, string> = {
  par: '麻痹',
  brn: '灼伤',
  psn: '中毒',
  tox: '剧毒',
  slp: '睡眠',
  frz: '冰冻',
};

type PokemonDetailData = Awaited<ReturnType<typeof api.getPokemonMoves>> & {
  activeIds: string[];
};

export const StoryView: React.FC = () => {
  const {
    currentSave,
    config,
    personas,
    activePersonaId,
    refreshPersonas,
    battle,
    setCurrentSave,
    startQuickBattle,
    showToast,
    setTab,
    pendingOpeningPrompt,
    setPendingOpeningPrompt,
    pendingStoryDraft,
    setPendingStoryDraft,
  } = useAppStore();
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamThought, setStreamThought] = useState('');
  const [streamText, setStreamText] = useState('');
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [hudSubTab, setHudSubTab] = useState<'party' | 'bag' | 'quests' | 'npc'>('party');
  const [expandedBlocks, setExpandedBlocks] = useState<Record<string, boolean>>({});
  const [personaModalOpen, setPersonaModalOpen] = useState(false);
  const [personaEditId, setPersonaEditId] = useState('');
  const [personaDraft, setPersonaDraft] = useState('');
  const [auraModalOpen, setAuraModalOpen] = useState(false);
  const [boxModalOpen, setBoxModalOpen] = useState(false);
  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const [bagCategoryFilter, setBagCategoryFilter] = useState('全部');
  const [itemMetaReady, setItemMetaReady] = useState(false);
  const [detailModalMon, setDetailModalMon] = useState<PokemonInstance | null>(null);
  const [detailModalTab, setDetailModalTab] = useState<'stats' | 'moves'>('stats');
  const [detailModalData, setDetailModalData] = useState<PokemonDetailData | null>(null);
  const [detailModalBusy, setDetailModalBusy] = useState(false);
  const [hoveredMove, setHoveredMove] = useState<{ move: PokedexMove; x: number; y: number } | null>(null);
  const feedRef = useRef<HTMLDivElement>(null);
  const confirmTimerRef = useRef<number | null>(null);

  const isInActiveBattle = Boolean(battle && !battle.ended);

  const armConfirm = (key: string) => {
    setConfirmKey(key);
    if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
    confirmTimerRef.current = window.setTimeout(() => {
      setConfirmKey(prev => (prev === key ? null : prev));
    }, 4000);
  };

  useEffect(() => {
    ensureItemMeta().then(() => setItemMetaReady(true));
    return () => {
      if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
    };
  }, []);

  const openPokemonDetailModal = async (mon: PokemonInstance, initialTab: 'stats' | 'moves' = 'stats') => {
    if (!currentSave) return;
    setHoveredMove(null);
    setDetailModalMon(mon);
    setDetailModalTab(initialTab);
    setDetailModalData(null);
    setDetailModalBusy(true);
    try {
      const res = await api.getPokemonMoves(currentSave.id, mon.uid);
      const dedupIds = Array.from(new Set(res.activeMoves.map(m => m.id))).slice(0, 4);
      const dedupMoves = dedupIds
        .map(id => res.activeMoves.find(m => m.id === id) || res.learnedMoves.find(m => m.id === id))
        .filter((m): m is PokedexMove => Boolean(m));
      setDetailModalData({
        ...res,
        activeMoves: dedupMoves,
        inBattle: res.inBattle || isInActiveBattle,
        activeIds: dedupIds,
      });
      // Sync healed moves into local currentSave if server cleaned up legacy duplicates
      if (mon.moves.length !== dedupIds.length || mon.moves.some((m, i) => m !== dedupIds[i])) {
        const patchMon = (list: PokemonInstance[]) =>
          list.map(p => (p.uid === mon.uid ? { ...p, moves: dedupIds } : p));
        setCurrentSave({
          ...currentSave,
          state: {
            ...currentSave.state,
            party: patchMon(currentSave.state.party),
            box: patchMon(currentSave.state.box),
          },
        });
      }
    } catch (err: any) {
      showToast(`读取宝可梦数值失败：${err?.message || err}`);
      setDetailModalMon(null);
    } finally {
      setDetailModalBusy(false);
    }
  };

  const showMoveHover = (move: PokedexMove | undefined, e: React.MouseEvent) => {
    if (!move) return;
    setHoveredMove({ move, x: e.clientX, y: e.clientY });
  };
  const moveHoverTrack = (e: React.MouseEvent) => {
    setHoveredMove(prev => (prev ? { ...prev, x: e.clientX, y: e.clientY } : null));
  };
  const clearMoveHover = () => setHoveredMove(null);

  const handleSetLeadPokemon = async () => {
    if (!currentSave || !detailModalMon || !detailModalData) return;
    if (detailModalData.inBattle || isInActiveBattle) {
      showToast('对战进行中无法切换首发！');
      return;
    }
    setDetailModalBusy(true);
    try {
      const res = await api.setPartyLead(currentSave.id, detailModalMon.uid);
      setCurrentSave(res.save);
      setDetailModalData({
        ...detailModalData,
        summary: { ...detailModalData.summary, partyIndex: 0 },
      });
      showToast(`已将 ${detailModalMon.nameCn} 设为队伍首发！`);
    } catch (err: any) {
      showToast(`切换首发失败：${err?.message || err}`);
    } finally {
      setDetailModalBusy(false);
    }
  };

  const handleDepositFromDetail = async () => {
    if (!currentSave || !detailModalMon || !detailModalData) return;
    if (detailModalData.inBattle || isInActiveBattle) {
      showToast('对战进行中无法存入盒子！');
      return;
    }
    setDetailModalBusy(true);
    try {
      const res = await api.depositToBox(currentSave.id, detailModalMon.uid);
      setCurrentSave(res.save);
      setDetailModalMon(null);
      setDetailModalData(null);
      showToast(`已将 ${detailModalMon.nickname || detailModalMon.nameCn} 存入盒子（HP 已自动回满）！`);
    } catch (err: any) {
      showToast(`存入盒子失败：${err?.message || err}`);
    } finally {
      setDetailModalBusy(false);
    }
  };

  const handleSaveMoveLoadout = async () => {
    if (!currentSave || !detailModalMon || !detailModalData) return;
    if (detailModalData.inBattle || isInActiveBattle) {
      showToast('对战进行中无法更换出战招式！');
      return;
    }
    if (detailModalData.activeIds.length < 1 || detailModalData.activeIds.length > 4) {
      showToast('出战招式必须选择 1 ~ 4 个！');
      return;
    }
    setDetailModalBusy(true);
    try {
      const res = await api.updatePokemonMoves(currentSave.id, detailModalMon.uid, detailModalData.activeIds);
      setCurrentSave(res.save);
      const updatedActive = detailModalData.activeIds
        .map(id => detailModalData.learnedMoves.find(m => m.id === id))
        .filter((m): m is PokedexMove => Boolean(m));
      setDetailModalData({
        ...detailModalData,
        activeMoves: updatedActive,
      });
      showToast(`${detailModalMon.nameCn} 的出战 4 招已更新！`);
    } catch (err: any) {
      showToast(`保存招式配置失败：${err?.message || err}`);
    } finally {
      setDetailModalBusy(false);
    }
  };

  const isPixel = config.theme === 'pixel';

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [currentSave?.messages.length, streamText, streamThought]);

  // Auto-dispatch opening config to AI right after creating a custom opening save
  useEffect(() => {
    if (currentSave && pendingOpeningPrompt && !streaming) {
      const promptToSend = pendingOpeningPrompt;
      setPendingOpeningPrompt(null);
      handleSend(promptToSend);
    }
  }, [currentSave?.id, pendingOpeningPrompt]);

  // Auto-fill draft text sent from Pokedex ("去剧情学招")
  useEffect(() => {
    if (pendingStoryDraft) {
      setInput(prev => (prev.trim() ? `${prev.trim()}\n${pendingStoryDraft}` : pendingStoryDraft));
      setPendingStoryDraft(null);
    }
  }, [pendingStoryDraft]);

  if (!currentSave) {
    return (
      <div className="page-scroll">
        <div className="card" style={{ maxWidth: 560, margin: '60px auto', padding: 24, textAlign: 'center' }}>
          <h2 style={{ marginTop: 0 }}>🎒 尚未创建冒险存档</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13.5 }}>
            本独立程式不再强制塞入默认开局。请先在「自定义开局」中自由定制你的主角、全地区全城市与初始宝可梦配置！
          </p>
          <button className="btn btn-primary" onClick={() => setTab('opening')}>
            <Sparkles size={15} /> 前往自定义开局创建器
          </button>
        </div>
      </div>
    );
  }

  const { state } = currentSave;
  const { list: unlockedAuras, active: trainerAura } = resolveTrainerAuras(state.trainer);
  const activeUserPersona =
    (currentSave.personaId ? personas.find(p => p.id === currentSave.personaId) : null) ||
    personas.find(p => p.id === activePersonaId) ||
    personas[0] ||
    null;
  const effectivePersonaDesc = (activeUserPersona?.description || state.trainer.persona || '').trim();
  const cmdLv = state.trainer.commandLevel ?? 15;
  const partnerTierLabel = getPartnerTierLabelCn(getPartnerTierByCommandLevel(cmdLv));
  const latestBgm = [...currentSave.messages].reverse().find(m => m.bgm)?.bgm;

  const toggleBlock = (key: string) =>
    setExpandedBlocks(prev => ({ ...prev, [key]: !prev[key] }));

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || streaming) return;
    if (!config.ai.apiKey && config.ai.provider !== 'vertex') {
      showToast('请先在【AI与预设】页签填写你的 API Key 与模型名！');
      setTab('settings');
      return;
    }
    if (!overrideText) setInput('');
    setConfirmKey(null);
    setStreaming(true);
    setStreamThought('');
    setStreamText('');

    await api.streamStoryTurn(currentSave.id, text, {
      onThought: delta => setStreamThought(prev => prev + delta),
      onText: delta => setStreamText(prev => prev + delta),
      onDone: ({ save }) => {
        setCurrentSave(save);
        setStreaming(false);
        setStreamThought('');
        setStreamText('');
      },
      onError: msg => {
        showToast(`AI 生成失败：${msg}`);
        setStreaming(false);
      },
    });
  };

  const handleDeleteMessage = async (msgId: string) => {
    if (!currentSave || streaming) return;
    const key = `del_${msgId}`;
    if (confirmKey !== key) {
      armConfirm(key);
      return;
    }
    setConfirmKey(null);
    try {
      const res = await api.deleteStoryMessage(currentSave.id, msgId);
      setCurrentSave(res.save);
      showToast('已删除该楼消息');
    } catch (err: any) {
      showToast(`删除该楼失败：${err?.message || err}`);
    }
  };

  const handleRegenerateMessage = async (m: ParsedStoryMessage, idx: number) => {
    if (!currentSave || streaming) return;
    if (!config.ai.apiKey && config.ai.provider !== 'vertex') {
      showToast('请先在【AI与预设】页签填写你的 API Key 与模型名！');
      setTab('settings');
      return;
    }
    const isLatest = idx === currentSave.messages.length - 1;
    const key = `regen_${m.id}`;
    if (!isLatest && confirmKey !== key) {
      armConfirm(key);
      return;
    }
    setConfirmKey(null);
    setStreaming(true);
    setStreamThought('');
    setStreamText('');

    await api.streamRegenerateStoryMessage(currentSave.id, m.id, {
      onThought: delta => setStreamThought(prev => prev + delta),
      onText: delta => setStreamText(prev => prev + delta),
      onDone: ({ save }) => {
        setCurrentSave(save);
        setStreaming(false);
        setStreamThought('');
        setStreamText('');
        showToast('已重新生成该楼剧情！');
      },
      onError: msg => {
        showToast(`重新生成失败：${msg}`);
        setStreaming(false);
      },
    });
  };

  const renderMessage = (m: ParsedStoryMessage, idx: number) => {
    const isLatest = idx === currentSave.messages.length - 1;
    const delConfirming = confirmKey === `del_${m.id}`;
    const regenConfirming = confirmKey === `regen_${m.id}`;

    if (m.role === 'user') {
      return (
        <div key={m.id} className="msg-bubble user">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {state.trainer.name} · 行动输入
            </span>
            <div className="floor-actions">
              {isLatest && (
                <button
                  type="button"
                  className="btn floor-action-btn"
                  disabled={streaming}
                  title="以该行动重新生成 AI 回复"
                  onClick={() => handleRegenerateMessage(m, idx)}
                >
                  <RotateCcw size={11} /> 重新生成
                </button>
              )}
              <button
                type="button"
                className={`btn floor-action-btn ${delConfirming ? 'btn-danger' : ''}`}
                disabled={streaming}
                title="删除这一楼"
                onClick={() => handleDeleteMessage(m.id)}
              >
                <Trash2 size={11} /> {delConfirming ? '确认删除？' : '删除该楼'}
              </button>
            </div>
          </div>
          <div>{m.prose}</div>
        </div>
      );
    }

    const draftKey = `${m.id}_draft`;

    return (
      <div key={m.id} className="msg-bubble assistant">
        {/* Top meta chips: BGM / Drafting + Floor Actions (Regenerate / Delete) */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10, alignItems: 'center' }}>
          {m.bgm && (
            <button
              type="button"
              className="tag-badge bgm-chip-btn"
              title="点击立即使用洛托姆音乐盒点播此曲"
              onClick={() => useAppStore.getState().requestBgm(m.bgm!)}
            >
              <Music size={12} /> BGM: {m.bgm} ▶
            </button>
          )}
          {m.drafting && (
            <button className="btn" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => toggleBlock(draftKey)}>
              思考推演 {expandedBlocks[draftKey] ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            </button>
          )}
          <div className="floor-actions">
            <button
              type="button"
              className={`btn floor-action-btn ${regenConfirming ? 'btn-gold' : ''}`}
              disabled={streaming}
              title={isLatest ? '重新生成这一楼的 AI 剧情' : '从这一楼重新生成（将移除后续楼层）'}
              onClick={() => handleRegenerateMessage(m, idx)}
            >
              <RotateCcw size={11} /> {regenConfirming ? '确认回退重生成？' : '重新生成'}
            </button>
            <button
              type="button"
              className={`btn floor-action-btn ${delConfirming ? 'btn-danger' : ''}`}
              disabled={streaming}
              title="删除这一楼"
              onClick={() => handleDeleteMessage(m.id)}
            >
              <Trash2 size={11} /> {delConfirming ? '确认删除？' : '删除该楼'}
            </button>
          </div>
        </div>

        {m.drafting && expandedBlocks[draftKey] && (
          <div
            className="card"
            style={{
              padding: 12,
              marginBottom: 12,
              fontSize: 12,
              color: 'var(--text-secondary)',
              whiteSpace: 'pre-wrap',
              maxHeight: 280,
              overflowY: 'auto',
            }}
          >
            {m.drafting}
          </div>
        )}

        {m.whisper && (
          <div
            style={{
              padding: '8px 12px',
              marginBottom: 12,
              borderLeft: '3px solid var(--purple)',
              background: 'rgba(167, 139, 250, 0.12)',
              fontSize: 12.5,
              color: 'var(--text-secondary)',
            }}
          >
            <strong style={{ color: 'var(--purple)' }}>[场外提示]</strong> {m.whisper}
          </div>
        )}

        {m.timePlace && (
          <div className="story-tp-pill">
            <span>📍</span>
            <span>{m.timePlace}</span>
          </div>
        )}

        <div className="msg-prose">
          {m.prose.split(/\n{2,}/).map((para, idx) => (
            <p key={idx}>{para}</p>
          ))}
        </div>

        {m.finishReason && (
          <div className="story-truncation-warn">
            <strong>⚠️ 本楼输出提前结束（finishReason: {m.finishReason}）：</strong>
            {/MAX_TOKENS|length/i.test(m.finishReason)
              ? '模型达到单轮输出 Token 上限导致尾段被截断，建议在「AI 与预设」把最大输出 Token 调至 16384~32768 后重新生成该楼。'
              : '可能触发上游内容审查或中途断流；可在「AI 与预设 → 预设包管理」调整模块或导入其他自定义预设后重新生成该楼。'}
          </div>
        )}

        {/* Theme-integrated Utaha 1029 Beautified Widgets */}
        {m.specialStatus && <UtahaSpecialStatusCard content={m.specialStatus} />}
        {(m.currentEvent || m.progressSummary) && (
          <UtahaEventProgressCard currentEvent={m.currentEvent} progressSummary={m.progressSummary} />
        )}
        {(m.proofreadReport || (m.appliedPatches && m.appliedPatches.length > 0)) && (
          <UtahaProofreadCard report={m.proofreadReport} appliedPatches={m.appliedPatches} />
        )}

        {m.battleTrigger && (
          <div
            className="card"
            style={{
              marginTop: 14,
              padding: 14,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              borderColor: 'var(--danger)',
              background: 'rgba(244, 63, 94, 0.12)',
            }}
          >
            <div>
              <div style={{ fontWeight: 900, fontSize: 14, color: 'var(--danger)' }}>
                ⚔️ 触发原版回合制对战：{m.battleTrigger.opponentTitle ? `${m.battleTrigger.opponentTitle} ` : ''}
                {m.battleTrigger.opponentName}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
                {m.battleTrigger.reason || '进入独立 Showdown 魔改战斗引擎结算，战后结果将自动回流 AI 剧情！'}
              </div>
            </div>
            <button
              className="btn btn-danger"
              onClick={() =>
                startQuickBattle({
                  kind: m.battleTrigger!.kind,
                  opponentName: m.battleTrigger!.opponentName,
                  opponentTitle: m.battleTrigger!.opponentTitle,
                  fieldId: m.battleTrigger!.fieldId,
                  speciesIds: m.battleTrigger!.speciesIds,
                  levels: m.battleTrigger!.levels,
                  auraId: m.battleTrigger!.auraId,
                })
              }
            >
              <Swords size={15} /> 进入战斗！
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="story-layout">
      {/* LEFT: Main Story Feed & Composer */}
      <div className="story-column">
        <div className="story-toolbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn"
              style={{ padding: '4px 10px', fontSize: 12, fontWeight: 800 }}
              title="点击打开当前地区高清交互地图，查看周边城镇/道路/特殊地点"
              onClick={() => setMapModalOpen(true)}
            >
              <MapPin size={12} color="var(--accent)" /> {state.environment.region} · {state.environment.location}
              <span style={{ opacity: 0.72, fontSize: 11, marginLeft: 3 }}>🗺️ 地图</span>
            </button>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              {state.environment.date} {state.environment.time} · {state.environment.weather}
            </span>
            {latestBgm && (
              <button
                type="button"
                className="btn bgm-toolbar-btn"
                style={{ padding: '3px 9px', fontSize: 12, color: 'var(--accent)' }}
                title="点击立即在洛托姆音乐盒中播放当前剧情 BGM"
                onClick={() => useAppStore.getState().requestBgm(latestBgm)}
              >
                <Music size={12} /> {latestBgm} ▶
              </button>
            )}
          </div>

          {config.cheatMode && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <button className="btn" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => startQuickBattle({ presetBattle: 'wild' })}>
                <Trees size={13} /> 野外遭遇
              </button>
              <button className="btn" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => startQuickBattle({ presetBattle: 'misty' })}>
                <Swords size={13} /> 挑战小霞
              </button>
              <button className="btn btn-gold" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => startQuickBattle({ presetBattle: 'cynthia' })}>
                <Crown size={13} /> 冠军竹兰
              </button>
              <button className="btn btn-danger" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => startQuickBattle({ presetBattle: 'dialga' })}>
                <Flame size={13} /> 神兽帝牙卢卡
              </button>
            </div>
          )}
        </div>

        {/* Pending battle summary ready to feed back to AI */}
        {currentSave.lastBattleSummary && (
          <div
            style={{
              margin: '10px 18px 0',
              padding: '10px 14px',
              borderRadius: 'var(--radius-sm)',
              border: 'var(--border-width) solid var(--gold)',
              background: 'rgba(251, 191, 36, 0.14)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              fontSize: 12.5,
            }}
          >
            <div>
              <strong>📋 刚打完的真实战报已挂入上下文：</strong>
              <span>{currentSave.lastBattleSummary.narrativeBrief.split('\n')[0]}</span>
            </div>
            <button
              className="btn btn-gold"
              style={{ padding: '5px 10px', fontSize: 12, flexShrink: 0 }}
              disabled={streaming}
              onClick={() => handleSend('（战斗已按真实战报结束，请顺着刚才的对战结果、受伤/升级/收服情况继续推进战后剧情与在场角色反应）')}
            >
              <Sparkles size={13} /> 让 AI 写战后剧情
            </button>
          </div>
        )}

        <div className="story-feed" ref={feedRef}>
          {currentSave.messages.length === 0 && !streaming && (
            <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <strong style={{ fontSize: 15 }}>✦ 开局档案已就绪：{currentSave.name}</strong>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                {state.trainer.name}（{state.trainer.identity}）位于 <strong>{state.environment.region} · {state.environment.location}</strong>。
              </div>
              {currentSave.openingConfig?.openingPromptText && (
                <div>
                  <button
                    className="btn btn-primary"
                    onClick={() => handleSend(currentSave.openingConfig!.openingPromptText)}
                  >
                    <Sparkles size={14} /> 发送【开局配置】让 AI 生成开局第一幕！
                  </button>
                </div>
              )}
            </div>
          )}
          {currentSave.messages.map((m, idx) => renderMessage(m, idx))}

          {streaming && (
            <div className="msg-bubble assistant">
              <div style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 700, marginBottom: 6 }}>
                ✦ AI 导演正在执笔中……（{config.ai.provider.toUpperCase()} / {config.ai.model}）
              </div>
              {streamThought && (
                <div
                  style={{
                    fontSize: 12,
                    color: 'var(--text-muted)',
                    borderLeft: '2px solid var(--border-strong)',
                    paddingLeft: 10,
                    marginBottom: 10,
                    maxHeight: 160,
                    overflowY: 'auto',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {streamThought}
                </div>
              )}
              <div className="msg-prose" style={{ whiteSpace: 'pre-wrap' }}>
                {streamText || '正在连接模型并编排 Utaha 1029 剧情镜头……'}
              </div>
            </div>
          )}
        </div>

        <div className="story-composer">
          <textarea
            className="textarea"
            rows={2}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="输入你的行动或对话（Enter 发送，Shift+Enter 换行；触发战斗时将自动切入原版回合制引擎）..."
            disabled={streaming}
          />
          <button
            className="btn btn-primary"
            style={{ height: 54, padding: '0 20px', flexShrink: 0 }}
            disabled={streaming || !input.trim()}
            onClick={() => handleSend()}
          >
            <Send size={16} /> {streaming ? '生成中' : '行动'}
          </button>
        </div>
      </div>

      {/* RIGHT: Rotom / Handheld Live HUD Sidebar */}
      <aside className="hud-sidebar">
        {/* Trainer Card */}
        <div className="card" style={{ padding: 13 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontWeight: 900, fontSize: 16 }}>{state.trainer.name}</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {state.trainer.identity} · {state.trainer.reputationTitle} ({state.trainer.reputation})
              </div>
            </div>
            <span
              className="tag-badge"
              title={`原卡14.5可命令等级（上限100）｜当前搭档定档：${partnerTierLabel}｜每得1枚认可 <30:+10 / 30~49:+7 / 50~69:+4 / ≥70:+2`}
            >
              可命令 Lv.{cmdLv} · {partnerTierLabel}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 10, fontSize: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <Heart size={13} color="var(--danger)" /> 活力 {state.trainer.vitality}/{state.trainer.maxVitality}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <Coins size={13} color="var(--gold)" /> ₽ {state.trainer.money.toLocaleString()}
            </div>
          </div>

          <div style={{ marginTop: 9, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                fontSize: 11.5,
                color: trainerAura ? 'var(--purple)' : 'var(--text-muted)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                minWidth: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={trainerAura ? `[${trainerAura.rank}级] ${trainerAura.title}：${trainerAura.description}` : '尚未觉醒气场'}
            >
              <Shield size={12} style={{ flexShrink: 0 }} />
              {trainerAura ? `${trainerAura.rank}级气场·${trainerAura.title}` : '气场：待剧情觉醒（C级起步）'}
            </span>
            <button
              type="button"
              className="btn"
              style={{ padding: '2px 7px', fontSize: 10.5, flexShrink: 0 }}
              title="查看已获得的全部气场并切换当前战斗生效的气场（原卡 14.5 气场槽位）"
              onClick={() => setAuraModalOpen(true)}
            >
              气场({unlockedAuras.length})
            </button>
          </div>

          <div style={{ marginTop: 8, paddingTop: 7, borderTop: '1px dashed var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 11, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              👤 {activeUserPersona ? `${activeUserPersona.name}：` : '人设：'}
              {effectivePersonaDesc ? effectivePersonaDesc.slice(0, 22) + (effectivePersonaDesc.length > 22 ? '…' : '') : '未填写'}
            </span>
            <button
              type="button"
              className="btn"
              style={{ padding: '2px 7px', fontSize: 10.5, flexShrink: 0 }}
              onClick={() => {
                setPersonaEditId(activeUserPersona?.id || '');
                setPersonaDraft(effectivePersonaDesc);
                setPersonaModalOpen(true);
              }}
            >
              切换/编辑人设
            </button>
          </div>

          {state.trainer.badges.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 8 }}>
              {state.trainer.badges.map(b => (
                <span key={b} className="tag-badge" style={{ fontSize: 10.5 }}>
                  🏅 {b}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* HUD Sub-tabs */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
          {[
            ['party', '队伍'],
            ['bag', '背包'],
            ['quests', '任务'],
            ['npc', '人际'],
          ].map(([key, label]) => (
            <button
              key={key}
              className={`btn ${hudSubTab === key ? 'btn-primary' : ''}`}
              style={{ padding: '6px 4px', fontSize: 12 }}
              onClick={() => setHudSubTab(key as any)}
            >
              {label}
            </button>
          ))}
        </div>

        {hudSubTab === 'party' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {state.party.map((mon, pIdx) => {
              const hpPct = mon.maxHp ? Math.round(((mon.currentHp ?? mon.maxHp) / mon.maxHp) * 100) : 100;
              return (
                <div
                  key={mon.uid}
                  className="card party-card-clickable"
                  role="button"
                  tabIndex={0}
                  title="点击查看完整数值档案与招式配置"
                  style={{ padding: 9, display: 'flex', gap: 10, alignItems: 'center' }}
                  onClick={() => openPokemonDetailModal(mon, 'stats')}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openPokemonDetailModal(mon, 'stats');
                    }
                  }}
                >
                  <PokemonSprite
                    speciesId={mon.speciesId}
                    num={mon.speciesNum}
                    shiny={mon.shiny}
                    pixel={isPixel}
                    size={62}
                    zoom={isPixel ? 1.55 : 1.12}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                      <span
                        style={{ fontWeight: 800, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                        title={`捕获球种：${BAG_ITEM_CATALOG[mon.ballId || 'pokeball']?.nameCn || mon.ballId || '精灵球'}`}
                      >
                        <ItemIcon
                          itemId={mon.ballId || 'pokeball'}
                          nameCn={BAG_ITEM_CATALOG[mon.ballId || 'pokeball']?.nameCn || '精灵球'}
                          size={15}
                        />
                        {mon.isPartner ? '★' : ''}
                        {mon.nickname || mon.nameCn}
                        {mon.shiny ? '✨' : ''}
                        {pIdx === 0 && (
                          <span style={{ marginLeft: 3, fontSize: 10, fontWeight: 700, color: 'var(--gold)' }}>首发</span>
                        )}
                      </span>
                      <span style={{ fontSize: 11.5, color: 'var(--text-secondary)', flexShrink: 0 }}>Lv.{mon.level}</span>
                    </div>
                    <div className="hp-track" style={{ marginTop: 5, height: 7 }}>
                      <div
                        className={`hp-fill ${hpPct > 50 ? 'hp-high' : hpPct > 20 ? 'hp-mid' : 'hp-low'}`}
                        style={{ width: `${hpPct}%` }}
                      />
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {mon.abilityCn || mon.abilityId} · 亲密 {mon.happiness}
                        {mon.status && STATUS_BADGE_CN[mon.status] ? ` · ${STATUS_BADGE_CN[mon.status]}` : ''}
                      </span>
                      <span style={{ fontSize: 10.5, color: 'var(--accent)', fontWeight: 700, flexShrink: 0 }}>
                        {mon.maxHp ? `${mon.currentHp ?? mon.maxHp}/${mon.maxHp}` : ''} 详情 ▸
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <button
                type="button"
                className="btn"
                style={{ fontSize: 12, padding: '6px 8px' }}
                disabled={isInActiveBattle}
                title={isInActiveBattle ? '战斗中禁含盒子，战后可通过手机/图鉴随时存取' : '打开正辉宝可梦寄放系统（非战斗随时存取，存入自动回满 HP）'}
                onClick={() => setBoxModalOpen(true)}
              >
                <HardDrive size={13} /> {isInActiveBattle ? '🔒 盒子(战中)' : `盒子 (${state.box.length})`}
              </button>
              <button type="button" className="btn" style={{ fontSize: 12, padding: '6px 8px' }} onClick={() => setTab('pokedex')}>
                {config.cheatMode ? '+ 图鉴配队' : '📘 图鉴招式'}
              </button>
            </div>
            {(() => {
              const phone = currentSave.phone;
              const eggCount = phone?.nurseryEggs?.length || 0;
              const readyEggs = (phone?.nurseryEggs || []).filter(e => e.stepsRemaining <= 0).length;
              const linkedCount =
                (phone?.forumThreads || []).filter(t => t.injectedToStory).length +
                (phone?.chatThreads || []).filter(c => c.syncToStory && c.messages.length > 0).length;
              return (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ width: '100%', fontSize: 12, padding: '7px 10px', justifyContent: 'center', flexWrap: 'wrap', gap: 5 }}
                  title="打开洛托姆小手机（宝可梦论坛 / 训练家通讯录 / 得文商店 / 培育中心 / 后院 / 云仓 HOME / 扩展预留）"
                  onClick={() => setPhoneModalOpen(true)}
                >
                  <Smartphone size={13} /> 洛托姆小手机（论坛 / 通讯 / 商店 / 培育 / 后院 / 云仓）
                  {readyEggs > 0 ? (
                    <span className="tag-badge" style={{ fontSize: 10, padding: '0 5px', background: 'var(--gold)', color: '#111' }}>
                      🥚可孵{readyEggs}
                    </span>
                  ) : eggCount > 0 || linkedCount > 0 ? (
                    <span className="tag-badge" style={{ fontSize: 10, padding: '0 5px', background: 'rgba(255,255,255,0.22)', color: '#fff' }}>
                      {eggCount > 0 ? `🥚${eggCount}` : ''}{eggCount > 0 && linkedCount > 0 ? '·' : ''}{linkedCount > 0 ? `📌${linkedCount}` : ''}
                    </span>
                  ) : null}
                </button>
              );
            })()}
          </div>
        )}

        {hudSubTab === 'bag' && (() => {
          void itemMetaReady;
          const allBagEntries = Object.entries(state.bag)
            .filter(([, count]) => count > 0)
            .map(([id, count]) => {
              const nameCn = BAG_ITEM_CATALOG[id]?.nameCn || id;
              const cat = getItemCategoryCn(nameCn, id);
              return { id, nameCn, count, cat, desc: BAG_ITEM_CATALOG[id]?.desc || '' };
            });
          const catOrder = ['全部', '精灵球', '回复', '招式学习器', '树果', '道具', '战斗道具', '重要物品'];
          const presentCats = ['全部', ...catOrder.slice(1).filter(c => allBagEntries.some(e => e.cat === c))];
          const filteredBag = bagCategoryFilter === '全部'
            ? allBagEntries
            : allBagEntries.filter(e => e.cat === bagCategoryFilter);
          return (
            <div className="card" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5 }}>
              <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Backpack size={14} /> 随身道具与机制装置
                </span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{allBagEntries.length} 种</span>
              </div>
              {presentCats.length > 2 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {presentCats.map(cat => (
                    <button
                      key={cat}
                      type="button"
                      className={`btn ${bagCategoryFilter === cat ? 'btn-primary' : ''}`}
                      style={{ padding: '2px 7px', fontSize: 10.5 }}
                      onClick={() => setBagCategoryFilter(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}
              {filteredBag.length === 0 ? (
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', textAlign: 'center', padding: '8px 0' }}>
                  该分类暂无道具
                </div>
              ) : (
                filteredBag.map(it => (
                  <div
                    key={it.id}
                    title={it.desc || it.nameCn}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      borderBottom: '1px dashed var(--border-color)',
                      paddingBottom: 5,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                      <ItemIcon itemId={it.id} nameCn={it.nameCn} size={22} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {it.nameCn}
                        </div>
                        {it.desc && (
                          <div style={{ fontSize: 10.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {it.desc}
                          </div>
                        )}
                      </div>
                    </div>
                    <strong style={{ flexShrink: 0 }}>× {it.count}</strong>
                  </div>
                ))
              )}
            </div>
          );
        })()}

        {hudSubTab === 'quests' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9, fontSize: 12.5 }}>
            <div className="card" style={{ padding: 11 }}>
              <div style={{ fontWeight: 800, color: 'var(--gold)', marginBottom: 4 }}>
                <ScrollText size={13} style={{ verticalAlign: 'middle' }} /> 主线考验
              </div>
              <div>{state.quests.main || '暂无'}</div>
            </div>
            <div className="card" style={{ padding: 11 }}>
              <div style={{ fontWeight: 800, color: 'var(--accent)', marginBottom: 4 }}>支线委托</div>
              {state.quests.side.map((q, i) => (
                <div key={i} style={{ marginBottom: 4 }}>• {q}</div>
              ))}
            </div>
            <div className="card" style={{ padding: 11 }}>
              <div style={{ fontWeight: 800, color: 'var(--purple)', marginBottom: 4 }}>传说与世界动态</div>
              {state.quests.legend.map((q, i) => (
                <div key={i} style={{ marginBottom: 4 }}>✦ {q}</div>
              ))}
              <div style={{ marginTop: 8, fontSize: 11.5, color: 'var(--text-secondary)' }}>
                <div>附近：{state.worldEvents.nearby}</div>
                <div>新闻：{state.worldEvents.regionNews}</div>
              </div>
            </div>
          </div>
        )}

        {hudSubTab === 'npc' && (
          <div className="card" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5 }}>
            <div style={{ fontWeight: 800 }}>人际与好感度</div>
            {Object.entries(state.relationships).map(([npc, info]) => (
              <div key={npc} style={{ borderBottom: '1px dashed var(--border-color)', paddingBottom: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <strong>{npc}</strong>
                  <span style={{ color: 'var(--danger)' }}>♥ {info.affinity}</span>
                </div>
                {info.note && <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{info.note}</div>}
              </div>
            ))}
          </div>
        )}
      </aside>

      {/* Quick Interactive Region Map Modal */}
      {mapModalOpen && (
        <div className="modal-backdrop" style={{ zIndex: 1020 }} onClick={() => setMapModalOpen(false)}>
          <div
            className="modal-panel"
            style={{ width: 'min(1060px, 95vw)', maxHeight: '92vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 15, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <MapIcon size={16} color="var(--accent)" /> 🗺️ 宝可梦世界高清交互地图
              </strong>
              <button type="button" className="btn" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setMapModalOpen(false)}>
                <X size={14} /> 关闭
              </button>
            </div>
            <RegionMapViewer compact onCloseModal={() => setMapModalOpen(false)} />
          </div>
        </div>
      )}

      {/* Card 14.5 PC Box Modal (Non-Battle Mobile/Pokedex Remote Access) */}
      {boxModalOpen && (
        <BoxModal
          save={currentSave}
          isPixel={isPixel}
          inBattle={isInActiveBattle}
          onClose={() => setBoxModalOpen(false)}
          onSaveUpdated={updated => setCurrentSave(updated)}
          onInspectPokemon={mon => openPokemonDetailModal(mon, 'stats')}
          showToast={showToast}
        />
      )}

      {/* Card 14.5 Rotom Phone Suite Modal */}
      {phoneModalOpen && (
        <PhoneModal
          save={currentSave}
          isPixel={isPixel}
          inBattle={isInActiveBattle}
          onClose={() => setPhoneModalOpen(false)}
          onSaveUpdated={updated => setCurrentSave(updated)}
          showToast={showToast}
        />
      )}

      {/* Pokemon Full Stats Summary & Hidden Moves Loadout Modal (stacks above BoxModal) */}
      {detailModalMon && (
        <div
          className="modal-backdrop"
          style={{ zIndex: 1100 }}
          onClick={() => {
            if (!detailModalBusy) {
              clearMoveHover();
              setDetailModalMon(null);
            }
          }}
        >
          <div
            className="modal-panel"
            style={{ width: 'min(780px, 94vw)', maxHeight: '88vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}
            onClick={e => e.stopPropagation()}
          >
            {/* Header Summary Banner */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <PokemonSprite
                  speciesId={detailModalMon.speciesId}
                  num={detailModalMon.speciesNum}
                  shiny={detailModalMon.shiny}
                  pixel={isPixel}
                  size={88}
                  zoom={isPixel ? 1.55 : 1.12}
                />
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 16 }}>
                      {detailModalMon.isPartner ? '★ ' : ''}
                      {detailModalMon.nickname ? `${detailModalMon.nickname}（${detailModalMon.nameCn}）` : detailModalMon.nameCn}
                      {detailModalMon.shiny ? ' ✨' : ''}
                    </strong>
                    {detailModalMon.gender === 'M' && <span style={{ color: '#38bdf8', fontWeight: 900 }}>♂</span>}
                    {detailModalMon.gender === 'F' && <span style={{ color: '#f472b6', fontWeight: 900 }}>♀</span>}
                    <span className="tag-badge" style={{ fontSize: 11.5 }}>Lv.{detailModalMon.level}</span>
                    {detailModalData?.summary.types.map((t, i) => (
                      <span
                        key={t}
                        className="type-pill"
                        style={{ background: TYPE_COLORS[t] || '#64748b', fontSize: 10.5 }}
                      >
                        {detailModalData.summary.typesCn[i] || TYPE_CN[t] || t}
                      </span>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 5, fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    {detailModalData?.summary && (
                      <>
                        {(() => {
                          const nat = NATURES_CN[detailModalData.summary.nature];
                          const plusLabel = STAT_META.find(s => s.key === nat?.plus)?.short;
                          const minusLabel = STAT_META.find(s => s.key === nat?.minus)?.short;
                          return (
                            <span>
                              性格：<strong>{nat?.cn || detailModalData.summary.nature}</strong>
                              {plusLabel && minusLabel ? (
                                <>
                                  {' '}(<span style={{ color: 'var(--danger)' }}>+{plusLabel}</span>{' '}
                                  <span style={{ color: 'var(--accent)' }}>-{minusLabel}</span>)
                                </>
                              ) : ' (均衡)'}
                            </span>
                          );
                        })()}
                        <span>· 亲密度 <strong>{detailModalData.summary.happiness}</strong>/255</span>
                        {detailModalData.summary.isPartner ? (
                          <span style={{ color: 'var(--gold)', fontWeight: 800 }}>
                            · ★ {PARTNER_TIER_LABEL[detailModalData.summary.effectivePartnerTier] || '核心搭档'}
                          </span>
                        ) : (
                          (() => {
                            const grade = evaluateIvPotential(detailModalData.summary.ivs);
                            return (
                              <span
                                style={{ color: grade.color, fontWeight: 800 }}
                                title={`个体总和 ${grade.total}/${grade.maxTotal}（非搭档，亲密度≥200 触发羁绊后可觉醒为搭档）`}
                              >
                                · 潜力：{grade.label} ({grade.total}/{grade.maxTotal})
                              </span>
                            );
                          })()
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                {detailModalData?.summary && !detailModalData.summary.inBox && detailModalData.summary.partyIndex > 0 && (
                  <button
                    type="button"
                    className="btn btn-gold"
                    style={{ padding: '4px 9px', fontSize: 11.5 }}
                    disabled={detailModalBusy || detailModalData.inBattle || isInActiveBattle}
                    onClick={handleSetLeadPokemon}
                  >
                    <Star size={12} /> 设为首发
                  </button>
                )}
                {detailModalData?.summary && !detailModalData.summary.inBox && state.party.length > 1 && (
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '4px 9px', fontSize: 11.5 }}
                    disabled={detailModalBusy || detailModalData.inBattle || isInActiveBattle}
                    title="存入正辉电脑盒子（自动回满 HP 并清除异常）"
                    onClick={handleDepositFromDetail}
                  >
                    <HardDrive size={12} /> 存入盒子
                  </button>
                )}
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '4px 10px', fontSize: 12 }}
                  disabled={detailModalBusy}
                  onClick={() => {
                    clearMoveHover();
                    setDetailModalMon(null);
                  }}
                >
                  关闭
                </button>
              </div>
            </div>

            {/* Inner Sub-tabs: Stats Summary vs Hidden Moves Config */}
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className={`btn ${detailModalTab === 'stats' ? 'btn-primary' : ''}`}
                style={{ padding: '6px 12px', fontSize: 12.5 }}
                onClick={() => {
                  clearMoveHover();
                  setDetailModalTab('stats');
                }}
              >
                <BarChart3 size={14} /> 能力与数值档案
              </button>
              <button
                type="button"
                className={`btn ${detailModalTab === 'moves' ? 'btn-primary' : ''}`}
                style={{ padding: '6px 12px', fontSize: 12.5 }}
                onClick={() => {
                  clearMoveHover();
                  setDetailModalTab('moves');
                }}
              >
                <Zap size={14} /> 招式配置 ({detailModalData ? `${detailModalData.activeIds.length}/4` : `${detailModalMon.moves.length}/4`})
                {detailModalData && detailModalData.learnedMoves.length > detailModalData.activeIds.length
                  ? ` · 招式库 ${detailModalData.learnedMoves.length}`
                  : ''}
              </button>
            </div>

            {!detailModalData ? (
              <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>正在计算宝可梦数值与招式库……</div>
            ) : detailModalTab === 'stats' ? (
              <>
                {/* HP / EXP & Core Traits */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 10 }}>
                  <div className="card" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 7 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 800 }}>
                      <span>
                        ❤️ 体力 HP
                        {detailModalData.summary.status && STATUS_BADGE_CN[detailModalData.summary.status]
                          ? `（${STATUS_BADGE_CN[detailModalData.summary.status]}）`
                          : ''}
                      </span>
                      <span>{detailModalData.summary.currentHp} / {detailModalData.summary.maxHp}</span>
                    </div>
                    <div className="hp-track" style={{ height: 8 }}>
                      {(() => {
                        const pct = Math.round((detailModalData.summary.currentHp / Math.max(1, detailModalData.summary.maxHp)) * 100);
                        return (
                          <div
                            className={`hp-fill ${pct > 50 ? 'hp-high' : pct > 20 ? 'hp-mid' : 'hp-low'}`}
                            style={{ width: `${pct}%` }}
                          />
                        );
                      })()}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                      <span>✨ 经验值 EXP</span>
                      <span>{detailModalData.summary.exp} / {detailModalData.summary.nextLevelExp}</span>
                    </div>
                    <div className="mon-stat-bar-track" style={{ height: 6 }}>
                      <div
                        className="mon-stat-bar-fill"
                        style={{
                          width: `${Math.min(100, Math.round((detailModalData.summary.exp / Math.max(1, detailModalData.summary.nextLevelExp)) * 100))}%`,
                          background: 'var(--accent)',
                        }}
                      />
                    </div>
                  </div>

                  <div className="card" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12 }}>
                    <div>
                      <span style={{ color: 'var(--text-muted)' }}>特性：</span>
                      <strong>{detailModalData.summary.abilityCn}</strong>
                      {detailModalData.summary.isIllegalAbility && (
                        <span className="tag-badge" style={{ marginLeft: 5, fontSize: 10, color: 'var(--purple)' }}>特殊特性</span>
                      )}
                      {detailModalData.summary.abilityDesc && (
                        <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2, lineHeight: 1.45 }}>
                          {detailModalData.summary.abilityDesc}
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingTop: 4, borderTop: '1px dashed var(--border-color)' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <span style={{ color: 'var(--text-muted)' }}>携带道具：</span>
                        {detailModalData.summary.itemCn && (
                          <ItemIcon itemId={detailModalData.summary.itemId} nameCn={detailModalData.summary.itemCn} size={20} />
                        )}
                        <strong>{detailModalData.summary.itemCn || '无'}</strong>
                      </span>
                      <span>
                        <span style={{ color: 'var(--text-muted)' }}>太晶属性：</span>
                        <span
                          className="type-pill"
                          style={{ background: TYPE_COLORS[detailModalData.summary.teraType] || '#64748b', fontSize: 10 }}
                        >
                          {TYPE_CN[detailModalData.summary.teraType] || detailModalData.summary.teraType}
                        </span>
                      </span>
                    </div>
                    {(() => {
                      const bId = detailModalData.summary.ballId || 'pokeball';
                      const bCn = detailModalData.summary.ballCn || BAG_ITEM_CATALOG[bId]?.nameCn || '精灵球';
                      const bDesc = detailModalData.summary.ballDesc || BAG_ITEM_CATALOG[bId]?.desc || '';
                      return (
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8,
                            paddingTop: 4,
                            borderTop: '1px dashed var(--border-color)',
                          }}
                          title={bDesc || bCn}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <span style={{ color: 'var(--text-muted)' }}>捕获球种：</span>
                            <ItemIcon itemId={bId} nameCn={bCn} size={20} />
                            <strong>{bCn}</strong>
                          </span>
                          {bDesc && (
                            <span style={{ fontSize: 10.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 210 }}>
                              {bDesc}
                            </span>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* 6-Stat Real Values + Base / IV / EV Breakdown */}
                <div className="card" style={{ padding: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
                    <strong style={{ fontSize: 13 }}>📊 六维能力面板（与回合制战斗引擎 100% 同步）</strong>
                    <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      种族值总和：<strong>{detailModalData.summary.effectiveBst}</strong>
                      {detailModalData.summary.effectiveBst !== detailModalData.summary.rawBst
                        ? `（原 ${detailModalData.summary.rawBst} → 搭档补正）`
                        : ''}
                      {' · '}努力值：<strong>{detailModalData.summary.evTotal}</strong>/510
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '64px 52px 1fr 82px 46px 46px',
                        gap: 8,
                        fontSize: 11,
                        color: 'var(--text-muted)',
                        fontWeight: 700,
                        paddingBottom: 3,
                        borderBottom: '1px solid var(--border-color)',
                      }}
                    >
                      <span>能力</span>
                      <span style={{ textAlign: 'right' }}>实值</span>
                      <span>能力条</span>
                      <span style={{ textAlign: 'right' }}>种族值</span>
                      <span style={{ textAlign: 'right' }}>个体</span>
                      <span style={{ textAlign: 'right' }}>努力</span>
                    </div>

                    {STAT_META.map(meta => {
                      const val = detailModalData.summary.stats[meta.key];
                      const rawBase = detailModalData.summary.rawBaseStats[meta.key];
                      const effBase = detailModalData.summary.effectiveBaseStats[meta.key];
                      const iv = detailModalData.summary.ivs[meta.key];
                      const ev = detailModalData.summary.evs[meta.key];
                      const isPlus = detailModalData.summary.naturePlus === meta.key;
                      const isMinus = detailModalData.summary.natureMinus === meta.key;
                      const barScale = Math.max(120, Math.round(detailModalData.summary.level * 3.8 + 45));
                      const barPct = Math.min(100, Math.round((val / barScale) * 100));
                      return (
                        <div
                          key={meta.key}
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '64px 52px 1fr 82px 46px 46px',
                            gap: 8,
                            alignItems: 'center',
                            fontSize: 12.5,
                          }}
                        >
                          <span
                            style={{
                              fontWeight: 800,
                              color: isPlus ? 'var(--danger)' : isMinus ? 'var(--accent)' : 'var(--text-primary)',
                            }}
                          >
                            {meta.label}
                            {isPlus ? '↑' : isMinus ? '↓' : ''}
                          </span>
                          <strong style={{ textAlign: 'right', fontSize: 13.5 }}>{val}</strong>
                          <div className="mon-stat-bar-track">
                            <div className="mon-stat-bar-fill" style={{ width: `${barPct}%`, background: meta.color }} />
                          </div>
                          <span style={{ textAlign: 'right', fontSize: 11.5, color: 'var(--text-secondary)' }}>
                            {effBase !== rawBase ? (
                              <>
                                <span style={{ opacity: 0.55 }}>{rawBase}→</span>
                                <strong style={{ color: 'var(--gold)' }}>{effBase}</strong>
                              </>
                            ) : (
                              effBase
                            )}
                          </span>
                          <span
                            style={{
                              textAlign: 'right',
                              fontSize: 11.5,
                              fontWeight: iv === 31 ? 800 : 500,
                              color: iv === 31 ? 'var(--gold)' : 'var(--text-secondary)',
                            }}
                          >
                            {iv}
                          </span>
                          <span style={{ textAlign: 'right', fontSize: 11.5, color: ev > 0 ? 'var(--accent)' : 'var(--text-muted)' }}>
                            {ev}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Compact Equipped Moves Preview with Quick Jump to Moves Tab */}
                <div className="card" style={{ padding: 11 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <strong style={{ fontSize: 12.5 }}>⚡ 当前出战招式（{detailModalData.activeMoves.length} / 4）</strong>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: '3px 9px', fontSize: 11.5 }}
                      onClick={() => setDetailModalTab('moves')}
                    >
                      {detailModalData.inBattle || isInActiveBattle ? '🔒 查看招式库（战中锁定）' : '⚡ 调整出战 4 招 / 招式库 →'}
                    </button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 6 }}>
                    {detailModalData.activeMoves.map((mv, idx) => (
                      <div
                        key={`${mv.id}_${idx}`}
                        onMouseEnter={e => showMoveHover(mv, e)}
                        onMouseMove={moveHoverTrack}
                        onMouseLeave={clearMoveHover}
                        style={{
                          padding: '6px 9px',
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid var(--border-color)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 6,
                          fontSize: 12,
                          cursor: 'help',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 800 }}>{mv.nameCn}</div>
                          <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                            {mv.categoryCn} · 威力 {mv.basePower || '—'} · 命中 {mv.accuracy === true ? '必中' : `${mv.accuracy}%`}
                          </div>
                        </div>
                        <span className="type-pill" style={{ background: TYPE_COLORS[mv.type] || '#64748b', fontSize: 10 }}>
                          {mv.typeCn}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <>
                {(detailModalData.inBattle || isInActiveBattle) && (
                  <div className="card" style={{ padding: '8px 12px', borderColor: 'var(--danger)', color: 'var(--danger)', fontSize: 12.5, fontWeight: 700 }}>
                    ⚔️ 当前正在战斗中：已锁定出战 4 招，请等待战斗结束后再重新备战调整！
                  </div>
                )}

                {/* Active 4 Battle Loadout */}
                <div className="card" style={{ padding: 12 }}>
                  <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 8 }}>
                    🎯 当前出战招式槽（{detailModalData.activeIds.length} / 4，战斗中锁定使用）
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 7 }}>
                    {detailModalData.activeIds.map((id, idx) => {
                      const mv = detailModalData.learnedMoves.find(m => m.id === id);
                      const locked = detailModalData.inBattle || isInActiveBattle || detailModalBusy;
                      return (
                        <div
                          key={`${id}_${idx}`}
                          onMouseEnter={e => showMoveHover(mv, e)}
                          onMouseMove={moveHoverTrack}
                          onMouseLeave={clearMoveHover}
                          style={{
                            padding: '7px 10px',
                            border: '1px solid var(--accent)',
                            borderRadius: 'var(--radius-sm)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8,
                            background: 'rgba(56, 189, 248, 0.08)',
                            cursor: 'help',
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                              <strong style={{ fontSize: 13 }}>{idx + 1}. {mv?.nameCn || id}</strong>
                              {mv && (
                                <span className="type-pill" style={{ background: TYPE_COLORS[mv.type] || '#64748b', fontSize: 10 }}>
                                  {mv.typeCn}
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                              {mv ? `${mv.categoryCn} · 威力 ${mv.basePower || '—'} · 命中 ${mv.accuracy === true ? '必中' : `${mv.accuracy}%`}` : ''}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: '2px 6px', fontSize: 11 }}
                              disabled={locked || idx === 0}
                              onClick={() => {
                                const arr = [...detailModalData.activeIds];
                                [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
                                setDetailModalData({ ...detailModalData, activeIds: arr });
                              }}
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: '2px 7px', fontSize: 11 }}
                              disabled={locked || detailModalData.activeIds.length <= 1}
                              onClick={() => {
                                setDetailModalData({
                                  ...detailModalData,
                                  activeIds: detailModalData.activeIds.filter(x => x !== id),
                                });
                              }}
                            >
                              卸下
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Permanent Learned Moves Pool */}
                <div className="card" style={{ padding: 12 }}>
                  <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 8 }}>
                    📚 已掌握招式库（共 {detailModalData.learnedMoves.length} 招 · 升级/技能机/教学永久记忆）
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
                    {detailModalData.learnedMoves.map(mv => {
                      const equipped = detailModalData.activeIds.includes(mv.id);
                      const locked = detailModalData.inBattle || isInActiveBattle || detailModalBusy;
                      return (
                        <button
                          key={mv.id}
                          type="button"
                          className={`btn ${equipped ? 'btn-primary' : ''}`}
                          style={{
                            justifyContent: 'space-between',
                            padding: '6px 9px',
                            textAlign: 'left',
                            fontSize: 12,
                            opacity: equipped ? 0.95 : 1,
                          }}
                          disabled={locked}
                          onMouseEnter={e => showMoveHover(mv, e)}
                          onMouseMove={moveHoverTrack}
                          onMouseLeave={clearMoveHover}
                          onClick={() => {
                            if (equipped) {
                              if (detailModalData.activeIds.length <= 1) {
                                showToast('至少保留 1 个出战招式！');
                                return;
                              }
                              setDetailModalData({
                                ...detailModalData,
                                activeIds: detailModalData.activeIds.filter(x => x !== mv.id),
                              });
                            } else {
                              if (detailModalData.activeIds.length >= 4) {
                                showToast('出战槽已满 4 招，请先点击上方「卸下」腾出空位！');
                                return;
                              }
                              if (detailModalData.activeIds.includes(mv.id)) return;
                              setDetailModalData({
                                ...detailModalData,
                                activeIds: [...detailModalData.activeIds, mv.id],
                              });
                            }
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 800 }}>
                              {equipped ? '✓ ' : '+ '}{mv.nameCn}
                            </div>
                            <div style={{ fontSize: 10.5, opacity: 0.8 }}>
                              {mv.categoryCn} · 威力 {mv.basePower || '—'}
                            </div>
                          </div>
                          <span className="type-pill" style={{ background: TYPE_COLORS[mv.type] || '#64748b', fontSize: 10 }}>
                            {mv.typeCn}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <button
                    type="button"
                    className="btn"
                    style={{ fontSize: 12 }}
                    onClick={() => {
                      setDetailModalMon(null);
                      setTab('pokedex');
                    }}
                  >
                    📘 前往图鉴查看全招式表与学招途径
                  </button>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      className="btn"
                      disabled={detailModalBusy}
                      onClick={() => {
                        clearMoveHover();
                        setDetailModalTab('stats');
                      }}
                    >
                      返回数值
                    </button>
                    <button
                      className="btn btn-primary"
                      disabled={detailModalBusy || detailModalData.inBattle || isInActiveBattle}
                      onClick={handleSaveMoveLoadout}
                    >
                      {detailModalBusy ? '保存中...' : '保存出战 4 招配置'}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Rich Hover Move Detail Tooltip */}
      {hoveredMove && (() => {
        const mv = hoveredMove.move;
        const tipW = 310;
        const tipH = 200;
        const left = Math.max(
          10,
          Math.min(
            hoveredMove.x + 16,
            (typeof window !== 'undefined' ? window.innerWidth : 1200) - tipW - 14,
          ),
        );
        const top =
          hoveredMove.y + 18 + tipH > (typeof window !== 'undefined' ? window.innerHeight : 800)
            ? Math.max(10, hoveredMove.y - tipH - 12)
            : hoveredMove.y + 16;
        return (
          <div
            className="card"
            style={{
              position: 'fixed',
              left,
              top,
              width: tipW,
              zIndex: 1350,
              pointerEvents: 'none',
              padding: '10px 12px',
              background: 'var(--bg-card)',
              color: 'var(--text-primary)',
              borderColor: TYPE_COLORS[mv.type] || 'var(--accent)',
              boxShadow: '0 10px 28px rgba(0, 0, 0, 0.38)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <div>
                <strong style={{ fontSize: 13.5 }}>{mv.nameCn}</strong>
                {mv.name && mv.name !== mv.nameCn && (
                  <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 5 }}>{mv.name}</span>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                <span className="type-pill" style={{ background: TYPE_COLORS[mv.type] || '#64748b', fontSize: 10.5 }}>
                  {mv.typeCn}
                </span>
                <span className="tag-badge" style={{ fontSize: 10.5 }}>{mv.categoryCn}</span>
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                gap: 4,
                fontSize: 11,
                padding: '5px 6px',
                borderRadius: 'var(--radius-sm)',
                background: 'rgba(148, 163, 184, 0.12)',
                textAlign: 'center',
              }}
            >
              <div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>威力</div>
                <strong>{mv.basePower || '—'}</strong>
              </div>
              <div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>命中</div>
                <strong>{mv.accuracy === true ? '必中' : `${mv.accuracy}%`}</strong>
              </div>
              <div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>PP</div>
                <strong>{mv.pp || '—'}</strong>
              </div>
              <div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>先制</div>
                <strong style={{ color: mv.priority > 0 ? '#22c55e' : mv.priority < 0 ? 'var(--danger)' : undefined }}>
                  {mv.priority > 0 ? `+${mv.priority}` : mv.priority}
                </strong>
              </div>
            </div>

            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              作用范围：<strong style={{ color: 'var(--text-secondary)' }}>{MOVE_TARGET_CN[mv.target] || mv.target || '单体目标'}</strong>
            </div>

            {mv.descCn && (
              <div style={{ fontSize: 12, lineHeight: 1.5, color: 'var(--text-primary)' }}>
                {mv.descCn.replace(/\s+/g, '')}
              </div>
            )}
            {mv.shortDesc && (
              <div
                style={{
                  fontSize: 11,
                  lineHeight: 1.4,
                  color: 'var(--text-secondary)',
                  paddingTop: 4,
                  borderTop: '1px dashed var(--border-color)',
                }}
              >
                ⚙ 机制效果：{mv.shortDesc}
              </div>
            )}
          </div>
        );
      })()}

      {/* Card 14.5 Unlocked Auras Roster & Switch Modal (Only Unlocked Auras!) */}
      {auraModalOpen && (
        <div className="modal-backdrop" style={{ zIndex: 1040 }} onClick={() => setAuraModalOpen(false)}>
          <div
            className="modal-panel"
            style={{ width: 'min(640px, 93vw)', maxHeight: '86vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <strong style={{ fontSize: 15 }}>🛡️ 已获得气场库 & 启用切换（共 {unlockedAuras.length} 个）</strong>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  仅记录本存档旅途中实际觉醒/获得的气场；非战斗状态可自由切换当前战斗生效的气场。
                </div>
              </div>
              <button type="button" className="btn" style={{ padding: '4px 9px', fontSize: 12 }} onClick={() => setAuraModalOpen(false)}>
                关闭
              </button>
            </div>

            {isInActiveBattle && (
              <div className="card" style={{ padding: '8px 10px', borderColor: 'var(--danger)', color: 'var(--danger)', fontSize: 12, fontWeight: 700 }}>
                ⚔️ 战斗进行中无法切换启用气场，请战斗结束后再调整！
              </div>
            )}

            {unlockedAuras.length === 0 ? (
              <div className="card" style={{ padding: 20, textAlign: 'center', fontSize: 12.5, color: 'var(--text-muted)' }}>
                当前尚未觉醒任何气场。继续冒险、完成委托或触发关键契机后，AI 将按原卡 14.5 规则为你觉醒初始 C 级气场及后续 B / A / S 级专属气场并自动收录于此。
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {unlockedAuras.map((a, idx) => {
                  const isActive = trainerAura?.id === a.id;
                  const delAuraKey = `del_aura_${a.id}`;
                  const confirmingDel = confirmKey === delAuraKey;
                  return (
                    <div
                      key={a.id}
                      className="card"
                      style={{
                        padding: 12,
                        borderColor: isActive ? 'var(--purple)' : undefined,
                        background: isActive ? 'rgba(167, 139, 250, 0.12)' : undefined,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span className="tag-badge" style={{ fontSize: 11, color: 'var(--purple)', fontWeight: 800 }}>
                            槽位 {idx + 1} · {a.rank}级
                          </span>
                          <strong style={{ fontSize: 14 }}>{a.title}</strong>
                          {isActive && (
                            <span className="tag-badge" style={{ fontSize: 10.5, color: 'var(--success)', borderColor: 'var(--success)' }}>
                              ● 当前生效中
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {!isActive && (
                            <button
                              type="button"
                              className="btn btn-primary"
                              style={{ padding: '3px 10px', fontSize: 11.5 }}
                              disabled={isInActiveBattle}
                              onClick={async () => {
                                try {
                                  const res = await api.setActiveAura(currentSave.id, a.id);
                                  setCurrentSave(res.save);
                                  showToast(`已切换启用气场：[${a.rank}级] ${a.title}！`);
                                } catch (err: any) {
                                  showToast(`切换气场失败：${err?.message || err}`);
                                }
                              }}
                            >
                              设为启用
                            </button>
                          )}
                          <button
                            type="button"
                            className={`btn ${confirmingDel ? 'btn-danger' : ''}`}
                            style={{ padding: '3px 8px', fontSize: 11 }}
                            disabled={isInActiveBattle}
                            onClick={async () => {
                              if (!confirmingDel) {
                                armConfirm(delAuraKey);
                                return;
                              }
                              setConfirmKey(null);
                              try {
                                const res = await api.removeUnlockedAura(currentSave.id, a.id);
                                setCurrentSave(res.save);
                                showToast(`已移出气场「${a.title}」`);
                              } catch (err: any) {
                                showToast(`移出失败：${err?.message || err}`);
                              }
                            }}
                          >
                            {confirmingDel ? '确认移除？' : '移除'}
                          </button>
                        </div>
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                        {a.description}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick In-Game Independent User Persona Switcher & Editor Modal */}
      {personaModalOpen && (
        <div className="modal-backdrop" style={{ zIndex: 1040 }} onClick={() => setPersonaModalOpen(false)}>
          <div className="modal-panel" style={{ width: 'min(660px, 92vw)', display: 'flex', flexDirection: 'column', gap: 12 }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>👤 独立 User 档案切换与编辑（实时注入 &lt;user_persona&gt;）</strong>
              <button type="button" className="btn" style={{ padding: '4px 9px', fontSize: 12 }} onClick={() => setPersonaModalOpen(false)}>
                关闭
              </button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 700 }}>切换 User 档：</span>
              {personas.map(p => {
                const isSelected = (personaEditId || activeUserPersona?.id) === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`btn ${isSelected ? 'btn-primary' : ''}`}
                    style={{ padding: '3px 9px', fontSize: 11.5 }}
                    onClick={async () => {
                      setPersonaEditId(p.id);
                      setPersonaDraft(p.description || '');
                      const res = await api.bindSavePersona(currentSave.id, p.id);
                      setCurrentSave(res.save);
                      showToast(`已切换使用独立 User 档「${p.name}」！`);
                    }}
                  >
                    {p.name} ({p.gender})
                  </button>
                );
              })}
              <button
                type="button"
                className="btn"
                style={{ padding: '3px 8px', fontSize: 11.5 }}
                onClick={() => {
                  setPersonaModalOpen(false);
                  setTab('settings');
                }}
              >
                ⚙️ 去管理全部 User 档
              </button>
            </div>
            <textarea
              className="textarea"
              rows={8}
              value={personaDraft}
              onChange={e => setPersonaDraft(e.target.value)}
              placeholder="自由描述你的主角外貌、性格、身世、口癖与随身特征……"
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn" onClick={() => setPersonaModalOpen(false)}>取消</button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  const targetId = personaEditId || activeUserPersona?.id;
                  if (targetId) {
                    await api.updatePersona(targetId, { description: personaDraft });
                    await refreshPersonas();
                    const res = await api.bindSavePersona(currentSave.id, targetId);
                    setCurrentSave(res.save);
                  } else {
                    const created = await api.createPersona({
                      name: state.trainer.name || '旅人',
                      description: personaDraft,
                    });
                    await refreshPersonas();
                    const res = await api.bindSavePersona(currentSave.id, created.persona.id);
                    setCurrentSave(res.save);
                  }
                  setPersonaModalOpen(false);
                  showToast('独立 User 档已保存，下轮对话立即生效！');
                }}
              >
                保存到当前 User 档
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
