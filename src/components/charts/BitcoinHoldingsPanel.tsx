"use client";

import { useEffect, useMemo, useState } from "react";
import { SimpleLineChart } from "@/components/charts/SimpleLineChart";
import { NfaNote } from "@/components/charts/NfaNote";

const SUPPLY = 21_000_000;
const COLORS = ["#f7931a", "#60a5fa", "#3dcc9a", "#e8873a", "#e8eef4", "#7dd3fc", "#ef6b6b", "#3b82c4"];

type Point = { asOf: string; btc: number; url?: string };
type Company = {
  id: string;
  name: string;
  ticker: string;
  btc: number;
  asOf: string;
  filed: string;
  form: string;
  url: string;
  note: string;
  includeInTotal: boolean;
  points: Point[];
};
type Fund = {
  ticker: string;
  name: string;
  points: Array<{ asOf: string; btc: number; filed: string; form: string; url: string }>;
};
type StrategyPoint = { asOf: string; btc: number; filed: string; url: string };
type Payload = {
  ok: boolean;
  companies?: { built: string; companies: Company[]; omitted: Array<{ name: string; reason: string }> };
  strategy?: StrategyPoint[];
  etf?: {
    built: string;
    funds: Fund[];
    latestOnly?: Array<{ ticker: string; name: string; points: Array<{ asOf: string; btc: number; url: string }> }>;
    omitted?: Array<{ ticker: string; reason: string }>;
  };
};

type Preset = "bear" | "base" | "bull";
const PRESETS: Record<Preset, { label: string; ceiling: number; midpoint: number }> = {
  bear: { label: "Bear scenario", ceiling: 25, midpoint: 2028 },
  base: { label: "Base scenario", ceiling: 40, midpoint: 2032 },
  bull: { label: "Bull scenario", ceiling: 60, midpoint: 2030 },
};
const RANGES = [
  { id: "1y", label: "1 year", days: 365 },
  { id: "3y", label: "3 years", days: 365 * 3 },
  { id: "all", label: "All", days: null },
] as const;

function yearOf(date: string) {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  const d = Number(date.slice(8, 10));
  return y + (m - 1) / 12 + (d - 1) / 365.25;
}
function logistic(t: number, ceiling: number, k: number, mid: number) {
  return ceiling / (1 + Math.exp(-k * (t - mid)));
}
function steepness(anchorShare: number, ceiling: number, mid: number, anchorT: number) {
  const logit = Math.log(anchorShare / (ceiling - anchorShare));
  return -logit / (mid - anchorT);
}
function fmt(n: number) {
  return n.toLocaleString("en-AU", { maximumFractionDigits: 2 });
}

export function BitcoinHoldingsPanel() {
  const [data, setData] = useState<Payload | null>(null);
  const [sortKey, setSortKey] = useState<"btc" | "name" | "asOf">("btc");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");
  const [selected, setSelected] = useState<string[]>(["mstr", "etf-total"]);
  const [range, setRange] = useState<(typeof RANGES)[number]["id"]>("all");
  const [preset, setPreset] = useState<Preset>("base");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/bitcoin-holdings")
      .then((r) => r.json() as Promise<Payload>)
      .then((j) => {
        if (!cancelled) setData(j);
      })
      .catch(() => {
        if (!cancelled) setData({ ok: false });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const companies = useMemo(() => {
    const rows = [...(data?.companies?.companies ?? [])];
    const latestStrategy = data?.strategy?.at(-1);
    return rows
      .map((c) => (c.id === "mstr" && latestStrategy ? { ...c, btc: latestStrategy.btc, asOf: latestStrategy.asOf, filed: latestStrategy.filed, url: latestStrategy.url } : c))
      .sort((a, b) => {
        const dir = sortDir === "asc" ? 1 : -1;
        if (sortKey === "name") return a.name.localeCompare(b.name) * dir;
        if (sortKey === "asOf") return a.asOf.localeCompare(b.asOf) * dir;
        return (a.btc - b.btc) * dir;
      });
  }, [data, sortKey, sortDir]);

  const funds = useMemo(() => data?.etf?.funds ?? [], [data]);
  const commonDates = useMemo(() => {
    if (!funds.length) return [] as string[];
    const sets = funds.map((f) => new Set(f.points.map((p) => p.asOf)));
    return [...sets[0]!].filter((d) => sets.every((s) => s.has(d))).sort();
  }, [funds]);
  const etfTotals = commonDates.map((date) => ({
    date,
    btc: funds.reduce((sum, f) => sum + (f.points.find((p) => p.asOf === date)?.btc ?? 0), 0),
  }));
  const latestEtf = etfTotals.at(-1) ?? null;
  const latestOnly = data?.etf?.latestOnly ?? [];
  const latestOnlySum = latestOnly.reduce((s, f) => s + (f.points.at(-1)?.btc ?? 0), 0);

  const companyTotal = companies.filter((c) => c.includeInTotal).reduce((s, c) => s + c.btc, 0);

  const seriesCatalog = useMemo(() => {
    const items: Array<{ id: string; label: string; points: Point[] }> = [];
    const strategyPts = (data?.strategy ?? []).map((p) => ({ asOf: p.asOf, btc: p.btc, url: p.url }));
    items.push({ id: "mstr", label: "Strategy", points: strategyPts });
    items.push({ id: "etf-total", label: "ETFs total", points: etfTotals.map((p) => ({ asOf: p.date, btc: p.btc })) });
    for (const f of funds) {
      items.push({ id: `etf-${f.ticker}`, label: f.ticker, points: f.points.map((p) => ({ asOf: p.asOf, btc: p.btc, url: p.url })) });
    }
    for (const c of data?.companies?.companies ?? []) {
      if (c.id === "mstr") continue;
      const pts = c.points.length ? c.points : [{ asOf: c.asOf, btc: c.btc, url: c.url }];
      items.push({ id: c.id, label: c.name, points: pts });
    }
    items.push({
      id: "companies-total",
      label: "Companies total",
      points: [],
    });
    return items;
  }, [data, etfTotals, funds]);

  const cutoff = useMemo(() => {
    const spec = RANGES.find((r) => r.id === range);
    if (!spec?.days) return 0;
    return Date.now() - spec.days * 86400000;
  }, [range]);

  const chartSeries = selected.flatMap((id, i) => {
    const item = seriesCatalog.find((s) => s.id === id);
    if (!item || item.points.length < 2) return [];
    const points = item.points
      .filter((p) => Date.parse(p.asOf) >= cutoff)
      .map((p) => ({ t: Date.parse(p.asOf), v: p.btc }));
    if (points.length < 2) return [];
    return [{ id, label: item.label, color: COLORS[i % COLORS.length]!, points, step: true }];
  });

  const anchorDate = latestEtf?.date ?? null;
  const strategyAtAnchor = useMemo(() => {
    if (!anchorDate || !data?.strategy?.length) return null;
    return data.strategy.filter((p) => p.asOf <= anchorDate).at(-1) ?? null;
  }, [anchorDate, data]);
  const subset = strategyAtAnchor && latestEtf ? strategyAtAnchor.btc + latestEtf.btc : null;
  const subsetShare = subset != null ? (100 * subset) / SUPPLY : null;
  const historyShare = etfTotals.flatMap((row) => {
    const strat = data?.strategy?.filter((p) => p.asOf <= row.date).at(-1);
    if (!strat) return [];
    return [{ t: Date.parse(row.date), v: (100 * (row.btc + strat.btc)) / SUPPLY }];
  });
  const scenario = useMemo(() => {
    if (subsetShare == null || !anchorDate) return [];
    const p = PRESETS[preset];
    const anchorT = yearOf(anchorDate);
    const k = steepness(subsetShare, p.ceiling, p.midpoint, anchorT);
    if (!Number.isFinite(k) || k <= 0) return [];
    const pts = [];
    for (let t = anchorT; t <= 2046; t += 0.25) {
      pts.push({ t: Date.parse(`${Math.floor(t)}-01-01`) + (t % 1) * 365.25 * 86400000, v: logistic(t, p.ceiling, k, p.midpoint) });
    }
    return pts;
  }, [subsetShare, anchorDate, preset]);

  function toggle(id: string) {
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id].slice(-6)));
  }
  function sortBy(key: "btc" | "name" | "asOf") {
    if (sortKey === key) setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    else {
      setSortKey(key);
      setSortDir(key === "name" ? "asc" : "desc");
    }
  }

  return (
    <section className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">Top public-company holders</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
          Each row is a cited filing or issuer notice. Dates differ, so the total is not a single-day snapshot.
          Galaxy is listed but left out of the total because the filing figure is gross. Hut 8 is shown excluding American Bitcoin, which has its own row.
        </p>
        <p className="mt-3 font-mono text-2xl text-foreground">{fmt(companyTotal)} BTC</p>
        <p className="mt-1 text-xs text-muted">Sum of rows marked for the total. Not a same-day count.</p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-wide text-muted">
                <th className="py-2 pr-3 font-medium"><button type="button" onClick={() => sortBy("name")}>Company</button></th>
                <th className="py-2 pr-3 font-medium">Ticker</th>
                <th className="py-2 pr-3 font-medium"><button type="button" onClick={() => sortBy("btc")}>Bitcoin</button></th>
                <th className="py-2 pr-3 font-medium"><button type="button" onClick={() => sortBy("asOf")}>As of</button></th>
                <th className="py-2 font-medium">Source</th>
              </tr>
            </thead>
            <tbody>
              {companies.map((c) => (
                <tr key={c.id} className="border-b border-border/70 align-top">
                  <td className="py-2 pr-3">{c.name}</td>
                  <td className="py-2 pr-3 font-mono">{c.ticker}</td>
                  <td className="py-2 pr-3 font-mono">{fmt(c.btc)}</td>
                  <td className="py-2 pr-3">{c.asOf}</td>
                  <td className="py-2">
                    <a className="text-accent hover:underline" href={c.url} target="_blank" rel="noopener noreferrer">{c.form} {c.filed}</a>
                    <p className="mt-1 text-xs text-muted">{c.note}</p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">US spot bitcoin ETFs</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
          Quarterly bitcoin quantities from Form 10-Q and 10-K filings. The total includes only funds with a common filing date:
          {funds.map((f) => f.ticker).join(", ") || " none yet"}.
        </p>
        {latestEtf ? (
          <p className="mt-3 font-mono text-2xl text-foreground">{fmt(Math.round(latestEtf.btc))} BTC</p>
        ) : null}
        <p className="mt-1 text-xs text-muted">{latestEtf ? `Included funds as of ${latestEtf.date}.` : "Loading ETF filings."}</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-wide text-muted">
                <th className="py-2 pr-3 font-medium">Fund</th>
                <th className="py-2 pr-3 font-medium">Bitcoin</th>
                <th className="py-2 pr-3 font-medium">As of</th>
                <th className="py-2 font-medium">Filing</th>
              </tr>
            </thead>
            <tbody>
              {funds.map((f) => {
                const last = f.points.at(-1);
                return (
                  <tr key={f.ticker} className="border-b border-border/70">
                    <td className="py-2 pr-3">{f.ticker} · {f.name}</td>
                    <td className="py-2 pr-3 font-mono">{last ? fmt(last.btc) : "n/a"}</td>
                    <td className="py-2 pr-3">{last?.asOf ?? ""}</td>
                    <td className="py-2">{last ? <a className="text-accent hover:underline" href={last.url} target="_blank" rel="noopener noreferrer">{last.form}</a> : null}</td>
                  </tr>
                );
              })}
              {latestOnly.map((f) => {
                const last = f.points.at(-1);
                return (
                  <tr key={f.ticker} className="border-b border-border/70">
                    <td className="py-2 pr-3">{f.ticker} · {f.name} · latest only</td>
                    <td className="py-2 pr-3 font-mono">{last ? fmt(last.btc) : "n/a"}</td>
                    <td className="py-2 pr-3">{last?.asOf ?? ""}</td>
                    <td className="py-2">{last ? <a className="text-accent hover:underline" href={last.url} target="_blank" rel="noopener noreferrer">Filing</a> : null}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {latestOnly.length ? (
          <p className="mt-2 text-xs text-muted">
            Latest-only funds are not in the quarterly total. Their latest quantities sum to {fmt(latestOnlySum)} BTC.
          </p>
        ) : null}
        {data?.etf?.omitted?.length ? (
          <p className="mt-2 text-xs text-muted">Omitted from the quarterly series: {data.etf.omitted.map((o) => o.ticker).join(", ")}.</p>
        ) : null}
      </div>

      <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">Holdings over time</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
          Step lines between disclosed dates. Pick up to six series. A series needs at least two cited points in the selected range.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              className={range === r.id ? "rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-white" : "rounded-md border border-border px-3 py-1.5 text-xs text-muted"}
              aria-pressed={range === r.id}
            >
              {r.label}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {seriesCatalog.filter((s) => s.id !== "companies-total").map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => toggle(s.id)}
              className={selected.includes(s.id) ? "rounded-md border border-accent px-2 py-1 text-xs text-foreground" : "rounded-md border border-border px-2 py-1 text-xs text-muted"}
              aria-pressed={selected.includes(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="mt-4">
          <SimpleLineChart
            series={chartSeries}
            ariaLabel="Selected bitcoin holdings over time from filings"
            yFormat={(v) => Math.round(v).toLocaleString("en-AU")}
          />
        </div>
        <p className="mt-2 text-xs text-muted">Sources are the filings linked in the tables above. Strategy history is the Form 8-K series.</p>
      </div>

      <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">Bear, Base and Bull scenarios</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
          These curves are scenarios, not forecasts. Each starts at the latest Strategy plus included ETF share of the 21 million supply cap and moves toward a chosen ceiling. They are not fitted to the filing history.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {(Object.keys(PRESETS) as Preset[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setPreset(id)}
              className={preset === id ? "rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-white" : "rounded-md border border-border px-3 py-1.5 text-xs text-muted"}
              aria-pressed={preset === id}
            >
              {PRESETS[id].label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">
          Selected: {PRESETS[preset].label}, ceiling {PRESETS[preset].ceiling}% of 21 million, midpoint year {PRESETS[preset].midpoint}. Scenario, not a forecast.
          {subsetShare != null ? ` Anchor share ${subsetShare.toFixed(2)}%.` : ""}
        </p>
        <div className="mt-4">
          <SimpleLineChart
            series={[
              { id: "hist", label: "Strategy plus included ETFs, share of supply", color: "#60a5fa", points: historyShare },
              { id: "scenario", label: `${PRESETS[preset].label} (scenario, not a forecast)`, color: "#e8eef4", points: scenario, dashed: true },
            ]}
            ariaLabel="Sourced holdings share with a labelled scenario curve"
            yFormat={(v) => `${v.toFixed(1)}%`}
          />
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-4 text-sm leading-relaxed text-muted sm:p-5">
        <p className="font-medium text-foreground">What is left out</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {(data?.companies?.omitted ?? []).map((o) => (
            <li key={o.name}>{o.name}: {o.reason}</li>
          ))}
        </ul>
        <p className="mt-2">BitcoinTreasuries, issuer personal-use holdings files, Farside and SoSoValue are not used.</p>
        <p className="mt-2">Snapshot built {data?.companies?.built ?? "from filings"}.</p>
      </div>
      <NfaNote />
    </section>
  );
}
