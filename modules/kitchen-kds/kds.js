import {
  getSession,
  clearSession,
  getTableRows,
  setTableRows,
  appendTableRow,
  subscribeTempDb
} from "../../shared/api-client.js";
import { formatTimePtBr, normalizeText } from "../../shared/formatters.js";
import {
  applyStandardTopbar,
  resolveOperatorPermissions
} from "../../shared/topbar-permissions.js";

const state = {
  station: "ALL",
  statusFilter: "ACTIVE",
  searchQuery: ""
};

const STATUS_LABELS_PT = {
  QUEUED: "NA FILA",
  PREPARING: "EM PREPARO",
  READY: "PRONTO",
  CANCELLED: "CANCELADO"
};

function ensureSession() {
  const session = getSession();
  if (!session || !session.operator) {
    window.location.href = "/Sistema_Restaurante/index.html?login=1";
    return null;
  }
  return session;
}

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderHeader(session) {
  const activeSession = session || ensureSession();
  if (!activeSession) return;
  const perms = resolveOperatorPermissions(activeSession);
  const rightContainer = document.getElementById("moduleTopbarRight");
  if (!rightContainer) return;

  applyStandardTopbar({
    rightContainer,
    titleText: "02 · Cozinha / Bar (KDS)",
    session: activeSession,
    includeAdminButton: Array.isArray(perms.allowedModules) && perms.allowedModules.length >= 2,
    adminHref: "/Sistema_Restaurante/index.html",
    loginHref: "/Sistema_Restaurante/index.html?login=1",
    logoutLabel: "Trocar Operador / Sair",
    onLogout: () => {
      clearSession();
      window.location.href = "/Sistema_Restaurante/index.html?login=1";
    }
  });
}

function advanceStatus(current) {
  if (current === "QUEUED") return "PREPARING";
  if (current === "PREPARING") return "READY";
  return "READY";
}

function syncOrderStatus(orderId, nextKdsStatus) {
  if (!orderId) return;
  const orders = getTableRows("ORDERS");
  if (!Array.isArray(orders) || orders.length === 0) return;

  const mappedOrderStatus =
    nextKdsStatus === "READY"
      ? "READY_IN_KDS"
      : nextKdsStatus === "PREPARING"
        ? "PREPARING_IN_KDS"
        : "SENT_TO_KDS";

  let changed = false;
  const updatedOrders = orders.map((o) => {
    if (String(o.id) !== String(orderId)) return o;
    if (o.status === "CANCELLED") return o;
    changed = true;
    return { ...o, status: mappedOrderStatus, updatedAt: new Date().toISOString() };
  });

  if (changed) {
    setTableRows("ORDERS", updatedOrders);
  }
}

function renderKitchenBoard() {
  const container = document.getElementById("kdsBoard");
  if (!container) return;

  const rows = getTableRows("KITCHEN_ORDERS");
  const q = normalizeText(state.searchQuery);

  const filtered = rows.filter((item) => {
    const station = normalizeText(item.station || "COZINHA");
    const matchStation = state.station === "ALL" || station === normalizeText(state.station);
    if (!matchStation) return false;

    const status = item.status || "QUEUED";
    if (state.statusFilter === "ACTIVE") {
      if (status === "READY" || status === "CANCELLED") return false;
    } else if (state.statusFilter === "READY") {
      if (status !== "READY") return false;
    }

    if (!q) return true;
    const hay = `${item.tabCode || ""} ${item.location || ""} ${item.itemName || ""} ${item.notes || ""} ${item.station || ""}`;
    return normalizeText(hay).includes(q);
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div class="empty-state">Nenhum pedido na fila do KDS para o filtro selecionado.</div>`;
    return;
  }

  container.innerHTML = filtered
    .map((item) => {
      const currentStatus = item.status || "QUEUED";
      const nextLabel = currentStatus === "QUEUED" ? "Iniciar Preparo" : "Marcar Pronto";
      const canAdvance = currentStatus === "QUEUED" || currentStatus === "PREPARING";
      const statusLabel = STATUS_LABELS_PT[currentStatus] || currentStatus;

      return `
        <article class="kds-card status-${escapeHtml(currentStatus.toLowerCase())}">
          <div class="kds-top">
            <strong>${escapeHtml(item.tabCode || "PDV")} · ${escapeHtml(item.location || "")}</strong>
            <span class="badge">${escapeHtml(item.station || "COZINHA")}</span>
          </div>
          <div class="kds-item">${escapeHtml(item.qty || 1)}x ${escapeHtml(item.itemName || "ITEM")}</div>
          ${item.notes ? `<div class="kds-notes">Obs: ${escapeHtml(item.notes)}</div>` : ""}
          <div class="kds-meta">
            <span>Status: <strong>${escapeHtml(statusLabel)}</strong></span>
            <span>${escapeHtml(item.createdAtLabel || formatTimePtBr(item.createdAt))}</span>
          </div>
          <div class="kds-actions">
            ${
              canAdvance
                ? `<button type="button" class="btn primary small" data-advance-kds="${escapeHtml(item.id)}">${nextLabel}</button>`
                : ""
            }
          </div>
        </article>
      `;
    })
    .join("");

  container.querySelectorAll("[data-advance-kds]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.advanceKds;
      const activeSession = ensureSession();
      if (!activeSession) return;

      let targetItem = null;
      let nextStatus = null;

      const updated = getTableRows("KITCHEN_ORDERS").map((k) => {
        if (String(k.id) !== String(id)) return k;
        nextStatus = advanceStatus(k.status || "QUEUED");
        targetItem = { ...k, status: nextStatus, updatedAt: new Date().toISOString() };
        return targetItem;
      });

      if (!targetItem || !nextStatus) return;

      setTableRows("KITCHEN_ORDERS", updated);
      syncOrderStatus(targetItem.orderId, nextStatus);

      appendTableRow("AUDIT_LOGS", {
        id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        timestamp: new Date().toISOString(),
        operator: activeSession.operator,
        module: "KDS",
        action: normalizeText(`KDS_${nextStatus}`),
        details: normalizeText(`${targetItem.qty || 1}x ${targetItem.itemName || ""} (${targetItem.tabCode || targetItem.id})`)
      });

      renderKitchenBoard();
    });
  });
}

document.addEventListener("DOMContentLoaded", () => {
  const session = ensureSession();
  if (!session) return;

  renderHeader(session);
  renderKitchenBoard();

  document.querySelectorAll("[data-station-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.station = btn.dataset.stationFilter;
      document.querySelectorAll("[data-station-filter]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderKitchenBoard();
    });
  });

  document.querySelectorAll("[data-status-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.statusFilter = btn.dataset.statusFilter;
      document.querySelectorAll("[data-status-filter]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderKitchenBoard();
    });
  });

  document.getElementById("kdsSearchInput")?.addEventListener("input", (event) => {
    state.searchQuery = event.target.value || "";
    renderKitchenBoard();
  });

  subscribeTempDb(() => {
    const activeSession = getSession() || session;
    renderHeader(activeSession);
    renderKitchenBoard();
  });
});
