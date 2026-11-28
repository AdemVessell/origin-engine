import { findByPrefix, EXAMPLE_RULES, EXAMPLE_TARIFFS } from "./catalog";
import { evaluateOrigin } from "./origin-engine";
import { roundAed } from "./money";
import { computeSaving, sumAnnualSavings } from "./savings";
import type {
  ClassifiedLine,
  DutySaving,
  MarketId,
  OriginResult,
  ProductRule,
  TariffRate,
} from "./types";

export interface EvaluatedCell {
  origin: OriginResult;
  saving: DutySaving;
  rule: ProductRule | null;
  tariff: TariffRate | null;
  quantityBasis: "allocated" | "full_volume_scenario";
}

export function cellKey(lineId: string, marketId: MarketId): string {
  return `${lineId}::${marketId}`;
}

export function evaluatePortfolio(
  lines: ClassifiedLine[],
  rules: ProductRule[] = EXAMPLE_RULES,
  tariffs: TariffRate[] = EXAMPLE_TARIFFS,
): EvaluatedCell[] {
  const cells: EvaluatedCell[] = [];
  for (const classified of lines) {
    const quantityBasis = classified.line.markets.length > 1 ? "full_volume_scenario" : "allocated";
    for (const marketId of classified.line.markets) {
      const rule = findByPrefix(rules, marketId, classified.selectedHs);
      const tariff = findByPrefix(tariffs, marketId, classified.selectedHs);
      const origin = evaluateOrigin({
        line: classified.line,
        outputHs: classified.selectedHs,
        marketId,
        rule,
      });
      const saving = computeSaving({
        lineId: classified.line.id,
        marketId,
        qualifies: origin.eligible,
        tariffFound: Boolean(tariff),
        mfnPercent: tariff?.mfnPercent ?? 0,
        preferentialPercent: tariff?.preferentialPercent ?? 0,
        unitCustomsValueAed: classified.line.unitCustomsValueAed,
        annualQuantity: classified.line.annualQuantity,
        shipmentQuantity: classified.line.shipmentQuantity,
      });
      cells.push({ origin, saving, rule, tariff, quantityBasis });
    }
  }
  return cells;
}

export interface QualificationChange {
  lineId: string;
  sku: string;
  description: string;
  marketId: MarketId;
  beforeSummary: string;
  afterSummary: string;
  savingBeforeAed: number;
  savingAfterAed: number;
}

export function qualificationChanges(
  before: EvaluatedCell[],
  after: EvaluatedCell[],
  lines: ClassifiedLine[],
): { stopped: QualificationChange[]; started: QualificationChange[] } {
  const afterByKey = new Map(
    after.map((cell) => [cellKey(cell.origin.lineId, cell.origin.marketId), cell]),
  );
  const stopped: QualificationChange[] = [];
  const started: QualificationChange[] = [];
  for (const prior of before) {
    const next = afterByKey.get(cellKey(prior.origin.lineId, prior.origin.marketId));
    if (!next || prior.origin.eligible === next.origin.eligible) continue;
    const line = lines.find((item) => item.line.id === prior.origin.lineId);
    const change: QualificationChange = {
      lineId: prior.origin.lineId,
      sku: line?.line.sku ?? prior.origin.lineId,
      description: line?.line.description ?? "",
      marketId: prior.origin.marketId,
      beforeSummary: prior.origin.summary,
      afterSummary: next.origin.summary,
      savingBeforeAed: prior.saving.savingAnnualAed,
      savingAfterAed: next.saving.savingAnnualAed,
    };
    if (prior.origin.eligible && !next.origin.eligible) stopped.push(change);
    if (!prior.origin.eligible && next.origin.eligible) started.push(change);
  }
  return { stopped, started };
}

export interface PortfolioSummary {
  indicativeAnnualAed: number | null;
  allocatedAnnualAed: number;
  allocationRequiredLineIds: string[];
  /** Allocated qualifying preference on an HS code under the review threshold. */
  reviewAnnualAed: number;
  foregoneAnnualAed: number;
  qualifyingCells: number;
  refusedReexportCells: number;
  failedRuleCells: number;
  reviewLines: number;
  unapprovedLines: number;
}

export function summarizePortfolio(
  lines: ClassifiedLine[],
  cells: EvaluatedCell[],
): PortfolioSummary {
  const reviewIds = new Set(
    lines.filter((line) => line.hsStatus === "needs_review").map((line) => line.line.id),
  );
  let reviewAnnualAed = 0;
  let foregoneAnnualAed = 0;
  let qualifyingCells = 0;
  let refusedReexportCells = 0;
  let failedRuleCells = 0;
  const allocated = cells.filter((cell) => cell.quantityBasis === "allocated");
  const allocationRequiredLineIds = [...new Set(
    cells.filter((cell) => cell.quantityBasis === "full_volume_scenario").map((cell) => cell.origin.lineId),
  )];
  const allocatedAnnualAed = sumAnnualSavings(allocated.map((cell) => cell.saving));
  for (const cell of cells) {
    const allocatedCell = cell.quantityBasis === "allocated";
    if (cell.origin.eligible) {
      qualifyingCells += 1;
      if (allocatedCell && reviewIds.has(cell.origin.lineId)) reviewAnnualAed += cell.saving.savingAnnualAed;
    } else if (cell.origin.reasonCode === "reexport_no_substantial_transformation") {
      refusedReexportCells += 1;
      if (allocatedCell) foregoneAnnualAed += cell.saving.foregoneAnnualAed;
    } else {
      failedRuleCells += 1;
      if (allocatedCell) foregoneAnnualAed += cell.saving.foregoneAnnualAed;
    }
  }
  return {
    indicativeAnnualAed: allocationRequiredLineIds.length ? null : allocatedAnnualAed,
    allocatedAnnualAed,
    allocationRequiredLineIds,
    reviewAnnualAed: roundAed(reviewAnnualAed),
    foregoneAnnualAed: roundAed(foregoneAnnualAed),
    qualifyingCells,
    refusedReexportCells,
    failedRuleCells,
    reviewLines: reviewIds.size,
    unapprovedLines: lines.filter((line) => line.hsStatus !== "approved").length,
  };
}
