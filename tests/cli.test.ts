import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const env = {
  ...process.env,
  ORIGIN_LLM: "",
  HTTP_PROXY: "",
  HTTPS_PROXY: "",
  http_proxy: "",
  https_proxy: "",
};

function run(args: string[]) {
  return spawnSync(process.execPath, ["cli.mjs", ...args], {
    cwd: process.cwd(),
    env,
    encoding: "utf8",
  });
}

describe("origin-engine CLI", () => {
  it("prints the seeded demo without leaving the machine", () => {
    const result = run(["demo"]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Model: mock (local)");
    expect(result.stdout).toContain("AED 4,168,800");
    expect(result.stdout).toContain("Not eligible: re-export, no substantial transformation.");
    expect(result.stdout).toContain("AN-REG-8481");
    expect(result.stdout).toContain("needs human review");
    expect(result.stdout).toContain("0.64");
    expect(result.stderr).toBe("");
  });

  it("writes json and markdown for a CSV, and can limit markets", () => {
    const dir = mkdtempSync(join(tmpdir(), "origin-cli-"));
    const jsonPath = join(dir, "out.json");
    const mdPath = join(dir, "out.md");
    const result = run([
      "check",
      "public/examples/al-noor-lines.csv",
      "--bom",
      "public/examples/al-noor-bom.csv",
      "--markets",
      "IN",
      "--json",
      jsonPath,
      "--md",
      mdPath,
    ]);
    expect(result.status).toBe(0);
    const body = JSON.parse(readFileSync(jsonPath, "utf8")) as {
      sendsDataOffBox: boolean;
      markets: string[];
      headlineAnnualAed: number;
      needsReview: { id: string; confidence: number }[];
      cells: { marketId: string; reasonCode: string }[];
    };
    expect(body.sendsDataOffBox).toBe(false);
    expect(body.markets).toEqual(["IN"]);
    expect(body.headlineAnnualAed).toBe(1584000);
    expect(body.needsReview.map((item) => item.id)).toEqual(["AN-REG-8481"]);
    expect(body.needsReview[0].confidence).toBeLessThan(0.85);
    expect(body.cells.every((cell) => cell.marketId === "IN")).toBe(true);
    expect(body.cells.some((cell) => cell.reasonCode === "reexport_no_substantial_transformation")).toBe(true);
    expect(readFileSync(mdPath, "utf8")).toContain("Not eligible: re-export, no substantial transformation.");
  });

  it("rejects an unknown market before any classification", () => {
    const result = run([
      "check",
      "public/examples/al-noor-lines.csv",
      "--markets",
      "ZZ",
      "--json",
      "out.json",
      "--md",
      "out.md",
    ]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Unknown market ZZ");
  });
});
