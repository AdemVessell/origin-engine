import { formatHs, hsDigits, shiftDigits, shiftName, sliceHs } from "./hs";
import { formatPct, money } from "./money";
import type {
  AtomicTest,
  BomLine,
  OriginResult,
  ProductLine,
  ProductRule,
  ReasonCode,
  RuleAlternative,
  TraceStep,
} from "./types";

/**
 * Deterministic origin tests.
 * The model never decides eligibility. Callers pass a product line, the HS code
 * a person or the classifier selected, and the example product-specific rule.
 */

export const INSUFFICIENT_OPS_CITATION =
  "EXAMPLE general rule. Operations that do not confer origin include packaging, repacking, sorting, labelling, and mere storage or re-export. Modeled on a CEPA insufficient-working list. Not official text.";

export const WHOLLY_OBTAINED_CITATION =
  "EXAMPLE general rule. Goods wholly obtained in the UAE are originating. Modeled on the wholly-obtained article of a CEPA origin protocol. Not official text.";

export interface ValueBreakdown {
  exWorksAed: number;
  materialAed: number;
  nonOriginatingAed: number;
  originatingMaterialAed: number;
  directProcessingAed: number;
  /** Ex-works left over after materials and direct processing. Counts in the denominator only. */
  nonQualifyingAed: number;
  consistent: boolean;
  rvcBuildDown: number | null;
  rvcBuildUp: number | null;
}

export function valueBreakdown(line: ProductLine): ValueBreakdown {
  const materialAed = sum(line.bom.map((item) => item.valueAed));
  const nonOriginatingAed = sum(
    line.bom.filter((item) => !item.originating).map((item) => item.valueAed),
  );
  const originatingMaterialAed = materialAed - nonOriginatingAed;
  const rawGap = line.exWorksAed - materialAed - line.directProcessingAed;
  const nonQualifyingAed = Math.abs(rawGap) < 0.02 ? 0 : rawGap;
  const valuesOk =
    line.exWorksAed > 0 &&
    line.directProcessingAed >= 0 &&
    line.bom.every((item) => item.valueAed >= 0) &&
    nonQualifyingAed >= 0;
  const rvcBuildDown = line.exWorksAed > 0
    ? ((line.exWorksAed - nonOriginatingAed) / line.exWorksAed) * 100
    : null;
  const rvcBuildUp = line.exWorksAed > 0
    ? ((originatingMaterialAed + line.directProcessingAed) / line.exWorksAed) * 100
    : null;
  return {
    exWorksAed: line.exWorksAed,
    materialAed,
    nonOriginatingAed,
    originatingMaterialAed,
    directProcessingAed: line.directProcessingAed,
    nonQualifyingAed,
    consistent: valuesOk,
    rvcBuildDown,
    rvcBuildUp,
  };
}

export function evaluateOrigin(input: {
  line: ProductLine;
  outputHs: string;
  marketId: OriginResult["marketId"];
  rule: ProductRule | null;
}): OriginResult {
  const { line, outputHs, marketId, rule } = input;
  const values = valueBreakdown(line);
  const base = {
    lineId: line.id,
    marketId,
    outputHs: formatHs(outputHs),
    rvcBuildDown: values.rvcBuildDown,
    rvcBuildUp: values.rvcBuildUp,
    deMinimisPercent: rule?.deMinimisPercent,
    ruleCitation: rule?.citation,
  };

  if (line.process === "reexport") {
    return {
      ...base,
      eligible: false,
      reasonCode: "reexport_no_substantial_transformation",
      summary: "Not eligible: re-export, no substantial transformation.",
      certificatePath: "dubai_chamber_non_preferential",
      ruleCitation: INSUFFICIENT_OPS_CITATION,
      trace: reexportTrace(line),
    };
  }

  if (line.process === "substantial_transformation" && line.bom.length === 0) {
    const detail = "Provide a bill of materials with the origin and value of each material before assessing this processed good.";
    return finish({ ...base, rvcBuildDown: null, rvcBuildUp: null }, {
      eligible: false,
      reasonCode: "missing_material_evidence",
      summary: "Origin was not tested. Material origin and value evidence is missing.",
      certificatePath: "none",
      trace: [{ id: "materials", title: "Material evidence", detail, outcome: "fail" }],
    });
  }

  if (hsDigits(outputHs).length < 6 || formatHs(outputHs) === "0000.00") {
    return finish(base, {
      eligible: false,
      reasonCode: "incomplete_hs",
      summary: "Origin was not tested. The HS code needs at least six digits.",
      certificatePath: "none",
      trace: [
        {
          id: "hs",
          title: "HS code",
          detail: `${formatHs(outputHs) || "Blank"} is missing, too short, or a placeholder. Provide a finished six-digit HS code.`,
          outcome: "fail",
        },
      ],
    });
  }

  if (!values.consistent) {
    return finish(base, {
      eligible: false,
      reasonCode: "inconsistent_value",
      summary:
        "Origin was not tested. Ex-works does not cover the materials and direct processing cost.",
      certificatePath: "none",
      trace: [
        {
          id: "values",
          title: "Value check",
          detail: `Ex-works is ${money(line.exWorksAed)}. Materials are ${money(values.materialAed)} and direct processing is ${money(line.directProcessingAed)}. The gap is ${money(values.nonQualifyingAed)}, so regional value content would not be reliable.`,
          outcome: "fail",
        },
      ],
    });
  }

  if (line.process === "wholly_obtained") {
    if (values.nonOriginatingAed > 0) {
      return finish(base, {
        eligible: false,
        reasonCode: "wholly_obtained_conflict",
        summary:
          "Does not qualify. Declared wholly obtained, but the bill of materials has non-originating value.",
        certificatePath: "none",
        ruleCitation: WHOLLY_OBTAINED_CITATION,
        trace: [
          operationStep(line, "fail"),
          {
            id: "wo-conflict",
            title: "Wholly obtained",
            detail: `Non-originating materials total ${money(values.nonOriginatingAed)}. A wholly obtained claim cannot include them.`,
            outcome: "fail",
          },
        ],
      });
    }
    return finish(base, {
      eligible: true,
      reasonCode: "wholly_obtained",
      summary: "Qualifies as wholly obtained in the UAE.",
      certificatePath: "moft_preferential",
      passedAlternative: "Wholly obtained",
      ruleCitation: WHOLLY_OBTAINED_CITATION,
      trace: [
        operationStep(line, "pass"),
        {
          id: "wo",
          title: "Wholly obtained",
          detail:
            "No non-originating materials are recorded. Under the example general rule, goods wholly obtained in the UAE are originating. The product-specific schedule is not required.",
          outcome: "pass",
        },
        certificateStep("moft_preferential"),
      ],
    });
  }

  const trace: TraceStep[] = [
    operationStep(line, "pass"),
    valueStep(values),
  ];

  if (!rule) {
    trace.push({
      id: "rule",
      title: "Product-specific rule",
      detail: `No example rule is loaded for ${formatHs(outputHs)} in this market.`,
      outcome: "fail",
    });
    return finish(base, {
      eligible: false,
      reasonCode: "no_rule",
      summary:
        "Does not qualify. No example product-specific rule is on file for this HS code and market.",
      certificatePath: "none",
      trace,
    });
  }

  trace.push({
    id: "rule",
    title: "Product-specific rule",
    detail: `${rule.title} The line qualifies if any alternative below passes.`,
    outcome: "info",
    bullets: [rule.citation],
  });

  let passed: RuleAlternative | null = null;
  const failureNotes: string[] = [];

  for (let index = 0; index < rule.alternatives.length; index += 1) {
    const alternative = rule.alternatives[index];
    const result = evaluateAlternative({
      alternative,
      index,
      line,
      outputHs,
      values,
      deMinimisPercent: rule.deMinimisPercent,
    });
    trace.push(...result.steps);
    if (result.passed && !passed) passed = alternative;
    if (!result.passed) failureNotes.push(result.note);
  }

  if (passed) {
    trace.push({
      id: "decision",
      title: "Decision",
      detail: `${passed.label} passed. One passing alternative is enough, so the goods are UAE originating for this example rule.`,
      outcome: "pass",
    });
    trace.push(certificateStep("moft_preferential"));
    return finish(base, {
      eligible: true,
      reasonCode: "rule_met",
      summary: `Qualifies under ${passed.label}.`,
      certificatePath: "moft_preferential",
      passedAlternative: passed.label,
      ruleCitation: rule.citation,
      trace,
    });
  }

  trace.push({
    id: "decision",
    title: "Decision",
    detail: "Every alternative failed. No preferential UAE origin under this example rule.",
    outcome: "fail",
  });
  trace.push({
    id: "certificate",
    title: "Certificate path",
    detail:
      "No preferential certificate. A Dubai Chamber non-preferential certificate would not create the CEPA rate. Preferential certificates are issued by the UAE Ministry of Foreign Trade and require UAE origin.",
    outcome: "info",
  });

  return finish(base, {
    eligible: false,
    reasonCode: "rule_not_met",
    summary: failureNotes[0]
      ? `Does not qualify. ${failureNotes[0]}`
      : "Does not qualify. No alternative in the example rule passed.",
    certificatePath: "none",
    ruleCitation: rule.citation,
    trace,
  });
}

function evaluateAlternative(input: {
  alternative: RuleAlternative;
  index: number;
  line: ProductLine;
  outputHs: string;
  values: ValueBreakdown;
  deMinimisPercent: number;
}): { passed: boolean; note: string; steps: TraceStep[] } {
  const steps: TraceStep[] = [];
  const failures: string[] = [];

  input.alternative.allOf.forEach((test, testIndex) => {
    const judged = judgeAtomic({
      test,
      line: input.line,
      outputHs: input.outputHs,
      values: input.values,
      deMinimisPercent: input.deMinimisPercent,
    });
    steps.push({
      id: `alt-${input.index}-test-${testIndex}`,
      title: input.alternative.label,
      detail: judged.detail,
      bullets: judged.bullets,
      outcome: judged.pass ? "pass" : "fail",
    });
    if (!judged.pass) failures.push(judged.note);
  });

  const passed = failures.length === 0;
  if (input.alternative.allOf.length > 1) {
    steps.push({
      id: `alt-${input.index}-join`,
      title: `${input.alternative.label} together`,
      detail: passed
        ? "Every test in this alternative passed."
        : "This alternative needs every test. At least one failed.",
      outcome: passed ? "pass" : "fail",
    });
  }

  return {
    passed,
    note: failures[0] ?? `${input.alternative.label} failed.`,
    steps,
  };
}

function judgeAtomic(input: {
  test: AtomicTest;
  line: ProductLine;
  outputHs: string;
  values: ValueBreakdown;
  deMinimisPercent: number;
}): { pass: boolean; detail: string; note: string; bullets?: string[] } {
  const { test, values } = input;
  if (test.type === "WO") {
    const pass = input.line.process === "wholly_obtained" && values.nonOriginatingAed === 0;
    return {
      pass,
      note: "The goods are not wholly obtained.",
      detail: pass
        ? "The line is wholly obtained and has no non-originating materials."
        : "This alternative requires goods wholly obtained in the UAE.",
    };
  }
  if (test.type === "RVC") {
    return judgeRvc(test, values);
  }
  return judgeShift(test.type, input.outputHs, input.line.bom, values, input.deMinimisPercent);
}

function judgeRvc(
  test: AtomicTest,
  values: ValueBreakdown,
): { pass: boolean; detail: string; note: string } {
  const method = test.rvcMethod ?? "build_down";
  const min = test.rvcMin ?? 0;
  const actual = method === "build_up" ? values.rvcBuildUp : values.rvcBuildDown;
  if (actual === null) {
    return {
      pass: false,
      note: "Regional value content could not be calculated.",
      detail: "Ex-works value is zero, so regional value content cannot be calculated.",
    };
  }
  const pass = actual + 1e-9 >= min;
  const methodName = method === "build_up" ? "build-up" : "build-down";
  const formula = method === "build_up"
    ? `(originating materials ${money(values.originatingMaterialAed)} + direct processing ${money(values.directProcessingAed)}) / ex-works ${money(values.exWorksAed)}`
    : `(ex-works ${money(values.exWorksAed)} − non-originating materials ${money(values.nonOriginatingAed)}) / ex-works ${money(values.exWorksAed)}`;
  return {
    pass,
    note: `Regional value content is ${formatPct(actual)} (${methodName}), below ${formatPct(min, min % 1 === 0 ? 0 : 2)}.`,
    detail: `${formula} = ${formatPct(actual)}. The example minimum is ${formatPct(min, min % 1 === 0 ? 0 : 2)} by ${methodName}. ${pass ? "The test passes." : "The test fails."}`,
  };
}

/**
 * A tariff-shift test looks only at non-originating materials.
 * Materials that fail the shift are disregarded when their combined value
 * is within de minimis. Originating materials do not have to shift.
 */
function judgeShift(
  level: "CC" | "CTH" | "CTSH",
  outputHs: string,
  bom: BomLine[],
  values: ValueBreakdown,
  deMinimisPercent: number,
): { pass: boolean; detail: string; note: string; bullets: string[] } {
  const need = shiftDigits(level);
  const name = shiftName(level);
  const outputSlice = sliceHs(outputHs, need);
  const nonOriginating = bom.filter((item) => !item.originating);
  const bullets: string[] = [];

  if (!outputSlice) {
    return {
      pass: false,
      note: `The output HS code is too short for a ${level} test.`,
      detail: `${formatHs(outputHs)} does not have the ${need} digits a ${level} test needs.`,
      bullets,
    };
  }

  if (nonOriginating.length === 0) {
    return {
      pass: true,
      note: "",
      detail: `No non-originating materials need to change ${name}. ${level} passes.`,
      bullets,
    };
  }

  const failing: BomLine[] = [];
  for (const item of nonOriginating) {
    const inputSlice = sliceHs(item.hsCode, need);
    if (!inputSlice) {
      failing.push(item);
      bullets.push(
        `${item.description}: ${formatHs(item.hsCode)} is shorter than ${need} digits, so it fails ${level}.`,
      );
      continue;
    }
    if (inputSlice !== outputSlice) {
      bullets.push(
        `${item.description}: ${formatHs(item.hsCode)} → ${formatHs(outputHs)} changes the ${name}.`,
      );
    } else {
      failing.push(item);
      bullets.push(
        `${item.description}: ${formatHs(item.hsCode)} and ${formatHs(outputHs)} share ${name} ${outputSlice}.`,
      );
    }
  }

  const originating = bom.filter((item) => item.originating);
  for (const item of originating) {
    bullets.push(
      `${item.description}: originating (${item.originCountry}). A shift is not required.`,
    );
  }

  if (failing.length === 0) {
    return {
      pass: true,
      note: "",
      detail: `Every non-originating material changes ${name}. ${level} passes. De minimis is not needed.`,
      bullets,
    };
  }

  const failingValue = sum(failing.map((item) => item.valueAed));
  const share = (failingValue / values.exWorksAed) * 100;
  if (share <= deMinimisPercent + 1e-9) {
    return {
      pass: true,
      note: "",
      detail: `Materials that fail the ${name} change total ${money(failingValue)}, ${formatPct(share)} of ex-works. The example de minimis is ${formatPct(deMinimisPercent, deMinimisPercent % 1 === 0 ? 0 : 2)}, so they are disregarded and ${level} passes.`,
      bullets,
    };
  }

  return {
    pass: false,
    note: `${level} fails. Materials that do not change ${name} are ${formatPct(share)} of ex-works, above the ${formatPct(deMinimisPercent, deMinimisPercent % 1 === 0 ? 0 : 2)} de minimis.`,
    detail: `Materials that fail the ${name} change total ${money(failingValue)}, ${formatPct(share)} of ex-works. That is above the example de minimis of ${formatPct(deMinimisPercent, deMinimisPercent % 1 === 0 ? 0 : 2)}, so ${level} fails.`,
    bullets,
  };
}

function reexportTrace(line: ProductLine): TraceStep[] {
  return [
    {
      id: "operation",
      title: "Operation in the UAE",
      detail: `${line.processNote} Storage, repacking, labelling, and re-export do not confer UAE origin.`,
      outcome: "fail",
    },
    {
      id: "stop",
      title: "Product-specific rule not applied",
      detail:
        "The preference test stops here. A tariff shift or a regional value content figure would not cure a mere re-export.",
      outcome: "skip",
    },
    {
      id: "certificate",
      title: "Certificate path",
      detail:
        "Dubai Chamber can issue a non-preferential or re-export certificate. That certificate does not claim CEPA preference. Preferential certificates come from the UAE Ministry of Foreign Trade and require UAE-origin goods.",
      outcome: "info",
    },
  ];
}

function operationStep(line: ProductLine, outcome: "pass" | "fail"): TraceStep {
  const kind = line.process === "wholly_obtained"
    ? "Recorded as wholly obtained in the UAE."
    : "Recorded as a substantial transformation in the UAE, not mere storage or repacking.";
  return {
    id: "operation",
    title: "Operation in the UAE",
    detail: `${line.processNote} ${kind}`,
    outcome,
  };
}

function valueStep(values: ValueBreakdown): TraceStep {
  return {
    id: "values",
    title: "Value breakdown",
    detail: `Ex-works ${money(values.exWorksAed)}. Non-originating materials ${money(values.nonOriginatingAed)}. Originating materials ${money(values.originatingMaterialAed)}. Direct processing ${money(values.directProcessingAed)}. Non-qualifying cost ${money(values.nonQualifyingAed)}.`,
    bullets: [
      values.rvcBuildDown === null
        ? "Build-down regional value content cannot be calculated."
        : `Build-down regional value content ${formatPct(values.rvcBuildDown)}.`,
      values.rvcBuildUp === null
        ? "Build-up regional value content cannot be calculated."
        : `Build-up regional value content ${formatPct(values.rvcBuildUp)}.`,
    ],
    outcome: "info",
  };
}

function certificateStep(path: "moft_preferential"): TraceStep {
  return {
    id: "certificate",
    title: "Certificate path",
    detail:
      path === "moft_preferential"
        ? "A preferential certificate would be requested from the UAE Ministry of Foreign Trade. This desk prepares a draft only and does not file it. A Dubai Chamber certificate is the non-preferential and re-export path, and it does not replace the Ministry certificate."
        : "",
    outcome: "info",
  };
}

function finish(
  base: Omit<
    OriginResult,
    "eligible" | "reasonCode" | "summary" | "certificatePath" | "trace" | "passedAlternative"
  >,
  extra: {
    eligible: boolean;
    reasonCode: ReasonCode;
    summary: string;
    certificatePath: OriginResult["certificatePath"];
    trace: TraceStep[];
    passedAlternative?: string;
    ruleCitation?: string;
  },
): OriginResult {
  return {
    ...base,
    ruleCitation: extra.ruleCitation ?? base.ruleCitation,
    ...extra,
  };
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
