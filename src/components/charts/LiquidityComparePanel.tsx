"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { SimpleLineChart } from "@/components/charts/SimpleLineChart";
import { NfaNote } from "@/components/charts/NfaNote";
import type { LiqPayload } from "@/lib/globalLiquidity";

function monthTs(d: string) {
  return Date.parse(`${d}-01T00:00:00Z`);
}

export function LiquidityComparePanel() {
  const [data, setData] = useState<LiqPayload | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/global-liquidity")
      .then((r) => r.json() as Promise<LiqPayload>)
      .then((j) => {
        if (!cancelled) {
          if (j.ok && j.rows?.length) setData(j);
          else setFailed(true);
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const rows = useMemo(() => (data?.rows ?? []).filter((r) => r.d >= "2018-01"), [data]);
  const latest = data?.latest;

  const series = [
    {
      id: "netliq",
      label: "US net liquidity",
      color: "#f59e0b",
      points: rows.filter((r) => r.netliq != null).map((r) => ({ t: monthTs(r.d), v: r.netliq as number })),
    },
    {
      id: "cbUsd",
      label: "Fed plus ECB",
      color: "#60a5fa",
      points: rows.filter((r) => r.cbUsd != null).map((r) => ({ t: monthTs(r.d), v: r.cbUsd as number })),
    },
    {
      id: "m2",
      label: "US M2",
      color: "#94a3b8",
      points: rows.filter((r) => r.m2 != null).map((r) => ({ t: monthTs(r.d), v: r.m2 as number })),
    },
  ];

  return (
    <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">
        Liquidity and US M2
      </h2>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
        This page reuses the existing global liquidity data layer. It does not replace the{" "}
        <Link href="/charts/global-liquidity" className="text-accent hover:underline">
          global liquidity chart
        </Link>
        . Levels are in US$ trillion. Bitcoin and stablecoin supply are not overlaid: see the notes
        below.
      </p>
      {failed ? <p className="mt-4 text-sm text-red-400">Could not load the liquidity series.</p> : null}
      {!data && !failed ? <p className="mt-4 text-sm text-muted">Loading FRED liquidity series…</p> : null}
      {latest ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Readout label="US net liquidity" value={latest.netliq} asOf={latest.d} />
          <Readout label="Fed plus ECB" value={latest.cbUsd} asOf={latest.d} />
          <Readout label="US M2" value={latest.m2} asOf={latest.d} />
        </div>
      ) : null}
      {data?.stored ? (
        <p className="mt-3 text-xs text-muted">
          One or more series are from the stored copy
          {data.storedTo ? `, running to ${data.storedTo}` : ""}.
        </p>
      ) : null}
      <div className="mt-4">
        <SimpleLineChart
          series={series}
          ariaLabel="US net liquidity, Fed plus ECB balance sheets, and US M2"
          yFormat={(v) => v.toFixed(1)}
        />
      </div>
      <div className="mt-4 space-y-2 text-sm leading-relaxed text-muted">
        <p>
          Bitcoin overlay omitted. Coinbase market-data terms and Kraken terms do not allow display
          of their prices to the public without permission. FRED series CBBTCUSD carries Coinbase&apos;s
          copyright notice that reproduction is prohibited without Coinbase&apos;s prior written
          permission.
        </p>
        <p>
          Stablecoin supply omitted. The DefiLlama terms of use, effective 24 June 2025, say the data
          may not be republished in any form without permission. Issuer pages for USDT and USDC do
          not provide a history whose terms clearly allow republication here.
        </p>
        <p>
          Sources: Federal Reserve H.4.1 WALCL and WTREGEN, New York Fed RRPONTSYD, ECB ECBASSETSW,
          Federal Reserve H.10 DEXUSEU, and Federal Reserve H.6 M2SL, retrieved via FRED. ECB data
          are reused with the ECB cited as the source. Latest month in the payload: {latest?.d ?? "unavailable"}.
          {data?.generated ? ` Fetched ${data.generated.slice(0, 10)}.` : ""}
        </p>
      </div>
      <NfaNote />
    </section>
  );
}

function Readout({ label, value, asOf }: { label: string; value: number | null | undefined; asOf: string }) {
  return (
    <div className="rounded-lg border border-border/80 p-3">
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 font-mono text-2xl text-foreground">
        {value == null ? "Unavailable" : `US$${value.toFixed(2)}tn`}
      </p>
      <p className="mt-1 text-xs text-muted">Month {asOf}. Source: FRED, via the global liquidity feed.</p>
    </div>
  );
}
