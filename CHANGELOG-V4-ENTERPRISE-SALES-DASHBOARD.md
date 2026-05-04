# CHANGELOG V4 - Enterprise Sales Dashboard Fix

## ปรับตามรายการล่าสุด

1. Sales Summary
- แก้การแสดงสาขาในรายละเอียดใบแจ้งหนี้ให้ใช้ Branch_Master / VATBranchName ผ่าน BranchCode
- แก้ Branch filter ให้มีผลกับข้อมูลใบแจ้งหนี้จริง
- เปลี่ยนค่าเริ่มต้นช่วงเวลาเป็น "ทุกช่วงเวลา" เพื่อให้เห็นข้อมูล Excel ทั้งหมดทันที

2. Sales by Customer
- แก้หน้าว่างจาก function filter ที่ไม่ถูกประกาศ
- เพิ่ม KPI: ลูกค้าทั้งหมด, ยอดขายรวม, GP รวม, ลูกค้า GP ต่ำ
- เพิ่มกราฟ Top Customer by Sales, Top Customer by GP, Contribution %, GP% by Customer
- เพิ่มตาราง Customer Performance พร้อมยอดขาย, GP, GP%, Contribution

3. Sales by Product
- เพิ่มประเภทสินค้า / Product Group ในตาราง
- เพิ่ม KPI และกราฟ Top Product, Product Group Mix, Quantity by Product, GP% by Product
- ใช้ข้อมูลจาก Excel sheet Sales by Customer-Product -Sale โดยตรง

4. Sales by Salesperson
- เพิ่ม KPI และกราฟวิเคราะห์ผลงานพนักงานขาย
- เพิ่ม Sales vs GP, Contribution, Customer Coverage, Average Bill Value

5. Sales Trend
- เพิ่มกราฟ Sales & GP Trend
- เพิ่มกราฟ Invoice Count & Avg Bill
- เพิ่ม Branch Comparison
- เพิ่ม Customer Count / Month
- เพิ่มตาราง Monthly Sales Trend

6. Overview / Dashboard Module
- เพิ่มข้อมูล Purchase และ Production Planning เข้า Overview
- เพิ่ม KPI Purchase Amount, PO ค้างรับ, Production Open
- เพิ่มกราฟ Purchase Overview และ Production Open Plan

## Technical Fix
- เพิ่ม Data helper กลางสำหรับ Sales Analytics
- แก้ reference error จาก applyBranchFilterViaDocNum
- ปรับการคำนวณยอดขาย/GP/จำนวนจากหลายชื่อคอลัมน์ให้รองรับ Excel จริง
