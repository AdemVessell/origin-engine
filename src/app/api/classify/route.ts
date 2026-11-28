import { getProvider } from "@/lib/llm";
import { CONFIDENCE_THRESHOLD, type ProcessKind } from "@/lib/types";

const PROCESSES: ProcessKind[] = ["wholly_obtained", "substantial_transformation", "reexport"];

export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const lines = body.value.lines;
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > 40) {
    return Response.json({ error: "Send between 1 and 40 lines." }, { status: 400 });
  }
  const provider = getProvider();
  const suggestions = [];
  for (const line of lines) {
    if (!line || typeof line !== "object") {
      return Response.json({ error: "A line was not an object." }, { status: 400 });
    }
    const record = line as Record<string, unknown>;
    if (typeof record.id !== "string" || typeof record.description !== "string") {
      return Response.json({ error: "Each line needs an id and a description." }, { status: 400 });
    }
    if (!PROCESSES.includes(record.process as ProcessKind)) {
      return Response.json({ error: `Unknown process on ${record.id}.` }, { status: 400 });
    }
    try {
      const suggestion = await provider.classifyHs({
        id: record.id,
        description: record.description,
        process: record.process as ProcessKind,
      });
      suggestions.push({ id: record.id, ...suggestion });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Classification failed.";
      return Response.json({ error: message }, { status: 400 });
    }
  }
  return Response.json({
    providerId: provider.id,
    sendsDataOffBox: provider.sendsDataOffBox,
    threshold: CONFIDENCE_THRESHOLD,
    suggestions,
  });
}

async function readJson(request: Request): Promise<
  | { ok: true; value: { lines?: unknown } }
  | { ok: false; response: Response }
> {
  const raw = await request.text();
  if (raw.length > 500_000) {
    return { ok: false, response: Response.json({ error: "Payload is too large." }, { status: 413 }) };
  }
  try {
    return { ok: true, value: JSON.parse(raw) as { lines?: unknown } };
  } catch {
    return { ok: false, response: Response.json({ error: "The body was not JSON." }, { status: 400 }) };
  }
}
