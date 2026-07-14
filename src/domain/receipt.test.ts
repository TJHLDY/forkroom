import { describe, expect, it } from "vitest";
import { createReceipt, receiptToMarkdown } from "./receipt";
import type { DecisionCase, SealDraft } from "./types";

const completeCase: DecisionCase = {
  id: "case-1",
  phase: "seal",
  question: "接受实习还是继续产品？",
  whyNow: "本周必须答复",
  deadline: "2026-07-17",
  constraints: ["毕业项目不断档"],
  branches: [
    { id: "a", title: "接受实习", gain: "真实经验", cost: "产品变慢", reversibility: "costly", failureStory: "精力透支", earlySignal: "没有深度工作" },
    { id: "b", title: "继续产品", gain: "完整作品", cost: "错过机会", reversibility: "easy", failureStory: "闭门造车", earlySignal: "没有访谈" },
  ],
  probe: {
    assumption: "可以同时维持两次深度工作",
    method: "action",
    action: "模拟一周",
    supportsIf: "完成两次",
    rejectsIf: "取消两次",
    budget: "7 天",
    stopCondition: "睡眠不足",
    status: "recorded",
    result: "完成两次",
    shift: "toward",
  },
  createdAt: "2026-07-13T12:00:00.000Z",
  updatedAt: "2026-07-13T13:00:00.000Z",
  unlockedPhaseIndex: 4,
};

const draft: SealDraft = {
  outcome: "commit",
  chosenBranchId: "a",
  rationale: "探针证明节奏可承受。",
  acceptedCost: "产品推进速度会降低。",
  changeTrigger: "连续两周无法完成深度工作。",
  reviewAt: "2026-08-15",
};

describe("decision receipt", () => {
  it("captures a stable snapshot and does not alias the active case", () => {
    const receipt = createReceipt(completeCase, draft, "receipt-1", "2026-07-13T14:00:00.000Z");
    completeCase.branches[0].title = "被修改";

    expect(receipt.branches[0].title).toBe("接受实习");
    expect(receipt.chosenBranchTitle).toBe("接受实习");
    expect(Object.isFrozen(receipt)).toBe(true);
  });

  it.each(["commit", "defer", "reject-all"] as const)("serializes the %s outcome deterministically", (outcome) => {
    const outcomeDraft: SealDraft = {
      ...draft,
      outcome,
      chosenBranchId: outcome === "commit" ? "a" : undefined,
    };
    const receipt = createReceipt(completeCase, outcomeDraft, "receipt-1", "2026-07-13T14:00:00.000Z");
    const first = receiptToMarkdown(receipt);
    const second = receiptToMarkdown(receipt);

    expect(first).toBe(second);
    expect(first).toContain("# 决策收据：接受实习还是继续产品？");
    expect(first).toContain("探针证明节奏可承受。");
    expect(first).toContain("连续两周无法完成深度工作。");
  });

  it("rejects a commit without a chosen branch", () => {
    expect(() => createReceipt(completeCase, { ...draft, chosenBranchId: undefined }, "receipt-1", "2026-07-13T14:00:00.000Z")).toThrow(/路径/);
  });
});
