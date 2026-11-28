import { describe, expect, it } from "vitest";
import { mockProvider } from "../src/lib/llm";
import { formatPct } from "../src/lib/money";
import { computeSaving, sumAnnualSavings, sumForegone } from "../src/lib/savings";
import { CONFIDENCE_THRESHOLD } from "../src/lib/types";

function saving(overrides: Partial<Parameters<typeof computeSaving>[0]> = {}) {
  return computeSaving({
    lineId: "L",
    marketId: "IN",
    qualifies: true,
    tariffFound: true,
    mfnPercent: 10,
    preferentialPercent: 0,
    unitCustomsValueAed: 180,
    annualQuantity: 40000,
    shipmentQuantity: 1500,
    ...overrides,
  });
}

describe("percent formatting", () => {
  it("keeps trailing zeros that belong to the number", () => {
    expect(formatPct(40, 0)).toBe("40%");
    expect(formatPct(10, 0)).toBe("10%");
    expect(formatPct(45, 0)).toBe("45%");
    expect(formatPct(40, 2)).toBe("40%");
    expect(formatPct(7.5, 2)).toBe("7.5%");
    expect(formatPct(38.89, 2)).toBe("38.89%");
    expect(formatPct(30.95, 2)).toBe("30.95%");
  });
});

describe("savings math", () => {
  it("computes annual preference as quantity times value times the rate gap", () => {
    const result = saving();
    expect(result.savingPerUnitAed).toBe(18);
    expect(result.savingShipmentAed).toBe(27000);
    expect(result.savingAnnualAed).toBe(720000);
    expect(result.foregoneAnnualAed).toBe(0);
  });

  it("returns zero savings and keeps the foregone amount when origin fails", () => {
    const result = saving({ qualifies: false });
    expect(result.savingAnnualAed).toBe(0);
    expect(result.savingPerUnitAed).toBe(0);
    expect(result.foregoneAnnualAed).toBe(720000);
  });

  it("returns zero when the example MFN rate is already the preferential rate", () => {
    const result = saving({ mfnPercent: 5, preferentialPercent: 5 });
    expect(result.savingAnnualAed).toBe(0);
    expect(result.foregoneAnnualAed).toBe(0);
  });

  it("does not invent a negative saving when the preferential rate is higher", () => {
    const result = saving({ mfnPercent: 5, preferentialPercent: 12 });
    expect(result.savingAnnualAed).toBe(0);
  });

  it("uses only the gap that preference actually removes", () => {
    const result = saving({
      mfnPercent: 20,
      preferentialPercent: 5,
      unitCustomsValueAed: 420,
      annualQuantity: 8000,
      shipmentQuantity: 400,
    });
    expect(result.savingPerUnitAed).toBe(63);
    expect(result.savingAnnualAed).toBe(504000);
  });

  it("sums a portfolio without dropping a refused line into the claim", () => {
    const claimed = saving();
    const refused = saving({ lineId: "rice", qualifies: false, marketId: "ID", unitCustomsValueAed: 9, annualQuantity: 100000, shipmentQuantity: 5000, mfnPercent: 10 });
    expect(sumAnnualSavings([claimed, refused])).toBe(720000);
    expect(sumForegone([claimed, refused])).toBe(90000);
  });

  it("returns nothing when no example tariff exists", () => {
    const result = saving({ tariffFound: false, mfnPercent: 10, preferentialPercent: 0 });
    expect(result.savingAnnualAed).toBe(0);
    expect(result.tariffFound).toBe(false);
  });
});

describe("mock classifier", () => {
  it("asks a person only when confidence is under 0.85", async () => {
    const dates = await mockProvider.classifyHs({
      id: "1",
      description: "Deglet Nour dates, cultivated on the company farm in Al Ain",
      process: "wholly_obtained",
    });
    const valve = await mockProvider.classifyHs({
      id: "2",
      description: "Machined bronze regulator body for chilled-water control assemblies",
      process: "substantial_transformation",
    });
    const unknown = await mockProvider.classifyHs({
      id: "3",
      description: "Unspecified gadget",
      process: "substantial_transformation",
    });
    expect(dates.confidence).toBeGreaterThanOrEqual(CONFIDENCE_THRESHOLD);
    expect(dates.hsCode).toBe("0804.10");
    expect(valve.confidence).toBeLessThan(CONFIDENCE_THRESHOLD);
    expect(valve.alternatives.map((item) => item.hsCode)).toEqual(["8481.80", "9032.89"]);
    expect(unknown.confidence).toBeLessThan(CONFIDENCE_THRESHOLD);
    expect(mockProvider.sendsDataOffBox).toBe(false);
  });
});
