import type {
  ActiveMonView,
  AiProviderConfig,
  BattleAiDifficulty,
  BattleStatKey,
  DynamicFieldId,
  DynamicFieldSpec,
  EnemyTacticMove,
  PhysicsPresetId,
  PhysicsVerdict,
} from '../../shared/types';
import { DYNAMIC_FIELDS, TYPE_CN } from '../../shared/constants';
import { generateWithAi } from '../ai/providers';
import { rollD100 } from '../dice';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

const VALID_BOOST_KEYS: BattleStatKey[] = ['atk', 'def', 'spa', 'spd', 'spe'];
const STAT_LABEL_CN: Record<BattleStatKey, string> = {
  atk: '物攻',
  def: '物防',
  spa: '特攻',
  spd: '特防',
  spe: '速度',
};

function sanitizeBoosts(
  raw: unknown,
  minStage: number,
  maxStage: number,
  maxTotalAbs = 2,
): Partial<Record<BattleStatKey, number>> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Partial<Record<BattleStatKey, number>> = {};
  let usedAbs = 0;
  for (const key of VALID_BOOST_KEYS) {
    const val = Math.round(Number((raw as any)[key] || 0));
    if (!val) continue;
    const clamped = clamp(val, minStage, maxStage);
    const remain = maxTotalAbs - usedAbs;
    if (remain <= 0) break;
    const finalVal = clamped > 0 ? Math.min(clamped, remain) : Math.max(clamped, -remain);
    if (finalVal !== 0) {
      out[key] = finalVal;
      usedAbs += Math.abs(finalVal);
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function formatBoostsCn(boosts?: Partial<Record<BattleStatKey, number>>): string {
  if (!boosts) return '';
  return Object.entries(boosts)
    .filter(([, v]) => v && v !== 0)
    .map(([k, v]) => `${STAT_LABEL_CN[k as BattleStatKey] || k}${v! > 0 ? `+${v}` : v}阶`)
    .join('、');
}

/**
 * Compute "seen-through" repeat penalty when a player reuses the same tactical pattern in one battle:
 * - 1st use: 0 penalty
 * - 2nd use: -20% threshold (opponent starts reading your pattern)
 * - 3rd+ use: -40% / -60% (floor 12%), encouraging varied anime improvisation!
 */
function applySeenThroughDecay(
  baseThreshold: number,
  patternKey: string,
  patternCounts?: Record<string, number>,
  isMoveClash = false,
): { threshold: number; repeatCount: number; penalty: number } {
  const prevCount = patternCounts?.[patternKey] || 0;
  const repeatCount = prevCount + 1;
  if (isMoveClash || prevCount <= 0) {
    return { threshold: clamp(baseThreshold, 10, 90), repeatCount, penalty: 0 };
  }
  const penalty = Math.min(60, prevCount * 20);
  const threshold = clamp(baseThreshold - penalty, 12, 90);
  return { threshold, repeatCount, penalty };
}

export interface PhysicsJudgeContext {
  playerMon: ActiveMonView;
  opponentMon: ActiveMonView;
  moveNameCn: string;
  moveType: string;
  movePower: number;
  field: DynamicFieldSpec;
  weather: string;
  preset?: PhysicsPresetId;
  freeText?: string;
  usedPatternCounts?: Record<string, number>;
}

/** Built-in zero-latency local presets so players can use tactical physics even without calling an AI */
export function evaluateLocalPhysicsPreset(ctx: PhysicsJudgeContext): PhysicsVerdict {
  const preset = ctx.preset || 'none';
  const roll = rollD100();

  if (preset === 'clash') {
    return {
      source: 'local_preset',
      title: '正面招式对抗（对波）',
      feasible: true,
      isMoveClash: true,
      patternKey: 'clash',
      repeatCount: (ctx.usedPatternCounts?.['clash'] || 0) + 1,
      seenThroughPenalty: 0,
      threshold: 100,
      roll,
      succeeded: true,
      damageMultiplier: 1.0,
      incomingDamageMultiplier: 1.0,
      critBonus: false,
      forceDodge: false,
      selfRecoilPercent: 0,
      narration: `${ctx.playerMon.nameCn} 不闪不避，迎着对手的攻势倾力释放【${ctx.moveNameCn}】正面碰撞！`,
      reason: '触发 招式对抗规则：双方威力直接比拼，差≤20%僵持互吃反冲，差>20%强方贯通！',
    };
  }

  if (preset === 'dive_momentum') {
    const base = clamp(Math.round(60 + (ctx.playerMon.stats.spe - ctx.opponentMon.stats.spe) * 0.08), 40, 82);
    const decay = applySeenThroughDecay(base, 'dive_momentum', ctx.usedPatternCounts);
    const ok = roll <= decay.threshold;
    const seenNote = decay.penalty > 0 ? `（对手已警戒重复俯冲，阈值-${decay.penalty}%）` : '';
    return {
      source: 'local_preset',
      title: '借势俯冲强攻',
      feasible: true,
      isMoveClash: false,
      patternKey: 'dive_momentum',
      repeatCount: decay.repeatCount,
      seenThroughPenalty: decay.penalty,
      threshold: decay.threshold,
      roll,
      succeeded: ok,
      damageMultiplier: ok ? 1.22 : 0.78,
      incomingDamageMultiplier: ok ? 1.0 : 1.1,
      critBonus: false,
      forceDodge: false,
      selfBoosts: ok ? { spe: 1 } : undefined,
      selfRecoilPercent: ok ? 0 : 0.06,
      narration: ok
        ? `${ctx.playerMon.nameCn} 踏借${ctx.field.nameCn}的高低落差纵身跃起，挟着俯冲势能将【${ctx.moveNameCn}】狠狠砸下，气势顺势提速！`
        : `${ctx.playerMon.nameCn} 起跳蓄势时被对手预判落点，重心不稳导致招式力道大打折扣！`,
      reason: `${ok ? '势能爆发：伤害 ×1.22、我方速度+1阶' : '起跳失衡：伤害 ×0.78 且自伤 6% HP'}${seenNote}`,
    };
  }

  if (preset === 'cover_dodge') {
    const base = clamp(Math.round(56 + (ctx.playerMon.stats.spe - ctx.opponentMon.stats.spe) * 0.1), 35, 80);
    const decay = applySeenThroughDecay(base, 'cover_dodge', ctx.usedPatternCounts);
    const ok = roll <= decay.threshold;
    const perfectDodge = ok && decay.penalty === 0 && roll <= Math.round(decay.threshold * 0.32);
    const seenNote = decay.penalty > 0 ? `（对手看穿掩体走位，阈值-${decay.penalty}%）` : '';
    return {
      source: 'local_preset',
      title: '利用地形掩体规避',
      feasible: true,
      isMoveClash: false,
      patternKey: 'cover_dodge',
      repeatCount: decay.repeatCount,
      seenThroughPenalty: decay.penalty,
      threshold: decay.threshold,
      roll,
      succeeded: ok,
      damageMultiplier: ok ? 0.92 : 0.85,
      incomingDamageMultiplier: ok ? 0.65 : 1.15,
      critBonus: false,
      forceDodge: perfectDodge,
      selfRecoilPercent: 0,
      narration: ok
        ? `${ctx.playerMon.nameCn} 敏捷闪入${ctx.field.nameCn}的掩体死角，大幅化解了对手本回合的冲击！`
        : `对手早早封死了掩体路线，${ctx.playerMon.nameCn} 躲闪不及反露破绽！`,
      reason: `${ok ? (perfectDodge ? '完美掩体死角：本回合完全闪避敌方直击！' : '掩体缓冲：受到伤害 ×0.65') : '走位被预判：本回合受到伤害 ×1.15'}${seenNote}`,
    };
  }

  if (preset === 'weakpoint_strike') {
    const decay = applySeenThroughDecay(55, 'weakpoint_strike', ctx.usedPatternCounts);
    const ok = roll <= decay.threshold;
    const seenNote = decay.penalty > 0 ? `（对手护住要害，阈值-${decay.penalty}%）` : '';
    return {
      source: 'local_preset',
      title: '精准瞄准弱点',
      feasible: true,
      isMoveClash: false,
      patternKey: 'weakpoint_strike',
      repeatCount: decay.repeatCount,
      seenThroughPenalty: decay.penalty,
      threshold: decay.threshold,
      roll,
      succeeded: ok,
      damageMultiplier: ok ? 1.28 : 0.75,
      incomingDamageMultiplier: 1.0,
      critBonus: ok,
      forceDodge: false,
      foeBoosts: ok ? { def: -1 } : undefined,
      selfRecoilPercent: 0,
      narration: ok
        ? `${ctx.playerMon.nameCn} 死死盯住对手防御空隙，【${ctx.moveNameCn}】如针尖般精准命中要害并震散架势！`
        : `刻意瞄准细节反而错失了最佳出手时机，【${ctx.moveNameCn}】擦偏了核心部位！`,
      reason: `${ok ? '精准击破要害：伤害 ×1.28（暴击增幅 + 敌方物防-1阶）' : '瞄准偏离：伤害 ×0.75'}${seenNote}`,
    };
  }

  // terrain_disrupt
  const decay = applySeenThroughDecay(68, 'terrain_disrupt', ctx.usedPatternCounts);
  const ok = roll <= decay.threshold;
  const seenNote = decay.penalty > 0 ? `（场地已被反复破坏，阈值-${decay.penalty}%）` : '';
  let nextField: DynamicFieldId | undefined;
  if (ok) {
    if (ctx.moveType === 'Fire') nextField = 'volcanic_crater';
    else if (ctx.moveType === 'Water') nextField = 'lake_river';
    else if (ctx.moveType === 'Electric') nextField = 'power_plant';
    else if (ctx.moveType === 'Ice') nextField = 'ice_rink';
    else if (ctx.moveType === 'Grass') nextField = 'dense_forest';
    else if (ctx.moveType === 'Flying') nextField = 'wind_valley';
    else if (ctx.moveType === 'Ground' || ctx.moveType === 'Rock') nextField = 'scorching_desert';
    else if (ctx.moveType === 'Poison') nextField = 'toxic_swamp';
    else if (ctx.moveType === 'Fairy') nextField = 'flower_meadow';
    else if (ctx.moveType === 'Ghost' || ctx.moveType === 'Dark') nextField = 'haunted_manor';
    else nextField = 'ancient_ruins';
  }
  const nextFieldName = nextField ? DYNAMIC_FIELDS[nextField]?.nameCn : ctx.field.nameCn;
  return {
    source: 'local_preset',
    title: '改造破坏场地',
    feasible: true,
    isMoveClash: false,
    patternKey: 'terrain_disrupt',
    repeatCount: decay.repeatCount,
    seenThroughPenalty: decay.penalty,
    threshold: decay.threshold,
    roll,
    succeeded: ok,
    damageMultiplier: ok ? 1.12 : 0.82,
    incomingDamageMultiplier: 1.0,
    critBonus: false,
    forceDodge: false,
    foeBoosts: ok ? { spe: -1 } : undefined,
    selfRecoilPercent: 0,
    fieldChange: ok ? nextField : undefined,
    narration: ok
      ? `${ctx.playerMon.nameCn} 的【${ctx.moveNameCn}】轰然改写了战场地貌，全场环境转变为【${nextFieldName}】，脚下剧震打乱了对手节奏！`
      : `地形比预想中坚固，${ctx.playerMon.nameCn} 没能撼动场地，招式威力反被分散！`,
    reason: `${ok ? `场地重塑为【${nextFieldName}】、伤害 ×1.12、敌方速度-1阶` : '改造失败：威力分散 ×0.82'}${seenNote}`,
  };
}

/** Local zero-latency keyword evaluator when Judge AI is set to 'disabled' or unreachable */
export function evaluateLocalFreeformFallback(ctx: PhysicsJudgeContext, fallbackReason?: string): PhysicsVerdict {
  const text = (ctx.freeText || '').trim();
  const roll = rollD100();

  if (/对波|迎击|抵消|硬碰|正面碰撞/.test(text)) {
    return evaluateLocalPhysicsPreset({ ...ctx, preset: 'clash' });
  }

  let patternKey = 'free_combo';
  let title = '临场自由战术';
  let baseThreshold = 62;
  let dmgOk = 1.16;
  let incOk = 0.92;
  let selfBoosts: Partial<Record<BattleStatKey, number>> | undefined;
  let foeBoosts: Partial<Record<BattleStatKey, number>> | undefined;
  let fieldChange: DynamicFieldId | undefined;

  if (/冻住|冰封|结冰|减速|困住|缠住|封走位|绊倒|泥潭|陷进/.test(text)) {
    patternKey = 'debuff_speed';
    title = '地形封锁减速';
    baseThreshold = 60;
    dmgOk = 1.08;
    foeBoosts = { spe: -1 };
    if (/冻|冰/.test(text)) fieldChange = 'ice_rink';
  } else if (/破防|砸裂|瓦解|护甲|弱点|空隙|要害/.test(text)) {
    patternKey = 'weakpoint_strike';
    title = '精准破防突袭';
    baseThreshold = 56;
    dmgOk = 1.22;
    foeBoosts = { def: -1 };
  } else if (/躲|闪|掩体|借石头|绕后|藏|遮蔽|翻滚/.test(text)) {
    patternKey = 'cover_dodge';
    title = '地形灵活闪避';
    baseThreshold = 58;
    dmgOk = 0.95;
    incOk = 0.7;
    selfBoosts = { spe: 1 };
  } else if (/起跳|俯冲|冲刺|加速|顺风|借势|旋转/.test(text)) {
    patternKey = 'dive_momentum';
    title = '借势高速突进';
    baseThreshold = 60;
    dmgOk = 1.2;
    selfBoosts = { spe: 1 };
  } else if (/改场地|破坏场地|引爆|卷起|淹没|点燃|冻裂/.test(text)) {
    return evaluateLocalPhysicsPreset({ ...ctx, preset: 'terrain_disrupt' });
  }

  const decay = applySeenThroughDecay(baseThreshold, patternKey, ctx.usedPatternCounts);
  const ok = roll <= decay.threshold;
  const boostNotes = [
    selfBoosts ? `我方${formatBoostsCn(selfBoosts)}` : '',
    foeBoosts ? `敌方${formatBoostsCn(foeBoosts)}` : '',
  ]
    .filter(Boolean)
    .join('，');
  const seenNote = decay.penalty > 0 ? `；对手已看穿重复套路（阈值-${decay.penalty}%）` : '';
  const suffix = fallbackReason ? `（${fallbackReason}）` : '（纯本地轻量裁决）';

  return {
    source: 'local_preset',
    title,
    feasible: true,
    isMoveClash: false,
    patternKey,
    repeatCount: decay.repeatCount,
    seenThroughPenalty: decay.penalty,
    threshold: decay.threshold,
    roll,
    succeeded: ok,
    damageMultiplier: ok ? dmgOk : 0.82,
    incomingDamageMultiplier: ok ? incOk : 1.12,
    critBonus: false,
    forceDodge: false,
    selfBoosts: ok ? selfBoosts : undefined,
    foeBoosts: ok ? foeBoosts : undefined,
    selfRecoilPercent: ok ? 0 : 0.04,
    fieldChange: ok ? fieldChange : undefined,
    narration: ok
      ? `${ctx.playerMon.nameCn} 领会「${text.slice(0, 32)}」的意图，顺势以【${ctx.moveNameCn}】打出了漂亮的临场应变！`
      : `${ctx.playerMon.nameCn} 试图执行「${text.slice(0, 28)}」，却被对手迅速识破并打乱了发力节奏！`,
    reason: `${ok ? `战术奏效：伤害×${dmgOk}${boostNotes ? '，' + boostNotes : ''}` : '战术受挫：伤害×0.82、受击×1.12'}${seenNote}${suffix}`,
  };
}

/** Light AI Physics Judge: compiles arbitrary player freeform anime tactics into clamped quantitative battle mods */
export async function evaluateFreeformPhysicsWithAi(
  ctx: PhysicsJudgeContext,
  judgeAiConfig: AiProviderConfig | null,
): Promise<PhysicsVerdict> {
  const freeText = (ctx.freeText || '').trim();
  if (!judgeAiConfig) {
    return evaluateLocalFreeformFallback(ctx, '对战用小AI未开启，已走本地判定');
  }

  const prevCountsSummary = Object.entries(ctx.usedPatternCounts || {})
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${k}×${n}`)
    .join('、');

  const sysPrompt = [
    '你是《宝可梦RPG》独立回合制引擎的【动画战术/口糊裁决官】。',
    '任务：将玩家输入的自由战斗口糊按宝可梦世界物理常识严格审查并编译为精简 JSON，严禁无脑讨好玩家！',
    '铁律（必须严格遵守）：',
    '1. 【禁止破免疫与改属性】：绝对禁止突破属性免疫或特性免疫（例如绝不允许靠泼水用电系打穿地面系，也不允许改变招式原本的属性）！如果玩家试图强行破免疫或改属性，直接判定 feasible=false 或给极低阈值(10~20)并明确说明规则不允许。',
    '2. 【允许合理的能力阶升降】：若口糊合理地造成封走位、震慑、破架势、借风加速等效果，可输出 selfBoosts / foeBoosts（仅限 atk/def/spa/spd/spe，单次幅度最多 ±1~2 阶，高收益必须配较低 threshold）。',
    '3. 风险与收益严格对等。离谱违反体格/属性/场地常识的口糊（如让卡比兽空中后空翻），必须给极低阈值(10~25)或 feasible=false 并附带失败代价。',
    '4. 若玩家明显意图“用招式正面迎击/对波抵消对手攻击”，设 isMoveClash=true。',
    '5. 必须将本次口糊归类到最贴近的 patternKey（仅限：clash | dive_momentum | cover_dodge | weakpoint_strike | terrain_disrupt | debuff_speed | debuff_defense | offense_boost | combo_trick），程序会自动叠加重复看穿惩罚。',
    '6. 数值严格保守合理：damageMultiplier 在 0.6~1.38；incomingDamageMultiplier 在 0.6~1.35；threshold 在 15~88；selfRecoilPercent 在 0~0.15。',
    '7. 只输出一个合法 JSON 对象，不要任何多余文字或 Markdown 代码块：',
    '{"title":"4~8字战术简称","patternKey":"dive_momentum","feasible":true,"isMoveClash":false,"threshold":62,"onSuccess":{"damageMultiplier":1.18,"incomingDamageMultiplier":0.9,"critBonus":false,"forceDodge":false,"selfBoosts":{"spe":1},"foeBoosts":{},"selfRecoilPercent":0,"fieldChange":"","narration":"1~2句帅气完整的动画演出描写(25~75字，战后会交给剧情AI续写)","reason":"简短量化说明"},"onFail":{"damageMultiplier":0.76,"incomingDamageMultiplier":1.15,"selfRecoilPercent":0.06,"narration":"1句生动的失败受挫演出(20~60字)","reason":"失败代价说明"}}',
    '其中 fieldChange 若改写场地仅限: standard|dense_forest|wind_valley|ice_rink|flooded_cave|volcanic_crater|ancient_ruins|urban_street|rocky_cave|open_ocean|lake_river|scorching_desert|flower_meadow|power_plant|toxic_swamp|haunted_manor 或留空。',
  ].join('\n');

  const userPrompt = [
    `当前场地：${ctx.field.nameCn}（${ctx.field.description}），天气：${ctx.weather}`,
    `我方场上：${ctx.playerMon.nameCn} Lv.${ctx.playerMon.level} [${ctx.playerMon.typesCn.join('/')}] 特性:${ctx.playerMon.abilityCn} 速:${ctx.playerMon.stats.spe} HP:${ctx.playerMon.hp}/${ctx.playerMon.maxHp}`,
    `敌方场上：${ctx.opponentMon.nameCn} Lv.${ctx.opponentMon.level} [${ctx.opponentMon.typesCn.join('/')}] 特性:${ctx.opponentMon.abilityCn} 速:${ctx.opponentMon.stats.spe} HP:${ctx.opponentMon.hp}/${ctx.opponentMon.maxHp}`,
    `我方本回合选用招式：${ctx.moveNameCn}（${TYPE_CN[ctx.moveType] || ctx.moveType}，威力 ${ctx.movePower}）`,
    prevCountsSummary ? `本场我方已使用过的口糊套路统计：${prevCountsSummary}` : '本场首次使用口糊战术',
    `玩家自由战术/口糊指令：「${freeText}」`,
  ].join('\n');

  const roll = rollD100();

  try {
    const res = await generateWithAi(
      {
        ...judgeAiConfig,
        stream: false,
        maxTokens: 1024,
        temperature: 0.3,
        reasoningEffort: 'none',
        thinkingBudget: 0,
      },
      [
        { role: 'system', content: sysPrompt },
        { role: 'user', content: userPrompt },
      ],
    );

    const raw = (res.text || '').trim();
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('裁判未返回有效 JSON');
    const parsed = JSON.parse(jsonMatch[0]);

    const feasible = parsed.feasible !== false;
    const isMoveClash = Boolean(parsed.isMoveClash);
    const patternKey = String(parsed.patternKey || (isMoveClash ? 'clash' : 'combo_trick'))
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '') || 'combo_trick';
    const rawThreshold = feasible ? clamp(Math.round(Number(parsed.threshold) || 60), 10, 88) : 5;
    const decay = feasible
      ? applySeenThroughDecay(rawThreshold, patternKey, ctx.usedPatternCounts, isMoveClash)
      : { threshold: 5, repeatCount: (ctx.usedPatternCounts?.[patternKey] || 0) + 1, penalty: 0 };

    const succeeded = isMoveClash ? true : feasible && roll <= decay.threshold;
    const branch = succeeded ? (parsed.onSuccess || {}) : (parsed.onFail || {});

    const fieldCandidate = typeof branch.fieldChange === 'string' && DYNAMIC_FIELDS[branch.fieldChange]
      ? (branch.fieldChange as DynamicFieldId)
      : undefined;
    const selfBoosts = succeeded ? sanitizeBoosts(branch.selfBoosts, -2, 2, 2) : undefined;
    const foeBoosts = succeeded ? sanitizeBoosts(branch.foeBoosts, -2, 1, 2) : undefined;
    const seenNote = decay.penalty > 0 ? `（对手看穿重复套路，第${decay.repeatCount}次阈值-${decay.penalty}%）` : '';

    return {
      source: 'ai_judge',
      title: String(parsed.title || '动画物理交互').slice(0, 16),
      feasible,
      isMoveClash,
      patternKey,
      repeatCount: decay.repeatCount,
      seenThroughPenalty: decay.penalty,
      threshold: decay.threshold,
      roll,
      succeeded,
      damageMultiplier: clamp(Number(branch.damageMultiplier ?? (succeeded ? 1.15 : 0.78)), 0.6, 1.38),
      incomingDamageMultiplier: clamp(Number(branch.incomingDamageMultiplier ?? (succeeded ? 0.9 : 1.15)), 0.6, 1.35),
      critBonus: succeeded && Boolean(branch.critBonus),
      forceDodge: succeeded && decay.penalty === 0 && Boolean(branch.forceDodge) && roll <= Math.max(12, Math.round(decay.threshold * 0.38)),
      selfBoosts,
      foeBoosts,
      selfRecoilPercent: clamp(Number(branch.selfRecoilPercent ?? (succeeded ? 0 : 0.05)), 0, 0.15),
      fieldChange: succeeded ? fieldCandidate : undefined,
      narration: String(branch.narration || (succeeded ? '战术构想巧妙奏效！' : '战术执行出现偏差！')),
      reason: `${String(branch.reason || (succeeded ? 'AI 裁判判定战术成立' : 'AI 裁判判定执行失误'))}${seenNote}`,
    };
  } catch (err: any) {
    return evaluateLocalFreeformFallback(ctx, `裁判兜底：${err?.message?.slice(0, 36) || '连接异常'}`);
  }
}

interface TierTacticBudget {
  count: number;
  maxDmgMult: number;
  allowBoosts: boolean;
  maxUsesEach: number;
}

function getEnemyTacticBudgetByTier(difficulty: BattleAiDifficulty): TierTacticBudget {
  switch (difficulty) {
    case 'wild':
      return { count: 0, maxDmgMult: 1.0, allowBoosts: false, maxUsesEach: 0 };
    case 'wild_elite':
      return { count: 2, maxDmgMult: 1.14, allowBoosts: true, maxUsesEach: 1 };
    case 'casual':
      return { count: 1, maxDmgMult: 1.06, allowBoosts: false, maxUsesEach: 1 };
    case 'regular':
      return { count: 1, maxDmgMult: 1.09, allowBoosts: false, maxUsesEach: 1 };
    case 'villain_grunt':
      return { count: 1, maxDmgMult: 1.11, allowBoosts: false, maxUsesEach: 1 };
    case 'villain_elite_grunt':
    case 'tactical':
      return { count: 2, maxDmgMult: 1.13, allowBoosts: true, maxUsesEach: 1 };
    case 'gym':
      return { count: 2, maxDmgMult: 1.16, allowBoosts: true, maxUsesEach: 2 };
    case 'villain_admin':
    case 'rival':
      return { count: 3, maxDmgMult: 1.18, allowBoosts: true, maxUsesEach: 2 };
    case 'e4':
      return { count: 3, maxDmgMult: 1.2, allowBoosts: true, maxUsesEach: 2 };
    case 'champion':
      return { count: 4, maxDmgMult: 1.24, allowBoosts: true, maxUsesEach: 2 };
    default:
      return { count: 1, maxDmgMult: 1.1, allowBoosts: false, maxUsesEach: 1 };
  }
}

/** Local deterministic fallback signature tactics scaled by opponent tier & battle field */
export function buildLocalEnemyTactics(
  opponentName: string,
  opponentTitle: string,
  field: DynamicFieldSpec,
  difficulty: BattleAiDifficulty,
): EnemyTacticMove[] {
  const budget = getEnemyTacticBudgetByTier(difficulty);
  if (budget.count <= 0) return [];

  const pool: Omit<EnemyTacticMove, 'id' | 'maxUses' | 'usedCount'>[] = [
    {
      name: `${field.nameCn}·地形借势`,
      triggerHint: '占据主动时借场地地形放大攻势',
      narration: `${opponentName}精准利用${field.nameCn}的地形落差指挥搭档压上，攻势陡增！`,
      dmgMult: Math.min(budget.maxDmgMult, 1.14),
      selfBoosts: budget.allowBoosts ? { spe: 1 } : undefined,
    },
    {
      name: `${opponentTitle || opponentName}·节奏压迫`,
      triggerHint: '稳住防线并打乱对手出手步调',
      narration: `${opponentName}以老道的临场指挥封锁退路，逼得我方宝可梦露出了防守空档！`,
      dmgMult: Math.min(budget.maxDmgMult, 1.16),
      foeBoosts: budget.allowBoosts ? { def: -1 } : undefined,
    },
    {
      name: '双线牵制急袭',
      triggerHint: '抓住对手换气间隙高速反攻',
      narration: `${opponentName}轻喝一声，搭档骤然变换步法贴地突进，令招式衔接得密不透风！`,
      dmgMult: Math.min(budget.maxDmgMult, 1.2),
      selfBoosts: budget.allowBoosts ? { atk: 1 } : undefined,
    },
    {
      name: '王牌威压收网',
      triggerHint: '中后期决胜阶段全面拉高战局压迫力',
      narration: `${opponentName}目光沉凝，借助全场气势波动与${field.nameCn}共鸣，倾力压制我方节奏！`,
      dmgMult: budget.maxDmgMult,
      foeBoosts: budget.allowBoosts ? { spe: -1 } : undefined,
    },
  ];

  return pool.slice(0, budget.count).map((t, idx) => ({
    ...t,
    id: `etac_local_${idx + 1}`,
    maxUses: budget.maxUsesEach,
    usedCount: 0,
  }));
}

/**
 * Pre-battle LLM generator for opponent signature tactical maneuvers (called ONCE on battle start).
 * Scales tactic count, damage multiplier cap, and stat boosts strictly by opponent tier!
 */
export async function generateEnemyBattleTacticsWithAi(
  params: {
    opponentName: string;
    opponentTitle: string;
    opponentTactic: string;
    teamSummary: string;
    field: DynamicFieldSpec;
    difficulty: BattleAiDifficulty;
  },
  judgeAiConfig: AiProviderConfig | null,
): Promise<EnemyTacticMove[]> {
  const budget = getEnemyTacticBudgetByTier(params.difficulty);
  if (budget.count <= 0) return [];
  if (!judgeAiConfig) {
    return buildLocalEnemyTactics(params.opponentName, params.opponentTitle, params.field, params.difficulty);
  }

  const sysPrompt = [
    '你是《宝可梦RPG》回合制战斗引擎的【对手招牌战术生成器】。',
    `请根据对手身份、队伍与场地，一次性生成恰好 ${budget.count} 条符合该角色人设与强度的战斗物理/战术套路 JSON 数组。`,
    '严格约束：',
    `1. 数量必须为 ${budget.count} 条；每条 dmgMult 严格在 1.05 ~ ${budget.maxDmgMult} 之间；严禁破属性免疫或改招式属性。`,
    budget.allowBoosts
      ? '2. 可选附带轻量能力阶 selfBoosts / foeBoosts（仅限 atk/def/spa/spd/spe，每条总阶数绝对值 ≤ 1，如 {"spe":1} 或 {"def":-1}，也可留空 {}）。'
      : '2. 该对手强度较低，selfBoosts 和 foeBoosts 必须都留空 {}。',
    '3. narration 写 1 句帅气贴合该角色性格与场地的战场演出台词（20~55字），不要替我方决定伤害数值。',
    '4. 只输出纯 JSON 数组，不要任何多余文字或 Markdown 代码块：',
    '[{"name":"4~8字套路名","triggerHint":"触发时机简述","narration":"角色指挥与地形互动演出","dmgMult":1.15,"selfBoosts":{"spe":1},"foeBoosts":{}}]',
  ].join('\n');

  const userPrompt = [
    `对手：${params.opponentTitle ? `${params.opponentTitle} ` : ''}${params.opponentName}（风格：${params.opponentTactic || '综合战术'}，强度档：${params.difficulty}）`,
    `对手阵容：${params.teamSummary}`,
    `对战场地：${params.field.nameCn}（${params.field.description}）`,
  ].join('\n');

  try {
    const aiPromise = generateWithAi(
      {
        ...judgeAiConfig,
        stream: false,
        maxTokens: 900,
        temperature: 0.55,
        reasoningEffort: 'none',
        thinkingBudget: 0,
      },
      [
        { role: 'system', content: sysPrompt },
        { role: 'user', content: userPrompt },
      ],
    );
    const timeoutPromise = new Promise<never>((_, rej) =>
      setTimeout(() => rej(new Error('敌方套路生成超时(8s)')), 8000),
    );
    const res = await Promise.race([aiPromise, timeoutPromise]);
    const raw = (res.text || '').trim();
    const arrMatch = raw.match(/\[[\s\S]*\]/);
    if (!arrMatch) throw new Error('未返回有效 JSON 数组');
    const arr = JSON.parse(arrMatch[0]);
    if (!Array.isArray(arr) || arr.length === 0) throw new Error('套路数组为空');

    const cleaned: EnemyTacticMove[] = arr.slice(0, budget.count).map((item: any, idx: number) => ({
      id: `etac_ai_${idx + 1}`,
      name: String(item?.name || `招牌战术${idx + 1}`).slice(0, 16),
      triggerHint: String(item?.triggerHint || '抓住战机发动').slice(0, 36),
      narration: String(item?.narration || `${params.opponentName}借${params.field.nameCn}地势发动压制！`).slice(0, 90),
      dmgMult: clamp(Number(item?.dmgMult) || Math.min(1.12, budget.maxDmgMult), 1.05, budget.maxDmgMult),
      selfBoosts: budget.allowBoosts ? sanitizeBoosts(item?.selfBoosts, 1, 1, 1) : undefined,
      foeBoosts: budget.allowBoosts ? sanitizeBoosts(item?.foeBoosts, -1, -1, 1) : undefined,
      maxUses: budget.maxUsesEach,
      usedCount: 0,
    }));
    return cleaned.length > 0
      ? cleaned
      : buildLocalEnemyTactics(params.opponentName, params.opponentTitle, params.field, params.difficulty);
  } catch {
    return buildLocalEnemyTactics(params.opponentName, params.opponentTitle, params.field, params.difficulty);
  }
}

/** Pick an available pre-battle enemy tactic during an opponent attacking turn */
export function pickEnemyTacticForTurn(
  tactics: EnemyTacticMove[],
  difficulty: BattleAiDifficulty,
): EnemyTacticMove | null {
  const avail = tactics.filter(t => t.usedCount < t.maxUses);
  if (avail.length === 0) return null;
  const triggerChance =
    difficulty === 'champion' ? 0.52 : difficulty === 'e4' ? 0.45 : difficulty === 'gym' ? 0.38 : difficulty === 'tactical' ? 0.3 : 0.2;
  if (Math.random() > triggerChance) return null;
  const chosen = avail[Math.floor(Math.random() * avail.length)];
  chosen.usedCount++;
  return chosen;
}
