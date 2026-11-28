"use client";

import { Button } from "@/components/ui/button";
import { processLabel } from "@/components/labels";
import { formatHs } from "@/lib/hs";
import { formatConfidence } from "@/lib/money";
import { CONFIDENCE_THRESHOLD, type ClassifiedLine } from "@/lib/types";

export function ClassifyStep({
  lines,
  locked,
  onChoose,
  onApproveConfident,
  onContinue,
}: {
  lines: ClassifiedLine[];
  locked: boolean;
  onChoose: (lineId: string, hsCode: string) => void;
  onApproveConfident: () => void;
  onContinue: () => void;
}) {
  const held = lines.filter((line) => line.hsStatus === "needs_review");
  const waiting = lines.filter((line) => line.hsStatus === "suggested");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-heading text-3xl tracking-tight">HS codes</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            The mock classifier suggests a code and a confidence. At or above {CONFIDENCE_THRESHOLD.toFixed(2)} you can confirm the batch. Below that, the desk waits for a person. The origin math still uses the selected code, and it stays provisional until you approve it.
          </p>
        </div>
        <Button
          variant="outline"
          data-testid="approve-confident"
          disabled={waiting.length === 0}
          onClick={onApproveConfident}
        >
          Approve codes at or above {CONFIDENCE_THRESHOLD.toFixed(2)}
        </Button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-border text-xs tracking-wide text-muted-foreground uppercase">
            <tr>
              <th className="px-4 py-3 font-medium">Line</th>
              <th className="px-4 py-3 font-medium">Finished HS</th>
              <th className="px-4 py-3 font-medium">Confidence</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((classified) => {
              const suggestion = classified.suggestion;
              return (
                <tr key={classified.line.id} className="border-b border-border align-top last:border-0">
                  <td className="px-4 py-4">
                    <p className="font-medium">{classified.line.sku}</p>
                    <p className="mt-1 max-w-md text-muted-foreground">{classified.line.description}</p>
                    <p className="mt-2 text-xs tracking-wide text-muted-foreground uppercase">
                      {processLabel(classified.line.process)}
                    </p>
                  </td>
                  <td className="px-4 py-4 font-mono text-sm">{formatHs(classified.selectedHs)}</td>
                  <td className="px-4 py-4">
                    {suggestion ? <Confidence value={suggestion.confidence} /> : "User supplied"}
                  </td>
                  <td className="px-4 py-4">
                    <Status classified={classified} />
                    {suggestion && suggestion.confidence < CONFIDENCE_THRESHOLD && !locked && (
                      <div className="mt-3 max-w-sm rounded-lg border border-hold/40 bg-hold-bg p-3" data-testid="hs-review">
                        <p className="text-sm font-medium text-hold">Which code should the origin test use?</p>
                        <p className="mt-1 text-xs leading-5 text-foreground/80">{suggestion.rationale}</p>
                        <div className="mt-3 space-y-2">
                          {suggestion.alternatives.map((alternative) => {
                            const selected = classified.selectedHs === alternative.hsCode && classified.hsStatus === "approved";
                            return (
                              <button
                                key={alternative.hsCode}
                                type="button"
                                data-testid={`hs-choice-${alternative.hsCode.replace(".", "")}`}
                                className={`w-full rounded-md border px-3 py-2 text-left ${
                                  selected ? "border-primary bg-card" : "border-border bg-card/70"
                                }`}
                                onClick={() => onChoose(classified.line.id, alternative.hsCode)}
                              >
                                <span className="font-mono text-sm">{formatHs(alternative.hsCode)}</span>
                                <span className="ml-2 text-xs text-muted-foreground">
                                  {formatConfidence(alternative.confidence)}
                                </span>
                                <span className="mt-1 block text-xs leading-5 text-muted-foreground">{alternative.why}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {held.length > 0
            ? "The regulator line is under 0.85. Pick a code before you approve the filing pack. You can still open the origin grid."
            : "Every code is either confirmed or was above the review threshold."}
        </p>
        <Button data-testid="continue-origin" onClick={onContinue}>
          Open origin and duty
        </Button>
      </div>
    </div>
  );
}

function Confidence({ value }: { value: number }) {
  const held = value < CONFIDENCE_THRESHOLD;
  return (
    <div className="w-28">
      <div className="flex items-baseline justify-between">
        <span className={held ? "font-medium text-hold" : "font-medium text-pass"}>{formatConfidence(value)}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className={held ? "h-full bg-hold" : "h-full bg-pass"}
          style={{ width: `${Math.max(4, Math.round(value * 100))}%` }}
        />
      </div>
    </div>
  );
}

function Status({ classified }: { classified: ClassifiedLine }) {
  if (classified.hsStatus === "approved") {
    return <p className="text-sm text-pass">Approved · {formatHs(classified.selectedHs)}</p>;
  }
  if (classified.hsStatus === "needs_review") {
    return <p className="text-sm font-medium text-hold">Needs a person</p>;
  }
  return <p className="text-sm text-muted-foreground">Above threshold, not yet confirmed</p>;
}
