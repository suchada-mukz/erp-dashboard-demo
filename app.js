/* ============================================================
   ERP Dashboard V2 - Main Application Logic
   Multi-source · Lazy Loading · Role-based Access
   ============================================================ */

/* ---------- Global State ---------- */
const STATE = {
  user: null,
  data: {},               // { sheetKey: [rows...] }
  sourceStatus: {},       // { sourceId: { lastSync, loading, error } }
  loadedSources: new Set(),
  currentPage: 'overview',
  filters: {
    branch: 'all',
    period: 'all',
    dateFrom: '',
    dateTo: '',
    salesperson: 'all',
    warehouse: 'all',
    transType: 'all',
    productGroup: 'all',
    demandCategory: 'all',
    demandCustomer: 'all',
    demandRisk: 'all',
    search: '',
  },
  charts: [],
  pageNo: 1,
  perPage: 15,
  demandDetailPage: 1,
  demandGapPage: 1,
  demandPageSize: 50,
  refreshTimers: {},
};

const GROUP_ICONS = { Sales: '▲', Demand: '◇', Finance: '◈', Inventory: '▣', Operations: '◐', Purchase: '▼', Planning: '◆' };

/* ---------- Build Navigation based on user role ---------- */
function buildNav() {
  const role = CONFIG.roles[STATE.user.role];
  const allowed = new Set(role.sources);
  const nav = [{ id: 'overview', label: 'Overview', icon: '▦' }];

  if (allowed.has('sales')) {
    nav.push({ group: 'Sales', icon: GROUP_ICONS.Sales, items: [
      { id: 'sales-summary', label: 'Sales Summary' },
      { id: 'sales-customer', label: 'By Customer' },
      { id: 'sales-product', label: 'By Product' },
      { id: 'sales-salesperson', label: 'By Salesperson' },
      { id: 'sales-trend', label: 'Sales Trend' },
    ]});
  }
  if (allowed.has('salesDemand')) {
    nav.push({ group: 'Demand', icon: GROUP_ICONS.Demand, items: [
      { id: 'demand-sales', label: 'Demand Sales' },
    ]});
  }
  if (allowed.has('purchase')) {
    nav.push({ group: 'Purchase', icon: GROUP_ICONS.Purchase, items: [
      { id: 'purchase-summary', label: 'Purchase Summary' },
      { id: 'purchase-vendor', label: 'By Vendor' },
      { id: 'purchase-product', label: 'By Product' },
      { id: 'purchase-po-open', label: 'PO ค้างรับ' },
      { id: 'purchase-grpo', label: 'GRPO รับของแล้ว' },
    ]});
  }
  if (allowed.has('planning')) {
    nav.push({ group: 'Planning', icon: GROUP_ICONS.Planning, items: [
      { id: 'planning-dashboard', label: 'Production Planning' },
      { id: 'planning-receipts', label: 'Overdue & Expected Receipts' },
      { id: 'production-components', label: 'Production Components' },
    ]});
  }
  if (allowed.has('finance')) {
    nav.push({ group: 'Finance', icon: GROUP_ICONS.Finance, items: [
      { id: 'ar-aging', label: 'AR Aging' },
      { id: 'ap-aging', label: 'AP Aging' },
      { id: 'collection', label: 'Collection' },
      { id: 'payment', label: 'Payment' },
    ]});
  }
  if (allowed.has('inventory')) {
    nav.push({ group: 'Inventory', icon: GROUP_ICONS.Inventory, items: [
      { id: 'stock-summary', label: 'Stock Summary' },
      { id: 'stock-movement', label: 'Stock Movement' },
      { id: 'low-stock', label: 'Low Stock Alert' },
      { id: 'inv-value', label: 'Inventory Value' },
    ]});
  }
  if (allowed.has('operations')) {
    nav.push({ group: 'Operations', icon: GROUP_ICONS.Operations, items: [
      { id: 'pending', label: 'Pending Process' },
      { id: 'delivery', label: 'Delivery Status' },
    ]});
  }
  nav.push({ id: 'reports', label: 'Reports', icon: '◉' });
  nav.push({ id: 'settings', label: 'Settings', icon: '⚙' });
  return nav;
}

/* ---------- Helpers ---------- */
const $ = (id) => document.getElementById(id);
const toNum = (v) => {
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  let s = String(v).trim();
  if (!s || s === '-' || s.toLowerCase() === 'nan') return 0;
  const negative = /^\(.*\)$/.test(s) || s.startsWith('-');
  s = s.replace(/[(),฿,%\s]/g, '').replace(/,/g, '');
  const n = parseFloat(s);
  if (!isFinite(n)) return 0;
  return negative ? -Math.abs(n) : n;
};
const fmtNum = (n) => n == null || isNaN(toNum(n)) ? '-' : new Intl.NumberFormat(CONFIG.locale, { maximumFractionDigits: 2 }).format(toNum(n));
const fmtCur = (n) => n == null || isNaN(toNum(n)) ? '-' : CONFIG.currencySymbol + fmtNum(Math.round(toNum(n)));
const fmtCurK = (n) => {
  if (n == null || isNaN(n)) return '-';
  const abs = Math.abs(n);
  if (abs >= 1e6) return CONFIG.currencySymbol + (n/1e6).toFixed(2) + 'M';
  if (abs >= 1e3) return CONFIG.currencySymbol + (n/1e3).toFixed(1) + 'K';
  return CONFIG.currencySymbol + Math.round(n);
};
const fmtDate = (d) => {
  if (!d) return '-';
  const date = (d instanceof Date) ? d : new Date(d);
  if (isNaN(date)) return '-';
  return String(date.getDate()).padStart(2,'0') + '/' + String(date.getMonth()+1).padStart(2,'0') + '/' + date.getFullYear();
};
const parseExcelDate = (v) => {
  if (v == null || v === '') return null;
  if (v instanceof Date) return isNaN(v) ? null : v;
  if (typeof v === 'number') return new Date((v - 25569) * 86400 * 1000);
  const str = String(v).trim();
  let m = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  m = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(str);
  return isNaN(d) ? null : d;
};
const normKey = (k) => String(k || '').toLowerCase().replace(/[\s_\-.()/]+/g, '');
const getField = (row, aliases, fallback = null) => {
  if (!row) return fallback;
  for (const a of aliases) if (row[a] != null && row[a] !== '') return row[a];
  const wanted = aliases.map(normKey);
  const key = Object.keys(row).find(k => wanted.includes(normKey(k)));
  return key ? row[key] : fallback;
};
const setCanonical = (row, key, aliases, fallback = null) => {
  const v = getField(row, [key, ...aliases], fallback);
  if (v != null && v !== '') row[key] = v;
};
function normalizeRow(row) {
  Object.keys(row).forEach(k => {
    const v = row[k];
    if (/date|วันที่|กำหนด/i.test(k)) {
      const d = parseExcelDate(v); if (d) row[k] = d;
    } else if (/total|amount|balance|value|ยอด|มูลค่า|ราคา|qty|quantity|จำนวน|คงค้าง|gp|profit|stock|issued|receipt|payment|cash|cheque|transfer|โอน|เช็ค|เงินสด|delay|overdue|aging/i.test(k)) {
      if (typeof v === 'string') { const n = toNum(v); if (String(v).match(/[0-9]/) && isFinite(n)) row[k] = n; }
    }
  });
  setCanonical(row, 'Posting Date', ['Doc Date','Document Date','Tax Date','Invoice Date','วันที่เอกสาร','วันที่']);
  setCanonical(row, 'Doc Date', ['Posting Date','Document Date','Tax Date','วันที่เอกสาร','วันที่']);
  setCanonical(row, 'Due Date', ['Delivery Date','Ship Date','Doc Due Date','กำหนดส่ง','วันครบกำหนด']);
  setCanonical(row, 'Document Number', ['DocNum','Doc Num','Invoice No','Invoice Number','เลขที่เอกสาร','เลขที่บิล']);
  setCanonical(row, 'Customer/Vendor Code', ['CardCode','BP Code','Customer Code','Vendor Code','รหัสลูกค้า','รหัสเจ้าหนี้']);
  setCanonical(row, 'Customer/Vendor Name', ['CardName','BP Name','Customer Name','Vendor Name','ชื่อลูกค้า','ชื่อเจ้าหนี้']);
  setCanonical(row, 'Sales Employee Name', ['Salesperson','Sales Person','SlpName','พนักงานขาย']);
  setCanonical(row, 'BranchCode', ['Branch Code','BPLId','BPL ID','สาขา']);
  setCanonical(row, 'Vat Branch', ['VATBranchName','Vat Branch Name','Branch','BPLName','Branch Name','สาขา']);
  setCanonical(row, 'Warehouse Code', ['WhsCode','Warehouse','Warehouse Name','Receipt Warehouse','Component Warehouse','คลัง','รหัสคลัง']);
  setCanonical(row, 'Item No.', ['ItemCode','Item Code','Item No','FG Item Code','Component Item Code','รหัสสินค้า']);
  setCanonical(row, 'Item Description', ['ItemName','Item Name','FG Item Name','Component Item Name','Item/Service Description','Description','Dscription','ชื่อสินค้า']);
  setCanonical(row, 'Item/Service Description', ['Item Description','ItemName','Item Name','Description','Dscription','ชื่อสินค้า']);
  setCanonical(row, 'ProductGroup', ['ProductGroupName','Product Group Name','Product Group','Item Group','Group Product','Group Name','กลุ่มสินค้า','ประเภทสินค้า','Item Type']);
  setCanonical(row, 'Document Total', ['DocTotal','Total','Total Amount','Invoice Amount','Amount','PurchaseAmount','Purchase Amount','POAmount','ReceiveAmount','ยอดเงิน','มูลค่าบิล','รวม']);
  setCanonical(row, 'Row Total', ['LineTotal','Line Total','Open Amount','Balance Amount','Amount','มูลค่า','ยอดเงิน']);
  setCanonical(row, 'GrossProfit', ['Gross Profit','GP','กำไรขั้นต้น']);
  setCanonical(row, 'Balance', ['Outstanding','Outstanding Amount','Open Balance','Balance Due','คงค้าง','ยอดคงค้าง']);
  setCanonical(row, 'Paid to Date', ['Paid','Paid Amount','ชำระแล้ว']);
  setCanonical(row, 'Inventory Value', ['Stock Value','Item Value','Value','มูลค่า','มูลค่าสต็อก']);
  setCanonical(row, 'In Stock', ['OnHand','On Hand','Stock','คงเหลือ']);
  setCanonical(row, 'Receipt Quantity', ['InQty','In Qty','In Quantity','รับเข้า']);
  setCanonical(row, 'Issue Quantity', ['OutQty','Out Qty','Out Quantity','จ่ายออก']);
  setCanonical(row, 'InValue', ['In Value','Receipt Value','มูลค่ารับเข้า']);
  setCanonical(row, 'OutValue', ['Out Value','Issue Value','มูลค่าจ่ายออก']);
  setCanonical(row, 'TransType Name', ['TransType','Transaction Type','ประเภทเอกสาร']);
  setCanonical(row, 'OrderQty', ['Quantity','Ordered Qty','Order Qty','สั่ง']);
  setCanonical(row, 'RemainQty', ['OpenQty','Open Qty','Remaining Qty','ค้าง']);
  setCanonical(row, 'Status', ['Delivery Status','สถานะ']);
  setCanonical(row, 'OverdueDays', ['Overdue Days','Aging','Days Overdue','เกินกำหนด']);
  setCanonical(row, 'DelayDays', ['Delay Days','OverdueDays','Overdue Days','เกินกำหนด']);
  ['Document Total','Row Total','GrossProfit','Balance','Paid to Date','Inventory Value','In Stock','Receipt Quantity','Issue Quantity','InValue','OutValue','OrderQty','RemainQty','OverdueDays','DelayDays','Quantity','PurchaseQty','OpenQty','ReceiveQty','Planned Qty','Completed Qty','Open Qty'].forEach(k => { if (row[k] != null) row[k] = toNum(row[k]); });
  if (!row['Inventory Value'] && row['In Stock'] != null && getField(row, ['Avg Price','AvgPrice','CalcPrice','Price','ราคาเฉลี่ย']) != null) row['Inventory Value'] = toNum(row['In Stock']) * toNum(getField(row, ['Avg Price','AvgPrice','CalcPrice','Price','ราคาเฉลี่ย']));
  if (!row.InValue && row['Receipt Quantity']) row.InValue = row['Receipt Quantity'] * toNum(getField(row, ['CalcPrice','Price','AvgPrice','ราคา'], 0));
  if (!row.OutValue && row['Issue Quantity']) row.OutValue = row['Issue Quantity'] * toNum(getField(row, ['CalcPrice','Price','AvgPrice','ราคา'], 0));
  if (!row.Balance && row['Document Total'] && row['Paid to Date'] != null) row.Balance = toNum(row['Document Total']) - toNum(row['Paid to Date']);
  return row;
}
const uniq = (arr) => [...new Set(arr.filter(x => x != null && x !== ''))];
const sum = (arr, key) => arr.reduce((s,r) => s + toNum(r[key]), 0);
const groupBy = (arr, keyFn) => {
  const m = {};
  arr.forEach(r => { const k = keyFn(r); if (!m[k]) m[k] = []; m[k].push(r); });
  return m;
};
const branchOptions = () => {
  const m = STATE.data.branchMaster || [];
  const opts = m.map(r => ({
    code: String(getField(r, ['BranchCode','Branch Code'], '')).trim(),
    name: String(getField(r, ['VATBranchName','Vat Branch Name','BranchName','Branch Name'], '') || '').trim(),
  })).filter(x => x.code);
  return opts.length ? opts : ['0','1','2','3'].map(code => ({ code, name: 'สาขา ' + code }));
};
const branchLabel = (code) => {
  if (code == null || code === '') return '-';
  const c = String(code).trim();
  const b = branchOptions().find(x => x.code === c);
  return b ? b.name : ('สาขา ' + c);
};
const branchCodeOf = (row) => String(getField(row, ['BranchCode','Branch Code','BPLId','BPL ID','สาขา'], '') ?? '').trim();
const displayBranchOf = (row) => branchLabel(branchCodeOf(row) || getField(row, ['Vat Branch','Branch','BPLName','Branch Name'], ''));
const valueOf = (row, keys) => toNum(getField(row, keys, 0));


function applySalesDataFilters(rows, dateKey = 'Doc Date') {
  let out = applyPeriodFilter(rows || [], dateKey);
  out = applyBranchFilter(out);
  out = applySalespersonFilter(out);
  out = applyProductGroupFilter(out);
  return out;
}
function salesAmountOf(r) { return valueOf(r, ['Row Total','Document Total','SalesAmount','Sales Amount','LineTotal','Line Total','ยอดขาย','ยอดเงิน','Amount']); }
function salesQtyOf(r) { return valueOf(r, ['Quantity','Qty','จำนวน']); }
function salesGpOf(r) {
  const gp = getField(r, ['GrossProfit','Gross Profit','GP','กำไรขั้นต้น'], null);
  if (gp != null && gp !== '') return toNum(gp);
  const sales = salesAmountOf(r);
  const cost = valueOf(r, ['Cost','Gross Profit Base Price','Base Price','ต้นทุน']);
  return sales && cost ? sales - cost : 0;
}
function salesDocNoOf(r) { return String(getField(r, ['Document Number','DocNum','Invoice No','เลขที่บิล'], '') || ''); }
function customerCodeOf(r) { return String(getField(r, ['Customer/Vendor Code','Customer Code','CardCode','รหัสลูกค้า'], '') || 'ไม่ระบุ'); }
function customerNameOf(r) { return String(getField(r, ['Customer/Vendor Name','Customer Name','CardName','ชื่อลูกค้า'], '') || customerCodeOf(r)); }
function itemCodeOf(r) { return String(getField(r, ['Item No.','ItemCode','Item Code','รหัสสินค้า'], '') || 'ไม่ระบุ'); }
function itemNameOf(r) { return String(getField(r, ['Item/Service Description','Item Description','ItemName','Dscription','ชื่อสินค้า'], '') || itemCodeOf(r)); }
function salespersonOf(r) { return String(getField(r, ['Sales Employee Name','Salesperson','Sales Person','SlpName','พนักงานขาย'], '') || 'ไม่ระบุ'); }
function productGroupOf(r) { return String(getField(r, ['ProductGroup','Product Group','Group Product','Item Group','ประเภทสินค้า','Item Type'], '') || 'ไม่ระบุ'); }
function monthKeyOf(r, key='Doc Date') {
  const d = parseExcelDate(getField(r, [key,'Posting Date','Doc Date','Document Date']));
  if (!d) return null;
  return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0');
}
function shortMonthLabel(m) {
  const [y, mo] = String(m).split('-');
  const th = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
  return (th[Number(mo)-1] || mo) + ' ' + String(y).slice(-2);
}
function limitMonthKeys(keys, maxMonths = 24) {
  return [...new Set(keys.filter(Boolean))].sort().slice(-maxMonths);
}
function monthlyAmountMap(rows, dateKey, amountKeys) {
  const out = {};
  (rows || []).forEach(r => {
    const k = monthKeyOf(r, dateKey);
    if (!k) return;
    out[k] = (out[k] || 0) + valueOf(r, amountKeys);
  });
  return out;
}
function groupRows(rows, keyFn, seedFn, addFn) {
  const m = {};
  (rows || []).forEach(r => { const k = keyFn(r); if (!m[k]) m[k] = seedFn(k, r); addFn(m[k], r); });
  return Object.values(m);
}
function contributionRows(rows, valueKey = 'total') {
  const total = rows.reduce((s,r)=>s+toNum(r[valueKey]), 0);
  let running = 0;
  return rows.map(r => { running += toNum(r[valueKey]); return {...r, contribution: total ? toNum(r[valueKey])/total*100 : 0, cumulative: total ? running/total*100 : 0}; });
}


/* ---------- Purchase & Production Analysis Helpers ---------- */
function purchaseAmountOf(r) { return valueOf(r, ['Purchase Amount','PurchaseAmount','Row Total','LineTotal','Line Total','POAmount','ReceiveAmount','Document Total','GTotal','DocTotal','Amount','ยอดเงิน','มูลค่า']); }
function purchaseQtyOf(r) { return valueOf(r, ['Purchase Qty','Quantity','PurchaseQty','OrderQty','OpenQty','ReceiveQty','Qty','จำนวน']); }
function isValidPurchaseProductRow(r) {
  const code = String(getField(r, ['ItemCode','Item Code','Item No.','รหัสสินค้า'], '') || '').trim();
  const name = String(getField(r, ['ItemName','Item/Service Description','Item Description','Dscription','ชื่อสินค้า'], '') || '').trim();
  const grp = String(getField(r, ['ProductGroupName','ProductGroup','Product Group','Group Product','Item Type','ประเภทสินค้า'], '') || '').trim();
  const amount = purchaseAmountOf(r);
  if (!code || ['-','null','undefined','0'].includes(code.toLowerCase())) return false;
  if (/^(FA-|EX-|SERVICE|SV)/i.test(code)) return false;
  if (!name || name === '-' || /ภาษี|vat|tax|withholding|หัก ณ ที่จ่าย|สินทรัพย์|ค่าจ้าง/i.test(name)) return false;
  if (/^[-\s]*$/.test(grp) && /ภาษี|vat|tax/i.test(name)) return false;
  return amount !== 0;
}
function purchaseProductGroupOf(r) { return String(getField(r, ['ProductGroupName','ProductGroup','Product Group','Group Product','Item Type','ประเภทสินค้า'], '') || 'ไม่ระบุ'); }
function vendorCodeOf(r) { return String(getField(r, ['VendorCode','Customer/Vendor Code','CardCode','BP Code'], '') || 'ไม่ระบุ'); }
function vendorNameOf(r) { return String(getField(r, ['VendorName','Customer/Vendor Name','CardName','BP Name'], '') || vendorCodeOf(r)); }
function warehouseOf(r) { return String(getField(r, ['Warehouse Code','Warehouse','WhsCode','Receipt Warehouse','Component Warehouse','คลัง'], '') || 'ไม่ระบุ'); }
function purchaseDocDateOf(r) { return getField(r, ['Posting Date','Doc Date','Document Date','ExpectedReceiveDate','Expected Receive Date','Due Date']); }
function applyPurchaseFilters(rows, dateKey='Posting Date') {
  let out = applyPeriodFilter(rows || [], dateKey);
  out = applyBranchFilter(out);
  out = applyWarehouseFilter(out);
  out = applyProductGroupFilter(out);
  return out;
}
function aggregatePurchase(rows, keyFn, nameFn) {
  return contributionRows(groupRows(rows, keyFn, (k,r) => ({ key:k, name:nameFn ? nameFn(r,k) : k, total:0, qty:0, docs:new Set() }), (o,r) => {
    o.total += purchaseAmountOf(r);
    o.qty += purchaseQtyOf(r);
    o.docs.add(String(getField(r, ['Document Number','DocNum','PONo','GRPONo'], '')));
  }).map(o => ({...o, docCount:o.docs.size})).sort((a,b)=>b.total-a.total), 'total');
}
function normalizePurchaseRow(r) {
  if (!r) return r;
  const amount = purchaseAmountOf(r);
  const qty = purchaseQtyOf(r);
  if (r['Purchase Amount'] == null) r['Purchase Amount'] = amount;
  if (r['PurchaseAmount'] == null) r['PurchaseAmount'] = amount;
  if (r['Document Total'] == null || toNum(r['Document Total']) === 0) r['Document Total'] = amount;
  if (r['Row Total'] == null || toNum(r['Row Total']) === 0) r['Row Total'] = amount;
  if (r['Purchase Qty'] == null) r['Purchase Qty'] = qty;
  if (r['Quantity'] == null) r['Quantity'] = qty;
  if (!r['Item No.']) r['Item No.'] = getField(r, ['ItemCode','Item Code','Item No','รหัสสินค้า'], '');
  if (!r['Item Description']) r['Item Description'] = getField(r, ['ItemName','Item Name','Dscription','Item/Service Description','Description','ชื่อสินค้า'], '');
  if (!r['Customer/Vendor Code']) r['Customer/Vendor Code'] = getField(r, ['VendorCode','CardCode','BP Code'], '');
  if (!r['Customer/Vendor Name']) r['Customer/Vendor Name'] = getField(r, ['VendorName','CardName','BP Name'], '');
  if (!r['BranchCode']) r['BranchCode'] = getField(r, ['BPLId','Branch Code','BPL ID'], '0');
  if (!r['Warehouse Code']) r['Warehouse Code'] = getField(r, ['Warehouse','WhsCode','Receipt Warehouse'], '');
  if (!r['ProductGroup']) r['ProductGroup'] = getField(r, ['ProductGroupName','Product Group','Group Product','Item Type'], '');
  return r;
}
function normalizePurchaseRows(rows) { return (rows || []).map(normalizePurchaseRow); }
function expectedDateOf(r) { return parseExcelDate(getField(r, ['Expected Receipt Date','ExpectedReceiveDate','Due Date','Doc Due Date','DocDueDate'])); }
function plannedQtyOf(r) { return valueOf(r, ['Planned Qty','PlannedQty','FG Planned Qty']); }
function completedQtyOf(r) { return valueOf(r, ['Completed Qty','CmpltQty','FG Completed Qty']); }
function openQtyOf(r) {
  const open = getField(r, ['Open Qty','OpenQty','RemainQty'], null);
  if (open != null && open !== '') return toNum(open);
  return Math.max(plannedQtyOf(r) - completedQtyOf(r), 0);
}
function productionStatusOf(r) { return String(getField(r, ['Production Order Status','Status','Order Status'], '') || '').trim(); }
function isProductionOpen(r) {
  const st = productionStatusOf(r).toLowerCase();
  return !['c','l','closed','ปิด','cancelled','canceled'].includes(st) && openQtyOf(r) > 0;
}
function fgCodeOf(r) { return String(getField(r, ['FG Item Code','Item No.','ItemCode','Item Code'], '') || 'ไม่ระบุ'); }
function fgNameOf(r) { return String(getField(r, ['FG Item Name','Item Description','ItemName','Item Name'], '') || fgCodeOf(r)); }
function componentCodeOf(r) { return String(getField(r, ['Component Item Code','Item No.','ItemCode','Item Code'], '') || 'ไม่ระบุ'); }
function componentNameOf(r) { return String(getField(r, ['Component Item Name','Item Description','ItemName','Item Name'], '') || componentCodeOf(r)); }
function requiredComponentQtyOf(r) { return valueOf(r, ['Component Planned Qty','Planned Qty','Required Qty','Quantity']); }
function issuedComponentQtyOf(r) { return valueOf(r, ['Component Issued Qty','IssuedQty','Issued Qty']); }
function componentOpenQtyOf(r) {
  const open = getField(r, ['Component Open Qty','Open Qty','OpenQty','RemainQty'], null);
  if (open != null && open !== '') return toNum(open);
  return Math.max(requiredComponentQtyOf(r) - issuedComponentQtyOf(r), 0);
}
function planTimeBucket(r) {
  const today = new Date(new Date().toDateString());
  const d = expectedDateOf(r);
  if (!d) return 'ไม่ระบุวันที่';
  const diff = Math.floor((new Date(d.toDateString()) - today) / 86400000);
  if (diff < 0) return 'Overdue';
  if (diff <= 7) return 'ใน 7 วัน';
  if (diff <= 30) return 'ใน 30 วัน';
  return 'เกิน 30 วัน';
}
const chartMoneyBar = (rows, label='มูลค่า') => ({type:'bar',data:{labels:rows.map(r=>String(r.name).slice(0,28)),datasets:[{label:label,data:rows.map(r=>r.total ?? r.val ?? 0),backgroundColor:'#003366',borderRadius:6}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>label+': '+fmtCur(c.parsed.y)}}},scales:{y:{ticks:{callback:v=>fmtCurK(v)}},x:{grid:{display:false}}}}});
const chartQtyBar = (rows, label='จำนวน') => ({type:'bar',data:{labels:rows.map(r=>String(r.name).slice(0,28)),datasets:[{label:label,data:rows.map(r=>r.qty ?? r.count ?? 0),backgroundColor:'#003366',borderRadius:6}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{y:{ticks:{callback:v=>fmtNum(v)}},x:{grid:{display:false}}}}});


/* ---------- Login ---------- */
function initLogin() {
  $('loginTitle').textContent = CONFIG.dashboardTitle;
  $('loginSub').textContent = CONFIG.subtitle;
  const saved = sessionStorage.getItem('erp_user');
  if (saved) {
    try {
      const u = JSON.parse(saved);
      const valid = CONFIG.users.find(x => x.username === u.username && x.password === u.password);
      if (valid) { doLogin(valid); return; }
    } catch(e) {}
  }
  $('loginBtn').addEventListener('click', handleLogin);
  $('loginPass').addEventListener('keyup', (e) => { if (e.key === 'Enter') handleLogin(); });
  $('loginUser').focus();
}
function handleLogin() {
  try {
    const u = $('loginUser').value.trim();
    const p = $('loginPass').value;
    const user = CONFIG.users.find(x => x.username === u && x.password === p);
    if (!user) { $('loginErr').style.display = 'block'; return; }
    sessionStorage.setItem('erp_user', JSON.stringify({ username: u, password: p }));
    doLogin(user);
  } catch (err) {
    console.error('[Login] error:', err);
    alert('Login error: ' + err.message);
  }
}
function doLogin(user) {
  try {
    STATE.user = user;
    $('loginPage').style.display = 'none';
    const appEl = $('app');
    appEl.classList.add('active');
    appEl.style.display = 'flex';
    $('userDisplay').textContent = user.displayName;
    $('sbTitle').textContent = CONFIG.dashboardTitle;
    $('sbSub').textContent = CONFIG.companyName;
    renderNav();
    if (typeof XLSX === 'undefined' || typeof Chart === 'undefined') {
      $('main').innerHTML = `<div class="loading-full" style="color:#A32D2D;"><div style="font-size:32px;">⚠</div><div>Library ยังโหลดไม่เสร็จ</div><button onclick="location.reload()" style="padding:8px 20px;margin-top:10px;cursor:pointer;">โหลดใหม่</button></div>`;
      return;
    }
    loadDataForCurrentPage();
  } catch (err) {
    console.error('[doLogin] error:', err);
    document.body.innerHTML = '<div style="padding:40px;"><h2>เกิดข้อผิดพลาด</h2><pre>' + (err.message||err) + '\n\n' + (err.stack||'') + '</pre><button onclick="sessionStorage.clear();location.reload()">Reset</button></div>';
  }
}
function logout() {
  sessionStorage.removeItem('erp_user');
  Object.values(STATE.refreshTimers).forEach(t => clearTimeout(t));
  location.reload();
}

/* ---------- Sidebar Nav ---------- */
function renderNav() {
  const nav = $('nav');
  nav.innerHTML = '';
  buildNav().forEach(n => {
    if (n.group) {
      const g = document.createElement('div');
      g.className = 'nav-group';
      g.textContent = n.icon + '  ' + n.group;
      nav.appendChild(g);
      n.items.forEach(it => addNavItem(nav, it, true));
    } else {
      addNavItem(nav, n, false);
    }
  });
}
function addNavItem(parent, item, sub) {
  const el = document.createElement('div');
  el.className = 'nav-item' + (sub ? ' sub' : '');
  el.dataset.page = item.id;
  el.innerHTML = sub ? `<span>${item.label}</span>` : `<span class="nav-icon">${item.icon||'·'}</span><span>${item.label}</span>`;
  el.addEventListener('click', () => navigate(item.id));
  parent.appendChild(el);
}
function navigate(pageId) {
  STATE.currentPage = pageId;
  STATE.pageNo = 1;
  document.querySelectorAll('.nav-item').forEach(el => {
    el.classList.toggle('active', el.dataset.page === pageId);
  });
  loadDataForCurrentPage();
}

/* ---------- Load Excel Data (Multi-Source with Lazy Loading) ---------- */
async function loadSource(sourceId, force = false) {
  const src = CONFIG.dataSources[sourceId];
  if (!src) return false;
  const status = STATE.sourceStatus[sourceId] || {};
  if (!force && STATE.loadedSources.has(sourceId) && status.lastSync) {
    const ageMin = (Date.now() - status.lastSync.getTime()) / 60000;
    if (src.refreshMinutes > 0 && ageMin < src.refreshMinutes) return true;
  }
  STATE.sourceStatus[sourceId] = { loading: true, lastSync: status.lastSync, error: null };
  console.log(`[loadSource] loading ${sourceId}...`);
  try {
    // Fast path: pre-packed JSON generated from Excel. This avoids parsing large XLSX files in the browser.
    if (src.packed) {
      const packedUrl = src.packed + '?_t=' + Date.now();
      const packedRes = await fetch(packedUrl);
      if (packedRes.ok) {
        const packed = await packedRes.json();
        Object.entries(src.sheets).forEach(([key, sheetName]) => {
          const sheet = (packed.sheets && (packed.sheets[key] || packed.sheets[sheetName])) || [];
          let rows = [];
          if (sheet && sheet.columns && Array.isArray(sheet.rows)) {
            const cols = sheet.columns;
            rows = sheet.rows.map(arr => {
              const obj = {};
              cols.forEach((c, i) => { obj[c] = arr[i] ?? null; });
              return obj;
            });
          } else if (Array.isArray(sheet)) {
            rows = sheet;
          }
          STATE.data[key] = rows.map(normalizeRow);
          if (sourceId === 'purchase' || ['purchaseSummary','purchaseByVendor','purchaseByProduct','purchaseOrderOpen','goodsReceiptPO'].includes(key)) { STATE.data[key] = normalizePurchaseRows(STATE.data[key]); }
        });
        STATE.sourceStatus[sourceId] = { loading: false, lastSync: new Date(), error: null };
        STATE.loadedSources.add(sourceId);
        console.log(`[loadSource] ✓ ${sourceId} loaded from packed JSON`);
        return true;
      }
      console.warn(`[loadSource] packed JSON not found, fallback to Excel: ${src.packed}`);
    }

    // Fallback: read Excel only when JSON is missing.
    const url = src.file + (force ? '?_t=' + Date.now() : '');
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${src.file}`);
    const buf = await res.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array', cellDates: true });
    Object.entries(src.sheets).forEach(([key, sheetName]) => {
      const ws = wb.Sheets[sheetName];
      if (ws) {
        STATE.data[key] = XLSX.utils.sheet_to_json(ws, { defval: null, raw: false, dateNF: 'yyyy-mm-dd' }).map(normalizeRow);
      } else {
        STATE.data[key] = [];
        console.warn(`[loadSource] Sheet not found: "${sheetName}" in ${src.file}`);
      }
    });
    STATE.sourceStatus[sourceId] = { loading: false, lastSync: new Date(), error: null };
    STATE.loadedSources.add(sourceId);
    console.log(`[loadSource] ✓ ${sourceId} loaded from Excel`);
    return true;
  } catch (err) {
    console.error(`[loadSource] error loading ${sourceId}:`, err);
    STATE.sourceStatus[sourceId] = { loading: false, lastSync: status.lastSync, error: err.message };
    Object.keys(src.sheets).forEach(key => { if (!STATE.data[key]) STATE.data[key] = []; });
    return false;
  }
}
function isCurrentPageAffected(sourceId) {
  const sources = CONFIG.pageToSource[STATE.currentPage] || [];
  return sources.includes(sourceId);
}
async function loadDataForCurrentPage() {
  const sources = CONFIG.pageToSource[STATE.currentPage] || [];
  const role = CONFIG.roles[STATE.user.role];
  const allowedSources = sources.filter(s => role.sources.includes(s));
  if (allowedSources.length === 0) {
    $('main').innerHTML = `<div class="loading-full" style="color:#888;"><div style="font-size:32px;">🔒</div><div>คุณไม่มีสิทธิ์เข้าถึงหน้านี้</div><div style="font-size:12px;color:#aaa;">ติดต่อผู้ดูแลระบบ</div></div>`;
    return;
  }
  const unloaded = allowedSources.filter(s => !STATE.loadedSources.has(s));
  if (unloaded.length > 0) {
    $('main').innerHTML = `<div class="loading-full"><div class="spinner"></div><div>กำลังโหลด ${unloaded.map(s => CONFIG.dataSources[s].label).join(', ')}...</div></div>`;
  }
  await Promise.all(allowedSources.map(s => loadSource(s)));
  renderPage();
}
async function refreshAllSources() {
  const role = CONFIG.roles[STATE.user.role];
  const loadedAllowed = [...STATE.loadedSources].filter(s => role.sources.includes(s));
  $('main').innerHTML = `<div class="loading-full"><div class="spinner"></div><div>กำลัง Refresh ข้อมูล...</div></div>`;
  await Promise.all(loadedAllowed.map(s => loadSource(s, true)));
  renderPage();
}
async function loadData() { await loadDataForCurrentPage(); }

/* ---------- Page Renderer ---------- */
function renderPage() {
  STATE.charts.forEach(c => c.destroy());
  STATE.charts = [];
  const fn = PAGES[STATE.currentPage] || PAGES['overview'];
  fn();
}

/* ---------- Common UI Builders ---------- */
function header(title, sub) {
  const sources = CONFIG.pageToSource[STATE.currentPage] || [];
  const role = CONFIG.roles[STATE.user.role];
  const visibleSources = sources.filter(s => role.sources.includes(s));
  const syncInfo = visibleSources.map(s => {
    const status = STATE.sourceStatus[s] || {};
    const src = CONFIG.dataSources[s];
    if (status.loading) return `<span style="color:var(--amber-dark);">● ${src.label}: กำลังโหลด</span>`;
    if (status.error) return `<span style="color:var(--red-dark);" title="${status.error}">● ${src.label}: ขัดข้อง</span>`;
    if (status.lastSync) {
      const t = status.lastSync.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
      const f = src.refreshMinutes >= 1440 ? '24 ชม.' : src.refreshMinutes >= 60 ? (src.refreshMinutes/60)+' ชม.' : src.refreshMinutes+' นาที';
      return `<span style="color:var(--green-dark);">● ${src.label}: ${t} <span style="color:var(--gray-500);">(ทุก ${f})</span></span>`;
    }
    return `<span style="color:var(--gray-500);">○ ${src.label}</span>`;
  }).join(' · ');
  return `<div class="page-header">
    <div>
      <div class="page-title">${title}</div>
      <div class="page-sub">${sub||''}</div>
    </div>
    <div class="sync-info-box">
      <div class="sync-line">${syncInfo}</div>
      <button class="refresh-btn" onclick="refreshAllSources()">↻ Refresh ทั้งหมด</button>
    </div>
  </div>`;
}
function filterBar(opts = {}) {
  // opts: { period, branch, salesperson, warehouse, transType, search, source }
  const sourceKey = opts.source || 'salesSummary';
  const d = STATE.data[sourceKey] || [];

  const branches = opts.branch !== false ? branchOptions() : [];
  const salespersons = opts.salesperson ? uniq(d.map(r => getField(r, ['Sales Employee Name','Salesperson','Sales Person','SlpName','พนักงานขาย'])).map(String)).sort() : [];
  const warehouses = opts.warehouse ? uniq(d.map(r => getField(r, ['Warehouse Code','WhsCode','Warehouse','Warehouse Name','คลัง'])).map(String)).sort() : [];
  const transTypes = opts.transType ? uniq(d.map(r => getField(r, ['TransType Name','TransType','Transaction Type','ประเภทเอกสาร'])).map(String)).sort() : [];
  const productGroups = opts.productGroup ? uniq(d.map(r => getField(r, ['ProductGroup','ProductGroupName','Product Group','Group Product','Group Product Name','Item Group','Group Name','Item Type','กลุ่มสินค้า','ประเภทสินค้า'])).map(String)).sort() : [];

  const showDateRange = opts.period !== false && STATE.filters.period === 'custom';

  return `<div class="filter-bar">
    ${opts.period !== false ? `<select onchange="applyFilter('period', this.value)">
      <option value="all" ${STATE.filters.period==='all'?'selected':''}>ทุกช่วงเวลา</option>
      <option value="today" ${STATE.filters.period==='today'?'selected':''}>วันนี้</option>
      <option value="thisWeek" ${STATE.filters.period==='thisWeek'?'selected':''}>สัปดาห์นี้</option>
      <option value="thisMonth" ${STATE.filters.period==='thisMonth'?'selected':''}>เดือนนี้</option>
      <option value="lastMonth" ${STATE.filters.period==='lastMonth'?'selected':''}>เดือนก่อน</option>
      <option value="thisQuarter" ${STATE.filters.period==='thisQuarter'?'selected':''}>ไตรมาสนี้</option>
      <option value="lastQuarter" ${STATE.filters.period==='lastQuarter'?'selected':''}>ไตรมาสก่อน</option>
      <option value="ytd" ${STATE.filters.period==='ytd'?'selected':''}>ตั้งแต่ต้นปี (YTD)</option>
      <option value="last12m" ${STATE.filters.period==='last12m'?'selected':''}>12 เดือนย้อนหลัง</option>
      <option value="custom" ${STATE.filters.period==='custom'?'selected':''}>กำหนดช่วงเอง</option>
    </select>` : ''}
    ${showDateRange ? `
      <input type="date" value="${STATE.filters.dateFrom}" onchange="applyDateFilter('dateFrom', this.value)" title="จากวันที่" style="min-width:140px;">
      <span class="date-sep">ถึง</span>
      <input type="date" value="${STATE.filters.dateTo}" onchange="applyDateFilter('dateTo', this.value)" title="ถึงวันที่" style="min-width:140px;">
    ` : ''}
    ${opts.branch !== false && branches.length ? `<select onchange="applyFilter('branch', this.value)">
      <option value="all" ${STATE.filters.branch==='all'?'selected':''}>ทุกสาขา</option>
      ${branches.map(b => `<option value="${b.code}" ${STATE.filters.branch===String(b.code)?'selected':''}>${b.name}</option>`).join('')}
    </select>` : ''}
    ${opts.warehouse && warehouses.length ? `<select onchange="applyFilter('warehouse', this.value)">
      <option value="all">ทุกคลัง</option>
      ${warehouses.map(w => `<option value="${w}" ${STATE.filters.warehouse===w?'selected':''}>คลัง ${w}</option>`).join('')}
    </select>` : ''}
    ${opts.productGroup && productGroups.length ? `<select onchange="applyFilter('productGroup', this.value)">
      <option value="all">ทุกประเภทสินค้า</option>
      ${productGroups.map(g => `<option value="${g}" ${STATE.filters.productGroup===g?'selected':''}>${g}</option>`).join('')}
    </select>` : ''}
    ${opts.salesperson && salespersons.length ? `<select onchange="applyFilter('salesperson', this.value)">
      <option value="all">ทุกพนักงาน</option>
      ${salespersons.map(s => `<option value="${s}" ${STATE.filters.salesperson===s?'selected':''}>${s}</option>`).join('')}
    </select>` : ''}
    ${opts.transType && transTypes.length ? `<select onchange="applyFilter('transType', this.value)">
      <option value="all">ทุกประเภทเอกสาร</option>
      ${transTypes.map(t => `<option value="${t}" ${STATE.filters.transType===t?'selected':''}>${t}</option>`).join('')}
    </select>` : ''}
    ${opts.search ? `<input type="text" class="search" id="searchInput" placeholder="🔍 ค้นหา..." value="${STATE.filters.search}" oninput="onSearchInput(this.value)" autocomplete="off">` : ''}
    <div style="flex:1"></div>
    <button onclick="exportCurrentPage()" title="Export เป็นไฟล์ Excel">↓ Export</button>
    <button onclick="window.print()" title="พิมพ์รายงาน">🖶 Print</button>
  </div>`;
}

// Debounced search - ไม่ re-render ทันที รอให้พิมพ์เสร็จก่อน
let searchDebounceTimer = null;
function onSearchInput(val) {
  STATE.filters.search = val;
  if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
  searchDebounceTimer = setTimeout(() => {
    STATE.pageNo = 1;
    renderPage();
    // Restore focus และ cursor position
    const el = document.getElementById('searchInput');
    if (el) {
      el.focus();
      el.setSelectionRange(val.length, val.length);
    }
  }, 250);
}

function applyDateFilter(key, val) {
  STATE.filters[key] = val;
  STATE.filters.period = 'custom';
  STATE.pageNo = 1;
  renderPage();
}
function applyFilter(key, val) {
  STATE.filters[key] = val;
  if (key === 'period') {
    if (val === 'custom') {
      if (!STATE.filters.dateFrom && !STATE.filters.dateTo) {
        const end = new Date();
        const start = new Date();
        start.setDate(start.getDate() - 30);
        STATE.filters.dateTo = end.toISOString().slice(0,10);
        STATE.filters.dateFrom = start.toISOString().slice(0,10);
      }
    } else {
      STATE.filters.dateFrom = '';
      STATE.filters.dateTo = '';
    }
  }
  STATE.pageNo = 1;
  renderPage();
}

function applyDateRangeOnly(rows, dateKey) {
  const from = STATE.filters.dateFrom ? new Date(STATE.filters.dateFrom) : null;
  const to = STATE.filters.dateTo ? new Date(STATE.filters.dateTo + 'T23:59:59') : null;
  if (!from && !to) return rows;
  return rows.filter(r => {
    const d = parseExcelDate(getField(r, [dateKey,'Posting Date','Doc Date','Document Date','Due Date']));
    if (!d) return false;
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  });
}
function applyPeriodFilter(rows, dateKey) {
  const p = STATE.filters.period;
  if (!rows.length) return rows;
  if (p === 'all' || p === 'custom') return applyDateRangeOnly(rows, dateKey);
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const filtered = rows.filter(r => {
    const d = parseExcelDate(getField(r, [dateKey,'Posting Date','Doc Date','Document Date','Due Date']));
    if (!d) return false;
    if (p === 'today') return d.toDateString() === now.toDateString();
    if (p === 'thisWeek') {
      const dow = now.getDay() || 7;
      const monday = new Date(now); monday.setDate(now.getDate() - dow + 1); monday.setHours(0,0,0,0);
      const sunday = new Date(monday); sunday.setDate(monday.getDate() + 6); sunday.setHours(23,59,59,999);
      return d >= monday && d <= sunday;
    }
    if (p === 'thisMonth') return d.getFullYear()===year && d.getMonth()===month;
    if (p === 'lastMonth') { const lm = new Date(year, month-1); return d.getFullYear()===lm.getFullYear() && d.getMonth()===lm.getMonth(); }
    if (p === 'thisQuarter') { const q = Math.floor(month/3); return d.getFullYear()===year && Math.floor(d.getMonth()/3)===q; }
    if (p === 'lastQuarter') { let q = Math.floor(month/3) - 1; let qy = year; if (q < 0) { q = 3; qy = year - 1; } return d.getFullYear()===qy && Math.floor(d.getMonth()/3)===q; }
    if (p === 'ytd') return d.getFullYear()===year;
    if (p === 'last12m') { const cutoff = new Date(year, month-11, 1); return d >= cutoff; }
    return true;
  });
  return filtered;
}
function applyBranchFilter(rows) {
  if (STATE.filters.branch === 'all') return rows;
  if (!rows.length) return rows;
  const hasBranch = rows.some(r => branchCodeOf(r) || getField(r, ['Vat Branch','Branch','BPLName','Branch Name','สาขา']) != null);
  if (!hasBranch) return rows;
  return rows.filter(r => {
    const code = branchCodeOf(r);
    if (code) return code === STATE.filters.branch;
    return String(getField(r, ['Vat Branch','Branch','BPLName','Branch Name','สาขา'], '')) === STATE.filters.branch;
  });
}
function applyWarehouseFilter(rows) {
  if (STATE.filters.warehouse === 'all') return rows;
  return rows.filter(r => String(getField(r, ['Warehouse Code','WhsCode','Warehouse','Warehouse Name','คลัง'], '')) === STATE.filters.warehouse);
}
function applyTransTypeFilter(rows) {
  if (STATE.filters.transType === 'all') return rows;
  return rows.filter(r => String(getField(r, ['TransType Name','TransType','Transaction Type','ประเภทเอกสาร'], '')) === STATE.filters.transType);
}
function applySalespersonFilter(rows) {
  return STATE.filters.salesperson === 'all' ? rows : rows.filter(r => String(getField(r, ['Sales Employee Name','Salesperson','Sales Person','SlpName','พนักงานขาย'], '')) === STATE.filters.salesperson);
}
function applyProductGroupFilter(rows) {
  if (STATE.filters.productGroup === 'all') return rows;
  return rows.filter(r => String(getField(r, ['ProductGroup','Product Group','Group Product','Item Group','Group Name','กลุ่มสินค้า','ประเภทสินค้า'], '')) === STATE.filters.productGroup);
}
function applySearchFilter(rows, keys) {
  const q = STATE.filters.search.toLowerCase().trim();
  if (!q) return rows;
  return rows.filter(r => keys.some(k => String(r[k]||'').toLowerCase().includes(q)));
}
function kpiCard(label, value, delta, dir) {
  const cardCls = dir === 'up' ? 'up' : dir === 'down' ? 'down' : 'neutral';
  const deltaCls = dir === 'up' ? 'up' : dir === 'down' ? 'down' : 'neutral';
  return `<div class="kpi-card ${cardCls}"><div class="kpi-label">${label}</div><div class="kpi-value">${value}</div>${delta ? `<div class="kpi-delta ${deltaCls}">${delta}</div>` : ''}</div>`;
}
function tableRender(rows, columns, perPage = STATE.perPage) {
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total/perPage));
  if (STATE.pageNo > pages) STATE.pageNo = pages;
  const start = (STATE.pageNo-1)*perPage;
  const slice = rows.slice(start, start+perPage);
  const head = columns.map(c => `<th class="${c.num?'num':c.ctr?'ctr':''}">${c.label}</th>`).join('');
  const body = slice.length ? slice.map(r =>
    '<tr>' + columns.map(c => {
      const v = c.render ? c.render(r) : (r[c.key] ?? '-');
      return `<td class="${c.num?'num':c.ctr?'ctr':''}">${v}</td>`;
    }).join('') + '</tr>'
  ).join('') : `<tr><td colspan="${columns.length}"><div class="empty">ไม่มีข้อมูล</div></td></tr>`;
  const pager = total > perPage ? `<div class="pager">
    <div class="txt-muted">แสดง ${start+1}-${Math.min(start+perPage,total)} จาก ${fmtNum(total)}</div>
    <div>
      <button onclick="gotoPage(1)" ${STATE.pageNo===1?'disabled':''}>«</button>
      <button onclick="gotoPage(${STATE.pageNo-1})" ${STATE.pageNo===1?'disabled':''}>‹</button>
      <span style="margin:0 8px;">หน้า ${STATE.pageNo}/${pages}</span>
      <button onclick="gotoPage(${STATE.pageNo+1})" ${STATE.pageNo===pages?'disabled':''}>›</button>
      <button onclick="gotoPage(${pages})" ${STATE.pageNo===pages?'disabled':''}>»</button>
    </div>
  </div>` : '';
  return `<table class="tbl"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>${pager}`;
}
function gotoPage(n) { STATE.pageNo = n; renderPage(); }
function makeChart(canvasId, config) {
  const el = $(canvasId);
  if (!el) return;
  const chart = new Chart(el, config);
  STATE.charts.push(chart);
  return chart;
}

/* ---------- Export ---------- */
function exportCurrentPage() {
  const role = CONFIG.roles[STATE.user.role];
  if (!role.canExport) { alert('บัญชี ' + role.label + ' ไม่สามารถ Export ได้'); return; }
  const pageKey = {
    'sales-summary': 'salesSummary', 'sales-customer': 'salesByProduct',
    'sales-product': 'salesByProduct', 'sales-salesperson': 'salesByProduct',
    'sales-trend': 'salesSummary', 'demand-sales': 'demandSales', 'ar-aging': 'arAging', 'ap-aging': 'apAging',
    'collection': 'collection', 'payment': 'payment', 'stock-summary': 'stockSummary',
    'low-stock': 'lowStock', 'stock-movement': 'stockMovement', 'inv-value': 'stockSummary',
    'pending': 'pendingSO', 'delivery': 'deliveryStatus',
    'purchase-dashboard': 'purchaseSummary', 'purchase-summary': 'purchaseSummary',
    'purchase-vendor': 'purchaseSummary', 'purchase-product': 'purchaseSummary',
    'purchase-po-open': 'purchaseOrderOpen', 'purchase-grpo': 'goodsReceiptPO',
    'planning-dashboard': 'productionPlan', 'planning-receipts': 'productionPlan',
    'production-components': 'productionComponents',
  }[STATE.currentPage] || 'salesSummary';
  const rows = STATE.data[pageKey] || [];
  if (!rows.length) { alert('ไม่มีข้อมูลให้ export'); return; }
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Export');
  XLSX.writeFile(wb, `${STATE.currentPage}_${Date.now()}.xlsx`);
}

/* ============================================================
   PAGES
   ============================================================ */
const PAGES = {};

/* ---- Overview ---- */
PAGES['overview'] = () => {
  const role = CONFIG.roles[STATE.user.role];
  const sales = role.sources.includes('sales') ? applyBranchFilter(applyPeriodFilter(STATE.data.salesSummary||[], 'Posting Date')) : [];
  const ar = role.sources.includes('finance') ? applyBranchFilter(applyPeriodFilter(STATE.data.arAging || [], 'Posting Date')) : [];
  const ap = role.sources.includes('finance') ? applyBranchFilter(applyPeriodFilter(STATE.data.apAging || [], 'Posting Date')) : [];
  const stock = role.sources.includes('inventory') ? applyBranchFilter(STATE.data.stockSummary || []) : [];
  const pending = role.sources.includes('operations') ? applyBranchFilter(applyPeriodFilter(STATE.data.pendingSO || [], 'Doc Date')) : [];
  const purchase = role.sources.includes('purchase') ? applyBranchFilter(applyPeriodFilter(STATE.data.purchaseSummary || [], 'Posting Date')) : [];
  const poOpen = role.sources.includes('purchase') ? applyBranchFilter(applyPeriodFilter(STATE.data.purchaseOrderOpen || [], 'ExpectedReceiveDate')) : [];
  const plan = role.sources.includes('planning') ? applyWarehouseFilter(applyProductGroupFilter(applyPeriodFilter(STATE.data.productionPlan || [], 'Expected Receipt Date'))) : [];

  const totalSales = sum(sales, 'Document Total');
  const arTotal = sum(ar, 'Balance');
  const apTotal = sum(ap, 'Balance');
  const stockValue = sum(stock, 'Inventory Value');
  const overduePending = pending.filter(r => (toNum(r.DelayDays)) > 0).length;
  const overdueSoValue = sum(pending.filter(r => (toNum(r.DelayDays)) > 0), 'Row Total');
  const purchaseAmount = sum(purchase, 'Document Total');
  const poOpenAmount = sum(poOpen, 'POAmount');
  const productionOpen = plan.filter(r => toNum(getField(r, ['Open Qty','OpenQty'], 0)) > 0);
  const productionOverdue = productionOpen.filter(r => {
    const d = parseExcelDate(getField(r, ['Expected Receipt Date','Due Date']));
    const today = new Date(); today.setHours(0,0,0,0);
    return d && d < today;
  });

  // Sales trend and Sales vs Purchase follow the selected period, capped at 24 months.
  const monthly = monthlyAmountMap(sales, 'Posting Date', ['Document Total']);
  const monthlyPurchase = monthlyAmountMap(purchase, 'Posting Date', ['Document Total','Purchase Amount','PurchaseAmount','Amount']);
  const months = limitMonthKeys(Object.keys(monthly), 24);
  const compareMonths = limitMonthKeys([...Object.keys(monthly), ...Object.keys(monthlyPurchase)], 24);

  // AR aging buckets
  const buckets = { 'Not Due': 0, '1-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };
  ar.forEach(r => {
    const bal = toNum(r.Balance);
    const od = toNum(r.OverdueDays);
    let key = od <= 0 ? 'Not Due' : od <= 30 ? '1-30' : od <= 60 ? '31-60' : od <= 90 ? '61-90' : '90+';
    buckets[key] += bal;
  });
  const arOverdue = buckets['1-30'] + buckets['31-60'] + buckets['61-90'] + buckets['90+'];

  // Top 5 customers this period
  const topCust = Object.entries(groupBy(sales, r => r['Customer/Vendor Code']))
    .map(([code, rs]) => ({ name: rs[0]['Customer/Vendor Name'], val: sum(rs, 'Document Total') }))
    .sort((a,b) => b.val - a.val).slice(0, 5);

  // Net position (AR - AP)
  const netPosition = arTotal - apTotal;

  $('main').innerHTML = `
    ${header('ภาพรวมธุรกิจ', 'Dashboard Overview · สิทธิ์: ' + role.label)}
    ${filterBar({salesperson:false, search:false})}

    <div class="kpi-grid">
      ${role.sources.includes('sales') ? kpiCard('ยอดขายรวม', fmtCurK(totalSales), fmtNum(sales.length) + ' ใบแจ้งหนี้', totalSales>0?'up':'neutral') : ''}
      ${role.sources.includes('finance') ? kpiCard('ลูกหนี้คงค้าง (AR)', fmtCurK(arTotal), fmtNum(ar.length) + ' บิล', arOverdue>arTotal*0.3?'down':'neutral') : ''}
      ${role.sources.includes('finance') ? kpiCard('เจ้าหนี้คงค้าง (AP)', fmtCurK(apTotal), fmtNum(ap.length) + ' บิล', 'neutral') : ''}
      ${role.sources.includes('inventory') ? kpiCard('มูลค่าสินค้าคงคลัง', fmtCurK(stockValue), fmtNum(uniq(stock.map(r=>r['Item No.'])).length) + ' SKU', 'neutral') : ''}
      ${role.sources.includes('operations') ? kpiCard('SO ค้างส่ง', fmtNum(pending.length), overduePending + ' เกินกำหนด', overduePending>0?'down':'up') : ''}
      ${role.sources.includes('purchase') ? kpiCard('Purchase Amount', fmtCurK(purchaseAmount), fmtNum(purchase.length) + ' รายการซื้อ', purchaseAmount>0?'neutral':'neutral') : ''}
      ${role.sources.includes('purchase') ? kpiCard('PO ค้างรับ', fmtNum(poOpen.length), fmtCurK(poOpenAmount), poOpen.length?'down':'up') : ''}
      ${role.sources.includes('planning') ? kpiCard('Production Open', fmtNum(productionOpen.length), productionOverdue.length + ' เกินกำหนด', productionOverdue.length?'down':'up') : ''}
    </div>

    ${role.sources.includes('finance') && role.sources.includes('sales') ? `
    <div class="grid-2-equal">
      <div class="highlight-box">
        <div class="hl-label">Net Working Capital Position</div>
        <div class="hl-value" style="color:${netPosition>=0?'#90d4b2':'#ffb4b4'};">${netPosition>=0?'+':''}${fmtCurK(netPosition)}</div>
        <div style="font-size:12px;opacity:0.8;margin-top:4px;">AR − AP ${netPosition>=0 ? '(สุทธิเป็นบวก)' : '(สุทธิเป็นลบ)'}</div>
      </div>
      <div class="highlight-box" style="background: linear-gradient(135deg, var(--gold) 0%, #b8943d 100%);">
        <div class="hl-label">ลูกหนี้ที่เกินกำหนด</div>
        <div class="hl-value">${fmtCurK(arOverdue)}</div>
        <div style="font-size:12px;opacity:0.85;margin-top:4px;">${arTotal?((arOverdue/arTotal)*100).toFixed(1):'0'}% ของ AR ทั้งหมด · ต้องติดตามเก็บ</div>
      </div>
    </div>
    ` : ''}

    <div class="grid-2">
      ${role.sources.includes('sales') ? `<div class="card">
        <div class="card-title">แนวโน้มยอดขาย <span class="card-sub">ตามช่วงเวลาที่เลือก · ไม่เกิน 24 เดือน</span></div>
        <div class="chart-wrap"><canvas id="chOvTrend"></canvas></div>
      </div>` : ''}
      ${role.sources.includes('finance') ? `<div class="card">
        <div class="card-title">AR Aging Distribution</div>
        <div class="chart-wrap"><canvas id="chOvAging"></canvas></div>
      </div>` : ''}
    </div>

    ${role.sources.includes('sales') && role.sources.includes('purchase') ? `<div class="card">
      <div class="card-title">เปรียบเทียบยอดขาย vs ยอดซื้อ <span class="card-sub">ตามช่วงเวลาที่เลือก · ไม่เกิน 24 เดือน</span></div>
      <div class="chart-wrap"><canvas id="chOvSalesPurchase"></canvas></div>
    </div>` : ''}

    ${role.sources.includes('sales') && topCust.length ? `<div class="card">
      <div class="card-title">Top 5 ลูกค้า <span class="card-sub">ตามช่วงเวลาที่เลือก</span></div>
      <div class="chart-wrap"><canvas id="chOvTopCust"></canvas></div>
    </div>` : ''}

    <div class="grid-2">
      ${role.sources.includes('purchase') ? `<div class="card">
        <div class="card-title">Purchase Overview <span class="card-sub">ตามช่วงเวลาที่เลือก</span></div>
        <div class="chart-wrap"><canvas id="chOvPurchase"></canvas></div>
      </div>` : ''}
      ${role.sources.includes('planning') ? `<div class="card">
        <div class="card-title">Production Open Plan <span class="card-sub">ตาม Product Group</span></div>
        <div class="chart-wrap"><canvas id="chOvPlanning"></canvas></div>
      </div>` : ''}
    </div>`;

  if (role.sources.includes('sales')) {
    makeChart('chOvTrend', {
      type: 'line',
      data: {
        labels: months.map(m => { const [y,mo]=m.split('-'); return ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'][parseInt(mo)-1] + ' ' + y.slice(-2); }),
        datasets: [{
          label: 'ยอดขาย',
          data: months.map(m => monthly[m]),
          borderColor: '#003366',
          backgroundColor: 'rgba(0,51,102,0.08)',
          fill: true,
          tension: 0.35,
          pointRadius: 5,
          pointBackgroundColor: '#003366',
          pointBorderColor: '#fff',
          pointBorderWidth: 2,
          borderWidth: 2.5,
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#002850',
            padding: 12,
            titleFont: { size: 13, weight: '600' },
            bodyFont: { size: 13 },
            callbacks: { label: c => fmtCur(c.parsed.y) }
          }
        },
        scales: {
          y: { ticks: { callback: v => fmtCurK(v), font: { size: 11 } }, grid: { color: '#e5e7eb' } },
          x: { ticks: { font: { size: 12 } }, grid: { display: false } }
        }
      }
    });
  }

  if (role.sources.includes('sales') && role.sources.includes('purchase')) {
    makeChart('chOvSalesPurchase', {
      type: 'bar',
      data: {
        labels: compareMonths.map(shortMonthLabel),
        datasets: [
          { label: 'ยอดขาย', data: compareMonths.map(m => monthly[m] || 0), backgroundColor: '#003366', borderRadius: 6 },
          { label: 'ยอดซื้อ', data: compareMonths.map(m => monthlyPurchase[m] || 0), backgroundColor: '#C9A961', borderRadius: 6 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 12 }, padding: 12 } },
          tooltip: { backgroundColor: '#002850', padding: 12, callbacks: { label: c => c.dataset.label + ': ' + fmtCur(c.parsed.y) } }
        },
        scales: {
          y: { ticks: { callback: v => fmtCurK(v), font: { size: 11 } }, grid: { color: '#e5e7eb' } },
          x: { ticks: { font: { size: 11 }, maxRotation: 0, autoSkip: true, maxTicksLimit: 12 }, grid: { display: false } }
        }
      }
    });
  }

  if (role.sources.includes('finance')) {
    makeChart('chOvAging', {
      type: 'doughnut',
      data: {
        labels: ['ยังไม่ครบกำหนด', '1-30 วัน', '31-60 วัน', '61-90 วัน', 'เกิน 90 วัน'],
        datasets: [{
          data: Object.values(buckets),
          backgroundColor: ['#1d9e75', '#d89900', '#e07323', '#d84b3f', '#8b1a1a'],
          borderWidth: 3, borderColor: '#fff'
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, cutout: '55%',
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 12 }, padding: 12 } },
          tooltip: {
            backgroundColor: '#002850', padding: 12,
            callbacks: { label: c => c.label + ': ' + fmtCur(c.parsed) }
          }
        }
      }
    });
  }

  if (role.sources.includes('sales') && topCust.length) {
    makeChart('chOvTopCust', {
      type: 'bar',
      data: {
        labels: topCust.map(r => r.name.length > 40 ? r.name.slice(0,40)+'…' : r.name),
        datasets: [{ data: topCust.map(r => r.val), backgroundColor: '#003366', borderRadius: 4 }]
      },
      options: {
        indexAxis: 'y', responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { backgroundColor: '#002850', padding: 12, callbacks: { label: c => fmtCur(c.parsed.x) } }
        },
        scales: { x: { ticks: { callback: v => fmtCurK(v) }, grid: { color: '#e5e7eb' } }, y: { grid: { display: false } } }
      }
    });
  }
  if (role.sources.includes('purchase')) {
    const purByBranch = groupRows(purchase, r => displayBranchOf(r) || 'ไม่ระบุ', (name)=>({name,total:0}), (o,r)=>{o.total += valueOf(r,['Document Total']);}).sort((a,b)=>b.total-a.total).slice(0,8);
    makeChart('chOvPurchase', { type:'bar', data:{ labels:purByBranch.map(r=>r.name), datasets:[{data:purByBranch.map(r=>r.total), backgroundColor:'#003366'}]}, options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>fmtCur(c.parsed.x)}}},scales:{x:{ticks:{callback:v=>fmtCurK(v)}}}}});
  }
  if (role.sources.includes('planning')) {
    const planByGroup = groupRows(productionOpen, r => productGroupOf(r), (name)=>({name,open:0}), (o,r)=>{o.open += valueOf(r,['Open Qty','OpenQty']);}).sort((a,b)=>b.open-a.open).slice(0,8);
    makeChart('chOvPlanning', { type:'bar', data:{ labels:planByGroup.map(r=>r.name), datasets:[{data:planByGroup.map(r=>r.open), backgroundColor:'#C9A961'}]}, options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{ticks:{callback:v=>fmtNum(v)}}}}});
  }

};

/* ---- Sales Summary ---- */
PAGES['sales-summary'] = () => {
  let rows = applyPeriodFilter(STATE.data.salesSummary||[], 'Posting Date');
  rows = applyBranchFilter(rows);
  rows = applySalespersonFilter(rows);
  rows = applySearchFilter(rows, ['Customer/Vendor Name','Document Number','Sales Employee Name']);

  const total = sum(rows, 'Document Total');
  const billCount = rows.length;
  const uniqueCust = uniq(rows.map(r => r['Customer/Vendor Code'])).length;
  const avgBill = billCount ? total/billCount : 0;

  // Daily trend
  const daily = {};
  rows.forEach(r => {
    const d = parseExcelDate(r['Posting Date']);
    if (!d) return;
    const k = d.toISOString().slice(0,10);
    if (!daily[k]) daily[k] = { total: 0, bills: 0 };
    daily[k].total += (toNum(r['Document Total'])||0);
    daily[k].bills += 1;
  });
  const days = Object.keys(daily).sort();

  // By branch breakdown
  const byBranch = Object.entries(groupBy(rows, r => displayBranchOf(r) || 'ไม่ระบุ'))
    .map(([b, rs]) => ({ name: b, total: sum(rs,'Document Total'), count: rs.length }))
    .sort((a,b) => b.total - a.total);

  // Top 5 customers
  const topCust = Object.entries(groupBy(rows, r => r['Customer/Vendor Code']))
    .map(([code, rs]) => ({ name: rs[0]['Customer/Vendor Name'], val: sum(rs,'Document Total'), count: rs.length }))
    .sort((a,b) => b.val - a.val).slice(0, 10);

  $('main').innerHTML = `
    ${header('Sales Summary', 'สรุปยอดขายรวมจากใบแจ้งหนี้')}
    ${filterBar({salesperson:true, search:true})}

    <div class="kpi-grid">
      ${kpiCard('ยอดขายรวม', fmtCurK(total), 'ตามตัวกรอง', total>0?'up':'neutral')}
      ${kpiCard('จำนวนใบแจ้งหนี้', fmtNum(billCount), '', 'neutral')}
      ${kpiCard('ลูกค้าที่ซื้อ', fmtNum(uniqueCust), 'ราย', 'neutral')}
      ${kpiCard('เฉลี่ยต่อบิล', fmtCurK(avgBill), '', 'neutral')}
    </div>

    <div class="card">
      <div class="card-title">ยอดขายรายวัน <span class="card-sub">${days.length ? fmtDate(days[0]) + ' - ' + fmtDate(days[days.length-1]) : 'ไม่มีข้อมูลในช่วงนี้'}</span></div>
      <div class="chart-wrap"><canvas id="chSalesDaily"></canvas></div>
    </div>

    ${byBranch.length > 1 ? `<div class="grid-2-equal">
      <div class="card">
        <div class="card-title">ยอดขายแยกตามสาขา</div>
        <div class="chart-wrap-sm"><canvas id="chSalesByBranch"></canvas></div>
      </div>
      <div class="card">
        <div class="card-title">Top 10 ลูกค้า</div>
        <div class="chart-wrap-sm"><canvas id="chSalesTopCust"></canvas></div>
      </div>
    </div>` : `<div class="card">
      <div class="card-title">Top 10 ลูกค้า</div>
      <div class="chart-wrap"><canvas id="chSalesTopCust"></canvas></div>
    </div>`}

    <div class="card">
      <div class="card-title">รายละเอียดใบแจ้งหนี้ <span class="card-sub">${fmtNum(billCount)} รายการ · รวม ${fmtCurK(total)}</span></div>
      ${tableRender(rows.slice().sort((a,b) => parseExcelDate(b['Posting Date']) - parseExcelDate(a['Posting Date'])), [
        { label:'วันที่', render: r => fmtDate(r['Posting Date']) },
        { label:'เลขที่บิล', key:'Document Number' },
        { label:'ลูกค้า', key:'Customer/Vendor Name' },
        { label:'พนักงานขาย', key:'Sales Employee Name' },
        { label:'สาขา', ctr:true, render: r => `<span class="badge info">${displayBranchOf(r)}</span>` },
        { label:'ยอดเงิน', num:true, render: r => {
          const v = toNum(r['Document Total']);
          if (isNaN(v) || v == null) return '-';
          return `<b>${fmtCur(v)}</b>`;
        }},
      ])}
    </div>`;

  // Daily chart
  makeChart('chSalesDaily', {
    type: 'bar',
    data: {
      labels: days.map(d => fmtDate(d)),
      datasets: [{
        label: 'ยอดขาย',
        data: days.map(d => daily[d].total),
        backgroundColor: '#003366',
        borderRadius: 3,
      }]
    },
    options: {
      responsive:true, maintainAspectRatio:false,
      plugins: {
        legend:{display:false},
        tooltip: {
          backgroundColor: '#002850', padding: 12,
          callbacks: {
            label: c => 'ยอดขาย: ' + fmtCur(c.parsed.y),
            afterLabel: c => daily[days[c.dataIndex]].bills + ' ใบแจ้งหนี้'
          }
        }
      },
      scales: {
        y: { ticks: { callback: v => fmtCurK(v) }, grid: { color: '#e5e7eb' } },
        x: { ticks: { maxTicksLimit: 20, font: { size: 11 } }, grid: { display: false } }
      }
    }
  });

  // By branch chart
  if (byBranch.length > 1) {
    makeChart('chSalesByBranch', {
      type: 'doughnut',
      data: {
        labels: byBranch.map(r => r.name),
        datasets: [{
          data: byBranch.map(r => r.total),
          backgroundColor: ['#003366', '#c9a961', '#1d9e75', '#d89900', '#6b7280'],
          borderWidth: 3, borderColor: '#fff'
        }]
      },
      options: {
        responsive:true, maintainAspectRatio:false, cutout: '55%',
        plugins: {
          legend: { position: 'right', labels: { boxWidth: 12, font: { size: 12 }, padding: 10 } },
          tooltip: { backgroundColor: '#002850', padding: 12, callbacks: { label: c => c.label + ': ' + fmtCur(c.parsed) } }
        }
      }
    });
  }

  // Top customers chart
  makeChart('chSalesTopCust', {
    type: 'bar',
    data: {
      labels: topCust.map(r => r.name.length > 30 ? r.name.slice(0,30)+'…' : r.name),
      datasets: [{ data: topCust.map(r => r.val), backgroundColor: '#003366', borderRadius: 3 }]
    },
    options: {
      indexAxis: 'y', responsive:true, maintainAspectRatio:false,
      plugins: {
        legend:{display:false},
        tooltip: { backgroundColor: '#002850', padding: 12, callbacks: { label: c => fmtCur(c.parsed.x) } }
      },
      scales: { x: { ticks: { callback: v => fmtCurK(v) }, grid: { color: '#e5e7eb' } }, y: { grid: { display: false } } }
    }
  });
};


/* ---- Sales by Customer ---- */
PAGES['sales-customer'] = () => {
  let rows = applySalesDataFilters(STATE.data.salesByProduct || [], 'Doc Date');
  rows = applySearchFilter(rows, ['Customer/Vendor Name','Customer/Vendor Code','Document Number']);
  const grouped = contributionRows(groupRows(rows, customerCodeOf,
    (code, r) => ({ code, name: customerNameOf(r), total:0, profit:0, qty:0, bills:new Set(), products:new Set() }),
    (o, r) => { o.total += salesAmountOf(r); o.profit += salesGpOf(r); o.qty += salesQtyOf(r); o.bills.add(salesDocNoOf(r)); o.products.add(itemCodeOf(r)); }
  ).map(o => ({...o, bills:o.bills.size, products:o.products.size, gpPercent:o.total ? o.profit/o.total*100 : 0})).sort((a,b)=>b.total-a.total));
  const grandTotal = sum(grouped, 'total');
  const top10 = grouped.slice(0,10);
  const risk = grouped.filter(r => r.gpPercent < 5 && r.total > 0).length;
  $('main').innerHTML = `
    ${header('Sales by Customer', 'วิเคราะห์ยอดขาย กำไรขั้นต้น และสัดส่วนลูกค้า')}
    ${filterBar({source:'salesByProduct', salesperson:true, productGroup:false, search:true})}
    <div class="kpi-grid">
      ${kpiCard('ลูกค้าทั้งหมด', fmtNum(grouped.length) + ' ราย', '', 'neutral')}
      ${kpiCard('ยอดขายรวม', fmtCurK(grandTotal), fmtNum(rows.length) + ' รายการ', grandTotal>0?'up':'neutral')}
      ${kpiCard('GP รวม', fmtCurK(sum(grouped,'profit')), (grandTotal ? (sum(grouped,'profit')/grandTotal*100).toFixed(1)+'%' : '-'), 'neutral')}
      ${kpiCard('ลูกค้า GP ต่ำ', fmtNum(risk) + ' ราย', 'GP% ต่ำกว่า 5%', risk>0?'down':'up')}
    </div>
    <div class="grid-2">
      <div class="card"><div class="card-title">Top 10 Customer by Sales</div><div class="chart-wrap"><canvas id="chCustTop"></canvas></div></div>
      <div class="card"><div class="card-title">Top 10 Customer by GP</div><div class="chart-wrap"><canvas id="chCustGP"></canvas></div></div>
    </div>
    <div class="grid-2">
      <div class="card"><div class="card-title">Customer Contribution %</div><div class="chart-wrap"><canvas id="chCustContrib"></canvas></div></div>
      <div class="card"><div class="card-title">GP% by Customer</div><div class="chart-wrap"><canvas id="chCustGpPct"></canvas></div></div>
    </div>
    <div class="card">
      <div class="card-title">Customer Performance Table</div>
      ${tableRender(grouped, [
        { label:'รหัส', key:'code' },
        { label:'ลูกค้า', key:'name' },
        { label:'บิล', num:true, render: r => fmtNum(r.bills) },
        { label:'สินค้า', num:true, render: r => fmtNum(r.products) },
        { label:'ยอดขาย', num:true, render: r => fmtCur(r.total) },
        { label:'GP', num:true, render: r => fmtCur(r.profit) },
        { label:'GP %', num:true, render: r => r.gpPercent.toFixed(1)+'%' },
        { label:'Contribution', num:true, render: r => r.contribution.toFixed(1)+'%' },
      ], 20)}
    </div>`;
  makeChart('chCustTop', { type:'bar', data:{ labels: top10.map(r=>r.name.length>28?r.name.slice(0,28)+'…':r.name), datasets:[{label:'ยอดขาย', data:top10.map(r=>r.total), backgroundColor:'#003366'}]}, options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>fmtCur(c.parsed.x)}}},scales:{x:{ticks:{callback:v=>fmtCurK(v)}}}}});
  makeChart('chCustGP', { type:'bar', data:{ labels: top10.map(r=>r.name.length>28?r.name.slice(0,28)+'…':r.name), datasets:[{label:'GP', data:top10.map(r=>r.profit), backgroundColor:'#1D9E75'}]}, options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>fmtCur(c.parsed.x)}}},scales:{x:{ticks:{callback:v=>fmtCurK(v)}}}}});
  makeChart('chCustContrib', { type:'doughnut', data:{ labels: top10.map(r=>r.name.length>18?r.name.slice(0,18)+'…':r.name), datasets:[{data:top10.map(r=>r.total), backgroundColor:['#003366','#0B5EA8','#2F7DC1','#78A6D6','#C9A961','#1D9E75','#D89900','#7F77DD','#6B7280','#A0AEC0'], borderColor:'#fff', borderWidth:2}]}, options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom',labels:{boxWidth:10,font:{size:10}}},tooltip:{callbacks:{label:c=>c.label+': '+fmtCur(c.parsed)}}}}});
  makeChart('chCustGpPct', { type:'bar', data:{ labels: top10.map(r=>r.name.length>20?r.name.slice(0,20)+'…':r.name), datasets:[{label:'GP%', data:top10.map(r=>r.gpPercent), backgroundColor:'#C9A961'}]}, options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>c.parsed.y.toFixed(1)+'%'}}},scales:{y:{ticks:{callback:v=>v+'%'}}}}});
};

/* ---- Sales by Product ---- */
PAGES['sales-product'] = () => {
  let rows = applySalesDataFilters(STATE.data.salesByProduct || [], 'Doc Date');
  rows = applySearchFilter(rows, ['Item No.','Item/Service Description','ProductGroup','Item Type']);
  const grouped = contributionRows(groupRows(rows, itemCodeOf,
    (code, r) => ({ code, name:itemNameOf(r), group:productGroupOf(r), itemType:String(getField(r,['Item Type','ประเภทสินค้า'], '') || '-'), qty:0, total:0, profit:0, customers:new Set(), bills:new Set() }),
    (o,r) => { o.qty += salesQtyOf(r); o.total += salesAmountOf(r); o.profit += salesGpOf(r); o.customers.add(customerCodeOf(r)); o.bills.add(salesDocNoOf(r)); }
  ).map(o => ({...o, customers:o.customers.size, bills:o.bills.size, gpPercent:o.total ? o.profit/o.total*100 : 0})).sort((a,b)=>b.total-a.total));
  const byGroup = contributionRows(groupRows(rows, productGroupOf, 
    (g) => ({ name:g, total:0, qty:0, profit:0, sku:new Set() }),
    (o,r) => { o.total += salesAmountOf(r); o.qty += salesQtyOf(r); o.profit += salesGpOf(r); o.sku.add(itemCodeOf(r)); }
  ).map(o=>({...o, sku:o.sku.size})).sort((a,b)=>b.total-a.total));
  const top10 = grouped.slice(0,10);
  const lowGp = grouped.filter(r=>r.total>0 && r.gpPercent < 5).length;
  $('main').innerHTML = `
    ${header('Sales by Product', 'วิเคราะห์ยอดขายตามสินค้า ประเภทสินค้า และ Product Group')}
    ${filterBar({source:'salesByProduct', salesperson:true, productGroup:true, search:true})}
    <div class="kpi-grid">
      ${kpiCard('SKU ที่ขาย', fmtNum(grouped.length), '', 'neutral')}
      ${kpiCard('ยอดขายรวม', fmtCurK(sum(grouped,'total')), fmtNum(rows.length)+' รายการ', 'up')}
      ${kpiCard('GP รวม', fmtCurK(sum(grouped,'profit')), (sum(grouped,'total') ? (sum(grouped,'profit')/sum(grouped,'total')*100).toFixed(1)+'%' : '-'), 'neutral')}
      ${kpiCard('สินค้า GP ต่ำ', fmtNum(lowGp), 'GP% ต่ำกว่า 5%', lowGp>0?'down':'up')}
    </div>
    <div class="grid-2">
      <div class="card"><div class="card-title">Top 10 Product by Sales</div><div class="chart-wrap"><canvas id="chProdTop"></canvas></div></div>
      <div class="card"><div class="card-title">Product Group Mix</div><div class="chart-wrap"><canvas id="chProdGroup"></canvas></div></div>
    </div>
    <div class="grid-2">
      <div class="card"><div class="card-title">Quantity by Product</div><div class="chart-wrap"><canvas id="chProdQty"></canvas></div></div>
      <div class="card"><div class="card-title">GP% by Top Product</div><div class="chart-wrap"><canvas id="chProdGpPct"></canvas></div></div>
    </div>
    <div class="card">
      <div class="card-title">Product Performance Table</div>
      ${tableRender(grouped, [
        { label:'รหัส', key:'code' }, { label:'ชื่อสินค้า', key:'name' }, { label:'Product Group', key:'group' }, { label:'ประเภทสินค้า', key:'itemType' },
        { label:'จำนวน', num:true, render: r => fmtNum(r.qty) },
        { label:'ลูกค้า', num:true, render: r => fmtNum(r.customers) },
        { label:'ยอดขาย', num:true, render: r => fmtCur(r.total) },
        { label:'GP', num:true, render: r => fmtCur(r.profit) },
        { label:'GP %', num:true, render: r => r.gpPercent.toFixed(1)+'%' },
      ], 20)}
    </div>`;
  makeChart('chProdTop', { type:'bar', data:{ labels:top10.map(r=>r.code), datasets:[{data:top10.map(r=>r.total), backgroundColor:'#003366'}]}, options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>fmtCur(c.parsed.x)}}},scales:{x:{ticks:{callback:v=>fmtCurK(v)}}}}});
  makeChart('chProdGroup', { type:'doughnut', data:{ labels:byGroup.slice(0,10).map(r=>r.name), datasets:[{data:byGroup.slice(0,10).map(r=>r.total), backgroundColor:['#003366','#0B5EA8','#78A6D6','#C9A961','#1D9E75','#D89900','#D85A30','#7F77DD','#6B7280','#A0AEC0'], borderWidth:2, borderColor:'#fff'}]}, options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom',labels:{boxWidth:10,font:{size:10}}},tooltip:{callbacks:{label:c=>c.label+': '+fmtCur(c.parsed)}}}}});
  makeChart('chProdQty', { type:'bar', data:{ labels:top10.map(r=>r.code), datasets:[{data:top10.map(r=>r.qty), backgroundColor:'#1D9E75'}]}, options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{ticks:{callback:v=>fmtNum(v)}}}}});
  makeChart('chProdGpPct', { type:'bar', data:{ labels:top10.map(r=>r.code), datasets:[{data:top10.map(r=>r.gpPercent), backgroundColor:'#C9A961'}]}, options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>c.parsed.y.toFixed(1)+'%'}}},scales:{y:{ticks:{callback:v=>v+'%'}}}}});
};

/* ---- Sales by Salesperson ---- */
PAGES['sales-salesperson'] = () => {
  let rows = applySalesDataFilters(STATE.data.salesByProduct || [], 'Doc Date');
  rows = applySearchFilter(rows, ['Sales Employee Name','Customer/Vendor Name','Item/Service Description']);
  const grouped = contributionRows(groupRows(rows, salespersonOf,
    (name) => ({ name, total:0, profit:0, qty:0, bills:new Set(), customers:new Set(), products:new Set() }),
    (o,r) => { o.total += salesAmountOf(r); o.profit += salesGpOf(r); o.qty += salesQtyOf(r); o.bills.add(salesDocNoOf(r)); o.customers.add(customerCodeOf(r)); o.products.add(itemCodeOf(r)); }
  ).map(o => ({...o, bills:o.bills.size, customers:o.customers.size, products:o.products.size, avgBill:o.bills.size ? o.total/o.bills.size : 0, gpPercent:o.total ? o.profit/o.total*100 : 0})).sort((a,b)=>b.total-a.total));
  const top = grouped[0];
  $('main').innerHTML = `
    ${header('Sales by Salesperson', 'วิเคราะห์ผลงานพนักงานขายแบบครบมุมมอง')}
    ${filterBar({source:'salesByProduct', salesperson:false, productGroup:false, search:true})}
    <div class="kpi-grid">
      ${kpiCard('พนักงานขาย', fmtNum(grouped.length) + ' คน', '', 'neutral')}
      ${kpiCard('ยอดขายรวม', fmtCurK(sum(grouped,'total')), '', 'up')}
      ${kpiCard('GP รวม', fmtCurK(sum(grouped,'profit')), (sum(grouped,'total') ? (sum(grouped,'profit')/sum(grouped,'total')*100).toFixed(1)+'%' : '-'), 'neutral')}
      ${kpiCard('Top Salesperson', top?.name || '-', top ? fmtCurK(top.total) : '', 'up')}
    </div>
    <div class="grid-2">
      <div class="card"><div class="card-title">Sales vs GP by Salesperson</div><div class="chart-wrap"><canvas id="chSPCompare"></canvas></div></div>
      <div class="card"><div class="card-title">Contribution by Salesperson</div><div class="chart-wrap"><canvas id="chSPContribution"></canvas></div></div>
    </div>
    <div class="grid-2">
      <div class="card"><div class="card-title">Customer Coverage</div><div class="chart-wrap"><canvas id="chSPCustomer"></canvas></div></div>
      <div class="card"><div class="card-title">Average Bill Value</div><div class="chart-wrap"><canvas id="chSPAvg"></canvas></div></div>
    </div>
    <div class="card">
      <div class="card-title">Salesperson Performance Table</div>
      ${tableRender(grouped, [
        { label:'พนักงาน', key:'name' },
        { label:'บิล', num:true, render:r=>fmtNum(r.bills) },
        { label:'ลูกค้า', num:true, render:r=>fmtNum(r.customers) },
        { label:'สินค้า', num:true, render:r=>fmtNum(r.products) },
        { label:'ยอดขาย', num:true, render:r=>fmtCur(r.total) },
        { label:'GP', num:true, render:r=>fmtCur(r.profit) },
        { label:'GP %', num:true, render:r=>r.gpPercent.toFixed(1)+'%' },
        { label:'เฉลี่ย/บิล', num:true, render:r=>fmtCur(r.avgBill) },
      ], 20)}
    </div>`;
  const topRows = grouped.slice(0,12);
  makeChart('chSPCompare', { type:'bar', data:{ labels:topRows.map(r=>r.name), datasets:[{label:'ยอดขาย', data:topRows.map(r=>r.total), backgroundColor:'#003366'}, {label:'GP', data:topRows.map(r=>r.profit), backgroundColor:'#1D9E75'}]}, options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'top'},tooltip:{callbacks:{label:c=>c.dataset.label+': '+fmtCur(c.parsed.y)}}},scales:{y:{ticks:{callback:v=>fmtCurK(v)}}}}});
  makeChart('chSPContribution', { type:'doughnut', data:{ labels:topRows.map(r=>r.name), datasets:[{data:topRows.map(r=>r.total), backgroundColor:['#003366','#0B5EA8','#78A6D6','#C9A961','#1D9E75','#D89900','#D85A30','#7F77DD','#6B7280','#A0AEC0','#2D3748','#B8C5D6'], borderColor:'#fff', borderWidth:2}]}, options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom',labels:{boxWidth:10,font:{size:10}}},tooltip:{callbacks:{label:c=>c.label+': '+fmtCur(c.parsed)}}}}});
  makeChart('chSPCustomer', { type:'bar', data:{ labels:topRows.map(r=>r.name), datasets:[{data:topRows.map(r=>r.customers), backgroundColor:'#C9A961'}]}, options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{y:{ticks:{callback:v=>fmtNum(v)}}}}});
  makeChart('chSPAvg', { type:'bar', data:{ labels:topRows.map(r=>r.name), datasets:[{data:topRows.map(r=>r.avgBill), backgroundColor:'#0B5EA8'}]}, options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>fmtCur(c.parsed.y)}}},scales:{y:{ticks:{callback:v=>fmtCurK(v)}}}}});
};

/* ---- Sales Trend ---- */
PAGES['sales-trend'] = () => {
  let summary = applyPeriodFilter(STATE.data.salesSummary || [], 'Posting Date');
  summary = applyBranchFilter(summary);
  let detail = applySalesDataFilters(STATE.data.salesByProduct || [], 'Doc Date');
  const monthlySales = {};
  summary.forEach(r => {
    const k = monthKeyOf(r, 'Posting Date'); if (!k) return;
    if (!monthlySales[k]) monthlySales[k] = { month:k, total:0, bills:0, customers:new Set() };
    monthlySales[k].total += valueOf(r, ['Document Total']);
    monthlySales[k].bills += 1;
    monthlySales[k].customers.add(customerCodeOf(r));
  });
  const monthlyDetail = {};
  detail.forEach(r => {
    const k = monthKeyOf(r, 'Doc Date'); if (!k) return;
    if (!monthlyDetail[k]) monthlyDetail[k] = { profit:0, qty:0 };
    monthlyDetail[k].profit += salesGpOf(r);
    monthlyDetail[k].qty += salesQtyOf(r);
  });
  const months = Object.keys({...monthlySales, ...monthlyDetail}).sort();
  const series = months.map(m => ({
    month:m, total: monthlySales[m]?.total || 0, bills: monthlySales[m]?.bills || 0,
    customers: monthlySales[m]?.customers?.size || 0, profit: monthlyDetail[m]?.profit || 0, qty: monthlyDetail[m]?.qty || 0,
  }));
  const byBranch = groupRows(summary, r => displayBranchOf(r) || 'ไม่ระบุ', (name)=>({name,total:0,bills:0}), (o,r)=>{o.total += valueOf(r,['Document Total']); o.bills += 1;}).sort((a,b)=>b.total-a.total);
  const totalRev = sum(series,'total');
  const latest = series[series.length-1], prev = series[series.length-2];
  const growth = latest && prev && prev.total ? (latest.total-prev.total)/prev.total*100 : null;
  $('main').innerHTML = `
    ${header('Sales Trend', 'แนวโน้มยอดขายและการเปรียบเทียบหลายมิติ')}
    ${filterBar({source:'salesSummary', salesperson:false, search:false})}
    <div class="kpi-grid">
      ${kpiCard('ยอดขายรวม', fmtCurK(totalRev), fmtNum(series.length)+' เดือน', totalRev>0?'up':'neutral')}
      ${kpiCard('GP รวม', fmtCurK(sum(series,'profit')), (totalRev ? (sum(series,'profit')/totalRev*100).toFixed(1)+'%' : '-'), 'neutral')}
      ${kpiCard('เฉลี่ย/เดือน', fmtCurK(series.length?totalRev/series.length:0), '', 'neutral')}
      ${kpiCard('MoM Growth', growth==null?'-':growth.toFixed(1)+'%', latest?shortMonthLabel(latest.month):'', growth==null?'neutral':growth>=0?'up':'down')}
    </div>
    <div class="grid-2">
      <div class="card"><div class="card-title">Sales & GP Trend</div><div class="chart-wrap"><canvas id="chTrendSalesGp"></canvas></div></div>
      <div class="card"><div class="card-title">Invoice Count & Avg Bill</div><div class="chart-wrap"><canvas id="chTrendBillAvg"></canvas></div></div>
    </div>
    <div class="grid-2">
      <div class="card"><div class="card-title">Branch Comparison</div><div class="chart-wrap"><canvas id="chTrendBranch"></canvas></div></div>
      <div class="card"><div class="card-title">Customer Count / Month</div><div class="chart-wrap"><canvas id="chTrendCustomer"></canvas></div></div>
    </div>
    <div class="card">
      <div class="card-title">Monthly Sales Trend Table</div>
      ${tableRender(series.slice().reverse(), [
        { label:'เดือน', render:r=>shortMonthLabel(r.month) },
        { label:'ยอดขาย', num:true, render:r=>fmtCur(r.total) },
        { label:'GP', num:true, render:r=>fmtCur(r.profit) },
        { label:'GP %', num:true, render:r=>r.total?(r.profit/r.total*100).toFixed(1)+'%':'-' },
        { label:'บิล', num:true, render:r=>fmtNum(r.bills) },
        { label:'เฉลี่ย/บิล', num:true, render:r=>fmtCur(r.bills?r.total/r.bills:0) },
        { label:'ลูกค้า', num:true, render:r=>fmtNum(r.customers) },
      ], 18)}
    </div>`;
  const labels = series.map(r=>shortMonthLabel(r.month));
  makeChart('chTrendSalesGp', { type:'line', data:{ labels, datasets:[{label:'ยอดขาย', data:series.map(r=>r.total), borderColor:'#003366', backgroundColor:'rgba(0,51,102,.08)', fill:true, tension:.3}, {label:'GP', data:series.map(r=>r.profit), borderColor:'#1D9E75', backgroundColor:'rgba(29,158,117,.08)', fill:true, tension:.3}]}, options:{responsive:true,maintainAspectRatio:false,plugins:{tooltip:{callbacks:{label:c=>c.dataset.label+': '+fmtCur(c.parsed.y)}}},scales:{y:{ticks:{callback:v=>fmtCurK(v)}}}}});
  makeChart('chTrendBillAvg', { type:'bar', data:{ labels, datasets:[{label:'จำนวนบิล', data:series.map(r=>r.bills), backgroundColor:'#78A6D6'}, {label:'เฉลี่ย/บิล', data:series.map(r=>r.bills?r.total/r.bills:0), backgroundColor:'#C9A961', yAxisID:'y1'}]}, options:{responsive:true,maintainAspectRatio:false,plugins:{tooltip:{callbacks:{label:c=>c.dataset.label+': '+(c.dataset.yAxisID==='y1'?fmtCur(c.parsed.y):fmtNum(c.parsed.y))}}},scales:{y:{position:'left'}, y1:{position:'right', grid:{drawOnChartArea:false}, ticks:{callback:v=>fmtCurK(v)}}}}});
  makeChart('chTrendBranch', { type:'bar', data:{ labels:byBranch.map(r=>r.name), datasets:[{data:byBranch.map(r=>r.total), backgroundColor:'#003366'}]}, options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>fmtCur(c.parsed.x)}}},scales:{x:{ticks:{callback:v=>fmtCurK(v)}}}}});
  makeChart('chTrendCustomer', { type:'line', data:{ labels, datasets:[{label:'ลูกค้า', data:series.map(r=>r.customers), borderColor:'#C9A961', backgroundColor:'rgba(201,169,97,.12)', fill:true, tension:.3}]}, options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{y:{ticks:{callback:v=>fmtNum(v)}}}}});
};

/* ---- AR Aging ---- */
PAGES['ar-aging'] = () => {
  let rows = applyPeriodFilter(STATE.data.arAging || [], 'Posting Date');
  rows = applyBranchFilter(rows);
  rows = applySalespersonFilter(rows);
  rows = applySearchFilter(rows, ['Customer/Vendor Name','Customer/Vendor Code','Document Number']);

  const buckets = { 'Not Due':{val:0,count:0}, '1-30':{val:0,count:0}, '31-60':{val:0,count:0}, '61-90':{val:0,count:0}, '90+':{val:0,count:0} };
  rows.forEach(r => {
    const bal = toNum(r.Balance);
    const od = toNum(r.OverdueDays);
    let key = od <= 0 ? 'Not Due' : od <= 30 ? '1-30' : od <= 60 ? '31-60' : od <= 90 ? '61-90' : '90+';
    buckets[key].val += bal; buckets[key].count += 1;
  });

  const totalBalance = sum(rows, 'Balance');
  const totalDocValue = sum(rows, 'Document Total');
  const totalPaid = sum(rows, 'Paid to Date');
  const overdue = rows.filter(r => (toNum(r.OverdueDays)) > 0).sort((a,b) => (toNum(b.OverdueDays)) - (toNum(a.OverdueDays)));
  const overdueBalance = sum(overdue, 'Balance');

  $('main').innerHTML = `
    ${header('AR Aging Report', 'รายงานลูกหนี้คงค้าง')}
    ${filterBar({source:'arAging', salesperson:true, search:true})}

    <div class="kpi-grid">
      ${kpiCard('ยอดคงค้างทั้งหมด', fmtCurK(totalBalance), fmtNum(rows.length) + ' บิล', totalBalance>0?'down':'neutral')}
      ${kpiCard('เกินกำหนด ⚠', fmtCurK(overdueBalance), fmtNum(overdue.length) + ' บิล', overdue.length>0?'down':'up')}
      ${kpiCard('มูลค่ารวม (Invoice)', fmtCurK(totalDocValue), '', 'neutral')}
      
    </div>

    <div class="bucket-grid">
      <div class="bucket b1"><div class="bucket-label">ยังไม่ครบกำหนด</div><div class="bucket-val">${fmtCurK(buckets['Not Due'].val)}</div><div class="bucket-count">${buckets['Not Due'].count} บิล</div></div>
      <div class="bucket b2"><div class="bucket-label">1-30 วัน</div><div class="bucket-val">${fmtCurK(buckets['1-30'].val)}</div><div class="bucket-count">${buckets['1-30'].count} บิล</div></div>
      <div class="bucket b3"><div class="bucket-label">31-60 วัน</div><div class="bucket-val">${fmtCurK(buckets['31-60'].val)}</div><div class="bucket-count">${buckets['31-60'].count} บิล</div></div>
      <div class="bucket b4"><div class="bucket-label">61-90 วัน</div><div class="bucket-val">${fmtCurK(buckets['61-90'].val)}</div><div class="bucket-count">${buckets['61-90'].count} บิล</div></div>
      <div class="bucket b5"><div class="bucket-label">เกิน 90 วัน ⚠</div><div class="bucket-val">${fmtCurK(buckets['90+'].val)}</div><div class="bucket-count">${buckets['90+'].count} บิล</div></div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title">สัดส่วนตามช่วงอายุหนี้</div>
        <div class="chart-wrap"><canvas id="chArAging"></canvas></div>
      </div>
      <div class="card">
        <div class="card-title">Top 10 ลูกหนี้คงค้าง</div>
        <div class="chart-wrap"><canvas id="chArTop"></canvas></div>
      </div>
    </div>

    <div class="card">
      <div class="card-title">ลูกหนี้ที่เกินกำหนด <span class="card-sub">${overdue.length} รายการ · รวม ${fmtCurK(overdueBalance)}</span></div>
      ${tableRender(overdue, [
        { label:'รหัส', key:'Customer/Vendor Code' },
        { label:'ลูกค้า', key:'Customer/Vendor Name' },
        { label:'เลขที่บิล', key:'Document Number' },
        { label:'ครบกำหนด', render: r => fmtDate(r['Due Date']) },
        { label:'มูลค่าบิล', num:true, render: r => fmtCur(r['Document Total']) },
        { label:'คงค้าง', num:true, render: r => `<b>${fmtCur(r.Balance)}</b>` },
        { label:'เกิน (วัน)', num:true, render: r => `<span class="txt-red">${fmtNum(r.OverdueDays)}</span>` },
        { label:'ช่วง', ctr:true, render: r => {
          const od = toNum(r.OverdueDays);
          if (od > 90) return '<span class="badge bad">90+</span>';
          if (od > 60) return '<span class="badge bad">61-90</span>';
          if (od > 30) return '<span class="badge mid">31-60</span>';
          return '<span class="badge warn">1-30</span>';
        }},
      ])}
    </div>`;

  // Aging distribution chart
  makeChart('chArAging', {
    type: 'doughnut',
    data: {
      labels: ['ยังไม่ครบกำหนด', '1-30 วัน', '31-60 วัน', '61-90 วัน', 'เกิน 90 วัน'],
      datasets: [{ data: [buckets['Not Due'].val, buckets['1-30'].val, buckets['31-60'].val, buckets['61-90'].val, buckets['90+'].val],
        backgroundColor: ['#1D9E75','#EF9F27','#D85A30','#E24B4A','#791F1F'], borderWidth:2, borderColor:'#fff' }]
    },
    options: { responsive:true, maintainAspectRatio:false,
      plugins: { legend:{position:'bottom',labels:{boxWidth:10,font:{size:11}}},
        tooltip: { callbacks: { label: c => c.label + ': ' + fmtCur(c.parsed) } } }
    }
  });

  // Top 10 debtors
  const byCustomer = Object.entries(groupBy(rows, r => r['Customer/Vendor Code']))
    .map(([code, rs]) => ({ code, name: rs[0]['Customer/Vendor Name'], val: sum(rs,'Balance') }))
    .filter(x => x.val > 0)
    .sort((a,b) => b.val - a.val)
    .slice(0, 10);
  makeChart('chArTop', {
    type: 'bar',
    data: {
      labels: byCustomer.map(r => r.name.length>28 ? r.name.slice(0,28)+'...' : r.name),
      datasets: [{ data: byCustomer.map(r => r.val), backgroundColor: '#C94040' }]
    },
    options: { indexAxis:'y', responsive:true, maintainAspectRatio:false,
      plugins:{legend:{display:false}, tooltip:{callbacks:{label:c=>fmtCur(c.parsed.x)}}},
      scales:{x:{ticks:{callback:v=>fmtCurK(v)}}} }
  });
};

/* ---- AP Aging ---- */
PAGES['ap-aging'] = () => {
  let rows = applyPeriodFilter(STATE.data.apAging || [], 'Posting Date');
  rows = applyBranchFilter(rows);
  rows = applySearchFilter(rows, ['Customer/Vendor Name','Customer/Vendor Code','Document Number']);

  const buckets = { 'Not Due':{val:0,count:0}, '1-30':{val:0,count:0}, '31-60':{val:0,count:0}, '61-90':{val:0,count:0}, '90+':{val:0,count:0} };
  rows.forEach(r => {
    const bal = toNum(r.Balance);
    const od = toNum(r.OverdueDays);
    let key = od <= 0 ? 'Not Due' : od <= 30 ? '1-30' : od <= 60 ? '31-60' : od <= 90 ? '61-90' : '90+';
    buckets[key].val += bal; buckets[key].count += 1;
  });

  const totalBalance = sum(rows, 'Balance');
  const totalDocValue = sum(rows, 'Document Total');
  const totalPaid = sum(rows, 'Paid to Date');
  const overdue = rows.filter(r => (toNum(r.OverdueDays)) > 0).sort((a,b) => (toNum(b.OverdueDays)) - (toNum(a.OverdueDays)));
  const overdueBalance = sum(overdue, 'Balance');

  $('main').innerHTML = `
    ${header('AP Aging Report', 'รายงานเจ้าหนี้คงค้าง')}
    ${filterBar({source:'apAging', salesperson:false, search:true})}

    <div class="kpi-grid">
      ${kpiCard('ยอดคงค้างทั้งหมด', fmtCurK(totalBalance), fmtNum(rows.length) + ' บิล', totalBalance>0?'down':'neutral')}
      ${kpiCard('เกินกำหนด ⚠', fmtCurK(overdueBalance), fmtNum(overdue.length) + ' บิล', overdue.length>0?'down':'up')}
      ${kpiCard('มูลค่ารวม (Invoice)', fmtCurK(totalDocValue), '', 'neutral')}
    </div>

    <div class="bucket-grid">
      <div class="bucket b1"><div class="bucket-label">ยังไม่ครบกำหนด</div><div class="bucket-val">${fmtCurK(buckets['Not Due'].val)}</div><div class="bucket-count">${buckets['Not Due'].count} บิล</div></div>
      <div class="bucket b2"><div class="bucket-label">1-30 วัน</div><div class="bucket-val">${fmtCurK(buckets['1-30'].val)}</div><div class="bucket-count">${buckets['1-30'].count} บิล</div></div>
      <div class="bucket b3"><div class="bucket-label">31-60 วัน</div><div class="bucket-val">${fmtCurK(buckets['31-60'].val)}</div><div class="bucket-count">${buckets['31-60'].count} บิล</div></div>
      <div class="bucket b4"><div class="bucket-label">61-90 วัน</div><div class="bucket-val">${fmtCurK(buckets['61-90'].val)}</div><div class="bucket-count">${buckets['61-90'].count} บิล</div></div>
      <div class="bucket b5"><div class="bucket-label">เกิน 90 วัน ⚠</div><div class="bucket-val">${fmtCurK(buckets['90+'].val)}</div><div class="bucket-count">${buckets['90+'].count} บิล</div></div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title">สัดส่วนตามช่วงอายุหนี้</div>
        <div class="chart-wrap"><canvas id="chApAging"></canvas></div>
      </div>
      <div class="card">
        <div class="card-title">Top 10 เจ้าหนี้คงค้าง</div>
        <div class="chart-wrap"><canvas id="chApTop"></canvas></div>
      </div>
    </div>

    <div class="card">
      <div class="card-title">รายการเจ้าหนี้ <span class="card-sub">${rows.length} รายการ · รวม ${fmtCurK(totalBalance)}</span></div>
      ${tableRender(rows.sort((a,b)=>(toNum(b.OverdueDays))-(toNum(a.OverdueDays))), [
        { label:'รหัส', key:'Customer/Vendor Code' },
        { label:'เจ้าหนี้', key:'Customer/Vendor Name' },
        { label:'เลขที่บิล', key:'Document Number' },
        { label:'ครบกำหนด', render: r => fmtDate(r['Due Date']) },
        { label:'มูลค่าบิล', num:true, render: r => fmtCur(r['Document Total']) },
        { label:'คงค้าง', num:true, render: r => `<b>${fmtCur(r.Balance)}</b>` },
        { label:'เกิน (วัน)', num:true, render: r => {
          const od = toNum(r.OverdueDays);
          return od > 0 ? `<span class="txt-red">${fmtNum(od)}</span>` : `<span class="txt-green">ยังไม่ครบ</span>`;
        }},
      ])}
    </div>`;

  makeChart('chApAging', {
    type: 'doughnut',
    data: {
      labels: ['ยังไม่ครบกำหนด', '1-30 วัน', '31-60 วัน', '61-90 วัน', 'เกิน 90 วัน'],
      datasets: [{ data: [buckets['Not Due'].val, buckets['1-30'].val, buckets['31-60'].val, buckets['61-90'].val, buckets['90+'].val],
        backgroundColor: ['#1D9E75','#EF9F27','#D85A30','#E24B4A','#791F1F'], borderWidth:2, borderColor:'#fff' }]
    },
    options: { responsive:true, maintainAspectRatio:false,
      plugins: { legend:{position:'bottom',labels:{boxWidth:10,font:{size:11}}},
        tooltip: { callbacks: { label: c => c.label + ': ' + fmtCur(c.parsed) } } }
    }
  });

  const byVendor = Object.entries(groupBy(rows, r => r['Customer/Vendor Code']))
    .map(([code, rs]) => ({ code, name: rs[0]['Customer/Vendor Name'], val: sum(rs,'Balance') }))
    .filter(x => x.val > 0)
    .sort((a,b) => b.val - a.val)
    .slice(0, 10);
  makeChart('chApTop', {
    type: 'bar',
    data: {
      labels: byVendor.map(r => r.name.length>28 ? r.name.slice(0,28)+'...' : r.name),
      datasets: [{ data: byVendor.map(r => r.val), backgroundColor: '#2E5C8A' }]
    },
    options: { indexAxis:'y', responsive:true, maintainAspectRatio:false,
      plugins:{legend:{display:false}, tooltip:{callbacks:{label:c=>fmtCur(c.parsed.x)}}},
      scales:{x:{ticks:{callback:v=>fmtCurK(v)}}} }
  });
};

/* ---- Collection ---- */
PAGES['collection'] = () => {
  let rows = applyPeriodFilter(STATE.data.collection||[], 'Doc Date');
  rows = applyBranchFilter(rows);
  rows = applySearchFilter(rows, ['Customer/Vendor Name','Customer/Vendor Code']);
  const total = sum(rows, 'Document Total');
  const byMethod = groupBy(rows, r => r.PaymentMethod || 'Other');
  const methods = Object.entries(byMethod).map(([m, rs]) => ({ name: m, val: sum(rs,'Document Total'), count: rs.length }));
  $('main').innerHTML = `
    ${header('Collection Summary', 'สรุปเงินรับเข้า')}
    ${filterBar({source:'collection', salesperson:false, search:true})}
    <div class="kpi-grid">
      ${kpiCard('รับเงินรวม', fmtCurK(total), '', 'up')}
      ${kpiCard('จำนวนรายการ', fmtNum(rows.length), '', 'neutral')}
      ${methods.slice(0,2).map(m => kpiCard(m.name, fmtCurK(m.val), fmtNum(m.count)+' รายการ', 'neutral')).join('')}
    </div>
    <div class="card"><div class="card-title">สัดส่วนวิธีการชำระ</div><div class="chart-wrap-sm"><canvas id="chColl"></canvas></div></div>
    <div class="card">
      <div class="card-title">รายการรับเงิน</div>
      ${tableRender(rows.sort((a,b)=>parseExcelDate(b['Doc Date'])-parseExcelDate(a['Doc Date'])), [
        { label:'วันที่', render: r => fmtDate(r['Doc Date']) },
        { label:'เลขที่', key:'Document Number' },
        { label:'ลูกค้า', key:'Customer/Vendor Name' },
        { label:'วิธีการ', ctr:true, render: r => `<span class="badge info">${r.PaymentMethod||'-'}</span>` },
        { label:'ยอด', num:true, render: r => fmtCur(r['Document Total']) },
      ])}
    </div>`;
  makeChart('chColl', { type:'doughnut', data:{ labels: methods.map(m=>m.name), datasets:[{ data: methods.map(m=>m.val), backgroundColor: ['#185FA5','#1D9E75','#EF9F27','#7F77DD','#888780'], borderWidth:2, borderColor:'#fff' }]}, options:{ responsive:true, maintainAspectRatio:false, plugins:{legend:{position:'right',labels:{boxWidth:10,font:{size:11}}}, tooltip:{callbacks:{label:c=>c.label+': '+fmtCur(c.parsed)}}} }});
};

/* ---- Payment ---- */
PAGES['payment'] = () => {
  let rows = applyPeriodFilter(STATE.data.payment||[], 'Posting Date');
  rows = applyBranchFilter(rows);
  rows = applySearchFilter(rows, ['Customer/Vendor Name','Customer/Vendor Code']);
  $('main').innerHTML = `
    ${header('Payment Summary', 'สรุปการจ่ายเงินออก')}
    ${filterBar({source:'payment', salesperson:false, search:true})}
    <div class="kpi-grid">
      ${kpiCard('จ่ายรวม', fmtCurK(sum(rows,'Document Total')), fmtNum(rows.length)+' รายการ', 'down')}
      ${kpiCard('เงินสด', fmtCurK(sum(rows,'Cash Amount')), '', 'neutral')}
      ${kpiCard('โอน', fmtCurK(sum(rows,'Transfer Amount')), '', 'neutral')}
      ${kpiCard('เช็ค', fmtCurK(sum(rows,'Check Amount')), '', 'neutral')}
    </div>
    <div class="card">
      <div class="card-title">รายการจ่ายเงิน</div>
      ${tableRender(rows.sort((a,b)=>parseExcelDate(b['Posting Date'])-parseExcelDate(a['Posting Date'])), [
        { label:'วันที่', render: r => fmtDate(r['Posting Date']) },
        { label:'เลขที่', key:'Document Number' },
        { label:'เจ้าหนี้', key:'Customer/Vendor Name' },
        { label:'เงินสด', num:true, render: r => r['Cash Amount']?fmtCur(r['Cash Amount']):'-' },
        { label:'โอน', num:true, render: r => r['Transfer Amount']?fmtCur(r['Transfer Amount']):'-' },
        { label:'เช็ค', num:true, render: r => r['Check Amount']?fmtCur(r['Check Amount']):'-' },
        { label:'รวม', num:true, render: r => fmtCur(r['Document Total']) },
      ])}
    </div>`;
};

/* ---- Stock Summary ---- */
PAGES['stock-summary'] = () => {
  let rows = STATE.data.stockSummary || [];
  rows = applyWarehouseFilter(rows);
  rows = applyProductGroupFilter(rows);
  rows = applySearchFilter(rows, ['Item No.','Item Description','Group Name','Warehouse Name']);
  $('main').innerHTML = `
    ${header('Stock Summary', 'สรุปสินค้าคงคลัง')}
    ${filterBar({period:false, branch:false, warehouse:true, source:'stockSummary', salesperson:false, search:true})}
    <div class="kpi-grid">
      ${kpiCard('SKU', fmtNum(uniq(rows.map(r=>r['Item No.'])).length), '', 'neutral')}
      ${kpiCard('จำนวนรวม', fmtNum(sum(rows,'In Stock')), '', 'neutral')}
      ${kpiCard('มูลค่ารวม', fmtCurK(sum(rows,'Inventory Value')), '', 'neutral')}
      ${kpiCard('คลัง', fmtNum(uniq(rows.map(r=>r['Warehouse Code'])).length), '', 'neutral')}
    </div>
    <div class="card">
      <div class="card-title">รายการสต็อก <span class="card-sub">${fmtNum(rows.length)} รายการ</span></div>
      ${tableRender(rows.sort((a,b) => (toNum(b['Inventory Value']))-(toNum(a['Inventory Value']))), [
        { label:'รหัส', key:'Item No.' }, { label:'ชื่อสินค้า', key:'Item Description' },
        { label:'คลัง', key:'Warehouse Code' },
        { label:'คงเหลือ', num:true, render: r => fmtNum(r['In Stock']) },
        { label:'Available', num:true, render: r => fmtNum(r['Available']) },
        { label:'ต้นทุน', num:true, render: r => fmtCur(r['Item Cost']) },
        { label:'มูลค่า', num:true, render: r => fmtCur(r['Inventory Value']) },
      ])}
    </div>`;
};

/* ---- Inventory Value ---- */
PAGES['inv-value'] = () => {
  let rows = STATE.data.stockSummary || [];
  rows = applyWarehouseFilter(rows);
  rows = applyProductGroupFilter(rows);
  const byGroup = Object.entries(groupBy(rows, r => getField(r, ['Group Name','ProductGroup','Product Group','Group Product','Item Group','กลุ่มสินค้า'], 'อื่นๆ'))).map(([g,rs]) => ({ name:g, val: sum(rs,'Inventory Value'), count: uniq(rs.map(r=>r['Item No.'])).length })).sort((a,b)=>b.val-a.val);
  const byWh = Object.entries(groupBy(rows, r => r['Warehouse Code'])).map(([w,rs]) => ({ name:w, val: sum(rs,'Inventory Value') })).sort((a,b)=>b.val-a.val);
  const totalValue = sum(rows, 'Inventory Value');
  $('main').innerHTML = `
    ${header('Inventory Value', 'มูลค่าสินค้าคงคลัง')}
    ${filterBar({period:false, branch:false, warehouse:true, productGroup:true, source:'stockSummary', salesperson:false, search:false})}
    <div class="kpi-grid">
      ${kpiCard('มูลค่ารวม', fmtCurK(totalValue), '', 'neutral')}
      ${kpiCard('กลุ่มสินค้า', fmtNum(byGroup.length), '', 'neutral')}
      ${kpiCard('คลัง', fmtNum(byWh.length), '', 'neutral')}
      ${kpiCard('Top Group', byGroup[0]?.name||'-', byGroup[0]?fmtCurK(byGroup[0].val):'', 'neutral')}
    </div>
    <div class="grid-2">
      <div class="card"><div class="card-title">ตามกลุ่มสินค้า</div><div class="chart-wrap"><canvas id="chInvGroup"></canvas></div></div>
      <div class="card"><div class="card-title">ตามคลัง</div><div class="chart-wrap"><canvas id="chInvWh"></canvas></div></div>
    </div>
    <div class="card">
      <div class="card-title">ตารางสรุป</div>
      <table class="tbl"><thead><tr><th>กลุ่ม</th><th class="num">SKU</th><th class="num">มูลค่า</th><th class="num">%</th></tr></thead>
      <tbody>${byGroup.map(r => `<tr><td>${r.name}</td><td class="num">${fmtNum(r.count)}</td><td class="num">${fmtCur(r.val)}</td><td class="num">${totalValue?(r.val/totalValue*100).toFixed(1):'0'}%</td></tr>`).join('')}</tbody></table>
    </div>`;
  makeChart('chInvGroup', { type:'bar', data:{ labels: byGroup.map(r=>r.name), datasets:[{ data: byGroup.map(r=>r.val), backgroundColor: '#1D9E75' }]}, options:{ indexAxis:'y', responsive:true, maintainAspectRatio:false, plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>fmtCur(c.parsed.x)}}}, scales:{x:{ticks:{callback:v=>fmtCurK(v)}}} }});
  makeChart('chInvWh', { type:'doughnut', data:{ labels: byWh.slice(0,10).map(r=>r.name), datasets:[{ data: byWh.slice(0,10).map(r=>r.val), backgroundColor: ['#185FA5','#1D9E75','#EF9F27','#D85A30','#7F77DD','#888780','#D4537E','#E24B4A','#97C459','#378ADD'], borderWidth:2, borderColor:'#fff' }]}, options:{ responsive:true, maintainAspectRatio:false, plugins:{legend:{position:'right',labels:{boxWidth:10,font:{size:10}}}, tooltip:{callbacks:{label:c=>c.label+': '+fmtCur(c.parsed)}}} }});
};

/* ---- Low Stock ---- */
PAGES['low-stock'] = () => {
  let rows = STATE.data.lowStock || [];
  rows = applyWarehouseFilter(rows);
  rows = applySearchFilter(rows, ['Item No.','Item Description','Warehouse Code']);
  const critical = rows.filter(r => (Number(r['In Stock'])||0) <= 0).length;
  const warning = rows.filter(r => {
    const s = Number(r['In Stock'])||0;
    const m = Number(r['Minimum Inventory Level'])||0;
    return s > 0 && s <= m;
  }).length;
  const totalShortage = sum(rows, 'ShortageQty');
  $('main').innerHTML = `
    ${header('Low Stock Alert', 'แจ้งเตือนสินค้าต่ำกว่า Min Level')}
    ${filterBar({period:false, branch:false, warehouse:true, source:'lowStock', salesperson:false, search:true})}
    <div class="kpi-grid">
      ${kpiCard('รายการแจ้งเตือน', fmtNum(rows.length), 'รวมทั้งหมด', 'down')}
      ${kpiCard('หมดสต็อก (= 0)', fmtNum(critical), 'Critical', critical>0?'down':'up')}
      ${kpiCard('ใกล้หมด (< Min)', fmtNum(warning), 'Warning', warning>0?'down':'up')}
      ${kpiCard('รวมที่ต้องเติม', fmtNum(totalShortage) + ' หน่วย', '', 'neutral')}
    </div>
    <div class="card">
      <div class="card-title">รายการแจ้งเตือน <span class="card-sub">${fmtNum(rows.length)} รายการ</span></div>
      ${tableRender(rows.sort((a,b)=>(Number(b.ShortageQty)||0)-(Number(a.ShortageQty)||0)), [
        { label:'รหัส', key:'Item No.' }, { label:'ชื่อสินค้า', key:'Item Description' },
        { label:'คลัง', key:'Warehouse Code' },
        { label:'คงเหลือ', num:true, render: r => { const v=Number(r['In Stock'])||0; return `<span class="${v<=0?'txt-red':'txt-amber'}">${fmtNum(v)}</span>`; }},
        { label:'Min', num:true, render: r => fmtNum(r['Minimum Inventory Level']) },
        { label:'ขาด', num:true, render: r => `<span class="txt-red">${fmtNum(r.ShortageQty)}</span>` },
        { label:'สถานะ', ctr:true, render: r => (Number(r['In Stock'])||0)<=0 ? '<span class="badge bad">Critical</span>' : '<span class="badge warn">Warning</span>' },
      ])}
    </div>`;
};

/* ---- Stock Movement ---- */
PAGES['stock-movement'] = () => {
  let rows = applyPeriodFilter(STATE.data.stockMovement||[], 'Doc Date');
  rows = applyWarehouseFilter(rows);
  rows = applyTransTypeFilter(rows);
  rows = applySearchFilter(rows, ['Item No.','Item Description','TransType Name','Warehouse Code']);

  // Summary by TransType - include both quantity and value
  const byType = Object.entries(groupBy(rows, r => r['TransType Name']||'-'))
    .map(([t,rs]) => ({
      name: t,
      count: rs.length,
      inQty: sum(rs,'Receipt Quantity'),
      outQty: sum(rs,'Issue Quantity'),
      inValue: sum(rs,'InValue'),
      outValue: sum(rs,'OutValue'),
    }))
    .sort((a,b) => b.count - a.count);

  $('main').innerHTML = `
    ${header('Stock Movement', 'การเคลื่อนไหวสินค้า (เข้า-ออก)')}
    ${filterBar({branch:false, warehouse:true, transType:true, source:'stockMovement', salesperson:false, search:true})}

    <div class="kpi-grid">
      ${kpiCard('รับเข้า (จำนวน)', fmtNum(sum(rows,'Receipt Quantity')), fmtCurK(sum(rows,'InValue')), 'up')}
      ${kpiCard('จ่ายออก (จำนวน)', fmtNum(sum(rows,'Issue Quantity')), fmtCurK(sum(rows,'OutValue')), 'down')}
      ${kpiCard('ธุรกรรมทั้งหมด', fmtNum(rows.length), '', 'neutral')}
      ${kpiCard('ประเภท', fmtNum(byType.length), '', 'neutral')}
    </div>

    <div class="card">
      <div class="card-title">สรุปตามประเภทเอกสาร <span class="card-sub">${fmtNum(byType.length)} ประเภท</span></div>
      <table class="tbl">
        <thead><tr>
          <th>ประเภทเอกสาร</th>
          <th class="num">จำนวนครั้ง</th>
          <th class="num">รับเข้า (หน่วย)</th>
          <th class="num">มูลค่ารับเข้า</th>
          <th class="num">จ่ายออก (หน่วย)</th>
          <th class="num">มูลค่าจ่ายออก</th>
        </tr></thead>
        <tbody>${byType.map(r => `<tr>
          <td>${r.name}</td>
          <td class="num">${fmtNum(r.count)}</td>
          <td class="num txt-green">${r.inQty > 0 ? '+' + fmtNum(r.inQty) : '-'}</td>
          <td class="num">${r.inValue > 0 ? fmtCur(r.inValue) : '-'}</td>
          <td class="num txt-red">${r.outQty > 0 ? '-' + fmtNum(r.outQty) : '-'}</td>
          <td class="num">${r.outValue > 0 ? fmtCur(r.outValue) : '-'}</td>
        </tr>`).join('')}</tbody>
      </table>
    </div>

    <div class="card">
      <div class="card-title">รายการเคลื่อนไหว <span class="card-sub">${fmtNum(rows.length)} รายการ</span></div>
      ${tableRender(rows.sort((a,b)=>parseExcelDate(b['Doc Date'])-parseExcelDate(a['Doc Date'])), [
        { label:'วันที่', render: r => fmtDate(r['Doc Date']) },
        { label:'ประเภท', key:'TransType Name' },
        { label:'สินค้า', key:'Item Description' },
        { label:'คลัง', key:'Warehouse Code' },
        { label:'เข้า', num:true, render: r => { const v=Number(r['Receipt Quantity'])||0; return v?`<span class="txt-green">+${fmtNum(v)}</span>`:'-'; }},
        { label:'ออก', num:true, render: r => { const v=Number(r['Issue Quantity'])||0; return v?`<span class="txt-red">-${fmtNum(v)}</span>`:'-'; }},
        { label:'มูลค่า', num:true, render: r => {
          const inV = Number(r.InValue)||0;
          const outV = Number(r.OutValue)||0;
          return (inV + outV) > 0 ? fmtCur(inV + outV) : '-';
        }},
      ])}
    </div>`;
};

/* ---- Pending SO ---- */
PAGES['pending'] = () => {
  let rows = applyPeriodFilter(STATE.data.pendingSO||[], 'Doc Date');
  rows = applyBranchFilter(rows);
  rows = applySearchFilter(rows, ['Customer/Vendor Name','Document Number','Item No.','Item/Service Description']);
  const overdue = rows.filter(r => (toNum(r.DelayDays)) > 0);
  const thisWeek = rows.filter(r => { const d=toNum(r.DelayDays); return d<=0 && d>=-7; });
  const normal = rows.length - overdue.length - thisWeek.length;
  $('main').innerHTML = `
    ${header('Pending Process', 'SO ที่ค้างส่ง')}
    ${filterBar({source:'pendingSO', salesperson:false, search:true})}
    <div class="kpi-grid">
      ${kpiCard('SO ค้างทั้งหมด', fmtNum(rows.length), fmtCurK(sum(rows,'Row Total')), 'neutral')}
      ${kpiCard('เกินกำหนด ⚠', fmtNum(overdue.length), fmtCurK(sum(overdue,'Row Total')), overdue.length?'down':'up')}
      ${kpiCard('ครบกำหนดใน 7 วัน', fmtNum(thisWeek.length), fmtCurK(sum(thisWeek,'Row Total')), thisWeek.length?'neutral':'up')}
      ${kpiCard('ปกติ', fmtNum(normal), '', 'up')}
    </div>
    <div class="card">
      <div class="card-title">รายการ SO ค้างส่ง <span class="card-sub">${fmtNum(rows.length)} รายการ · มูลค่ารวม ${fmtCurK(sum(rows,'Row Total'))}</span></div>
      ${tableRender(rows.sort((a,b)=>(toNum(b.DelayDays))-(toNum(a.DelayDays))), [
        { label:'เลขที่', key:'Document Number' },
        { label:'วันที่', render: r => fmtDate(r['Doc Date']) },
        { label:'กำหนดส่ง', render: r => fmtDate(r['Due Date']) },
        { label:'ลูกค้า', key:'Customer/Vendor Name' },
        { label:'สินค้า', key:'Item No.' },
        { label:'สั่ง', num:true, render: r => fmtNum(r.OrderQty) },
        { label:'ค้าง', num:true, render: r => fmtNum(r.RemainQty) },
        { label:'มูลค่า', num:true, render: r => fmtCur(r['Row Total']) },
        { label:'สถานะ', ctr:true, render: r => {
          const d = toNum(r.DelayDays);
          if (d > 30) return `<span class="badge bad">เกิน ${fmtNum(d)} วัน</span>`;
          if (d > 0) return `<span class="badge mid">เกิน ${fmtNum(d)} วัน</span>`;
          if (d >= -7) return `<span class="badge warn">อีก ${fmtNum(-d)} วัน</span>`;
          return `<span class="badge ok">ปกติ</span>`;
        }},
      ])}
    </div>`;
};

/* ---- Delivery Status ---- */
PAGES['delivery'] = () => {
  let rows = applyPeriodFilter(STATE.data.deliveryStatus||[], 'Doc Date');
  rows = applyBranchFilter(rows);
  rows = applySearchFilter(rows, ['Customer/Vendor Name','Document Number']);
  const delivered = rows.filter(r => r.Status === 'Delivered').length;
  const rate = rows.length ? (delivered/rows.length*100) : 0;
  $('main').innerHTML = `
    ${header('Delivery Status', 'สถานะการส่งของ')}
    ${filterBar({source:'deliveryStatus', salesperson:false, search:true})}
    <div class="kpi-grid">
      ${kpiCard('ทั้งหมด', fmtNum(rows.length), fmtCurK(sum(rows,'Document Total')), 'neutral')}
      ${kpiCard('ส่งแล้ว', fmtNum(delivered), rate.toFixed(1)+'%', 'up')}
      ${kpiCard('ค้างส่ง', fmtNum(rows.length-delivered), '', (rows.length-delivered)>0?'down':'up')}
      ${kpiCard('อัตราสำเร็จ', rate.toFixed(1)+'%', '', rate>=90?'up':rate>=70?'neutral':'down')}
    </div>
    <div class="card">
      <div class="card-title">รายการส่งของ <span class="card-sub">${fmtNum(rows.length)} รายการ</span></div>
      ${tableRender(rows.sort((a,b)=>parseExcelDate(b['Doc Date'])-parseExcelDate(a['Doc Date'])), [
        { label:'วันที่', render: r => fmtDate(r['Doc Date']) },
        { label:'เลขที่', key:'Document Number' },
        { label:'ลูกค้า', key:'Customer/Vendor Name' },
        { label:'มูลค่า', num:true, render: r => fmtCur(r['Document Total']) },
        { label:'สถานะ', ctr:true, render: r => r.Status==='Delivered'?'<span class="badge ok">Delivered</span>':'<span class="badge warn">Pending</span>' },
      ])}
    </div>`;
};


/* ---- Purchase Dashboard ---- */
PAGES['purchase-dashboard'] = () => {
  let summary = applyPeriodFilter(STATE.data.purchaseSummary || [], 'Posting Date');
  let byVendor = applyPeriodFilter(STATE.data.purchaseByVendor || [], 'Posting Date');
  let byProduct = applyPeriodFilter(STATE.data.purchaseByProduct || [], 'Posting Date');
  let poOpen = applyPeriodFilter(STATE.data.purchaseOrderOpen || [], 'Posting Date');
  let grpo = applyPeriodFilter(STATE.data.goodsReceiptPO || [], 'Posting Date');
  summary = applyBranchFilter(summary);
  byVendor = applyBranchFilter(byVendor);
  byProduct = applyProductGroupFilter(applyBranchFilter(byProduct));
  poOpen = applyBranchFilter(poOpen);
  grpo = applyBranchFilter(grpo);
  summary = applyWarehouseFilter(summary);
  byProduct = applyWarehouseFilter(byProduct);
  poOpen = applyWarehouseFilter(poOpen);
  grpo = applyWarehouseFilter(grpo);
  summary = applySearchFilter(summary, ['VendorName','VendorCode','ItemName','ItemCode','Document Number']);

  const purchaseAmount = summary.length ? sum(summary, 'Document Total') : sum(byVendor, 'Document Total');
  const purchaseQty = summary.reduce((t,r)=>t+valueOf(r,['Quantity','PurchaseQty']),0);
  const topVendor = Object.entries(groupBy(summary.length ? summary : byVendor, r => getField(r,['VendorName','Customer/Vendor Name','VendorCode'], '-')))
    .map(([name,rs]) => ({name, val: sum(rs,'Document Total')})).sort((a,b)=>b.val-a.val)[0];
  const topProduct = Object.entries(groupBy(summary.length ? summary : byProduct, r => getField(r,['ItemName','Item Description','ItemCode'], '-')))
    .map(([name,rs]) => ({name, val: sum(rs,'Document Total'), qty: rs.reduce((t,r)=>t+valueOf(r,['Quantity','PurchaseQty']),0)})).sort((a,b)=>b.val-a.val)[0];
  const poOverdue = poOpen.filter(r => String(getField(r,['ReceiveStatus'],'')).toLowerCase().includes('overdue') || (parseExcelDate(getField(r,['ExpectedReceiveDate','Due Date'])) && parseExcelDate(getField(r,['ExpectedReceiveDate','Due Date'])) < new Date(new Date().toDateString())));
  const byBranch = Object.entries(groupBy(summary, r => branchCodeOf(r) || '-')).map(([code,rs]) => ({name: branchLabel(code), val: sum(rs,'Document Total')})).sort((a,b)=>b.val-a.val).slice(0,8);
  const byWh = Object.entries(groupBy(summary, r => getField(r,['Warehouse Code','Warehouse'], '-'))).map(([name,rs]) => ({name, val: sum(rs,'Document Total')})).sort((a,b)=>b.val-a.val).slice(0,8);
  const byPg = Object.entries(groupBy(byProduct.length ? byProduct : summary, r => getField(r,['ProductGroup','ProductGroupName','Item Type'], '-'))).map(([name,rs]) => ({name, val: sum(rs,'Document Total')})).sort((a,b)=>b.val-a.val).slice(0,8);

  $('main').innerHTML = `
    ${header('Purchase Dashboard', 'ภาพรวมการซื้อ / PO ค้างรับ / GRPO')}
    ${filterBar({source:'purchaseSummary', warehouse:true, productGroup:true, salesperson:false, search:true})}
    <div class="kpi-grid">
      ${kpiCard('Purchase Amount', fmtCurK(purchaseAmount), fmtNum(summary.length) + ' รายการ', 'neutral')}
      ${kpiCard('Purchase Qty', fmtNum(purchaseQty), 'รวมจำนวนซื้อ', 'neutral')}
      ${kpiCard('Top Vendor', topVendor ? topVendor.name : '-', topVendor ? fmtCurK(topVendor.val) : '', 'up')}
      ${kpiCard('Top Purchased Product', topProduct ? topProduct.name : '-', topProduct ? fmtCurK(topProduct.val) : '', 'up')}
      ${kpiCard('PO ค้างรับ', fmtNum(poOpen.length), fmtCurK(sum(poOpen,'Document Total') || sum(poOpen,'POAmount')), poOpen.length?'down':'up')}
      ${kpiCard('PO Overdue', fmtNum(poOverdue.length), fmtCurK(sum(poOverdue,'Document Total') || sum(poOverdue,'POAmount')), poOverdue.length?'down':'up')}
      ${kpiCard('GRPO รับของแล้ว', fmtNum(grpo.length), fmtCurK(sum(grpo,'Document Total') || sum(grpo,'ReceiveAmount')), 'up')}
    </div>
    <div class="grid-3">
      <div class="card"><div class="card-title">Purchase by Branch</div><div class="chart-wrap"><canvas id="chPurBranch"></canvas></div></div>
      <div class="card"><div class="card-title">Purchase by Warehouse</div><div class="chart-wrap"><canvas id="chPurWh"></canvas></div></div>
      <div class="card"><div class="card-title">Purchase by Product Group</div><div class="chart-wrap"><canvas id="chPurPg"></canvas></div></div>
    </div>
    <div class="card">
      <div class="card-title">รายละเอียดการซื้อ <span class="card-sub">${fmtNum(summary.length)} รายการ</span></div>
      ${tableRender(summary.sort((a,b)=>parseExcelDate(b['Posting Date'])-parseExcelDate(a['Posting Date'])), [
        { label:'วันที่', render:r=>fmtDate(r['Posting Date']) },
        { label:'เลขที่', key:'Document Number' },
        { label:'สาขา', render:r=>displayBranchOf(r) },
        { label:'Vendor', render:r=>getField(r,['VendorName','Customer/Vendor Name','VendorCode'],'-') },
        { label:'สินค้า', render:r=>getField(r,['ItemName','Item Description','ItemCode'],'-') },
        { label:'ประเภทสินค้า', render:r=>getField(r,['ProductGroup','Item Type'],'-') },
        { label:'คลัง', render:r=>getField(r,['Warehouse Code','Warehouse'],'-') },
        { label:'Qty', num:true, render:r=>fmtNum(valueOf(r,['Quantity','PurchaseQty'])) },
        { label:'มูลค่า', num:true, render:r=>fmtCur(r['Document Total']) },
      ])}
    </div>`;
  const barOpts = (rows) => ({type:'bar',data:{labels:rows.map(r=>String(r.name).slice(0,28)),datasets:[{data:rows.map(r=>r.val),backgroundColor:'#003366',borderRadius:5}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>fmtCur(c.parsed.y)}}},scales:{y:{ticks:{callback:v=>fmtCurK(v)}},x:{grid:{display:false}}}}});
  makeChart('chPurBranch', barOpts(byBranch));
  makeChart('chPurWh', barOpts(byWh));
  makeChart('chPurPg', barOpts(byPg));
};

/* ---- Production Planning Dashboard ---- */
PAGES['planning-dashboard'] = () => {
  let rows = applyPeriodFilter(STATE.data.productionPlan || [], 'Expected Receipt Date');
  rows = applyWarehouseFilter(rows);
  rows = applyProductGroupFilter(rows);
  rows = applySearchFilter(rows, ['Production Order No','FG Item Code','FG Item Name','Item Description','Receipt Warehouse']);
  const today = new Date(new Date().toDateString());
  const next7 = new Date(today); next7.setDate(today.getDate()+7);
  const openRows = rows.filter(r => !['C','L','Closed','ปิด'].includes(String(getField(r,['Production Order Status','Status'],'')).trim()) && valueOf(r,['Open Qty']) > 0);
  const overdue = openRows.filter(r => { const d=parseExcelDate(getField(r,['Expected Receipt Date','Due Date'])); return d && d < today; });
  const due7 = openRows.filter(r => { const d=parseExcelDate(getField(r,['Expected Receipt Date','Due Date'])); return d && d >= today && d <= next7; });
  const receiptQty = openRows.reduce((t,r)=>t+valueOf(r,['Open Qty','Planned Qty']),0);
  const byWh = Object.entries(groupBy(openRows, r => getField(r,['Receipt Warehouse','Warehouse Code','Warehouse'], '-'))).map(([name,rs]) => ({name, qty: rs.reduce((t,r)=>t+valueOf(r,['Open Qty']),0), count: rs.length})).sort((a,b)=>b.qty-a.qty).slice(0,8);
  const byPg = Object.entries(groupBy(openRows, r => getField(r,['ProductGroup','Item Type'], '-'))).map(([name,rs]) => ({name, qty: rs.reduce((t,r)=>t+valueOf(r,['Open Qty']),0), count: rs.length})).sort((a,b)=>b.qty-a.qty).slice(0,8);

  $('main').innerHTML = `
    ${header('Production Planning', 'ดูแผนสั่งผลิตและวันที่คาดว่าจะได้รับของ')}
    ${filterBar({source:'productionPlan', branch:false, warehouse:true, productGroup:true, salesperson:false, search:true})}
    <div class="kpi-grid">
      ${kpiCard('ใบสั่งผลิตยังไม่ปิด', fmtNum(openRows.length), 'Open Production Orders', openRows.length?'neutral':'up')}
      ${kpiCard('สินค้ารอรับเข้า', fmtNum(receiptQty), 'Open Qty รวม', 'neutral')}
      ${kpiCard('Expected Receipt ภายใน 7 วัน', fmtNum(due7.length), fmtNum(due7.reduce((t,r)=>t+valueOf(r,['Open Qty']),0)) + ' หน่วย', 'up')}
      ${kpiCard('Production Overdue', fmtNum(overdue.length), fmtNum(overdue.reduce((t,r)=>t+valueOf(r,['Open Qty']),0)) + ' หน่วย', overdue.length?'down':'up')}
    </div>
    <div class="grid-2">
      <div class="card"><div class="card-title">แผนรับสินค้าแยกตาม Warehouse</div><div class="chart-wrap"><canvas id="chPlanWh"></canvas></div></div>
      <div class="card"><div class="card-title">แผนรับสินค้าแยกตาม Product Group</div><div class="chart-wrap"><canvas id="chPlanPg"></canvas></div></div>
    </div>
    <div class="card">
      <div class="card-title">รายการใบสั่งผลิต <span class="card-sub">${fmtNum(rows.length)} รายการ</span></div>
      ${tableRender(rows.sort((a,b)=>parseExcelDate(a['Expected Receipt Date'])-parseExcelDate(b['Expected Receipt Date'])), [
        { label:'Prod. Order', render:r=>getField(r,['Production Order No','Document Number'],'-') },
        { label:'สถานะ', render:r=>getField(r,['Production Order Status','Status'],'-') },
        { label:'FG Item', render:r=>getField(r,['FG Item Code','Item No.'],'-') },
        { label:'ชื่อสินค้า', render:r=>getField(r,['FG Item Name','Item Description'],'-') },
        { label:'ประเภทสินค้า', render:r=>getField(r,['ProductGroup','Item Type'],'-') },
        { label:'คลังรับ', render:r=>getField(r,['Receipt Warehouse','Warehouse Code'],'-') },
        { label:'Planned', num:true, render:r=>fmtNum(valueOf(r,['Planned Qty'])) },
        { label:'Completed', num:true, render:r=>fmtNum(valueOf(r,['Completed Qty'])) },
        { label:'Open', num:true, render:r=>fmtNum(valueOf(r,['Open Qty'])) },
        { label:'Expected Receipt', render:r=>fmtDate(getField(r,['Expected Receipt Date','Due Date'])) },
        { label:'สถานะเวลา', ctr:true, render:r=>{ const d=parseExcelDate(getField(r,['Expected Receipt Date','Due Date'])); if(!d) return '-'; if(d<today) return '<span class="badge bad">Overdue</span>'; if(d<=next7) return '<span class="badge warn">ภายใน 7 วัน</span>'; return '<span class="badge ok">Plan</span>'; }},
      ])}
    </div>`;
  const chartOpts = rows => ({type:'bar',data:{labels:rows.map(r=>String(r.name).slice(0,28)),datasets:[{label:'Open Qty',data:rows.map(r=>r.qty),backgroundColor:'#003366',borderRadius:5}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{grid:{display:false}},y:{ticks:{callback:v=>fmtNum(v)}}}}});
  makeChart('chPlanWh', chartOpts(byWh));
  makeChart('chPlanPg', chartOpts(byPg));
};

/* ---- Enterprise Purchase/Production Submodules Override ---- */
PAGES['purchase-dashboard'] = () => PAGES['purchase-summary']();
PAGES['purchase-summary'] = () => {
  let summary = applyPurchaseFilters(STATE.data.purchaseSummary || [], 'Posting Date');
  let poOpen = applyPurchaseFilters(STATE.data.purchaseOrderOpen || [], 'ExpectedReceiveDate');
  let grpo = applyPurchaseFilters(STATE.data.goodsReceiptPO || [], 'Posting Date');
  summary = applySearchFilter(summary, ['VendorName','VendorCode','Customer/Vendor Name','ItemName','Item Description','ItemCode','Document Number']);
  const byVendor = aggregatePurchase(summary, vendorCodeOf, r => vendorNameOf(r)).slice(0,10);
  const purchaseProductRows = summary.filter(isValidPurchaseProductRow);
  const byProduct = aggregatePurchase(purchaseProductRows, itemCodeOf, r => itemNameOf(r)).slice(0,10);
  const byBranch = aggregatePurchase(summary, r => branchCodeOf(r)||'-', (r,k)=>branchLabel(k)).slice(0,8);
  const byWh = aggregatePurchase(summary, warehouseOf, (r,k)=>k).slice(0,8);
  const byPg = aggregatePurchase(purchaseProductRows, purchaseProductGroupOf, (r,k)=>k).filter(r=>r.name && r.name !== '-').slice(0,8);
  const today = new Date(new Date().toDateString());
  const poOverdue = poOpen.filter(r => String(getField(r,['ReceiveStatus'],'')).toLowerCase().includes('overdue') || (expectedDateOf(r) && expectedDateOf(r) < today));
  $('main').innerHTML = `
    ${header('Purchase Summary', 'ภาพรวมการซื้อแบบผู้บริหาร แยก Vendor / Product / Branch / Warehouse')}
    ${filterBar({source:'purchaseSummary', warehouse:true, productGroup:true, salesperson:false, search:true})}
    <div class="kpi-grid">
      ${kpiCard('Purchase Amount', fmtCurK(summary.reduce((t,r)=>t+purchaseAmountOf(r),0)), fmtNum(summary.length)+' รายการ', 'neutral')}
      ${kpiCard('Purchase Qty', fmtNum(summary.reduce((t,r)=>t+purchaseQtyOf(r),0)), 'รวมจำนวนซื้อ', 'neutral')}
      ${kpiCard('Top Vendor', byVendor[0] ? byVendor[0].name : '-', byVendor[0] ? fmtCurK(byVendor[0].total) : '', 'up')}
      ${kpiCard('Top Purchased Product', byProduct[0] ? byProduct[0].name : '-', byProduct[0] ? 'มูลค่า '+fmtCurK(byProduct[0].total)+' · Qty '+fmtNum(byProduct[0].qty) : '', 'up')}
      ${kpiCard('PO ค้างรับ', fmtNum(poOpen.length), fmtCurK(poOpen.reduce((t,r)=>t+purchaseAmountOf(r),0)), poOpen.length?'down':'up')}
      ${kpiCard('PO Overdue', fmtNum(poOverdue.length), fmtCurK(poOverdue.reduce((t,r)=>t+purchaseAmountOf(r),0)), poOverdue.length?'down':'up')}
      ${kpiCard('GRPO รับของแล้ว', fmtNum(grpo.length), fmtCurK(grpo.reduce((t,r)=>t+purchaseAmountOf(r),0)), 'up')}
    </div>
    <div class="grid-3"><div class="card"><div class="card-title">Purchase by Branch</div><div class="chart-wrap"><canvas id="chPurBranch"></canvas></div></div><div class="card"><div class="card-title">Purchase by Warehouse</div><div class="chart-wrap"><canvas id="chPurWh"></canvas></div></div><div class="card"><div class="card-title">Purchase by Product Group</div><div class="chart-wrap"><canvas id="chPurPg"></canvas></div></div></div>
    <div class="grid-2"><div class="card"><div class="card-title">Top Vendor</div><div class="chart-wrap"><canvas id="chPurTopVendor"></canvas></div></div><div class="card"><div class="card-title">Top Purchased Product <span class="card-sub">คำนวณเฉพาะแถวที่มีรหัสสินค้า ไม่รวม VAT/ภาษี</span></div><div class="chart-wrap"><canvas id="chPurTopProduct"></canvas></div></div></div>
    <div class="card"><div class="card-title">รายละเอียดการซื้อ <span class="card-sub">${fmtNum(summary.length)} รายการ</span></div>${tableRender(summary, [
      { label:'วันที่', render:r=>fmtDate(purchaseDocDateOf(r)) }, { label:'เลขที่', render:r=>getField(r,['Document Number','DocNum','APInvoiceNo'],'-') },
      { label:'สาขา', render:r=>displayBranchOf(r) }, { label:'Vendor', render:r=>vendorNameOf(r) }, { label:'สินค้า', render:r=>itemNameOf(r) },
      { label:'ประเภทสินค้า', render:r=>productGroupOf(r) }, { label:'คลัง', render:r=>warehouseOf(r) }, { label:'Qty', num:true, render:r=>fmtNum(purchaseQtyOf(r)) },
      { label:'มูลค่า', num:true, render:r=>fmtCur(purchaseAmountOf(r)) }
    ])}</div>`;
  makeChart('chPurBranch', chartMoneyBar(byBranch)); makeChart('chPurWh', chartMoneyBar(byWh)); makeChart('chPurPg', chartMoneyBar(byPg));
  makeChart('chPurTopVendor', chartMoneyBar(byVendor)); makeChart('chPurTopProduct', chartMoneyBar(byProduct));
};
PAGES['purchase-vendor'] = () => {
  let rows = applyPurchaseFilters(STATE.data.purchaseSummary || [], 'Posting Date');
  rows = applySearchFilter(rows, ['VendorName','VendorCode','Customer/Vendor Name','Document Number']);
  const data = aggregatePurchase(rows, vendorCodeOf, r=>vendorNameOf(r));
  $('main').innerHTML = `${header('Purchase by Vendor','วิเคราะห์ยอดซื้อรายเจ้าหนี้ / Vendor Ranking / Contribution')}${filterBar({source:'purchaseSummary', warehouse:true, productGroup:true, salesperson:false, search:true})}<div class="kpi-grid">${kpiCard('Vendors',fmtNum(data.length),'จำนวน Vendor','neutral')}${kpiCard('Purchase Amount',fmtCurK(data.reduce((t,r)=>t+r.total,0)),fmtNum(rows.length)+' รายการ','neutral')}${kpiCard('Top Vendor',data[0]?.name||'-',data[0]?fmtCurK(data[0].total):'','up')}${kpiCard('Avg / Vendor',fmtCurK(data.length?data.reduce((t,r)=>t+r.total,0)/data.length:0),'','neutral')}</div><div class="grid-2"><div class="card"><div class="card-title">Top 10 Vendor by Purchase Amount</div><div class="chart-wrap"><canvas id="chPurVendorTop"></canvas></div></div><div class="card"><div class="card-title">Vendor Contribution</div><div class="chart-wrap"><canvas id="chPurVendorContrib"></canvas></div></div></div><div class="card"><div class="card-title">Vendor Performance Table</div>${tableRender(data,[{label:'Vendor Code',key:'key'},{label:'Vendor Name',key:'name'},{label:'จำนวนเอกสาร',num:true,render:r=>fmtNum(r.docCount)},{label:'Qty',num:true,render:r=>fmtNum(r.qty)},{label:'ยอดซื้อ',num:true,render:r=>fmtCur(r.total)},{label:'Contribution',num:true,render:r=>r.contribution.toFixed(1)+'%'}])}</div>`;
  makeChart('chPurVendorTop', chartMoneyBar(data.slice(0,10)));
  makeChart('chPurVendorContrib', {type:'doughnut',data:{labels:data.slice(0,8).map(r=>r.name),datasets:[{data:data.slice(0,8).map(r=>r.total),backgroundColor:['#003366','#185FA5','#4B82B8','#7AA4CC','#A9C3DD','#1D9E75','#D89400','#B94A48']}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom'},tooltip:{callbacks:{label:c=>c.label+': '+fmtCur(c.parsed)}}}}});
};
PAGES['purchase-product'] = () => {
  let rows = applyPurchaseFilters(STATE.data.purchaseSummary || [], 'Posting Date'); rows = applySearchFilter(rows, ['ItemName','Item Description','ItemCode','ProductGroup','ProductGroupName','Document Number']);
  rows = rows.filter(isValidPurchaseProductRow);
  const data = aggregatePurchase(rows, itemCodeOf, r=>itemNameOf(r)); const byPg = aggregatePurchase(rows, purchaseProductGroupOf, (r,k)=>k).filter(r=>r.name && r.name !== '-').slice(0,10);
  $('main').innerHTML = `${header('Purchase by Product','วิเคราะห์สินค้าที่ซื้อ Qty / Amount / Product Group')}${filterBar({source:'purchaseSummary', warehouse:true, productGroup:true, salesperson:false, search:true})}<div class="kpi-grid">${kpiCard('Products',fmtNum(data.length),'จำนวนสินค้า','neutral')}${kpiCard('Purchase Amount',fmtCurK(data.reduce((t,r)=>t+r.total,0)),'','neutral')}${kpiCard('Purchase Qty',fmtNum(data.reduce((t,r)=>t+r.qty,0)),'','neutral')}${kpiCard('Top Product',data[0]?.name||'-',data[0]?'มูลค่า '+fmtCurK(data[0].total)+' · Qty '+fmtNum(data[0].qty):'','up')}</div><div class="grid-2"><div class="card"><div class="card-title">Top 10 Product by Amount</div><div class="chart-wrap"><canvas id="chPurProdTop"></canvas></div></div><div class="card"><div class="card-title">Purchase by Product Group</div><div class="chart-wrap"><canvas id="chPurProdPg"></canvas></div></div></div><div class="card"><div class="card-title">Product Purchase Table</div>${tableRender(data,[{label:'Item Code',key:'key'},{label:'Item Name',key:'name'},{label:'จำนวนเอกสาร',num:true,render:r=>fmtNum(r.docCount)},{label:'Qty',num:true,render:r=>fmtNum(r.qty)},{label:'ยอดซื้อ',num:true,render:r=>fmtCur(r.total)},{label:'Contribution',num:true,render:r=>r.contribution.toFixed(1)+'%'}])}</div>`;
  makeChart('chPurProdTop', chartMoneyBar(data.slice(0,10))); makeChart('chPurProdPg', chartMoneyBar(byPg));
};
PAGES['purchase-po-open'] = () => {
  let rows = applyPurchaseFilters(STATE.data.purchaseOrderOpen || [], 'ExpectedReceiveDate'); rows = applySearchFilter(rows, ['VendorName','VendorCode','ItemName','Item Description','ItemCode','Document Number','PONo']);
  const today = new Date(new Date().toDateString()); const overdue = rows.filter(r => (expectedDateOf(r) && expectedDateOf(r) < today) || String(getField(r,['ReceiveStatus'],'')).toLowerCase().includes('overdue'));
  const byVendor = aggregatePurchase(rows, vendorCodeOf, r=>vendorNameOf(r)).slice(0,10); const byWh = aggregatePurchase(rows, warehouseOf, (r,k)=>k).slice(0,10);
  $('main').innerHTML = `${header('PO ค้างรับ','ติดตาม Purchase Order ที่ยังรับของไม่ครบและรายการเกินกำหนด')}${filterBar({source:'purchaseOrderOpen', warehouse:true, productGroup:true, salesperson:false, search:true})}<div class="kpi-grid">${kpiCard('PO ค้างรับ',fmtNum(rows.length),fmtCurK(rows.reduce((t,r)=>t+purchaseAmountOf(r),0)),rows.length?'down':'up')}${kpiCard('PO Overdue',fmtNum(overdue.length),fmtCurK(overdue.reduce((t,r)=>t+purchaseAmountOf(r),0)),overdue.length?'down':'up')}${kpiCard('Open Qty',fmtNum(rows.reduce((t,r)=>t+purchaseQtyOf(r),0)),'จำนวนค้างรับ','neutral')}${kpiCard('Vendors',fmtNum(uniq(rows.map(vendorCodeOf)).length),'Vendor ที่มี PO ค้าง','neutral')}</div><div class="grid-2"><div class="card"><div class="card-title">PO Open by Vendor</div><div class="chart-wrap"><canvas id="chPoVendor"></canvas></div></div><div class="card"><div class="card-title">PO Open by Warehouse</div><div class="chart-wrap"><canvas id="chPoWh"></canvas></div></div></div><div class="card"><div class="card-title">รายการ PO ค้างรับ</div>${tableRender(rows.sort((a,b)=>expectedDateOf(a)-expectedDateOf(b)),[{label:'Expected Receive',render:r=>fmtDate(expectedDateOf(r))},{label:'PO No',render:r=>getField(r,['Document Number','PONo','DocNum'],'-')},{label:'Vendor',render:r=>vendorNameOf(r)},{label:'สินค้า',render:r=>itemNameOf(r)},{label:'คลัง',render:r=>warehouseOf(r)},{label:'Open Qty',num:true,render:r=>fmtNum(valueOf(r,['OpenQty','Open Qty','RemainQty','Quantity']))},{label:'มูลค่า',num:true,render:r=>fmtCur(purchaseAmountOf(r))},{label:'สถานะ',ctr:true,render:r=>overdue.includes(r)?'<span class="badge bad">Overdue</span>':'<span class="badge ok">On Time</span>'}])}</div>`;
  makeChart('chPoVendor', chartMoneyBar(byVendor)); makeChart('chPoWh', chartMoneyBar(byWh));
};
PAGES['purchase-grpo'] = () => {
  let rows = applyPurchaseFilters(STATE.data.goodsReceiptPO || [], 'Posting Date'); rows = applySearchFilter(rows, ['VendorName','VendorCode','ItemName','Item Description','ItemCode','Document Number','GRPONo']);
  const byVendor = aggregatePurchase(rows, vendorCodeOf, r=>vendorNameOf(r)).slice(0,10); const byWh = aggregatePurchase(rows, warehouseOf, (r,k)=>k).slice(0,10);
  $('main').innerHTML = `${header('GRPO รับของแล้ว','วิเคราะห์เอกสารรับของจาก PO แยก Vendor / Warehouse / Product')}${filterBar({source:'goodsReceiptPO', warehouse:true, productGroup:true, salesperson:false, search:true})}<div class="kpi-grid">${kpiCard('GRPO Documents',fmtNum(rows.length),'จำนวนเอกสารรับของ','up')}${kpiCard('Receive Amount',fmtCurK(rows.reduce((t,r)=>t+purchaseAmountOf(r),0)),'','neutral')}${kpiCard('Receive Qty',fmtNum(rows.reduce((t,r)=>t+purchaseQtyOf(r),0)),'','neutral')}${kpiCard('Vendors',fmtNum(uniq(rows.map(vendorCodeOf)).length),'','neutral')}</div><div class="grid-2"><div class="card"><div class="card-title">GRPO by Vendor</div><div class="chart-wrap"><canvas id="chGrpoVendor"></canvas></div></div><div class="card"><div class="card-title">GRPO by Warehouse</div><div class="chart-wrap"><canvas id="chGrpoWh"></canvas></div></div></div><div class="card"><div class="card-title">รายการ GRPO รับของแล้ว</div>${tableRender(rows,[{label:'วันที่รับ',render:r=>fmtDate(purchaseDocDateOf(r))},{label:'GRPO No',render:r=>getField(r,['Document Number','GRPONo','DocNum'],'-')},{label:'Base PO',render:r=>getField(r,['BasePONo','Base PO No','BaseRef'],'-' )},{label:'Vendor',render:r=>vendorNameOf(r)},{label:'สินค้า',render:r=>itemNameOf(r)},{label:'คลัง',render:r=>warehouseOf(r)},{label:'Receive Qty',num:true,render:r=>fmtNum(purchaseQtyOf(r))},{label:'มูลค่า',num:true,render:r=>fmtCur(purchaseAmountOf(r))}])}</div>`;
  makeChart('chGrpoVendor', chartMoneyBar(byVendor)); makeChart('chGrpoWh', chartMoneyBar(byWh));
};
PAGES['planning-dashboard'] = () => {
  let rows = applyPeriodFilter(STATE.data.productionPlan || [], 'Expected Receipt Date'); rows = applyWarehouseFilter(applyProductGroupFilter(rows)); rows = applySearchFilter(rows, ['Production Order No','FG Item Code','FG Item Name','Item Description','Receipt Warehouse']);
  const today = new Date(new Date().toDateString()); const next7 = new Date(today); next7.setDate(today.getDate()+7); const openRows = rows.filter(isProductionOpen); const due7 = openRows.filter(r=>{const d=expectedDateOf(r);return d&&d>=today&&d<=next7;}); const overdue = openRows.filter(r=>{const d=expectedDateOf(r);return d&&d<today;});
  const byWh = groupRows(openRows, warehouseOf, k=>({name:k,qty:0,count:0}), (o,r)=>{o.qty+=openQtyOf(r);o.count++;}).sort((a,b)=>b.qty-a.qty).slice(0,10); const byPg = groupRows(openRows, productGroupOf, k=>({name:k,qty:0,count:0}), (o,r)=>{o.qty+=openQtyOf(r);o.count++;}).sort((a,b)=>b.qty-a.qty).slice(0,10);
  $('main').innerHTML = `${header('Production Planning','Planning KPI 4 ตัว · กราฟแยกคลัง + ประเภท · ตารางใบสั่งผลิต')}${filterBar({source:'productionPlan', branch:false, warehouse:true, productGroup:true, salesperson:false, search:true})}<div class="kpi-grid">${kpiCard('ใบสั่งผลิตยังไม่ปิด',fmtNum(openRows.length),'Open Production Orders',openRows.length?'neutral':'up')}${kpiCard('สินค้ารอรับเข้า',fmtNum(openRows.reduce((t,r)=>t+openQtyOf(r),0)),'Open Qty รวม','neutral')}${kpiCard('Expected Receipt ใน 7 วัน',fmtNum(due7.length),fmtNum(due7.reduce((t,r)=>t+openQtyOf(r),0))+' หน่วย','up')}${kpiCard('Production Overdue',fmtNum(overdue.length),fmtNum(overdue.reduce((t,r)=>t+openQtyOf(r),0))+' หน่วย',overdue.length?'down':'up')}</div><div class="grid-2"><div class="card"><div class="card-title">แผนรับสินค้าตามคลัง</div><div class="chart-wrap"><canvas id="chPlanWh"></canvas></div></div><div class="card"><div class="card-title">แผนรับสินค้าตามประเภท</div><div class="chart-wrap"><canvas id="chPlanPg"></canvas></div></div></div><div class="card"><div class="card-title">ตารางใบสั่งผลิต <span class="card-sub">${fmtNum(rows.length)} รายการ</span></div>${tableRender(rows.sort((a,b)=>expectedDateOf(a)-expectedDateOf(b)),[{label:'Prod. Order',render:r=>getField(r,['Production Order No','Document Number'],'-')},{label:'สถานะ',render:r=>productionStatusOf(r)||'-'},{label:'รหัสสินค้า',render:r=>fgCodeOf(r)},{label:'ชื่อสินค้า',render:r=>fgNameOf(r)},{label:'ประเภทสินค้า',render:r=>productGroupOf(r)},{label:'คลังรับ',render:r=>warehouseOf(r)},{label:'Planned',num:true,render:r=>fmtNum(plannedQtyOf(r))},{label:'Completed',num:true,render:r=>fmtNum(completedQtyOf(r))},{label:'Open',num:true,render:r=>fmtNum(openQtyOf(r))},{label:'Expected Receipt',render:r=>fmtDate(expectedDateOf(r))},{label:'สถานะเวลา',ctr:true,render:r=>{const b=planTimeBucket(r);return b==='Overdue'?'<span class="badge bad">Overdue</span>':b==='ใน 7 วัน'?'<span class="badge warn">ใน 7 วัน</span>':'<span class="badge ok">'+b+'</span>';}}])}</div>`;
  makeChart('chPlanWh', chartQtyBar(byWh,'Open Qty')); makeChart('chPlanPg', chartQtyBar(byPg,'Open Qty'));
};
PAGES['planning-receipts'] = () => {
  let rows = applyPeriodFilter(STATE.data.productionPlan || [], 'Expected Receipt Date'); rows = applyWarehouseFilter(applyProductGroupFilter(rows)).filter(isProductionOpen); rows = applySearchFilter(rows, ['Production Order No','FG Item Code','FG Item Name','Item Description','Receipt Warehouse']);
  const buckets={overdue:[],in7:[],in30:[],over30:[]}; const today=new Date(new Date().toDateString()); rows.forEach(r=>{const d=expectedDateOf(r); if(!d)return; const diff=Math.floor((new Date(d.toDateString())-today)/86400000); if(diff<0)buckets.overdue.push(r); else if(diff<=7)buckets.in7.push(r); else if(diff<=30)buckets.in30.push(r); else buckets.over30.push(r);}); const waiting=[...buckets.in7,...buckets.in30,...buckets.over30];
  $('main').innerHTML = `${header('Production Overdue & Expected Receipts','แจ้งเตือน Overdue และแผนรับเข้าแยกช่วงเวลา')}${filterBar({source:'productionPlan', branch:false, warehouse:true, productGroup:true, salesperson:false, search:true})}<div class="kpi-grid">${kpiCard('Overdue',fmtNum(buckets.overdue.length),fmtNum(buckets.overdue.reduce((t,r)=>t+openQtyOf(r),0))+' หน่วย',buckets.overdue.length?'down':'up')}${kpiCard('ใน 7 วัน',fmtNum(buckets.in7.length),fmtNum(buckets.in7.reduce((t,r)=>t+openQtyOf(r),0))+' หน่วย','neutral')}${kpiCard('ใน 30 วัน',fmtNum(buckets.in30.length),fmtNum(buckets.in30.reduce((t,r)=>t+openQtyOf(r),0))+' หน่วย','neutral')}${kpiCard('เกิน 30 วัน',fmtNum(buckets.over30.length),fmtNum(buckets.over30.reduce((t,r)=>t+openQtyOf(r),0))+' หน่วย','neutral')}</div><div class="card" style="border-left:4px solid #B94A48;"><div class="card-title">ตารางแจ้งเตือน Overdue สีแดง</div>${tableRender(buckets.overdue.sort((a,b)=>expectedDateOf(a)-expectedDateOf(b)),[{label:'Expected Receipt',render:r=>'<span style="color:#B94A48;font-weight:700;">'+fmtDate(expectedDateOf(r))+'</span>'},{label:'Prod. Order',render:r=>getField(r,['Production Order No','Document Number'],'-')},{label:'รหัสสินค้า',render:r=>fgCodeOf(r)},{label:'ชื่อสินค้า',render:r=>fgNameOf(r)},{label:'คลัง',render:r=>warehouseOf(r)},{label:'Open Qty',num:true,render:r=>fmtNum(openQtyOf(r))},{label:'สถานะ',ctr:true,render:r=>'<span class="badge bad">Overdue</span>'}])}</div><div class="card"><div class="card-title">ตารางที่รอรับเข้า</div>${tableRender(waiting.sort((a,b)=>expectedDateOf(a)-expectedDateOf(b)),[{label:'Expected Receipt',render:r=>fmtDate(expectedDateOf(r))},{label:'Prod. Order',render:r=>getField(r,['Production Order No','Document Number'],'-')},{label:'รหัสสินค้า',render:r=>fgCodeOf(r)},{label:'ชื่อสินค้า',render:r=>fgNameOf(r)},{label:'ประเภท',render:r=>productGroupOf(r)},{label:'คลัง',render:r=>warehouseOf(r)},{label:'Open Qty',num:true,render:r=>fmtNum(openQtyOf(r))},{label:'Bucket',ctr:true,render:r=>'<span class="badge ok">'+planTimeBucket(r)+'</span>'}])}</div>`;
};
PAGES['production-components'] = () => {
  let rows = STATE.data.productionComponents || []; rows = applyPeriodFilter(rows, 'Expected Receipt Date'); rows = applyWarehouseFilter(applyProductGroupFilter(rows)); rows = applySearchFilter(rows, ['Production Order No','FG Item Code','FG Item Name','Component Item Code','Component Item Name','Item Description','Component Warehouse']);
  const needIssue=rows.filter(r=>componentOpenQtyOf(r)>0); const required=rows.reduce((t,r)=>t+requiredComponentQtyOf(r),0); const issued=rows.reduce((t,r)=>t+issuedComponentQtyOf(r),0); const progress=required?issued/required*100:0;
  const compSummary=groupRows(rows, componentCodeOf, (k,r)=>({code:k,name:componentNameOf(r),required:0,issued:0,open:0,orders:new Set()}), (o,r)=>{o.required+=requiredComponentQtyOf(r);o.issued+=issuedComponentQtyOf(r);o.open+=componentOpenQtyOf(r);o.orders.add(String(getField(r,['Production Order No','Document Number'],'')));}).map(o=>({...o,orderCount:o.orders.size,progress:o.required?o.issued/o.required*100:0})).sort((a,b)=>b.open-a.open);
  $('main').innerHTML = `${header('Production Components','KPI สรุป Component · ตารางยังต้องเบิก + % ความคืบหน้า')}${filterBar({source:'productionComponents', branch:false, warehouse:true, productGroup:true, salesperson:false, search:true})}<div class="kpi-grid">${kpiCard('Component Lines',fmtNum(rows.length),'รายการ Component','neutral')}${kpiCard('ยังต้องเบิก',fmtNum(needIssue.length),fmtNum(needIssue.reduce((t,r)=>t+componentOpenQtyOf(r),0))+' หน่วย',needIssue.length?'down':'up')}${kpiCard('Issued Progress',progress.toFixed(1)+'%',fmtNum(issued)+' / '+fmtNum(required),progress>=90?'up':progress>=60?'neutral':'down')}${kpiCard('Component Items',fmtNum(compSummary.length),'รหัสสินค้า Component','neutral')}</div><div class="grid-2"><div class="card"><div class="card-title">Top Component ยังต้องเบิก</div><div class="chart-wrap"><canvas id="chCompOpen"></canvas></div></div><div class="card"><div class="card-title">Component Progress by Item</div><div class="chart-wrap"><canvas id="chCompProgress"></canvas></div></div></div><div class="card"><div class="card-title">ตารางสรุป Component ยังต้องเบิก</div>${tableRender(compSummary,[{label:'รหัสสินค้า',key:'code'},{label:'ชื่อสินค้า',key:'name'},{label:'ใบสั่งผลิต',num:true,render:r=>fmtNum(r.orderCount)},{label:'ต้องใช้',num:true,render:r=>fmtNum(r.required)},{label:'เบิกแล้ว',num:true,render:r=>fmtNum(r.issued)},{label:'ยังต้องเบิก',num:true,render:r=>fmtNum(r.open)},{label:'% ความคืบหน้า',num:true,render:r=>r.progress.toFixed(1)+'%'}])}</div><div class="card"><div class="card-title">รายละเอียด Component รายใบสั่งผลิต</div>${tableRender(needIssue,[{label:'Prod. Order',render:r=>getField(r,['Production Order No','Document Number'],'-')},{label:'FG Code',render:r=>fgCodeOf(r)},{label:'FG Name',render:r=>fgNameOf(r)},{label:'รหัส Component',render:r=>componentCodeOf(r)},{label:'ชื่อ Component',render:r=>componentNameOf(r)},{label:'คลัง Component',render:r=>warehouseOf(r)},{label:'ต้องใช้',num:true,render:r=>fmtNum(requiredComponentQtyOf(r))},{label:'เบิกแล้ว',num:true,render:r=>fmtNum(issuedComponentQtyOf(r))},{label:'ยังต้องเบิก',num:true,render:r=>fmtNum(componentOpenQtyOf(r))},{label:'% ความคืบหน้า',num:true,render:r=>{const req=requiredComponentQtyOf(r);return (req?issuedComponentQtyOf(r)/req*100:0).toFixed(1)+'%';}}])}</div>`;
  makeChart('chCompOpen',{type:'bar',data:{labels:compSummary.slice(0,10).map(r=>String(r.code).slice(0,22)),datasets:[{label:'ยังต้องเบิก',data:compSummary.slice(0,10).map(r=>r.open),backgroundColor:'#003366',borderRadius:6}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{y:{ticks:{callback:v=>fmtNum(v)}},x:{grid:{display:false}}}}});
  makeChart('chCompProgress',{type:'bar',data:{labels:compSummary.slice(0,10).map(r=>String(r.code).slice(0,22)),datasets:[{label:'% ความคืบหน้า',data:compSummary.slice(0,10).map(r=>r.progress),backgroundColor:'#1D9E75',borderRadius:6}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{y:{max:100,ticks:{callback:v=>v+'%'}},x:{grid:{display:false}}}}});
};


/* ---- Demand Sales ---- */
const DEMAND_M_COLS = Array.from({length:24}, (_,i)=>'M_' + String(i+1).padStart(2,'0'));
const DEMAND_F_COLS = Array.from({length:12}, (_,i)=>'F_' + String(i+1).padStart(2,'0'));
function dVal(r, key) { return toNum(getField(r, [key], 0)); }
function demandActualUnits(r) { return DEMAND_M_COLS.reduce((s,k)=>s+dVal(r,k),0); }
function demandForecastUnits(r) { return DEMAND_F_COLS.reduce((s,k)=>s+dVal(r,k),0); }
function demandRecentUnits(r, n=3) { return DEMAND_M_COLS.slice(-n).reduce((s,k)=>s+dVal(r,k),0); }
function demandUnitPrice(r) { return valueOf(r, ['Unit Price (THB)','Unit Price','Price','ราคา']); }
function demandRevenue(r) { return demandActualUnits(r) * demandUnitPrice(r); }
function demandProductCategory(r) { return String(getField(r, ['ProductCategory','Product Category','Category'], '') || 'ไม่ระบุ'); }
function demandProductGroup(r) { return String(getField(r, ['ProductGroup','Product Group','Group Product'], '') || 'ไม่ระบุ'); }
function demandCustomer(r) { return String(getField(r, ['CustomerName','Customer Name','Customer/Vendor Name'], '') || 'ไม่ระบุ'); }
function demandItemCode(r) { return String(getField(r, ['ItemCode','Item Code','Item No.'], '') || 'ไม่ระบุ'); }
function demandItemName(r) { return String(getField(r, ['ItemName','Item Name','Item Description'], '') || demandItemCode(r)); }
function demandGapInfo(r) {
  const last3 = demandRecentUnits(r, 3);      // M_22..M_24
  const last6 = demandRecentUnits(r, 6);      // M_19..M_24
  const fc12 = demandForecastUnits(r);
  const fcAvg3 = fc12 / 4;                    // 12M forecast converted to 3M average
  let level = 'ok';
  let reason = 'Forecast สอดคล้องกับยอดขายล่าสุด';
  if (last3 > 0 && fc12 === 0) {
    level = 'critical';
    reason = `มียอดขายใน 3 เดือนล่าสุด ${fmtNum(last3)} หน่วย แต่ไม่มี Forecast เลยใน 12 เดือนข้างหน้า`;
  } else if (last6 > 0 && fc12 === 0) {
    level = 'high';
    reason = `มียอดขายใน 6 เดือนล่าสุด ${fmtNum(last6)} หน่วย แต่ไม่มี Forecast เลยใน 12 เดือนข้างหน้า`;
  } else if (last3 > 0 && fcAvg3 < last3 * 0.3) {
    level = 'medium';
    reason = `Forecast น้อยผิดปกติ: 3 เดือนล่าสุด ${fmtNum(last3)} หน่วย แต่ Forecast เฉลี่ย ${fmtNum(fcAvg3)} หน่วย/ไตรมาส`;
  }
  const gapPct = last3 > 0 ? Math.round((1 - fcAvg3 / last3) * 100) : (fc12 === 0 ? 100 : 0);
  return { level, reason, last3, last6, fc12, fcAvg3, gapPct };
}
function demandRisk(r) { return demandGapInfo(r).level; }
function demandRiskLabel(risk) {
  const map = { critical:'CRITICAL', high:'HIGH', medium:'MEDIUM', ok:'OK' };
  return map[risk] || risk;
}
function demandRiskBadge(risk) {
  const cls = risk === 'critical' ? 'risk-critical' : risk === 'high' ? 'risk-high' : risk === 'medium' ? 'risk-medium' : 'risk-ok';
  return `<span class="risk-pill ${cls}">${demandRiskLabel(risk)}</span>`;
}
function aggregateDemand(rows, keyFn, nameFn) {
  return groupRows(rows, keyFn, (k,r)=>({key:k,name:nameFn(r,k),sku:new Set(),customers:new Set(),actual:0,forecast:0,revenue:0,recent3:0,count:0}), (o,r)=>{
    o.sku.add(demandItemCode(r)); o.customers.add(demandCustomer(r)); o.actual += demandActualUnits(r); o.forecast += demandForecastUnits(r); o.revenue += demandRevenue(r); o.recent3 += demandRecentUnits(r,3); o.count++;
  }).map(o=>({...o, skuCount:o.sku.size, customerCount:o.customers.size, gap:o.recent3 ? (o.forecast - o.recent3*4)/(o.recent3*4)*100 : 0})).sort((a,b)=>b.actual-a.actual);
}
function demandRowsFiltered() {
  let rows = STATE.data.demandSales || [];
  if (STATE.filters.search) {
    const q = STATE.filters.search.toLowerCase().trim();
    rows = rows.filter(r => [demandItemCode(r), demandItemName(r), demandCustomer(r), demandProductGroup(r), demandProductCategory(r), getField(r,['Remark'],'')].some(v => String(v||'').toLowerCase().includes(q)));
  }
  if (STATE.filters.demandCategory !== 'all') rows = rows.filter(r => demandProductCategory(r) === STATE.filters.demandCategory);
  if (STATE.filters.productGroup !== 'all') rows = rows.filter(r => demandProductGroup(r) === STATE.filters.productGroup);
  if (STATE.filters.demandCustomer !== 'all') rows = rows.filter(r => demandCustomer(r) === STATE.filters.demandCustomer);
  if (STATE.filters.demandRisk !== 'all') rows = rows.filter(r => demandRisk(r) === STATE.filters.demandRisk);
  return rows;
}
function applyDemandFilter(key, val) {
  STATE.filters[key] = val;
  STATE.pageNo = 1;
  STATE.demandDetailPage = 1;
  STATE.demandGapPage = 1;
  renderPage();
}
function demandFilterBar(rows) {
  const cats = uniq((STATE.data.demandSales||[]).map(demandProductCategory)).sort();
  const groups = uniq((STATE.data.demandSales||[]).map(demandProductGroup)).sort();
  const customers = uniq((STATE.data.demandSales||[]).map(demandCustomer)).sort();
  return `<div class="filter-bar">
    <input type="text" class="search" id="searchInput" placeholder="🔍 ค้นหา ItemCode / ItemName / Customer / Remark" value="${STATE.filters.search}" oninput="onSearchInput(this.value)" autocomplete="off" style="min-width:280px;">
    <select onchange="applyDemandFilter('demandCategory', this.value)"><option value="all">ทุก Category</option>${cats.map(x=>`<option value="${String(x).replace(/"/g,'&quot;')}" ${STATE.filters.demandCategory===x?'selected':''}>Category ${x}</option>`).join('')}</select>
    <select onchange="applyDemandFilter('productGroup', this.value)"><option value="all">ทุก Product Group</option>${groups.map(x=>`<option value="${String(x).replace(/"/g,'&quot;')}" ${STATE.filters.productGroup===x?'selected':''}>${x}</option>`).join('')}</select>
    <select onchange="applyDemandFilter('demandCustomer', this.value)"><option value="all">ทุก Customer</option>${customers.map(x=>`<option value="${String(x).replace(/"/g,'&quot;')}" ${STATE.filters.demandCustomer===x?'selected':''}>${x}</option>`).join('')}</select>
    <select onchange="applyDemandFilter('demandRisk', this.value)"><option value="all">ทุก Forecast Risk</option><option value="critical" ${STATE.filters.demandRisk==='critical'?'selected':''}>Critical</option><option value="high" ${STATE.filters.demandRisk==='high'?'selected':''}>High</option><option value="medium" ${STATE.filters.demandRisk==='medium'?'selected':''}>Medium</option><option value="ok" ${STATE.filters.demandRisk==='ok'?'selected':''}>OK</option></select>
    <div style="flex:1"></div><button onclick="exportCurrentPage()">↓ Export</button><button onclick="window.print()">🖶 Print</button>
  </div>`;
}
function demandTrendSeries(rows) {
  const actual = DEMAND_M_COLS.map((k,i)=>({label:'M'+String(i+1).padStart(2,'0'), value:rows.reduce((s,r)=>s+dVal(r,k),0), type:'Actual'}));
  const forecast = DEMAND_F_COLS.map((k,i)=>({label:'F'+String(i+1).padStart(2,'0'), value:rows.reduce((s,r)=>s+dVal(r,k),0), type:'Forecast'}));
  return actual.concat(forecast);
}
function demandGapRows(rows) {
  const list = rows.map(r => {
    const g = demandGapInfo(r);
    return { row:r, risk:g.level, recent3:g.last3, recent6:g.last6, actual:demandActualUnits(r), forecast:g.fc12, fcAvg3:g.fcAvg3, gapPct:g.gapPct, reason:g.reason };
  }).filter(x => x.risk !== 'ok');
  const rank = { critical:0, high:1, medium:2 };
  return list.sort((a,b) => (rank[a.risk] ?? 9) - (rank[b.risk] ?? 9) || b.recent3 - a.recent3 || b.actual - a.actual);
}
function demandTopRowsHtml(rows) {
  const top = rows.map(r=>({code:demandItemCode(r),name:demandItemName(r),cust:demandCustomer(r),units:demandActualUnits(r),revenue:demandRevenue(r)})).sort((a,b)=>b.units-a.units).slice(0,50);
  return top.map((r,i)=>`<tr><td>${i+1}</td><td><b>${r.code}</b><br><span class="txt-muted">${r.name}</span><br><span class="txt-muted">${r.cust}</span></td><td class="num">${fmtNum(r.units)}</td><td class="num">${fmtCur(r.revenue)}</td></tr>`).join('') || '<tr><td colspan="4"><div class="empty">ไม่มีข้อมูล</div></td></tr>';
}

function demandPagerHtml(kind, total, page, perPage) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  const from = total ? ((page - 1) * perPage + 1) : 0;
  const to = Math.min(page * perPage, total);
  const fn = kind === 'gap' ? 'gotoDemandGapPage' : 'gotoDemandDetailPage';
  return `<div class="pager">
    <div class="txt-muted">แสดง ${fmtNum(from)}-${fmtNum(to)} จาก ${fmtNum(total)}</div>
    <div>
      <button onclick="${fn}(1)" ${page<=1?'disabled':''}>«</button>
      <button onclick="${fn}(${page-1})" ${page<=1?'disabled':''}>‹</button>
      <span style="margin:0 8px;">หน้า ${page}/${pages}</span>
      <button onclick="${fn}(${page+1})" ${page>=pages?'disabled':''}>›</button>
      <button onclick="${fn}(${pages})" ${page>=pages?'disabled':''}>»</button>
    </div>
  </div>`;
}
function gotoDemandDetailPage(n) {
  const rows = demandRowsFiltered();
  const pages = Math.max(1, Math.ceil(rows.length / STATE.demandPageSize));
  STATE.demandDetailPage = Math.max(1, Math.min(n, pages));
  renderPage();
}
function gotoDemandGapPage(n) {
  const rows = demandGapRows(demandRowsFiltered());
  const pages = Math.max(1, Math.ceil(rows.length / STATE.demandPageSize));
  STATE.demandGapPage = Math.max(1, Math.min(n, pages));
  renderPage();
}
function demandGapTableHtml(risks) {
  const per = STATE.demandPageSize;
  const pages = Math.max(1, Math.ceil(risks.length / per));
  if (STATE.demandGapPage > pages) STATE.demandGapPage = pages;
  const start = (STATE.demandGapPage - 1) * per;
  const slice = risks.slice(start, start + per);
  const rows = slice.map((r,i)=>`<tr title="${String(r.reason||'').replace(/"/g,'&quot;')}">
    <td class="ctr">${start+i+1}</td>
    <td class="ctr">${demandRiskBadge(r.risk)}</td>
    <td><b>${demandItemCode(r.row)}</b></td>
    <td>${demandItemName(r.row)}</td>
    <td>${demandCustomer(r.row)}</td>
    <td class="num">${fmtNum(r.recent3)}</td>
    <td class="num">${fmtNum(r.recent6)}</td>
    <td class="num">${fmtNum(r.actual)}</td>
    <td class="num ${r.forecast===0?'txt-red':''}">${fmtNum(r.forecast)}</td>
    <td class="num ${r.gapPct>=70?'txt-red':''}">${fmtNum(r.gapPct)}%</td>
  </tr>`).join('') || '<tr><td colspan="10"><div class="empty">✅ ไม่พบรายการ Forecast Gap ในมุมมองนี้</div></td></tr>';
  return `<table class="tbl"><thead><tr><th class="ctr">#</th><th class="ctr">ระดับ</th><th>ItemCode</th><th>Item Name</th><th>Customer</th><th class="num">ขายล่าสุด 3M</th><th class="num">ขายล่าสุด 6M</th><th class="num">ขายรวม 24M</th><th class="num">Forecast 12M</th><th class="num">Gap %</th></tr></thead><tbody>${rows}</tbody></table>${demandPagerHtml('gap', risks.length, STATE.demandGapPage, per)}`;
}
function demandDetailTableHtml(rows) {
  const per = STATE.demandPageSize;
  const pages = Math.max(1, Math.ceil(rows.length / per));
  if (STATE.demandDetailPage > pages) STATE.demandDetailPage = pages;
  const start = (STATE.demandDetailPage - 1) * per;
  const slice = rows.slice(start, start + per);
  const body = slice.map(r=>`<tr>
    <td><b>${demandItemCode(r)}</b></td>
    <td>${demandItemName(r)}</td>
    <td class="ctr"><span class="cat-${demandProductCategory(r)}">${demandProductCategory(r)}</span></td>
    <td>${demandProductGroup(r)}</td>
    <td>${demandCustomer(r)}</td>
    <td class="num">${fmtCur(demandUnitPrice(r))}</td>
    <td class="num">${fmtNum(demandRecentUnits(r,3))}</td>
    <td class="num">${fmtNum(demandActualUnits(r))}</td>
    <td class="num">${fmtCur(demandRevenue(r))}</td>
    <td class="num">${fmtNum(demandForecastUnits(r))}</td>
    <td class="ctr">${demandRiskBadge(demandRisk(r))}</td>
    <td>${getField(r,['Remark'],'') || '-'}</td>
  </tr>`).join('') || '<tr><td colspan="12"><div class="empty">ไม่มีข้อมูล</div></td></tr>';
  return `<table class="tbl"><thead><tr><th>ItemCode</th><th>Item Name</th><th class="ctr">Category</th><th>Product Group</th><th>Customer</th><th class="num">Unit Price</th><th class="num">ขายล่าสุด 3M</th><th class="num">Actual 24M</th><th class="num">Revenue</th><th class="num">Forecast 12M</th><th class="ctr">Risk</th><th>Remark</th></tr></thead><tbody>${body}</tbody></table>${demandPagerHtml('detail', rows.length, STATE.demandDetailPage, per)}`;
}
function demandAlertSummaryHtml(risks) {
  const cCrit = risks.filter(x=>x.risk==='critical').length;
  const cHigh = risks.filter(x=>x.risk==='high').length;
  const cMed = risks.filter(x=>x.risk==='medium').length;
  if (!risks.length) return `<div class="fg-alert fg-alert-ok"><span class="fg-alert-icon">✓</span><div><div class="fg-alert-title">OK — ไม่พบ Forecast Gap</div><div class="fg-alert-body">ข้อมูล Forecast ในมุมมองนี้สอดคล้องกับยอดขายล่าสุด</div></div></div>`;
  return `<div class="fg-alert fg-alert-critical"><span class="fg-alert-icon">!</span><div><div class="fg-alert-title">Forecast Gap Alerts ทั้งหมด ${fmtNum(risks.length)} รายการ</div><div class="fg-alert-body">Critical ${fmtNum(cCrit)} · High ${fmtNum(cHigh)} · Medium ${fmtNum(cMed)} — เรียงลำดับจากความเสี่ยงสูงสุดและยอดขายล่าสุดมากสุด</div></div></div>`;
}

PAGES['demand-sales'] = () => {
  const rows = demandRowsFiltered();
  const allRows = STATE.data.demandSales || [];
  const totalSku = uniq(rows.map(demandItemCode)).length;
  const totalUnits = rows.reduce((s,r)=>s+demandActualUnits(r),0);
  const totalForecast = rows.reduce((s,r)=>s+demandForecastUnits(r),0);
  const revenue = rows.reduce((s,r)=>s+demandRevenue(r),0);
  const customers = uniq(rows.map(demandCustomer)).length;
  const risks = demandGapRows(rows);
  const byCat = aggregateDemand(rows, demandProductCategory, (r,k)=>k);
  const byGroup = aggregateDemand(rows, demandProductGroup, (r,k)=>k).slice(0,12);
  const byCustomer = aggregateDemand(rows, demandCustomer, (r,k)=>k).slice(0,10);
  const trend = demandTrendSeries(rows);
  const scope = [STATE.filters.demandCategory!=='all'?'Category '+STATE.filters.demandCategory:null, STATE.filters.productGroup!=='all'?STATE.filters.productGroup:null, STATE.filters.demandCustomer!=='all'?STATE.filters.demandCustomer:null].filter(Boolean).join(' · ') || 'All Products';
  $('main').innerHTML = `
    ${header('Demand Sales', 'วิเคราะห์ Demand ยอดขายย้อนหลัง 24 เดือน + Forecast 12 เดือน ตาม Logic จากไฟล์ Demand Sales HTML')}
    ${demandFilterBar(rows)}
    <div class="kpi-grid">
      ${kpiCard('Total SKU', fmtNum(totalSku), fmtNum(rows.length)+' customer-product rows', 'neutral')}
      ${kpiCard('Actual Units 24M', fmtNum(totalUnits), 'ยอดขายย้อนหลัง 24 เดือน', totalUnits>0?'up':'neutral')}
      ${kpiCard('Estimated Revenue', fmtCurK(revenue), 'Units × Unit Price', revenue>0?'up':'neutral')}
      ${kpiCard('Customers', fmtNum(customers), 'Unique customers', 'neutral')}
      ${kpiCard('Forecast 12M', fmtNum(totalForecast), 'เทียบ Annualized Last 3M: '+fmtNum(rows.reduce((s,r)=>s+demandRecentUnits(r,3),0)*4), totalForecast >= rows.reduce((s,r)=>s+demandRecentUnits(r,3),0)*4*0.7 ? 'up' : 'down')}
      ${kpiCard('Forecast Gap Alerts', fmtNum(risks.length), risks.filter(r=>r.risk==='critical').length+' Critical', risks.length?'down':'up')}
    </div>
    <div class="highlight-box">
      <div class="hl-label">Demand Scope</div><div class="hl-value" style="font-size:26px;">${scope}</div>
      <div style="font-size:12px;opacity:.8;margin-top:4px;">Data source: Demand Sales.xlsx · ${fmtNum(allRows.length)} rows loaded · Dashboard logic keeps actual M_01-M_24 and forecast F_01-F_12.</div>
    </div>
    <div class="grid-2-equal">
      <div class="card"><div class="card-title">Product Category Mix</div><div class="chart-wrap"><canvas id="chDemandCat"></canvas></div></div>
      <div class="card"><div class="card-title">Top Product Group by Actual Units</div><div class="chart-wrap"><canvas id="chDemandGroup"></canvas></div></div>
    </div>
    <div class="card"><div class="card-title">Actual 24M + Forecast 12M Trend</div><div class="chart-wrap"><canvas id="chDemandTrend"></canvas></div></div>
    <div class="grid-2-equal">
      <div class="card"><div class="card-title">Top 10 Customers by Units</div><div class="chart-wrap"><canvas id="chDemandCustomer"></canvas></div></div>
      <div class="card"><div class="card-title">Top 50 Customer + Product</div><div style="max-height:380px;overflow:auto;"><table class="tbl"><thead><tr><th>#</th><th>Customer + SKU</th><th class="num">Units</th><th class="num">Revenue</th></tr></thead><tbody>${demandTopRowsHtml(rows)}</tbody></table></div></div>
    </div>
    <div class="card" style="border-left:4px solid var(--red);">
      <div class="card-title">Forecast Gap Alerts · รายการสินค้าที่ Forecast ไม่มี/น้อย แต่มียอดขายล่าสุด</div>
      ${demandAlertSummaryHtml(risks)}
      ${demandGapTableHtml(risks)}
    </div>
    <div class="card">
      <div class="card-title">Demand Sales Detail</div>
      ${demandDetailTableHtml(rows)}
    </div>`;
  makeChart('chDemandCat', {type:'doughnut',data:{labels:byCat.map(r=>r.name),datasets:[{data:byCat.map(r=>r.actual),backgroundColor:['#003366','#1D9E75','#D89400','#B94A48','#7AA4CC']}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom'},tooltip:{callbacks:{label:c=>c.label+': '+fmtNum(c.parsed)}}}}});
  makeChart('chDemandGroup', {type:'bar',data:{labels:byGroup.map(r=>String(r.name).slice(0,24)),datasets:[{label:'Actual Units',data:byGroup.map(r=>r.actual),backgroundColor:'#003366',borderRadius:6}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{y:{ticks:{callback:v=>fmtNum(v)}},x:{grid:{display:false}}}}});
  makeChart('chDemandTrend', {type:'line',data:{labels:trend.map(r=>r.label),datasets:[{label:'Actual',data:trend.map(r=>r.type==='Actual'?r.value:null),borderColor:'#003366',backgroundColor:'rgba(0,51,102,.08)',fill:true,tension:.25},{label:'Forecast',data:trend.map(r=>r.type==='Forecast'?r.value:null),borderColor:'#D89400',backgroundColor:'rgba(216,148,0,.08)',borderDash:[6,4],fill:true,tension:.25}]},options:{responsive:true,maintainAspectRatio:false,plugins:{tooltip:{callbacks:{label:c=>c.dataset.label+': '+fmtNum(c.parsed.y)}}},scales:{y:{ticks:{callback:v=>fmtNum(v)}},x:{grid:{display:false}}}}});
  makeChart('chDemandCustomer', {type:'bar',data:{labels:byCustomer.map(r=>String(r.name).slice(0,28)),datasets:[{label:'Units',data:byCustomer.map(r=>r.actual),backgroundColor:'#185FA5',borderRadius:6}]},options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{ticks:{callback:v=>fmtNum(v)}}}}});
};

/* ---- Reports ---- */
PAGES['reports'] = () => {
  const NAV = buildNav();
  $('main').innerHTML = `
    ${header('Reports', 'รายการรายงานทั้งหมด · คลิกเพื่อเปิด')}
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">
      ${NAV.filter(n=>n.group).flatMap(g => g.items.map(it => `
        <div class="card" style="cursor:pointer;margin:0;" onclick="navigate('${it.id}')">
          <div style="font-size:11px;color:#888;">${g.group}</div>
          <div style="font-size:14px;font-weight:500;margin-top:4px;">${it.label}</div>
          <div style="font-size:11px;color:#888;margin-top:8px;">เปิดรายงาน →</div>
        </div>
      `)).join('')}
    </div>`;
};

/* ---- Settings ---- */
PAGES['settings'] = () => {
  const role = CONFIG.roles[STATE.user.role];
  const sourceRows = Object.entries(CONFIG.dataSources).map(([id, src]) => {
    const status = STATE.sourceStatus[id] || {};
    const accessible = role.sources.includes(id);
    let statusBadge;
    if (!accessible) statusBadge = '<span class="badge gray">No Access</span>';
    else if (status.error) statusBadge = '<span class="badge bad">Error</span>';
    else if (status.loading) statusBadge = '<span class="badge warn">Loading</span>';
    else if (status.lastSync) statusBadge = '<span class="badge ok">Loaded</span>';
    else statusBadge = '<span class="badge gray">Not Loaded</span>';
    const freq = src.refreshMinutes === 0 ? 'ไม่ refresh' : src.refreshMinutes >= 1440 ? `ทุก ${src.refreshMinutes/1440} วัน` : src.refreshMinutes >= 60 ? `ทุก ${src.refreshMinutes/60} ชม.` : `ทุก ${src.refreshMinutes} นาที`;
    return `<tr>
      <td>${src.icon} ${src.label}</td>
      <td><code style="font-size:11px;">${src.file}</code></td>
      <td class="ctr">${freq}</td>
      <td>${status.lastSync ? status.lastSync.toLocaleString('th-TH') : '-'}</td>
      <td class="ctr">${statusBadge}</td>
    </tr>`;
  }).join('');
  $('main').innerHTML = `
    ${header('Settings', 'ข้อมูลระบบและการตั้งค่า')}
    <div class="card">
      <div class="card-title">ข้อมูลผู้ใช้</div>
      <table class="tbl"><tbody>
        <tr><td style="width:40%;color:#888;">ผู้ใช้</td><td><b>${STATE.user.displayName}</b> (${STATE.user.username})</td></tr>
        <tr><td style="color:#888;">Role</td><td>${role.label} (<code>${STATE.user.role}</code>)</td></tr>
        <tr><td style="color:#888;">สิทธิ์</td><td>${role.sources.map(s => CONFIG.dataSources[s].icon + ' ' + CONFIG.dataSources[s].label).join(' · ')}</td></tr>
        <tr><td style="color:#888;">Export</td><td>${role.canExport ? '<span class="badge ok">ได้</span>' : '<span class="badge gray">ไม่ได้</span>'}</td></tr>
      </tbody></table>
    </div>
    <div class="card">
      <div class="card-title">สถานะ Data Sources</div>
      <table class="tbl"><thead><tr><th>Source</th><th>File</th><th class="ctr">Refresh</th><th>Last Sync</th><th class="ctr">สถานะ</th></tr></thead>
      <tbody>${sourceRows}</tbody></table>
      <div style="margin-top:12px;text-align:right;">
        <button onclick="refreshAllSources()" style="padding:6px 16px;font-size:12px;background:#185FA5;color:#fff;border:none;border-radius:4px;cursor:pointer;">↻ Refresh ทั้งหมด</button>
      </div>
    </div>
    <div class="card">
      <div class="card-title">วิธีแก้ไขการตั้งค่า</div>
      <div style="font-size:13px;line-height:1.8;color:#5F5E5A;">
        เปิดไฟล์ <code>config.js</code> ด้วย Notepad แล้วแก้ไข:<br>
        · <b>companyName</b> — ชื่อบริษัท<br>
        · <b>users</b> — เพิ่ม/ลบผู้ใช้<br>
        · <b>roles</b> — ปรับสิทธิ์<br>
        · <b>dataSources</b> — เปลี่ยน path / ความถี่ refresh
      </div>
    </div>`;
};

/* FINAL_PURCHASE_OVERRIDE_V2 */
function finalPurchaseRows(key, dateKey) {
  let rows = normalizePurchaseRows(STATE.data[key] || []);
  rows = applyPeriodFilter(rows, dateKey || 'Posting Date');
  rows = applyBranchFilter(rows);
  rows = applyWarehouseFilter(rows);
  rows = applyProductGroupFilter(rows);
  return applySearchFilter(rows, ['VendorName','VendorCode','Customer/Vendor Name','Customer/Vendor Code','ItemName','Item Description','ItemCode','Item No.','ProductGroup','ProductGroupName','Document Number','PONo','GRPONo','Warehouse Code']);
}
function finalValidPurchaseProduct(r) {
  const code = String(itemCodeOf(r)||'').trim();
  const name = String(itemNameOf(r)||'').trim();
  if (!code || ['-','null','undefined','0','ไม่ระบุ'].includes(code.toLowerCase())) return false;
  if (/^(FA-|EX-|SERVICE|SV|SRV|VAT|TAX)/i.test(code)) return false;
  if (/ภาษี|vat|tax|withholding|หัก ณ ที่จ่าย|สินทรัพย์|ค่าจ้าง|ค่าใช้จ่ายในการนำเข้า|ค่าอากร/i.test(name)) return false;
  return purchaseAmountOf(r) !== 0 || purchaseQtyOf(r) !== 0;
}
function finalPurchaseAgg(rows, keyFn, nameFn) {
  const map = {};
  rows.forEach(r => {
    const key = String(keyFn(r)||'ไม่ระบุ');
    if (!map[key]) map[key] = { key, name:nameFn?nameFn(r,key):key, total:0, qty:0, docCount:0, docs:new Set() };
    map[key].total += purchaseAmountOf(r);
    map[key].qty += purchaseQtyOf(r);
    const doc = String(getField(r,['Document Number','DocNum','PONo','GRPONo'],''));
    if (doc && !map[key].docs.has(doc)) { map[key].docs.add(doc); map[key].docCount++; }
  });
  return contributionRows(Object.values(map).sort((a,b)=>b.total-a.total), 'total');
}
function finalPurchaseByMonth(rows) {
  const map = {};
  rows.forEach(r => {
    const m = monthKeyOf(r, 'Posting Date');
    if (!m) return;
    if (!map[m]) map[m] = { month:m, total:0, qty:0, docs:new Set() };
    map[m].total += purchaseAmountOf(r);
    map[m].qty += purchaseQtyOf(r);
    const doc = String(getField(r,['Document Number','DocNum','PONo','GRPONo'],''));
    if (doc) map[m].docs.add(doc);
  });
  return Object.values(map).map(r=>({...r, docCount:r.docs.size})).sort((a,b)=>a.month.localeCompare(b.month));
}
function finalBarChart(rows, label) {
  return {type:'bar',data:{labels:rows.map(r=>String(r.name).slice(0,30)),datasets:[{label:label||'ยอดซื้อ',data:rows.map(r=>r.total||r.val||0),backgroundColor:'#003366',borderRadius:8}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{backgroundColor:'#002850',padding:12,callbacks:{label:c=>(label||'ยอดซื้อ')+': '+fmtCur(c.parsed.y)}}},scales:{y:{ticks:{callback:v=>fmtCurK(v)}},x:{grid:{display:false}}}}};
}
function finalMonthChart(rows) {
  return {type:'bar',data:{labels:rows.map(r=>shortMonthLabel(r.month)),datasets:[{type:'bar',label:'ยอดซื้อ',data:rows.map(r=>r.total),backgroundColor:'rgba(0,51,102,.72)',borderRadius:8,yAxisID:'y'},{type:'line',label:'จำนวนเอกสาร',data:rows.map(r=>r.docCount),borderColor:'#D89400',backgroundColor:'#D89400',tension:.35,pointRadius:4,yAxisID:'y1'}]},options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{tooltip:{backgroundColor:'#002850',padding:12,callbacks:{label:c=>c.dataset.label==='จำนวนเอกสาร'?c.dataset.label+': '+fmtNum(c.parsed.y):c.dataset.label+': '+fmtCur(c.parsed.y)}}},scales:{y:{position:'left',ticks:{callback:v=>fmtCurK(v)}},y1:{position:'right',grid:{drawOnChartArea:false},ticks:{callback:v=>fmtNum(v)}},x:{grid:{display:false}}}}};
}
PAGES['purchase-dashboard'] = () => PAGES['purchase-summary']();
PAGES['purchase-summary'] = () => {
  const summary = finalPurchaseRows('purchaseSummary','Posting Date');
  const poOpen = finalPurchaseRows('purchaseOrderOpen','ExpectedReceiveDate');
  const grpo = finalPurchaseRows('goodsReceiptPO','Posting Date');
  const productRows = summary.filter(finalValidPurchaseProduct);
  const vendors = finalPurchaseAgg(summary, vendorCodeOf, r=>vendorNameOf(r));
  const products = finalPurchaseAgg(productRows, itemCodeOf, r=>itemNameOf(r));
  const groups = finalPurchaseAgg(productRows, purchaseProductGroupOf, (r,k)=>k).filter(r=>r.key && r.key !== '-' && r.key !== 'ไม่ระบุ').slice(0,10);
  const months = finalPurchaseByMonth(summary);
  const total = summary.reduce((t,r)=>t+purchaseAmountOf(r),0);
  const qty = summary.reduce((t,r)=>t+purchaseQtyOf(r),0);
  const today = new Date(new Date().toDateString());
  const poOverdue = poOpen.filter(r=>{const d=parseExcelDate(purchaseDocDateOf(r)); return d && d<today;});
  $('main').innerHTML = `${header('Purchase Summary','Final UI + Performance · แสดงข้อมูลจากไฟล์ Purchase ครบตาม Filter')}${filterBar({source:'purchaseSummary', warehouse:true, productGroup:true, salesperson:false, search:true})}<div class="kpi-grid">${kpiCard('Purchase Amount',fmtCurK(total),fmtNum(summary.length)+' รายการ','neutral')}${kpiCard('Purchase Qty',fmtNum(qty),'รวมจำนวนซื้อ','neutral')}${kpiCard('Top Vendor',vendors[0]?.name||'-',vendors[0]?fmtCurK(vendors[0].total):'','up')}${kpiCard('Top Purchased Product',products[0]?.name||'-',products[0]?'มูลค่า '+fmtCurK(products[0].total)+' · Qty '+fmtNum(products[0].qty):'','up')}${kpiCard('PO ค้างรับ',fmtNum(poOpen.length),fmtCurK(poOpen.reduce((t,r)=>t+purchaseAmountOf(r),0)),poOpen.length?'down':'up')}${kpiCard('PO Overdue',fmtNum(poOverdue.length),fmtCurK(poOverdue.reduce((t,r)=>t+purchaseAmountOf(r),0)),poOverdue.length?'down':'up')}${kpiCard('GRPO รับของแล้ว',fmtNum(grpo.length),fmtCurK(grpo.reduce((t,r)=>t+purchaseAmountOf(r),0)),'up')}</div><div class="grid-2"><div class="card"><div class="card-title">Purchase Trend by Month <span class="card-sub">ตามช่วงเวลาที่ Filter</span></div><div class="chart-wrap"><canvas id="chFinalPurMonth"></canvas></div></div><div class="card"><div class="card-title">Top 10 Purchased Product by Amount</div><div class="chart-wrap"><canvas id="chFinalPurProd"></canvas></div></div></div><div class="grid-2"><div class="card"><div class="card-title">Top 10 Vendor</div><div class="chart-wrap"><canvas id="chFinalPurVendor"></canvas></div></div><div class="card"><div class="card-title">Purchase by Product Group</div><div class="chart-wrap"><canvas id="chFinalPurGroup"></canvas></div></div></div><div class="card"><div class="card-title">Purchase Detail <span class="card-sub">${fmtNum(summary.length)} รายการ</span></div>${tableRender(summary,[{label:'วันที่',render:r=>fmtDate(purchaseDocDateOf(r))},{label:'เลขที่เอกสาร',render:r=>getField(r,['Document Number','DocNum'],'-')},{label:'Vendor',render:r=>vendorNameOf(r)},{label:'รหัสสินค้า',render:r=>itemCodeOf(r)},{label:'รายการ',render:r=>itemNameOf(r)},{label:'ประเภทสินค้า',render:r=>purchaseProductGroupOf(r)},{label:'คลัง',render:r=>warehouseOf(r)},{label:'Qty',num:true,render:r=>fmtNum(purchaseQtyOf(r))},{label:'มูลค่า',num:true,render:r=>fmtCur(purchaseAmountOf(r))}])}</div>`;
  makeChart('chFinalPurMonth', finalMonthChart(months));
  makeChart('chFinalPurProd', finalBarChart(products.slice(0,10),'ยอดซื้อ'));
  makeChart('chFinalPurVendor', finalBarChart(vendors.slice(0,10),'ยอดซื้อ'));
  makeChart('chFinalPurGroup', finalBarChart(groups.slice(0,10),'ยอดซื้อ'));
};
PAGES['purchase-vendor'] = () => {
  const rows = finalPurchaseRows('purchaseSummary','Posting Date');
  const data = finalPurchaseAgg(rows, vendorCodeOf, r=>vendorNameOf(r));
  $('main').innerHTML = `${header('Purchase by Vendor','วิเคราะห์ยอดซื้อรายเจ้าหนี้ / Vendor Ranking / Contribution')}${filterBar({source:'purchaseSummary', warehouse:true, productGroup:true, salesperson:false, search:true})}<div class="kpi-grid">${kpiCard('Vendors',fmtNum(data.length),'จำนวน Vendor','neutral')}${kpiCard('Purchase Amount',fmtCurK(data.reduce((t,r)=>t+r.total,0)),fmtNum(rows.length)+' รายการ','neutral')}${kpiCard('Top Vendor',data[0]?.name||'-',data[0]?fmtCurK(data[0].total):'','up')}${kpiCard('Avg / Vendor',fmtCurK(data.length?data.reduce((t,r)=>t+r.total,0)/data.length:0),'','neutral')}</div><div class="grid-2"><div class="card"><div class="card-title">Top 10 Vendor by Purchase Amount</div><div class="chart-wrap"><canvas id="chFinalVendorTop"></canvas></div></div><div class="card"><div class="card-title">Vendor Contribution</div><div class="chart-wrap"><canvas id="chFinalVendorContrib"></canvas></div></div></div><div class="card"><div class="card-title">Vendor Performance Table</div>${tableRender(data,[{label:'Vendor Code',key:'key'},{label:'Vendor Name',key:'name'},{label:'จำนวนเอกสาร',num:true,render:r=>fmtNum(r.docCount)},{label:'Qty',num:true,render:r=>fmtNum(r.qty)},{label:'ยอดซื้อ',num:true,render:r=>fmtCur(r.total)},{label:'Contribution',num:true,render:r=>r.contribution.toFixed(1)+'%'}])}</div>`;
  makeChart('chFinalVendorTop', finalBarChart(data.slice(0,10),'ยอดซื้อ'));
  makeChart('chFinalVendorContrib',{type:'doughnut',data:{labels:data.slice(0,8).map(r=>r.name),datasets:[{data:data.slice(0,8).map(r=>r.total),backgroundColor:['#003366','#185FA5','#1D9E75','#D89400','#C94B40','#6B7280','#4D94DB','#8B5A00'],borderColor:'#fff',borderWidth:3}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom'},tooltip:{callbacks:{label:c=>c.label+': '+fmtCur(c.parsed)}}}}});
};
PAGES['purchase-product'] = () => {
  const rows = finalPurchaseRows('purchaseSummary','Posting Date').filter(finalValidPurchaseProduct);
  const data = finalPurchaseAgg(rows, itemCodeOf, r=>itemNameOf(r));
  const groups = finalPurchaseAgg(rows, purchaseProductGroupOf, (r,k)=>k).filter(r=>r.name&&r.name!=='-').slice(0,10);
  $('main').innerHTML = `${header('Purchase by Product','วิเคราะห์สินค้าที่ซื้อ Qty / Amount / Product Group')}${filterBar({source:'purchaseSummary', warehouse:true, productGroup:true, salesperson:false, search:true})}<div class="kpi-grid">${kpiCard('Products',fmtNum(data.length),'จำนวนสินค้า','neutral')}${kpiCard('Purchase Amount',fmtCurK(data.reduce((t,r)=>t+r.total,0)),'','neutral')}${kpiCard('Purchase Qty',fmtNum(data.reduce((t,r)=>t+r.qty,0)),'','neutral')}${kpiCard('Top Product',data[0]?.name||'-',data[0]?'มูลค่า '+fmtCurK(data[0].total)+' · Qty '+fmtNum(data[0].qty):'','up')}</div><div class="grid-2"><div class="card"><div class="card-title">Top 10 Product by Amount</div><div class="chart-wrap"><canvas id="chFinalProductTop"></canvas></div></div><div class="card"><div class="card-title">Purchase by Product Group</div><div class="chart-wrap"><canvas id="chFinalProductPg"></canvas></div></div></div><div class="card"><div class="card-title">Product Purchase Table</div>${tableRender(data,[{label:'Item Code',key:'key'},{label:'Item Name',key:'name'},{label:'จำนวนเอกสาร',num:true,render:r=>fmtNum(r.docCount)},{label:'Qty',num:true,render:r=>fmtNum(r.qty)},{label:'ยอดซื้อ',num:true,render:r=>fmtCur(r.total)},{label:'Contribution',num:true,render:r=>r.contribution.toFixed(1)+'%'}])}</div>`;
  makeChart('chFinalProductTop', finalBarChart(data.slice(0,10),'ยอดซื้อ'));
  makeChart('chFinalProductPg', finalBarChart(groups.slice(0,10),'ยอดซื้อ'));
};

/* ============================================================
   INIT
   ============================================================ */
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initLogin);
} else {
  initLogin();
}
