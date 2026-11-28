import { getProvider } from "@/lib/llm";

export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > 200_000) {
    return Response.json({ error: "Payload is too large." }, { status: 413 });
  }
  let body: { text?: unknown };
  try {
    body = JSON.parse(raw) as { text?: unknown };
  } catch {
    return Response.json({ error: "The body was not JSON." }, { status: 400 });
  }
  if (typeof body.text !== "string" || body.text.trim().length === 0) {
    return Response.json({ error: "Paste the invoice text first." }, { status: 400 });
  }
  const provider = getProvider();
  try {
    const parsed = await provider.parseUnstructured(body.text);
    return Response.json({
      providerId: provider.id,
      sendsDataOffBox: provider.sendsDataOffBox,
      ...parsed,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The invoice could not be read.";
    return Response.json({ error: message }, { status: 400 });
  }
}
