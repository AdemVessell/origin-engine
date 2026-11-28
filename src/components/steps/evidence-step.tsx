"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { renderCooDraft, renderEvidencePack } from "@/lib/evidence";
import { formatHs } from "@/lib/hs";
import type { EvaluatedCell } from "@/lib/portfolio";
import type { ClassifiedLine } from "@/lib/types";

export function EvidenceStep({
  lines,
  cells,
  filingApproved,
  filingApprovedAt,
  recheckApplied,
  onApproveFiling,
  onContinue,
}: {
  lines: ClassifiedLine[];
  cells: EvaluatedCell[];
  filingApproved: boolean;
  filingApprovedAt: string | null;
  recheckApplied: boolean;
  onApproveFiling: () => void;
  onContinue: () => void;
}) {
  const [doc, setDoc] = useState<"pack" | "coo">("pack");
  const [open, setOpen] = useState(false);
  const allApproved = lines.every((line) => line.hsStatus === "approved");
  const html = useMemo(() => {
    const input = { lines, cells, filingApproved, filingApprovedAt, recheckApplied };
    return doc === "pack" ? renderEvidencePack(input) : renderCooDraft(input);
  }, [doc, lines, cells, filingApproved, filingApprovedAt, recheckApplied]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-heading text-3xl tracking-tight">Evidence and approval</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          The pack records the arithmetic, the example citation, and the assumptions. The certificate is a draft for the UAE Ministry of Foreign Trade. Dubai Chamber remains the path for non-preferential and re-export certificates, and that path does not create CEPA preference. Nothing here is filed.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant={doc === "pack" ? "default" : "outline"} data-testid="show-pack" onClick={() => setDoc("pack")}>
          Evidence pack
        </Button>
        <Button variant={doc === "coo" ? "default" : "outline"} data-testid="show-coo" onClick={() => setDoc("coo")}>
          Certificate draft
        </Button>
        <Button variant="outline" onClick={() => downloadHtml(doc === "pack" ? "origin-evidence-pack.html" : "coo-draft.html", html)}>
          Download HTML
        </Button>
        <Button variant="outline" onClick={() => printHtml(html)}>
          Print or save as PDF
        </Button>
      </div>

      <iframe
        title={doc === "pack" ? "Evidence pack preview" : "Certificate of origin draft preview"}
        className="h-[640px] w-full rounded-xl border border-border bg-white"
        srcDoc={html}
        data-testid="document-preview"
      />

      <section className="rounded-xl border border-border bg-card p-4">
        <h3 className="font-heading text-xl">Human gates</h3>
        <ul className="mt-3 space-y-2 text-sm">
          {lines.map((line) => (
            <li key={line.line.id} className="flex items-start justify-between gap-3 border-b border-border py-2 last:border-0">
              <span>
                <span className="font-medium">{line.line.sku}</span>
                <span className="ml-2 font-mono text-xs">{formatHs(line.selectedHs)}</span>
              </span>
              <span className={line.hsStatus === "approved" ? "text-pass" : "text-hold"}>
                {line.hsStatus === "approved"
                  ? "HS approved"
                  : line.hsStatus === "needs_review"
                    ? "Waiting for an HS choice"
                    : "Confirm the suggestion"}
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button
            data-testid="approve-filing"
            disabled={!allApproved || filingApproved}
            onClick={() => setOpen(true)}
          >
            {filingApproved ? "Filing pack approved" : "Approve filing pack"}
          </Button>
          {!allApproved && (
            <p className="text-sm text-muted-foreground">Confirm every HS code before the draft can be approved.</p>
          )}
          {filingApproved && (
            <p className="text-sm text-pass" data-testid="filing-stamp">
              Approved locally {filingApprovedAt}. Nothing was submitted.
            </p>
          )}
        </div>
      </section>

      <div className="flex justify-end">
        <Button variant="outline" data-testid="continue-recheck" onClick={onContinue}>
          Run the weekly re-check
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Approve this draft?</DialogTitle>
            <DialogDescription>
              This records your approval on the local pack. Origin Engine will not send it to the Ministry of Foreign Trade, Dubai Chamber, or any customs system.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              data-testid="confirm-filing"
              onClick={() => {
                setOpen(false);
                onApproveFiling();
              }}
            >
              Approve, do not file
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function downloadHtml(filename: string, html: string) {
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function printHtml(html: string) {
  const frame = document.createElement("iframe");
  frame.setAttribute("title", "Print document");
  frame.style.position = "fixed";
  frame.style.width = "0";
  frame.style.height = "0";
  frame.style.border = "0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) return;
  doc.open();
  doc.write(html);
  doc.close();
  frame.contentWindow?.focus();
  frame.contentWindow?.print();
  window.setTimeout(() => frame.remove(), 1500);
}
