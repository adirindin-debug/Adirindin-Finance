"use client";

import { useEffect, useState } from "react";
import { SimpleLineChart } from "@/components/charts/SimpleLineChart";
import { NfaNote } from "@/components/charts/NfaNote";

type Point = { asOf: string; btc: number; url: string; filed: string };
type Payload = {
  ok: boolean;
  strategy?: Point[];
  latestStrategy?: Point | null;
  strategyBuilt?: string;
};

export function MstrMnavPanel() {
  const [data, setData] = useState<Payload | null>(null);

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

  const points = (data?.strategy ?? []).map((p) => ({ t: Date.parse(p.asOf), v: p.btc }));
  const latest = data?.latestStrategy;

  return (
    <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">
        Strategy bitcoin holdings
      </h2>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
        Gross and net mNAV, and MSTR priced in bitcoin, both need an MSTR price and a bitcoin price.
        Those prices are not published on this page. The chart below is Strategy&apos;s disclosed
        bitcoin holding from SEC Form 8-K filings, which is one input to mNAV. It is not an mNAV
        reading.
      </p>
      {latest ? (
        <p className="mt-3 font-mono text-3xl text-foreground">
          {latest.btc.toLocaleString("en-AU")} BTC
        </p>
      ) : null}
      <p className="mt-1 text-xs text-muted">
        {latest
          ? `As of ${latest.asOf}. Source: Strategy Form 8-K filed ${latest.filed}.`
          : "Loading Strategy holdings from SEC filings."}
      </p>
      <div className="mt-4">
        <SimpleLineChart
          series={[{ id: "mstr-btc", label: "Strategy bitcoin holdings", color: "#f7931a", points }]}
          ariaLabel="Strategy bitcoin holdings from SEC Form 8-K filings"
          yFormat={(v) => Math.round(v).toLocaleString("en-AU")}
        />
      </div>
      <div className="mt-4 rounded-lg border border-border/80 p-3 text-sm leading-relaxed text-muted">
        <p>
          mNAV and relative strength stay unpublished until a price source is licensed for public
          display. The same options listed on the STRC and STRD page apply: a display licence,
          written permission, owner-entered closes from a licensed terminal, or a link out without
          copying the series.
        </p>
        <p className="mt-2">
          Method that would be used once prices are licensed: gross mNAV = MSTR market capitalisation
          divided by bitcoin held times the bitcoin price. Net mNAV subtracts debt and preferred
          claims and adds disclosed cash and the USD Reserve. No mNAV figure is shown, because the
          price inputs are missing.
        </p>
      </div>
      {latest ? (
        <p className="mt-3 text-xs text-muted">
          Latest filing:{" "}
          <a className="text-accent hover:underline" href={latest.url} target="_blank" rel="noopener noreferrer">
            {latest.url}
          </a>
          . Snapshot built {data?.strategyBuilt ? data.strategyBuilt.slice(0, 10) : "from SEC filings"}.
        </p>
      ) : null}
      <NfaNote />
    </section>
  );
}
