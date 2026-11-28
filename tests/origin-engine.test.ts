import { describe, expect, it } from "vitest";
import { EXAMPLE_RULES, findByPrefix } from "../src/lib/catalog";
import { evaluateOrigin, valueBreakdown } from "../src/lib/origin-engine";
import type { BomLine, ProductLine, ProductRule } from "../src/lib/types";

function line(overrides: Partial<ProductLine> = {}): ProductLine {
  return {
    id: "T-1",
    sku: "T-1",
    description: "Test good",
    shipmentQuantity: 1,
    unitCustomsValueAed: 100,
    annualQuantity: 1,
    exWorksAed: 100,
    directProcessingAed: 30,
    process: "substantial_transformation",
    processNote: "Machined in Dubai.",
    bom: [
      material({ id: "a", hsCode: "7208.51", valueAed: 70, originating: false }),
    ],
    markets: ["IN"],
    ...overrides,
  };
}

function material(overrides: Partial<BomLine> & Pick<BomLine, "id" | "hsCode" | "valueAed" | "originating">): BomLine {
  return {
    description: overrides.id,
    originCountry: overrides.originating ? "United Arab Emirates" : "China",
    ...overrides,
  };
}

function cthRule(deMinimisPercent = 10): ProductRule {
  return {
    marketId: "IN",
    hsPrefix: "760429",
    title: "CTH",
    alternatives: [{ label: "CTH", allOf: [{ type: "CTH" }] }],
    deMinimisPercent,
    citation: "EXAMPLE test rule",
  };
}

describe("origin engine", () => {
  it("refuses a re-export even when the bill of materials would otherwise shift", () => {
    const result = evaluateOrigin({
      line: line({
        process: "reexport",
        processNote: "Stored and repacked in Jebel Ali.",
        bom: [material({ id: "input", hsCode: "7208.51", valueAed: 40, originating: false })],
      }),
      outputHs: "7604.29",
      marketId: "IN",
      rule: cthRule(),
    });
    expect(result.eligible).toBe(false);
    expect(result.reasonCode).toBe("reexport_no_substantial_transformation");
    expect(result.summary).toBe("Not eligible: re-export, no substantial transformation.");
    expect(result.certificatePath).toBe("dubai_chamber_non_preferential");
    expect(result.trace.some((step) => step.id === "stop")).toBe(true);
  });

  it("passes wholly obtained goods with an empty bill of materials", () => {
    const result = evaluateOrigin({
      line: line({
        process: "wholly_obtained",
        bom: [],
        directProcessingAed: 0,
        exWorksAed: 28,
      }),
      outputHs: "0804.10",
      marketId: "AU",
      rule: null,
    });
    expect(result.eligible).toBe(true);
    expect(result.reasonCode).toBe("wholly_obtained");
    expect(result.certificatePath).toBe("moft_preferential");
  });

  it("rejects a wholly obtained claim that still has non-originating materials", () => {
    const result = evaluateOrigin({
      line: line({
        process: "wholly_obtained",
        bom: [material({ id: "import", hsCode: "0804.10", valueAed: 10, originating: false })],
        directProcessingAed: 0,
        exWorksAed: 28,
      }),
      outputHs: "0804.10",
      marketId: "IN",
      rule: null,
    });
    expect(result.eligible).toBe(false);
    expect(result.reasonCode).toBe("wholly_obtained_conflict");
  });

  it("passes CTH when the heading changes and fails when it does not", () => {
    const pass = evaluateOrigin({
      line: line({
        exWorksAed: 100,
        directProcessingAed: 30,
        bom: [material({ id: "billet", hsCode: "7601.10", valueAed: 70, originating: false })],
      }),
      outputHs: "7604.29",
      marketId: "IN",
      rule: cthRule(),
    });
    const fail = evaluateOrigin({
      line: line({
        bom: [material({ id: "same", hsCode: "7604.10", valueAed: 70, originating: false })],
      }),
      outputHs: "7604.29",
      marketId: "IN",
      rule: cthRule(),
    });
    expect(pass.eligible).toBe(true);
    expect(pass.passedAlternative).toBe("CTH");
    expect(fail.eligible).toBe(false);
    expect(fail.summary).toContain("CTH fails");
  });

  it("treats CTSH as a subheading change, including a change inside the same heading", () => {
    const rule: ProductRule = {
      ...cthRule(),
      title: "CTSH",
      alternatives: [{ label: "CTSH", allOf: [{ type: "CTSH" }] }],
    };
    const pass = evaluateOrigin({
      line: line({
        bom: [material({ id: "bar", hsCode: "7604.10", valueAed: 70, originating: false })],
      }),
      outputHs: "7604.29",
      marketId: "IN",
      rule,
    });
    const fail = evaluateOrigin({
      line: line({
        bom: [material({ id: "same", hsCode: "7604.29", valueAed: 70, originating: false })],
      }),
      outputHs: "7604.29",
      marketId: "IN",
      rule,
    });
    expect(pass.eligible).toBe(true);
    expect(fail.eligible).toBe(false);
  });

  it("ignores originating materials that stay in the same heading", () => {
    const result = evaluateOrigin({
      line: line({
        exWorksAed: 100,
        directProcessingAed: 40,
        bom: [
          material({ id: "import", hsCode: "7601.10", valueAed: 40, originating: false }),
          material({ id: "local", hsCode: "7604.29", valueAed: 20, originating: true }),
        ],
      }),
      outputHs: "7604.29",
      marketId: "IN",
      rule: cthRule(),
    });
    expect(result.eligible).toBe(true);
  });

  it("applies de minimis at the boundary and not above it", () => {
    const within = evaluateOrigin({
      line: line({
        exWorksAed: 100,
        directProcessingAed: 22,
        bom: [
          material({ id: "shifts", hsCode: "7601.10", valueAed: 70, originating: false }),
          material({ id: "sticks", hsCode: "7604.10", valueAed: 8, originating: false }),
        ],
      }),
      outputHs: "7604.29",
      marketId: "IN",
      rule: cthRule(10),
    });
    const exact = evaluateOrigin({
      line: line({
        exWorksAed: 100,
        directProcessingAed: 20,
        bom: [
          material({ id: "shifts", hsCode: "7601.10", valueAed: 70, originating: false }),
          material({ id: "sticks", hsCode: "7604.10", valueAed: 10, originating: false }),
        ],
      }),
      outputHs: "7604.29",
      marketId: "IN",
      rule: cthRule(10),
    });
    const over = evaluateOrigin({
      line: line({
        exWorksAed: 100,
        directProcessingAed: 19,
        bom: [
          material({ id: "shifts", hsCode: "7601.10", valueAed: 70, originating: false }),
          material({ id: "sticks", hsCode: "7604.10", valueAed: 11, originating: false }),
        ],
      }),
      outputHs: "7604.29",
      marketId: "IN",
      rule: cthRule(10),
    });
    expect(within.eligible).toBe(true);
    expect(exact.eligible).toBe(true);
    expect(within.trace.some((step) => step.detail.includes("disregarded"))).toBe(true);
    expect(over.eligible).toBe(false);
  });

  it("passes regional value content at the threshold and fails below it", () => {
    const rule: ProductRule = {
      ...cthRule(),
      title: "RVC 40%",
      alternatives: [
        {
          label: "RVC 40% build-down",
          allOf: [{ type: "RVC", rvcMethod: "build_down", rvcMin: 40 }],
        },
      ],
    };
    const exact = evaluateOrigin({
      line: line({
        exWorksAed: 100,
        directProcessingAed: 40,
        bom: [material({ id: "vnm", hsCode: "7601.10", valueAed: 60, originating: false })],
      }),
      outputHs: "7604.29",
      marketId: "IN",
      rule,
    });
    const below = evaluateOrigin({
      line: line({
        exWorksAed: 100,
        directProcessingAed: 39,
        bom: [material({ id: "vnm", hsCode: "7601.10", valueAed: 61, originating: false })],
      }),
      outputHs: "7604.29",
      marketId: "IN",
      rule,
    });
    expect(exact.rvcBuildDown).toBe(40);
    expect(exact.eligible).toBe(true);
    expect(below.eligible).toBe(false);
  });

  it("scores build-up and build-down differently when some cost is non-qualifying", () => {
    const values = valueBreakdown(
      line({
        exWorksAed: 100,
        directProcessingAed: 20,
        bom: [
          material({ id: "vnm", hsCode: "7601.10", valueAed: 50, originating: false }),
          material({ id: "vom", hsCode: "7604.10", valueAed: 20, originating: true }),
        ],
      }),
    );
    expect(values.nonQualifyingAed).toBe(10);
    expect(values.rvcBuildDown).toBe(50);
    expect(values.rvcBuildUp).toBe(40);

    const buildDown: ProductRule = {
      ...cthRule(),
      alternatives: [
        { label: "RVC 45% build-down", allOf: [{ type: "RVC", rvcMethod: "build_down", rvcMin: 45 }] },
      ],
    };
    const buildUp: ProductRule = {
      ...cthRule(),
      alternatives: [
        { label: "RVC 45% build-up", allOf: [{ type: "RVC", rvcMethod: "build_up", rvcMin: 45 }] },
      ],
    };
    const sample = line({
      exWorksAed: 100,
      directProcessingAed: 20,
      bom: [
        material({ id: "vnm", hsCode: "7601.10", valueAed: 50, originating: false }),
        material({ id: "vom", hsCode: "7604.10", valueAed: 20, originating: true }),
      ],
    });
    expect(evaluateOrigin({ line: sample, outputHs: "7604.29", marketId: "IN", rule: buildDown }).eligible).toBe(true);
    expect(evaluateOrigin({ line: sample, outputHs: "7604.29", marketId: "IN", rule: buildUp }).eligible).toBe(false);
  });

  it("lets one alternative pass an OR rule and requires every test in an AND rule", () => {
    const either: ProductRule = {
      ...cthRule(),
      title: "CTH or RVC 40%",
      alternatives: [
        { label: "CTH", allOf: [{ type: "CTH" }] },
        { label: "RVC 40% build-down", allOf: [{ type: "RVC", rvcMethod: "build_down", rvcMin: 40 }] },
      ],
    };
    const both: ProductRule = {
      ...cthRule(),
      title: "CTH and RVC 40%",
      alternatives: [
        {
          label: "CTH and RVC 40% build-down",
          allOf: [
            { type: "CTH" },
            { type: "RVC", rvcMethod: "build_down", rvcMin: 40 },
          ],
        },
      ],
    };
    const sample = line({
      exWorksAed: 180,
      directProcessingAed: 70,
      bom: [material({ id: "billet", hsCode: "7601.10", valueAed: 110, originating: false })],
    });
    const orResult = evaluateOrigin({ line: sample, outputHs: "7604.29", marketId: "IN", rule: either });
    const andResult = evaluateOrigin({ line: sample, outputHs: "7604.29", marketId: "IN", rule: both });
    expect(orResult.eligible).toBe(true);
    expect(orResult.passedAlternative).toBe("CTH");
    expect(orResult.rvcBuildDown).toBeCloseTo(38.888, 2);
    expect(andResult.eligible).toBe(false);
  });

  it("fails closed when no rule is on file or the value split is impossible", () => {
    const missing = evaluateOrigin({
      line: line(),
      outputHs: "7604.29",
      marketId: "IN",
      rule: null,
    });
    const broken = evaluateOrigin({
      line: line({ exWorksAed: 50, directProcessingAed: 40, bom: [material({ id: "a", hsCode: "7601.10", valueAed: 70, originating: false })] }),
      outputHs: "7604.29",
      marketId: "IN",
      rule: cthRule(),
    });
    const short = evaluateOrigin({
      line: line(),
      outputHs: "7604",
      marketId: "IN",
      rule: cthRule(),
    });
    expect(missing.reasonCode).toBe("no_rule");
    expect(broken.reasonCode).toBe("inconsistent_value");
    expect(short.reasonCode).toBe("incomplete_hs");
    expect(missing.eligible).toBe(false);
    expect(broken.eligible).toBe(false);
    expect(short.eligible).toBe(false);
  });

  it("matches the longest HS prefix in the example catalogue", () => {
    const rules = [
      ...EXAMPLE_RULES,
      {
        ...cthRule(),
        marketId: "IN" as const,
        hsPrefix: "76",
        title: "chapter fallback",
      },
    ];
    const specific = findByPrefix(rules, "IN", "7604.29");
    expect(specific?.title).toBe("CTH or RVC 40% build-down");
    expect(findByPrefix(EXAMPLE_RULES, "AU", "9999.99")).toBeNull();
  });
});
