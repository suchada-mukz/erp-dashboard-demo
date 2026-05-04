# CHANGELOG V4 - Demand Module Fix

- แยก Demand Sales ออกจาก Sales Module เป็นเมนูหลัก Demand → Demand Sales
- ปรับ KPI ให้คำนวณจาก Actual M_01-M_24, Forecast F_01-F_12 และ Unit Price ตามข้อมูล Demand Sales.xlsx
- แก้ Forecast Gap Alerts ให้ใช้ logic เดียวกับไฟล์ Demand Sales.html:
  - Critical: มียอดขาย 3 เดือนล่าสุด แต่ไม่มี Forecast 12 เดือน
  - High: มียอดขาย 6 เดือนล่าสุด แต่ไม่มี Forecast 12 เดือน
  - Medium: Forecast เฉลี่ยต่อไตรมาสน้อยกว่า 30% ของยอดขาย 3 เดือนล่าสุด
- แก้ Gap % เป็นเปอร์เซ็นต์ขาด Forecast แบบบวกตาม logic เดิม
- แก้ Demand Sales Detail และ Forecast Gap Alerts ให้มี pagination แยกกัน กดหน้าถัดไปได้
- ใช้ Demand Sales.xlsx ล่าสุด และสร้าง data/demand_sales.packed.json ใหม่เพื่อให้โหลดเร็วกว่าอ่าน Excel
- เพิ่ม badge สีสำหรับ Risk level และ Category ให้ใกล้เคียงหน้าจอ Demand Sales.html
