import React, { useMemo, useState } from 'react';
import { Flame, Heart, Sparkles, X } from 'lucide-react';
import { ALL_POKEDEX_ITEMS_META } from '@shared/items-extra-meta';
import type { GameSave, StatKey } from '@shared/types';
import { api } from '../api';
import { ItemIcon } from './ItemIcon';
import { PokemonSprite } from './PokemonSprite';

interface PoffinCookingModalProps {
  save: GameSave;
  isPixel: boolean;
  onClose: () => void;
  onSaveUpdated: (nextSave: GameSave) => void;
  showToast: (msg: string) => void;
}

const STAT_LABEL_CN: Record<StatKey, string> = {
  hp: 'HP（复合三味）',
  atk: '物攻（辣味）',
  def: '物防（酸味）',
  spa: '特攻（涩味）',
  spd: '特防（苦味）',
  spe: '速度（甜味）',
};

function isBerryBagKey(key: string): boolean {
  if (/果$/.test(key) && !key.includes('糖果') && !key.includes('果汁')) return true;
  const clean = key.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (clean.endsWith('berry')) return true;
  const meta = ALL_POKEDEX_ITEMS_META[clean];
  return Boolean(meta && /果$/.test(meta.nameCn) && !meta.nameCn.includes('糖果'));
}

export const PoffinCookingModal: React.FC<PoffinCookingModalProps> = ({
  save,
  isPixel,
  onClose,
  onSaveUpdated,
  showToast,
}) => {
  const availableBerries = useMemo(() => {
    return Object.entries(save.state.bag)
      .filter(([k, cnt]) => cnt > 0 && isBerryBagKey(k))
      .map(([key, count]) => ({
        key,
        count,
        nameCn: ALL_POKEDEX_ITEMS_META[key.toLowerCase().replace(/[^a-z0-9]/g, '')]?.nameCn || key,
      }));
  }, [save.state.bag]);

  const [selectedBerries, setSelectedBerries] = useState<string[]>([]);
  const [targetUid, setTargetUid] = useState<string>(() => save.state.party[0]?.uid || '');
  const [cooking, setCooking] = useState(false);
  const [lastResult, setLastResult] = useState<{
    poffinName: string;
    roll: number;
    gradeLabel: string;
    ivBoosts: Partial<Record<StatKey, number>>;
    happinessGain: number;
    message: string;
  } | null>(null);

  const isBreeder = (save.state.trainer.identity || '').includes('培育');

  const countInPot = (berryKey: string) => selectedBerries.filter(k => k === berryKey).length;

  const handleAddBerry = (berryKey: string, maxOwned: number) => {
    if (selectedBerries.length >= 5) {
      showToast('每锅宝芬最多投入 5 颗树果！');
      return;
    }
    if (countInPot(berryKey) >= maxOwned) {
      showToast('该树果库存已全部放入料理锅中');
      return;
    }
    setSelectedBerries(prev => [...prev, berryKey]);
  };

  const handleRemoveBerryAt = (idx: number) => {
    setSelectedBerries(prev => prev.filter((_, i) => i !== idx));
  };

  const handleCook = async () => {
    if (selectedBerries.length < 2) {
      showToast('请至少投入 2 颗树果（2~5 颗）再开火搅拌！');
      return;
    }
    if (!targetUid) {
      showToast('请选择要品尝宝芬的同行宝可梦');
      return;
    }
    setCooking(true);
    try {
      const res = await api.cookBerryPoffin(save.id, {
        berryKeys: selectedBerries,
        targetUid,
      });
      onSaveUpdated(res.save);
      setLastResult({
        poffinName: res.poffinName,
        roll: res.roll,
        gradeLabel: res.gradeLabel,
        ivBoosts: res.ivBoosts,
        happinessGain: res.happinessGain,
        message: res.message,
      });
      setSelectedBerries([]);
      showToast(`🍲 ${res.poffinName}出锅！${res.gradeLabel}（D100=${res.roll}）`);
    } catch (err: any) {
      showToast(err?.message || String(err));
    } finally {
      setCooking(false);
    }
  };

  return (
    <div className="modal-backdrop" style={{ zIndex: 1180 }} onClick={onClose}>
      <div
        className="modal-panel"
        style={{ width: 'min(680px, 95vw)', maxHeight: '88vh', overflowY: 'auto', padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 16.5, display: 'flex', alignItems: 'center', gap: 8 }}>
              <span>🍲 树果宝芬料理工坊</span>
              {isBreeder && (
                <span className="tag-badge" style={{ color: 'var(--gold)', fontSize: 11 }}>
                  ✦ 培育家专精加成 (+18 检定 / 收益提升)
                </span>
              )}
            </h3>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>
              挑选 2~5 颗树果搅拌熬煮：辣→物攻 · 涩→特攻 · 甜→速度 · 苦→特防 · 酸→物防 · 复合三味→HP。大成功可令个体值<strong>突破 31 上限（最高 45）</strong>！
            </div>
          </div>
          <button type="button" className="btn" style={{ padding: '4px 8px' }} onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* Step 1: Pot Preview */}
        <div
          className="card"
          style={{
            padding: 12,
            borderColor: selectedBerries.length >= 2 ? 'var(--gold)' : 'var(--border-color)',
            background: 'color-mix(in srgb, var(--gold) 6%, var(--bg-card))',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: 13 }}>
              🔥 铜制宝芬料理锅（已投料 {selectedBerries.length} / 5 颗，至少需 2 颗）
            </strong>
            {selectedBerries.length > 0 && (
              <button
                type="button"
                className="btn"
                style={{ padding: '2px 8px', fontSize: 11 }}
                onClick={() => setSelectedBerries([])}
              >
                清空锅内
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', minHeight: 44, alignItems: 'center' }}>
            {selectedBerries.length === 0 ? (
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                点击下方背包树果投入锅中（投料越丰富、同味越集中，对应个体值与亲密度加成越高）…
              </span>
            ) : (
              selectedBerries.map((bk, idx) => {
                const label = ALL_POKEDEX_ITEMS_META[bk.toLowerCase().replace(/[^a-z0-9]/g, '')]?.nameCn || bk;
                return (
                  <button
                    key={`${bk}_${idx}`}
                    type="button"
                    className="card"
                    style={{
                      padding: '5px 10px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      cursor: 'pointer',
                      fontSize: 12,
                    }}
                    title="点击从锅中取出"
                    onClick={() => handleRemoveBerryAt(idx)}
                  >
                    <ItemIcon itemId={bk} nameCn={label} size={22} />
                    <strong>{label}</strong>
                    <span style={{ fontSize: 11, opacity: 0.65 }}>✕</span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Step 2: Berry Inventory */}
        <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <strong style={{ fontSize: 12.5 }}>🍒 背包可用树果库存（{availableBerries.length} 种）</strong>
          {availableBerries.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '8px 0' }}>
              当前背包暂无树果。可在洛托姆手机「友好商店 → 树果」选购，或在野外森林采集后回来开锅！
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 7, maxHeight: 190, overflowY: 'auto' }}>
              {availableBerries.map(b => {
                const used = countInPot(b.key);
                const remain = b.count - used;
                return (
                  <button
                    key={b.key}
                    type="button"
                    className="card"
                    disabled={remain <= 0 || selectedBerries.length >= 5}
                    onClick={() => handleAddBerry(b.key, b.count)}
                    style={{
                      padding: '7px 9px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 6,
                      cursor: remain > 0 && selectedBerries.length < 5 ? 'pointer' : 'not-allowed',
                      opacity: remain > 0 ? 1 : 0.45,
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                      <ItemIcon itemId={b.key} nameCn={b.nameCn} size={22} />
                      <span style={{ fontSize: 12, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {b.nameCn}
                      </span>
                    </div>
                    <span className="tag-badge" style={{ fontSize: 10.5 }}>×{remain}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Step 3: Target Party Pokemon */}
        <div className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <strong style={{ fontSize: 12.5 }}>🐾 选择品尝宝芬的同行伙伴</strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))', gap: 7 }}>
            {save.state.party.map(mon => {
              const active = targetUid === mon.uid;
              return (
                <button
                  key={mon.uid}
                  type="button"
                  className="card"
                  onClick={() => setTargetUid(mon.uid)}
                  style={{
                    padding: '7px 10px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    cursor: 'pointer',
                    textAlign: 'left',
                    borderColor: active ? 'var(--accent)' : 'var(--border-color)',
                    background: active ? 'color-mix(in srgb, var(--accent) 12%, var(--bg-card))' : undefined,
                  }}
                >
                  <PokemonSprite speciesId={mon.speciesId} num={mon.speciesNum} shiny={mon.shiny} pixel={isPixel} size={36} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {mon.nickname || mon.nameCn}
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                      Lv.{mon.level} · 亲密 {mon.happiness ?? 70}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Last Cooking Result Banner */}
        {lastResult && (
          <div
            className="card"
            style={{
              padding: 12,
              borderColor: 'var(--success)',
              background: 'color-mix(in srgb, var(--success) 10%, var(--bg-card))',
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <strong style={{ fontSize: 13, color: 'var(--success)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Sparkles size={14} /> {lastResult.poffinName} · {lastResult.gradeLabel}（D100 = {lastResult.roll}）
              </strong>
              <span className="tag-badge" style={{ color: '#ec4899' }}>
                <Heart size={11} /> 亲密度 +{lastResult.happinessGain}
              </span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-primary)' }}>{lastResult.message}</div>
            {Object.keys(lastResult.ivBoosts).length > 0 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                {(Object.entries(lastResult.ivBoosts) as [StatKey, number][]).map(([sk, val]) => (
                  <span key={sk} className="tag-badge" style={{ fontSize: 11, color: 'var(--gold)' }}>
                    {STAT_LABEL_CN[sk]} 个体值 +{val}
                  </span>
                ))}
              </div>
            )}
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              📌 已记入本层待同步场外事件（发送下一幕剧情前可在输入框上方随时一键撤回）。
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="btn" onClick={onClose}>
            关闭
          </button>
          <button
            type="button"
            className="btn btn-gold"
            disabled={cooking || selectedBerries.length < 2 || !targetUid}
            onClick={() => void handleCook()}
          >
            <Flame size={14} /> {cooking ? '旋转搅拌熬煮中…' : `开火熬煮宝芬 (${selectedBerries.length}/5 颗)`}
          </button>
        </div>
      </div>
    </div>
  );
};
