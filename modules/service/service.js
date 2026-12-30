import {
  getSession,
  clearSession,
  getTableRows,
  setTableRows,
  appendTableRow,
  subscribeTempDb,
  resetTempDbToZero
} from "../../shared/api-client.js";
import {
  formatNumberPtBr,
  parsePtBrNumber,
  normalizeTabCode,
  normalizeDeliveryCode,
  formatTimePtBr,
  normalizeText
} from "../../shared/formatters.js";
import {
  applyStandardTopbar,
  resolveOperatorPermissions
} from "../../shared/topbar-permissions.js";

const DEFAULT_MENU_CATALOG = [
  { id: "ITM-01", code: "01", name: "X-BURGER DA CASA", category: "LANCHES", station: "COZINHA", price: 32.0, available: true },
  { id: "ITM-02", code: "02", name: "BATATA FRITA MEDIA", category: "PORCOES", station: "COZINHA", price: 22.0, available: true },
  { id: "ITM-03", code: "03", name: "REFRIGERANTE LATA", category: "BEBIDAS", station: "BAR", price: 7.5, available: true },
  { id: "ITM-04", code: "04", name: "CHOPP PILSEN 300ML", category: "BEBIDAS", station: "BAR", price: 11.0, available: true }
];

const state = {
  selectedTabId: null,
  filterQuery: "",
  session: null,
  permissions: null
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

function ensureMenuItems() {
  const rows = getTableRows("MENU_ITEMS");
  if (rows.length > 0) return rows;
  return setTableRows("MENU_ITEMS", DEFAULT_MENU_CATALOG);
}

function getTabs() {
  return getTableRows("TABS");
}

function getOrders() {
  return getTableRows("ORDERS");
}

function getCancellations() {
  return getTableRows("CANCELLATIONS");
}

function getKitchenOrders() {
  return getTableRows("KITCHEN_ORDERS");
}

function recordAudit(action, details) {
  const op = state.session?.operator || "OPERADOR";
  appendTableRow("AUDIT_LOGS", {
    id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString(),
    operator: op,
    module: "SERVICE",
    action: normalizeText(action),
    details: normalizeText(details)
  });
}

function computeTabTotal(tabCode, orders) {
  return orders
    .filter((o) => o.tabCode === tabCode && o.status !== "CANCELLED")
    .reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.qty) || 1), 0);
}

function renderOperatorHeader() {
  const session = ensureSession();
  if (!session) return;

  state.session = session;
  state.permissions = resolveOperatorPermissions(session);

  const rightContainer = document.getElementById("moduleTopbarRight");
  if (!rightContainer) return;

  const extraButtons = [];
  if (state.permissions.canResetTestDb) {
    const resetBtn = document.createElement("button");
    resetBtn.id = "btnResetFromService";
    resetBtn.className = "btn";
    resetBtn.type = "button";
    resetBtn.textContent = "Zerar Teste";
    resetBtn.addEventListener("click", () => {
      resetTempDbToZero();
      ensureMenuItems();
      state.selectedTabId = null;
      renderAll();
    });
    extraButtons.push(resetBtn);
  }

  applyStandardTopbar({
    rightContainer,
    titleText: "01 · Atendimento (Comandas)",
    session,
    includeAdminButton: Array.isArray(state.permissions.allowedModules) && state.permissions.allowedModules.length >= 2,
    adminHref: "/Sistema_Restaurante/index.html",
    loginHref: "/Sistema_Restaurante/index.html?login=1",
    logoutLabel: "Trocar Operador / Sair",
    onLogout: () => {
      clearSession();
      window.location.href = "/Sistema_Restaurante/index.html?login=1";
    },
    extraRightElements: extraButtons
  });
}

function renderTabsList() {
  const container = document.getElementById("tabsList");
  if (!container) return;

  const tabs = getTabs();
  const orders = getOrders();
  const q = normalizeText(state.filterQuery);

  const filtered = tabs.filter((t) => {
    if (!q) return true;
    const hay = `${t.code || ""} ${t.location || ""} ${t.customer || ""}`;
    return normalizeText(hay).includes(q);
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div class="empty-state">Nenhuma comanda aberta no banco temporário. Abra uma nova comanda ao lado.</div>`;
    return;
  }

  container.innerHTML = filtered
    .map((tab) => {
      const total = computeTabTotal(tab.code, orders);
      const isSelected = tab.id === state.selectedTabId;
      return `
        <button type="button" class="tab-card ${isSelected ? "selected" : ""}" data-tab-id="${escapeHtml(tab.id)}">
          <div class="tab-card-top">
            <strong>${escapeHtml(tab.code)}</strong>
            <span class="badge">${escapeHtml(tab.location || "SALAO")}</span>
          </div>
          <div class="tab-card-sub">${escapeHtml(tab.customer || "CLIENTE BALCAO/MESA")}${tab.openedAtLabel ? ` · ${escapeHtml(tab.openedAtLabel)}` : ""}</div>
          <div class="tab-card-total">R$ ${formatNumberPtBr(total)}</div>
        </button>
      `;
    })
    .join("");

  container.querySelectorAll("[data-tab-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.selectedTabId = btn.dataset.tabId;
      renderAll();
    });
  });
}

function renderSelectedTabDetail() {
  const detailEl = document.getElementById("selectedTabDetail");
  if (!detailEl) return;

  const tabs = getTabs();
  const orders = getOrders();
  const cancellations = getCancellations();
  const menu = ensureMenuItems();

  if (!state.selectedTabId && tabs.length > 0) {
    state.selectedTabId = tabs[0].id;
  }

  const tab = tabs.find((t) => t.id === state.selectedTabId);
  if (!tab) {
    detailEl.innerHTML = `<div class="empty-state">Selecione ou abra uma comanda para lançar pedidos e acompanhar o total.</div>`;
    return;
  }

  const tabOrders = orders.filter((o) => o.tabCode === tab.code);
  const tabCancels = cancellations.filter((c) => c.tabCode === tab.code);
  const total = computeTabTotal(tab.code, orders);

  const menuOptionsHtml = menu
    .filter((m) => m.available !== false)
    .map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)} — R$ ${formatNumberPtBr(m.price)} (${escapeHtml(m.station)})</option>`)
    .join("");

  const ordersRowsHtml =
    tabOrders.length === 0
      ? `<tr><td colspan="5" class="muted">Nenhum item lançado nesta comanda.</td></tr>`
      : tabOrders
          .map((item) => {
            const lineTotal = (Number(item.price) || 0) * (Number(item.qty) || 1);
            const cancelled = item.status === "CANCELLED";
            return `
              <tr class="${cancelled ? "row-cancelled" : ""}">
                <td>${escapeHtml(item.qty)}x ${escapeHtml(item.itemName)}${item.notes ? `<br><small class="muted">Obs: ${escapeHtml(item.notes)}</small>` : ""}</td>
                <td>${escapeHtml(item.station || "COZINHA")}</td>
                <td>R$ ${formatNumberPtBr(lineTotal)}</td>
                <td>${escapeHtml(cancelled ? "CANCELADO" : item.status || "ENVIADO")}</td>
                <td>
                  ${
                    cancelled
                      ? `<span class="muted">—</span>`
                      : `<button type="button" class="btn-mini danger" data-cancel-order="${escapeHtml(item.id)}">Cancelar</button>`
                  }
                </td>
              </tr>
            `;
          })
          .join("");

  const cancelsHtml =
    tabCancels.length === 0
      ? `<p class="muted small">Sem cancelamentos registrados nesta comanda.</p>`
      : `<ul class="cancel-list">${tabCancels
          .map((c) => `<li><strong>${escapeHtml(c.qty)}x ${escapeHtml(c.itemName)}</strong> — ${escapeHtml(c.reason || "CANCELAMENTO")} (${escapeHtml(c.operator || "")})</li>`)
          .join("")}</ul>`;

  detailEl.innerHTML = `
    <div class="tab-detail-header">
      <div>
        <h3>Comanda ${escapeHtml(tab.code)} · <span class="accent">${escapeHtml(tab.location)}</span></h3>
        <div class="muted small">Cliente: ${escapeHtml(tab.customer || "—")} · Operador: ${escapeHtml(tab.operator || state.session.operator)}</div>
      </div>
      <div class="tab-total-box">
        <span class="small muted">Total da Conta</span>
        <strong>R$ ${formatNumberPtBr(total)}</strong>
      </div>
    </div>

    <form id="addOrderForm" class="order-launch-grid">
      <div>
        <label for="orderMenuSelect">Item do Cardápio</label>
        <select id="orderMenuSelect">${menuOptionsHtml}</select>
      </div>
      <div>
        <label for="orderQtyInput">Qtd</label>
        <input id="orderQtyInput" type="text" inputmode="decimal" value="1" />
      </div>
      <div>
        <label for="orderNotesInput">Observação</label>
        <input id="orderNotesInput" type="text" placeholder="Ex: sem cebola, bem passado" />
      </div>
      <div class="align-end">
        <button type="submit" class="btn primary">Lançar no KDS</button>
      </div>
    </form>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th>Estação</th>
            <th>Subtotal</th>
            <th>Status</th>
            <th>Ação</th>
          </tr>
        </thead>
        <tbody>${ordersRowsHtml}</tbody>
      </table>
    </div>

    <div class="tab-actions-bar">
      <button type="button" id="btnCloseTabCheckout" class="btn primary">Fechar Conta (Enviar ao Financeiro)</button>
    </div>

    <div class="cancels-box">
      <h4>Cancelamentos da Comanda</h4>
      ${cancelsHtml}
    </div>
  `;

  const addForm = document.getElementById("addOrderForm");
  if (addForm) {
    addForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const menuId = document.getElementById("orderMenuSelect").value;
      const qty = parsePtBrNumber(document.getElementById("orderQtyInput").value, 1);
      const notes = normalizeText(document.getElementById("orderNotesInput").value);
      const product = menu.find((m) => m.id === menuId);

      if (!product || !Number.isFinite(qty) || qty <= 0) return;

      const orderId = `ORD-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      const createdAt = new Date().toISOString();

      appendTableRow("ORDERS", {
        id: orderId,
        tabId: tab.id,
        tabCode: tab.code,
        location: tab.location,
        itemId: product.id,
        itemName: product.name,
        station: product.station || "COZINHA",
        qty,
        price: Number(product.price) || 0,
        notes,
        status: "SENT_TO_KDS",
        operator: state.session.operator,
        createdAt
      });

      appendTableRow("KITCHEN_ORDERS", {
        id: `KDS-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        orderId,
        source: "SERVICE",
        tabCode: tab.code,
        location: tab.location,
        itemName: product.name,
        station: product.station || "COZINHA",
        qty,
        notes,
        status: "QUEUED",
        createdAt,
        createdAtLabel: formatTimePtBr(createdAt)
      });

      recordAudit("LAUNCH_ORDER", `${qty}x ${product.name} na comanda ${tab.code}`);
      renderAll();
    });
  }

  detailEl.querySelectorAll("[data-cancel-order]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const orderId = btn.dataset.cancelOrder;
      const allOrders = getOrders();
      const target = allOrders.find((o) => o.id === orderId);
      if (!target) return;

      const updated = allOrders.map((o) => (o.id === orderId ? { ...o, status: "CANCELLED" } : o));
      setTableRows("ORDERS", updated);

      const kitchenRows = getKitchenOrders().map((k) =>
        k.orderId === orderId ? { ...k, status: "CANCELLED" } : k
      );
      setTableRows("KITCHEN_ORDERS", kitchenRows);

      appendTableRow("CANCELLATIONS", {
        id: `CANC-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        orderId,
        tabCode: tab.code,
        location: tab.location,
        itemName: target.itemName,
        qty: target.qty,
        amount: (Number(target.price) || 0) * (Number(target.qty) || 1),
        reason: "CANCELAMENTO NO ATENDIMENTO",
        operator: state.session.operator,
        createdAt: new Date().toISOString()
      });

      recordAudit("CANCEL_ORDER", `${target.qty}x ${target.itemName} cancelado em ${tab.code}`);
      renderAll();
    });
  });

  const btnClose = document.getElementById("btnCloseTabCheckout");
  if (btnClose) {
    btnClose.addEventListener("click", () => {
      const currentTotal = computeTabTotal(tab.code, getOrders());
      const nowIso = new Date().toISOString();

      appendTableRow("FINANCIAL_ENTRIES", {
        id: `FIN-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        origin: "SERVICE",
        referenceCode: tab.code,
        location: tab.location,
        customer: tab.customer || "COMANDA",
        paymentMethod: "A_DEFINIR_CAIXA",
        amount: currentTotal,
        status: "CLOSED_PENDING_SETTLEMENT",
        operator: state.session.operator,
        createdAt: nowIso
      });

      const remainingTabs = getTabs().filter((t) => t.id !== tab.id);
      setTableRows("TABS", remainingTabs);
      state.selectedTabId = remainingTabs[0]?.id || null;

      recordAudit("CLOSE_TAB", `Comanda ${tab.code} fechada por R$ ${formatNumberPtBr(currentTotal)}`);
      renderAll();
    });
  }
}

function bindOpenTabForm() {
  const form = document.getElementById("openTabForm");
  if (!form) return;

  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const rawCode = document.getElementById("newTabCode").value;
    const rawLoc = document.getElementById("newTabLocation").value;
    const rawCust = document.getElementById("newTabCustomer").value;

    const code = normalizeTabCode(rawCode) || `C-${String(getTabs().length + 1).padStart(3, "0")}`;
    const location = normalizeDeliveryCode(rawLoc) || "SALAO";
    const customer = normalizeText(rawCust) || "CLIENTE";
    const nowIso = new Date().toISOString();

    const existing = getTabs().find((t) => t.code === code);
    if (existing) {
      state.selectedTabId = existing.id;
      renderAll();
      return;
    }

    const newTab = {
      id: `TAB-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      code,
      location,
      customer,
      status: "OPEN",
      operator: state.session.operator,
      openedAt: nowIso,
      openedAtLabel: formatTimePtBr(nowIso)
    };

    appendTableRow("TABS", newTab);
    state.selectedTabId = newTab.id;
    document.getElementById("newTabCode").value = "";
    document.getElementById("newTabCustomer").value = "";

    recordAudit("OPEN_TAB", `Aberta comanda ${code} (${location})`);
    renderAll();
  });
}

function renderAll() {
  const session = ensureSession();
  if (!session) return;

  renderOperatorHeader();
  renderTabsList();
  renderSelectedTabDetail();
}

document.addEventListener("DOMContentLoaded", () => {
  const session = ensureSession();
  if (!session) return;

  renderOperatorHeader();
  ensureMenuItems();
  bindOpenTabForm();

  const searchInput = document.getElementById("tabSearchInput");
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      state.filterQuery = e.target.value;
      renderTabsList();
    });
  }

  subscribeTempDb(() => {
    renderAll();
  });

  renderAll();
});
