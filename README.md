# 📊 ERP Dashboard V2 - Multi-File Edition

> ✨ หลายไฟล์แยกกัน · 🔐 Role-based Access · ⏰ Refresh แยกความถี่ · 🚀 Lazy Loading

## 🆕 V2 ต่างจาก V1

| Feature | V1 | V2 |
|---------|-----|-----|
| ไฟล์ Excel | 1 ไฟล์ 11 sheets | 4 ไฟล์แยกกลุ่ม |
| Loading | โหลดทั้งหมดครั้งเดียว | โหลดเฉพาะหน้าที่เปิด |
| Refresh | ทุก source พร้อมกัน | แยกความถี่ได้ |
| Security | admin/viewer | 5 roles ละเอียด |

## 📁 โครงสร้างไฟล์

```
ERP-Dashboard/
├── index.html, app.js, config.js
├── RUN-LOCAL.bat
├── data/
│   ├── sales.xlsx       (refresh ทุก 1 ชม.)
│   ├── finance.xlsx     (refresh ทุก 24 ชม.)
│   ├── inventory.xlsx   (refresh ทุก 4 ชม.)
│   └── operations.xlsx  (refresh ทุก 1 ชม.)
└── libs/
```

## 🔐 5 Roles

| Role | Sales | Finance | Inventory | Operations | Export |
|------|:-----:|:-------:|:---------:|:----------:|:------:|
| admin | ✅ | ✅ | ✅ | ✅ | ✅ |
| finance | ❌ | ✅ | ❌ | ❌ | ✅ |
| sales | ✅ | ❌ | ❌ | ✅ | ✅ |
| store | ❌ | ❌ | ✅ | ✅ | ✅ |
| viewer | ✅ | ✅ | ✅ | ✅ | ❌ |

## 🚀 วิธีใช้

1. Double-click `RUN-LOCAL.bat`
2. Browser เปิดที่ `http://localhost:8080`
3. Login: `admin / admin123`
4. ลอง Login ด้วย `sales / sales123` เพื่อดู Role ต่างกัน

## 🎯 Features เด็ด

### ⚡ Lazy Loading
เปิดหน้าไหน โหลดเฉพาะไฟล์ที่ใช้ — Dashboard เปิดได้ทันที

### 🛡️ Fault Tolerance
ไฟล์ใดล่ม หน้าอื่นยังใช้ได้ปกติ

### 📊 Sync Status
มุมขวาบนแสดงเวลา sync ของแต่ละ source แยกกัน

### 🎨 Sidebar ปรับตาม Role
User role "finance" เห็นเฉพาะเมนู Finance

## 🛠️ Troubleshooting

**ไฟล์ xlsx ไม่พบ** — ตรวจสอบว่าอยู่ใน `data/` และชื่อ Sheet ตรง config  
**User ไม่เห็นเมนู** — เช็ค `config.js` → `users` และ `roles`  
**Refresh ไม่ทำงาน** — กด **↻ Refresh ทั้งหมด** หรือ F12 ดู error

ดู `MIGRATION-GUIDE.md` สำหรับวิธีย้ายจาก V1

**Version 2.0** · 2026

## 🔄 วิธี Update Data จาก Excel

Dashboard นี้อ่านข้อมูลจากไฟล์ Excel ในโฟลเดอร์ `data/` แล้วแปลงเป็น `.packed.json` เพื่อให้หน้า Dashboard โหลดเร็ว

วิธีใช้งานประจำวัน:

1. นำไฟล์ Excel ใหม่ไปวางทับไฟล์เดิมในโฟลเดอร์ `data/` โดยต้องใช้ชื่อไฟล์เดิม เช่น `sales.xlsx`, `purchase.xlsx`, `finance.xlsx`
2. กด `RUN-LOCAL.bat`
3. ระบบจะแปลง Excel เป็น JSON ใหม่ให้อัตโนมัติ แล้วเปิด Dashboard ที่ `http://localhost:8080`
4. ถ้าเปิด Dashboard อยู่แล้ว ให้กด Refresh หน้าเว็บ หรือกดปุ่ม Refresh ทั้งหมด

ถ้าต้องการ Update ข้อมูลอย่างเดียวแต่ยังไม่เปิด Dashboard ให้กด `UPDATE-DATA.bat`

> สำคัญ: ชื่อ Sheet ใน Excel ต้องตรงกับที่กำหนดไว้ใน `config.js` ไม่อย่างนั้นหน้านั้นจะไม่มีข้อมูล

## Update เพิ่มเติม: Overview Filter + Sales vs Purchase

- กราฟ `แนวโน้มยอดขาย` ในหน้า Overview แสดงตาม Filter ช่วงเวลาที่เลือก และจำกัดไม่เกิน 24 เดือน
- เมื่อเลือก `กำหนดช่วงเอง` แล้วกรอกวันที่ จาก/ถึง ได้ตามปกติ
- เมื่อเปลี่ยนจาก `กำหนดช่วงเอง` ไปเลือกช่วงอื่น เช่น เดือนนี้, YTD, 12 เดือนย้อนหลัง ระบบจะเคลียร์วันที่เดิมอัตโนมัติ
- หน้า Overview เพิ่มกราฟ `เปรียบเทียบยอดขาย vs ยอดซื้อ` โดยใช้ข้อมูลจาก `sales.xlsx` และ `purchase.xlsx`
- หากมีไฟล์ Sales ใหม่ ให้วางทับที่ `data/sales.xlsx` แล้วกด `RUN-LOCAL.bat`

## Fast Processing Update

เวอร์ชันนี้ปรับให้ `RUN-LOCAL.bat` เร็วขึ้น โดย `generate-packed-json.py` จะเช็กว่า Excel ไฟล์ไหนมีการเปลี่ยนแปลงจริงก่อนแปลงข้อมูล

- ถ้า Excel ไม่เปลี่ยน: ข้ามการแปลงไฟล์นั้นทันที
- ถ้า Excel เปลี่ยนเฉพาะ `sales.xlsx`: แปลงเฉพาะ Sales ใหม่ ไม่แปลงทุก Module
- หน้า Overview ใช้ `overview_summary.packed.json` แบบย่อ เก็บเฉพาะคอลัมน์ที่ต้องใช้ ทำให้เปิดหน้าแรกเร็วขึ้น

การใช้งานยังเหมือนเดิม: วาง Excel ใหม่ในโฟลเดอร์ `data/` แล้วกด `RUN-LOCAL.bat`
