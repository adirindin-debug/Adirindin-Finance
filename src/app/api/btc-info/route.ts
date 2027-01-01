/**
 * Homepage BTC info strip. Server-side so browsers avoid Coinbase CORS/429.
 * Drawdown uses the all-time high of daily closes from the full Coinbase
 * BTC-USD history (blockchain.info early splice if Coinbase is short).
 * Spot is the live Coinbase ticker, with Yahoo as backup. NFA.
 */

import { daysSinceHalving, daysUntilNextHalving } from "@/lib/bitcoinHalving";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const UA =
  "Mozilla/5.0 (compatible; AdirindinFinance/1.0; educational; +https://adirindinfinance.com)";
const CB = "https://api.exchange.coinbase.com";
const FETCH_MS = 8_000;
const COINBASE_START_MS = Date.UTC(2015, 6, 1);
const CHUNK_DAYS = 280;

type CloseBar = { date: string; close: number };

let athCache: { ath: number; athDate: string; source: string; at: number } | null = null;
const ATH_TTL_MS = 30 * 60 * 1000;

async function fetchJson(url: string, init?: RequestInit) {
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(FETCH_MS),
    headers: {
      Accept: "application/json",
      "User-Agent": UA,
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function coinbaseSpot(): Promise<number> {
  const ticker = await fetchJson(`${CB}/products/BTC-USD/ticker`);
  const price = Number(ticker.price);
  if (!Number.isFinite(price) || price <= 0) throw new Error("Coinbase ticker empty");
  return price;
}

function isoDate(tsSec: number): string {
  return new Date(tsSec * 1000).toISOString().slice(0, 10);
}

/** Full Coinbase daily closes, chunked under the 300-bar cap. */
async function coinbaseDailyCloses(): Promise<CloseBar[]> {
  const end = Math.floor(Date.now() / 1000);
  const start = Math.floor(COINBASE_START_MS / 1000);
  const byDate = new Map<string, number>();
  const ranges: Array<[number, number]> = [];
  for (let e = end; e > start; e -= CHUNK_DAYS * 86400) {
    ranges.push([Math.max(e - CHUNK_DAYS * 86400, start), e]);
  }
  for (let i = 0; i < ranges.length; i += 3) {
    const batch = ranges.slice(i, i + 3);
    const parts = await Promise.all(
      batch.map(async ([s, e]) => {
        const url =
          `${CB}/products/BTC-USD/candles?granularity=86400` +
          `&start=${new Date(s * 1000).toISOString()}` +
          `&end=${new Date(e * 1000).toISOString()}`;
        const rows: number[][] = await fetchJson(url);
        return rows;
      }),
    );
    for (const rows of parts) {
      for (const row of rows) {
        const t = row[0];
        const c = row[4];
        if (typeof t !== "number" || typeof c !== "number" || !Number.isFinite(c) || c <= 0) continue;
        byDate.set(isoDate(t), c);
      }
    }
  }
  const out = [...byDate.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([date, close]) => ({ date, close }));
  if (out.length < 200) throw new Error(`Coinbase daily too short (${out.length})`);
  return out;
}

async function blockchainDailyCloses(): Promise<CloseBar[]> {
  const json = (await fetchJson(
    "https://api.blockchain.info/charts/market-price?timespan=all&format=json&sampled=false",
  )) as { values?: Array<{ x?: number; y?: number }> };
  const out: CloseBar[] = [];
  for (const p of json.values ?? []) {
    if (typeof p.x !== "number" || typeof p.y !== "number" || !Number.isFinite(p.y) || p.y <= 0) continue;
    out.push({ date: isoDate(p.x), close: p.y });
  }
  if (out.length < 200) throw new Error(`blockchain.info too short (${out.length})`);
  return out;
}

function athFromCloses(rows: CloseBar[]): { ath: number; athDate: string } {
  let ath = 0;
  let athDate = "";
  for (const r of rows) {
    if (r.close > ath) {
      ath = r.close;
      athDate = r.date;
    }
  }
  if (!(ath > 0) || !athDate) throw new Error("no daily closes");
  return { ath, athDate };
}

async function loadAth(): Promise<{ ath: number; athDate: string; source: string }> {
  if (athCache && Date.now() - athCache.at < ATH_TTL_MS) {
    return { ath: athCache.ath, athDate: athCache.athDate, source: athCache.source };
  }
  try {
    const rows = await coinbaseDailyCloses();
    const { ath, athDate } = athFromCloses(rows);
    const source = "Coinbase BTC-USD daily closes";
    athCache = { ath, athDate, source, at: Date.now() };
    return { ath, athDate, source };
  } catch {
    const rows = await blockchainDailyCloses();
    const { ath, athDate } = athFromCloses(rows);
    const source = "blockchain.info daily market price (Coinbase history unavailable)";
    athCache = { ath, athDate, source, at: Date.now() };
    return { ath, athDate, source };
  }
}

async function yahooBtc(): Promise<{ price: number; ath: number; athDate: string }> {
  const period2 = Math.floor(Date.now() / 1000);
  const period1 = Math.floor(Date.UTC(2014, 8, 1) / 1000);
  const url =
    `https://query1.finance.yahoo.com/v8/finance/chart/BTC-USD` +
    `?period1=${period1}&period2=${period2}&interval=1d&includeAdjustedClose=true`;
  const json = await fetchJson(url);
  const result = json?.chart?.result?.[0];
  const meta = result?.meta;
  const ts = (result?.timestamp ?? []) as number[];
  const quote = result?.indicators?.quote?.[0]?.close as (number | null)[] | undefined;
  const adj = result?.indicators?.adjclose?.[0]?.adjclose as (number | null)[] | undefined;
  const spot = Number(meta?.regularMarketPrice) || Number(meta?.previousClose) || NaN;
  const series = adj?.length ? adj : quote ?? [];
  let ath = 0;
  let athDate = "";
  for (let i = 0; i < series.length; i++) {
    const v = series[i];
    if (v != null && Number.isFinite(v) && v > ath) {
      ath = v;
      athDate = ts[i] ? isoDate(ts[i]!) : "";
    }
  }
  if (!Number.isFinite(spot) || spot <= 0) throw new Error("Yahoo BTC empty");
  if (!(ath > 0)) throw new Error("Yahoo BTC ATH empty");
  return { price: spot, ath, athDate };
}

export async function GET() {
  const halvingDays = daysSinceHalving();
  const daysToHalving = daysUntilNextHalving();
  const errors: string[] = [];

  try {
    const [spot, athInfo] = await Promise.all([coinbaseSpot(), loadAth()]);
    const drawdownPct = athInfo.ath > 0 ? ((spot - athInfo.ath) / athInfo.ath) * 100 : null;
    return Response.json(
      {
        ok: true,
        source: "coinbase",
        btcPrice: spot,
        ath: athInfo.ath,
        athDate: athInfo.athDate,
        athSource: athInfo.source,
        drawdownPct,
        daysSinceHalving: halvingDays,
        daysUntilNextHalving: daysToHalving,
        asOf: new Date().toISOString(),
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
        },
      },
    );
  } catch (e) {
    errors.push(e instanceof Error ? e.message : "coinbase failed");
  }

  await new Promise((r) => setTimeout(r, 250));

  try {
    const { price, ath, athDate } = await yahooBtc();
    const drawdownPct = ath > 0 ? ((price - ath) / ath) * 100 : null;
    return Response.json(
      {
        ok: true,
        source: "yahoo",
        btcPrice: price,
        ath,
        athDate,
        athSource: "Yahoo Finance BTC-USD daily closes",
        drawdownPct,
        daysSinceHalving: halvingDays,
        daysUntilNextHalving: daysToHalving,
        asOf: new Date().toISOString(),
        note: errors.length ? `Coinbase unavailable (${errors.join("; ")})` : undefined,
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=90, stale-while-revalidate=300",
        },
      },
    );
  } catch (e) {
    errors.push(e instanceof Error ? e.message : "yahoo failed");
  }

  return Response.json(
    {
      ok: false,
      error: errors.join("; ") || "BTC feed unavailable",
      btcPrice: null,
      ath: null,
      athDate: null,
      drawdownPct: null,
      daysSinceHalving: halvingDays,
      daysUntilNextHalving: daysToHalving,
      asOf: new Date().toISOString(),
    },
    {
      status: 502,
      headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" },
    },
  );
}
