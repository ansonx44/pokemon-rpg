import type { BattleAiDifficulty, BattleAiEngineInfo } from '../../shared/types';
import { BATTLE_AI_DIFFICULTY_ORDER } from '../../shared/constants';
import {
  decideModdedOpponentAction,
  pickBestForceSwitchSlot,
  pickOpponentSoloTurnMove,
  type AiDecisionResult,
  type BattleAiContext,
} from './battle-ai';

/**
 * Pluggable Battle AI Strategy Interface.
 * Future neural networks (ONNX / Metamon / Chronoquazicalar), MCTS Rust bridges,
 * or custom tactical scripts only need to implement this interface and register via
 * `battleAiRegistry.register(engine)`.
 */
export interface BattleAiEngine {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly kind: BattleAiEngineInfo['kind'];
  readonly description: string;
  readonly supportsDifficulties: BattleAiDifficulty[];
  readonly isAvailable: boolean;
  decideAction(ctx: BattleAiContext): AiDecisionResult;
  pickForceSwitch(ctx: BattleAiContext): number | null;
  pickSoloTurnMove(ctx: BattleAiContext): string;
}

const BuiltinFairTacticalEngine: BattleAiEngine = {
  id: 'builtin_tactical_v2',
  name: '内置 6 档公平暗牌战术引擎',
  version: '2.1.0',
  kind: 'builtin',
  description: '精确攻防伤害计算 + 特性免疫/变化技评估 + 2 层 Expectiminimax 对抗推演，严格零读指令与暗牌信息记忆。',
  supportsDifficulties: [...BATTLE_AI_DIFFICULTY_ORDER],
  isAvailable: true,
  decideAction: ctx => decideModdedOpponentAction(ctx),
  pickForceSwitch: ctx => pickBestForceSwitchSlot(ctx),
  pickSoloTurnMove: ctx => pickOpponentSoloTurnMove(ctx),
};

/**
 * Reserved adapter slot for future ONNX neural policy/value networks or external Python/Showdown engines.
 * Gracefully falls back to the built-in engine if selected before external weights are installed.
 */
const ReservedNeuralAdapterStub: BattleAiEngine = {
  id: 'reserved_neural_onnx',
  name: '神经网络 / ONNX 策略引擎（预留插槽）',
  version: '0.0.0-reserved',
  kind: 'neural_onnx',
  description: '预留给未来 ONNX 轻量战术网络或外部 Metamon / Chronoquazicalar 模型的标准可拔插接口（未加载权重时自动回退至内置引擎）。',
  supportsDifficulties: ['tactical', 'gym', 'e4', 'champion'],
  isAvailable: false,
  decideAction: ctx => BuiltinFairTacticalEngine.decideAction(ctx),
  pickForceSwitch: ctx => BuiltinFairTacticalEngine.pickForceSwitch(ctx),
  pickSoloTurnMove: ctx => BuiltinFairTacticalEngine.pickSoloTurnMove(ctx),
};

class BattleAiRegistry {
  private engines = new Map<string, BattleAiEngine>();
  private defaultEngineId = BuiltinFairTacticalEngine.id;

  constructor() {
    this.register(BuiltinFairTacticalEngine);
    this.register(ReservedNeuralAdapterStub);
  }

  register(engine: BattleAiEngine): void {
    this.engines.set(engine.id, engine);
  }

  unregister(engineId: string): boolean {
    if (engineId === this.defaultEngineId) return false;
    return this.engines.delete(engineId);
  }

  setDefault(engineId: string): boolean {
    const found = this.engines.get(engineId);
    if (!found || !found.isAvailable) return false;
    this.defaultEngineId = engineId;
    return true;
  }

  resolve(engineId?: string | null): BattleAiEngine {
    if (engineId) {
      const candidate = this.engines.get(engineId);
      if (candidate && candidate.isAvailable) return candidate;
    }
    return this.engines.get(this.defaultEngineId) || BuiltinFairTacticalEngine;
  }

  listInfo(): BattleAiEngineInfo[] {
    return Array.from(this.engines.values()).map(e => ({
      id: e.id,
      name: e.name,
      version: e.version,
      kind: e.kind,
      description: e.description,
      supportsDifficulties: e.supportsDifficulties,
      isAvailable: e.isAvailable,
      isDefault: e.id === this.defaultEngineId,
    }));
  }
}

export const battleAiRegistry = new BattleAiRegistry();
