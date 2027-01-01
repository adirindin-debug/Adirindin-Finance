"use client";

import { useEffect, useMemo, useState } from "react";
import { SimpleLineChart } from "@/components/charts/SimpleLineChart";
import { NfaNote } from "@/components/charts/NfaNote";

type Point = { date: string; value: number };
type Payload = {
  ok: boolean;
  error?: string;
  curve?: { points: Point[]; latest: Point; inversions: Array<{ start: string; end: string }> };
  credit?: { points: Point[]; latest: Point };
};

function ts(date: string) {
  return Date.parse(`${date}T00:00:00Z`);
}

export function CreditYieldPanel() {
  const [data, setData] = useState<Payload | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/credit-yield-curve")
      .then((r) => r.json() as Promise<Payload>)
      .then((j) => {
        if (!cancelled) setData(j);
      })
      .catch(() => {
        if (!cancelled) setData({ ok: false, error: "Could not load credit and yield-curve series." });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const curve = data?.curve;
  const credit = data?.credit;
  const curvePoints = useMemo(
    () => (curve?.points ?? []).filter((p) => p.date >= "2000-01-01").map((p) => ({ t: ts(p.date), v: p.value })),
    [curve],
  );
  const creditPoints = useMemo(
    () => (credit?.points ?? []).filter((p) => p.date >= "2018-01-01").map((p) => ({ t: ts(p.date), v: p.value })),
    [credit],
  );
  const markers = (curve?.inversions ?? [])
    .filter((inv) => inv.start >= "2000-01-01")
    .map((inv) => ({ t: ts(inv.start), label: inv.start }));

  return (
    <section className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">
          10-year minus 2-year Treasury spread
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
          Daily spread in percentage points. The horizontal line is zero. A dashed marker is drawn
          where an inversion starts, meaning the 10-year yield is below the 2-year yield.
        </p>
        {curve?.latest ? (
          <p className="mt-3 font-mono text-3xl text-foreground">{curve.latest.value.toFixed(2)}</p>
        ) : null}
        <p className="mt-1 text-xs text-muted">
          {curve?.latest
            ? `As of ${curve.latest.date}. Source: Federal Reserve Bank of St. Louis, T10Y2Y, via FRED.`
            : "Loading T10Y2Y."}
        </p>
        <div className="mt-4">
          <SimpleLineChart
            series={[{ id: "t10y2y", label: "10-year minus 2-year", color: "#7dd3fc", points: curvePoints }]}
            ariaLabel="10-year minus 2-year Treasury spread with inversion markers"
            yFormat={(v) => v.toFixed(2)}
            zeroLine
            markers={markers}
          />
        </div>
        {curve?.inversions?.length ? (
          <p className="mt-3 text-xs text-muted">
            {curve.inversions.filter((inv) => inv.start >= "2000-01-01").length} inversion starts
            since 2000 are marked on the chart. Latest marked start:{" "}
            {curve.inversions.filter((inv) => inv.start >= "2000-01-01").at(-1)?.start}.
          </p>
        ) : null}
      </div>

      <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">
          Credit stress, OFR Financial Stress Index
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
          The ICE BofA US high-yield option-adjusted spread, FRED series BAMLH0A0HYM2, is not
          published on this page. FRED states that reproduction of that ICE data in any form is
          prohibited except with ICE Data Indices&apos; prior written permission, and that the series
          is for internal use only. The chart below is the credit category of the OFR Financial
          Stress Index. It is a stress contribution, not a high-yield spread in percentage points.
          Zero is the long-run average. A higher reading means more credit stress than average.
        </p>
        {credit?.latest ? (
          <p className="mt-3 font-mono text-3xl text-foreground">{credit.latest.value.toFixed(3)}</p>
        ) : null}
        <p className="mt-1 text-xs text-muted">
          {credit?.latest
            ? `As of ${credit.latest.date}. Source: Office of Financial Research, OFR Financial Stress Index, credit category.`
            : "Loading the OFR credit category."}
        </p>
        <div className="mt-4">
          <SimpleLineChart
            series={[{ id: "ofr-credit", label: "OFR credit category", color: "#fb923c", points: creditPoints }]}
            ariaLabel="OFR Financial Stress Index credit category"
            yFormat={(v) => v.toFixed(2)}
            zeroLine
          />
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted">
          OFR legal notice: no copyright may be claimed for work on the OFR website created by a
          federal employee in the course of their duties. Credit is requested. The OFR notes that the
          index publishes with data current from two business days prior.
        </p>
      </div>
      {data && !data.ok ? <p className="text-sm text-red-400">{data.error}</p> : null}
      <NfaNote />
    </section>
  );
}
