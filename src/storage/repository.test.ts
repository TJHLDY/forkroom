import { beforeEach, describe, expect, it } from "vitest";
import { createEmptyData, createNewCase } from "../domain/decisionMachine";
import { LocalDecisionRepository, STORAGE_KEY } from "./repository";

describe("LocalDecisionRepository", () => {
  beforeEach(() => localStorage.clear());

  it("loads a clean empty state when storage is missing", () => {
    const result = new LocalDecisionRepository(localStorage).load();
    expect(result).toEqual({ kind: "ok", data: createEmptyData() });
  });

  it("round-trips current schema data", () => {
    const repository = new LocalDecisionRepository(localStorage);
    const data = createEmptyData();
    repository.save(data);
    expect(repository.load()).toEqual({ kind: "ok", data });
  });

  it.each([
    ["broken JSON", "{not-json", /无法解析/],
    ["wrong schema", JSON.stringify({ schemaVersion: 99, receipts: [] }), /版本/],
    ["wrong shape", JSON.stringify({ schemaVersion: 1, receipts: "nope" }), /结构/],
  ])("returns a recovery result for %s without deleting the raw value", (_label, raw, reason) => {
    localStorage.setItem(STORAGE_KEY, raw);
    const result = new LocalDecisionRepository(localStorage).load();

    expect(result.kind).toBe("recovery");
    if (result.kind === "recovery") {
      expect(result.raw).toBe(raw);
      expect(result.reason).toMatch(reason);
    }
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
  });

  it.each([
    ["unknown phase", { ...createNewCase("case-1", "2026-07-13T12:00:00.000Z"), phase: "oracle" }],
    ["out-of-range unlocked phase", { ...createNewCase("case-1", "2026-07-13T12:00:00.000Z"), unlockedPhaseIndex: 99 }],
    [
      "unknown reversibility",
      {
        ...createNewCase("case-1", "2026-07-13T12:00:00.000Z"),
        branches: [{ id: "branch-1", title: "A", gain: "gain", cost: "cost", reversibility: "instant", failureStory: "fail", earlySignal: "signal" }],
      },
    ],
  ])("routes %s to recovery instead of trusting an invalid union value", (_label, activeCase) => {
    const raw = JSON.stringify({ schemaVersion: 1, activeCase, receipts: [] });
    localStorage.setItem(STORAGE_KEY, raw);

    const result = new LocalDecisionRepository(localStorage).load();

    expect(result.kind).toBe("recovery");
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
  });

  it("resets only its own namespaced key", () => {
    localStorage.setItem(STORAGE_KEY, "bad");
    localStorage.setItem("someone-else", "keep");
    new LocalDecisionRepository(localStorage).reset();

    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem("someone-else")).toBe("keep");
  });
});
