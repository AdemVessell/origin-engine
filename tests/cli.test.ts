import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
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

function check(lineRows: string, materialRows = "", markets = "IN,TR") {
  const dir = mkdtempSync(join(tmpdir(), "origin-cli-"));
  const lines = join(dir, "lines.csv");
  const bom = join(dir, "bom.csv");
  const json = join(dir, "out.json");
  const md = join(dir, "out.md");
  writeFileSync(lines, `line_id,sku,description,shipment_qty,unit_customs_value_aed,annual_qty,ex_works_aed,direct_processing_aed,process,process_note,markets,hs_code\n${lineRows}\n`);
  writeFileSync(bom, `line_id,material_id,description,hs_code,value_aed,originating,origin_country\n${materialRows}\n`);
  const result = run(["check", lines, ...(materialRows ? ["--bom", bom] : []), "--markets", markets, "--json", json, "--md", md]);
  return { result, json, md };
}

describe("origin-engine CLI", () => {
  it("prints the seeded demo without leaving the machine", () => {
    const result = run(["demo"]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Model: mock (local)");
    expect(result.stdout).toContain("Annual preference: withheld pending destination allocation.");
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
      headlineAnnualAed: number | null;
      allocationRequiredLineIds: string[];
      needsReview: { id: string; confidence: number }[];
      cells: { marketId: string; reasonCode: string }[];
    };
    expect(body.sendsDataOffBox).toBe(false);
    expect(body.markets).toEqual(["IN"]);
    expect(body.headlineAnnualAed).toBeNull();
    expect(body.allocationRequiredLineIds).toContain("AN-ALU-7604");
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

  it("uses a confirmed finished code for an unknown description", () => {
    const { result, json } = check(
      "NQ-71,NQ-71,Aster Q7 signal-conditioning cartridge,10,200,100,200,70,substantial_transformation,Assembled in the UAE,IN,9032.89",
      "NQ-71,module,Imported module,9032.90,80,no,Taiwan",
    );
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("9032.89  confirmed by user");
    const body = JSON.parse(readFileSync(json, "utf8"));
    expect(body.classifications).toEqual([
      { lineId: "NQ-71", hsCode: "9032.89", selectedBy: "human", status: "approved", confidence: null },
    ]);
    expect(body.needsReview).toEqual([]);
    expect(body.headlineAnnualAed).toBe(1500);
  });

  it("holds a processed line with no BOM and rejects a blank material value", () => {
    const lines = "NB-19,NB-19,Canopy B-19 luminaire,6,100,60,100,30,substantial_transformation,UAE assembly,IN,";
    const { result, json } = check(lines);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Held: missing materials");
    const body = JSON.parse(readFileSync(json, "utf8"));
    expect(body.cells).toMatchObject([{ eligible: false, reasonCode: "missing_material_evidence", annualAed: 0 }]);
    expect(check(lines, "NB-19,module,Power module,8504.40,,no,China").result.stderr).toContain("value_aed that is not a number");
  });

  it("withholds shared quantities and totals explicitly allocated rows", () => {
    const scenarioLine = "LQ-19,LQ-19,Canopy A-19 luminaire,10,100,100,100,30,substantial_transformation,UAE assembly,IN|TR,";
    const { result, json } = check(scenarioLine, "LQ-19,module,Power module,8504.40,50,no,China");
    expect(result.status).toBe(0);
    const scenario = JSON.parse(readFileSync(json, "utf8"));
    expect(scenario.headlineAnnualAed).toBeNull();
    expect(scenario.allocationRequiredLineIds).toEqual(["LQ-19"]);
    expect(scenario.cells).toMatchObject([
      { marketId: "IN", quantityBasis: "full_volume_scenario", annualAed: 1500 },
      { marketId: "TR", quantityBasis: "full_volume_scenario", annualAed: 1200 },
    ]);
    const allocated = check([
      "LQ-19-IN,LQ-19,Canopy A-19 luminaire,6,100,60,100,30,substantial_transformation,UAE assembly,IN,",
      "LQ-19-TR,LQ-19,Canopy A-19 luminaire,4,100,40,100,30,substantial_transformation,UAE assembly,TR,",
    ].join("\n"), [
      "LQ-19-IN,module,Power module,8504.40,50,no,China",
      "LQ-19-TR,module,Power module,8504.40,50,no,China",
    ].join("\n"));
    expect(allocated.result.status).toBe(0);
    const actual = JSON.parse(readFileSync(allocated.json, "utf8"));
    expect(actual.headlineAnnualAed).toBe(1380);
    expect(actual.cells).toMatchObject([
      { marketId: "IN", quantityBasis: "allocated", annualAed: 900 },
      { marketId: "TR", quantityBasis: "allocated", annualAed: 480 },
    ]);
  });
});
