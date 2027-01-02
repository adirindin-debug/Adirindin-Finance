import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: true },
  async redirects() {
    return [
      { source: "/charts/strc-strd", destination: "/charts/digital-credit", permanent: true },
      { source: "/charts/btc-adoption", destination: "/charts/bitcoin-holdings", permanent: true },
      { source: "/charts/mstr-mnav", destination: "/charts/bitcoin-holdings", permanent: true },
      { source: "/dashboard", destination: "/cycles", permanent: true },
      { source: "/approach", destination: "/research", permanent: true },
      { source: "/tools/risk-sentiment", destination: "/tools/market-sentiment", permanent: true },
      // First-impression /cycle URLs (and close aliases) → live cycle desk
      {
        source: "/cycle",
        destination: "/dashboard/btc-cycle",
        permanent: true,
      },
      {
        source: "/cycle/:path*",
        destination: "/dashboard/btc-cycle",
        permanent: true,
      },
      // /cycles is the Market cycles hub (do not redirect)
      {
        source: "/btc-cycle",
        destination: "/dashboard/btc-cycle",
        permanent: true,
      },
      {
        source: "/cycle-map",
        destination: "/dashboard/btc-cycle",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
