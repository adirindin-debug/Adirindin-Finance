/**
 * Strategy and selected US spot bitcoin ETF holdings from SEC filings.
 * Snapshot is the dated copy; the route also tries to refresh Strategy's latest 8-K.
 * Educational only. NFA.
 */

import strategySnap from "@/data/strategy-btc-8k-snapshot.json";
import etfSnap from "@/data/etf-btc-holdings-snapshot.json";

export const runtime = "nodejs";
export const revalidate = 21600;

const UA = "AdirindinFinance/1.0 (educational; https://adirindinfinance.com)";

type StrategyPoint = {
  filed: string;
  asOf: string;
  btc: number;
  method: string;
  accession: string;
  url: string;
};

type EtfPoint = {
  asOf: string;
  btc: number;
  filed: string;
  form: string;
  accession: string;
  url: string;
};

const STRATEGY = strategySnap as unknown as {
  built: string;
  source: string;
  points: StrategyPoint[];
};

const ETF = etfSnap as unknown as {
  built: string;
  source: string;
  omitted: Array<{ ticker: string; reason: string }>;
  funds: Array<{ ticker: string; name: string; cik: string; points: EtfPoint[] }>;
  latestOnly?: Array<{ ticker: string; name: string; points: EtfPoint[] }>;
};

function parseStrategyHoldings(text: string): { btc: number; asOf: string | null } | null {
  const holds = [...text.matchAll(/holds approximately ([\d,]+) bitcoin/gi)];
  if (holds.length) {
    const last = holds[holds.length - 1]!;
    return { btc: Number(last[1]!.replace(/,/g, "")), asOf: null };
  }
  const agg = [...text.matchAll(/held an aggregate of approximately ([\d,]+) bitcoins?/gi)];
  if (agg.length) {
    return { btc: Number(agg[agg.length - 1]![1]!.replace(/,/g, "")), asOf: null };
  }
  const idx = text.lastIndexOf("Aggregate BTC Holdings");
  if (idx >= 0) {
    const window = text.slice(idx, idx + 520);
    const cands = [...window.matchAll(/([\d,]{5,})\s+\$/g)]
      .map((m) => Number(m[1]!.replace(/,/g, "")))
      .filter((n) => n >= 100000);
    if (cands.length) return { btc: cands[cands.length - 1]!, asOf: null };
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
    const parsed = parseStrategyHoldings(text);
    if (!parsed || parsed.btc < 100000) continue;
    next.push({
      filed,
      asOf: filed,
      btc: parsed.btc,
      method: "live 8-K",
      accession: acc,
      url,
    });
  }
  next.sort((a, b) => (a.asOf < b.asOf ? -1 : 1));
  return next;
}

export async function GET() {
  let strategy = STRATEGY.points;
  let live = false;
  try {
    const refreshed = await refreshLatestStrategy(strategy);
    if (refreshed.length > strategy.length) {
      strategy = refreshed;
      live = true;
    }
  } catch {
    // Keep the dated SEC snapshot if EDGAR is unreachable.
  }
  const latestStrategy = strategy[strategy.length - 1] ?? null;
  return Response.json({
    ok: true,
    generated: new Date().toISOString(),
    live,
    strategyBuilt: STRATEGY.built,
    etfBuilt: ETF.built,
    strategy,
    latestStrategy,
    funds: ETF.funds,
    latestOnly: ETF.latestOnly ?? [],
    omitted: ETF.omitted,
  });
}
