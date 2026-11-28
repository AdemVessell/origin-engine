import type { OriginResult } from "./types";

/**
 * Turns an engine trace into prose.
 * The mock provider returns this text. It does not invent a different verdict.
 */
export function narrate(result: OriginResult): string {
  if (result.reasonCode === "reexport_no_substantial_transformation") {
    return "Not eligible: re-export, no substantial transformation. The goods are only stored or repacked in the UAE, so no CEPA preference is available. A Dubai Chamber re-export certificate would not change that. Preferential certificates are issued by the UAE Ministry of Foreign Trade for UAE-origin goods.";
  }
  const trail = result.trace
    .filter((step) => step.outcome !== "skip")
    .map((step) => step.detail)
    .join(" ");
  return `${result.summary} ${trail}`.trim();
}
