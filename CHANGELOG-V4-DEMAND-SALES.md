# V4 Demand Sales Sub Module

- Added Sales → Demand Sales sub module.
- Added `data/demand_sales.xlsx` from uploaded Demand Sales workbook.
- Added `data/demand_sales.packed.json` for fast loading without parsing Excel in browser.
- Added `scripts/generate-demand-json.py` for regenerating packed JSON after Excel changes.
- Implemented Demand Sales dashboard logic based on uploaded Demand Sales HTML: KPI, actual 24M, forecast 12M, product category mix, product group analysis, top customers, top customer+product table, forecast gap alerts, and detail table.
- Added filters: search, product category, product group, customer, and forecast risk.
- Added source file copy in `docs/Demand-Sales-source.html.txt` for reference.
