import crypto from 'node:crypto';
import { DEFAULT_SUMMARY_AI_CONFIG } from '../../shared/constants';
import type {
  AiProviderConfig,
  GameSave,
  StoryChapterSummary,
  ParsedStoryMessage,
} from '../../shared/types';
import { generateWithAi, type ChatMessage } from '../ai/providers';
import { store } from '../data/store';

export interface AssistantTurnRecord {
  turn: number;
  msg: ParsedStoryMessage;
  userInput: string;
}

export interface StorySummaryStatus {
  totalAssistantTurns: number;
  summaryWindowTurns: number;
  batchTurns: number;
  coveredUntilTurn: number;
  olderTurnsCount: number;
  uncoveredOlderCount: number;
  uncoveredTotalCount: number;
  shouldAutoTrigger: boolean;
  isSummarizing: boolean;
  mode: string;
  effectiveModel: string | null;
}

const activeSummaryJobs = new Set<string>();

export function collectAssistantTurnRecords(messages: ParsedStoryMessage[]): AssistantTurnRecord[] {
  const records: AssistantTurnRecord[] = [];
  let turn = 0;
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    if (m.role !== 'assistant') continue;
    turn += 1;
    let userInput = '';
    for (let j = i - 1; j >= 0; j--) {
      if (messages[j].role === 'user') {
        userInput = (messages[j].rawText || messages[j].prose || '').trim();
        break;
      }
      if (messages[j].role === 'assistant') break;
    }
    records.push({ turn, msg: m, userInput });
  }
  return records;
}

/**
 * Determine the highest 1-based assistant turn index already rolled up into `save.storyChapters`.
 * Prefers exact `coveredUntilMsgId` match so minor message edits never shift alignment.
 */
export function resolveLastCoveredAssistantTurn(
  records: AssistantTurnRecord[],
  chapters?: StoryChapterSummary[],
): number {
  if (!Array.isArray(chapters) || chapters.length === 0 || records.length === 0) return 0;
  const turnByMsgId = new Map<string, number>();
  for (const r of records) {
    turnByMsgId.set(r.msg.id, r.turn);
  }
  let maxTurn = 0;
  for (const ch of chapters) {
    const byId = ch.coveredUntilMsgId ? turnByMsgId.get(ch.coveredUntilMsgId) : undefined;
    if (typeof byId === 'number' && byId > maxTurn) {
      maxTurn = byId;
    } else if (!ch.coveredUntilMsgId && typeof ch.toTurn === 'number' && ch.toTurn <= records.length) {
      maxTurn = Math.max(maxTurn, ch.toTurn);
    } else if (
      ch.coveredUntilMsgId &&
      byId === undefined &&
      typeof ch.toTurn === 'number' &&
      ch.toTurn <= records.length
    ) {
      // Fallback for imported/edited saves whose message IDs were regenerated
      maxTurn = Math.max(maxTurn, ch.toTurn);
    }
  }
  return Math.min(maxTurn, records.length);
}

/**
 * Prune any chapter summaries whose covered range lies beyond a rolled-back/deleted message history.
 */
export function pruneOrphanedStoryChapters(
  chapters: StoryChapterSummary[] | undefined,
  nextMessages: ParsedStoryMessage[],
): StoryChapterSummary[] | undefined {
  if (!Array.isArray(chapters) || chapters.length === 0) return chapters;
  const records = collectAssistantTurnRecords(nextMessages);
  if (records.length === 0) return [];
  const validMsgIds = new Set(records.map(r => r.msg.id));
  return chapters.filter(ch => {
    if (ch.coveredUntilMsgId && validMsgIds.has(ch.coveredUntilMsgId)) return true;
    return ch.toTurn <= records.length && !ch.coveredUntilMsgId;
  });
}

export function getUncoveredSummaryStatus(
  save: GameSave,
  summaryWindowTurns = 10,
  batchTurnsOverride?: number,
): StorySummaryStatus {
  const cfg = store.getConfig();
  const sumCfg = cfg.summaryAi || DEFAULT_SUMMARY_AI_CONFIG;
  const batchTurns = Math.max(
    5,
    Math.min(60, Math.round(batchTurnsOverride ?? sumCfg.batchTurns ?? DEFAULT_SUMMARY_AI_CONFIG.batchTurns)),
  );
  const safeWindow = Math.max(4, summaryWindowTurns || 10);
  const records = collectAssistantTurnRecords(save.messages || []);
  const olderCutoff = Math.max(0, records.length - safeWindow);
  const olderRecords = records.slice(0, olderCutoff);
  const coveredUntilTurn = resolveLastCoveredAssistantTurn(records, save.storyChapters);
  const uncoveredOlder = olderRecords.filter(r => r.turn > coveredUntilTurn);
  const uncoveredAll = records.filter(r => r.turn > coveredUntilTurn);
  const effAi = store.getEffectiveSummaryAiConfig();

  return {
    totalAssistantTurns: records.length,
    summaryWindowTurns: safeWindow,
    batchTurns,
    coveredUntilTurn,
    olderTurnsCount: olderRecords.length,
    uncoveredOlderCount: uncoveredOlder.length,
    uncoveredTotalCount: uncoveredAll.length,
    shouldAutoTrigger: sumCfg.mode !== 'disabled' && Boolean(effAi) && uncoveredOlder.length >= batchTurns,
    isSummarizing: activeSummaryJobs.has(save.id),
    mode: sumCfg.mode,
    effectiveModel: effAi ? `${effAi.provider}/${effAi.model}` : null,
  };
}

function parseSummaryResponse(rawText: string, fromTurn: number, toTurn: number): { title: string; content: string } {
  const cleaned = String(rawText || '')
    .replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '')
    .trim();

  // 1. Try JSON block / direct JSON
  const jsonFenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const jsonCandidates = [jsonFenceMatch?.[1], cleaned];
  for (const cand of jsonCandidates) {
    if (!cand) continue;
    const braceStart = cand.indexOf('{');
    const braceEnd = cand.lastIndexOf('}');
    if (braceStart >= 0 && braceEnd > braceStart) {
      try {
        const parsed = JSON.parse(cand.slice(braceStart, braceEnd + 1));
        const title = String(parsed.title || parsed.chapterTitle || '').trim();
        const content = Array.isArray(parsed.content)
          ? parsed.content.map((x: unknown) => String(x)).join('\n')
          : String(parsed.content || parsed.summary || '').trim();
        if (content.length >= 30) {
          return {
            title: title || `第 ${fromTurn}~${toTurn} 幕冒险纪事`,
            content,
          };
        }
      } catch {
        // continue to XML / line parser
      }
    }
  }

  // 2. Try <title>...</title> + <content>...</content>
  const xmlTitle = cleaned.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.trim();
  const xmlContent = cleaned.match(/<(?:content|summary)>([\s\S]*?)<\/(?:content|summary)>/i)?.[1]?.trim();
  if (xmlContent && xmlContent.length >= 30) {
    return {
      title: xmlTitle || `第 ${fromTurn}~${toTurn} 幕冒险纪事`,
      content: xmlContent,
    };
  }

  // 3. Fallback Markdown / plain text extraction
  const lines = cleaned.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  let title = `第 ${fromTurn}~${toTurn} 幕冒险纪事`;
  let bodyLines = lines;
  if (lines.length >= 2 && lines[0].length <= 36) {
    const firstClean = lines[0].replace(/^(?:[#*\s]+|标题[:：]\s*|章节标题[:：]\s*)/, '').trim();
    if (firstClean && !firstClean.startsWith('【足迹')) {
      title = firstClean;
      bodyLines = lines.slice(1);
    }
  }
  return {
    title,
    content: bodyLines.join('\n').trim() || cleaned.slice(0, 1200),
  };
}

/**
 * Invoke the configured Sub-LLM to summarize the next batch of uncovered story turns into a chapter chronicle.
 */
export async function generateNextStoryChapterSummary(
  save: GameSave,
  aiCfg: AiProviderConfig,
  opts?: {
    summaryWindowTurns?: number;
    batchTurns?: number;
    /** Allow manual trigger to summarize uncovered turns even if still inside the 10-turn raw window */
    includeRecentWindow?: boolean;
  },
): Promise<StoryChapterSummary | null> {
  const safeWindow = Math.max(4, opts?.summaryWindowTurns || 10);
  const batchTurns = Math.max(3, Math.min(60, opts?.batchTurns || DEFAULT_SUMMARY_AI_CONFIG.batchTurns));
  const records = collectAssistantTurnRecords(save.messages || []);
  const coveredUntilTurn = resolveLastCoveredAssistantTurn(records, save.storyChapters);
  const olderCutoff = Math.max(0, records.length - safeWindow);
  const olderUncovered = records.slice(0, olderCutoff).filter(r => r.turn > coveredUntilTurn);

  let targetBatch = olderUncovered.slice(0, batchTurns);
  if (targetBatch.length === 0 && opts?.includeRecentWindow) {
    const allUncovered = records.filter(r => r.turn > coveredUntilTurn);
    // Keep at least the latest 2 turns in raw window when total turns > 4; otherwise summarize all uncovered
    const manualPool =
      allUncovered.length > 4 ? allUncovered.slice(0, allUncovered.length - 2) : allUncovered;
    targetBatch = manualPool.slice(0, batchTurns);
  }

  if (targetBatch.length === 0) return null;

  const fromTurn = targetBatch[0].turn;
  const toTurn = targetBatch[targetBatch.length - 1].turn;
  const lastRecord = targetBatch[targetBatch.length - 1];
  const prevChapter =
    Array.isArray(save.storyChapters) && save.storyChapters.length > 0
      ? save.storyChapters[save.storyChapters.length - 1]
      : null;

  const turnLogsText = targetBatch
    .map(r => {
      const pg = (r.msg.progressSummary || '').trim();
      const ce = (r.msg.currentEvent || '').trim();
      const proseSnippet = (r.msg.prose || '').replace(/\s+/g, ' ').trim().slice(0, 340);
      const actionLine = r.userInput ? `玩家行动：${r.userInput.slice(0, 180)}\n` : '';
      const eventLine = ce ? `主支线状态：${ce.replace(/\s+/g, ' ').slice(0, 220)}\n` : '';
      const noteLine = pg ? `冒险笔记：${pg}` : `剧情摘录：${proseSnippet}`;
      return `--- 第 ${r.turn} 幕 ---\n${actionLine}${eventLine}${noteLine}`;
    })
    .join('\n\n');

  const prevContext = prevChapter
    ? `【上一章编年史参考（第 ${prevChapter.fromTurn}~${prevChapter.toTurn} 幕 · ${prevChapter.title}）】：\n${prevChapter.content.slice(0, 400)}\n\n`
    : '';

  const trainerName = save.state?.trainer?.name || '主角';
  const messages: ChatMessage[] = [
    {
      role: 'system',
      content: `你是宝可梦 RPG 冒险档案库的专职编年史史官。你的唯一任务是将一批已滑出近期原文窗口的连续《冒险笔记》与场记，提炼为高信息密度、零水分、100%忠于事实的【章节大总结】，供后续主剧情 AI 长期检索记忆、杜绝长线吃书与失忆。

严格遵守以下纪实铁律：
1. 严禁脑补未发生的剧情，严禁使用空洞抒情套话，绝不回避任何亲密或关键冲突事实；必须保留具体时间推进刻度、主支线编号与起止结果、具体人名与宝可梦名（含昵称/进化/新学招式）、地点名、关键道具/徽章/金钱以及人物认知信息差。
2. 总字数控制在 360 ~ 720 字之间，按以下四个固定小标题分段撰写 content：
【事件及时间线】严格按时间刻度顺序列出本阶段的主线编号/名称与下属支线事件起止、走过的具体地点、对战/试炼胜负结果。
【阵容与物资】记录主角（${trainerName}）在本阶段新收服、进化、特训领悟招式或状态大变的宝可梦，以及获得/消耗的关键道具、徽章、气场。若无变动写“本阶段阵容与核心道具无重大变更”。
【成长与羁绊】记录各登场重要角色与核心伙伴在本阶段的性格变化、关系/亲密突破、共同经历、许下的承诺、交换的联系方式或重要认知信息差。
【伏笔与待办】记录尚未完结的主支线编号与委托、悬念线索与本阶段结束时队伍正准备前往的下一目标。
3. 仅输出合法 JSON 对象（不要输出多余寒暄），格式严格如下：
{"title":"8至18字概括本章核心事件的章节标题","content":"【事件及时间线】...\\n【阵容与物资】...\\n【成长与羁绊】...\\n【伏笔与待办】..."}`,
    },
    {
      role: 'user',
      content: `${prevContext}请将以下【第 ${fromTurn} 幕 ～ 第 ${toTurn} 幕】（共 ${targetBatch.length} 幕）的冒险记录归档为新的一章编年史 JSON：\n\n${turnLogsText}`,
    },
  ];

  const useStream = Boolean(aiCfg.stream);
  const result = await generateWithAi(
    {
      ...aiCfg,
      stream: useStream,
      temperature: 0.35,
      maxTokens: Math.max(2048, Math.min(65536, aiCfg.maxTokens || 8192)),
    },
    messages,
    useStream ? { onText: () => {} } : undefined,
  );

  const parsed = parseSummaryResponse(result.text, fromTurn, toTurn);
  return {
    id: `chap_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    chapterIndex: (save.storyChapters?.length || 0) + 1,
    fromTurn,
    toTurn,
    coveredUntilMsgId: lastRecord.msg.id,
    title: parsed.title,
    content: parsed.content,
    createdAt: new Date().toISOString(),
    modelUsed: `${aiCfg.provider}/${aiCfg.model}`,
  };
}

/**
 * Fire-and-forget background check triggered after every story turn.
 * Automatically rolls up uncovered older turns whenever `uncoveredOlderCount >= batchTurns`.
 */
export async function triggerBackgroundGrandSummaryIfNeeded(
  saveId: string,
  summaryWindowTurns = 10,
): Promise<void> {
  if (!saveId || activeSummaryJobs.has(saveId)) return;
  const save = store.getSave(saveId);
  if (!save) return;

  const cfg = store.getConfig();
  const sumCfg = cfg.summaryAi || DEFAULT_SUMMARY_AI_CONFIG;
  if (sumCfg.mode === 'disabled') return;

  const subAi = store.getEffectiveSummaryAiConfig();
  if (!subAi) return;

  const status = getUncoveredSummaryStatus(save, summaryWindowTurns, sumCfg.batchTurns);
  if (!status.shouldAutoTrigger) return;

  activeSummaryJobs.add(saveId);
  try {
    // At most 2 consecutive catch-up batches per turn so long imported saves catch up smoothly without hammering API
    for (let step = 0; step < 2; step++) {
      const currentSave = store.getSave(saveId);
      if (!currentSave) break;
      const curStatus = getUncoveredSummaryStatus(currentSave, summaryWindowTurns, sumCfg.batchTurns);
      if (!curStatus.shouldAutoTrigger) break;

      console.log(
        `[GrandSummary] Auto-summarizing save=${saveId} (${curStatus.uncoveredOlderCount} uncovered older turns >= threshold ${curStatus.batchTurns}) via ${subAi.provider}/${subAi.model}...`,
      );
      const chapter = await generateNextStoryChapterSummary(currentSave, subAi, {
        summaryWindowTurns,
        batchTurns: sumCfg.batchTurns,
      });
      if (!chapter) break;

      // Re-read fresh save from disk before committing so concurrent battle/bag/move edits are never clobbered
      const freshSave = store.getSave(saveId);
      if (!freshSave) break;
      const stillHasTargetMsg = freshSave.messages.some(m => m.id === chapter.coveredUntilMsgId);
      if (!stillHasTargetMsg) {
        console.warn(`[GrandSummary] Aborted commit for save=${saveId}: covered message floor was rolled back.`);
        break;
      }
      const existingChapters = Array.isArray(freshSave.storyChapters) ? [...freshSave.storyChapters] : [];
      if (existingChapters.some(c => c.coveredUntilMsgId === chapter.coveredUntilMsgId)) break;

      chapter.chapterIndex = existingChapters.length + 1;
      freshSave.storyChapters = [...existingChapters, chapter];
      store.writeSave(freshSave, { preserveUpdatedAt: true });
      console.log(
        `[GrandSummary] Committed Chapter #${chapter.chapterIndex} (Turns ${chapter.fromTurn}~${chapter.toTurn}: "${chapter.title}") for save=${saveId}.`,
      );
    }
  } catch (err: any) {
    console.warn(`[GrandSummary] Background auto-summary failed for save=${saveId}:`, err?.message || err);
  } finally {
    activeSummaryJobs.delete(saveId);
  }
}
