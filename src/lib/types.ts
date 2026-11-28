/** Shared domain types. Rates, rules, and companies elsewhere are example data. */

export const CONFIDENCE_THRESHOLD = 0.85;

export const EXAMPLE_BANNER =
  "EXAMPLE DATA — not an official tariff, rule of origin, or certificate. Not for filing.";

export type MarketId = "IN" | "ID" | "TR" | "AU";

export type ProcessKind =
  | "wholly_obtained"
  | "substantial_transformation"
  | "reexport";

export type HsStatus = "needs_review" | "suggested" | "approved";

export interface BomLine {
  id: string;
  description: string;
  hsCode: string;
  /** Value of this material in one finished unit, AED. */
  valueAed: number;
  originating: boolean;
  originCountry: string;
}

export interface ProductLine {
  id: string;
  sku: string;
  description: string;
  shipmentQuantity: number;
  /** Finished HS supplied and confirmed by the user. */
  confirmedHs?: string;
  /** Duty base per unit. In the example shipment this equals ex-works. */
  unitCustomsValueAed: number;
  annualQuantity: number;
  /** Contracted ex-works price per unit. Regional value content uses this. */
  exWorksAed: number;
  /** Labor, energy, and profit treated as originating cost, per unit. */
  directProcessingAed: number;
  process: ProcessKind;
  processNote: string;
  bom: BomLine[];
  markets: MarketId[];
}

export interface HsAlternative {
  hsCode: string;
  confidence: number;
  why: string;
}

export interface HsSuggestion {
  hsCode: string;
  confidence: number;
  rationale: string;
  alternatives: HsAlternative[];
}

export interface ClassifiedLine {
  line: ProductLine;
  suggestion: HsSuggestion | null;
  selectedHs: string;
  hsStatus: HsStatus;
  selectedBy: "model" | "human";
}

export interface Market {
  id: MarketId;
  name: string;
  agreement: string;
  scheduleNote: string;
}

export type ShiftLevel = "CC" | "CTH" | "CTSH";

export type RvcMethod = "build_down" | "build_up";

export interface AtomicTest {
  type: "WO" | ShiftLevel | "RVC";
  rvcMethod?: RvcMethod;
  /** Minimum regional value content, in percent. 40 means 40%. */
  rvcMin?: number;
}

/** Every atomic test must pass. Alternatives on a rule are OR. */
export interface RuleAlternative {
  label: string;
  allOf: AtomicTest[];
}

export interface ProductRule {
  marketId: MarketId;
  /** Longest matching digit prefix wins. */
  hsPrefix: string;
  title: string;
  alternatives: RuleAlternative[];
  /** Failing non-originating materials at or below this share of ex-works are ignored for a tariff-shift test. */
  deMinimisPercent: number;
  citation: string;
}

export interface TariffRate {
  marketId: MarketId;
  hsPrefix: string;
  mfnPercent: number;
  preferentialPercent: number;
  citation: string;
}

export type TraceOutcome = "pass" | "fail" | "info" | "skip";

export interface TraceStep {
  id: string;
  title: string;
  detail: string;
  bullets?: string[];
  outcome: TraceOutcome;
}

export type ReasonCode =
  | "reexport_no_substantial_transformation"
  | "wholly_obtained"
  | "wholly_obtained_conflict"
  | "rule_met"
  | "rule_not_met"
  | "no_rule"
  | "incomplete_hs"
  | "missing_material_evidence"
  | "inconsistent_value";

export type CertificatePath =
  | "moft_preferential"
  | "dubai_chamber_non_preferential"
  | "none";

export interface OriginResult {
  lineId: string;
  marketId: MarketId;
  outputHs: string;
  eligible: boolean;
  reasonCode: ReasonCode;
  /** One-sentence verdict. The re-export refusal uses the contest's phrase. */
  summary: string;
  certificatePath: CertificatePath;
  passedAlternative?: string;
  rvcBuildDown: number | null;
  rvcBuildUp: number | null;
  trace: TraceStep[];
  ruleCitation?: string;
  deMinimisPercent?: number;
}

export interface DutySaving {
  lineId: string;
  marketId: MarketId;
  qualifies: boolean;
  tariffFound: boolean;
  mfnPercent: number;
  preferentialPercent: number;
  unitCustomsValueAed: number;
  annualQuantity: number;
  shipmentQuantity: number;
  savingPerUnitAed: number;
  savingShipmentAed: number;
  savingAnnualAed: number;
  /** Preference that would exist if the line qualified. Zero when it does qualify. */
  foregoneAnnualAed: number;
}

export function hsNeedsReview(confidence: number): boolean {
  return confidence < CONFIDENCE_THRESHOLD;
}
