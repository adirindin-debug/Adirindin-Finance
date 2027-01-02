// Probe SEC XBRL CryptoAssetNumberOfUnits for a few holders.
// XBRL is only a hint. CleanSpark, Hut 8, GameStop and others can tag a figure that is not total holdings.
// The published snapshot is src/data/company-btc-holdings-snapshot.json and must stay tied to a cited filing.
// Run: node scripts/build-company-btc-holdings.mjs

const UA = "AdirindinFinance/1.0 (educational; https://adirindinfinance.com)";
const ciks = {
  MSTR: 1050446,
  XXI: 2070457,
  RIOT: 1167419,
  HUT: 1964789,
  XYZ: 1512673,
  GME: 1326380,
  CLSK: 827876,
};

for (const [ticker, cik] of Object.entries(ciks)) {
  const url = `https://data.sec.gov/api/xbrl/companyconcept/CIK${String(cik).padStart(10, "0")}/us-gaap/CryptoAssetNumberOfUnits.json`;
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
  if (!res.ok) {
    console.log(ticker, "no CryptoAssetNumberOfUnits", res.status);
    continue;
  }
  const json = await res.json();
  const units = json.units ?? {};
  for (const [unit, rows] of Object.entries(units)) {
    const last = rows
      .filter((r) => r.form === "10-Q" || r.form === "10-K")
      .sort((a, b) => (a.end < b.end ? -1 : 1))
      .at(-1);
    if (last) console.log(ticker, unit, last.val, last.end, last.form, last.filed);
  }
}
console.log("Compare any XBRL hint with the filing text before editing the snapshot.");
