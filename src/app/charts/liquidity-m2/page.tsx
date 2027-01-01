import type { Metadata } from "next";
import { ChartsBackLink } from "@/components/charts/ChartsBackLink";
import { LiquidityComparePanel } from "@/components/charts/LiquidityComparePanel";
import { MobileViewHint } from "@/components/ui/MobileViewHint";

export const metadata: Metadata = {
  title: "Liquidity and US M2",
  description:
    "US net liquidity, Fed plus ECB balance sheets and US M2 from FRED, reusing the global liquidity data layer. Educational only.",
};

export default function LiquidityM2Page() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <MobileViewHint />
      <ChartsBackLink category="Macro" />
      <h1 className="text-3xl font-semibold tracking-tight text-foreground">Liquidity and US M2</h1>
      <p className="mt-3 max-w-2xl text-sm text-muted">
        A comparison view of global liquidity and US M2. The existing global liquidity page is
        unchanged.
      </p>
      <div className="mt-8">
        <LiquidityComparePanel />
      </div>
    </div>
  );
}
