import { formatHs } from "./hs";
import type { BomLine, MarketId, ProcessKind, ProductLine } from "./types";

const MARKETS: MarketId[] = ["IN", "ID", "TR", "AU"];

const LINE_HEADER = [
  "line_id",
  "sku",
  "description",
  "shipment_qty",
  "unit_customs_value_aed",
  "annual_qty",
  "ex_works_aed",
  "direct_processing_aed",
  "process",
  "process_note",
  "markets",
] as const;

const BOM_HEADER = [
  "line_id",
  "material_id",
  "description",
  "hs_code",
  "value_aed",
  "originating",
  "origin_country",
] as const;

export type ParseOutcome =
  | { ok: true; lines: ProductLine[] }
  | { ok: false; error: string };

const TEMPLATE_HINT =
  "Column names and one example row are in public/examples/template-lines.csv and public/examples/template-bom.csv.";

function fail(error: string): ParseOutcome {
  return { ok: false, error: `${error} ${TEMPLATE_HINT}` };
}

export function serializeShipment(lines: ProductLine[]): { linesCsv: string; bomCsv: string } {
  const lineRows = [[...LINE_HEADER, "hs_code"].join(",")];
  const bomRows = [BOM_HEADER.join(",")];
  for (const line of lines) {
    lineRows.push(
      [
        line.id,
        line.sku,
        csvCell(line.description),
        String(line.shipmentQuantity),
        String(line.unitCustomsValueAed),
        String(line.annualQuantity),
        String(line.exWorksAed),
        String(line.directProcessingAed),
        line.process,
        csvCell(line.processNote),
        line.markets.join("|"),
        line.confirmedHs ?? "",
      ].join(","),
    );
    for (const item of line.bom) {
      bomRows.push(
        [
          line.id,
          item.id,
          csvCell(item.description),
          item.hsCode,
          String(item.valueAed),
          item.originating ? "yes" : "no",
          csvCell(item.originCountry),
        ].join(","),
      );
    }
  }
  return { linesCsv: `${lineRows.join("\n")}\n`, bomCsv: `${bomRows.join("\n")}\n` };
}

export function parseShipmentCsv(linesCsv: string, bomCsv: string): ParseOutcome {
  const lineTable = parseTable(linesCsv);
  const bomTable = parseTable(bomCsv);
  if (!lineTable.ok) return fail(lineTable.error);
  if (!bomTable.ok) return fail(bomTable.error);
  const missingLine = LINE_HEADER.filter((column) => !lineTable.headers.includes(column));
  const missingBom = BOM_HEADER.filter((column) => !bomTable.headers.includes(column));
  if (missingLine.length > 0) {
    return fail(`The lines file is missing ${missingLine.join(", ")}.`);
  }
  if (missingBom.length > 0) {
    return fail(`The bill of materials is missing ${missingBom.join(", ")}.`);
  }
  if (lineTable.rows.length === 0) {
    return fail("The lines file has headers but no shipment rows.");
  }

  const bomByLine = new Map<string, BomLine[]>();
  for (const [index, row] of bomTable.rows.entries()) {
    const where = `Bill of materials row ${index + 2}`;
    const lineId = cell(row, "line_id");
    const value = numberCell(row, "value_aed");
    if (!lineId) return fail(`${where} has an empty line_id.`);
    if (value === null) return fail(`${where} (${lineId}) has a value_aed that is not a number.`);
    if (value < 0) return fail(`${where} (${lineId}) has a negative value_aed.`);
    const originating = cell(row, "originating").toLowerCase();
    if (originating !== "yes" && originating !== "no") {
      return fail(`${where}, material ${cell(row, "material_id") || "(unnamed)"}: originating must be yes or no.`);
    }
    const item: BomLine = {
      id: cell(row, "material_id"),
      description: cell(row, "description"),
      hsCode: cell(row, "hs_code"),
      valueAed: value,
      originating: originating === "yes",
      originCountry: cell(row, "origin_country"),
    };
    const list = bomByLine.get(lineId) ?? [];
    list.push(item);
    bomByLine.set(lineId, list);
  }

  const lines: ProductLine[] = [];
  const seen = new Set<string>();
  for (const [index, row] of lineTable.rows.entries()) {
    const where = `Lines file row ${index + 2}`;
    const lineId = cell(row, "line_id");
    if (!lineId) return fail(`${where} has an empty line_id.`);
    if (seen.has(lineId)) return fail(`${where} repeats line_id ${lineId}.`);
    seen.add(lineId);
    if (!cell(row, "description")) return fail(`${where} (${lineId}) has an empty description.`);
    const process = cell(row, "process");
    if (!isProcess(process)) {
      return fail(
        `${where} (${lineId}) has process "${process || "(blank)"}". Use wholly_obtained, substantial_transformation, or reexport.`,
      );
    }
    const markets = cell(row, "markets")
      .split("|")
      .map((item) => item.trim())
      .filter((item): item is MarketId => isMarket(item));
    const requested = cell(row, "markets").split("|").map((item) => item.trim()).filter(Boolean);
    if (markets.length === 0 || markets.length !== requested.length || new Set(markets).size !== markets.length) {
      return fail(`${where} (${lineId}) has markets "${cell(row, "markets") || "(blank)"}". Use IN, ID, TR, or AU, separated by |.`);
    }
    const confirmedHs = cell(row, "hs_code");
    if (confirmedHs && (!/^(?:\d{6}|\d{4}\.\d{2})$/.test(confirmedHs) || formatHs(confirmedHs) === "0000.00")) {
      return fail(`${where} (${lineId}) has an invalid confirmed hs_code. Use a six-digit finished HS code such as 7604.29, or leave it blank if unconfirmed.`);
    }
    const shipmentQuantity = numberCell(row, "shipment_qty");
    const unitCustomsValueAed = numberCell(row, "unit_customs_value_aed");
    const annualQuantity = numberCell(row, "annual_qty");
    const exWorksAed = numberCell(row, "ex_works_aed");
    const directProcessingAed = numberCell(row, "direct_processing_aed");
    if (shipmentQuantity === null) return fail(`${where} (${lineId}) has a shipment_qty that is not a number.`);
    if (unitCustomsValueAed === null) return fail(`${where} (${lineId}) has a unit_customs_value_aed that is not a number.`);
    if (annualQuantity === null) return fail(`${where} (${lineId}) has an annual_qty that is not a number.`);
    if (exWorksAed === null) return fail(`${where} (${lineId}) has an ex_works_aed that is not a number.`);
    if (directProcessingAed === null) return fail(`${where} (${lineId}) has a direct_processing_aed that is not a number.`);
    if (shipmentQuantity < 0 || unitCustomsValueAed < 0 || annualQuantity < 0 || exWorksAed < 0 || directProcessingAed < 0) {
      return fail(`${where} (${lineId}) has a negative quantity or value.`);
    }
    lines.push({
      id: cell(row, "line_id"),
      sku: cell(row, "sku"),
      description: cell(row, "description"),
      ...(confirmedHs ? { confirmedHs: formatHs(confirmedHs) } : {}),
      shipmentQuantity,
      unitCustomsValueAed,
      annualQuantity,
      exWorksAed,
      directProcessingAed,
      process,
      processNote: cell(row, "process_note"),
      bom: bomByLine.get(cell(row, "line_id")) ?? [],
      markets,
    });
  }
  for (const [lineId, items] of bomByLine) {
    if (!seen.has(lineId)) {
      return fail(`The bill of materials refers to line_id ${lineId}, which is not in the lines file.`);
    }
    if (items.some((item) => !item.id)) {
      return fail(`A material on ${lineId} has an empty material_id.`);
    }
  }
  return { ok: true, lines };
}

function isProcess(value: string): value is ProcessKind {
  return (
    value === "wholly_obtained" ||
    value === "substantial_transformation" ||
    value === "reexport"
  );
}

function isMarket(value: string): value is MarketId {
  return MARKETS.includes(value as MarketId);
}

function cell(row: Record<string, string>, key: string): string {
  return (row[key] ?? "").trim();
}

function numberCell(row: Record<string, string>, key: string): number | null {
  const text = cell(row, key);
  if (text === "") return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

function csvCell(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

function parseTable(csv: string):
  | { ok: true; headers: string[]; rows: Record<string, string>[] }
  | { ok: false; error: string } {
  const rows = parseRows(csv).filter((row) => row.some((cellValue) => cellValue.trim() !== ""));
  if (rows.length === 0) return { ok: false, error: "The CSV is empty." };
  const headers = rows[0].map((header) => header.trim());
  const records = rows.slice(1).map((row) => {
    const record: Record<string, string> = {};
    headers.forEach((header, index) => {
      record[header] = row[index] ?? "";
    });
    return record;
  });
  return { ok: true, headers, rows: records };
}

/** A small CSV reader. Supports quotes and commas inside quotes. */
export function parseRows(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const text = csv.replace(/^\uFEFF/, "");
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
      continue;
    }
    if (char === ",") {
      row.push(field);
      field = "";
      continue;
    }
    if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      continue;
    }
    field += char;
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}
