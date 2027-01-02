import type { Metadata } from "next";
import { ChartsBackLink } from "@/components/charts/ChartsBackLink";
import { DigitalCreditPanel } from "@/components/charts/DigitalCreditPanel";
import { MobileViewHint } from "@/components/ui/MobileViewHint";

export const metadata: Metadata = {
  title: "Digital credit",
  description:
    "Strategy and Strive preferred stocks: filing terms, bitcoin coverage scenarios, and prices only where a filing or the owner supplies them. Educational only.",
};

export default function DigitalCreditPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <MobileViewHint />
      <ChartsBackLink category="Crypto markets" />
      <h1 className="text-3xl font-semibold tracking-tight text-foreground">Digital credit</h1>
      <p className="mt-3 max-w-2xl text-sm text-muted">
        Price, stability and risk readings for Strategy and Strive preferred stocks, built from SEC filings.
        Coverage shocks are scenarios, not forecasts.
      </p>
      <div className="mt-8">
        <DigitalCreditPanel />
      </div>
    </div>
  );
}
