"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ClassifyStep } from "@/components/steps/classify-step";
import { EvidenceStep } from "@/components/steps/evidence-step";
import { QualifyStep } from "@/components/steps/qualify-step";
import { RecheckStep } from "@/components/steps/recheck-step";
import { UploadStep } from "@/components/steps/upload-step";
import { DEMO_LINES, TRADER } from "@/lib/demo-data";
import { confirmedHsClassification } from "@/lib/hs";
import { formatAed } from "@/lib/money";
import {
  evaluatePortfolio,
  qualificationChanges,
  summarizePortfolio,
} from "@/lib/portfolio";
import { applyWeeklyRecheck } from "@/lib/recheck";
import {
  CONFIDENCE_THRESHOLD,
  EXAMPLE_BANNER,
  hsNeedsReview,
  type ClassifiedLine,
  type HsSuggestion,
  type MarketId,
  type ProductLine,
} from "@/lib/types";

type Phase = "upload" | "classify" | "qualify" | "evidence" | "recheck";

const STEPS: { id: Phase; label: string; detail: string }[] = [
  { id: "upload", label: "Upload", detail: "Invoice and bill of materials" },
  { id: "classify", label: "HS codes", detail: "Ask a person under 0.85" },
  { id: "qualify", label: "Origin and duty", detail: "Rules engine, not the model" },
  { id: "evidence", label: "Evidence", detail: "Pack, draft, approval" },
  { id: "recheck", label: "Weekly re-check", detail: "What stops and starts" },
];

export function Desk() {
  const [phase, setPhase] = useState<Phase>("upload");
  const [classified, setClassified] = useState<ClassifiedLine[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [local, setLocal] = useState(true);
  const [selected, setSelected] = useState<{ lineId: string; marketId: MarketId } | null>(null);
  const [filing, setFiling] = useState<{ approved: boolean; at: string | null }>({
    approved: false,
    at: null,
  });
  const [recheck, setRecheck] = useState(false);

  const working = useMemo(() => {
    if (!classified) return null;
    if (!recheck) return classified;
    const adjusted = applyWeeklyRecheck(classified.map((item) => item.line));
    return classified.map((item) => ({
      ...item,
      line: adjusted.find((line) => line.id === item.line.id) ?? item.line,
    }));
  }, [classified, recheck]);

  const cells = useMemo(() => (working ? evaluatePortfolio(working) : []), [working]);
  const baselineCells = useMemo(
    () => (classified ? evaluatePortfolio(classified) : []),
    [classified],
  );
  const summary = working ? summarizePortfolio(working, cells) : null;
  const baselineSummary = classified ? summarizePortfolio(classified, baselineCells) : null;
  const changes = recheck && working
    ? qualificationChanges(baselineCells, cells, working)
    : { stopped: [], started: [] };

  async function loadShipment(lines: ProductLine[]) {
    setBusy(true);
    setError(null);
    setRecheck(false);
    setFiling({ approved: false, at: null });
    setSelected(null);
    try {
      const unresolved = lines.filter((line) => !line.confirmedHs);
      let suggestions: (HsSuggestion & { id: string })[] = [];
      let sendsDataOffBox = false;
      if (unresolved.length) {
        const response = await fetch("/api/classify", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ lines: unresolved.map((line) => ({
            id: line.id,
            description: line.description,
            process: line.process,
          })) }),
        });
        const body = (await response.json()) as {
          error?: string;
          sendsDataOffBox?: boolean;
          suggestions?: (HsSuggestion & { id: string })[];
        };
        if (!response.ok || !body.suggestions) {
          throw new Error(body.error || `Classification failed (${response.status}).`);
        }
        suggestions = body.suggestions;
        sendsDataOffBox = body.sendsDataOffBox === true;
      }
      setLocal(!sendsDataOffBox);
      const next = lines.map((line): ClassifiedLine => {
        const confirmed = confirmedHsClassification(line);
        if (confirmed) return confirmed;
        const suggestion = suggestions.find((item) => item.id === line.id);
        if (!suggestion) throw new Error(`No HS suggestion for ${line.id}.`);
        return {
          line,
          suggestion,
          selectedHs: suggestion.hsCode,
          hsStatus: hsNeedsReview(suggestion.confidence) ? "needs_review" as const : "suggested" as const,
          selectedBy: "model" as const,
        };
      });
      setClassified(next);
      const preferred = next.find((line) => line.line.id === "AN-ALU-7604") ?? next[0];
      setSelected({
        lineId: preferred.line.id,
        marketId: preferred.line.markets.includes("IN") ? "IN" : preferred.line.markets[0],
      });
      setPhase("classify");
    } catch (caught) {
      const offline = caught instanceof TypeError;
      setError(
        offline
          ? "Could not reach the local desk. Leave npm start running, then try again. Nothing was sent to a model."
          : caught instanceof Error
            ? caught.message
            : "Classification failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  function chooseHs(lineId: string, hsCode: string) {
    setClassified((current) =>
      current?.map((line) =>
        line.line.id === lineId
          ? { ...line, selectedHs: hsCode, hsStatus: "approved", selectedBy: "human" }
          : line,
      ) ?? null,
    );
    setFiling({ approved: false, at: null });
  }

  function approveConfident() {
    setClassified((current) =>
      current?.map((line) =>
          line.hsStatus === "suggested" && line.suggestion && line.suggestion.confidence >= CONFIDENCE_THRESHOLD
          ? { ...line, hsStatus: "approved", selectedBy: "human" }
          : line,
      ) ?? null,
    );
  }

  function approveFiling() {
    const stamp = new Intl.DateTimeFormat("en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Dubai",
    }).format(new Date());
    setFiling({ approved: true, at: `${stamp} Dubai time` });
  }

  const loadRef = useRef(loadShipment);
  useEffect(() => {
    loadRef.current = loadShipment;
  });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const queryDemo = new URLSearchParams(window.location.search).get("demo") === "1";
      let demo = queryDemo;
      if (!demo) {
        try {
          const response = await fetch("/api/boot");
          if (response.ok) {
            const body = (await response.json()) as { demo?: boolean };
            demo = body.demo === true;
          }
        } catch {
          demo = false;
        }
      }
      if (!cancelled && demo) await loadRef.current(DEMO_LINES);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [phase]);

  const notes = buildNotes({
    classified,
    local,
    filingApproved: filing.approved,
    recheck,
    reviewLines: summary?.reviewLines ?? 0,
  });

  return (
    <div className="min-h-screen">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 lg:px-6">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-md bg-primary font-heading text-lg text-primary-foreground italic">
              Oe
            </div>
            <div>
              <p className="font-heading text-2xl leading-none tracking-tight">Origin Engine</p>
              <p className="mt-1 text-xs text-muted-foreground">CEPA preference desk · UAE</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">EXAMPLE DATA</Badge>
            <Badge variant="secondary">{local ? "Mock model · local" : "External model"}</Badge>
            <Button
              variant="outline"
              size="sm"
              data-testid="reset-demo"
              disabled={busy}
              onClick={() => void loadShipment(DEMO_LINES)}
            >
              Reset demo
            </Button>
          </div>
        </div>
        <p className="border-t border-border px-4 py-2 text-center text-xs tracking-wide text-muted-foreground uppercase">
          {EXAMPLE_BANNER}
        </p>
      </header>

      <div className="mx-auto grid w-full min-w-0 max-w-7xl gap-6 px-4 py-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:px-6">
        <aside className="min-w-0 space-y-4">
          <nav className="flex max-w-full gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible" aria-label="Desk steps">
            {STEPS.map((step, index) => {
              const disabled = step.id !== "upload" && !classified;
              const active = phase === step.id;
              return (
                <button
                  key={step.id}
                  type="button"
                  data-testid={`step-${step.id}`}
                  disabled={disabled}
                  onClick={() => setPhase(step.id)}
                  className={`w-36 shrink-0 rounded-lg border px-3 py-2 text-left lg:w-auto ${
                    active ? "border-primary bg-card" : "border-transparent hover:bg-card"
                  } disabled:opacity-40`}
                >
                  <span className="text-xs text-muted-foreground">0{index + 1}</span>
                  <span className="mt-0.5 block text-sm font-medium">{step.label}</span>
                  <span className="block text-xs text-muted-foreground">{step.detail}</span>
                </button>
              );
            })}
          </nav>
          <div className="hidden rounded-xl border border-border bg-card p-3 lg:block">
            <p className="text-xs tracking-wide text-muted-foreground uppercase">Agent notes</p>
            <ul className="mt-2 space-y-2 text-sm leading-5">
              {notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </div>
        </aside>

        <main className="min-w-0 space-y-5">
          {summary && working && (
            <section className="rounded-xl border border-border bg-card px-4 py-4 sm:px-5" data-testid="savings-headline">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs tracking-wide text-muted-foreground uppercase">
                    Indicative annual duty preference
                  </p>
                  <p className="font-heading text-4xl tracking-tight sm:text-5xl">
                    {summary.indicativeAnnualAed === null ? "Allocation needed" : formatAed(summary.indicativeAnnualAed)}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {TRADER.name} · {TRADER.shipmentId}
                    {recheck ? " · this week’s changes applied" : ""}
                  </p>
                </div>
                <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
                  <Stat label="Qualifying cells" value={String(summary.qualifyingCells)} />
                  <Stat label="Re-export refusals" value={String(summary.refusedReexportCells)} />
                  <Stat label="Rule failures" value={String(summary.failedRuleCells)} />
                  <Stat label="HS in review" value={String(summary.reviewLines)} />
                </dl>
              </div>
              {summary.allocationRequiredLineIds.length > 0 && (
                <p className="mt-3 text-sm text-hold">
                  Multi-destination rows show separate full-volume scenarios. Allocate quantities to one row per destination for a combined total.
                  {" "}Allocated rows total {formatAed(summary.allocatedAnnualAed)} annually.
                </p>
              )}
              {summary.reviewAnnualAed > 0 && (
                <p className="mt-3 text-sm text-hold">
                  {formatAed(summary.reviewAnnualAed)} on allocated rows is waiting for HS review.
                </p>
              )}
            </section>
          )}

          {error && (
            <p className="rounded-lg border border-fail/40 bg-fail-bg px-3 py-2 text-sm text-fail" role="alert">
              {error}
            </p>
          )}

          {phase === "upload" && <UploadStep busy={busy} onLoad={(lines) => void loadShipment(lines)} />}
          {phase !== "upload" && !working && (
            <Empty onUpload={() => setPhase("upload")} />
          )}
          {phase === "classify" && working && (
            <ClassifyStep
              lines={working}
              locked={filing.approved}
              onChoose={chooseHs}
              onApproveConfident={approveConfident}
              onContinue={() => setPhase("qualify")}
            />
          )}
          {phase === "qualify" && working && (
            <QualifyStep
              lines={working}
              cells={cells}
              selected={selected}
              onSelect={(lineId, marketId) => setSelected({ lineId, marketId })}
              onContinue={() => setPhase("evidence")}
            />
          )}
          {phase === "evidence" && working && (
            <EvidenceStep
              lines={working}
              cells={cells}
              filingApproved={filing.approved}
              filingApprovedAt={filing.at}
              recheckApplied={recheck}
              onApproveFiling={approveFiling}
              onContinue={() => setPhase("recheck")}
            />
          )}
          {phase === "recheck" && working && baselineSummary && (
            <RecheckStep
              applied={recheck}
              beforeAnnual={baselineSummary.indicativeAnnualAed}
              afterAnnual={summary?.indicativeAnnualAed ?? baselineSummary.indicativeAnnualAed}
              stopped={changes.stopped}
              started={changes.started}
              onApply={() => {
                setRecheck(true);
                setFiling({ approved: false, at: null });
              }}
              onRestore={() => {
                setRecheck(false);
                setFiling({ approved: false, at: null });
              }}
            />
          )}

          <p className="text-xs leading-5 text-muted-foreground lg:hidden">{notes[0]}</p>
        </main>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

function Empty({ onUpload }: { onUpload: () => void }) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-card px-4 py-10 text-center">
      <p className="text-sm text-muted-foreground">Load a shipment before this step.</p>
      <Button className="mt-3" variant="outline" onClick={onUpload}>
        Back to upload
      </Button>
    </div>
  );
}

function buildNotes(input: {
  classified: ClassifiedLine[] | null;
  local: boolean;
  filingApproved: boolean;
  recheck: boolean;
  reviewLines: number;
}): string[] {
  const notes = [
    input.local
      ? "The mock model is on. Invoice text and HS suggestions stay on this machine."
      : "An external model is configured. Shipment text may leave this machine.",
  ];
  if (!input.classified) {
    notes.push("Waiting for an ERP export or the Al Noor example.");
    return notes;
  }
  notes.push(`Read ${input.classified.length} lines. Origin and duty are calculated in code.`);
  if (input.reviewLines > 0) {
    notes.push("One HS suggestion is under 0.85. I will not treat that code as final.");
  } else {
    notes.push("The HS review gate is clear.");
  }
  notes.push("Basmati that is only stored and repacked in Jebel Ali is refused before any product rule.");
  if (input.filingApproved) notes.push("You approved the draft. I did not file it.");
  if (input.recheck) notes.push("This week’s price changes are applied. Stopped and started lines are listed.");
  return notes;
}
