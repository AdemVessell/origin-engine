/** HS helpers. Comparisons use digits only, so 7604.29 and 760429 are the same code. */
import type { ClassifiedLine, ProductLine } from "./types";

export function confirmedHsClassification(line: ProductLine): ClassifiedLine | null {
  if (!line.confirmedHs) return null;
  return {
    line,
    suggestion: null,
    selectedHs: line.confirmedHs,
    hsStatus: "approved",
    selectedBy: "human",
  };
}

export function hsDigits(hs: string): string {
  return hs.replace(/\D/g, "");
}

export function formatHs(hs: string): string {
  const digits = hsDigits(hs);
  if (digits.length <= 4) return digits;
  const head = `${digits.slice(0, 4)}.${digits.slice(4, 6)}`;
  return digits.length > 6 ? `${head}.${digits.slice(6, 8)}` : head;
}

export function sliceHs(hs: string, length: number): string | null {
  const digits = hsDigits(hs);
  if (digits.length < length) return null;
  return digits.slice(0, length);
}

export function shiftDigits(level: "CC" | "CTH" | "CTSH"): number {
  if (level === "CC") return 2;
  if (level === "CTH") return 4;
  return 6;
}

export function shiftName(level: "CC" | "CTH" | "CTSH"): string {
  if (level === "CC") return "chapter";
  if (level === "CTH") return "heading";
  return "subheading";
}
