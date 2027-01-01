/**
 * US spot crypto ETF net creations / redemptions, quarterly, from SEC EDGAR only.
 * Each trust's 10-Q / 10-K XBRL reports the US$ value of shares created and redeemed.
 * Net = creations minus redemptions. Public US-government data.
 * Educational. Never invent figures. A fund or quarter we cannot derive is omitted and listed.
 */

export type EtfAssetId = "btc" | "eth" | "sol";
export type EtfViewId = "total" | EtfAssetId;
export type EtfAgg = "quarterly" | "yearly";

export type EtfFundQuarter = {
  /** e.g. "2025Q3" */
  q: string;
  /** Quarter end date (ISO) */
  end: string;
  netUsd: number;
  createdUsd?: number;
  redeemedUsd?: number;
};

export type EtfFund = {
  ticker: string;
  name: string;
  asset: EtfAssetId;
  cik: number;
  quarters: EtfFundQuarter[];
  /** Filing URL for the trust (EDGAR browse). */
  url: string;
  snapshot?: boolean;
};

export type EtfOmitted = { ticker: string; name: string; asset: EtfAssetId; reason: string };

export type EtfFlowsPayload = {
  ok: boolean;
  asOf: string;
  unit: "USD";
  frequency: "quarterly";
  source: string;
  sourceUrl: string;
  funds: EtfFund[];
  omitted: EtfOmitted[];
  snapshot?: boolean;
  errors?: string[];
};

export type EtfBucket = {
  key: string;
  label: string;
  netFlowUsd: number;
  cumulativeUsd: number;
  /** Funds contributing a figure to this bucket. */
  funds: number;
  /** Tickers included in this bucket. */
  tickers: string[];
  /** Assets included in this bucket. */
  assets: EtfAssetId[];
  /**
   * True when a fund that has reported an earlier quarter in this view
   * has no derivable figure for this bucket. The total is then incomplete.
   */
  incomplete: boolean;
  missingTickers: string[];
};

export const ETF_ASSETS: EtfAssetId[] = ["btc", "eth", "sol"];
export const ETF_VIEWS: EtfViewId[] = ["total", "btc", "eth", "sol"];

export const ETF_ASSET_META: Record<EtfViewId, { label: string; short: string; color: string }> = {
  total: { label: "Total (funds covered)", short: "Total", color: "#9eb0c8" },
  btc: { label: "Bitcoin", short: "BTC", color: "#f7931a" },
  eth: { label: "Ethereum", short: "ETH", color: "#627eea" },
  sol: { label: "Solana", short: "SOL", color: "#14f195" },
};

export const ETF_AGGS: { key: EtfAgg; label: string }[] = [
  { key: "quarterly", label: "Quarterly" },
  { key: "yearly", label: "Yearly" },
];

export const SEC_SOURCE_URL = "https://www.sec.gov/edgar/search/";

export function isEtfView(v: string): v is EtfViewId {
  return (ETF_VIEWS as string[]).includes(v);
}

export function quarterLabel(q: string): string {
  return `Q${q.slice(5)} ${q.slice(0, 4)}`;
}

function quartersInYear(year: string, quarters: string[]): string[] {
  return quarters.filter((q) => q.startsWith(year));
}

/** Sum fund quarters for a view into quarterly (or yearly) buckets, oldest to newest. */
export function bucketsForView(payload: EtfFlowsPayload, view: EtfViewId, agg: EtfAgg = "quarterly"): EtfBucket[] {
  const funds = fundsForView(payload, view);
  const quarterKeys = new Set<string>();
  for (const f of funds) for (const q of f.quarters) quarterKeys.add(q.q);
  const allQ = [...quarterKeys].sort();
  if (!allQ.length) return [];

  const keys = agg === "yearly" ? [...new Set(allQ.map((q) => q.slice(0, 4)))].sort() : allQ;

  let cum = 0;
  return keys.map((key) => {
    const needed = agg === "yearly" ? quartersInYear(key, allQ) : [key];
    let net = 0;
    const tickers = new Set<string>();
    const assets = new Set<EtfAssetId>();
    const missing = new Set<string>();

    for (const q of needed) {
      for (const f of funds) {
        const started = f.quarters[0]?.q;
        if (!started || started > q) continue;
        const hit = f.quarters.find((row) => row.q === q);
        if (!hit) {
          missing.add(f.ticker);
          continue;
        }
        net += hit.netUsd;
        tickers.add(f.ticker);
        assets.add(f.asset);
      }
    }

    cum += net;
    const incomplete = missing.size > 0;
    return {
      key,
      label: agg === "yearly" ? key : quarterLabel(key),
      netFlowUsd: net,
      cumulativeUsd: cum,
      funds: tickers.size,
      tickers: [...tickers].sort(),
      assets: ETF_ASSETS.filter((a) => assets.has(a)),
      incomplete,
      missingTickers: [...missing].sort(),
    };
  });
}

export function fundsForView(payload: EtfFlowsPayload, view: EtfViewId): EtfFund[] {
  return (payload.funds ?? []).filter((f) => view === "total" || f.asset === view);
}

/** Latest bucket whose fund set is complete for funds already reporting in this view. */
export function latestCompleteBucket(buckets: EtfBucket[]): EtfBucket | undefined {
  for (let i = buckets.length - 1; i >= 0; i--) {
    if (!buckets[i]!.incomplete) return buckets[i];
  }
  return undefined;
}

export function fmtFlowUsd(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return "n/a";
  const abs = Math.abs(n);
  const sign = n > 0 ? "+" : n < 0 ? "−" : "";
  const mag =
    abs >= 1e9
      ? `$${(abs / 1e9).toFixed(digits)}B`
      : abs >= 1e6
        ? `$${(abs / 1e6).toFixed(digits)}M`
        : abs >= 1e3
          ? `$${(abs / 1e3).toFixed(digits)}K`
          : `$${abs.toFixed(0)}`;
  return `${sign}${mag}`;
}

export function flowColor(n: number): string {
  if (n > 0) return "#3dcc9a";
  if (n < 0) return "#ef6b6b";
  return "#8b95a8";
}

export function assetListLabel(assets: EtfAssetId[]): string {
  if (!assets.length) return "no assets";
  return assets.map((a) => ETF_ASSET_META[a].short).join(" + ");
}
