import {
  getSession,
  clearSession,
  getTableRows,
  setTableRows,
  appendTableRow,
  subscribeTempDb
} from "../../shared/api-client.js";
import { formatNumberPtBr, formatDateTimePtBr, normalizeText } from "../../shared/formatters.js";
import {
  applyStandardTopbar,
  resolveOperatorPermissions
} from "../../shared/topbar-permissions.js";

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

  applyStandardTopbar({
    rightContainer,
    titleText: "07 · Financeiro & Histórico",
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

function renderFinance(session) {
  const activeSession = session || ensureSession();
  if (!activeSession) return;
  const perms = resolveOperatorPermissions(activeSession);

  const entries = getTableRows("FINANCIAL_ENTRIES");
  const cancels = getTableRows("CANCELLATIONS");
  const audits = getTableRows("AUDIT_LOGS");

  const totalEntries = entries.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const totalCancels = cancels.reduce((sum, c) => sum + (Number(c.amount) || 0), 0);

  const kpiSales = document.getElementById("kpiTotalSales");
  const kpiCancels = document.getElementById("kpiTotalCancels");
  const kpiCount = document.getElementById("kpiEntriesCount");

  if (kpiSales) kpiSales.textContent = `R$ ${formatNumberPtBr(totalEntries)}`;
  if (kpiCancels) kpiCancels.textContent = `R$ ${formatNumberPtBr(totalCancels)}`;
  if (kpiCount) kpiCount.textContent = String(entries.length);

  const tbody = document.getElementById("financeEntriesBody");
  if (tbody) {
    tbody.innerHTML =
      entries.length === 0
        ? `<tr><td colspan="6" class="muted">Nenhum lançamento financeiro registrado até o momento.</td></tr>`
        : entries
            .slice()
            .reverse()
            .map(
              (e) => `
              <tr>
                <td>${formatDateTimePtBr(e.createdAt)}</td>
                <td>${escapeHtml(e.origin || "SISTEMA")} · <strong>${escapeHtml(e.referenceCode || "")}</strong></td>
                <td>${escapeHtml(e.customer || "—")}</td>
                <td>${escapeHtml(e.paymentMethod || "—")}</td>
                <td>R$ ${formatNumberPtBr(e.amount)}</td>
                <td>
                  ${
                    e.status === "SETTLED"
                      ? `<span class="ok-text">LIQUIDADO</span>`
                      : perms.canSettleFinance
                        ? `<button type="button" class="btn-mini" data-settle-id="${escapeHtml(e.id)}">Liquidar</button>`
                        : `<span class="muted">PENDENTE</span>`
                  }
                </td>
              </tr>
            `
            )
            .join("");

    tbody.querySelectorAll("[data-settle-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!perms.canSettleFinance) return;
        const id = btn.dataset.settleId;
        const updated = getTableRows("FINANCIAL_ENTRIES").map((item) =>
          item.id === id ? { ...item, status: "SETTLED", settledAt: new Date().toISOString() } : item
        );
        setTableRows("FINANCIAL_ENTRIES", updated);
        appendTableRow("AUDIT_LOGS", {
          id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          timestamp: new Date().toISOString(),
          operator: activeSession.operator,
          module: "FINANCE",
          action: "SETTLE_ENTRY",
          details: normalizeText(`Lancamento ${id} liquidado`)
        });
        renderFinance(activeSession);
      });
    });
  }

  const cancelsBody = document.getElementById("financeCancelsBody");
  if (cancelsBody) {
    cancelsBody.innerHTML =
      cancels.length === 0
        ? `<tr><td colspan="5" class="muted">Nenhum cancelamento registrado.</td></tr>`
        : cancels
            .slice()
            .reverse()
            .map(
              (c) => `
              <tr>
                <td>${formatDateTimePtBr(c.createdAt)}</td>
                <td>${escapeHtml(c.tabCode || c.orderId || "—")}</td>
                <td>${escapeHtml(c.qty)}x ${escapeHtml(c.itemName)}</td>
                <td>R$ ${formatNumberPtBr(c.amount)}</td>
                <td>${escapeHtml(c.reason || c.operator || "—")}</td>
              </tr>
            `
            )
            .join("");
  }

  const auditList = document.getElementById("financeAuditList");
  if (auditList) {
    auditList.innerHTML =
      audits.length === 0
        ? `<li class="muted">Sem eventos de auditoria registrados.</li>`
        : audits
            .slice(-15)
            .reverse()
            .map(
              (a) =>
                `<li><strong>[${escapeHtml(a.module)}]</strong> ${escapeHtml(a.action)} — ${escapeHtml(a.details || "")} <span class="muted">(${formatDateTimePtBr(a.timestamp)})</span></li>`
            )
            .join("");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const session = ensureSession();
  if (!session) return;

  renderHeader(session);
  renderFinance(session);

  subscribeTempDb(() => {
    const activeSession = getSession() || session;
    renderHeader(activeSession);
    renderFinance(activeSession);
  });
});
