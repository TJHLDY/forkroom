export const PHASES = ["frame", "branch", "premortem", "probe", "seal"] as const;

export type Phase = (typeof PHASES)[number];
export type Reversibility = "" | "easy" | "costly" | "one-way";
export type ProbeMethod = "action" | "observation";
export type ProbeStatus = "planned" | "running" | "recorded";
export type ProbeShift = "toward" | "away" | "unchanged";
export type ReceiptOutcome = "commit" | "defer" | "reject-all";

export interface Branch {
  id: string;
  title: string;
  gain: string;
  cost: string;
  reversibility: Reversibility;
  failureStory: string;
  earlySignal: string;
}

export interface EvidenceProbe {
  assumption: string;
  method: ProbeMethod;
  action: string;
  supportsIf: string;
  rejectsIf: string;
  budget: string;
  stopCondition: string;
  status: ProbeStatus;
  dueAt?: string;
  result?: string;
  shift?: ProbeShift;
}

export interface DecisionCase {
  id: string;
  phase: Phase;
  question: string;
  whyNow: string;
  deadline?: string;
  constraints: string[];
  branches: Branch[];
  probe?: EvidenceProbe;
  createdAt: string;
  updatedAt: string;
  unlockedPhaseIndex: number;
}

export interface SealDraft {
  outcome: ReceiptOutcome;
  chosenBranchId?: string;
  rationale: string;
  acceptedCost: string;
  changeTrigger: string;
  reviewAt?: string;
}

export interface DecisionReceipt {
  id: string;
  sourceCaseId: string;
  question: string;
  whyNow: string;
  deadline?: string;
  constraints: string[];
  branches: Branch[];
  probe: EvidenceProbe;
  outcome: ReceiptOutcome;
  chosenBranchId?: string;
  chosenBranchTitle?: string;
  rationale: string;
  acceptedCost: string;
  changeTrigger: string;
  reviewAt?: string;
  sealedAt: string;
}

export interface PersistedAppData {
  schemaVersion: 1;
  activeCase?: DecisionCase;
  receipts: DecisionReceipt[];
}

export type AppScreen = "studio" | "cabinet" | "receipt";

export interface DecisionAppState {
  data: PersistedAppData;
  screen: AppScreen;
  selectedReceiptId?: string;
  issue?: string;
}

export type DecisionAction =
  | { type: "start"; id: string; now: string }
  | { type: "updateFrame"; patch: Partial<Pick<DecisionCase, "question" | "whyNow" | "deadline" | "constraints">>; now?: string }
  | { type: "advance" }
  | { type: "goToPhase"; phase: Phase }
  | { type: "addBranch"; id: string; title: string; now?: string }
  | { type: "updateBranch"; id: string; patch: Partial<Omit<Branch, "id">>; now?: string }
  | { type: "removeBranch"; id: string; now?: string }
  | { type: "updateProbe"; patch: Partial<EvidenceProbe>; now?: string }
  | { type: "setProbeStatus"; status: ProbeStatus; now?: string }
  | { type: "recordProbe"; result: string; shift: ProbeShift; now?: string }
  | { type: "seal"; receipt: DecisionReceipt }
  | { type: "discardActive" }
  | { type: "openCabinet" }
  | { type: "openStudio" }
  | { type: "openReceipt"; id: string }
  | { type: "clearIssue" }
  | { type: "replaceData"; data: PersistedAppData };
