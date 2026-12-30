import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUpFromLine,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  HardDrive,
  Move,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { BOX_SLOTS_PER_PAGE, DEFAULT_BOX_NAMES } from '@shared/constants';
import { resolveIdentityUiProfile } from '@shared/identity-ui';
import type { GameSave, PokemonInstance } from '@shared/types';
import { api } from '../api';
import { PokemonSprite } from './PokemonSprite';

interface BoxModalProps {
  save: GameSave;
  isPixel: boolean;
  inBattle: boolean;
  onClose: () => void;
  onSaveUpdated: (save: GameSave) => void;
  onInspectPokemon: (mon: PokemonInstance) => void;
  showToast: (msg: string) => void;
}

const QUICK_BOARD_NOTES = ['宝可梦中心', '研究所后院', '生态保护区', '野外旅行中'];

export const BoxModal: React.FC<BoxModalProps> = ({
  save,
  isPixel,
  inBattle,
  onClose,
  onSaveUpdated,
  onInspectPokemon,
  showToast,
}) => {
  const { party, box } = save.state;
  const idProfile = useMemo(
    () => resolveIdentityUiProfile(save.state.trainer.identity, save.state.trainer.origin),
    [save.state.trainer.identity, save.state.trainer.origin],
  );
  const selfMonUid = idProfile.isPokemonSelf ? party[0]?.uid : undefined;
  const alivePartyCount = useMemo(
    () => party.filter(p => (p.currentHp ?? p.maxHp ?? 1) > 0).length,
    [party],
  );
  const isLastAlivePartyMon = (mon: PokemonInstance): boolean => {
    const monAlive = (mon.currentHp ?? mon.maxHp ?? 1) > 0;
    return monAlive && alivePartyCount <= 1;
  };
  const boxNames = useMemo(() => {
    const base =
      save.state.boxNames && save.state.boxNames.length > 0
        ? [...save.state.boxNames]
        : [...DEFAULT_BOX_NAMES];
    const maxBoxIdx = box.reduce((acc, m) => Math.max(acc, m.boxIndex ?? 0), 0);
    while (base.length <= maxBoxIdx) {
      base.push(`${base.length + 1}号箱`);
    }
    return base;
  }, [save.state.boxNames, box]);

  const [activeBoxIdx, setActiveBoxIdx] = useState(0);
  const [selected, setSelected] = useState<{ zone: 'party' | 'box'; uid: string } | null>(null);
  const [movingUid, setMovingUid] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingBoxName, setEditingBoxName] = useState(false);
  const [boxNameDraft, setBoxNameDraft] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [releaseConfirmUid, setReleaseConfirmUid] = useState<string | null>(null);
  const releaseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (releaseTimerRef.current) window.clearTimeout(releaseTimerRef.current);
    };
  }, []);

  // Build deterministic (boxIndex, boxSlot) map even for legacy box entries without explicit indices
  const boxPlacement = useMemo(() => {
    const byKey = new Map<string, PokemonInstance>();
    const posOf = new Map<string, { boxIndex: number; boxSlot: number }>();
    const unassigned: PokemonInstance[] = [];

    for (const mon of box) {
      const b = mon.boxIndex;
      const s = mon.boxSlot;
      const valid =
        typeof b === 'number' &&
        Number.isInteger(b) &&
        b >= 0 &&
        typeof s === 'number' &&
        Number.isInteger(s) &&
        s >= 0 &&
        s < BOX_SLOTS_PER_PAGE;
      const key = `${b}:${s}`;
      if (valid && !byKey.has(key)) {
        byKey.set(key, mon);
        posOf.set(mon.uid, { boxIndex: b, boxSlot: s });
      } else {
        unassigned.push(mon);
      }
    }

    for (const mon of unassigned) {
      let placed = false;
      for (let b = 0; b < 50 && !placed; b++) {
        for (let s = 0; s < BOX_SLOTS_PER_PAGE; s++) {
          const key = `${b}:${s}`;
          if (!byKey.has(key)) {
            byKey.set(key, mon);
            posOf.set(mon.uid, { boxIndex: b, boxSlot: s });
            placed = true;
            break;
          }
        }
      }
    }
    return { byKey, posOf };
  }, [box]);

  const boxCounts = useMemo(() => {
    const counts: number[] = boxNames.map(() => 0);
    for (const pos of boxPlacement.posOf.values()) {
      if (pos.boxIndex >= 0 && pos.boxIndex < counts.length) {
        counts[pos.boxIndex]++;
      }
    }
    return counts;
  }, [boxNames, boxPlacement]);

  const selectedMon: PokemonInstance | null = useMemo(() => {
    if (!selected) return null;
    if (selected.zone === 'party') return party.find(m => m.uid === selected.uid) || null;
    return box.find(m => m.uid === selected.uid) || null;
  }, [selected, party, box]);

  useEffect(() => {
    if (selectedMon) setNoteDraft(selectedMon.boxNote || '');
    else setNoteDraft('');
  }, [selectedMon?.uid, selectedMon?.boxNote]);

  const searchHits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return box
      .filter(
        m =>
          m.nameCn.toLowerCase().includes(q) ||
          m.speciesId.toLowerCase().includes(q) ||
          (m.nickname && m.nickname.toLowerCase().includes(q)) ||
          (m.boxNote && m.boxNote.toLowerCase().includes(q)),
      )
      .slice(0, 12);
  }, [box, searchQuery]);

  const runAction = async (fn: () => Promise<{ save: GameSave }>, okMsg?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fn();
      onSaveUpdated(res.save);
      if (okMsg) showToast(okMsg);
    } catch (err: any) {
      let msg = err?.message || String(err);
      try {
        const parsed = JSON.parse(msg);
        if (parsed?.error) msg = parsed.error;
      } catch {
        // plain string
      }
      showToast(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleDeposit = async (partyUid: string, targetBox?: number, targetSlot?: number) => {
    if (inBattle) {
      showToast('对战进行中无法使用盒子寄放系统！');
      return;
    }
    if (selfMonUid && partyUid === selfMonUid) {
      showToast('主角自身（1 号位本体）无法存入盒子/巢穴！');
      return;
    }
    const mon = party.find(p => p.uid === partyUid);
    if (!mon) return;
    if (isLastAlivePartyMon(mon)) {
      showToast('随行队伍至少需要保留 1 只未濒死的可战斗宝可梦！请先治疗其他队员或使用「互换」。');
      return;
    }
    await runAction(
      () => api.depositToBox(save.id, partyUid, targetBox ?? activeBoxIdx, targetSlot),
      `已将 ${mon.nickname || mon.nameCn} 存入${idProfile.boxShortLabel}（HP 已自动回满并清除异常）！`,
    );
    setSelected({ zone: 'box', uid: partyUid });
    setMovingUid(null);
  };

  const handleMovePartyOrder = async (fromIdx: number, toIdx: number) => {
    if (inBattle || busy) return;
    if (toIdx < 0 || toIdx >= party.length || fromIdx === toIdx) return;
    if (selfMonUid && (fromIdx === 0 || toIdx === 0)) {
      showToast('主角自身固定在 1 号位，可调整 2~6 号位伙伴顺序！');
      return;
    }
    const nextUids = party.map(p => p.uid);
    const [moved] = nextUids.splice(fromIdx, 1);
    nextUids.splice(toIdx, 0, moved);
    await runAction(() => api.reorderParty(save.id, nextUids));
  };

  const handleSortPartyByLevel = async () => {
    if (inBattle || busy || party.length < 2) return;
    const pinnedFirst = selfMonUid ? party[0] : null;
    const rest = pinnedFirst ? party.slice(1) : [...party];
    rest.sort((a, b) => b.level - a.level);
    const nextUids = (pinnedFirst ? [pinnedFirst, ...rest] : rest).map(p => p.uid);
    await runAction(() => api.reorderParty(save.id, nextUids), '已按等级高低排序同行队伍！');
  };

  const handleWithdraw = async (boxUid: string) => {
    if (inBattle) {
      showToast('对战进行中无法取出宝可梦！');
      return;
    }
    const mon = box.find(p => p.uid === boxUid);
    if (!mon) return;
    await runAction(
      () => api.withdrawFromBox(save.id, boxUid),
      `已将 ${mon.nickname || mon.nameCn} 取出加入同行队伍！`,
    );
    setSelected({ zone: 'party', uid: boxUid });
    setMovingUid(null);
  };

  const handleSwap = async (partyUid: string, boxUid: string) => {
    if (inBattle) {
      showToast('对战进行中无法换队！');
      return;
    }
    if (selfMonUid && partyUid === selfMonUid) {
      showToast('主角自身（1 号位本体）不可被替换离队！');
      return;
    }
    const pMon = party.find(p => p.uid === partyUid);
    const bMon = box.find(p => p.uid === boxUid);
    await runAction(
      () => api.swapPartyAndBox(save.id, partyUid, boxUid),
      `已完成换队：${bMon?.nickname || bMon?.nameCn || '盒子成员'} 入队，${pMon?.nickname || pMon?.nameCn || '队伍成员'} 存入盒子并回满 HP！`,
    );
    setSelected({ zone: 'party', uid: boxUid });
    setMovingUid(null);
  };

  const handleMoveSlot = async (uid: string, targetBox: number, targetSlot: number) => {
    if (inBattle) {
      showToast('对战进行中无法整理盒子！');
      return;
    }
    await runAction(() => api.moveBoxPokemon(save.id, uid, targetBox, targetSlot));
    setMovingUid(null);
    setSelected({ zone: 'box', uid });
  };

  const handleRelease = async (boxUid: string) => {
    if (inBattle) return;
    if (releaseConfirmUid !== boxUid) {
      setReleaseConfirmUid(boxUid);
      if (releaseTimerRef.current) window.clearTimeout(releaseTimerRef.current);
      releaseTimerRef.current = window.setTimeout(() => {
        setReleaseConfirmUid(prev => (prev === boxUid ? null : prev));
      }, 4000);
      return;
    }
    const mon = box.find(p => p.uid === boxUid);
    setReleaseConfirmUid(null);
    if (busy) return;
    setBusy(true);
    try {
      const res = await api.releaseBoxPokemon(save.id, boxUid);
      onSaveUpdated(res.save);
      const itemNote = res.returnedItemCn ? `（其携带的【${res.returnedItemCn}】已自动退回背包）` : '';
      showToast(`已放生 ${mon?.nickname || mon?.nameCn || '宝可梦'}${itemNote}，祝它旅途顺利。`);
    } catch (err: any) {
      showToast(err?.message || String(err));
    } finally {
      setBusy(false);
    }
    setSelected(null);
    setMovingUid(null);
  };

  const handleSaveBoxName = async () => {
    const trimmed = boxNameDraft.trim();
    const next = [...boxNames];
    next[activeBoxIdx] = trimmed || `${activeBoxIdx + 1}号箱`;
    await runAction(() => api.updateBoxMeta(save.id, { boxNames: next }), '箱子名称已更新');
    setEditingBoxName(false);
  };

  const handleAddBoxPage = async () => {
    const next = [...boxNames, `${boxNames.length + 1}号箱`];
    await runAction(() => api.updateBoxMeta(save.id, { boxNames: next }), `已新增 ${next.length} 号箱！`);
    setActiveBoxIdx(next.length - 1);
  };

  const handleSaveNote = async (uid: string, value: string) => {
    await runAction(() => api.updateBoxMeta(save.id, { uid, boxNote: value }), '寄放去向备注已保存');
  };

  const movingMon = movingUid ? box.find(m => m.uid === movingUid) || null : null;

  return (
    <div className="modal-backdrop" style={{ zIndex: 1000 }} onClick={() => !busy && onClose()}>
      <div
        className="modal-panel"
        style={{
          width: 'min(1040px, 95vw)',
          maxHeight: '90vh',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Top Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <HardDrive size={18} color="var(--accent)" />
            <div>
              <strong style={{ fontSize: 15 }}>
                {idProfile.boxTitleLabel}（共寄放 {box.length} 只）
              </strong>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                {idProfile.isWildPokemon
                  ? '荒野规则：主角本体固定 1 号位不可离队；超出 6 只的族群同伴自动回归巢穴休养，入巢自动回满 HP 并清除异常。'
                  : idProfile.isOrgMember && idProfile.orgMeta
                    ? `阵营规则：非战斗状态通过${idProfile.orgMeta.name}终端随时调配战备宝可梦，入库自动回满 HP 并清除异常状态。`
                    : '冒险规则：非战斗状态随时通过手机/图鉴远程存取；存入盒子自动回满 HP 并清除异常状态。'}
)              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ position: 'relative' }}>
              <Search
                size={13}
                style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
              />
              <input
                className="input"
                style={{ width: 205, padding: '4px 8px 4px 26px', fontSize: 12 }}
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="跨箱搜索宝可梦或去向备注..."
              />
            </div>
            <button type="button" className="btn" style={{ padding: '4px 10px', fontSize: 12 }} onClick={onClose}>
              <X size={14} /> 关闭
            </button>
          </div>
        </div>

        {/* Cross-box Quick Search Hits */}
        {searchQuery.trim() && (
          <div className="card" style={{ padding: '8px 10px', display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', fontSize: 12 }}>
            <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>跨箱搜索结果 ({searchHits.length})：</span>
            {searchHits.length === 0 ? (
              <span style={{ color: 'var(--text-muted)' }}>未在盒子中找到匹配宝可梦</span>
            ) : (
              searchHits.map(m => {
                const pos = boxPlacement.posOf.get(m.uid);
                const bIdx = pos?.boxIndex ?? 0;
                return (
                  <button
                    key={m.uid}
                    type="button"
                    className="btn"
                    style={{ padding: '2px 8px', fontSize: 11.5 }}
                    onClick={() => {
                      setActiveBoxIdx(bIdx);
                      setSelected({ zone: 'box', uid: m.uid });
                      setSearchQuery('');
                    }}
                  >
                    {m.isPartner ? '★' : ''}
                    {m.nickname || m.nameCn} Lv.{m.level} · {boxNames[bIdx]}
                  </button>
                );
              })
            )}
          </div>
        )}

        {inBattle && (
          <div className="card" style={{ padding: '8px 12px', borderColor: 'var(--danger)', color: 'var(--danger)', fontSize: 12.5, fontWeight: 700 }}>
            ⚔️ 当前正在对战中：按规则战斗中禁含盒子，仅可浏览查看，战后即可自由存取换队！
          </div>
        )}

        {movingMon && (
          <div className="card" style={{ padding: '7px 12px', borderColor: 'var(--gold)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 12 }}>
            <span>
              📦 正在移动 <strong>{movingMon.nickname || movingMon.nameCn}</strong>：请点击右侧任意空格（或已有宝可梦的格子互换位置，支持先翻页跨箱移动）。
            </span>
            <button type="button" className="btn" style={{ padding: '2px 8px', fontSize: 11.5 }} onClick={() => setMovingUid(null)}>
              取消移动
            </button>
          </div>
        )}

        {/* Main Split Layout: Left 6-Slot Party | Right 5x6 Multi-Box Grid */}
        <div className="pc-box-layout">
          {/* LEFT: Current Party (6 Slots) */}
          <div className="card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 13 }}>
                {idProfile.badgeEmblem} 当前{idProfile.partyTabLabel}（{party.length} / 6）
              </strong>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                {party.length >= 2 && !inBattle && (
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '1px 6px', fontSize: 10.5 }}
                    disabled={busy}
                    title="按等级从高到低排列随行队伍"
                    onClick={handleSortPartyByLevel}
                  >
                    按等级排
                  </button>
                )}
                <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>点选存取/调序</span>
              </div>
            </div>

            {Array.from({ length: 6 }).map((_, slotIdx) => {
              const mon = party[slotIdx];
              if (!mon) {
                const canWithdrawHere = Boolean(!inBattle && selected?.zone === 'box' && selectedMon);
                return (
                  <div
                    key={`empty_${slotIdx}`}
                    className={`pc-party-empty ${canWithdrawHere ? 'ready' : ''}`}
                    onClick={() => {
                      if (canWithdrawHere && selected) handleWithdraw(selected.uid);
                    }}
                  >
                    {canWithdrawHere ? `⬅ 点击将 ${selectedMon?.nickname || selectedMon?.nameCn} 取出到此空位` : `空位 #${slotIdx + 1}`}
                  </div>
                );
              }
              const isSelfSlot = Boolean(selfMonUid && mon.uid === selfMonUid);
              const isSelected = selected?.zone === 'party' && selected.uid === mon.uid;
              const hpPct = mon.maxHp ? Math.round(((mon.currentHp ?? mon.maxHp) / mon.maxHp) * 100) : 100;
              const canSwapWithSelectedBox = Boolean(!inBattle && !isSelfSlot && selected?.zone === 'box' && selectedMon);

              return (
                <div
                  key={mon.uid}
                  className={`pc-party-slot ${isSelected ? 'selected' : ''}`}
                  onClick={() => {
                    setMovingUid(null);
                    setSelected({ zone: 'party', uid: mon.uid });
                  }}
                >
                  <PokemonSprite speciesId={mon.speciesId} num={mon.speciesNum} shiny={mon.shiny} pixel={isPixel} size={40} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                      <span style={{ fontWeight: 800, fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {mon.isPartner ? '★' : ''}
                        {mon.nickname || mon.nameCn}
                        {mon.shiny ? '✨' : ''}
                        {isSelfSlot ? (
                          <span
                            className="self-mon-pill"
                            style={{ borderColor: idProfile.bannerAccent, background: idProfile.bannerBg, color: 'var(--text-primary)' }}
                          >
                            ★ 本体
                          </span>
                        ) : slotIdx === 0 ? (
                          <span style={{ marginLeft: 4, fontSize: 10, color: 'var(--gold)' }}>首发</span>
                        ) : null}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text-secondary)', flexShrink: 0 }}>Lv.{mon.level}</span>
                    </div>
                    <div className="hp-track" style={{ marginTop: 4, height: 6 }}>
                      <div
                        className={`hp-fill ${hpPct > 50 ? 'hp-high' : hpPct > 20 ? 'hp-mid' : 'hp-low'}`}
                        style={{ width: `${hpPct}%` }}
                      />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 3, fontSize: 10.5, color: 'var(--text-muted)', gap: 4 }}>
                      <span>
                        {mon.maxHp ? `HP ${mon.currentHp ?? mon.maxHp}/${mon.maxHp}` : mon.abilityCn || mon.abilityId}
                        {(mon.currentHp ?? mon.maxHp ?? 1) <= 0 ? (
                          <strong style={{ color: 'var(--danger)', marginLeft: 4 }}>濒死</strong>
                        ) : null}
                      </span>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                        {!inBattle && party.length >= 2 && !isSelfSlot && (
                          <>
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: '0 4px', fontSize: 10, lineHeight: 1.3 }}
                              disabled={busy || slotIdx === 0 || (Boolean(selfMonUid) && slotIdx === 1)}
                              title="上移一位"
                              onClick={e => {
                                e.stopPropagation();
                                void handleMovePartyOrder(slotIdx, slotIdx - 1);
                              }}
                            >
                              ▲
                            </button>
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: '0 4px', fontSize: 10, lineHeight: 1.3 }}
                              disabled={busy || slotIdx === party.length - 1}
                              title="下移一位"
                              onClick={e => {
                                e.stopPropagation();
                                void handleMovePartyOrder(slotIdx, slotIdx + 1);
                              }}
                            >
                              ▼
                            </button>
                          </>
                        )}
                        {canSwapWithSelectedBox && (
                          <button
                            type="button"
                            className="btn btn-gold"
                            style={{ padding: '1px 6px', fontSize: 10 }}
                            disabled={busy}
                            onClick={e => {
                              e.stopPropagation();
                              if (selected) handleSwap(mon.uid, selected.uid);
                            }}
                          >
                            <ArrowLeftRight size={10} /> 互换
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* RIGHT: 5x6 Multi-Box Grid */}
          <div className="card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 9 }}>
            {/* Box Page Bar */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn"
                style={{ padding: '4px 7px' }}
                onClick={() => setActiveBoxIdx(i => (i - 1 + boxNames.length) % boxNames.length)}
                title="上一箱"
              >
                <ChevronLeft size={14} />
              </button>

              {editingBoxName ? (
                <div style={{ display: 'flex', gap: 5, flex: 1, minWidth: 180 }}>
                  <input
                    className="input"
                    style={{ flex: 1, padding: '4px 8px', fontSize: 12.5 }}
                    value={boxNameDraft}
                    autoFocus
                    onChange={e => setBoxNameDraft(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') handleSaveBoxName();
                      if (e.key === 'Escape') setEditingBoxName(false);
                    }}
                  />
                  <button type="button" className="btn btn-primary" style={{ padding: '4px 9px', fontSize: 12 }} disabled={busy} onClick={handleSaveBoxName}>
                    保存
                  </button>
                  <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => setEditingBoxName(false)}>
                    取消
                  </button>
                </div>
              ) : (
                <select
                  className="select"
                  style={{ flex: 1, minWidth: 180, padding: '4px 8px', fontSize: 12.5, fontWeight: 700 }}
                  value={activeBoxIdx}
                  onChange={e => setActiveBoxIdx(Number(e.target.value))}
                >
                  {boxNames.map((nm, i) => (
                    <option key={i} value={i}>
                      {nm} ({boxCounts[i] || 0}/{BOX_SLOTS_PER_PAGE})
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                className="btn"
                style={{ padding: '4px 7px' }}
                onClick={() => setActiveBoxIdx(i => (i + 1) % boxNames.length)}
                title="下一箱"
              >
                <ChevronRight size={14} />
              </button>

              {!editingBoxName && (
                <button
                  type="button"
                  className="btn"
                  style={{ padding: '4px 8px', fontSize: 11.5 }}
                  title="自定义当前箱名"
                  onClick={() => {
                    setBoxNameDraft(boxNames[activeBoxIdx] || `${activeBoxIdx + 1}号箱`);
                    setEditingBoxName(true);
                  }}
                >
                  <Pencil size={12} /> 改名
                </button>
              )}
              <button
                type="button"
                className="btn"
                style={{ padding: '4px 8px', fontSize: 11.5 }}
                disabled={busy}
                title="扩展一个新盒子（+30格）"
                onClick={handleAddBoxPage}
              >
                <Plus size={12} /> 加箱
              </button>
            </div>

            {/* 6 cols x 5 rows = 30 slots */}
            <div className="pc-box-grid">
              {Array.from({ length: BOX_SLOTS_PER_PAGE }).map((_, slotIdx) => {
                const mon = boxPlacement.byKey.get(`${activeBoxIdx}:${slotIdx}`);
                const isSelected = Boolean(mon && selected?.zone === 'box' && selected.uid === mon.uid);
                const isMovingTarget = Boolean(movingUid && (!mon || mon.uid !== movingUid));
                const canDepositHere = Boolean(
                  !mon &&
                  !inBattle &&
                  !movingUid &&
                  selected?.zone === 'party' &&
                  selectedMon &&
                  party.length > 1 &&
                  !isLastAlivePartyMon(selectedMon),
                );

                return (
                  <div
                    key={slotIdx}
                    className={`pc-box-cell ${mon ? 'occupied' : 'empty'} ${isSelected ? 'selected' : ''} ${
                      isMovingTarget || canDepositHere ? 'drop-ready' : ''
                    }`}
                    title={
                      mon
                        ? `${mon.nickname || mon.nameCn} Lv.${mon.level}${mon.boxNote ? ` · ${mon.boxNote}` : ''}`
                        : canDepositHere
                          ? '点击将当前选中的队伍宝可梦存入此格（自动回满 HP）'
                          : isMovingTarget
                            ? '点击移动到此格'
                            : `空位 #${slotIdx + 1}`
                    }
                    onClick={() => {
                      if (busy) return;
                      if (movingUid) {
                        if (!mon || mon.uid !== movingUid) {
                          handleMoveSlot(movingUid, activeBoxIdx, slotIdx);
                        } else {
                          setMovingUid(null);
                        }
                        return;
                      }
                      if (mon) {
                        setSelected({ zone: 'box', uid: mon.uid });
                      } else if (canDepositHere && selected) {
                        handleDeposit(selected.uid, activeBoxIdx, slotIdx);
                      }
                    }}
                  >
                    {mon ? (
                      <>
                        <PokemonSprite speciesId={mon.speciesId} num={mon.speciesNum} shiny={mon.shiny} pixel={isPixel} size={42} />
                        <div className="pc-box-cell-name">
                          {mon.isPartner ? '★' : ''}
                          {mon.nickname || mon.nameCn}
                          {mon.shiny ? '✨' : ''}
                        </div>
                        <div className="pc-box-cell-lv">Lv.{mon.level}</div>
                      </>
                    ) : (
                      <span className="pc-box-cell-idx">{canDepositHere ? '+ 存入' : slotIdx + 1}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom Action Inspector Bar for Selected Pokemon */}
        <div className="card" style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {!selectedMon ? (
            <div style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', padding: '4px 0' }}>
              点击左侧【队伍】或右侧【盒子】中的任意宝可梦，即可查看数值/招式、存取、互换、整理格位或填写寄放去向备注。
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <PokemonSprite
                    speciesId={selectedMon.speciesId}
                    num={selectedMon.speciesNum}
                    shiny={selectedMon.shiny}
                    pixel={isPixel}
                    size={42}
                  />
                  <div>
                    <div style={{ fontWeight: 800, fontSize: 13.5 }}>
                      {selected?.zone === 'party' ? '🎒 队伍中 · ' : '💻 盒子中 · '}
                      {selectedMon.isPartner ? '★' : ''}
                      {selectedMon.nickname ? `${selectedMon.nickname}（${selectedMon.nameCn}）` : selectedMon.nameCn}
                      {selectedMon.shiny ? ' ✨' : ''} Lv.{selectedMon.level}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      特性：{selectedMon.abilityCn || selectedMon.abilityId} · 亲密 {selectedMon.happiness} · 出战招式 {selectedMon.moves.length}/4
                      {selectedMon.boxNote ? ` · 去向：${selectedMon.boxNote}` : ''}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ padding: '5px 10px', fontSize: 12 }}
                    onClick={() => onInspectPokemon(selectedMon)}
                  >
                    <BarChart3 size={13} /> 数值与招式详情
                  </button>

                  {selected?.zone === 'party' ? (
                    <button
                      type="button"
                      className="btn btn-gold"
                      style={{ padding: '5px 10px', fontSize: 12 }}
                      disabled={
                        busy ||
                        inBattle ||
                        party.length <= 1 ||
                        (Boolean(selfMonUid) && selectedMon.uid === selfMonUid) ||
                        isLastAlivePartyMon(selectedMon)
                      }
                      title={
                        selfMonUid && selectedMon.uid === selfMonUid
                          ? '主角自身（1 号位本体）不可存入盒子/巢穴'
                          : party.length <= 1
                            ? '队伍至少保留 1 只宝可梦'
                            : isLastAlivePartyMon(selectedMon)
                              ? '随行队伍至少需要保留 1 只未濒死的可战斗宝可梦！'
                              : `存入当前${idProfile.boxShortLabel}并自动回满 HP`
                      }
                      onClick={() => handleDeposit(selectedMon.uid, activeBoxIdx)}
                    >
                      {selfMonUid && selectedMon.uid === selfMonUid
                        ? '🔒 本体不可存入'
                        : isLastAlivePartyMon(selectedMon)
                          ? '🔒 唯一存活不可存入'
                          : `📦 存入${idProfile.boxShortLabel}（回满HP）`}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn btn-gold"
                        style={{ padding: '5px 10px', fontSize: 12 }}
                        disabled={busy || inBattle || party.length >= 6}
                        title={party.length >= 6 ? '队伍已满 6 只，请点击左侧某只队员旁的「互换」' : '取出加入当前队伍'}
                        onClick={() => handleWithdraw(selectedMon.uid)}
                      >
                        <ArrowUpFromLine size={13} /> 取出到队伍
                      </button>
                      <button
                        type="button"
                        className={`btn ${movingUid === selectedMon.uid ? 'btn-primary' : ''}`}
                        style={{ padding: '5px 10px', fontSize: 12 }}
                        disabled={busy || inBattle}
                        onClick={() => setMovingUid(prev => (prev === selectedMon.uid ? null : selectedMon.uid))}
                      >
                        <Move size={13} /> {movingUid === selectedMon.uid ? '请点选目标格' : '移动/跨箱整理'}
                      </button>
                      <button
                        type="button"
                        className={`btn ${releaseConfirmUid === selectedMon.uid ? 'btn-danger' : ''}`}
                        style={{ padding: '5px 10px', fontSize: 12 }}
                        disabled={busy || inBattle}
                        onClick={() => handleRelease(selectedMon.uid)}
                      >
                        <Trash2 size={13} /> {releaseConfirmUid === selectedMon.uid ? '确认永久放生？' : '放生'}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Boarding Destination Note (Synced to AI <current_game_state>) */}
              {selected?.zone === 'box' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', paddingTop: 6, borderTop: '1px dashed var(--border-color)', fontSize: 12 }}>
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>📍 寄放去向备注（同步给 AI 剧情）：</span>
                  <input
                    className="input"
                    style={{ width: 210, padding: '3px 8px', fontSize: 12 }}
                    value={noteDraft}
                    onChange={e => setNoteDraft(e.target.value)}
                    placeholder="如：山梨研究所后院 / 野外修行"
                  />
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '3px 9px', fontSize: 11.5 }}
                    disabled={busy}
                    onClick={() => handleSaveNote(selectedMon.uid, noteDraft)}
                  >
                    保存备注
                  </button>
                  {QUICK_BOARD_NOTES.map(tag => (
                    <button
                      key={tag}
                      type="button"
                      className="btn"
                      style={{ padding: '2px 7px', fontSize: 11 }}
                      disabled={busy}
                      onClick={() => {
                        setNoteDraft(tag);
                        handleSaveNote(selectedMon.uid, tag);
                      }}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
