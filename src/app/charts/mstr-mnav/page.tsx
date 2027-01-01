import type { Metadata } from "next";
import { ChartsBackLink } from "@/components/charts/ChartsBackLink";
import { MstrMnavPanel } from "@/components/charts/MstrMnavPanel";
import { MobileViewHint } from "@/components/ui/MobileViewHint";

export const metadata: Metadata = {
  title: "MSTR mNAV and relative strength",
  description:
    "Strategy bitcoin holdings from SEC filings. mNAV and MSTR versus bitcoin relative strength need licensed prices and are not calculated here. Educational only.",
};

export default function MstrMnavPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <MobileViewHint />
      <ChartsBackLink category="Crypto markets" />
      <h1 className="text-3xl font-semibold tracking-tight text-foreground">MSTR mNAV</h1>
      <p className="mt-3 max-w-2xl text-sm text-muted">
        Strategy bitcoin holdings from SEC filings. mNAV and MSTR versus bitcoin are not calculated,
        because a republishable price source was not found.
      </p>
      <div className="mt-8">
        <MstrMnavPanel />
      </div>
    </div>
  );
}
