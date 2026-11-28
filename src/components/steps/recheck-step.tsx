"use client";

import { Button } from "@/components/ui/button";
import { marketById } from "@/lib/catalog";
import { formatAed } from "@/lib/money";
import type { QualificationChange } from "@/lib/portfolio";
import { WEEKLY_CHANGES } from "@/lib/recheck";

export function RecheckStep({
  applied,
  beforeAnnual,
  afterAnnual,
  stopped,
  started,
  onApply,
  onRestore,
}: {
  applied: boolean;
  beforeAnnual: number | null;
  afterAnnual: number | null;
  stopped: QualificationChange[];
  started: QualificationChange[];
  onApply: () => void;
  onRestore: () => void;
}) {
  const delta = beforeAnnual === null || afterAnnual === null ? null : afterAnnual - beforeAnnual;
  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-heading text-3xl tracking-tight">Weekly re-check</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          A simulated Monday. Two commercial changes land together. Every line is tested again in the rules engine. The model is not asked whether a line still qualifies.
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {WEEKLY_CHANGES.map((change) => (
          <article key={change.id} className="rounded-xl border border-border bg-card p-4">
            <h3 className="text-sm font-medium">{change.title}</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{change.detail}</p>
          </article>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button data-testid="apply-recheck" disabled={applied} onClick={onApply}>
          {applied ? "This week’s changes are applied" : "Apply this week’s changes"}
        </Button>
        {applied && (
          <Button variant="outline" onClick={onRestore}>
            Restore last week’s figures
          </Button>
        )}
      </div>

      {applied && (
        <section className="rounded-xl border border-hold/40 bg-hold-bg p-4" data-testid="recheck-alert" role="alert">
          <p className="text-xs tracking-wide text-hold uppercase">Qualification alert</p>
          <h3 className="mt-1 font-heading text-2xl tracking-tight">
            {stopped.length} stopped · {started.length} started
          </h3>
          {delta === null || beforeAnnual === null || afterAnnual === null ? (
            <p className="mt-1 text-sm">A combined saving requires quantities allocated by destination.</p>
          ) : (
            <p className="mt-1 text-sm">
              Indicative annual preference moved from {formatAed(beforeAnnual)} to {formatAed(afterAnnual)} ({delta >= 0 ? "+" : "−"}
              {formatAed(Math.abs(delta))}).
            </p>
          )}
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <ChangeList title="Stopped qualifying" items={stopped} tone="fail" />
            <ChangeList title="Started qualifying" items={started} tone="pass" />
          </div>
          {stopped.some((item) => item.lineId === "AN-LED-9405") && (
            <p className="mt-4 text-sm leading-6">
              The Indonesia luminaire still qualifies. Its example rule accepts a subheading change, and the imported parts still shift out of 9405 even though regional value content fell. The Australia luminaire still qualifies on a heading change. The basmati line is still not eligible: re-export, no substantial transformation. A previous filing approval is cleared, because the draft would no longer match these figures.
            </p>
          )}
        </section>
      )}
    </div>
  );
}

function ChangeList({
  title,
  items,
  tone,
}: {
  title: string;
  items: QualificationChange[];
  tone: "fail" | "pass";
}) {
  return (
    <div>
      <p className={`text-sm font-medium ${tone === "fail" ? "text-fail" : "text-pass"}`}>{title}</p>
      {items.length === 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">None.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {items.map((item) => (
            <li key={`${item.lineId}-${item.marketId}`} className="text-sm leading-6">
              <span className="font-medium">{item.sku}</span> · {marketById(item.marketId).name}
              <span className="mt-0.5 block text-muted-foreground">{item.afterSummary}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
