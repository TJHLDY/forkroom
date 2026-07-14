import {
  PHASES,
  type Branch,
  type DecisionAction,
  type DecisionAppState,
  type DecisionCase,
  type EvidenceProbe,
  type PersistedAppData,
  type Phase,
} from "./types";

const blankProbe = (): EvidenceProbe => ({
  assumption: "",
  method: "action",
  action: "",
  supportsIf: "",
  rejectsIf: "",
  budget: "",
  stopCondition: "",
  status: "planned",
});

export const createEmptyData = (): PersistedAppData => ({
  schemaVersion: 1,
  receipts: [],
});

export const createEmptyAppState = (): DecisionAppState => ({
  data: createEmptyData(),
  screen: "studio",
});

export const createNewCase = (id: string, now: string): DecisionCase => ({
  id,
  phase: "frame",
  question: "",
  whyNow: "",
  constraints: [],
  branches: [],
  createdAt: now,
  updatedAt: now,
  unlockedPhaseIndex: 0,
});

const meaningful = (value: string | undefined) => Boolean(value?.trim());

const branchBasicsComplete = (branch: Branch) =>
  meaningful(branch.title) && meaningful(branch.gain) && meaningful(branch.cost) && meaningful(branch.reversibility);

const probeBasicsComplete = (probe: EvidenceProbe | undefined) =>
  Boolean(
    probe &&
      meaningful(probe.assumption) &&
      meaningful(probe.action) &&
      meaningful(probe.supportsIf) &&
      meaningful(probe.rejectsIf) &&
      meaningful(probe.budget) &&
      meaningful(probe.stopCondition),
  );

export const phaseIssues = (decision: DecisionCase, phase: Phase = decision.phase): string[] => {
  if (phase === "frame") {
    const issues: string[] = [];
    if (!meaningful(decision.question)) issues.push("写清现在必须做出的决定");
    if (!meaningful(decision.whyNow)) issues.push("说明为什么是现在");
    if (!decision.constraints.some(meaningful)) issues.push("至少写下一条不可牺牲的底线");
    return issues;
  }

  if (phase === "branch") {
    if (decision.branches.length < 2) return ["至少建立两条真实路径"];
    if (decision.branches.length > 4) return ["最多保留四条路径"];
    const incomplete = decision.branches.filter((branch) => !branchBasicsComplete(branch));
    return incomplete.length ? [`补全 ${incomplete.length} 条路径的所得、代价与可逆性`] : [];
  }

  if (phase === "premortem") {
    const incomplete = decision.branches.filter(
      (branch) => !meaningful(branch.failureStory) || !meaningful(branch.earlySignal),
    );
    return incomplete.length ? [`补全 ${incomplete.length} 条路径的失败故事与最早信号`] : [];
  }

  if (phase === "probe") {
    if (!probeBasicsComplete(decision.probe)) return ["把探针写成可以被证伪的实验"];
    if (decision.probe?.status !== "recorded" || !meaningful(decision.probe.result) || !decision.probe.shift) {
      return ["先运行探针并记录真实结果"];
    }
  }

  return [];
};

const withCase = (
  state: DecisionAppState,
  transform: (decision: DecisionCase) => DecisionCase,
): DecisionAppState => {
  const activeCase = state.data.activeCase;
  if (!activeCase) return { ...state, issue: "当前没有正在处理的决定。" };
  return {
    ...state,
    issue: undefined,
    data: { ...state.data, activeCase: transform(activeCase) },
  };
};

const touch = (decision: DecisionCase, now?: string) => ({
  ...decision,
  updatedAt: now ?? decision.updatedAt,
});

export const decisionReducer = (state: DecisionAppState, action: DecisionAction): DecisionAppState => {
  switch (action.type) {
    case "start":
      if (state.data.activeCase) return { ...state, issue: "已有一个正在进行的决定，请先继续、封存或明确放弃。" };
      return {
        ...state,
        issue: undefined,
        screen: "studio",
        selectedReceiptId: undefined,
        data: { ...state.data, activeCase: createNewCase(action.id, action.now) },
      };
    case "updateFrame":
      return withCase(state, (decision) => touch({ ...decision, ...action.patch }, action.now));
    case "advance": {
      const decision = state.data.activeCase;
      if (!decision) return { ...state, issue: "当前没有正在处理的决定。" };
      const issues = phaseIssues(decision);
      if (issues.length) return { ...state, issue: issues.join("；") };
      const currentIndex = PHASES.indexOf(decision.phase);
      if (currentIndex >= PHASES.length - 1) return { ...state, issue: "已经到达最后阶段。" };
      const nextIndex = currentIndex + 1;
      return {
        ...state,
        issue: undefined,
        data: {
          ...state.data,
          activeCase: {
            ...decision,
            phase: PHASES[nextIndex],
            unlockedPhaseIndex: Math.max(decision.unlockedPhaseIndex, nextIndex),
          },
        },
      };
    }
    case "goToPhase": {
      const decision = state.data.activeCase;
      if (!decision) return { ...state, issue: "当前没有正在处理的决定。" };
      const targetIndex = PHASES.indexOf(action.phase);
      if (targetIndex > decision.unlockedPhaseIndex) return { ...state, issue: "这一阶段尚未解锁。" };
      return {
        ...state,
        issue: undefined,
        data: { ...state.data, activeCase: { ...decision, phase: action.phase } },
      };
    }
    case "addBranch": {
      const decision = state.data.activeCase;
      if (!decision) return { ...state, issue: "当前没有正在处理的决定。" };
      if (decision.branches.length >= 4) {
        return { ...state, issue: "最多保留四条路径；更多选项通常是在逃避真正的分岔。" };
      }
      const branch: Branch = {
        id: action.id,
        title: action.title,
        gain: "",
        cost: "",
        reversibility: "",
        failureStory: "",
        earlySignal: "",
      };
      return {
        ...state,
        issue: undefined,
        data: { ...state.data, activeCase: touch({ ...decision, branches: [...decision.branches, branch] }, action.now) },
      };
    }
    case "updateBranch":
      return withCase(state, (decision) =>
        touch(
          {
            ...decision,
            branches: decision.branches.map((branch) =>
              branch.id === action.id ? { ...branch, ...action.patch, id: branch.id } : branch,
            ),
          },
          action.now,
        ),
      );
    case "removeBranch":
      return withCase(state, (decision) =>
        touch({ ...decision, branches: decision.branches.filter((branch) => branch.id !== action.id) }, action.now),
      );
    case "updateProbe":
      return withCase(state, (decision) =>
        touch({ ...decision, probe: { ...(decision.probe ?? blankProbe()), ...action.patch } }, action.now),
      );
    case "setProbeStatus": {
      const decision = state.data.activeCase;
      if (!decision) return { ...state, issue: "当前没有正在处理的决定。" };
      const probe = decision.probe ?? blankProbe();
      if (action.status !== "planned" && !probeBasicsComplete(probe)) {
        return { ...state, issue: "先把假设、证据标准、预算与停止条件写完整。" };
      }
      return {
        ...state,
        issue: undefined,
        data: {
          ...state.data,
          activeCase: touch({ ...decision, probe: { ...probe, status: action.status } }, action.now),
        },
      };
    }
    case "recordProbe": {
      const decision = state.data.activeCase;
      if (!decision) return { ...state, issue: "当前没有正在处理的决定。" };
      const probe = decision.probe ?? blankProbe();
      if (!probeBasicsComplete(probe) || !meaningful(action.result)) {
        return { ...state, issue: "没有结果就不能把探针标记为已记录。" };
      }
      return {
        ...state,
        issue: undefined,
        data: {
          ...state.data,
          activeCase: touch(
            { ...decision, probe: { ...probe, status: "recorded", result: action.result.trim(), shift: action.shift } },
            action.now,
          ),
        },
      };
    }
    case "seal":
      if (!state.data.activeCase || action.receipt.sourceCaseId !== state.data.activeCase.id) {
        return { ...state, issue: "收据与当前决定不匹配。" };
      }
      return {
        ...state,
        issue: undefined,
        screen: "receipt",
        selectedReceiptId: action.receipt.id,
        data: {
          ...state.data,
          activeCase: undefined,
          receipts: [action.receipt, ...state.data.receipts],
        },
      };
    case "discardActive":
      return { ...state, issue: undefined, data: { ...state.data, activeCase: undefined } };
    case "openCabinet":
      return { ...state, issue: undefined, screen: "cabinet", selectedReceiptId: undefined };
    case "openStudio":
      return { ...state, issue: undefined, screen: "studio", selectedReceiptId: undefined };
    case "openReceipt":
      return state.data.receipts.some((receipt) => receipt.id === action.id)
        ? { ...state, issue: undefined, screen: "receipt", selectedReceiptId: action.id }
        : { ...state, issue: "找不到这张决策收据。" };
    case "clearIssue":
      return { ...state, issue: undefined };
    case "replaceData":
      return { ...state, issue: undefined, data: action.data };
  }
};
