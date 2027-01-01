"use client";

import { useEffect, useMemo, useState } from "react";
import { SimpleLineChart } from "@/components/charts/SimpleLineChart";
import { NfaNote } from "@/components/charts/NfaNote";

const SUPPLY = 21_000_000;

type StrategyPoint = { asOf: string; btc: number; filed: string; url: string };
type Fund = {
  ticker: string;
  name: string;
  points: Array<{ asOf: string; btc: number; filed: string; form: string; url: string }>;
};
type Payload = {
  ok: boolean;
  strategy?: StrategyPoint[];
  funds?: Fund[];
  omitted?: Array<{ ticker: string; reason: string }>;
  latestOnly?: Array<{ ticker: string; points: Array<{ asOf: string; btc: number }> }>;
  latestStrategy?: StrategyPoint | null;
  strategyBuilt?: string;
  etfBuilt?: string;
};

type Preset = "bear" | "base" | "bull";

const PRESETS: Record<Preset, { label: string; ceiling: number; midpoint: number }> = {
  bear: { label: "Bear scenario", ceiling: 25, midpoint: 2028 },
  base: { label: "Base scenario", ceiling: 40, midpoint: 2032 },
  bull: { label: "Bull scenario", ceiling: 60, midpoint: 2030 },
};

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

export function BtcAdoptionPanel() {
  const [data, setData] = useState<Payload | null>(null);
  const [preset, setPreset] = useState<Preset>("base");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/btc-adoption")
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

  const funds = data?.funds;
  const commonDates = useMemo(() => {
    if (!funds?.length) return [] as string[];
    const sets = funds.map((f) => new Set(f.points.map((p) => p.asOf)));
    return [...sets[0]!].filter((d) => sets.every((s) => s.has(d))).sort();
  }, [funds]);

  const etfTotals = commonDates.map((date) => {
    const btc = (funds ?? []).reduce((sum, f) => sum + (f.points.find((p) => p.asOf === date)?.btc ?? 0), 0);
    return { date, btc };
  });

  const anchorDate = commonDates[commonDates.length - 1] ?? null;
  const strategyAtAnchor = useMemo(() => {
    if (!anchorDate || !data?.strategy?.length) return null;
    const prior = data.strategy.filter((p) => p.asOf <= anchorDate);
    return prior[prior.length - 1] ?? null;
  }, [anchorDate, data]);

  const etfAtAnchor = etfTotals[etfTotals.length - 1] ?? null;
  const subset = strategyAtAnchor && etfAtAnchor ? strategyAtAnchor.btc + etfAtAnchor.btc : null;
  const subsetShare = subset != null ? (100 * subset) / SUPPLY : null;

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

  const historyShare = etfTotals.flatMap((row) => {
    const strat = data?.strategy?.filter((p) => p.asOf <= row.date).at(-1);
    if (!strat) return [];
    return [{ t: Date.parse(row.date), v: (100 * (row.btc + strat.btc)) / SUPPLY }];
  });

  const flows = etfTotals.slice(1).map((row, i) => ({
    date: row.date,
    change: row.btc - etfTotals[i]!.btc,
  }));

  return (
    <section className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">
          Sourced bitcoin holdings
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
          Strategy holdings come from Form 8-K filings. ETF holdings come from Form 10-Q and 10-K
          filings, and are quarterly. The ETF total includes only funds whose filings yielded a clear
          bitcoin quantity: {(funds ?? []).map((f) => f.ticker).join(", ") || "none yet"}. This is a sourced
          subset, not a count of every institution.
        </p>
        {subset != null && anchorDate ? (
          <>
            <p className="mt-3 font-mono text-3xl text-foreground">
              {Math.round(subset).toLocaleString("en-AU")} BTC
            </p>
            <p className="mt-1 text-xs text-muted">
              {subsetShare?.toFixed(2)}% of the 21 million bitcoin supply cap. ETF quantities as of{" "}
              {anchorDate}. Strategy holdings as of {strategyAtAnchor?.asOf}, from the 8-K filed{" "}
              {strategyAtAnchor?.filed}.
            </p>
          </>
        ) : (
          <p className="mt-3 text-sm text-muted">Loading SEC holdings.</p>
        )}
        <div className="mt-4">
          <SimpleLineChart
            series={[
              {
                id: "strategy",
                label: "Strategy 8-K holdings",
                color: "#f7931a",
                points: (data?.strategy ?? []).map((p) => ({ t: Date.parse(p.asOf), v: p.btc })),
              },
              {
                id: "etf",
                label: "Included ETF filings",
                color: "#60a5fa",
                points: etfTotals.map((p) => ({ t: Date.parse(p.date), v: p.btc })),
              },
            ]}
            ariaLabel="Strategy and selected ETF bitcoin holdings from SEC filings"
            yFormat={(v) => Math.round(v).toLocaleString("en-AU")}
          />
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">
          Change in reported ETF bitcoin quantity
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
          Quarter-to-quarter change in the summed bitcoin quantity of the included funds. This is a
          holdings change from SEC filings. It is not a daily creation and redemption flow, and it is
          not a dollar flow.
        </p>
        <div className="mt-4">
          <SimpleLineChart
            series={[
              {
                id: "flow",
                label: "Quarterly change in ETF bitcoin quantity",
                color: "#3dcc9a",
                points: flows.map((f) => ({ t: Date.parse(f.date), v: f.change })),
              },
            ]}
            ariaLabel="Quarterly change in reported ETF bitcoin quantity"
            yFormat={(v) => Math.round(v).toLocaleString("en-AU")}
            zeroLine
          />
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">
          Bear, Base and Bull scenarios
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
          These curves are scenarios, not forecasts. Each one is an own assumption that starts at the
          latest sourced subset share and moves toward a chosen ceiling. They are not fitted to the
          filing history, and they are not a prediction.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {(Object.keys(PRESETS) as Preset[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setPreset(id)}
              className={
                preset === id
                  ? "rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-white"
                  : "rounded-md border border-border px-3 py-1.5 text-xs text-muted"
              }
              aria-pressed={preset === id}
            >
              {PRESETS[id].label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">
          Selected: {PRESETS[preset].label}, ceiling {PRESETS[preset].ceiling}% of 21 million,
          midpoint year {PRESETS[preset].midpoint}. Scenario, not a forecast.
        </p>
        <div className="mt-4">
          <SimpleLineChart
            series={[
              { id: "hist", label: "Sourced subset share", color: "#60a5fa", points: historyShare },
              {
                id: "scenario",
                label: `${PRESETS[preset].label} (scenario, not a forecast)`,
                color: "#e8eef4",
                points: scenario,
                dashed: true,
              },
            ]}
            ariaLabel="Sourced subset share of bitcoin supply with a labelled scenario curve"
            yFormat={(v) => `${v.toFixed(1)}%`}
          />
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-4 text-sm leading-relaxed text-muted sm:p-5">
        <p className="font-medium text-foreground">What is not on this page</p>
        <p className="mt-2">
          A count of public treasury companies is not shown. BitcoinTreasuries.net terms forbid
          scraping and limit reuse to personal, non-commercial use with attribution. A complete count
          was not rebuilt from every company&apos;s own filings.
        </p>
        <p className="mt-2">
          Daily ETF dollar flows are not shown. Farside and SoSoValue are excluded. Issuer holdings
          pages, including the iShares IBIT holdings file, state that the content is for personal,
          non-commercial use and may not be copied or distributed.
        </p>
        {data?.latestOnly?.length ? (
          <p className="mt-2">
            Latest filing quantity kept off the common total:{" "}
            {data.latestOnly
              .map((f) => {
                const last = f.points[f.points.length - 1];
                return last ? `${f.ticker} ${Math.round(last.btc).toLocaleString("en-AU")} BTC as of ${last.asOf}` : f.ticker;
              })
              .join("; ")}
            .
          </p>
        ) : null}
        {data?.omitted?.length ? (
          <p className="mt-2">
            Funds omitted from the quarterly total: {data.omitted.map((o) => o.ticker).join(", ")}.
          </p>
        ) : null}
        <p className="mt-2">
          Snapshots built {data?.strategyBuilt?.slice(0, 10) ?? "from SEC filings"} for Strategy and{" "}
          {data?.etfBuilt?.slice(0, 10) ?? "from SEC filings"} for the ETF filings. Latest Strategy
          filing:{" "}
          {data?.latestStrategy ? (
            <a className="text-accent hover:underline" href={data.latestStrategy.url} target="_blank" rel="noopener noreferrer">
              {data.latestStrategy.filed}
            </a>
          ) : (
            "unavailable"
          )}
          .
        </p>
      </div>
      <NfaNote />
    </section>
  );
}
