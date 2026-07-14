import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BranchStage } from "./BranchStage";

describe("BranchStage", () => {
  it("uses three quiet paths for the landing ambient mark", () => {
    const { container } = render(<BranchStage ambient />);

    expect(container.querySelectorAll(".stage-branch")).toHaveLength(3);
    expect(container.querySelectorAll(".stage-label")).toHaveLength(0);
  });
});
