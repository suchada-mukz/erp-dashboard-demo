import zipfile, json, re, sys
from pathlib import Path
from xml.etree.ElementTree import iterparse, fromstring

ROOT = Path(__file__).resolve().parent
DATA = ROOT / 'data'
NS = {'main': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}

SOURCES = {
    'sales': ('sales.xlsx', {'salesSummary': 'Sales Summary', 'salesByProduct': 'Sales by Customer-Product -Sale'}),
    'salesDemand': ('demand_sales.xlsx', {'demandSales': 'Kingsbrite_Template'}),
    'finance': ('finance.xlsx', {'arAging': 'AR Aging', 'apAging': 'AP Aging', 'collection': 'Collection Summary', 'payment': 'Payment Summary'}),
    'inventory': ('inventory.xlsx', {'stockSummary': ' Stock Summary+Inventory Value', 'lowStock': 'Low Stock Alert', 'stockMovement': 'Stock Movement (เข้า-ออก คลัง)'}),
    'operations': ('operations.xlsx', {'pendingSO': 'Pending Process SO ที่ยังไม่ส่ง', 'deliveryStatus': 'Delivery Status'}),
    'master': ('branch_master.xlsx', {'branchMaster': 'Branch_Master'}),
    'purchase': ('purchase.xlsx', {'purchaseSummary': 'Purchase_Summary', 'purchaseByVendor': 'Purchase_By_Vendor', 'purchaseByProduct': 'Purchase_By_Product', 'purchaseOrderOpen': 'Purchase_Order_Open', 'goodsReceiptPO': 'Goods_Receipt_PO'}),
    'planning': ('production_planning.xlsx', {'productionPlan': 'Production Planning Expected Re', 'productionComponents': 'Production Order + Component De'}),
}
OUTPUT_FILES = {'sales':'sales.packed.json','salesDemand':'demand_sales.packed.json','finance':'finance.packed.json','inventory':'inventory.packed.json','operations':'operations.packed.json','master':'master.packed.json','purchase':'purchase.packed.json','planning':'planning.packed.json'}
OVERVIEW_MAP = {'salesSummary':('sales','salesSummary'),'arAging':('finance','arAging'),'apAging':('finance','apAging'),'stockSummary':('inventory','stockSummary'),'pendingSO':('operations','pendingSO'),'purchaseSummary':('purchase','purchaseSummary'),'purchaseOrderOpen':('purchase','purchaseOrderOpen'),'productionPlan':('planning','productionPlan')}
OVERVIEW_KEEP_COLUMNS = {
    'salesSummary': ['Posting Date','Doc Date','Document Date','Tax Date','Invoice Date','วันที่เอกสาร','วันที่','Document Total','DocTotal','Total','Total Amount','Invoice Amount','Amount','ยอดเงิน','มูลค่าบิล','รวม','Customer/Vendor Code','CardCode','BP Code','Customer Code','รหัสลูกค้า','Customer/Vendor Name','CardName','BP Name','Customer Name','ชื่อลูกค้า','BranchCode','Branch Code','BPLId','BPL ID','Vat Branch','VATBranchName','Vat Branch Name','Branch','BPLName','Branch Name','สาขา'],
    'arAging': ['Posting Date','Doc Date','Document Date','วันที่','Balance','Outstanding','Outstanding Amount','Open Balance','Balance Due','คงค้าง','ยอดคงค้าง','OverdueDays','Overdue Days','Aging','Days Overdue','เกินกำหนด','BranchCode','Branch Code','BPLId','BPL ID','Vat Branch','VATBranchName','Vat Branch Name','Branch','BPLName','Branch Name','สาขา'],
    'apAging': ['Posting Date','Doc Date','Document Date','วันที่','Balance','Outstanding','Outstanding Amount','Open Balance','Balance Due','คงค้าง','ยอดคงค้าง','BranchCode','Branch Code','BPLId','BPL ID','Vat Branch','VATBranchName','Vat Branch Name','Branch','BPLName','Branch Name','สาขา'],
    'stockSummary': ['Inventory Value','Stock Value','Item Value','Value','มูลค่า','มูลค่าสต็อก','Item No.','ItemCode','Item Code','Item No','รหัสสินค้า','In Stock','OnHand','On Hand','Stock','คงเหลือ','Avg Price','AvgPrice','CalcPrice','Price','ราคาเฉลี่ย','BranchCode','Branch Code','BPLId','BPL ID','Vat Branch','VATBranchName','Vat Branch Name','Branch','BPLName','Branch Name','สาขา'],
    'pendingSO': ['Doc Date','Posting Date','Document Date','วันที่','DelayDays','Delay Days','OverdueDays','Overdue Days','เกินกำหนด','Row Total','LineTotal','Line Total','Open Amount','Balance Amount','Amount','มูลค่า','ยอดเงิน','BranchCode','Branch Code','BPLId','BPL ID','Vat Branch','VATBranchName','Vat Branch Name','Branch','BPLName','Branch Name','สาขา'],
    'purchaseSummary': ['Posting Date','Doc Date','Document Date','Tax Date','วันที่','Document Total','DocTotal','Total','Total Amount','PurchaseAmount','Purchase Amount','Amount','ยอดเงิน','มูลค่า','BranchCode','Branch Code','BPLId','BPL ID','Vat Branch','VATBranchName','Vat Branch Name','Branch','BPLName','Branch Name','สาขา'],
    'purchaseOrderOpen': ['ExpectedReceiveDate','Expected Receive Date','Due Date','Doc Due Date','วันที่','POAmount','Purchase Amount','PurchaseAmount','Document Total','DocTotal','Amount','มูลค่า','BranchCode','Branch Code','BPLId','BPL ID','Vat Branch','VATBranchName','Vat Branch Name','Branch','BPLName','Branch Name','สาขา'],
    'productionPlan': ['Expected Receipt Date','ExpectedReceiveDate','Due Date','Doc Due Date','วันที่','Open Qty','OpenQty','Open Quantity','RemainQty','Remaining Qty','ค้าง','Warehouse Code','WhsCode','Warehouse','Warehouse Name','Receipt Warehouse','คลัง','ProductGroup','ProductGroupName','Product Group','Product Group Name','Group Product','Group Name','Item Group','ประเภทสินค้า','กลุ่มสินค้า'],
}

def col_idx(cell_ref):
    m = re.match(r'([A-Z]+)', cell_ref or 'A1')
    n = 0
    for ch in (m.group(1) if m else 'A'):
        n = n * 26 + ord(ch) - 64
    return n - 1

def text_of(el):
    return ''.join(el.itertext()) if el is not None else None

def clean_header(x, i):
    h = re.sub(r'\s+', ' ', str(x).strip()) if x is not None else ''
    return h or f'Column{i + 1}'

def source_signature(filename):
    fp = DATA / filename
    if not fp.exists(): return None
    st = fp.stat()
    return {'file': filename, 'mtime': int(st.st_mtime), 'size': st.st_size}

def load_existing_if_current(source_id, filename):
    out = DATA / OUTPUT_FILES[source_id]
    fp = DATA / filename
    if not out.exists() or not fp.exists():
        return None
    # Fast path: if packed JSON is newer than Excel, skip Excel parsing and JSON parsing.
    if out.stat().st_mtime >= fp.stat().st_mtime and out.stat().st_size > 20:
        print(f'[SKIP] data/{filename} unchanged -> keep existing {out.name}')
        return {'_packedFile': out.name, 'sourceId': source_id}
    return None

def load_packed_from_file(source_id):
    out = DATA / OUTPUT_FILES[source_id]
    return json.loads(out.read_text(encoding='utf-8')) if out.exists() else {'sheets': {}}

def load_shared(z):
    try: data = z.read('xl/sharedStrings.xml')
    except KeyError: return []
    root = fromstring(data)
    return [''.join(si.itertext()) for si in root.findall('{http://schemas.openxmlformats.org/spreadsheetml/2006/main}si')]

def workbook_maps(z):
    wb = fromstring(z.read('xl/workbook.xml'))
    rels = fromstring(z.read('xl/_rels/workbook.xml.rels'))
    relmap = {r.attrib['Id']: r.attrib['Target'] for r in rels}
    sheets = {}
    for sh in wb.find('main:sheets', NS):
        name = sh.attrib['name']
        rid = sh.attrib['{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id']
        target = relmap[rid].replace('\\','/')
        if target.startswith('/xl/'): path = target.lstrip('/')
        elif target.startswith('xl/'): path = target
        else: path = 'xl/' + target.lstrip('/')
        sheets[name] = path
    return sheets

def cell_value(c, shared):
    t = c.attrib.get('t')
    if t == 'inlineStr': return text_of(c.find('{http://schemas.openxmlformats.org/spreadsheetml/2006/main}is'))
    v = c.find('{http://schemas.openxmlformats.org/spreadsheetml/2006/main}v')
    if v is None or v.text is None: return None
    s = v.text
    if t == 's':
        try: return shared[int(s)]
        except Exception: return s
    if t == 'b': return s == '1'
    try:
        if re.match(r'^-?\d+$', s): return int(s)
        return float(s)
    except Exception:
        return s

def read_sheet(z, path, shared):
    rows = []
    with z.open(path) as f:
        for _, elem in iterparse(f, events=('end',)):
            if elem.tag.endswith('}row'):
                cells, max_i = [], -1
                for c in elem:
                    if c.tag.endswith('}c'):
                        i = col_idx(c.attrib.get('r', 'A1'))
                        max_i = max(max_i, i)
                        cells.append((i, cell_value(c, shared)))
                if max_i >= 0:
                    row = [None] * (max_i + 1)
                    for i, v in cells: row[i] = v
                    rows.append(row)
                elem.clear()
    header_row, start = None, 0
    for idx, row in enumerate(rows):
        if any(v is not None and str(v).strip() != '' for v in row):
            header_row, start = row, idx + 1
            break
    if header_row is None: return {'columns': [], 'rows': []}
    columns, seen = [], {}
    for i, v in enumerate(header_row):
        h = clean_header(v, i)
        seen[h] = seen.get(h, 0) + 1
        if seen[h] > 1: h = f'{h}_{seen[h]}'
        columns.append(h)
    data_rows, width = [], len(columns)
    for row in rows[start:]:
        values = [(row[i] if i < len(row) else None) for i in range(width)]
        if any(v is not None and str(v).strip() != '' for v in values):
            data_rows.append(values)
    return {'columns': columns, 'rows': data_rows}

def slim_sheet(sheet, keep_names):
    cols, rows = sheet.get('columns', []), sheet.get('rows', [])
    if not cols or not rows: return {'columns': cols, 'rows': rows}
    keep = {str(x).strip().lower().replace(' ', '') for x in keep_names}
    idx = [i for i, c in enumerate(cols) if str(c).strip().lower().replace(' ', '') in keep]
    if not idx: return {'columns': cols, 'rows': rows}
    return {'columns': [cols[i] for i in idx], 'rows': [[row[i] if i < len(row) else None for i in idx] for row in rows]}

def convert_source(source_id, filename, sheetspec):
    fp = DATA / filename
    if not fp.exists():
        print(f'[WARN] Missing Excel: data/{filename} - skipped')
        return None
    existing = load_existing_if_current(source_id, filename)
    if existing is not None: return existing
    packed = {'sourceId': source_id, 'generatedFrom': filename, 'sourceSignature': source_signature(filename), 'sheets': {}}
    with zipfile.ZipFile(fp) as z:
        shared, smap = load_shared(z), workbook_maps(z)
        for key, sheet_name in sheetspec.items():
            path = smap.get(sheet_name)
            if not path:
                print(f'[WARN] {filename}: sheet not found: {sheet_name}')
                packed['sheets'][key] = {'columns': [], 'rows': []}
                continue
            sheet = read_sheet(z, path, shared)
            packed['sheets'][key] = sheet
            print(f'  {source_id}.{key}: {len(sheet["rows"]):,} rows')
    out = DATA / OUTPUT_FILES[source_id]
    out.write_text(json.dumps(packed, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'[OK] wrote data/{out.name} ({out.stat().st_size / 1024 / 1024:.2f} MB)')
    return packed

def write_overview(all_packed):
    out = DATA / 'overview_summary.packed.json'
    source_files = [DATA / fn for fn in OUTPUT_FILES.values() if (DATA / fn).exists()]
    if out.exists() and source_files and out.stat().st_mtime >= max(f.stat().st_mtime for f in source_files):
        print(f'[SKIP] data/{out.name} already current')
        return

    overview = {'sourceId': 'overviewSummary', 'generatedFrom': 'latest Excel files', 'mode': 'slim-fast-overview', 'sheets': {}}
    loaded = {}
    for target_key, (source_id, sheet_key) in OVERVIEW_MAP.items():
        packed = all_packed.get(source_id, {'sheets': {}})
        if packed.get('_packedFile'):
            if source_id not in loaded:
                loaded[source_id] = load_packed_from_file(source_id)
            packed = loaded[source_id]
        sheet = packed.get('sheets', {}).get(sheet_key, {'columns': [], 'rows': []})
        overview['sheets'][target_key] = slim_sheet(sheet, OVERVIEW_KEEP_COLUMNS.get(target_key, []))
    content = json.dumps(overview, ensure_ascii=False, separators=(',', ':'))
    out.write_text(content, encoding='utf-8')
    print(f'[OK] wrote data/{out.name} ({out.stat().st_size / 1024 / 1024:.2f} MB)')

def main():
    DATA.mkdir(exist_ok=True)
    print('================================================')
    print(' Update Dashboard Data from Excel (fast mode)')
    print('================================================')
    all_packed = {}
    for source_id, (filename, sheetspec) in SOURCES.items():
        print(f'\n[Source] {source_id} <- data/{filename}')
        packed = convert_source(source_id, filename, sheetspec)
        if packed is not None: all_packed[source_id] = packed
    write_overview(all_packed)
    print('\n[DONE] Excel data has been converted to packed JSON.')

if __name__ == '__main__':
    try: main()
    except Exception as e:
        print(f'\n[ERROR] {e}')
        sys.exit(1)
