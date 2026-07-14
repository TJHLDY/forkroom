import { afterEach, describe, expect, it, vi } from "vitest";
import { copyToClipboard } from "./clipboard";

describe("copyToClipboard", () => {
  afterEach(() => vi.restoreAllMocks());

  it("uses the modern clipboard API when it is available", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });

    await copyToClipboard("decision receipt");

    expect(writeText).toHaveBeenCalledWith("decision receipt");
  });

  it("falls back to a temporary textarea when the clipboard API is unavailable", async () => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    const execCommand = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, "execCommand", { configurable: true, value: execCommand });

    await copyToClipboard("raw recovery data");

    expect(execCommand).toHaveBeenCalledWith("copy");
    expect(document.querySelector("textarea[data-forkroom-copy]")).toBeNull();
  });

  it("reports failure when neither copy path succeeds", async () => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    Object.defineProperty(document, "execCommand", { configurable: true, value: vi.fn().mockReturnValue(false) });

    await expect(copyToClipboard("unavailable")).rejects.toThrow(/剪贴板/);
  });
});
