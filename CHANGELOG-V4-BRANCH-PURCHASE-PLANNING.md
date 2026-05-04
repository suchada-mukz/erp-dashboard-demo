# ERP Dashboard V4 - Branch / Purchase / Planning Update

ปรับปรุงหลัก
- เพิ่มไฟล์ข้อมูลจริงในโฟลเดอร์ `data/` ได้แก่ Branch Master, Sales, Finance, Inventory, Operations, Purchase และ Production Planning
- เพิ่ม Data Source ใหม่ใน `config.js`: `master`, `purchase`, `planning`
- เพิ่มเมนู Purchase Dashboard
- เพิ่มเมนู Production Planning
- ปรับ Branch Filter ให้ดึงตัวเลือกจาก `Branch_Master.xlsx`
- แสดงชื่อสาขาจาก `VATBranchName` โดยใช้ `BranchCode` เป็น key เชื่อมข้อมูล
- ปรับ Date Filter: ช่องเลือกวันที่จะแสดงเฉพาะเมื่อเลือก Period = `กำหนดช่วงเอง`

Purchase Dashboard
- Purchase Amount
- Purchase Qty
- Top Vendor
- Top Purchased Product
- PO ค้างรับ
- PO Overdue
- GRPO รับของแล้ว
- Purchase by Branch
- Purchase by Warehouse
- Purchase by Product Group

Production Planning Dashboard
- จำนวนใบสั่งผลิตที่ยังไม่ปิด
- จำนวนสินค้ารอรับเข้า
- Expected Receipt ภายใน 7 วัน
- Production Overdue
- แผนรับสินค้าแยกตาม Warehouse
- แผนรับสินค้าแยกตาม Product Group
