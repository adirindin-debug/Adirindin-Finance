/**
 * Strategy filing facts for the STRC/STRD and mNAV pages.
 * Prices are not included: no price source was found whose terms allow
 * republication on this site. Educational only. NFA.
 */

import strategySnap from "@/data/strategy-btc-8k-snapshot.json";

export const runtime = "nodejs";
export const revalidate = 21600;

const SNAP = strategySnap as unknown as {
  built: string;
  points: Array<{ filed: string; asOf: string; btc: number; url: string; accession: string }>;
};

export async function GET() {
  const latest = SNAP.points[SNAP.points.length - 1] ?? null;
  return Response.json({
    ok: true,
    generated: new Date().toISOString(),
    built: SNAP.built,
    latest,
    statedAmountUsd: 100,
    statedAmountSource: {
      filing: "Strategy Inc Form 10-Q for the quarter ended 30 September 2026",
      filed: "2026-11-02",
      url: "https://www.sec.gov/Archives/edgar/data/1050446/000105044626000060/mstr-20260930.htm",
      note: "The 10-Q states that STRC has a US$100 stated amount, and that Strategy's policy is not to issue STRC below that stated amount.",
    },
    pricesPublished: false,
  });
}
