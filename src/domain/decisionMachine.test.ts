import { describe, expect, it } from "vitest";
import {
  createEmptyAppState,
  createNewCase,
  decisionReducer,
  phaseIssues,
} from "./decisionMachine";
import type { DecisionAppState } from "./types";

const frameReady = () => ({
  ...createNewCase("case-1", "2026-07-13T12:00:00.000Z"),
  question: "我应该接受远程实习，还是留在本地完成产品？",
  whyNow: "本周五前必须答复，并且两条路会占用同一段时间。",
  deadline: "2026-07-17",
  constraints: ["不能中断毕业项目", "每周至少保留两晚深度工作"],
});

describe("decision state machine", () => {
  it("starts exactly one active case and never silently overwrites it", () => {
    const first = decisionReducer(createEmptyAppState(), {
      type: "start",
      id: "case-1",
      now: "2026-07-13T12:00:00.000Z",
    });
    const second = decisionReducer(first, {
      type: "start",
      id: "case-2",
      now: "2026-07-13T12:01:00.000Z",
    });

    expect(second.data.activeCase?.id).toBe("case-1");
    expect(second.issue).toMatch(/正在进行/);
  });

  it("refuses to leave frame until the decision, why-now and a constraint exist", () => {
    const started = decisionReducer(createEmptyAppState(), {
      type: "start",
      id: "case-1",
      now: "2026-07-13T12:00:00.000Z",
    });
    const blocked = decisionReducer(started, { type: "advance" });

    expect(blocked.data.activeCase?.phase).toBe("frame");
    expect(blocked.issue).toMatch(/决定|现在|底线/);
  });

  it("advances only through unlocked phases and allows returning", () => {
    const initial = {
      ...createEmptyAppState(),
      data: { schemaVersion: 1 as const, activeCase: frameReady(), receipts: [] },
    };
    const branched = decisionReducer(initial, { type: "advance" });
    const returned = decisionReducer(branched, { type: "goToPhase", phase: "frame" });
    const illegal = decisionReducer(returned, { type: "goToPhase", phase: "seal" });

    expect(branched.data.activeCase?.phase).toBe("branch");
    expect(returned.data.activeCase?.phase).toBe("frame");
    expect(illegal.data.activeCase?.phase).toBe("frame");
    expect(illegal.issue).toMatch(/尚未解锁/);
  });

  it("requires two complete branches and rejects a fifth branch", () => {
    let state: DecisionAppState = {
      ...createEmptyAppState(),
      data: {
        schemaVersion: 1 as const,
        activeCase: { ...frameReady(), phase: "branch" as const },
        receipts: [],
      },
    };

    for (let index = 1; index <= 5; index += 1) {
      state = decisionReducer(state, {
        type: "addBranch",
        id: `branch-${index}`,
        title: `路径 ${index}`,
      });
    }

    expect(state.data.activeCase?.branches).toHaveLength(4);
    expect(state.issue).toMatch(/四条/);
    expect(phaseIssues(state.data.activeCase!, "branch")).not.toHaveLength(0);

    for (const branch of state.data.activeCase!.branches) {
      state = decisionReducer(state, {
        type: "updateBranch",
        id: branch.id,
        patch: { gain: "获得真实行业经验", cost: "牺牲产品推进速度", reversibility: "costly" },
      });
    }

    expect(phaseIssues(state.data.activeCase!, "branch")).toEqual([]);
  });

  it("requires premortem evidence for every branch before a probe", () => {
    const ready = frameReady();
    ready.phase = "premortem";
    ready.branches = [
      { id: "a", title: "实习", gain: "经验", cost: "时间", reversibility: "costly", failureStory: "", earlySignal: "" },
      { id: "b", title: "产品", gain: "作品", cost: "机会", reversibility: "easy", failureStory: "", earlySignal: "" },
    ];
    let state: DecisionAppState = { ...createEmptyAppState(), data: { schemaVersion: 1 as const, activeCase: ready, receipts: [] } };
    state = decisionReducer(state, { type: "advance" });
    expect(state.data.activeCase?.phase).toBe("premortem");

    for (const branch of ready.branches) {
      state = decisionReducer(state, {
        type: "updateBranch",
        id: branch.id,
        patch: { failureStory: "精力被切碎，核心承诺都没有兑现", earlySignal: "连续两周没有完整深度工作块" },
      });
    }
    state = decisionReducer(state, { type: "advance" });
    expect(state.data.activeCase?.phase).toBe("probe");
  });

  it("cannot seal until a falsifiable probe result is recorded", () => {
    const ready = frameReady();
    ready.phase = "probe";
    ready.branches = [
      { id: "a", title: "实习", gain: "经验", cost: "时间", reversibility: "costly", failureStory: "精力不足", earlySignal: "失去深度工作" },
      { id: "b", title: "产品", gain: "作品", cost: "机会", reversibility: "easy", failureStory: "闭门造车", earlySignal: "没有用户反馈" },
    ];
    let state: DecisionAppState = { ...createEmptyAppState(), data: { schemaVersion: 1 as const, activeCase: ready, receipts: [] } };

    state = decisionReducer(state, { type: "advance" });
    expect(state.data.activeCase?.phase).toBe("probe");

    state = decisionReducer(state, {
      type: "updateProbe",
      patch: {
        assumption: "远程实习会吞掉所有晚间深度工作",
        method: "action",
        action: "模拟一周实习作息",
        supportsIf: "仍能完成两次 90 分钟工作块",
        rejectsIf: "连续两次取消工作块",
        budget: "7 天，0 元",
        stopCondition: "睡眠低于 6 小时立即停止",
      },
    });
    state = decisionReducer(state, { type: "setProbeStatus", status: "running" });
    state = decisionReducer(state, { type: "recordProbe", result: "完成了两次工作块", shift: "toward" });
    state = decisionReducer(state, { type: "advance" });

    expect(state.data.activeCase?.phase).toBe("seal");
  });
});
