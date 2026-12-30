// Central configuration for the restaurant system (technical code in English, UI strings in pt-BR)
export const APP_CONFIG = Object.freeze({
  systemName: "Restaurant Management System",
  basePath: "/Sistema_Restaurante",
  uiLocale: "pt-BR",
  timezone: "America/Sao_Paulo",
  currency: "BRL",
  imagesDir: "./images/",
  uppercaseFields: true,

  // Local browser state / temporary DB settings for IIS localhost testing without backend scripts
  tempDb: {
    enabled: true,
    storageKey: "SISTEMA_RESTAURANTE_TEMP_DB_V1",
    sessionKey: "SISTEMA_RESTAURANTE_SESSION_V1",
    channelName: "SISTEMA_RESTAURANTE_TEMP_DB_CHANNEL",
    initialStateUrl: "./temp-db/temp-db-state.json",
    zeroedByDefault: true
  },

  // Routes for each module inside /Sistema_Restaurante/
  routes: {
    adminPanel: "/Sistema_Restaurante/index.html",
    login: "/Sistema_Restaurante/index.html?login=1",
    recipes: "/Sistema_Restaurante/modules/recipes/index.html",
    inventory: "/Sistema_Restaurante/modules/inventory/index.html",
    kitchenKds: "/Sistema_Restaurante/modules/kitchen-kds/index.html",
    service: "/Sistema_Restaurante/modules/service/index.html",
    pos: "/Sistema_Restaurante/modules/pos/index.html",
    menu: "/Sistema_Restaurante/modules/menu/index.html",
    digitalMenu: "/Sistema_Restaurante/modules/menu/digital_menu.html",
    finance: "/Sistema_Restaurante/modules/finance/index.html",
    users: "/Sistema_Restaurante/modules/users/index.html",
    reports: "/Sistema_Restaurante/modules/reports/index.html"
  },

  // Google Apps Script /exec endpoints per area (configure test URLs for localhost)
  endpoints: {
    recipes: "",
    inventory: "",
    kitchenKds: "",
    service: "",
    pos: "",
    menu: "",
    finance: "",
    users: "",
    reports: ""
  },

  // Optional UI PIN lock for sensitive actions
  uiPin: {
    enabled: false,
    code: ""
  }
});

export function toUpperPtBr(value) {
  return String(value ?? "").toLocaleUpperCase("pt-BR");
}
