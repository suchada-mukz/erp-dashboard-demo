/* ============================================================
   ERP Dashboard V2 - Configuration
   รองรับหลายไฟล์ + Role-based Access + Update ความถี่ต่างกัน
   ============================================================ */

const CONFIG = {
  /* -------- ชื่อบริษัท / Title -------- */
  companyName: "Kings Brite Co.,ltd.",
  dashboardTitle: "SAP Dashboard",
  subtitle: "SAP B1 Reporting System",

  /* -------- Data Sources --------
     แต่ละกลุ่มเป็นไฟล์แยก มี refreshMinutes ของตัวเอง
     refreshMinutes: 60 = 1ชม, 240 = 4ชม, 1440 = 24ชม, 0 = ไม่ refresh
  */
  dataSources: {
    overviewSummary: {
      file: "./data/overview_summary.packed.json",
      packed: "./data/overview_summary.packed.json",
      refreshMinutes: 60,
      icon: "▦",
      label: "Overview Summary",
      sheets: {
        salesSummary: "salesSummary",
        arAging: "arAging",
        apAging: "apAging",
        stockSummary: "stockSummary",
        pendingSO: "pendingSO",
        purchaseSummary: "purchaseSummary",
        purchaseOrderOpen: "purchaseOrderOpen",
        productionPlan: "productionPlan",
      }
    },
    sales: {
      file: "./data/sales.xlsx",
      packed: "./data/sales.packed.json",
      refreshMinutes: 60,
      icon: "▲",
      label: "Sales",
      sheets: {
        salesSummary:   "Sales Summary",
        salesByProduct: "Sales by Customer-Product -Sale",
      }
    },
    salesDemand: {
      file: "./data/demand_sales.xlsx",
      packed: "./data/demand_sales.packed.json",
      refreshMinutes: 60,
      icon: "◇",
      label: "Demand Sales",
      sheets: {
        demandSales: "Kingsbrite_Template",
      }
    },
    finance: {
      file: "./data/finance.xlsx",
      packed: "./data/finance.packed.json",
      refreshMinutes: 1440,
      icon: "◈",
      label: "Finance",
      sheets: {
        arAging:    "AR Aging",
        apAging:    "AP Aging",
        collection: "Collection Summary",
        payment:    "Payment Summary",
      }
    },
    inventory: {
      file: "./data/inventory.xlsx",
      packed: "./data/inventory.packed.json",
      refreshMinutes: 240,
      icon: "▣",
      label: "Inventory",
      sheets: {
        stockSummary:  " Stock Summary+Inventory Value",
        lowStock:      "Low Stock Alert",
        stockMovement: "Stock Movement (เข้า-ออก คลัง)",
      }
    },
    operations: {
      file: "./data/operations.xlsx",
      packed: "./data/operations.packed.json",
      refreshMinutes: 60,
      icon: "◐",
      label: "Operations",
      sheets: {
        pendingSO:      "Pending Process SO ที่ยังไม่ส่ง",
        deliveryStatus: "Delivery Status",
      }
    },
    master: {
      file: "./data/branch_master.xlsx",
      packed: "./data/master.packed.json",
      refreshMinutes: 1440,
      icon: "◆",
      label: "Branch Master",
      sheets: {
        branchMaster: "Branch_Master",
      }
    },
    purchase: {
      file: "./data/purchase.xlsx",
      packed: "./data/purchase.packed.json",
      refreshMinutes: 60,
      icon: "▼",
      label: "Purchase",
      sheets: {
        purchaseSummary: "Purchase_Summary",
        purchaseByVendor: "Purchase_By_Vendor",
        purchaseByProduct: "Purchase_By_Product",
        purchaseOrderOpen: "Purchase_Order_Open",
        goodsReceiptPO: "Goods_Receipt_PO",
      }
    },
    planning: {
      file: "./data/production_planning.xlsx",
      packed: "./data/planning.packed.json",
      refreshMinutes: 60,
      icon: "◉",
      label: "Planning",
      sheets: {
        productionPlan: "Production Planning Expected Re",
        productionComponents: "Production Order + Component De",
      }
    },
  },

  /* -------- Role-based Access Control -------- */
  roles: {
    admin: {
      label: "ผู้ดูแลระบบ",
      sources: ["overviewSummary", "sales", "salesDemand", "finance", "inventory", "operations", "purchase", "planning", "master"],
      canExport: true,
    },
    finance: {
      label: "ฝ่ายบัญชี/การเงิน",
      sources: ["overviewSummary", "finance", "purchase", "master"],
      canExport: true,
    },
    sales: {
      label: "ฝ่ายขาย",
      sources: ["overviewSummary", "sales", "salesDemand", "operations", "master"],
      canExport: true,
    },
    store: {
      label: "ฝ่ายคลังสินค้า",
      sources: ["overviewSummary", "inventory", "operations", "planning", "master"],
      canExport: true,
    },
    viewer: {
      label: "ผู้ดูรายงาน",
      sources: ["overviewSummary", "sales", "salesDemand", "finance", "inventory", "operations", "purchase", "planning", "master"],
      canExport: false,
    },
  },

  /* -------- Users / Login -------- */
  users: [
    { username: "admin",    password: "admin123",    displayName: "Administrator", role: "admin" },
    { username: "manager",  password: "mgr123",      displayName: "ผู้บริหาร",      role: "admin" },
    { username: "finance",  password: "finance123",  displayName: "ฝ่ายบัญชี",      role: "finance" },
    { username: "sales",    password: "sales123",    displayName: "ฝ่ายขาย",       role: "sales" },
    { username: "store",    password: "store123",    displayName: "ฝ่ายคลัง",       role: "store" },
    { username: "viewer",   password: "viewer123",   displayName: "ผู้ดูรายงาน",    role: "viewer" },
  ],

  /* -------- Mapping: Page → Data Source -------- */
  pageToSource: {
    'overview':           ['overviewSummary', 'master'],
    'sales-summary':      ['sales', 'master'],
    'sales-customer':     ['sales', 'master'],
    'sales-product':      ['sales', 'master'],
    'sales-salesperson':  ['sales', 'master'],
    'sales-trend':        ['sales', 'master'],
    'demand-sales':       ['salesDemand', 'master'],
    'ar-aging':           ['finance', 'master'],
    'ap-aging':           ['finance', 'master'],
    'collection':         ['finance', 'master'],
    'payment':            ['finance', 'master'],
    'stock-summary':      ['inventory', 'master'],
    'stock-movement':     ['inventory', 'master'],
    'low-stock':          ['inventory', 'master'],
    'inv-value':          ['inventory', 'master'],
    'pending':            ['operations', 'master'],
    'delivery':           ['operations', 'master'],
    'purchase-dashboard': ['purchase', 'master'],
    'purchase-summary':   ['purchase', 'master'],
    'purchase-vendor':    ['purchase', 'master'],
    'purchase-product':   ['purchase', 'master'],
    'purchase-po-open':   ['purchase', 'master'],
    'purchase-grpo':      ['purchase', 'master'],
    'planning-dashboard': ['planning', 'master'],
    'planning-receipts':  ['planning', 'master'],
    'production-components': ['planning', 'master'],
    'reports':            ['master'],
    'settings':           ['master'],
  },

  /* -------- Currency Format -------- */
  currency: "THB",
  currencySymbol: "฿",
  locale: "th-TH",
};