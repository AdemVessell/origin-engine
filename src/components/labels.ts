import type { ProcessKind, TraceOutcome } from "@/lib/types";

export function processLabel(process: ProcessKind): string {
  if (process === "wholly_obtained") return "Wholly obtained";
  if (process === "reexport") return "Re-export only";
  return "UAE processing";
}

export function outcomeTone(outcome: TraceOutcome): string {
  if (outcome === "pass") return "border-pass bg-pass-bg";
  if (outcome === "fail") return "border-fail bg-fail-bg";
  if (outcome === "skip") return "border-border bg-muted";
  return "border-border bg-card";
}
