// Refresh checklist for src/data/digital-credit-snapshot.json.
// This script does not fetch exchange prices.
// 1. Read the latest Strategy weekly Form 8-K for bitcoin holdings, USD Reserve and STRC repurchases.
// 2. Read the latest Strategy dividend Form 8-K for the STRC rate.
// 3. Read the latest Strive Form 8-K for bitcoin, cash, SATA shares and SATS shares.
// 4. Read the latest Strive SATA dividend Form 8-K for the rate.
// 5. Update the JSON by hand from those filings. Do not paste vendor closes into the snapshot.
// Owner closes belong in src/data/digital-credit-closes.json.
console.log("Update src/data/digital-credit-snapshot.json from the latest Strategy and Strive SEC filings.");
console.log("Owner closes: src/data/digital-credit-closes.json");
