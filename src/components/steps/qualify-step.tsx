"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { outcomeTone } from "@/components/labels";
import { MARKETS, marketById } from "@/lib/catalog";
import { formatHs } from "@/lib/hs";
import { formatAed } from "@/lib/money";
import { narrate } from "@/lib/narrate";
import { cellKey, type EvaluatedCell } from "@/lib/portfolio";
import type { ClassifiedLine, MarketId } from "@/lib/types";

export function QualifyStep({
  lines,
  cells,
  selected,
  onSelect,
  onContinue,
}: {
  lines: ClassifiedLine[];
  cells: EvaluatedCell[];
  selected: { lineId: string; marketId: MarketId } | null;
  onSelect: (lineId: string, marketId: MarketId) => void;
  onContinue: () => void;
}) {
  const selectedCell = selected
    ? cells.find((cell) => cell.origin.lineId === selected.lineId && cell.origin.marketId === selected.marketId)
    : undefined;
  const selectedLine = lines.find((line) => line.line.id === selected?.lineId);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-heading text-3xl tracking-tight">Origin and duty</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Each cell is a product-specific rule for one market. The tests run in the rules engine. Annual figures are example preference in AED, and only qualifying cells are counted in the headline.
          </p>
        </div>
        {lines.some((line) => line.line.id === "AN-RIC-1006") && (
          <Button
            variant="outline"
            data-testid="show-reexport"
            onClick={() => onSelect("AN-RIC-1006", "ID")}
          >
            Show the re-export refusal
          </Button>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[860px] border-collapse text-left">
          <thead>
            <tr className="border-b border-border text-xs tracking-wide text-muted-foreground uppercase">
              <th className="px-3 py-3 font-medium">Catalogue</th>
              {MARKETS.map((market) => (
                <th key={market.id} className="px-2 py-3 font-medium">
                  <span className="block text-sm tracking-normal text-foreground normal-case">{market.name}</span>
                  <span className="mt-0.5 block font-normal normal-case">{market.agreement}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.map((classified) => (
              <tr key={classified.line.id} className="border-b border-border align-top last:border-0">
                <th className="max-w-[220px] px-3 py-3 text-left font-normal">
                  <span className="block text-sm font-medium">{classified.line.sku}</span>
                  <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                    {classified.line.description}
                  </span>
                  <span className="mt-1 block font-mono text-xs">{formatHs(classified.selectedHs)}</span>
                  {classified.hsStatus !== "approved" && (
                    <span className="mt-1 block text-xs text-hold">HS not confirmed</span>
                  )}
                </th>
                {MARKETS.map((market) => {
                  const cell = cells.find(
                    (item) => item.origin.lineId === classified.line.id && item.origin.marketId === market.id,
                  );
                  const active = selected?.lineId === classified.line.id && selected.marketId === market.id;
                  return (
                    <td key={market.id} className="px-2 py-2">
                      {cell ? (
                        <button
                          type="button"
                          data-testid={`cell-${classified.line.id}-${market.id}`}
                          aria-pressed={active}
                          onClick={() => onSelect(classified.line.id, market.id)}
                          className={`h-full w-full rounded-lg border px-2.5 py-2 text-left ${cellClass(cell, classified.hsStatus !== "approved", active)}`}
                        >
                          <CellCopy cell={cell} />
                        </button>
                      ) : (
                        <span className="text-xs text-muted-foreground">Not a target</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedCell && selectedLine && (
        <Trace
          line={selectedLine}
          cell={selectedCell}
          traceKey={cellKey(selectedCell.origin.lineId, selectedCell.origin.marketId)}
        />
      )}

      <div className="flex justify-end">
        <Button data-testid="continue-evidence" onClick={onContinue}>
          Open the evidence pack
        </Button>
      </div>
    </div>
  );
}

function cellClass(cell: EvaluatedCell, provisional: boolean, active: boolean): string {
  const refused = cell.origin.reasonCode === "reexport_no_substantial_transformation";
  const tone = refused || !cell.origin.eligible ? "border-fail/30 bg-fail-bg" : "border-pass/30 bg-pass-bg";
  const dash = provisional ? "border-dashed" : "";
  const ring = active ? "ring-2 ring-primary" : "hover:ring-1 hover:ring-primary/40";
  return `${tone} ${dash} ${ring}`;
}

function CellCopy({ cell }: { cell: EvaluatedCell }) {
  const refused = cell.origin.reasonCode === "reexport_no_substantial_transformation";
  const title = refused ? "Not eligible" : cell.origin.eligible ? "Qualifies" : "No preference";
  let amount = "—";
  if (cell.origin.eligible && cell.saving.savingAnnualAed > 0) {
    const label = cell.quantityBasis === "full_volume_scenario" ? " full-volume scenario" : "";
    amount = `${formatAed(cell.saving.savingAnnualAed)} / year${label}`;
  }
  else if (cell.origin.eligible) amount = "No duty gap";
  else if (cell.saving.foregoneAnnualAed > 0) amount = "Not claimable";
  return (
    <>
      <span className={`block text-xs font-medium tracking-wide uppercase ${refused || !cell.origin.eligible ? "text-fail" : "text-pass"}`}>
        {title}
      </span>
      <span className="mt-1 block text-sm font-medium">{amount}</span>
      <span className="mt-1 block text-[11px] leading-4 text-foreground/80">{cell.origin.summary}</span>
    </>
  );
}

function Trace({
  line,
  cell,
  traceKey,
}: {
  line: ClassifiedLine;
  cell: EvaluatedCell;
  traceKey: string;
}) {
  const [note, setNote] = useState<{ signature: string; text: string; provider: string } | null>(null);
  const signature = `${traceKey}|${cell.origin.summary}|${cell.saving.savingAnnualAed}`;
  const visible = note?.signature === signature ? note : null;

  useEffect(() => {
    let cancelled = false;
    const origin = cell.origin;
    void fetch("/api/explain", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ result: origin }),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("explain failed");
        return response.json() as Promise<{ explanation: string; providerId: string }>;
      })
      .then((body) => {
        if (cancelled) return;
        setNote({ signature, text: body.explanation, provider: body.providerId });
      })
      .catch(() => {
        if (!cancelled) setNote({ signature, text: narrate(origin), provider: "mock" });
      });
    return () => {
      cancelled = true;
    };
  }, [signature, cell.origin]);

  const market = marketById(cell.origin.marketId);
  return (
    <section className="rounded-xl border border-border bg-card p-4" data-testid="trace">
      <p className="text-xs tracking-wide text-muted-foreground uppercase">
        {line.line.sku} · {market.name} · {formatHs(cell.origin.outputHs)}
      </p>
      <h3 className="mt-1 font-heading text-2xl tracking-tight">{cell.origin.summary}</h3>
      {cell.tariff && (
        <p className="mt-2 text-sm text-muted-foreground">
          {cell.quantityBasis === "full_volume_scenario" ? "Full-volume scenario. " : ""}
          Example tariff {formatAed(cell.saving.savingAnnualAed)} a year on {cell.saving.annualQuantity.toLocaleString("en-US")} units.
          MFN {cell.tariff.mfnPercent}% · preference {cell.tariff.preferentialPercent}%. {cell.tariff.citation}
        </p>
      )}
      <ol className="mt-4 space-y-2">
        {cell.origin.trace.map((step, index) => (
          <li key={step.id} className={`rounded-lg border-l-4 px-3 py-2 ${outcomeTone(step.outcome)}`}>
            <p className="text-sm font-medium">
              {index + 1}. {step.title}
              <span className="ml-2 text-xs font-normal tracking-wide text-muted-foreground uppercase">{step.outcome}</span>
            </p>
            <p className="mt-1 text-sm leading-6">{step.detail}</p>
            {step.bullets && step.bullets.length > 0 && (
              <ul className="mt-1 list-disc pl-5 text-sm leading-6 text-foreground/80">
                {step.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
      {visible && (
        <div className="mt-4 border-t border-border pt-3">
          <p className="text-xs tracking-wide text-muted-foreground uppercase">
            Desk note · {visible.provider === "mock" ? "mock model, written from the trace" : visible.provider}
          </p>
          <p className="mt-1 text-sm leading-6">{visible.text}</p>
        </div>
      )}
    </section>
  );
}
