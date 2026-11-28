import { describe, expect, it } from "vitest";
import { MIN_NODE, nodeSatisfies, nodeVersionMessage } from "../scripts/node-version.mjs";

describe("Node version gate", () => {
  it("accepts 22.13 and newer, and refuses older releases", () => {
    expect(MIN_NODE).toBe("22.13.0");
    expect(nodeSatisfies("22.13.0")).toBe(true);
    expect(nodeSatisfies("v22.23.4")).toBe(true);
    expect(nodeSatisfies("24.1.0")).toBe(true);
    expect(nodeSatisfies("22.12.9")).toBe(false);
    expect(nodeSatisfies("20.18.0")).toBe(false);
    expect(nodeVersionMessage("20.18.0")).toContain("20.18.0");
    expect(nodeVersionMessage("20.18.0")).toContain("nvm install 22");
  });
});
