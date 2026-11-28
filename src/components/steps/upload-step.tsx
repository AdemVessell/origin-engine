"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DEMO_LINES, EXAMPLE_INVOICE_TEXT, TRADER } from "@/lib/demo-data";
import { parseShipmentCsv } from "@/lib/parse-csv";
import type { ProductLine } from "@/lib/types";

export function UploadStep({
  busy,
  onLoad,
}: {
  busy: boolean;
  onLoad: (lines: ProductLine[], source: string) => void;
}) {
  const [linesFile, setLinesFile] = useState<string | null>(null);
  const [bomFile, setBomFile] = useState<string | null>(null);
  const [linesName, setLinesName] = useState<string | null>(null);
  const [bomName, setBomName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [invoice, setInvoice] = useState(EXAMPLE_INVOICE_TEXT);
  const [parseNote, setParseNote] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);

  async function readFile(file: File, target: "lines" | "bom") {
    const text = await file.text();
    if (target === "lines") {
      setLinesFile(text);
      setLinesName(file.name);
    } else {
      setBomFile(text);
      setBomName(file.name);
    }
    setError(null);
  }

  function loadCsv() {
    if (!linesFile || !bomFile) {
      setError(
        "Choose both files: the lines CSV and the bill of materials CSV. Blank templates are linked under this box.",
      );
      return;
    }
    const parsed = parseShipmentCsv(linesFile, bomFile);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    onLoad(parsed.lines, "CSV");
  }

  async function parseInvoice() {
    setParsing(true);
    setParseNote(null);
    setError(null);
    try {
      const response = await fetch("/api/parse", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: invoice }),
      });
      const body = (await response.json()) as {
        error?: string;
        recognized?: boolean;
        message?: string;
        lines?: ProductLine[] | null;
      };
      if (!response.ok) throw new Error(body.error || "The invoice could not be read.");
      setParseNote(body.message ?? null);
      if (body.recognized && body.lines) onLoad(body.lines, "example invoice");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The invoice could not be read.");
    } finally {
      setParsing(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="space-y-4">
        <div>
          <h2 className="font-heading text-3xl tracking-tight">Load a shipment</h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
            {TRADER.name} is a synthetic Dubai trader. The shipment mixes UAE-made goods with one line that is only stored and repacked in Jebel Ali. That line cannot take UAE origin.
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-sm font-medium">Example ERP export</p>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            Five lines, eight materials, four markets. Classification runs through the local mock. No invoice leaves this machine.
          </p>
          <Button
            className="mt-4"
            size="lg"
            data-testid="load-example"
            disabled={busy}
            onClick={() => onLoad(DEMO_LINES, "example")}
          >
            {busy ? "Classifying…" : "Load the Al Noor shipment"}
          </Button>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-sm font-medium">Or upload the CSV pair</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Structured files are parsed in this browser and are not uploaded anywhere. Start from the{" "}
            <a className="underline underline-offset-2" href="/examples/template-lines.csv">
              lines template
            </a>
            {" and "}
            <a className="underline underline-offset-2" href="/examples/template-bom.csv">
              bill of materials template
            </a>
            , or use the filled Al Noor sample:{" "}
            <a className="underline underline-offset-2" href="/examples/al-noor-lines.csv">
              lines
            </a>
            {" · "}
            <a className="underline underline-offset-2" href="/examples/al-noor-bom.csv">
              bill of materials
            </a>
            .
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="block text-xs text-muted-foreground">
              Invoice lines
              <input
                className="mt-1 block w-full text-sm text-foreground"
                type="file"
                accept=".csv,text/csv"
                data-testid="csv-lines"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void readFile(file, "lines");
                }}
              />
              {linesName && <span className="mt-1 block text-foreground">{linesName}</span>}
            </label>
            <label className="block text-xs text-muted-foreground">
              Bill of materials
              <input
                className="mt-1 block w-full text-sm text-foreground"
                type="file"
                accept=".csv,text/csv"
                data-testid="csv-bom"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void readFile(file, "bom");
                }}
              />
              {bomName && <span className="mt-1 block text-foreground">{bomName}</span>}
            </label>
          </div>
          <Button className="mt-3" variant="outline" disabled={busy} onClick={loadCsv}>
            Classify this CSV
          </Button>
        </div>
        {error && (
          <p className="rounded-lg border border-fail/40 bg-fail-bg px-3 py-2 text-sm text-fail" role="alert">
            {error}
          </p>
        )}
      </section>
      <section className="rounded-xl border border-border bg-card p-4">
        <p className="text-sm font-medium">Unstructured invoice</p>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Free text is read by the configured provider. With the default mock, only the bundled example invoice is recognized, and the text stays on this machine.
        </p>
        <textarea
          className="mt-3 h-64 w-full resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm leading-6"
          value={invoice}
          onChange={(event) => setInvoice(event.target.value)}
          data-testid="invoice-text"
        />
        <Button className="mt-3" variant="outline" disabled={parsing || busy} onClick={() => void parseInvoice()}>
          {parsing ? "Reading…" : "Parse this invoice"}
        </Button>
        {parseNote && <p className="mt-3 text-sm leading-6 text-muted-foreground">{parseNote}</p>}
      </section>
    </div>
  );
}
