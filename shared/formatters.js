// Shared formatting, text normalization, and number parsing utilities (pt-BR / America/Sao_Paulo)
import { APP_CONFIG, toUpperPtBr } from "../config/app-config.js";

export { toUpperPtBr };

export function normalizeText(value, forceUpper = APP_CONFIG.uppercaseFields) {
  const str = String(value ?? "").trim();
  return forceUpper ? toUpperPtBr(str) : str;
}

export function parsePtBrNumber(raw, fallback = NaN) {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : fallback;
  }
  const str = String(raw ?? "").trim().replace(/\s+/g, "");
  if (!str) return fallback;

  let normalized = str;
  if (str.includes(",") && str.includes(".")) {
    normalized = str.replace(/\./g, "").replace(",", ".");
  } else if (str.includes(",")) {
    normalized = str.replace(",", ".");
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function formatNumberPtBr(value, decimals = 2) {
  const num = Number(value);
  const safe = Number.isFinite(num) ? num : 0;
  return safe.toLocaleString(APP_CONFIG.uiLocale || "pt-BR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

export function formatBrlCurrency(value) {
  const num = Number(value);
  const safe = Number.isFinite(num) ? num : 0;
  return safe.toLocaleString(APP_CONFIG.uiLocale || "pt-BR", {
    style: "currency",
    currency: APP_CONFIG.currency || "BRL"
  });
}

export function formatMoneyBR(value) {
  return formatBrlCurrency(value);
}

export function formatNumberBR(value, decimals = 2) {
  return formatNumberPtBr(value, decimals);
}

export function normalizeTabCode(raw) {
  const clean = toUpperPtBr(raw || "").trim();
  const match = clean.match(/^(?:C(?:OMANDA)?)?[\s-]*0*(\d+)$/);
  if (!match) return "";
  const num = Number(match[1]);
  if (!Number.isInteger(num) || num <= 0) return "";
  return `C-${String(num).padStart(3, "0")}`;
}

export function normalizeDeliveryCode(raw) {
  const clean = toUpperPtBr(raw || "").trim();
  const tableMatch = clean.match(/^M(?:ESA)?[\s-]*0*(\d+)$/);
  if (tableMatch) {
    return `M-${String(Number(tableMatch[1])).padStart(2, "0")}`;
  }
  const counterMatch = clean.match(/^B(?:ALCAO|ALCÃO)?[\s-]*0*(\d+)$/);
  if (counterMatch) {
    return `B-${String(Number(counterMatch[1])).padStart(2, "0")}`;
  }
  return clean;
}

export function formatDateTimePtBr(input = Date.now(), includeSeconds = false) {
  if (!input) return "—";
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(APP_CONFIG.uiLocale || "pt-BR", {
    timeZone: APP_CONFIG.timezone || "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    ...(includeSeconds ? { second: "2-digit" } : {})
  });
}

export function formatDateTimeBR(input = Date.now(), includeSeconds = false) {
  return formatDateTimePtBr(input, includeSeconds);
}

export function formatTimePtBr(input = Date.now()) {
  if (!input) return "";
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString(APP_CONFIG.uiLocale || "pt-BR", {
    timeZone: APP_CONFIG.timezone || "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit"
  });
}
