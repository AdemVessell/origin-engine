/** Stable AED formatting. Avoids locale differences in the engine's explanations. */

export function roundAed(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

export function money(amount: number): string {
  const rounded = roundAed(amount);
  const negative = rounded < 0;
  const [whole, fraction] = Math.abs(rounded).toFixed(2).split(".");
  const withCommas = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const body = fraction === "00" ? withCommas : `${withCommas}.${fraction}`;
  return `${negative ? "-" : ""}AED ${body}`;
}

export function formatAed(amount: number): string {
  return money(amount);
}

export function formatPct(amount: number, digits = 2): string {
  if (!Number.isFinite(amount)) return "n/a";
  const fixed = amount.toFixed(digits);
  if (!fixed.includes(".")) return `${fixed}%`;
  const trimmed = fixed.replace(/0+$/, "").replace(/\.$/, "");
  return `${trimmed}%`;
}

export function formatConfidence(confidence: number): string {
  return confidence.toFixed(2);
}
