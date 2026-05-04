"""
split-excel.py - V1 to V2 Converter
แยกไฟล์ SAP_B1_Query_Report.xlsx เป็น 4 ไฟล์

วิธีใช้:
  1. pip install openpyxl
  2. วางไฟล์นี้กับ SAP_B1_Query_Report.xlsx ในโฟลเดอร์เดียวกัน
  3. python split-excel.py
  4. ได้ไฟล์ใหม่ใน ./output/
"""
from openpyxl import load_workbook, Workbook
import os, sys

SOURCE_FILE = 'SAP_B1_Query_Report.xlsx'
OUTPUT_DIR = './output'

GROUPS = {
    'sales.xlsx': ['Sales Summary', 'Sales by Customer-Product -Sale'],
    'finance.xlsx': ['AR Aging', 'AP Aging', 'Collection Summary', 'Payment Summary'],
    'inventory.xlsx': [' Stock Summary+Inventory Value', 'Low Stock Alert', 'Stock Movement (เข้า-ออก คลัง)'],
    'operations.xlsx': ['Pending Process SO ที่ยังไม่ส่ง', 'Delivery Status'],
}

def main():
    print("=" * 60)
    print("  SAP B1 Excel Splitter - V1 to V2")
    print("=" * 60)
    if not os.path.exists(SOURCE_FILE):
        print(f"[ERROR] ไม่พบไฟล์ {SOURCE_FILE}")
        sys.exit(1)
    print(f"[INFO] Source: {SOURCE_FILE}")
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    src = load_workbook(SOURCE_FILE)
    for out_file, sheets in GROUPS.items():
        print(f"\n--- {out_file} ---")
        dst = Workbook()
        dst.remove(dst.active)
        for sheet_name in sheets:
            if sheet_name not in src.sheetnames:
                print(f"  [WARN] Not found: '{sheet_name}'")
                continue
            src_ws = src[sheet_name]
            dst_ws = dst.create_sheet(title=sheet_name)
            for row in src_ws.iter_rows():
                for cell in row:
                    new_cell = dst_ws.cell(row=cell.row, column=cell.column, value=cell.value)
                    if cell.has_style:
                        new_cell.number_format = cell.number_format
            for col, dim in src_ws.column_dimensions.items():
                dst_ws.column_dimensions[col].width = dim.width
            print(f"  [OK] {sheet_name} ({src_ws.max_row} rows)")
        out_path = os.path.join(OUTPUT_DIR, out_file)
        dst.save(out_path)
        print(f"  [SAVED] {out_path}")
    print("\n" + "=" * 60)
    print("  Done! Copy files from output/ to ERP-Dashboard/data/")
    print("=" * 60)

if __name__ == '__main__':
    try:
        main()
    except Exception as e:
        print(f"\n[ERROR] {e}")
    if os.name == 'nt':
        input("\nPress Enter to close...")
