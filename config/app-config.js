// Central configuration for the restaurant system (technical code in English, UI strings in pt-BR)
export const APP_CONFIG = Object.freeze({
  systemName: "Restaurant Management System",
  uiLocale: "pt-BR",
  timezone: "America/Sao_Paulo",
  currency: "BRL",
  imagesDir: "./images/",
  uppercaseFields: true,

  // Relative paths for each module inside ./modules/
  routes: {
    adminPanel: "./index.html",
    recipes: "./modules/recipes/index.html",
    inventory: "./modules/inventory/index.html",
    kitchenKds: "./modules/kitchen-kds/index.html",
    service: "./modules/service/index.html",
    finance: "./modules/finance/index.html"
  },

  // Google Apps Script /exec endpoints per area (configure test URLs for localhost)
  endpoints: {
    recipes: "",
    inventory: "",
    kitchenKds: "",
    service: "",
    finance: ""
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