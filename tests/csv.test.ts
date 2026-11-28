import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseShipmentCsv } from "../src/lib/parse-csv";

describe("CSV templates", () => {
  it("reads the blank template pair", () => {
    const parsed = parseShipmentCsv(
      readFileSync("public/examples/template-lines.csv", "utf8"),
      readFileSync("public/examples/template-bom.csv", "utf8"),
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.lines).toHaveLength(1);
      expect(parsed.lines[0].id).toBe("EXAMPLE-1");
      expect(parsed.lines[0].bom).toHaveLength(1);
    }
  });

  it("names the row and points at the template when a column is wrong", () => {
    const lines = `line_id,sku,description,shipment_qty,unit_customs_value_aed,annual_qty,ex_works_aed,direct_processing_aed,process,process_note,markets
L1,L1,A good,1,10,10,10,4,painted,note,IN
`;
    const bom = `line_id,material_id,description,hs_code,value_aed,originating,origin_country
L1,M1,Input,7208.51,6,no,Example
`;
    const parsed = parseShipmentCsv(lines, bom);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.error).toContain("Lines file row 2");
      expect(parsed.error).toContain("wholly_obtained");
      expect(parsed.error).toContain("template-lines.csv");
    }
  });
});
