import {
  getSession,
  clearSession,
  getTableRows,
  appendTableRow,
  subscribeTempDb
} from "../../shared/api-client.js";
import { formatMoneyBR, formatNumberBR, formatDateTimeBR } from "../../shared/formatters.js";
import {
  applyStandardTopbar,
  resolveOperatorPermissions
} from "../../shared/topbar-permissions.js";

const DEFAULT_CMV_BENCHMARK = 30.0;

function ensureSession() {
  const session = getSession();
  if (!session || !session.operator) {
    window.location.href = "/Sistema_Restaurante/index.html?login=1";
    return null;
  }
  return session;
}

function syncTopbar(session) {
  const rightContainer = document.getElementById("moduleTopbarRight");
  if (!rightContainer) return;
  const perms = resolveOperatorPermissions(session);
  applyStandardTopbar({
    rightContainer,
    session,
    includeAdminButton: Array.isArray(perms.allowedModules) && perms.allowedModules.length >= 2,
    onLogout: () => {
      clearSession();
      window.location.href = "/Sistema_Restaurante/index.html?login=1";
    }
  });
}

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getPaperWidth() {
  const sel = document.getElementById("thermalPaperWidth");
  return sel && sel.value === "58mm" ? 32 : 40;
}

function renderReports(session) {
  const entries = getTableRows("FINANCIAL_ENTRIES");
  const cancels = getTableRows("CANCELLATIONS");
  const orders = getTableRows("ORDERS").filter((o) => o.status !== "CANCELLED");
  const recipes = getTableRows("TECHNICAL_RECIPES");

  const grossSales = entries.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const cancelsTotal = cancels.reduce((sum, c) => sum + Number(c.amount || 0), 0);
  const itemsSold = orders.reduce((sum, o) => sum + Number(o.qty || 1), 0);

  let avgCmv = DEFAULT_CMV_BENCHMARK;
  if (recipes.length > 0) {
    const cmvs = recipes
      .map((r) => {
        const yieldQty = Number(r.yieldQty || 1) || 1;
        const salePrice = Number(r.salePrice || 0);
        const totalCost = (r.ingredients || []).reduce(
          (s, ing) => s + Number(ing.qty || 0) * Number(ing.unitCost || 0),
          0
        );
        return salePrice > 0 ? ((totalCost / yieldQty) / salePrice) * 100 : null;
      })
      .filter((v) => v !== null && Number.isFinite(v));
    if (cmvs.length > 0) {
      avgCmv = cmvs.reduce((a, b) => a + b, 0) / cmvs.length;
    }
  }

  document.getElementById("repGrossSales").textContent = formatMoneyBR(grossSales);
  document.getElementById("repCancelsTotal").textContent = formatMoneyBR(cancelsTotal);
  document.getElementById("repAvgCmv").textContent = `${formatNumberBR(avgCmv)}%`;
  document.getElementById("repItemsSold").textContent = formatNumberBR(itemsSold);

  const itemMap = new Map();
  for (const ord of orders) {
    const key = String(ord.itemName || "ITEM");
    const current = itemMap.get(key) || {
      name: key,
      station: ord.station || "COZINHA",
      qty: 0,
      total: 0
    };
    const qty = Number(ord.qty || 1);
    const lineTotal = qty * Number(ord.price || 0);
    current.qty += qty;
    current.total += lineTotal;
    itemMap.set(key, current);
  }

  const topItems = Array.from(itemMap.values()).sort((a, b) => b.total - a.total);
  const topBody = document.getElementById("topItemsBody");
  if (topBody) {
    topBody.innerHTML = !topItems.length
      ? `<tr><td colspan="4" style="color:#9fb0c0; text-align:center; padding:14px;">Nenhum pedido lançado até o momento.</td></tr>`
      : topItems
          .map(
            (t) => `
            <tr>
              <td><strong>${escapeHtml(t.name)}</strong></td>
              <td>${escapeHtml(t.station)}</td>
              <td>${formatNumberBR(t.qty)}</td>
              <td>${formatMoneyBR(t.total)}</td>
            </tr>
          `
          )
          .join("");
  }

  const payMap = new Map();
  for (const e of entries) {
    const method = String(e.paymentMethod || "NAO_INFORMADO");
    const curr = payMap.get(method) || { method, count: 0, total: 0 };
    curr.count += 1;
    curr.total += Number(e.amount || 0);
    payMap.set(method, curr);
  }

  const payRows = Array.from(payMap.values()).sort((a, b) => b.total - a.total);
  const payBody = document.getElementById("paymentsBody");
  if (payBody) {
    payBody.innerHTML = !payRows.length
      ? `<tr><td colspan="3" style="color:#9fb0c0; text-align:center; padding:14px;">Nenhum lançamento financeiro registrado.</td></tr>`
      : payRows
          .map(
            (p) => `
            <tr>
              <td><strong>${escapeHtml(p.method)}</strong></td>
              <td>${formatNumberBR(p.count)}</td>
              <td>${formatMoneyBR(p.total)}</td>
            </tr>
          `
          )
          .join("");
  }

  const cols = getPaperWidth();
  const eqLine = "=".repeat(cols);
  const dashLine = "-".repeat(cols);
  const perms = resolveOperatorPermissions(session);

  const slipLines = [
    eqLine,
    "FECHAMENTO DE TURNO / CUPOM",
    eqLine,
    `Data/Hora : ${formatDateTimeBR(new Date().toISOString())}`,
    `Operador  : ${perms.operator} (${perms.roleLabel})`,
    dashLine,
    `Faturamento Bruto : ${formatMoneyBR(grossSales)}`,
    `Cancelamentos     : ${formatMoneyBR(cancelsTotal)}`,
    `CMV Estimado      : ${formatNumberBR(avgCmv)}%`,
    `Itens Vendidos    : ${formatNumberBR(itemsSold)}`,
    dashLine,
    "TOP ITENS:",
    ...(topItems.length
      ? topItems.slice(0, 6).map((t) => `${t.qty}x ${t.name} = ${formatMoneyBR(t.total)}`)
      : ["Sem itens vendidos no periodo"]),
    eqLine
  ];

  const previewEl = document.getElementById("thermalSlipPreview");
  if (previewEl) previewEl.textContent = slipLines.join("
");
}

function init() {
  const session = ensureSession();
  if (!session) return;

  resolveOperatorPermissions(session);
  syncTopbar(session);
  renderReports(session);

  document.getElementById("thermalPaperWidth")?.addEventListener("change", () => renderReports(session));
  document.getElementById("btnRefreshReport")?.addEventListener("click", () => renderReports(session));
  document.getElementById("btnPrintThermal")?.addEventListener("click", () => {
    appendTableRow("AUDIT_LOGS", {
      id: `AUD-${Date.now()}`,
      module: "REPORTS",
      action: "PRINT_THERMAL_SUMMARY",
      operator: session.operator,
      details: "Impressao/previa de resumo termico gerencial",
      createdAt: new Date().toISOString()
    });
    window.print();
  });

  subscribeTempDb(() => {
    const activeSession = getSession() || session;
    syncTopbar(activeSession);
    renderReports(activeSession);
  });
}

init();
