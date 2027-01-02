"use client";

import { useEffect, useMemo, useState } from "react";
import { NfaNote } from "@/components/charts/NfaNote";
import snapshot from "@/data/digital-credit-snapshot.json";
import closesFile from "@/data/digital-credit-closes.json";

type Product = (typeof snapshot.strategy.products)[number];
type Close = { date: string; ticker: string; close: number; currency: string; sourceNote: string };

function fmtUsd(n: number, digits = 0) {
  return n.toLocaleString("en-AU", { style: "currency", currency: "USD", maximumFractionDigits: digits });
}
function fmtNum(n: number, digits = 0) {
  return n.toLocaleString("en-AU", { maximumFractionDigits: digits });
}
function fmtDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1)).toLocaleDateString("en-AU", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function notionalUsd(p: Product, fx: number) {
  const local = p.shares * p.statedAmount;
  return p.currency === "EUR" ? local * fx : local;
}

export function DigitalCreditPanel() {
  const [btc, setBtc] = useState<number | null>(null);
  const [btcSource, setBtcSource] = useState<string>("");
  const [btcAsOf, setBtcAsOf] = useState<string>("");
  const [shock, setShock] = useState(0);
  const fx = snapshot.fx.rate;

  useEffect(() => {
    let cancelled = false;
    fetch("/api/btc-info", { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { ok?: boolean; btcPrice?: number; source?: string; asOf?: string }) => {
        if (cancelled || !j?.ok || !j.btcPrice) return;
        setBtc(j.btcPrice);
        setBtcSource(j.source === "yahoo" ? "Yahoo Finance BTC-USD, homepage fallback" : "Coinbase BTC-USD ticker, same feed as the homepage");
        setBtcAsOf(j.asOf ?? "");
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const scenarioPrice = btc != null ? btc * (1 + shock / 100) : null;
  const closes = (closesFile.closes ?? []) as Close[];

  const strategyRows = useMemo(() => {
    const products = snapshot.strategy.products;
    return products.map((p) => {
      const notional = notionalUsd(p, fx);
      const senior = products
        .filter((q) => q.seniorityRank <= p.seniorityRank)
        .reduce((sum, q) => sum + notionalUsd(q, fx), 0);
      const claims = snapshot.strategy.debtUsd + senior;
      const annual = notional * p.dividendRate;
      return { p, notional, claims, annual };
    });
  }, [fx]);

  const strategyAnnual = strategyRows.reduce((s, r) => s + r.annual, 0);
  const striveRows = snapshot.strive.products.map((p) => {
    const notional = p.shares * p.statedAmount;
    const senior = snapshot.strive.products
      .filter((q) => q.seniorityRank <= p.seniorityRank)
      .reduce((sum, q) => sum + q.shares * q.statedAmount, 0);
    return { p, notional, claims: senior, annual: notional * p.dividendRate };
  });
  const striveAnnual = striveRows.reduce((s, r) => s + r.annual, 0);

  const strategyNav = scenarioPrice != null ? snapshot.strategy.btc * scenarioPrice : null;
  const striveNav = scenarioPrice != null ? snapshot.strive.btc * scenarioPrice : null;

  return (
    <section className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">Digital credit products</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
          Strategy and Strive preferred stocks, from SEC filings. Strategy figures for STRC shares outstanding
          are rolled forward from the 30 September 2026 Form 10-Q using later weekly repurchase updates.
          Strive share counts are from the Form 8-K filed 28 December 2026.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-wide text-muted">
                <th className="py-2 pr-3 font-medium">Issuer</th>
                <th className="py-2 pr-3 font-medium">Ticker</th>
                <th className="py-2 pr-3 font-medium">Stated amount</th>
                <th className="py-2 pr-3 font-medium">Dividend</th>
                <th className="py-2 pr-3 font-medium">Frequency</th>
                <th className="py-2 pr-3 font-medium">Cumulative</th>
                <th className="py-2 pr-3 font-medium">Seniority</th>
                <th className="py-2 pr-3 font-medium">Shares</th>
                <th className="py-2 font-medium">Notional</th>
              </tr>
            </thead>
            <tbody>
              {snapshot.strategy.products.map((p) => (
                <tr key={p.ticker} className="border-b border-border/70 align-top">
                  <td className="py-2 pr-3">Strategy</td>
                  <td className="py-2 pr-3 font-mono">{p.ticker}</td>
                  <td className="py-2 pr-3">{p.currency === "EUR" ? "€100" : "US$100"}</td>
                  <td className="py-2 pr-3">{(p.dividendRate * 100).toFixed(2)}%</td>
                  <td className="py-2 pr-3 text-muted">{p.frequency}</td>
                  <td className="py-2 pr-3">{p.cumulative ? "Yes" : "No"}</td>
                  <td className="py-2 pr-3 text-muted">{p.seniority}</td>
                  <td className="py-2 pr-3 font-mono">{fmtNum(p.shares)}</td>
                  <td className="py-2 font-mono">{fmtUsd(notionalUsd(p, fx))}</td>
                </tr>
              ))}
              {snapshot.strive.products.map((p) => (
                <tr key={p.ticker} className="border-b border-border/70 align-top">
                  <td className="py-2 pr-3">Strive</td>
                  <td className="py-2 pr-3 font-mono">{p.ticker}</td>
                  <td className="py-2 pr-3">US$100</td>
                  <td className="py-2 pr-3">{(p.dividendRate * 100).toFixed(2)}%</td>
                  <td className="py-2 pr-3 text-muted">{p.frequency}</td>
                  <td className="py-2 pr-3">{p.cumulative ? "Yes" : "No"}</td>
                  <td className="py-2 pr-3 text-muted">{p.seniority}</td>
                  <td className="py-2 pr-3 font-mono">{fmtNum(p.shares)}</td>
                  <td className="py-2 font-mono">{fmtUsd(p.shares * p.statedAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted">
          STRC rate source: Strategy Form 8-K filed 16 December 2026, 12.00% for January 2027 record dates.
          SATA rate source: Strive Form 8-K filed 15 December 2026, 13.50% from 1 January 2027.
          STRE notional uses FRED DEXUSEU {fx} US dollars per euro on {fmtDate(snapshot.fx.asOf)}.
          Term sources are linked in the snapshot citations below.
        </p>
      </div>

      <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">Price and effective yield</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
          No free price source was found whose terms allow these preferred closes to be republished on a public
          site. Yahoo, Stooq, Nasdaq website quotes, Cboe delayed quotes, Tiingo, and aggregator APIs that
          restate those feeds are not used. Daily closes appear only if the owner enters them in
          src/data/digital-credit-closes.json.
        </p>
        {closes.length === 0 ? (
          <p className="mt-3 text-sm text-foreground">No owner-entered closes are on file. Price and effective yield versus par are blank until a cited close is added.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wide text-muted">
                  <th className="py-2 pr-3 font-medium">Ticker</th>
                  <th className="py-2 pr-3 font-medium">Close</th>
                  <th className="py-2 pr-3 font-medium">Vs stated amount</th>
                  <th className="py-2 pr-3 font-medium">Effective yield</th>
                  <th className="py-2 font-medium">Entered</th>
                </tr>
              </thead>
              <tbody>
                {closes.map((c) => {
                  const product = [...snapshot.strategy.products, ...snapshot.strive.products].find((p) => p.ticker === c.ticker);
                  const stated = product?.statedAmount ?? 100;
                  const vs = ((c.close - stated) / stated) * 100;
                  const yld = product ? (product.dividendRate * stated) / c.close : null;
                  return (
                    <tr key={`${c.ticker}-${c.date}`} className="border-b border-border/70">
                      <td className="py-2 pr-3 font-mono">{c.ticker}</td>
                      <td className="py-2 pr-3 font-mono">{c.close.toFixed(2)} {c.currency}</td>
                      <td className="py-2 pr-3">{vs.toFixed(2)}%</td>
                      <td className="py-2 pr-3">{yld != null ? `${(yld * 100).toFixed(2)}%` : "n/a"}</td>
                      <td className="py-2 text-muted">Price as entered by owner on {fmtDate(c.date)}. {c.sourceNote}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <h3 className="mt-5 text-sm font-medium text-foreground">Prices disclosed in filings</h3>
        <p className="mt-1 text-xs text-muted">These are offering prices or an issuer repurchase average. They are not current market closes.</p>
        <ul className="mt-2 space-y-1 text-sm text-muted">
          {snapshot.filingPrices.map((row) => (
            <li key={`${row.ticker}-${row.kind}`}>
              {row.ticker}: {row.kind}, {row.currency === "EUR" ? "€" : "US$"}{row.price.toFixed(2)} as of {fmtDate(row.asOf)}.{" "}
              <a className="text-accent hover:underline" href={row.url} target="_blank" rel="noopener noreferrer">Filing</a>
              {"note" in row && row.note ? ` ${row.note}` : ""}
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-accent">Bitcoin coverage scenarios</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
          Coverage equals bitcoin NAV divided by the notional of that instrument plus everything senior to it,
          including Strategy debt. These are scenarios, not forecasts. The bitcoin price is the same homepage
          feed. A lower price is a chosen shock, not a prediction.
        </p>
        <p className="mt-3 font-mono text-2xl text-foreground">
          {btc != null ? fmtUsd(btc) : "Bitcoin price unavailable"}
        </p>
        <p className="mt-1 text-xs text-muted">
          {btcSource || "Loading the homepage bitcoin price."}
          {btcAsOf ? ` As of ${btcAsOf}.` : ""}
          {" "}Coinbase market-data terms restrict public display. The homepage already uses this feed. That licence point is flagged for the owner.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {[0, -25, -50, -75].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setShock(s)}
              className={shock === s ? "rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-white" : "rounded-md border border-border px-3 py-1.5 text-xs text-muted"}
              aria-pressed={shock === s}
            >
              {s === 0 ? "Current price" : `${s}% scenario`}
            </button>
          ))}
        </div>
        <label className="mt-4 block text-xs text-muted">
          Bitcoin price shock: {shock}%
          <input
            className="mt-2 w-full"
            type="range"
            min={-80}
            max={20}
            step={1}
            value={shock}
            onChange={(e) => setShock(Number(e.target.value))}
          />
        </label>
        <p className="mt-2 text-sm text-foreground">
          Scenario price: {scenarioPrice != null ? fmtUsd(scenarioPrice) : "n/a"}
          {shock !== 0 ? " (scenario, not a forecast)" : ""}
        </p>

        <h3 className="mt-5 text-sm font-medium text-foreground">Strategy</h3>
        <p className="mt-1 text-xs text-muted">
          {fmtNum(snapshot.strategy.btc)} BTC as of {fmtDate(snapshot.strategy.btcAsOf)}, Form 8-K filed {fmtDate(snapshot.strategy.btcFiled)}.
          USD Reserve {fmtUsd(snapshot.strategy.usdReserve)} and USD Cash {fmtUsd(snapshot.strategy.usdCash)} as of {fmtDate(snapshot.strategy.reserveAsOf)}.
          Debt {fmtUsd(snapshot.strategy.debtUsd)} as of {fmtDate(snapshot.strategy.debtAsOf)}.
          Annual preferred dividend obligation about {fmtUsd(strategyAnnual)} at the rates above.
        </p>
        <CoverageTable
          rows={strategyRows.map((r) => ({
            ticker: r.p.ticker,
            coverage: strategyNav != null && r.claims > 0 ? strategyNav / r.claims : null,
            yearsReserve: r.annual > 0 ? snapshot.strategy.usdReserve / r.annual : null,
            yearsNav: strategyNav != null && r.annual > 0 ? strategyNav / r.annual : null,
          }))}
        />
        <p className="mt-2 text-xs text-muted">
          Reserve years use the USD Reserve only, divided by that series’ own annual dividend. They are not a promise that the reserve is reserved for one series.
          NAV years use bitcoin NAV divided by that series’ annual dividend, before debt and other claims.
        </p>

        <h3 className="mt-5 text-sm font-medium text-foreground">Strive</h3>
        <p className="mt-1 text-xs text-muted">
          {fmtNum(snapshot.strive.btc)} BTC and cash {fmtUsd(snapshot.strive.cashUsd)} as of {fmtDate(snapshot.strive.btcAsOf)}, Form 8-K filed {fmtDate(snapshot.strive.btcFiled)}.
          Annual preferred dividend obligation about {fmtUsd(striveAnnual)}.
          {snapshot.strive.debtNote}
        </p>
        <CoverageTable
          rows={striveRows.map((r) => ({
            ticker: r.p.ticker,
            coverage: striveNav != null && r.claims > 0 ? striveNav / r.claims : null,
            yearsReserve: r.annual > 0 ? snapshot.strive.cashUsd / r.annual : null,
            yearsNav: striveNav != null && r.annual > 0 ? striveNav / r.annual : null,
          }))}
        />
        <p className="mt-2 text-xs text-muted">
          Strive cash years use cash and cash equivalents divided by that series’ annual dividend. Strive also held Strategy STRC with a fair value of {fmtUsd(snapshot.strive.strcFairValueUsd)} as of {fmtDate(snapshot.strive.btcAsOf)}. That STRC position is not counted as bitcoin.
        </p>
      </div>

      <div className="rounded-xl border border-border bg-card p-4 text-sm leading-relaxed text-muted sm:p-5">
        <p className="font-medium text-foreground">Sources</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li><a className="text-accent hover:underline" href={snapshot.strategy.sharesUrl} target="_blank" rel="noopener noreferrer">Strategy Form 10-Q, quarter ended 30 September 2026</a></li>
          <li><a className="text-accent hover:underline" href={snapshot.strategy.btcUrl} target="_blank" rel="noopener noreferrer">Strategy Form 8-K filed 28 December 2026</a></li>
          <li><a className="text-accent hover:underline" href="https://www.sec.gov/Archives/edgar/data/1050446/000119312526498519/mstr-20261215.htm" target="_blank" rel="noopener noreferrer">Strategy Form 8-K filed 16 December 2026, January dividend rates</a></li>
          <li><a className="text-accent hover:underline" href={snapshot.strive.btcUrl} target="_blank" rel="noopener noreferrer">Strive Form 8-K filed 28 December 2026</a></li>
          <li><a className="text-accent hover:underline" href={snapshot.strive.products[0]!.termsUrl} target="_blank" rel="noopener noreferrer">Strive Form 10-Q, quarter ended 30 September 2026</a></li>
          <li><a className="text-accent hover:underline" href={snapshot.fx.url} target="_blank" rel="noopener noreferrer">FRED DEXUSEU</a></li>
        </ul>
        <p className="mt-3">{snapshot.strategy.sharesMethod}</p>
      </div>
      <NfaNote />
    </section>
  );
}

function CoverageTable({
  rows,
}: {
  rows: Array<{ ticker: string; coverage: number | null; yearsReserve: number | null; yearsNav: number | null }>;
}) {
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full min-w-[520px] text-left text-sm">
        <thead>
          <tr className="border-b border-border text-xs uppercase tracking-wide text-muted">
            <th className="py-2 pr-3 font-medium">Ticker</th>
            <th className="py-2 pr-3 font-medium">BTC coverage</th>
            <th className="py-2 pr-3 font-medium">Years of own dividend, cash reserve</th>
            <th className="py-2 font-medium">Years of own dividend, BTC NAV</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.ticker} className="border-b border-border/70">
              <td className="py-2 pr-3 font-mono">{r.ticker}</td>
              <td className="py-2 pr-3 font-mono">{r.coverage != null ? `${r.coverage.toFixed(2)}x` : "n/a"}</td>
              <td className="py-2 pr-3 font-mono">{r.yearsReserve != null ? r.yearsReserve.toFixed(1) : "n/a"}</td>
              <td className="py-2 font-mono">{r.yearsNav != null ? r.yearsNav.toFixed(1) : "n/a"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
