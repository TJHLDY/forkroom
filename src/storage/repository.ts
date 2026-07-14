import {
  PHASES,
  type Branch,
  type DecisionCase,
  type DecisionReceipt,
  type EvidenceProbe,
  type PersistedAppData,
} from "../domain/types";
import { createEmptyData } from "../domain/decisionMachine";

export const STORAGE_KEY = "forkroom.state.v1";

export type LoadResult =
  | { kind: "ok"; data: PersistedAppData }
  | { kind: "recovery"; reason: string; raw: string };

const object = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === "string";
const optionalText = (value: unknown) => value === undefined || text(value);
const oneOf = <T extends string>(value: unknown, choices: readonly T[]): value is T =>
  text(value) && choices.includes(value as T);

const REVERSIBILITY = ["", "easy", "costly", "one-way"] as const;
const PROBE_METHODS = ["action", "observation"] as const;
const PROBE_STATUSES = ["planned", "running", "recorded"] as const;
const PROBE_SHIFTS = ["toward", "away", "unchanged"] as const;
const RECEIPT_OUTCOMES = ["commit", "defer", "reject-all"] as const;

const validBranch = (value: unknown): value is Branch =>
  object(value) &&
  ["id", "title", "gain", "cost", "failureStory", "earlySignal"].every((key) => text(value[key])) &&
  oneOf(value.reversibility, REVERSIBILITY);

const validProbe = (value: unknown): value is EvidenceProbe =>
  object(value) &&
  ["assumption", "action", "supportsIf", "rejectsIf", "budget", "stopCondition"].every((key) => text(value[key])) &&
  oneOf(value.method, PROBE_METHODS) &&
  oneOf(value.status, PROBE_STATUSES) &&
  optionalText(value.dueAt) &&
  optionalText(value.result) &&
  (value.shift === undefined || oneOf(value.shift, PROBE_SHIFTS));

const validCase = (value: unknown): value is DecisionCase =>
  object(value) &&
  ["id", "question", "whyNow", "createdAt", "updatedAt"].every((key) => text(value[key])) &&
  oneOf(value.phase, PHASES) &&
  Number.isInteger(value.unlockedPhaseIndex) &&
  (value.unlockedPhaseIndex as number) >= 0 &&
  (value.unlockedPhaseIndex as number) < PHASES.length &&
  PHASES.indexOf(value.phase) <= (value.unlockedPhaseIndex as number) &&
  optionalText(value.deadline) &&
  Array.isArray(value.constraints) &&
  value.constraints.every(text) &&
  Array.isArray(value.branches) &&
  value.branches.every(validBranch) &&
  (value.probe === undefined || validProbe(value.probe));

const validReceipt = (value: unknown): value is DecisionReceipt =>
  object(value) &&
  ["id", "sourceCaseId", "question", "whyNow", "rationale", "acceptedCost", "changeTrigger", "sealedAt"].every(
    (key) => text(value[key]),
  ) &&
  oneOf(value.outcome, RECEIPT_OUTCOMES) &&
  optionalText(value.deadline) &&
  optionalText(value.chosenBranchId) &&
  optionalText(value.chosenBranchTitle) &&
  optionalText(value.reviewAt) &&
  Array.isArray(value.constraints) &&
  value.constraints.every(text) &&
  Array.isArray(value.branches) &&
  value.branches.every(validBranch) &&
  validProbe(value.probe);

const validData = (value: unknown): value is PersistedAppData =>
  object(value) &&
  value.schemaVersion === 1 &&
  Array.isArray(value.receipts) &&
  value.receipts.every(validReceipt) &&
  (value.activeCase === undefined || validCase(value.activeCase));

export class LocalDecisionRepository {
  constructor(private readonly storage: Storage) {}

  load(): LoadResult {
    const raw = this.storage.getItem(STORAGE_KEY);
    if (raw === null) return { kind: "ok", data: createEmptyData() };

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return { kind: "recovery", reason: "本地数据无法解析。原始内容仍被保留。", raw };
    }

    if (object(parsed) && parsed.schemaVersion !== 1) {
      return { kind: "recovery", reason: "本地数据版本不受支持。原始内容仍被保留。", raw };
    }
    if (!validData(parsed)) {
      return { kind: "recovery", reason: "本地数据结构不完整。原始内容仍被保留。", raw };
    }
    return { kind: "ok", data: parsed };
  }

  save(data: PersistedAppData): void {
    this.storage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  reset(): void {
    this.storage.removeItem(STORAGE_KEY);
  }
}
