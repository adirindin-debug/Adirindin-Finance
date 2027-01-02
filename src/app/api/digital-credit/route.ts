/**
 * Digital credit filing facts. Exchange prices are not fetched.
 * Educational only. NFA.
 */

import snapshot from "@/data/digital-credit-snapshot.json";
import closes from "@/data/digital-credit-closes.json";

export const runtime = "nodejs";
export const revalidate = 21600;

export async function GET() {
  return Response.json({
    ok: true,
    generated: new Date().toISOString(),
    snapshot,
    closes,
  });
}
