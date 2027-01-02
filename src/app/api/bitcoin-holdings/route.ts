/**
 * Companies and ETF bitcoin holdings from SEC filings and issuer notices.
 * Strategy history reuses the existing 8-K snapshot and live refresh.
 * Educational only. NFA.
 */

import companySnap from "@/data/company-btc-holdings-snapshot.json";
import strategySnap from "@/data/strategy-btc-8k-snapshot.json";
import etfSnap from "@/data/etf-btc-holdings-snapshot.json";

export const runtime = "nodejs";
export const revalidate = 21600;

const UA = "AdirindinFinance/1.0 (educational; https://adirindinfinance.com)";

type StrategyPoint = {
  filed: string;
  asOf: string;
  btc: number;
  url: string;
};

const STRATEGY = strategySnap as unknown as { built: string; points: StrategyPoint[] };

function parseStrategyHoldings(text: string): number | null {
  const holds = [...text.matchAll(/holds approximately ([\d,]+) bitcoin/gi)];
  if (holds.length) return Number(holds[holds.length - 1]![1]!.replace(/,/g, ""));
  const agg = [...text.matchAll(/held an aggregate of approximately ([\d,]+) bitcoins?/gi)];
  if (agg.length) return Number(agg[agg.length - 1]![1]!.replace(/,/g, ""));
  const idx = text.lastIndexOf("Aggregate BTC Holdings");
  if (idx >= 0) {
    const window = text.slice(idx, idx + 520);
    const cands = [...window.matchAll(/([\d,]{5,})\s+\$/g)]
      .map((m) => Number(m[1]!.replace(/,/g, "")))
      .filter((n) => n >= 100000);
    if (cands.length) return cands[cands.length - 1]!;
  }
  return null;
}

async function refreshLatestStrategy(points: StrategyPoint[]): Promise<StrategyPoint[]> {
  const lastFiled = points[points.length - 1]?.filed ?? "2024-01-01";
  const res = await fetch("https://data.sec.gov/submissions/CIK0001050446.json", {
    headers: { "User-Agent": UA, Accept: "application/json" },
    next: { revalidate: 21600 },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) return points;
  const json = (await res.json()) as {
    filings?: { recent?: { form: string[]; filingDate: string[]; accessionNumber: string[]; primaryDocument: string[] } };
  };
  const recent = json.filings?.recent;
  if (!recent) return points;
  const next = points.slice();
  for (let i = 0; i < recent.form.length; i++) {
    if (recent.form[i] !== "8-K") continue;
    const filed = recent.filingDate[i]!;
    if (filed <= lastFiled) break;
    const acc = recent.accessionNumber[i]!;
    const doc = recent.primaryDocument[i]!;
    const url = `https://www.sec.gov/Archives/edgar/data/1050446/${acc.replace(/-/g, "")}/${doc}`;
    const filing = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "text/html" },
      signal: AbortSignal.timeout(12000),
    });
    if (!filing.ok) continue;
    const text = (await filing.text()).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    const btc = parseStrategyHoldings(text);
    if (!btc || btc < 100000) continue;
    next.push({ filed, asOf: filed, btc, url });
  }
  next.sort((a, b) => (a.asOf < b.asOf ? -1 : 1));
  return next;
}

export async function GET() {
  let strategy = STRATEGY.points;
  try {
    const refreshed = await refreshLatestStrategy(strategy);
    if (refreshed.length > strategy.length) strategy = refreshed;
  } catch {
    // Keep the dated snapshot if EDGAR is unreachable.
  }
  return Response.json({
    ok: true,
    generated: new Date().toISOString(),
    companies: companySnap,
    strategy,
    strategyBuilt: STRATEGY.built,
    etf: etfSnap,
  });
}
