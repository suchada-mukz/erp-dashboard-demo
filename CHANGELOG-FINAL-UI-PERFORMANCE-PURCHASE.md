# Final UI + Performance Purchase Fix

## Fixed
- Purchase Module now maps SAP/Excel fields consistently: `LineTotal`, `GTotal`, `DocTotal`, `Dscription`, `BPLId`, `Warehouse`, `ProductGroupName`.
- Purchase Summary, By Vendor, By Product now render KPI, charts, and tables from `purchase.packed.json`.
- Top Purchased Product excludes tax/VAT/service/asset/expense rows and uses valid item rows only.
- Purchase Trend by Month respects the selected period/date filter.
- Purchase filters support Branch, Warehouse, Product Group, and Search.

## Performance
- Keeps the packed JSON fast-load path and avoids parsing Excel in the browser when JSON exists.
- Normalizes Purchase data once when the source is loaded.
