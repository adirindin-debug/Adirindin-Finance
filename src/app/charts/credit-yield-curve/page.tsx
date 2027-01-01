import type { Metadata } from "next";
import { ChartsBackLink } from "@/components/charts/ChartsBackLink";
import { CreditYieldPanel } from "@/components/charts/CreditYieldPanel";
import { MobileViewHint } from "@/components/ui/MobileViewHint";

export const metadata: Metadata = {
  title: "Yield curve and credit stress",
  description:
    "US 10-year minus 2-year Treasury spread from FRED, with inversion markers, and the OFR credit stress category. Educational only.",
};

export default function CreditYieldPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <MobileViewHint />
      <ChartsBackLink category="Macro" />
      <h1 className="text-3xl font-semibold tracking-tight text-foreground">Yield curve and credit stress</h1>
      <p className="mt-3 max-w-2xl text-sm text-muted">
        The 10-year minus 2-year Treasury spread, with inversions marked, and a republishable credit
        stress reading.
      </p>
      <div className="mt-8">
        <CreditYieldPanel />
      </div>
    </div>
  );
}
