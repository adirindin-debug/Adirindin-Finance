"use client";

import { useEffect, useState } from "react";
import { NfaNote } from "@/components/charts/NfaNote";

type Payload = {
  ok: boolean;
  latest?: { asOf: string; btc: number; url: string; filed: string } | null;
  statedAmountSource?: { filing: string; filed: string; url: string; note: string };
  error?: string;
};

export function PreferredParPanel() {
  const [data, setData] = useState<Payload | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/strategy-disclosures")
      .then((r) => r.json() as Promise<Payload>)
      .then((j) => {
        if (!cancelled) setData(j);
      })
      .catch(() => {
        if (!cancelled) setData({ ok: false, error: "Could not load Strategy filing facts." });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">
        STRC and STRD against the US$100 stated amount
      </h2>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
        STRC is designed to trade near its US$100 stated amount. Strategy&apos;s 10-Q says it will not
        issue STRC below that stated amount. A price chart is not published here because no daily
        price source was found whose terms allow republication on a public site without a paid
        licence or written permission.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-border/80 p-3">
          <p className="text-xs uppercase tracking-wide text-muted">STRC stated amount</p>
          <p className="mt-1 font-mono text-2xl text-foreground">US$100</p>
          <p className="mt-1 text-xs text-muted">Source: Strategy Form 10-Q, filed 2 Nov 2026, for the quarter ended 30 Sep 2026.</p>
        </div>
        <div className="rounded-lg border border-border/80 p-3">
          <p className="text-xs uppercase tracking-wide text-muted">Latest disclosed bitcoin holdings</p>
          <p className="mt-1 font-mono text-2xl text-foreground">
            {data?.latest ? data.latest.btc.toLocaleString("en-AU") : "…"} BTC
          </p>
          <p className="mt-1 text-xs text-muted">
            {data?.latest
              ? `As of ${data.latest.asOf}, from the Strategy Form 8-K filed ${data.latest.filed}.`
              : "Loading the latest Strategy 8-K figure."}
          </p>
        </div>
      </div>

      <div className="mt-5 rounded-lg border border-border/80 p-3 text-sm leading-relaxed text-muted">
        <p className="font-medium text-foreground">Price sources checked and not used</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Yahoo Finance, Stooq and TradingView are excluded by the site owner.</li>
          <li>Strategy.com shows STRC, STRD and MSTR prices, and says those prices come from Nasdaq and Massive. Strategy&apos;s terms do not grant a right to republish that market data.</li>
          <li>Free vendor feeds that restate Yahoo or other exchange closes are not a clean licence.</li>
        </ul>
        <p className="mt-3 font-medium text-foreground">Options before a price chart can go live</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>A market-data contract that expressly allows delayed prices to be displayed on a public website.</li>
          <li>Written permission from the exchange or vendor that owns the closes.</li>
          <li>Closes entered by the owner from a licensed terminal, with that source named on the page.</li>
          <li>A link to Strategy&apos;s own pages, without copying the price series onto this site.</li>
        </ul>
      </div>

      {data?.latest ? (
        <p className="mt-4 text-xs text-muted">
          Holdings source:{" "}
          <a className="text-accent hover:underline" href={data.latest.url} target="_blank" rel="noopener noreferrer">
            SEC filing {data.latest.filed}
          </a>
          . Stated amount source:{" "}
          <a
            className="text-accent hover:underline"
            href={data.statedAmountSource?.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            Strategy 10-Q
          </a>
          .
        </p>
      ) : null}
      {data && !data.ok ? <p className="mt-3 text-sm text-red-400">{data.error}</p> : null}
      <NfaNote />
    </section>
  );
}
