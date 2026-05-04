# V4 Purchase Top Purchased Product Fix

ปรับ Purchase Module:

- แก้ Top Purchased Product ใน Purchase Summary ให้คำนวณจากรายการสินค้าที่มี ItemCode จริง
- ตัดรายการภาษี / VAT / Tax / สินทรัพย์ / ค่าจ้าง / service line ออกจากการจัดอันดับสินค้า TOP
- แสดงมูลค่าและ Qty ของ Top Purchased Product ใน KPI
- ปรับกราฟ Top Purchased Product ให้ใช้ข้อมูลสินค้าเท่านั้น ไม่รวมแถวภาษีที่ทำให้ยอดผิด
- ปรับหน้า Purchase by Product ให้ใช้ logic เดียวกัน เพื่อให้ยอดสินค้า TOP และตารางถูกต้องตรงกัน

หมายเหตุ: ข้อมูลใน Excel เดิมมีแถวภาษีซื้อและรายการที่ไม่ใช่สินค้าอยู่ใน Purchase Summary ทำให้ก่อนแก้ไขระบบนำแถวเหล่านี้ไปรวมเป็น Top Product
