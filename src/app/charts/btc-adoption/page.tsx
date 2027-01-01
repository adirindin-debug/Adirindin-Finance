import type { Metadata } from "next";
import { ChartsBackLink } from "@/components/charts/ChartsBackLink";
import { BtcAdoptionPanel } from "@/components/charts/BtcAdoptionPanel";
import { MobileViewHint } from "@/components/ui/MobileViewHint";

export const metadata: Metadata = {
  title: "Bitcoin holdings from SEC filings",
  description:
    "Strategy and selected US spot bitcoin ETF holdings from SEC filings, with Bear, Base and Bull scenarios labelled as scenarios, not forecasts. Educational only.",
};

export default function BtcAdoptionPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <MobileViewHint />
      <ChartsBackLink category="Crypto markets" />
      <h1 className="text-3xl font-semibold tracking-tight text-foreground">Bitcoin holdings from SEC filings</h1>
      <p className="mt-3 max-w-2xl text-sm text-muted">
        Strategy and selected spot ETF bitcoin quantities from SEC filings. Scenario curves are
        labelled as scenarios, not forecasts.
      </p>
      <div className="mt-8">
        <BtcAdoptionPanel />
      </div>
    </div>
  );
}
