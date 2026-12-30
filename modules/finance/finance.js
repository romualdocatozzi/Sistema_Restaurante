// Modulo Financeiro & Historico conectado ao banco temporario, sessao e barra padronizada
import {
  getSession,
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

function renderHeader() {
  const session = getSession() || { operator: "GERENCIA 01", role: "MANAGER" };
  const perms = resolveOperatorPermissions(session);

  applyStandardTopbar({
    titleText: "07 · Financeiro & Histórico",
    adminHref: "/Sistema_Restaurante/index.html",
    loginHref: "/Sistema_Restaurante/index.html?login=1",
    extraRightElements: []
  });

  const opEl = document.getElementById("finOperatorName");
  if (opEl) opEl.textContent = `${perms.operator} (${perms.label})`;
}

function renderFinance() {
  const session = getSession() || { operator: "GERENCIA 01", role: "MANAGER" };
  const perms = resolveOperatorPermissions(session);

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
                <td>${e.origin || "SISTEMA"} · <strong>${e.referenceCode || ""}</strong></td>
                <td>${e.customer || "—"}</td>
                <td>${e.paymentMethod || "—"}</td>
                <td>R$ ${formatNumberPtBr(e.amount)}</td>
                <td>
                  ${
                    e.status === "SETTLED"
                      ? `<span class="ok-text">LIQUIDADO</span>`
                      : perms.canSettleFinance
                        ? `<button type="button" class="btn-mini" data-settle-id="${e.id}">Liquidar</button>`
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
          operator: session.operator || "GERENCIA 01",
          module: "FINANCE",
          action: "SETTLE_ENTRY",
          details: normalizeText(`Lancamento ${id} liquidado`)
        });
        renderFinance();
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
                <td>${c.tabCode || c.orderId || "—"}</td>
                <td>${c.qty}x ${c.itemName}</td>
                <td>R$ ${formatNumberPtBr(c.amount)}</td>
                <td>${c.reason || c.operator || "—"}</td>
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
                `<li><strong>[${a.module}]</strong> ${a.action} — ${a.details || ""} <span class="muted">(${formatDateTimePtBr(a.timestamp)})</span></li>`
            )
            .join("");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  renderHeader();
  renderFinance();

  subscribeTempDb(() => {
    renderHeader();
    renderFinance();
  });
});
