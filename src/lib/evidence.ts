import { ASSUMPTIONS, marketById } from "./catalog";
import { BUYERS, TRADER } from "./demo-data";
import { formatHs } from "./hs";
import { formatConfidence, formatPct, money } from "./money";
import { cellKey, type EvaluatedCell } from "./portfolio";
import type { ClassifiedLine, MarketId } from "./types";

export interface PackInput {
  lines: ClassifiedLine[];
  cells: EvaluatedCell[];
  filingApproved: boolean;
  filingApprovedAt: string | null;
  recheckApplied: boolean;
}

export function renderEvidencePack(input: PackInput): string {
  const sections = input.lines.map((classified) => renderLineSection(classified, input.cells)).join("");
  const approval = input.filingApproved
    ? `A reviewer marked this draft approved${input.filingApprovedAt ? ` at ${escapeHtml(input.filingApprovedAt)}` : ""}. Origin Engine did not submit it to the Ministry of Foreign Trade, Dubai Chamber, or any customs system.`
    : "This pack is not approved for submission. Origin Engine does not file it.";
  return documentShell({
    title: "Origin evidence pack",
    kicker: TRADER.shipmentId,
    body: `
      <p class="lead">${escapeHtml(TRADER.name)} · ${escapeHtml(TRADER.city)} · licence ${escapeHtml(TRADER.license)}</p>
      <p>${escapeHtml(approval)} ${input.recheckApplied ? "Figures below include this week's simulated supplier changes." : "Figures below are this shipment before the weekly re-check."}</p>
      ${sections}
      <h2>Assumptions</h2>
      <ol>${ASSUMPTIONS.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ol>
      <p class="foot">Prepared for ${escapeHtml(TRADER.contact)}. Example data only.</p>
    `,
  });
}

export function renderCooDraft(input: PackInput): string {
  const qualifying = input.lines.filter((classified) =>
    input.cells.some((cell) => cell.origin.lineId === classified.line.id && cell.origin.eligible),
  );
  const excluded = input.lines.filter((classified) => !qualifying.includes(classified));
  const rows = qualifying
    .map((classified) => {
      const cells = input.cells.filter((cell) => cell.origin.lineId === classified.line.id);
      const markets = cells
        .filter((cell) => cell.origin.eligible)
        .map((cell) => {
          const market = marketById(cell.origin.marketId);
          return `${market.name} (${cell.origin.passedAlternative ?? "originating"})`;
        })
        .join("; ");
      const pending = classified.hsStatus !== "approved" ? " — HS not yet approved, do not lodge" : "";
      return `<tr>
        <td>${escapeHtml(classified.line.description)}</td>
        <td>${escapeHtml(formatHs(classified.selectedHs))}</td>
        <td>${escapeHtml(String(classified.line.shipmentQuantity))}</td>
        <td>${escapeHtml(markets)}${escapeHtml(pending)}</td>
      </tr>`;
    })
    .join("");
  const excludedRows = excluded
    .map((classified) => {
      const sample = input.cells.find((cell) => cell.origin.lineId === classified.line.id);
      return `<li><strong>${escapeHtml(classified.line.sku)}</strong> — ${escapeHtml(sample?.origin.summary ?? "Excluded.")}</li>`;
    })
    .join("");
  const status = input.filingApproved
    ? "Human-approved draft. Not submitted. Origin Engine does not transmit applications."
    : "Draft only. Not approved and not submitted.";
  return documentShell({
    title: "Draft certificate of origin application",
    kicker: "Preferential CEPA · not lodged",
    body: `
      <p class="stamp">${escapeHtml(status)}</p>
      <p>Exporter and producer: ${escapeHtml(TRADER.name)}, ${escapeHtml(TRADER.city)}. Licence ${escapeHtml(TRADER.license)}. Invoice ${escapeHtml(TRADER.shipmentId)}, ${escapeHtml(TRADER.shipmentDate)}.</p>
      <p>Preferential certificates for UAE-origin goods are issued by the <strong>UAE Ministry of Foreign Trade</strong>. Dubai Chamber issues non-preferential and re-export certificates. A Chamber certificate does not confer CEPA preference. This page is a draft for the Ministry path. It has not been filed.</p>
      <h2>Goods the example engine treats as UAE originating</h2>
      <table>
        <thead><tr><th>Description</th><th>HS</th><th>Invoice qty</th><th>Markets and criterion</th></tr></thead>
        <tbody>${rows || `<tr><td colspan="4">No line qualifies.</td></tr>`}</tbody>
      </table>
      <h2>Excluded from the preferential draft</h2>
      <ul>${excludedRows || "<li>None.</li>"}</ul>
      <h2>Example consignees</h2>
      <ul>
        ${(["IN", "ID", "TR", "AU"] as MarketId[])
          .map((id) => `<li>${escapeHtml(marketById(id).name)}: ${escapeHtml(BUYERS[id].name)}, ${escapeHtml(BUYERS[id].city)}</li>`)
          .join("")}
      </ul>
      <h2>Draft declaration</h2>
      <p>The exporter records, for this draft only, that the goods marked as UAE originating meet the example origin criteria in the evidence pack. This sentence is not a legal declaration and has not been signed.</p>
      <p class="sign">Place: Dubai<br>Name: _______________________________<br>Date: _______________________________</p>
    `,
  });
}

function renderLineSection(classified: ClassifiedLine, cells: EvaluatedCell[]): string {
  const lineCells = cells.filter((cell) => cell.origin.lineId === classified.line.id);
  const bom = classified.line.bom
    .map(
      (item) => `<tr>
        <td>${escapeHtml(item.description)}</td>
        <td>${escapeHtml(formatHs(item.hsCode))}</td>
        <td>${escapeHtml(money(item.valueAed))}</td>
        <td>${item.originating ? "Originating" : "Non-originating"}</td>
        <td>${escapeHtml(item.originCountry)}</td>
      </tr>`,
    )
    .join("");
  const suggestion = classified.suggestion;
  const hsRecord = !suggestion
    ? `Finished code ${formatHs(classified.selectedHs)} confirmed by the user.`
    : classified.hsStatus === "approved"
      ? `Approved by the reviewer. Suggested code ${formatHs(suggestion.hsCode)} at confidence ${formatConfidence(suggestion.confidence)}. Selected code ${formatHs(classified.selectedHs)}.`
      : `Not yet approved. Suggested code ${formatHs(suggestion.hsCode)} at confidence ${formatConfidence(suggestion.confidence)}.`;
  const marketBlocks = lineCells
    .map((cell) => {
      const market = marketById(cell.origin.marketId);
      const trace = cell.origin.trace
        .map(
          (step) => `<li><strong>${escapeHtml(step.title)}</strong> (${step.outcome}) — ${escapeHtml(step.detail)}${
            step.bullets?.length
              ? `<ul>${step.bullets.map((bullet) => `<li>${escapeHtml(bullet)}</li>`).join("")}</ul>`
              : ""
          }</li>`,
        )
        .join("");
      const duty = !cell.saving.tariffFound
        ? "No example tariff is on file."
        : cell.origin.eligible
          ? `MFN ${formatPct(cell.saving.mfnPercent)}, preference ${formatPct(cell.saving.preferentialPercent)}. Annual saving ${money(cell.saving.savingAnnualAed)}.`
          : `If it had qualified, the example gap would be worth ${money(cell.saving.foregoneAnnualAed)} a year. That amount is not claimable.`;
      return `<h3>${escapeHtml(market.name)} · ${escapeHtml(market.agreement)}</h3>
        <p>${escapeHtml(cell.origin.summary)} ${escapeHtml(duty)}</p>
        <p class="cite">${escapeHtml(cell.origin.ruleCitation ?? market.scheduleNote)}</p>
        <ol>${trace}</ol>`;
    })
    .join("");
  return `<section>
    <h2>${escapeHtml(classified.line.sku)}</h2>
    <p>${escapeHtml(classified.line.description)}</p>
    <p>${escapeHtml(hsRecord)} ${escapeHtml(suggestion?.rationale ?? "")}</p>
    <p>Process: ${escapeHtml(classified.line.process)}. ${escapeHtml(classified.line.processNote)}</p>
    <p>Ex-works ${escapeHtml(money(classified.line.exWorksAed))} per unit. Direct processing ${escapeHtml(money(classified.line.directProcessingAed))}. Annual quantity ${classified.line.annualQuantity.toLocaleString("en-US")}. This invoice ${classified.line.shipmentQuantity.toLocaleString("en-US")}.</p>
    <table>
      <thead><tr><th>Material</th><th>HS</th><th>Value</th><th>Status</th><th>Country</th></tr></thead>
      <tbody>${bom || `<tr><td colspan="5">No materials. Wholly obtained, or no bill of materials.</td></tr>`}</tbody>
    </table>
    ${marketBlocks}
    <p class="key">${escapeHtml(cellKey(classified.line.id, classified.line.markets[0] ?? "IN"))}</p>
  </section>`;
}

function documentShell(input: { title: string; kicker: string; body: string }): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(input.title)} — ${escapeHtml(TRADER.shipmentId)}</title>
  <style>
    body { font-family: Georgia, "Times New Roman", serif; color: #1c1915; margin: 32px auto; max-width: 780px; line-height: 1.45; }
    body::before { content: "EXAMPLE DATA — NOT FOR FILING"; position: fixed; left: 0; right: 0; top: 38%; text-align: center; font-size: 42px; letter-spacing: 0.08em; color: rgba(140, 48, 36, 0.12); transform: rotate(-8deg); pointer-events: none; }
    h1 { font-weight: 500; font-size: 28px; margin-bottom: 0; }
    h2 { font-size: 18px; margin-top: 28px; }
    h3 { font-size: 15px; margin-bottom: 0; }
    .kicker { letter-spacing: 0.12em; text-transform: uppercase; font-family: "Source Sans 3", "Segoe UI", sans-serif; font-size: 12px; color: #6b5b45; }
    .stamp { border: 1px solid #8c3024; color: #8c3024; display: inline-block; padding: 6px 10px; font-family: "Source Sans 3", "Segoe UI", sans-serif; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; font-family: "Source Sans 3", "Segoe UI", sans-serif; font-size: 13px; margin: 8px 0 16px; }
    th, td { border-bottom: 1px solid #e4dccb; text-align: left; vertical-align: top; padding: 6px 8px 6px 0; }
    .cite { font-size: 13px; color: #5c5346; }
    .foot, .sign { margin-top: 24px; }
    .key { display: none; }
    @media print { body::before { position: absolute; } }
  </style>
</head>
<body>
  <p class="kicker">${escapeHtml(input.kicker)} · EXAMPLE DATA</p>
  <h1>${escapeHtml(input.title)}</h1>
  ${input.body}
</body>
</html>`;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
