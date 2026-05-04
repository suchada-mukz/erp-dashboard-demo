# CHANGELOG V4 - Fast Complete Data

- เพิ่ม packed JSON แบบ compact สำหรับทุก module
- ปรับ loadSource ให้โหลด `.packed.json` ก่อน และ fallback ไป `.xlsx` เฉพาะกรณีไม่มี JSON
- ปรับ Overview ให้โหลดข้อมูลสรุปแทนการโหลดทุกไฟล์ Excel พร้อมกัน
- ปรับ Planning pages ไม่บังคับโหลด Inventory ขนาดใหญ่
- เพิ่ม `generate-packed-json.py` สำหรับสร้าง packed JSON ใหม่เมื่อ Excel เปลี่ยน
- ข้อมูลยังแสดงครบตาม module เมื่อกดเข้าใช้งานแต่ละหน้า
