#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

/**
 * Re-run under tsx so this file can import the TypeScript engine.
 * The first process only uses Node builtins. The engine runs in the child.
 */
if (!process.execArgv.some((arg) => arg.includes("tsx"))) {
  const child = spawnSync(process.execPath, ["--import", "tsx", ...process.argv.slice(1)], {
    stdio: "inherit",
  });
  process.exit(child.status === null ? 1 : child.status);
}

const { MARKETS } = await import("./src/lib/catalog.ts");
const { DEMO_LINES } = await import("./src/lib/demo-data.ts");
const { confirmedHsClassification } = await import("./src/lib/hs.ts");
const { formatAed, formatConfidence } = await import("./src/lib/money.ts");
const { parseShipmentCsv } = await import("./src/lib/parse-csv.ts");
const { evaluatePortfolio, summarizePortfolio } = await import("./src/lib/portfolio.ts");
const { getProvider } = await import("./src/lib/llm.ts");
const { CONFIDENCE_THRESHOLD, hsNeedsReview } = await import("./src/lib/types.ts");

const USAGE = `Usage:
  node cli.mjs check <lines.csv> [--bom bom.csv] [--markets IN,ID,TR,AU] --json out.json --md out.md
  node cli.mjs demo

Use optional hs_code in the lines CSV for a human-confirmed finished HS code.
Use one row per destination to include those quantities in a combined total.
The default model is local. No network call is made unless ORIGIN_LLM=openai.`;

try {
  const parsed = parseArgs(process.argv.slice(2));
  if (parsed.command === "demo") {
    const report = await buildReport(DEMO_LINES, null);
    process.stdout.write(`${renderText(report)}\n`);
    if (parsed.json) writeFileSync(parsed.json, `${JSON.stringify(reportToJson(report), null, 2)}\n`);
    if (parsed.md) writeFileSync(parsed.md, renderMarkdown(report));
  } else if (parsed.command === "check") {
    if (!parsed.lines) throw new Error(`check needs a lines CSV.\n${USAGE}`);
    if (!parsed.json || !parsed.md) throw new Error(`check needs --json and --md.\n${USAGE}`);
    const linesCsv = readFileSync(parsed.lines, "utf8");
    const bomCsv = parsed.bom
      ? readFileSync(parsed.bom, "utf8")
      : "line_id,material_id,description,hs_code,value_aed,originating,origin_country\n";
    const shipment = parseShipmentCsv(linesCsv, bomCsv);
    if (!shipment.ok) throw new Error(shipment.error);
    const report = await buildReport(shipment.lines, parsed.markets);
    process.stdout.write(`${renderText(report)}\n`);
    writeFileSync(parsed.json, `${JSON.stringify(reportToJson(report), null, 2)}\n`);
    writeFileSync(parsed.md, renderMarkdown(report));
  } else {
    throw new Error(USAGE);
  }
} catch (error) {
  const message = error instanceof Error ? error.message : "The command failed.";
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

async function buildReport(lines, markets) {
  const allowed = markets ?? MARKETS.map((market) => market.id);
  const provider = getProvider();
  const classified = [];
  for (const line of lines) {
    const confirmed = confirmedHsClassification(line);
    if (confirmed) {
      classified.push(confirmed);
      continue;
    }
    const suggestion = await provider.classifyHs({
      id: line.id,
      description: line.description,
      process: line.process,
    });
    classified.push({
      line,
      suggestion,
      selectedHs: suggestion.hsCode,
      hsStatus: hsNeedsReview(suggestion.confidence) ? "needs_review" : "suggested",
      selectedBy: "model",
    });
  }
  const cells = evaluatePortfolio(classified).filter((cell) => allowed.includes(cell.origin.marketId));
  const summary = summarizePortfolio(classified, cells);
  return { provider, classified, cells, summary, markets: allowed };
}

function renderAnnual(summary) {
  if (summary.indicativeAnnualAed !== null) {
    return [`Annual preference: ${formatAed(summary.indicativeAnnualAed)}`];
  }
  return [
    "Annual preference: withheld pending destination allocation.",
    `Allocated rows only: ${formatAed(summary.allocatedAnnualAed)} annually.`,
    `Full-volume scenarios, do not add across destinations: ${summary.allocationRequiredLineIds.join(", ")}.`,
  ];
}

function renderText(report) {
  const lines = [
    "Origin Engine",
    "EXAMPLE DATA — not an official tariff, rule, or certificate. Not for filing.",
    `Model: ${report.provider.id}${report.provider.sendsDataOffBox ? " (external)" : " (local)"}`,
    "",
    "HS codes",
  ];
  for (const item of report.classified) {
    const review = item.hsStatus === "needs_review";
    const source = item.suggestion
      ? `confidence ${formatConfidence(item.suggestion.confidence)}${review ? "  needs human review" : ""}`
      : "confirmed by user";
    lines.push(`  ${item.line.sku}  ${item.selectedHs}  ${source}`);
  }
  lines.push("", "Grid", headerRow(report.markets));
  for (const item of report.classified) {
    lines.push(item.line.sku.padEnd(16) + report.markets.map((marketId) => cellText(report, item.line.id, marketId)).join(""));
  }
  lines.push(
    "",
    ...renderAnnual(report.summary),
    `Awaiting HS review (allocated rows): ${formatAed(report.summary.reviewAnnualAed)}`,
    `Re-export refusals: ${report.summary.refusedReexportCells}`,
    "",
    "Re-export refusals",
  );
  const refusals = report.cells.filter(
    (cell) => cell.origin.reasonCode === "reexport_no_substantial_transformation",
  );
  if (refusals.length === 0) lines.push("  None.");
  for (const cell of refusals) {
    lines.push(`  ${cell.origin.lineId}  ${cell.origin.marketId}  ${cell.origin.summary}`);
  }
  const held = report.classified.filter((item) => item.hsStatus === "needs_review");
  lines.push("", `HS lines below ${CONFIDENCE_THRESHOLD.toFixed(2)}`, held.length === 0 ? "  None." : "");
  for (const item of held) {
    lines.push(
      `  ${item.line.sku} needs human review (${formatConfidence(item.suggestion.confidence)}, suggested ${item.selectedHs})`,
    );
  }
  return lines.join("\n");
}

function renderMarkdown(report) {
  const head = ["| Catalogue |", ...report.markets.map((id) => ` ${id} |`)].join("");
  const rule = ["| --- |", ...report.markets.map(() => " --- |")].join("");
  const rows = report.classified.map((item) => {
    const cells = report.markets.map((marketId) => ` ${cellText(report, item.line.id, marketId).trim()} |`);
    return `| ${item.line.sku} |${cells.join("")}`;
  });
  const held = report.classified.filter((item) => item.hsStatus === "needs_review");
  return [
    "# Origin Engine",
    "",
    "EXAMPLE DATA. Not for filing.",
    "",
    ...renderAnnual(report.summary).flatMap((line) => [line, ""]),
    "",
    `Awaiting HS review (allocated rows): ${formatAed(report.summary.reviewAnnualAed)}`,
    "",
    head,
    rule,
    ...rows,
    "",
    "## Re-export refusals",
    "",
    ...report.cells
      .filter((cell) => cell.origin.reasonCode === "reexport_no_substantial_transformation")
      .map((cell) => `- ${cell.origin.lineId} ${cell.origin.marketId}: ${cell.origin.summary}`),
    "",
    "## Needs human review",
    "",
    ...(held.length
      ? held.map(
          (item) =>
            `- ${item.line.sku} confidence ${formatConfidence(item.suggestion.confidence)} suggested ${item.selectedHs}`,
        )
      : ["- None."]),
    "",
    "## User-confirmed finished HS codes",
    "",
    ...report.classified.filter((item) => item.selectedBy === "human")
      .map((item) => `- ${item.line.sku} ${item.selectedHs}`),
    "",
  ].join("\n");
}

function reportToJson(report) {
  return {
    exampleData: true,
    provider: report.provider.id,
    sendsDataOffBox: report.provider.sendsDataOffBox && report.classified.some((item) => item.suggestion !== null),
    threshold: CONFIDENCE_THRESHOLD,
    markets: report.markets,
    headlineAnnualAed: report.summary.indicativeAnnualAed,
    allocatedAnnualAed: report.summary.allocatedAnnualAed,
    allocationRequiredLineIds: report.summary.allocationRequiredLineIds,
    reviewAnnualAed: report.summary.reviewAnnualAed,
    qualifyingCells: report.summary.qualifyingCells,
    reexportRefusals: report.summary.refusedReexportCells,
    classifications: report.classified.map((item) => ({
      lineId: item.line.id,
      hsCode: item.selectedHs,
      selectedBy: item.selectedBy,
      status: item.hsStatus,
      confidence: item.suggestion?.confidence ?? null,
    })),
    needsReview: report.classified
      .filter((item) => item.hsStatus === "needs_review")
      .map((item) => ({
        id: item.line.id,
        sku: item.line.sku,
        hsCode: item.selectedHs,
        confidence: item.suggestion.confidence,
      })),
    cells: report.cells.map((cell) => ({
      lineId: cell.origin.lineId,
      marketId: cell.origin.marketId,
      eligible: cell.origin.eligible,
      summary: cell.origin.summary,
      reasonCode: cell.origin.reasonCode,
      quantityBasis: cell.quantityBasis,
      annualAed: cell.saving.savingAnnualAed,
    })),
  };
}

function headerRow(markets) {
  return `${"Catalogue".padEnd(16)}${markets.map((id) => id.padEnd(28)).join("")}`;
}

function cellText(report, lineId, marketId) {
  const cell = report.cells.find((item) => item.origin.lineId === lineId && item.origin.marketId === marketId);
  if (!cell) return "—".padEnd(28);
  if (cell.origin.reasonCode === "reexport_no_substantial_transformation") return "Not eligible".padEnd(28);
  if (cell.origin.reasonCode === "missing_material_evidence") return "Held: missing materials".padEnd(28);
  if (cell.origin.reasonCode === "incomplete_hs") return "Held: finished HS needed".padEnd(28);
  if (cell.origin.eligible) return `Qualifies ${formatAed(cell.saving.savingAnnualAed)}`.padEnd(28);
  return "No preference".padEnd(28);
}

function parseArgs(argv) {
  const [command, ...rest] = argv;
  const result = { command, lines: null, bom: null, markets: null, json: null, md: null };
  const positional = [];
  for (let index = 0; index < rest.length; index += 1) {
    const arg = rest[index];
    if (arg === "--bom") result.bom = requireValue(rest, (index += 1), arg);
    else if (arg === "--markets") result.markets = parseMarkets(requireValue(rest, (index += 1), arg));
    else if (arg === "--json") result.json = requireValue(rest, (index += 1), arg);
    else if (arg === "--md") result.md = requireValue(rest, (index += 1), arg);
    else if (arg.startsWith("--")) throw new Error(`Unknown option ${arg}.\n${USAGE}`);
    else positional.push(arg);
  }
  result.lines = positional[0] ?? null;
  if (positional.length > 1) throw new Error(`Unexpected argument ${positional[1]}.\n${USAGE}`);
  return result;
}

function requireValue(rest, index, flag) {
  const value = rest[index];
  if (!value || value.startsWith("--")) throw new Error(`${flag} needs a value.\n${USAGE}`);
  return value;
}

function parseMarkets(value) {
  const known = new Set(MARKETS.map((market) => market.id));
  const ids = value.split(",").map((item) => item.trim()).filter(Boolean);
  if (ids.length === 0) throw new Error(`--markets needs at least one of IN, ID, TR, AU.\n${USAGE}`);
  for (const id of ids) {
    if (!known.has(id)) throw new Error(`Unknown market ${id}. Use IN, ID, TR, or AU.`);
  }
  return ids;
}
