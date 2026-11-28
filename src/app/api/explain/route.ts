import { getProvider } from "@/lib/llm";
import type { OriginResult } from "@/lib/types";

export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > 200_000) {
    return Response.json({ error: "Payload is too large." }, { status: 413 });
  }
  let body: { result?: OriginResult };
  try {
    body = JSON.parse(raw) as { result?: OriginResult };
  } catch {
    return Response.json({ error: "The body was not JSON." }, { status: 400 });
  }
  if (!body.result?.summary || !Array.isArray(body.result.trace)) {
    return Response.json({ error: "An origin result is required." }, { status: 400 });
  }
  const provider = getProvider();
  let explanation: string;
  try {
    explanation = await provider.explainOrigin(body.result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The explanation failed.";
    return Response.json({ error: message }, { status: 400 });
  }
  return Response.json({
    providerId: provider.id,
    sendsDataOffBox: provider.sendsDataOffBox,
    explanation,
  });
}
