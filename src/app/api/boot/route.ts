/** Local boot flag only. This route does not read or return shipment text. */
export async function GET() {
  return Response.json(
    { demo: process.env.ORIGIN_DEMO === "1" },
    { headers: { "cache-control": "no-store" } },
  );
}
