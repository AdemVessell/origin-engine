import type { ProductLine } from "./types";

/**
 * One simulated week. Two commercial changes land together.
 * The engine is re-run. No model is asked whether a line still qualifies.
 */
export const WEEKLY_CHANGES = [
  {
    id: "led-price",
    title: "LED module price AED 160 → AED 220",
    detail:
      "Supplier notice on the high-bay luminaire. The contracted ex-works price stays AED 420, so the extra input cost comes out of originating content. Direct processing falls from AED 150 to AED 90.",
  },
  {
    id: "alu-billet",
    title: "Aluminum billet price AED 110 → AED 80",
    detail:
      "New billet contract on the architectural profile. Recognized direct processing moves from AED 70 to AED 100. Ex-works stays AED 180.",
  },
] as const;

export function applyWeeklyRecheck(lines: ProductLine[]): ProductLine[] {
  return lines.map((line) => {
    if (line.id === "AN-LED-9405") {
      return {
        ...line,
        directProcessingAed: 90,
        bom: line.bom.map((item) =>
          item.id === "led-modules" ? { ...item, valueAed: 220 } : item,
        ),
      };
    }
    if (line.id === "AN-ALU-7604") {
      return {
        ...line,
        directProcessingAed: 100,
        bom: line.bom.map((item) =>
          item.id === "alu-billets" ? { ...item, valueAed: 80 } : item,
        ),
      };
    }
    return line;
  });
}
