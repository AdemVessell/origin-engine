import { hsDigits } from "./hs";
import type {
  Market,
  MarketId,
  ProductRule,
  RuleAlternative,
  TariffRate,
} from "./types";

/** Example markets. Schedules are synthetic and labeled as such on every row. */

export const MARKETS: Market[] = [
  {
    id: "IN",
    name: "India",
    agreement: "UAE–India CEPA",
    scheduleNote: "Example schedule, modeled on a CEPA annex. Not the official tariff or rule.",
  },
  {
    id: "ID",
    name: "Indonesia",
    agreement: "UAE–Indonesia CEPA",
    scheduleNote: "Example schedule, modeled on a CEPA annex. Not the official tariff or rule.",
  },
  {
    id: "TR",
    name: "Türkiye",
    agreement: "Example CEPA-style schedule",
    scheduleNote: "Illustrative only. This prototype does not reproduce a UAE–Türkiye schedule.",
  },
  {
    id: "AU",
    name: "Australia",
    agreement: "UAE–Australia CEPA",
    scheduleNote: "Example schedule, modeled on a CEPA annex. Not the official tariff or rule.",
  },
];

export function marketById(id: MarketId): Market {
  const market = MARKETS.find((item) => item.id === id);
  if (!market) throw new Error(`Unknown market ${id}`);
  return market;
}

const DE_MINIMIS = 10;

function cth(): RuleAlternative {
  return { label: "CTH", allOf: [{ type: "CTH" }] };
}

function ctsh(): RuleAlternative {
  return { label: "CTSH", allOf: [{ type: "CTSH" }] };
}

function rvc(min: number): RuleAlternative {
  return {
    label: `RVC ${min}% build-down`,
    allOf: [{ type: "RVC", rvcMethod: "build_down", rvcMin: min }],
  };
}

function cthAndRvc(min: number): RuleAlternative {
  return {
    label: `CTH and RVC ${min}% build-down`,
    allOf: [
      { type: "CTH" },
      { type: "RVC", rvcMethod: "build_down", rvcMin: min },
    ],
  };
}

function cite(market: string, hs: string, text: string): string {
  return `EXAMPLE. Modeled on a CEPA product-specific rule, ${market} ${hs}: ${text}. Not an official schedule.`;
}

function rule(
  marketId: MarketId,
  hsPrefix: string,
  title: string,
  alternatives: RuleAlternative[],
  citation: string,
): ProductRule {
  return {
    marketId,
    hsPrefix,
    title,
    alternatives,
    deMinimisPercent: DE_MINIMIS,
    citation,
  };
}

export const EXAMPLE_RULES: ProductRule[] = [
  rule("IN", "760429", "CTH or RVC 40% build-down", [cth(), rvc(40)], cite("India", "7604.29", "change in tariff heading, or regional value content 40% by build-down")),
  rule("ID", "760429", "CTSH or RVC 35% build-down", [ctsh(), rvc(35)], cite("Indonesia", "7604.29", "change in tariff subheading, or regional value content 35% by build-down")),
  rule("TR", "760429", "RVC 45% build-down", [rvc(45)], cite("Türkiye example", "7604.29", "regional value content 45% by build-down")),
  rule("AU", "760429", "CTH", [cth()], cite("Australia", "7604.29", "change in tariff heading")),

  rule("IN", "940542", "RVC 40% build-down", [rvc(40)], cite("India", "9405.42", "regional value content 40% by build-down")),
  rule("ID", "940542", "CTSH or RVC 35% build-down", [ctsh(), rvc(35)], cite("Indonesia", "9405.42", "change in tariff subheading, or regional value content 35% by build-down")),
  rule("TR", "940542", "CTH and RVC 40% build-down", [cthAndRvc(40)], cite("Türkiye example", "9405.42", "change in tariff heading and regional value content 40% by build-down")),
  rule("AU", "940542", "CTH", [cth()], cite("Australia", "9405.42", "change in tariff heading")),

  rule("IN", "848180", "CTH or RVC 40% build-down", [cth(), rvc(40)], cite("India", "8481.80", "change in tariff heading, or regional value content 40% by build-down")),
  rule("ID", "848180", "CTSH or RVC 40% build-down", [ctsh(), rvc(40)], cite("Indonesia", "8481.80", "change in tariff subheading, or regional value content 40% by build-down")),
  rule("TR", "848180", "RVC 40% build-down", [rvc(40)], cite("Türkiye example", "8481.80", "regional value content 40% by build-down")),
  rule("AU", "848180", "CTH", [cth()], cite("Australia", "8481.80", "change in tariff heading")),

  rule("IN", "903289", "CTSH or RVC 40% build-down", [ctsh(), rvc(40)], cite("India", "9032.89", "change in tariff subheading, or regional value content 40% by build-down")),
  rule("ID", "903289", "CTH", [cth()], cite("Indonesia", "9032.89", "change in tariff heading")),
  rule("TR", "903289", "RVC 40% build-down", [rvc(40)], cite("Türkiye example", "9032.89", "regional value content 40% by build-down")),
  rule("AU", "903289", "CTH or RVC 40% build-down", [cth(), rvc(40)], cite("Australia", "9032.89", "change in tariff heading, or regional value content 40% by build-down")),

  rule("IN", "100630", "CTSH or RVC 40% build-down", [ctsh(), rvc(40)], cite("India", "1006.30", "change in tariff subheading, or regional value content 40% by build-down")),
  rule("ID", "100630", "CTSH or RVC 40% build-down", [ctsh(), rvc(40)], cite("Indonesia", "1006.30", "change in tariff subheading, or regional value content 40% by build-down")),
  rule("TR", "100630", "CTSH or RVC 40% build-down", [ctsh(), rvc(40)], cite("Türkiye example", "1006.30", "change in tariff subheading, or regional value content 40% by build-down")),
  rule("AU", "100630", "CTSH or RVC 40% build-down", [ctsh(), rvc(40)], cite("Australia", "1006.30", "change in tariff subheading, or regional value content 40% by build-down")),
];

function rate(
  marketId: MarketId,
  hsPrefix: string,
  mfnPercent: number,
  preferentialPercent: number,
  note: string,
): TariffRate {
  return {
    marketId,
    hsPrefix,
    mfnPercent,
    preferentialPercent,
    citation: `EXAMPLE tariff. ${note} Not an official rate.`,
  };
}

export const EXAMPLE_TARIFFS: TariffRate[] = [
  rate("IN", "080410", 30, 0, "India dates, MFN 30%, example CEPA 0%."),
  rate("ID", "080410", 5, 0, "Indonesia dates, MFN 5%, example CEPA 0%."),
  rate("TR", "080410", 15, 5, "Türkiye example dates, MFN 15%, preference 5%."),
  rate("AU", "080410", 0, 0, "Australia dates, MFN already 0%."),

  rate("IN", "760429", 10, 0, "India aluminum profiles, MFN 10%, example CEPA 0%."),
  rate("ID", "760429", 15, 5, "Indonesia aluminum profiles, MFN 15%, example CEPA 5%."),
  rate("TR", "760429", 10, 0, "Türkiye example aluminum profiles, MFN 10%, preference 0%."),
  rate("AU", "760429", 5, 0, "Australia aluminum profiles, MFN 5%, example CEPA 0%."),

  rate("IN", "940542", 20, 5, "India luminaires, MFN 20%, example CEPA 5%."),
  rate("ID", "940542", 15, 0, "Indonesia luminaires, MFN 15%, example CEPA 0%."),
  rate("TR", "940542", 12, 0, "Türkiye example luminaires, MFN 12%, preference 0%."),
  rate("AU", "940542", 5, 0, "Australia luminaires, MFN 5%, example CEPA 0%."),

  rate("IN", "848180", 10, 0, "India valves, MFN 10%, example CEPA 0%."),
  rate("ID", "848180", 10, 5, "Indonesia valves, MFN 10%, example CEPA 5%."),
  rate("TR", "848180", 8, 0, "Türkiye example valves, MFN 8%, preference 0%."),
  rate("AU", "848180", 5, 0, "Australia valves, MFN 5%, example CEPA 0%."),

  rate("IN", "903289", 7.5, 0, "India regulating instruments, MFN 7.5%, example CEPA 0%."),
  rate("ID", "903289", 5, 0, "Indonesia regulating instruments, MFN 5%, example CEPA 0%."),
  rate("TR", "903289", 10, 2.5, "Türkiye example regulating instruments, MFN 10%, preference 2.5%."),
  rate("AU", "903289", 0, 0, "Australia regulating instruments, MFN already 0%."),

  rate("IN", "100630", 30, 0, "India rice, MFN 30%, example CEPA 0%."),
  rate("ID", "100630", 10, 0, "Indonesia rice, MFN 10%, example CEPA 0%."),
  rate("TR", "100630", 15, 5, "Türkiye example rice, MFN 15%, preference 5%."),
  rate("AU", "100630", 0, 0, "Australia rice, MFN already 0%."),
];

export function findByPrefix<T extends { marketId: MarketId; hsPrefix: string }>(
  rows: T[],
  marketId: MarketId,
  hsCode: string,
): T | null {
  const digits = hsDigits(hsCode);
  let best: T | null = null;
  for (const row of rows) {
    const prefix = hsDigits(row.hsPrefix);
    if (row.marketId !== marketId || !digits.startsWith(prefix)) continue;
    if (!best || prefix.length > hsDigits(best.hsPrefix).length) best = row;
  }
  return best;
}

export const ASSUMPTIONS: string[] = [
  "Every rate, product-specific rule, citation, company, and invoice in this desk is example data. None of it is a UAE CEPA schedule, and none of it may be used for a filing.",
  "The origin engine decides eligibility in code. A model may suggest an HS code and phrase the trace. It does not decide whether a line qualifies.",
  "Build-down regional value content is (ex-works − non-originating materials) / ex-works. Build-up is (originating materials + direct processing) / ex-works. Any remainder in the ex-works price is non-qualifying and sits in the denominator only.",
  "A tariff-shift test is met when every non-originating material changes classification at the required level, or the materials that fail are within the example de minimis share of ex-works (10% in this dataset).",
  "Originating materials do not have to shift.",
  "Bilateral cumulation is not applied. A material imported from the destination partner is still non-originating here.",
  "The example shipment uses ex-works as the customs value.",
  "Wholly obtained goods qualify under the example general rule only when the bill of materials has no non-originating value.",
  "Storage, repacking, labelling, and simple re-export through the UAE do not confer UAE origin. Those lines are refused before any product-specific rule runs.",
  "A preferential certificate under a UAE CEPA is issued by the UAE Ministry of Foreign Trade for UAE-origin goods. Dubai Chamber issues non-preferential and re-export certificates. A Chamber certificate does not confer CEPA preference.",
  "Origin Engine never submits an application. Approval only marks the local draft.",
  "An HS suggestion at or above 0.85 can be approved in a batch. Below 0.85, a person chooses the code before a preferential draft is approved.",
];
