import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEMO_LINES } from "../src/lib/demo-data";
import { renderCooDraft, renderEvidencePack } from "../src/lib/evidence";
import { createOpenAiProvider, getProvider, mockProvider } from "../src/lib/llm";
import { parseShipmentCsv, serializeShipment } from "../src/lib/parse-csv";
import {
  evaluatePortfolio,
  qualificationChanges,
  summarizePortfolio,
} from "../src/lib/portfolio";
import { applyWeeklyRecheck } from "../src/lib/recheck";
import { hsNeedsReview, type ClassifiedLine } from "../src/lib/types";

async function classifyDemo(lines = DEMO_LINES): Promise<ClassifiedLine[]> {
  const classified: ClassifiedLine[] = [];
  for (const line of lines) {
    const suggestion = await mockProvider.classifyHs({
      id: line.id,
      description: line.description,
      process: line.process,
    });
    classified.push({
      line,
      suggestion,
      selectedHs: suggestion.hsCode,
      hsStatus: hsNeedsReview(suggestion.confidence) ? "needs_review" : "suggested",
      selectedBy: "model",
    });
  }
  return classified;
}

describe("seeded Al Noor shipment", () => {
  it("round-trips the example CSV and matches the files on disk", () => {
    const serialized = serializeShipment(DEMO_LINES);
    const parsed = parseShipmentCsv(serialized.linesCsv, serialized.bomCsv);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.lines).toEqual(DEMO_LINES);

    const onDisk = parseShipmentCsv(
      readFileSync("public/examples/al-noor-lines.csv", "utf8"),
      readFileSync("public/examples/al-noor-bom.csv", "utf8"),
    );
    expect(onDisk.ok).toBe(true);
    if (onDisk.ok) expect(onDisk.lines).toEqual(DEMO_LINES);
  });

  it("holds one line for a person and prices the preference in AED", async () => {
    const classified = await classifyDemo();
    const review = classified.filter((line) => line.hsStatus === "needs_review");
    expect(review.map((line) => line.line.id)).toEqual(["AN-REG-8481"]);

    const cells = evaluatePortfolio(classified);
    const rice = cells.filter((cell) => cell.origin.lineId === "AN-RIC-1006");
    expect(rice.every((cell) => cell.origin.summary === "Not eligible: re-export, no substantial transformation.")).toBe(true);

    const aluIndia = cells.find((cell) => cell.origin.lineId === "AN-ALU-7604" && cell.origin.marketId === "IN");
    const aluTurkiye = cells.find((cell) => cell.origin.lineId === "AN-ALU-7604" && cell.origin.marketId === "TR");
    expect(aluIndia?.origin.eligible).toBe(true);
    expect(aluIndia?.origin.passedAlternative).toBe("CTH");
    expect(aluTurkiye?.origin.eligible).toBe(false);

    const summary = summarizePortfolio(classified, cells);
    expect(summary.indicativeAnnualAed).toBeNull();
    expect(summary.allocatedAnnualAed).toBe(0);
    expect(summary.allocationRequiredLineIds).toHaveLength(5);
    expect(summary.reviewAnnualAed).toBe(0);
    expect(summary.refusedReexportCells).toBe(4);
    expect(summary.reviewLines).toBe(1);
  });

  it("changes the valve saving when the reviewer picks the other HS code", async () => {
    const classified = await classifyDemo();
    const asValve = evaluatePortfolio(classified).find(
      (cell) => cell.origin.lineId === "AN-REG-8481" && cell.origin.marketId === "IN",
    );
    const switched = classified.map((line) =>
      line.line.id === "AN-REG-8481"
        ? { ...line, selectedHs: "9032.89", hsStatus: "approved" as const, selectedBy: "human" as const }
        : line,
    );
    const asInstrument = summarizePortfolio(switched, evaluatePortfolio(switched));
    expect(asValve?.saving.savingAnnualAed).toBe(192000);
    expect(asInstrument.reviewAnnualAed).toBe(0);
    const instrumentCells = evaluatePortfolio(switched).filter((cell) => cell.origin.lineId === "AN-REG-8481");
    expect(instrumentCells.every((cell) => cell.origin.eligible)).toBe(true);
    expect(instrumentCells.find((cell) => cell.origin.marketId === "IN")?.saving.savingAnnualAed).toBe(144000);
  });

  it("stops and starts qualifications when the weekly changes land", async () => {
    const beforeLines = await classifyDemo();
    const before = evaluatePortfolio(beforeLines);
    const afterLines = beforeLines.map((classified) => {
      const [updated] = applyWeeklyRecheck([classified.line]);
      return { ...classified, line: updated };
    });
    const after = evaluatePortfolio(afterLines);
    const { stopped, started } = qualificationChanges(before, after, afterLines);

    expect(stopped.map((change) => `${change.lineId}:${change.marketId}`).sort()).toEqual([
      "AN-LED-9405:IN",
      "AN-LED-9405:TR",
    ]);
    expect(stopped.every((change) => change.afterSummary.includes("below 40%"))).toBe(true);
    expect(started.map((change) => `${change.lineId}:${change.marketId}`)).toEqual([
      "AN-ALU-7604:TR",
    ]);

    const ledIndonesia = after.find((cell) => cell.origin.lineId === "AN-LED-9405" && cell.origin.marketId === "ID");
    const ledAustralia = after.find((cell) => cell.origin.lineId === "AN-LED-9405" && cell.origin.marketId === "AU");
    const rice = after.find((cell) => cell.origin.lineId === "AN-RIC-1006" && cell.origin.marketId === "ID");
    expect(ledIndonesia?.origin.eligible).toBe(true);
    expect(ledIndonesia?.origin.passedAlternative).toBe("CTSH");
    expect(ledAustralia?.origin.eligible).toBe(true);
    expect(rice?.origin.summary).toBe("Not eligible: re-export, no substantial transformation.");

    const beforeTotal = summarizePortfolio(beforeLines, before).indicativeAnnualAed;
    const afterTotal = summarizePortfolio(afterLines, after).indicativeAnnualAed;
    expect(beforeTotal).toBeNull();
    expect(afterTotal).toBeNull();
  });

  it("puts the refusal and the Ministry path in the draft, and never a filing", async () => {
    const classified = await classifyDemo();
    const cells = evaluatePortfolio(classified);
    const pack = renderEvidencePack({
      lines: classified,
      cells,
      filingApproved: false,
      filingApprovedAt: null,
      recheckApplied: false,
    });
    const draft = renderCooDraft({
      lines: classified,
      cells,
      filingApproved: true,
      filingApprovedAt: "2026-03-17T09:00:00+04:00",
      recheckApplied: false,
    });
    expect(pack).toContain("Not eligible: re-export, no substantial transformation.");
    expect(pack).toContain("EXAMPLE DATA");
    expect(pack).toContain("does not file it");
    expect(draft).toContain("UAE Ministry of Foreign Trade");
    expect(draft).toContain("does not confer CEPA preference");
    expect(draft).toContain("Not submitted");
    expect(draft).not.toContain("successfully filed");
  });

  it("keeps the default provider local", async () => {
    expect(getProvider({}).id).toBe("mock");
    expect(getProvider({}).sendsDataOffBox).toBe(false);
    expect(getProvider({ LLM_API_KEY: "test", LLM_BASE_URL: "https://example.test/v1" }).sendsDataOffBox).toBe(false);
    expect(getProvider({ LLM_API_KEY: "test", LLM_BASE_URL: "https://example.test/v1" }).id).toBe("mock");
    const enabled = getProvider({
      ORIGIN_LLM: "openai",
      LLM_API_KEY: "test",
      LLM_BASE_URL: "https://example.test/v1",
    });
    expect(enabled.sendsDataOffBox).toBe(true);
    await expect(
      getProvider({ ORIGIN_LLM: "openai" }).classifyHs({
        id: "x",
        description: "secret description",
        process: "reexport",
      }),
    ).rejects.toThrow(/No shipment text was sent/);

    const calls: { url: string; authorization: string | null }[] = [];
    const adapter = createOpenAiProvider({
      apiKey: "secret-key",
      baseUrl: "https://example.test/v1/",
      model: "gpt-test",
      fetchImpl: async (url, init) => {
        const headers = new Headers(init?.headers);
        calls.push({ url: String(url), authorization: headers.get("authorization") });
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: '{"hsCode":"0101.21","confidence":0.5,"rationale":"example","alternatives":[]}' } }],
          }),
          { status: 200 },
        );
      },
    });
    const suggestion = await adapter.classifyHs({
      id: "x",
      description: "a private description",
      process: "substantial_transformation",
    });
    expect(suggestion.hsCode).toBe("0101.21");
    expect(calls).toEqual([{ url: "https://example.test/v1/chat/completions", authorization: "Bearer secret-key" }]);
    expect(calls[0].url).not.toContain("secret-key");
    expect(calls[0].url).not.toContain("private description");
  });
});
