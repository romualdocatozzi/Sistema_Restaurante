import { CANONICAL_TABLES } from "../config/db-schema.js";

const STORAGE_KEY = "SISTEMA_RESTAURANTE_TEMP_DB_V1";
const SESSION_KEY = "SISTEMA_RESTAURANTE_SESSION_V1";
const CHANNEL_NAME = "SISTEMA_RESTAURANTE_TEMP_DB_CHANNEL";

export const DEFAULT_SESSION = null;

function createEmptyTables() {
  const tables = {};
  for (const [tableName, schema] of Object.entries(CANONICAL_TABLES)) {
    tables[tableName] = {
      columns: Array.isArray(schema?.columns) ? [...schema.columns] : [],
      rows: []
    };
  }
  return tables;
}

export function buildZeroedState() {
  return {
    meta: {
      system: "Sistema_Restaurante",
      origin: "http://localhost/Sistema_Restaurante/",
      mode: "ZEROED_TEMP_BROWSER",
      updatedAt: new Date().toISOString()
    },
    tables: createEmptyTables()
  };
}

export function writeTempDb(state) {
  const normalized = {
    meta: {
      system: "Sistema_Restaurante",
      origin: "http://localhost/Sistema_Restaurante/",
      mode: "ZEROED_TEMP_BROWSER",
      updatedAt: new Date().toISOString()
    },
    tables: state && typeof state.tables === "object" ? state.tables : createEmptyTables()
  };

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  } catch (err) {
    console.warn("Falha ao gravar estado temporário no localStorage:", err);
  }

  try {
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.postMessage({ type: "DB_UPDATED", updatedAt: normalized.meta.updatedAt });
      ch.close();
    }
  } catch (_) {}

  return normalized;
}

export function readTempDb() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return writeTempDb(buildZeroedState());
    }
    const parsed = JSON.parse(raw);
    const base = buildZeroedState();
    for (const [tableName, baseTable] of Object.entries(base.tables)) {
      const incoming = parsed?.tables?.[tableName];
      base.tables[tableName] = {
        columns: baseTable.columns,
        rows: Array.isArray(incoming?.rows) ? incoming.rows : []
      };
    }
    return base;
  } catch (_) {
    return writeTempDb(buildZeroedState());
  }
}

export function resetTempDbToZero() {
  return writeTempDb(buildZeroedState());
}

export function getTableRows(tableName) {
  const db = readTempDb();
  return Array.isArray(db.tables?.[tableName]?.rows) ? [...db.tables[tableName].rows] : [];
}

export function setTableRows(tableName, rows) {
  const db = readTempDb();
  if (!db.tables[tableName]) {
    db.tables[tableName] = { columns: [], rows: [] };
  }
  db.tables[tableName].rows = Array.isArray(rows) ? [...rows] : [];
  writeTempDb(db);
  return db.tables[tableName].rows;
}

export function appendTableRow(tableName, row) {
  const current = getTableRows(tableName);
  current.push(row);
  return setTableRows(tableName, current);
}

export function upsertTableRow(tableName, row, keyField = "id") {
  if (!row || typeof row !== "object") return getTableRows(tableName);
  const current = getTableRows(tableName);
  const keyVal = row[keyField];
  const idx = keyVal !== undefined && keyVal !== null
    ? current.findIndex((item) => String(item?.[keyField] ?? "") === String(keyVal))
    : -1;

  if (idx >= 0) {
    current[idx] = { ...current[idx], ...row };
  } else {
    current.push(row);
  }
  return setTableRows(tableName, current);
}

export function deleteTableRow(tableName, rowId, keyField = "id") {
  const current = getTableRows(tableName);
  const filtered = current.filter((item) => String(item?.[keyField] ?? "") !== String(rowId));
  return setTableRows(tableName, filtered);
}

export function appendAuditLog({ module = "SYSTEM", action = "EVENT", operator = "", details = "" } = {}) {
  const activeSession = getSession();
  const opName = String(operator || activeSession?.operator || "OPERADOR").trim().toLocaleUpperCase("pt-BR");
  const nowIso = new Date().toISOString();
  const entry = {
    id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: nowIso,
    createdAt: nowIso,
    operator: opName,
    module: String(module || "SYSTEM").trim().toLocaleUpperCase("pt-BR"),
    action: String(action || "EVENT").trim().toLocaleUpperCase("pt-BR"),
    details: String(details || "").trim().toLocaleUpperCase("pt-BR")
  };
  appendTableRow("AUDIT_LOGS", entry);
  return entry;
}

export function subscribeTempDb(callback) {
  const onStorage = (event) => {
    if (!event || event.key === STORAGE_KEY) {
      callback(readTempDb());
    }
  };
  window.addEventListener("storage", onStorage);

  let channel = null;
  try {
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (event) => {
        if (event?.data?.type === "DB_UPDATED") {
          callback(readTempDb());
        }
      };
    }
  } catch (_) {}

  return () => {
    window.removeEventListener("storage", onStorage);
    if (channel) {
      channel.close();
    }
  };
}

export async function fetchInitialTempDbFile() {
  try {
    const resp = await fetch("/Sistema_Restaurante/temp-db/temp-db-state.json", { cache: "no-store" });
    if (!resp.ok) return null;
    return await resp.json();
  } catch (_) {
    return null;
  }
}

export function getSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.role !== "string" || !parsed.role.trim()) {
      return null;
    }
    return {
      operator: typeof parsed.operator === "string" ? parsed.operator : "",
      role: parsed.role
    };
  } catch (_) {
    return null;
  }
}

export function setSession(sessionData) {
  if (!sessionData || !sessionData.role) {
    clearSession();
    return null;
  }
  const clean = {
    operator: String(sessionData.operator || "").trim(),
    role: String(sessionData.role).trim()
  };
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(clean));
  } catch (_) {}
  return clean;
}

export function clearSession() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch (_) {}
}
