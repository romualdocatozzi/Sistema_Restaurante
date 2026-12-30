// Modulo Cozinha / Bar (KDS) conectado ao banco temporario, sessao e barra padronizada
import {
  getSession,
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
  statusFilter: "ACTIVE"
};

function renderHeader() {
  const session = getSession() || { operator: "COZINHA 01", role: "KITCHEN" };
  const perms = resolveOperatorPermissions(session);

  applyStandardTopbar({
    titleText: "02 · Cozinha / Bar (KDS)",
    adminHref: "/Sistema_Restaurante/index.html",
    loginHref: "/Sistema_Restaurante/index.html?login=1",
    extraRightElements: []
  });

  const opEl = document.getElementById("kdsOperatorName");
  if (opEl) opEl.textContent = `${perms.operator} (${perms.label})`;
}

function advanceStatus(current) {
  if (current === "QUEUED") return "PREPARING";
  if (current === "PREPARING") return "READY";
  return "READY";
}

function renderKitchenBoard() {
  const container = document.getElementById("kdsBoard");
  if (!container) return;

  const rows = getTableRows("KITCHEN_ORDERS");
  const filtered = rows.filter((item) => {
    const matchStation = state.station === "ALL" || (item.station || "COZINHA") === state.station;
    if (!matchStation) return false;
    if (state.statusFilter === "ACTIVE") {
      return item.status !== "READY" && item.status !== "CANCELLED";
    }
    if (state.statusFilter === "READY") {
      return item.status === "READY";
    }
    return true;
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div class="empty-state">Nenhum pedido na fila do KDS para o filtro selecionado.</div>`;
    return;
  }

  container.innerHTML = filtered
    .map((item) => {
      const nextLabel = item.status === "QUEUED" ? "Iniciar Preparo" : "Marcar Pronto";
      const canAdvance = item.status === "QUEUED" || item.status === "PREPARING";
      return `
        <article class="kds-card status-${(item.status || "QUEUED").toLowerCase()}">
          <div class="kds-top">
            <strong>${item.tabCode || "PDV"} · ${item.location || ""}</strong>
            <span class="badge">${item.station || "COZINHA"}</span>
          </div>
          <div class="kds-item">${item.qty}x ${item.itemName}</div>
          ${item.notes ? `<div class="kds-notes">Obs: ${item.notes}</div>` : ""}
          <div class="kds-meta">
            <span>Status: <strong>${item.status}</strong></span>
            <span>${item.createdAtLabel || formatTimePtBr(item.createdAt)}</span>
          </div>
          <div class="kds-actions">
            ${
              canAdvance
                ? `<button type="button" class="btn primary" data-advance-kds="${item.id}">${nextLabel}</button>`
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
      const updated = getTableRows("KITCHEN_ORDERS").map((k) => {
        if (k.id !== id) return k;
        const nextStatus = advanceStatus(k.status);
        appendTableRow("AUDIT_LOGS", {
          id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          timestamp: new Date().toISOString(),
          operator: getSession()?.operator || "KDS",
          module: "KDS",
          action: normalizeText(`KDS_${nextStatus}`),
          details: normalizeText(`${k.qty}x ${k.itemName} (${k.tabCode || k.id})`)
        });
        return { ...k, status: nextStatus, updatedAt: new Date().toISOString() };
      });
      setTableRows("KITCHEN_ORDERS", updated);
      renderKitchenBoard();
    });
  });
}

document.addEventListener("DOMContentLoaded", () => {
  renderHeader();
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

  subscribeTempDb(() => {
    renderHeader();
    renderKitchenBoard();
  });
});
