/**
 * Global liquidity from public FRED series (Fed H.4.1 / H.10, NY Fed, ECB, Fed H.6).
 *
 * Live fetch order per series: FRED API if FRED_API_KEY is set, then fredgraph.csv.
 * The CSV request uses the same User-Agent and Accept headers as the Philly Fed
 * route, which already succeeds on Vercel. A short timeout was the usual failure:
 * six series in parallel with a 9s cap fell through to the stored copy.
 * Any series that still cannot be fetched falls back to the dated snapshot and
 * the payload is flagged, including the snapshot as-of date.
 */
import snapshot from "@/data/global-liquidity-snapshot.json";
import {
  SERIES_IDS,
  computeLiquidity,
  parseFredCsv,
  toMonthly,
  type LiqPayload,
  type MonthSeries,
  type SeriesId,
} from "@/lib/globalLiquidity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Snap = { fetched: string; series: Record<SeriesId, MonthSeries>; lastObs: Record<SeriesId, string> };
const SNAP = snapshot as unknown as Snap;

const UA =
  "Mozilla/5.0 (compatible; AdirindinFinance/1.0; educational; +https://adirindinfinance.com)";
const FETCH_MS = 20_000;

function looksLikeCsv(text: string): boolean {
  const head = text.trimStart();
  return head.length > 0 && !head.startsWith("<") && /date/i.test(head.slice(0, 80));
}

async function fetchText(url: string, accept: string): Promise<string> {
  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(FETCH_MS),
    headers: { "User-Agent": UA, Accept: accept },
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function fetchFredApi(id: SeriesId, apiKey: string): Promise<{ months: MonthSeries; last: string }> {
  const url =
    `https://api.stlouisfed.org/fred/series/observations?series_id=${encodeURIComponent(id)}` +
    `&api_key=${encodeURIComponent(apiKey)}&file_type=json`;
  const text = await fetchText(url, "application/json");
  const json = JSON.parse(text) as { observations?: Array<{ date: string; value: string }> };
  const obs: Array<[string, number]> = [];
  for (const o of json.observations ?? []) {
    const n = Number(o.value);
    if (o.date && o.value && o.value !== "." && Number.isFinite(n)) obs.push([o.date, n]);
  }
  if (obs.length < 24) throw new Error(`${id} API too short`);
  return { months: toMonthly(obs), last: obs[obs.length - 1]![0] };
}

async function fetchFredCsv(id: SeriesId): Promise<{ months: MonthSeries; last: string }> {
  const text = await fetchText(
    `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(id)}`,
    "text/csv,text/plain,*/*",
  );
  if (!looksLikeCsv(text)) throw new Error(`${id} CSV returned a non-CSV page`);
  const obs = parseFredCsv(text);
  return { months: toMonthly(obs), last: obs[obs.length - 1]![0] };
}

async function fetchSeries(id: SeriesId): Promise<{ months: MonthSeries; last: string }> {
  const key = process.env.FRED_API_KEY?.trim();
  const errors: string[] = [];
  if (key) {
    try {
      return await fetchFredApi(id, key);
    } catch (e) {
      errors.push(e instanceof Error ? e.message : "API failed");
    }
  }
  try {
    return await fetchFredCsv(id);
  } catch (e) {
    errors.push(e instanceof Error ? e.message : "CSV failed");
  }
  // One retry: Vercel cold starts sometimes miss the first FRED response.
  await new Promise((r) => setTimeout(r, 400));
  try {
    return await fetchFredCsv(id);
  } catch (e) {
    errors.push(e instanceof Error ? e.message : "CSV retry failed");
    throw new Error(`${id}: ${errors.join("; ")}`);
  }
}

export async function GET() {
  const results = await Promise.allSettled(SERIES_IDS.map(fetchSeries));
  const series = {} as Record<SeriesId, MonthSeries>;
  const lastObs: LiqPayload["lastObs"] = {};
  const storedSeries: SeriesId[] = [];
  const fetchErrors: string[] = [];
  SERIES_IDS.forEach((id, i) => {
    const r = results[i]!;
    if (r.status === "fulfilled") {
      series[id] = r.value.months;
      lastObs[id] = r.value.last;
    } else {
      series[id] = SNAP.series[id];
      lastObs[id] = SNAP.lastObs[id];
      storedSeries.push(id);
      fetchErrors.push(r.reason instanceof Error ? r.reason.message : `${id} failed`);
    }
  });
  const stored = storedSeries.length > 0;
  const storedTo = stored ? SNAP.fetched.slice(0, 10) : null;
  try {
    const res = computeLiquidity(series);
    const body: LiqPayload = {
      ok: true,
      generated: new Date().toISOString(),
      lastObs,
      stored,
      storedTo,
      storedSeries,
      ...(fetchErrors.length ? { fetchErrors } : {}),
      ...res,
    };
    return Response.json(body, {
      headers: {
        "Cache-Control": stored
          ? "public, s-maxage=300, stale-while-revalidate=1800"
          : "public, s-maxage=21600, stale-while-revalidate=86400",
      },
    });
  } catch (e) {
    return Response.json(
      {
        ok: false,
        error: e instanceof Error ? e.message : "compute failed",
        generated: new Date().toISOString(),
        lastObs,
        stored,
        storedTo,
        storedSeries,
      } satisfies LiqPayload,
      { status: 500 },
    );
  }
}
