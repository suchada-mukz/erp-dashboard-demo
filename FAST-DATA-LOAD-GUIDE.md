# Fast Data Load Guide

เวอร์ชันนี้ปรับให้ Dashboard เปิดไวขึ้นโดยไม่ต้องให้ Browser อ่านไฟล์ `.xlsx` ขนาดใหญ่ทุกครั้ง

## สิ่งที่ปรับ

1. เพิ่มไฟล์ `data/*.packed.json` แบบ compact
   - Browser จะโหลด JSON ก่อน
   - ถ้า JSON ไม่มี จึง fallback ไปอ่าน Excel เดิม

2. หน้า Overview โหลดเฉพาะข้อมูลสรุป
   - ใช้ `data/overview_summary.packed.json`
   - ไม่โหลด Sales, Finance, Inventory, Purchase, Planning ทั้งหมดตั้งแต่หน้าแรก

3. Module อื่นโหลดแบบ Lazy Load
   - Sales โหลดเมื่อกดเมนู Sales
   - Purchase โหลดเมื่อกดเมนู Purchase
   - Production โหลดเมื่อกดเมนู Planning/Production

4. ลดขนาด JSON ด้วยรูปแบบ compact
   - เก็บ `columns` ครั้งเดียว
   - เก็บข้อมูลเป็น rows array
   - ลดขนาดไฟล์และทำให้เปิดเร็วขึ้นกว่า JSON แบบ object ซ้ำ ๆ

## วิธีอัปเดตข้อมูลใหม่

เมื่อ Excel เปลี่ยน ให้รันคำสั่งนี้ในโฟลเดอร์โปรเจกต์:

```bash
python generate-packed-json.py
```

จากนั้นกด Ctrl + F5 ที่ Browser

## หมายเหตุ

ไฟล์ Excel เดิมยังอยู่ใน `data/` เพื่อเป็น source และ fallback แต่ Dashboard จะใช้ `.packed.json` เป็นหลัก
