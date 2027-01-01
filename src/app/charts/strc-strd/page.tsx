import type { Metadata } from "next";
import { ChartsBackLink } from "@/components/charts/ChartsBackLink";
import { PreferredParPanel } from "@/components/charts/PreferredParPanel";
import { MobileViewHint } from "@/components/ui/MobileViewHint";

export const metadata: Metadata = {
  title: "STRC and STRD stated amount",
  description:
    "Strategy preferred stocks STRC and STRD against the US$100 stated amount, using SEC filing facts. Price series are not republished. Educational only.",
};

export default function StrcStrdPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <MobileViewHint />
      <ChartsBackLink category="Crypto markets" />
      <h1 className="text-3xl font-semibold tracking-tight text-foreground">STRC and STRD</h1>
      <p className="mt-3 max-w-2xl text-sm text-muted">
        Strategy preferred stocks and the US$100 stated amount. Filing facts only. Daily prices are
        not published on this page.
      </p>
      <div className="mt-8">
        <PreferredParPanel />
      </div>
    </div>
  );
}
