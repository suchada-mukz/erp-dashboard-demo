/* ============================================================
   ERP Dashboard V3 - Query additions / fields required
   ใช้สำหรับเพิ่มคอลัมน์ให้ Excel เพื่อให้ Filter และมูลค่าแสดงครบ
   ============================================================ */

/* 1) Sales by Product: เพิ่มประเภทสินค้า / Product Group */
SELECT
    T0.DocNum       AS [Document Number],
    T0.DocDate      AS [Doc Date],
    T0.CardCode     AS [Customer/Vendor Code],
    T0.CardName     AS [Customer/Vendor Name],
    T0.BPLName      AS [Branch],
    T4.SlpName      AS [Sales Employee Name],
    T1.ItemCode     AS [Item No.],
    T1.Dscription   AS [Item/Service Description],
    T3.ItmsGrpNam   AS [ProductGroup],
    T1.Quantity     AS [Quantity],
    T1.LineTotal    AS [Row Total],
    T1.GrssProfit   AS [GrossProfit]
FROM OINV T0
INNER JOIN INV1 T1 ON T0.DocEntry = T1.DocEntry
LEFT JOIN OITM T2 ON T1.ItemCode = T2.ItemCode
LEFT JOIN OITB T3 ON T2.ItmsGrpCod = T3.ItmsGrpCod
LEFT JOIN OSLP T4 ON T0.SlpCode = T4.SlpCode
WHERE T0.CANCELED = 'N';

/* 2) Inventory Value: ให้กลุ่ม TD มีมูลค่า โดยใช้ OnHand x AvgPrice เมื่อ Inventory Value ว่าง */
SELECT
    T0.ItemCode      AS [Item No.],
    T0.ItemName      AS [Item Description],
    T2.ItmsGrpNam    AS [ProductGroup],
    T1.WhsCode       AS [Warehouse Code],
    T3.WhsName       AS [Warehouse Name],
    T1.OnHand        AS [In Stock],
    T1.IsCommited    AS [Committed],
    T1.OnOrder       AS [On Order],
    (T1.OnHand - T1.IsCommited + T1.OnOrder) AS [Available],
    T1.AvgPrice      AS [Item Cost],
    CASE
        WHEN ISNULL(T1.StockValue, 0) <> 0 THEN T1.StockValue
        ELSE ISNULL(T1.OnHand, 0) * ISNULL(T1.AvgPrice, 0)
    END AS [Inventory Value]
FROM OITM T0
INNER JOIN OITW T1 ON T0.ItemCode = T1.ItemCode
LEFT JOIN OITB T2 ON T0.ItmsGrpCod = T2.ItmsGrpCod
LEFT JOIN OWHS T3 ON T1.WhsCode = T3.WhsCode
WHERE T0.frozenFor = 'N';

/* 3) Pending Process: เพิ่มสาขา / Branch เพื่อให้ Filter สาขาใช้ได้ */
SELECT
    T0.DocNum      AS [Document Number],
    T0.DocDate     AS [Doc Date],
    T1.ShipDate    AS [Due Date],
    T0.CardCode    AS [Customer/Vendor Code],
    T0.CardName    AS [Customer/Vendor Name],
    T0.BPLName     AS [Branch],
    T1.ItemCode    AS [Item No.],
    T1.Dscription  AS [Item/Service Description],
    T1.Quantity    AS [OrderQty],
    T1.OpenQty     AS [RemainQty],
    (T1.OpenQty * T1.Price) AS [Row Total],
    DATEDIFF(DAY, T1.ShipDate, GETDATE()) AS [DelayDays]
FROM ORDR T0
INNER JOIN RDR1 T1 ON T0.DocEntry = T1.DocEntry
WHERE T0.CANCELED = 'N'
  AND T1.LineStatus = 'O'
  AND T1.OpenQty > 0;

/* 4) Delivery Status: เพิ่มสาขา / Branch เพื่อให้ Filter สาขาใช้ได้ */
SELECT
    T0.DocNum     AS [Document Number],
    T0.DocDate    AS [Doc Date],
    T0.CardCode   AS [Customer/Vendor Code],
    T0.CardName   AS [Customer/Vendor Name],
    T0.BPLName    AS [Branch],
    T0.DocTotal   AS [Document Total],
    CASE
        WHEN T0.DocStatus = 'C' THEN 'Delivered'
        ELSE 'Pending'
    END AS [Status]
FROM ODLN T0
WHERE T0.CANCELED = 'N';
