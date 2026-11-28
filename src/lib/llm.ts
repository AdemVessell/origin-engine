import { DEMO_LINES, EXAMPLE_INVOICE_TEXT, TRADER } from "./demo-data";
import { formatConfidence } from "./money";
import { narrate } from "./narrate";
import type { HsSuggestion, OriginResult, ProcessKind, ProductLine } from "./types";

/**
 * Provider boundary. Document parsing, HS suggestions, and explanations sit here.
 * Eligibility does not. The default provider is deterministic and makes no network call.
 */

export interface ClassifyRequest {
  id: string;
  description: string;
  process: ProcessKind;
}

export interface ParseResult {
  recognized: boolean;
  message: string;
  lines: ProductLine[] | null;
}

export interface LlmProvider {
  readonly id: "mock" | "openai-compatible";
  readonly sendsDataOffBox: boolean;
  classifyHs(input: ClassifyRequest): Promise<HsSuggestion>;
  explainOrigin(result: OriginResult): Promise<string>;
  parseUnstructured(text: string): Promise<ParseResult>;
}

interface KnownCode {
  test: (description: string) => boolean;
  suggestion: HsSuggestion;
}

const KNOWN: KnownCode[] = [
  {
    test: (description) => /basmati|repacked rice/i.test(description),
    suggestion: {
      hsCode: "1006.30",
      confidence: 0.98,
      rationale:
        "The line is milled basmati rice, including rice that is only repacked. The example classifier maps that to 1006.30.",
      alternatives: [],
    },
  },
  {
    test: (description) => /deglet|dates/i.test(description),
    suggestion: {
      hsCode: "0804.10",
      confidence: 0.97,
      rationale:
        "The description is Deglet Nour dates cultivated on the company's farm. The example classifier maps that to 0804.10.",
      alternatives: [],
    },
  },
  {
    test: (description) => /alumini?um architectural profiles|unwrought billets/i.test(description),
    suggestion: {
      hsCode: "7604.29",
      confidence: 0.94,
      rationale:
        "Extruded aluminum architectural profiles sit in 7604.29 in this example classifier. The billets are an input, not the finished good.",
      alternatives: [],
    },
  },
  {
    test: (description) => /luminaire|high-bay/i.test(description),
    suggestion: {
      hsCode: "9405.42",
      confidence: 0.92,
      rationale:
        "A finished commercial LED high-bay luminaire maps to 9405.42 in this example classifier. The LED modules are components.",
      alternatives: [],
    },
  },
  {
    test: (description) => /regulator|chilled-water|control valve/i.test(description),
    suggestion: {
      hsCode: "8481.80",
      confidence: 0.64,
      rationale:
        "The invoice says both “regulator body” and “control assemblies”, and it does not say whether the regulating instrument ships with the body. Confidence is under 0.85, so a person has to choose.",
      alternatives: [
        {
          hsCode: "8481.80",
          confidence: 0.64,
          why: "Taps, cocks, valves and similar appliances. Use this if the sale is the machined valve body and the control instrument is not included.",
        },
        {
          hsCode: "9032.89",
          confidence: 0.41,
          why: "Automatic regulating instruments. Use this only if the finished regulator, not just the bronze body, is what ships.",
        },
      ],
    },
  },
];

export const mockProvider: LlmProvider = {
  id: "mock",
  sendsDataOffBox: false,
  async classifyHs(input) {
    const known = KNOWN.find((item) => item.test(input.description));
    if (known) return known.suggestion;
    return {
      hsCode: "0000.00",
      confidence: 0.4,
      rationale: `The mock classifier has no example rule for “${input.description}”. Choose a six-digit code, or connect a model. Nothing was sent off this machine.`,
      alternatives: [],
    };
  },
  async explainOrigin(result) {
    return narrate(result);
  },
  async parseUnstructured(text) {
    const token = TRADER.shipmentId;
    if (!text.includes(token)) {
      return {
        recognized: false,
        message:
          "Mock mode does not send text anywhere. It only recognizes the bundled example invoice, the one whose number is EXAMPLE-INV-ALNOOR-2026-014. Use that text, the example button, or the CSV.",
        lines: null,
      };
    }
    return {
      recognized: true,
      message:
        "The mock parser matched the bundled example invoice and loaded its local shipment. The free text was not sent to a model.",
      lines: DEMO_LINES,
    };
  },
};

export function createOpenAiProvider(options: {
  apiKey: string;
  baseUrl: string;
  model: string;
  fetchImpl?: typeof fetch;
}): LlmProvider {
  const fetchImpl = options.fetchImpl ?? fetch;
  return {
    id: "openai-compatible",
    sendsDataOffBox: true,
    async classifyHs(input) {
      const content = await complete(options, fetchImpl, [
        {
          role: "system",
          content:
            "You suggest a 6-digit HS code. Reply with JSON only: {\"hsCode\":\"0000.00\",\"confidence\":0.5,\"rationale\":\"...\",\"alternatives\":[{\"hsCode\":\"0000.00\",\"confidence\":0.2,\"why\":\"...\"}]}. Do not decide origin.",
        },
        {
          role: "user",
          content: `Description: ${input.description}\nProcess: ${input.process}`,
        },
      ]);
      return parseSuggestion(content);
    },
    async explainOrigin(result) {
      const content = await complete(options, fetchImpl, [
        {
          role: "system",
          content:
            "Explain this origin trace in plain sentences. Do not change the verdict, the numbers, or the HS code. The engine already decided.",
        },
        { role: "user", content: JSON.stringify(result) },
      ]);
      return content.trim() || narrate(result);
    },
    async parseUnstructured(text) {
      const content = await complete(options, fetchImpl, [
        {
          role: "system",
          content:
            "Extract shipment lines as JSON {\"lines\":[]} matching the Origin Engine ProductLine shape. If you cannot, return {\"lines\":null}.",
        },
        { role: "user", content: text },
      ]);
      try {
        const parsed = JSON.parse(content) as { lines?: ProductLine[] | null };
        if (!parsed.lines) {
          return { recognized: false, message: "The model did not return lines.", lines: null };
        }
        return { recognized: true, message: "Parsed by the configured model.", lines: parsed.lines };
      } catch {
        return { recognized: false, message: "The model did not return JSON lines.", lines: null };
      }
    },
  };
}

/**
 * Mock unless ORIGIN_LLM=openai. A key sitting in the environment is not enough.
 * This function does not log shipment text or the key.
 */
export function getProvider(env: Record<string, string | undefined> = process.env): LlmProvider {
  const mode = (env.ORIGIN_LLM ?? "").trim().toLowerCase();
  if (!mode || mode === "mock") return mockProvider;
  if (mode !== "openai") {
    return blockedProvider(
      `ORIGIN_LLM must be "mock" or "openai". It is "${env.ORIGIN_LLM}". No shipment text was sent.`,
    );
  }
  if (!env.LLM_API_KEY || !env.LLM_BASE_URL) {
    return blockedProvider(
      "ORIGIN_LLM=openai needs both LLM_API_KEY and LLM_BASE_URL. No shipment text was sent.",
    );
  }
  return createOpenAiProvider({
    apiKey: env.LLM_API_KEY,
    baseUrl: env.LLM_BASE_URL,
    model: env.LLM_MODEL || "gpt-4o-mini",
  });
}

function blockedProvider(message: string): LlmProvider {
  const fail = async () => {
    throw new Error(message);
  };
  return {
    id: "openai-compatible",
    sendsDataOffBox: false,
    classifyHs: fail,
    explainOrigin: fail,
    parseUnstructured: fail,
  };
}

async function complete(
  options: { apiKey: string; baseUrl: string; model: string },
  fetchImpl: typeof fetch,
  messages: { role: string; content: string }[],
): Promise<string> {
  const response = await fetchImpl(`${options.baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${options.apiKey}`,
    },
    body: JSON.stringify({ model: options.model, temperature: 0, messages }),
  });
  if (!response.ok) {
    throw new Error(`Model request failed (${response.status}).`);
  }
  const body = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = body.choices?.[0]?.message?.content;
  if (!content) throw new Error("The model returned an empty reply.");
  return content;
}

function parseSuggestion(content: string): HsSuggestion {
  const match = content.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("The model did not return an HS suggestion.");
  const parsed = JSON.parse(match[0]) as HsSuggestion;
  if (!parsed.hsCode || typeof parsed.confidence !== "number") {
    throw new Error("The HS suggestion was incomplete.");
  }
  return {
    hsCode: parsed.hsCode,
    confidence: parsed.confidence,
    rationale: parsed.rationale || `Suggested at ${formatConfidence(parsed.confidence)}.`,
    alternatives: parsed.alternatives ?? [],
  };
}

export { EXAMPLE_INVOICE_TEXT };
