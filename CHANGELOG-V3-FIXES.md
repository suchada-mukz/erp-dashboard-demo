# ERP Dashboard V3 Fixes

## แก้ไขหลัก
- เพิ่ม data normalization กลางหลังอ่าน Excel เพื่อแก้ยอดเงิน/จำนวนที่มาจาก Excel เป็น text, มี comma, มีสัญลักษณ์ ฿ หรือเป็นวงเล็บติดลบ
- เพิ่ม alias ชื่อคอลัมน์กลาง เช่น Document Total, Row Total, Balance, Inventory Value, Branch, Warehouse, ProductGroup เพื่อรองรับชื่อคอลัมน์จาก Query หลายรูปแบบ
- Date Range picker แสดงในทุกหน้าที่เป็นรายงานตามเวลา และเมื่อเลือกวันที่จะเปลี่ยนเป็น custom range อัตโนมัติ
- Branch filter ถูก apply กับ Overview, Sales Trend, AR Aging, AP Aging, Collection, Payment, Pending Process, Delivery Status เมื่อข้อมูลมีคอลัมน์ Branch/Vat Branch/BPLName
- Warehouse filter ยังคงใช้กับ Inventory และแสดงรายการคลังแบบไม่ซ้ำ
- Search input ยังคงพิมพ์ค้นหาได้พร้อม debounce

## Sales
- แก้ยอดเงินรายละเอียดใบแจ้งหนี้ไม่แสดงจากเลขที่เป็น text
- By Customer / By Product ใช้ตัวเลขที่ normalize แล้วสำหรับ Sales, GP, GP%
- Sales by Product เพิ่ม Product Group filter
- Sales Trend ใช้ Date Range + Branch filter

## Finance
- AR Aging / AP Aging ใช้ Date Range + Branch filter
- เอา KPI ชำระแล้วออกตามรายการแก้ไข
- แก้ยอดมูลค่าบิล/คงค้างไม่แสดงจากเลขที่เป็น text
- Collection / Payment apply Branch filter และแก้ยอดเงินจาก text

## Inventory
- Stock Summary / Inventory Value ใช้ Warehouse filter แบบ unique
- Inventory Value เพิ่ม Product Group filter
- Inventory Value รองรับการคำนวณ Inventory Value จาก In Stock x Avg Price/Price หากไม่มีมูลค่าจาก Query
- Stock Movement รองรับ InValue/OutValue และคำนวณจาก Qty x Price เมื่อไม่มีมูลค่า

## Operations
- Pending Process apply Branch filter และแก้ยอด OrderQty/RemainQty/Row Total
- Delivery Status apply Branch filter และแก้ยอด Document Total

## Query เพิ่มเติม
- เพิ่มไฟล์ `SQL-QUERY-ADDITIONS-DASHBOARD.sql` สำหรับเพิ่มคอลัมน์ ProductGroup, Inventory Value, Branch ใน Query ต้นทาง
