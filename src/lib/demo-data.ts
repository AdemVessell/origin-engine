import type { ProductLine } from "./types";

/** Synthetic trader and shipment. Every figure is invented for the prototype. */

export const TRADER = {
  name: "Al Noor Precision Components LLC",
  city: "Dubai Industrial City, Dubai, UAE",
  license: "EXAMPLE-CN-104928",
  contact: "Layla Al Hashimi, trade coordinator",
  shipmentId: "EXAMPLE-INV-ALNOOR-2026-014",
  shipmentDate: "16 March 2026",
  label: "EXAMPLE DATA",
};

export const BUYERS = {
  IN: { name: "Deccan Fixtures Pvt Ltd", city: "Pune, India" },
  ID: { name: "Sunda Lighting PT", city: "Surabaya, Indonesia" },
  TR: { name: "Marmara Build Supply A.Ş.", city: "Istanbul, Türkiye" },
  AU: { name: "Gulfline Imports Pty Ltd", city: "Melbourne, Australia" },
} as const;

const ALL = ["IN", "ID", "TR", "AU"] as const;

export const DEMO_LINES: ProductLine[] = [
  {
    id: "AN-DAT-0804",
    sku: "AN-DAT-0804",
    description:
      "Deglet Nour dates, cultivated on the company farm in Al Ain and packed in 5 kg cartons",
    shipmentQuantity: 2000,
    unitCustomsValueAed: 28,
    annualQuantity: 20000,
    exWorksAed: 28,
    directProcessingAed: 0,
    process: "wholly_obtained",
    processNote: "Cultivated and packed on the company farm in Al Ain. No imported content.",
    bom: [],
    markets: [...ALL],
  },
  {
    id: "AN-ALU-7604",
    sku: "AN-ALU-7604",
    description:
      "Aluminum architectural profiles, extruded in Dubai from imported unwrought billets",
    shipmentQuantity: 1500,
    unitCustomsValueAed: 180,
    annualQuantity: 40000,
    exWorksAed: 180,
    directProcessingAed: 70,
    process: "substantial_transformation",
    processNote: "Extruded and aged in Dubai Industrial City from imported unwrought billets.",
    bom: [
      {
        id: "alu-billets",
        description: "Unwrought aluminum billets",
        hsCode: "7601.10",
        valueAed: 110,
        originating: false,
        originCountry: "Bahrain",
      },
    ],
    markets: [...ALL],
  },
  {
    id: "AN-LED-9405",
    sku: "AN-LED-9405",
    description: "Commercial LED high-bay luminaires, assembled and tested in Dubai",
    shipmentQuantity: 400,
    unitCustomsValueAed: 420,
    annualQuantity: 8000,
    exWorksAed: 420,
    directProcessingAed: 150,
    process: "substantial_transformation",
    processNote:
      "LED modules and drivers are imported. Housings are made in the UAE. Assembly and testing happen in Dubai.",
    bom: [
      {
        id: "led-modules",
        description: "LED modules",
        hsCode: "8541.41",
        valueAed: 160,
        originating: false,
        originCountry: "Malaysia",
      },
      {
        id: "led-drivers",
        description: "LED drivers",
        hsCode: "8504.40",
        valueAed: 70,
        originating: false,
        originCountry: "China",
      },
      {
        id: "led-housings",
        description: "Aluminum housings, made in Dubai",
        hsCode: "7616.99",
        valueAed: 40,
        originating: true,
        originCountry: "United Arab Emirates",
      },
    ],
    markets: [...ALL],
  },
  {
    id: "AN-REG-8481",
    sku: "AN-REG-8481",
    description:
      "Machined bronze regulator body for chilled-water control assemblies, finished in Dubai",
    shipmentQuantity: 120,
    unitCustomsValueAed: 640,
    annualQuantity: 3000,
    exWorksAed: 640,
    directProcessingAed: 390,
    process: "substantial_transformation",
    processNote:
      "Bronze bar is machined into a regulator body in Dubai and assembled with imported springs.",
    bom: [
      {
        id: "reg-bronze",
        description: "Bronze bars",
        hsCode: "7407.29",
        valueAed: 220,
        originating: false,
        originCountry: "Chile",
      },
      {
        id: "reg-springs",
        description: "Coil springs",
        hsCode: "7320.20",
        valueAed: 30,
        originating: false,
        originCountry: "China",
      },
    ],
    markets: [...ALL],
  },
  {
    id: "AN-RIC-1006",
    sku: "AN-RIC-1006",
    description:
      "Indian basmati rice imported in 50 kg bags, stored in Jebel Ali, repacked into 1 kg pouches and re-exported with no milling or cooking",
    shipmentQuantity: 5000,
    unitCustomsValueAed: 9,
    annualQuantity: 100000,
    exWorksAed: 9,
    directProcessingAed: 0.3,
    process: "reexport",
    processNote:
      "Imported milled rice is stored in Jebel Ali and repacked into retail pouches. No milling, cooking, or other transformation.",
    bom: [
      {
        id: "rice-milled",
        description: "Milled basmati rice",
        hsCode: "1006.30",
        valueAed: 8.4,
        originating: false,
        originCountry: "India",
      },
      {
        id: "rice-pouches",
        description: "Retail pouches",
        hsCode: "3923.21",
        valueAed: 0.3,
        originating: true,
        originCountry: "United Arab Emirates",
      },
    ],
    markets: [...ALL],
  },
];

export const EXAMPLE_INVOICE_TEXT = `COMMERCIAL INVOICE ${TRADER.shipmentId}
Exporter: ${TRADER.name}, ${TRADER.city}
Date: ${TRADER.shipmentDate}
This invoice is EXAMPLE DATA for the Origin Engine prototype.

1. Deglet Nour dates, cultivated on the company farm in Al Ain and packed in 5 kg cartons.
2. Aluminum architectural profiles, extruded in Dubai from imported unwrought billets.
3. Commercial LED high-bay luminaires, assembled and tested in Dubai.
4. Machined bronze regulator body for chilled-water control assemblies, finished in Dubai.
5. Indian basmati rice imported in 50 kg bags, stored in Jebel Ali, repacked into 1 kg pouches and re-exported with no milling or cooking.

Bill of materials and values are the bundled example shipment, not a live ERP extract.`;
