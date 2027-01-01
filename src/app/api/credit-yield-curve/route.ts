/**
 * 10-year minus 2-year Treasury spread (FRED T10Y2Y) and the OFR Financial
 * Stress Index credit category. ICE BofA high-yield OAS is not republished.
 * Educational only. NFA.
 */

export const runtime = "nodejs";
export const revalidate = 21600;

const UA = "Mozilla/5.0 (compatible; AdirindinFinance/1.0; educational)";

type Point = { date: string; value: number };

function parseFred(text: string): Point[] {
  const lines = text.trim().split(/\r?\n/);
  const out: Point[] = [];
  for (const line of lines.slice(1)) {
    const [date, raw] = line.split(",");
    const value = Number(raw);
    if (date && raw && raw !== "." && Number.isFinite(value)) out.push({ date: date.trim(), value });
  }
  return out;
}

function parseOfrCredit(text: string): Point[] {
  const lines = text.trim().split(/\r?\n/);
  const head = lines[0]!.split(",").map((h) => h.trim().toLowerCase());
  const ci = head.indexOf("credit");
  if (ci < 0) throw new Error("OFR CSV has no credit column");
  const out: Point[] = [];
  for (const line of lines.slice(1)) {
    const cols = line.split(",");
    const date = cols[0]?.trim();
    const value = Number(cols[ci]);
    if (date && Number.isFinite(value)) out.push({ date, value });
  }
  return out;
}

export async function GET() {
  try {
    const [curveRes, ofrRes] = await Promise.all([
      fetch("https://fred.stlouisfed.org/graph/fredgraph.csv?id=T10Y2Y", {
        headers: { "User-Agent": UA, Accept: "text/csv" },
        next: { revalidate: 21600 },
        signal: AbortSignal.timeout(12000),
      }),
      fetch("https://www.financialresearch.gov/financial-stress-index/data/fsi.csv", {
        headers: { "User-Agent": UA, Accept: "text/csv" },
        next: { revalidate: 21600 },
        signal: AbortSignal.timeout(12000),
      }),
    ]);
    if (!curveRes.ok) throw new Error(`T10Y2Y HTTP ${curveRes.status}`);
    if (!ofrRes.ok) throw new Error(`OFR FSI HTTP ${ofrRes.status}`);
    const curve = parseFred(await curveRes.text());
    const credit = parseOfrCredit(await ofrRes.text());
    if (curve.length < 24 || credit.length < 24) throw new Error("series too short");
    const inversions: Array<{ start: string; end: string }> = [];
    let open: string | null = null;
    for (const p of curve) {
      if (p.value < 0 && open == null) open = p.date;
      if (p.value >= 0 && open != null) {
        inversions.push({ start: open, end: p.date });
        open = null;
      }
    }
    if (open) inversions.push({ start: open, end: curve[curve.length - 1]!.date });
    return Response.json({
      ok: true,
      generated: new Date().toISOString(),
      curve: {
        id: "T10Y2Y",
        points: curve,
        latest: curve[curve.length - 1],
        inversions,
      },
      credit: {
        id: "OFR FSI credit",
        points: credit,
        latest: credit[credit.length - 1],
      },
    });
  } catch (e) {
    return Response.json(
      { ok: false, error: e instanceof Error ? e.message : "fetch failed" },
      { status: 502 },
    );
  }
}
