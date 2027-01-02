import type { Metadata } from "next";
import { ChartsBackLink } from "@/components/charts/ChartsBackLink";
import { BitcoinHoldingsPanel } from "@/components/charts/BitcoinHoldingsPanel";
import { MobileViewHint } from "@/components/ui/MobileViewHint";

export const metadata: Metadata = {
  title: "Companies and ETF bitcoin holdings",
  description:
    "Public-company and US spot ETF bitcoin holdings from SEC filings and issuer notices, with a holdings chart and labelled scenarios. Educational only.",
};

export default function BitcoinHoldingsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <MobileViewHint />
      <ChartsBackLink category="Crypto markets" />
      <h1 className="text-3xl font-semibold tracking-tight text-foreground">Companies and ETF bitcoin holdings</h1>
      <p className="mt-3 max-w-2xl text-sm text-muted">
        Strategy, other public companies, and US spot bitcoin ETFs, from primary disclosures. Scenario curves are labelled as scenarios, not forecasts.
      </p>
      <div className="mt-8">
        <BitcoinHoldingsPanel />
      </div>
    </div>
  );
}
