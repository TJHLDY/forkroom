import type { DecisionCase, DecisionReceipt, SealDraft } from "./types";

const present = (value: string | undefined) => Boolean(value?.trim());

const deepFreeze = <T>(value: T): T => {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
};

export const createReceipt = (
  decision: DecisionCase,
  draft: SealDraft,
  id: string,
  sealedAt: string,
): DecisionReceipt => {
  if (decision.phase !== "seal" || !decision.probe || decision.probe.status !== "recorded") {
    throw new Error("只有完成探针的封存阶段才能生成收据。");
  }
  if (!present(draft.rationale) || !present(draft.acceptedCost) || !present(draft.changeTrigger)) {
    throw new Error("理由、主动接受的代价和改判证据都必须写清。 ");
  }
  const chosen = draft.chosenBranchId
    ? decision.branches.find((branch) => branch.id === draft.chosenBranchId)
    : undefined;
  if (draft.outcome === "commit" && !chosen) throw new Error("选择一条路径后才能封存承诺。 ");

  const receipt: DecisionReceipt = structuredClone({
    id,
    sourceCaseId: decision.id,
    question: decision.question.trim(),
    whyNow: decision.whyNow.trim(),
    deadline: decision.deadline,
    constraints: decision.constraints.map((constraint) => constraint.trim()).filter(Boolean),
    branches: decision.branches,
    probe: decision.probe,
    outcome: draft.outcome,
    chosenBranchId: chosen?.id,
    chosenBranchTitle: chosen?.title,
    rationale: draft.rationale.trim(),
    acceptedCost: draft.acceptedCost.trim(),
    changeTrigger: draft.changeTrigger.trim(),
    reviewAt: draft.reviewAt,
    sealedAt,
  });

  return deepFreeze(receipt);
};

const outcomeLabel = (receipt: DecisionReceipt) => {
  if (receipt.outcome === "commit") return `选择：${receipt.chosenBranchTitle}`;
  if (receipt.outcome === "defer") return "暂缓决定";
  return "拒绝全部路径，重新定义问题";
};

const reversibilityLabel = {
  "": "未说明",
  easy: "容易撤回",
  costly: "撤回昂贵",
  "one-way": "单向门",
} as const;

export const receiptToMarkdown = (receipt: DecisionReceipt): string => {
  const branches = receipt.branches
    .map(
      (branch, index) =>
        `### ${index + 1}. ${branch.title}\n\n- 得到：${branch.gain}\n- 代价：${branch.cost}\n- 可逆性：${reversibilityLabel[branch.reversibility]}\n- 失败故事：${branch.failureStory}\n- 最早信号：${branch.earlySignal}`,
    )
    .join("\n\n");

  return `# 决策收据：${receipt.question}

- 封存时间：${receipt.sealedAt}
- 决定期限：${receipt.deadline || "未设置"}
- 复查日期：${receipt.reviewAt || "未设置"}

## 结论

${outcomeLabel(receipt)}

## 为什么现在

${receipt.whyNow}

## 不可牺牲的条件

${receipt.constraints.map((constraint) => `- ${constraint}`).join("\n")}

## 看过的路径

${branches}

## 证据探针

- 假设：${receipt.probe.assumption}
- 方法：${receipt.probe.method === "action" ? "行动实验" : "观察 / 访谈"}
- 最小动作：${receipt.probe.action}
- 支持条件：${receipt.probe.supportsIf}
- 反驳条件：${receipt.probe.rejectsIf}
- 预算上限：${receipt.probe.budget}
- 停止条件：${receipt.probe.stopCondition}
- 结果：${receipt.probe.result}
- 判断移动：${receipt.probe.shift}

## 决定理由

${receipt.rationale}

## 主动接受的代价

${receipt.acceptedCost}

## 什么新证据会让我改判

${receipt.changeTrigger}
`;
};
