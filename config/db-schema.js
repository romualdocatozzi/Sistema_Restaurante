// Shared data schemas and sheet/table definitions across modules
export const DB_SCHEMA = Object.freeze({
  recipes: {
    sheetName: "DB_FICHAS",
    primaryKey: "id",
    fields: [
      "id",
      "name",
      "type",
      "category",
      "prepTime",
      "shelfLife",
      "createdAt",
      "updatedAt",
      "notes",
      "ingredients",
      "prepSteps",
      "imageUrl"
    ],
    // Format expected per line inside `ingredients`: NAME | QTY | UNIT
    ingredientLineSeparator: "|",
    uppercaseKeys: ["name", "type", "category", "notes", "ingredients", "prepSteps"]
  },

  inventory: {
    sheetName: "DB_INVENTORY",
    primaryKey: "itemId",
    fields: [
      "itemId",
      "name",
      "unit",
      "currentStock",
      "minStock",
      "lastMovementAt",
      "purchaseAlert"
    ],
    movementsSheetName: "DB_INVENTORY_MOVEMENTS",
    uppercaseKeys: ["name", "unit", "purchaseAlert"]
  },

  kitchenKds: {
    sheetName: "DB_KITCHEN_ORDERS",
    primaryKey: "orderId",
    fields: [
      "orderId",
      "tableOrOrderRef",
      "channel",
      "itemsSummary",
      "status",
      "createdAt",
      "targetMinutes"
    ],
    statuses: ["PENDING", "PREPARING", "READY", "DELIVERED", "CANCELLED"]
  },

  service: {
    sheetName: "DB_ORDERS",
    primaryKey: "orderId",
    fields: [
      "orderId",
      "tableOrOrderRef",
      "channel", // QR_MENU | ELECTRONIC_TAB | POS_COUNTER
      "paymentMethod",
      "totalAmount",
      "status",
      "cashSessionId",
      "createdAt"
    ],
    cashSessionsSheetName: "DB_CASH_SESSIONS"
  },

  finance: {
    sheetName: "DB_FINANCE_LEDGER",
    primaryKey: "entryId",
    fields: [
      "entryId",
      "entryType", // INCOME | EXPENSE
      "category",
      "description",
      "amount",
      "paymentMethod",
      "status", // PAID | PENDING
      "entryDate"
    ],
    uppercaseKeys: ["entryType", "category", "description", "status"]
  }
});