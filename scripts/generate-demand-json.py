from openpyxl import load_workbook
from pathlib import Path
import json
import math

BASE = Path(__file__).resolve().parents[1]
excel_path = BASE / 'data' / 'demand_sales.xlsx'
out_path = BASE / 'data' / 'demand_sales.packed.json'
sheet_name = 'Kingsbrite_Template'

wb = load_workbook(excel_path, read_only=True, data_only=True)
ws = wb[sheet_name]
rows_iter = ws.iter_rows(values_only=True)
columns = [str(c).strip() if c is not None else '' for c in next(rows_iter)]
rows = []
for row in rows_iter:
    arr = []
    empty = True
    for v in row[:len(columns)]:
        if v is not None and v != '':
            empty = False
        if isinstance(v, float) and (math.isnan(v) or math.isinf(v)):
            v = None
        arr.append(v)
    if not empty:
        rows.append(arr)

packed = {'sheets': {'demandSales': {'columns': columns, 'rows': rows}}}
out_path.write_text(json.dumps(packed, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(f'Generated {out_path} ({len(rows)} rows, {len(columns)} columns)')
