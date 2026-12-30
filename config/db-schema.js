// Shared data schemas and sheet/table definitions across modules
export const CANONICAL_TABLES = Object.freeze({
  MENU_ITEMS: { columns: ["id", "code", "name", "category", "station", "price", "active", "available", "description"] },
  TABS: { columns: ["id", "code", "location", "customer", "status", "operator", "openedAt", "openedAtLabel"] },
  ORDERS: { columns: ["id", "tabId", "tabCode", "location", "itemId", "itemName", "station", "qty", "price", "notes", "status", "operator", "createdAt"] },
  KITCHEN_ORDERS: { columns: ["id", "orderId", "source", "tabCode", "location", "itemName", "station", "qty", "notes", "status", "createdAt", "createdAtLabel", "updatedAt"] },
  CANCELLATIONS: { columns: ["id", "orderId", "tabCode", "location", "itemName", "qty", "amount", "reason", "operator", "createdAt"] },
  FINANCIAL_ENTRIES: { columns: ["id", "origin", "channel", "referenceCode", "location", "customer", "phone", "address", "deliveryFee", "paymentMethod", "amount", "status", "operator", "createdAt", "settledAt"] },
  INVENTORY_ITEMS: { columns: ["id", "name", "area", "unit", "quantity", "minQuantity", "unitCost", "updatedAt"] },
  INVENTORY_MOVEMENTS: { columns: ["id", "supplyId", "itemName", "unit", "type", "quantity", "resultingQuantity", "reason", "operator", "createdAt"] },
  TECHNICAL_RECIPES: { columns: ["id", "name", "station", "yieldQty", "targetCmv", "salePrice", "ingredients", "prepNotes", "updatedAt"] },
  SYSTEM_USERS: { columns: ["id", "operator", "role", "pin", "canAccessAdminPanel", "canManageMenu", "canSettleFinance", "canResetTestDb", "canManageUsers", "active"] },
  AUDIT_LOGS: { columns: ["id", "timestamp", "createdAt", "operator", "module", "action", "details"] }
});

export const DB_SCHEMA = Object.freeze({
  recipes: {
    sheetName: "DB_FICHAS",
    primaryKey: "id",
    columns: ["id", "name", "type", "category", "prepTime", "shelfLife", "createdAt", "updatedAt", "notes", "ingredients", "prepSteps", "imageUrl"],
    fields: ["id", "name", "type", "category", "prepTime", "shelfLife", "createdAt", "updatedAt", "notes", "ingredients", "prepSteps", "imageUrl"],
    ingredientLineSeparator: "|",
    uppercaseKeys: ["name", "type", "category", "notes", "ingredients", "prepSteps"]
  },

  inventory: {
    sheetName: "DB_INVENTORY",
    primaryKey: "itemId",
    columns: ["itemId", "name", "unit", "currentStock", "minStock", "lastMovementAt", "purchaseAlert"],
    fields: ["itemId", "name", "unit", "currentStock", "minStock", "lastMovementAt", "purchaseAlert"],
    movementsSheetName: "DB_INVENTORY_MOVEMENTS",
    uppercaseKeys: ["name", "unit", "purchaseAlert"]
  },

  kitchenKds: {
    sheetName: "DB_KITCHEN_ORDERS",
    primaryKey: "orderId",
    columns: ["orderId", "tableOrOrderRef", "channel", "itemsSummary", "status", "createdAt", "targetMinutes"],
    fields: ["orderId", "tableOrOrderRef", "channel", "itemsSummary", "status", "createdAt", "targetMinutes"],
    statuses: ["PENDING", "PREPARING", "READY", "DELIVERED", "CANCELLED"]
  },

  service: {
    sheetName: "DB_ORDERS",
    primaryKey: "orderId",
    columns: ["orderId", "tableOrOrderRef", "channel", "paymentMethod", "totalAmount", "status", "cashSessionId", "createdAt"],
    fields: ["orderId", "tableOrOrderRef", "channel", "paymentMethod", "totalAmount", "status", "cashSessionId", "createdAt"],
    cashSessionsSheetName: "DB_CASH_SESSIONS"
  },

  pos: {
    sheetName: "DB_POS_ORDERS",
    primaryKey: "posOrderId",
    columns: ["posOrderId", "posMode", "channel", "customerName", "customerPhone", "deliveryAddress", "deliveryFee", "paymentMethod", "totalAmount", "status", "operator", "createdAt"],
    fields: ["posOrderId", "posMode", "channel", "customerName", "customerPhone", "deliveryAddress", "deliveryFee", "paymentMethod", "totalAmount", "status", "operator", "createdAt"],
    modes: ["COUNTER", "DELIVERY"],
    statuses: ["PENDING", "PREPARING", "READY", "DELIVERED", "CANCELLED"],
    uppercaseKeys: ["posMode", "channel", "customerName", "customerPhone", "deliveryAddress", "paymentMethod", "status", "operator"]
  },

  finance: {
    sheetName: "DB_FINANCE_LEDGER",
    primaryKey: "entryId",
    columns: ["entryId", "entryType", "category", "description", "amount", "paymentMethod", "status", "entryDate"],
    fields: ["entryId", "entryType", "category", "description", "amount", "paymentMethod", "status", "entryDate"],
    uppercaseKeys: ["entryType", "category", "description", "status"]
  },

  users: {
    sheetName: "DB_USERS",
    primaryKey: "operatorId",
    columns: ["operatorId", "operator", "role", "pinCode", "status", "permissions", "updatedAt"],
    fields: ["operatorId", "operator", "role", "pinCode", "status", "permissions", "updatedAt"],
    auditSheetName: "DB_AUDIT_LOG",
    auditPrimaryKey: "auditId",
    auditFields: ["auditId", "actor", "action", "target", "detail", "createdAt"],
    uppercaseKeys: ["operator", "role", "status", "permissions"]
  },

  reports: {
    printQueueSheetName: "DB_PRINT_QUEUE",
    primaryKey: "jobId",
    columns: ["jobId", "receiptType", "printerTarget", "refCode", "operator", "status", "createdAt"],
    fields: ["jobId", "receiptType", "printerTarget", "refCode", "operator", "status", "createdAt"],
    statuses: ["QUEUED", "PRINTED"],
    uppercaseKeys: ["receiptType", "printerTarget", "refCode", "operator", "status"]
  }
});
