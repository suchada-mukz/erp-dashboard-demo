# V4 Purchase & Production Submodules Update

## Purchase Module
- แยก Purchase เป็นเมนูย่อย:
  - Purchase Summary
  - By Vendor
  - By Product
  - PO ค้างรับ
  - GRPO รับของแล้ว
- เพิ่ม KPI: Purchase Amount, Purchase Qty, Top Vendor, Top Purchased Product, PO ค้างรับ, PO Overdue, GRPO รับของแล้ว
- เพิ่มกราฟ Purchase by Branch, Warehouse, Product Group, Vendor, Product
- เพิ่มตารางรายละเอียดแยกตามแต่ละเมนูย่อย

## Production Module
- แยก Production เป็นเมนูย่อย:
  - Production Planning
  - Production Overdue & Expected Receipts
  - Production Components
- Production Planning เพิ่ม KPI 4 ตัว, กราฟตามคลัง, กราฟตามประเภทสินค้า, ตารางใบสั่งผลิต
- Production Overdue & Expected Receipts เพิ่ม KPI Overdue, ใน 7 วัน, ใน 30 วัน, เกิน 30 วัน พร้อมตาราง Overdue สีแดงและตารางรอรับเข้า
- Production Components เพิ่ม KPI Component, ตารางสรุป Component ที่ยังต้องเบิก, % ความคืบหน้า และรหัสสินค้า Component

## Data Handling
- เพิ่ม helper สำหรับคำนวณ Purchase / Production ให้รองรับชื่อคอลัมน์จาก Excel หลายรูปแบบ
- เพิ่ม mapping pageToSource และ export map สำหรับเมนูใหม่
