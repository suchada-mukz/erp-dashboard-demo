# 📘 Migration Guide: V1 → V2

## เปลี่ยนแปลงหลัก

**V1:** Export 1 ไฟล์ `SAP_B1_Query_Report.xlsx` 11 Sheets
**V2:** Export แยก 4 ไฟล์: `sales.xlsx`, `finance.xlsx`, `inventory.xlsx`, `operations.xlsx`

## วิธีแยกไฟล์ (2 ทางเลือก)

### ทางเลือก 1: ใช้ Script (แนะนำ)

1. เอาไฟล์ `split-excel.py` ไปวางในโฟลเดอร์เดียวกับไฟล์ Excel เดิม
2. เปิด Command Prompt → `cd` ไปที่โฟลเดอร์
3. รัน `python split-excel.py`
4. ได้ไฟล์ใหม่ 4 ไฟล์ใน `output/`
5. Copy ไปวางที่ `ERP-Dashboard/data/`

### ทางเลือก 2: IT Export แยกจาก SAP B1

**Schedule ใหม่ที่แนะนำ:**

| เวลา | Export | Workflow |
|------|--------|----------|
| ทุก 1 ชม. | sales.xlsx + operations.xlsx | เร็ว |
| ทุก 4 ชม. | inventory.xlsx | ปานกลาง |
| วันละครั้ง | finance.xlsx | ปลายวัน |

**ประโยชน์:** ลดภาระ IT ลง 60-70% เพราะไม่ต้อง Export ทุกอย่างทุกชั่วโมง

## Sheet ที่ต้องอยู่ในแต่ละไฟล์

**sales.xlsx:**
- Sales Summary
- Sales by Customer-Product -Sale

**finance.xlsx:**
- AR Aging
- AP Aging
- Collection Summary
- Payment Summary

**inventory.xlsx:**
- ` Stock Summary+Inventory Value` (มีเว้นวรรคหน้า Stock)
- Low Stock Alert
- Stock Movement (เข้า-ออก คลัง)

**operations.xlsx:**
- Pending Process SO ที่ยังไม่ส่ง
- Delivery Status

## ⚠️ สิ่งที่ต้องระวัง

- **ชื่อ Sheet ต้องตรงเป๊ะ** รวมช่องว่าง, ตัวอักษรพิเศษ
- หากเปลี่ยนชื่อ Sheet → แก้ใน `config.js` → `dataSources.*.sheets` ให้ตรง

## Checklist

- [ ] Backup V1 ของเก่า
- [ ] แยก Excel เป็น 4 ไฟล์ (Script หรือ IT)
- [ ] วางที่ `ERP-Dashboard/data/`
- [ ] Copy app.js, config.js, index.html จาก V2
- [ ] แก้ config.js (ชื่อบริษัท, passwords)
- [ ] ทดสอบ Login ทุก Role
- [ ] ทดสอบทุกหน้า
- [ ] อัปเดต Workflow IT
