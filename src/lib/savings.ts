import { roundAed } from "./money";
import type { DutySaving, MarketId } from "./types";

/**
 * Duty preference in AED.
 * Saving exists only when the origin engine says the line qualifies.
 * Foregone is the same arithmetic kept visible when it does not.
 */
export function computeSaving(input: {
  lineId: string;
  marketId: MarketId;
  qualifies: boolean;
  tariffFound: boolean;
  mfnPercent: number;
  preferentialPercent: number;
  unitCustomsValueAed: number;
  annualQuantity: number;
  shipmentQuantity: number;
}): DutySaving {
  const mfn = input.tariffFound ? input.mfnPercent : 0;
  const pref = input.tariffFound ? input.preferentialPercent : 0;
  const gap = input.tariffFound ? Math.max(0, mfn - pref) / 100 : 0;
  const perUnit = input.qualifies ? roundAed(input.unitCustomsValueAed * gap) : 0;
  const annualBase = roundAed(input.unitCustomsValueAed * gap * input.annualQuantity);
  const shipmentBase = roundAed(input.unitCustomsValueAed * gap * input.shipmentQuantity);
  return {
    lineId: input.lineId,
    marketId: input.marketId,
    qualifies: input.qualifies,
    tariffFound: input.tariffFound,
    mfnPercent: input.tariffFound ? mfn : 0,
    preferentialPercent: input.tariffFound ? pref : 0,
    unitCustomsValueAed: input.unitCustomsValueAed,
    annualQuantity: input.annualQuantity,
    shipmentQuantity: input.shipmentQuantity,
    savingPerUnitAed: perUnit,
    savingShipmentAed: input.qualifies ? shipmentBase : 0,
    savingAnnualAed: input.qualifies ? annualBase : 0,
    foregoneAnnualAed: input.qualifies ? 0 : annualBase,
  };
}

export function sumAnnualSavings(savings: DutySaving[]): number {
  return roundAed(savings.reduce((total, saving) => total + saving.savingAnnualAed, 0));
}

export function sumForegone(savings: DutySaving[]): number {
  return roundAed(savings.reduce((total, saving) => total + saving.foregoneAnnualAed, 0));
}
