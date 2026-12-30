// Modulo PDV Balcao & Delivery conectado ao banco temporario, sessao e barra padronizada
import {
  getSession,
  getTableRows,
  setTableRows,
  appendTableRow,
  subscribeTempDb
} from "../../shared/api-client.js";
import {
  formatNumberPtBr,
  parsePtBrNumber,
  normalizeDeliveryCode,
  formatTimePtBr,
  normalizeText
} from "../../shared/formatters.js";
import {
  applyStandardTopbar,
  resolveOperatorPermissions
} from "../../shared/topbar-permissions.js";

const DEFAULT_POS_MENU = [
  { id: "ITM-01", code: "01", name: "X-BURGER DA CASA", category: "LANCHES", station: "COZINHA", price: 32.0, available: true },
  { id: "ITM-02", code: "02", name: "BATATA FRITA MEDIA", category: "PORCOES", station: "COZINHA", price: 22.0, available: true },
  { id: "ITM-03", code: "03", name: "REFRIGERANTE LATA", category: "BEBIDAS", station: "BAR", price: 7.5, available: true },
  { id: "ITM-04", code: "04", name: "CHOPP PILSEN 300ML", category: "BEBIDAS", station: "BAR", price: 11.0, available: true }
];

const state = {
  mode: "COUNTER", // COUNTER | DELIVERY
  cart: []
};

function renderHeader() {
  const session = getSession() || { operator: "CAIXA 01", role: "CASHIER" };
  resolveOperatorPermissions(session);

  applyStandardTopbar({
    titleText: "03 · PDV Balcão & Delivery",
    adminHref: "/Sistema_Restaurante/index.html",
    loginHref: "/Sistema_Restaurante/index.html?login=1",
    extraRightElements: []
  });
}

function getMenuCatalog() {
  const rows = getTableRows("MENU_ITEMS");
  if (rows.length > 0) return rows.filter((m) => m.available !== false);
  setTableRows("MENU_ITEMS", DEFAULT_POS_MENU);
  return DEFAULT_POS_MENU;
}

function getDeliveryFeeValue() {
  if (state.mode !== "DELIVERY") return 0;
  const input = document.getElementById("posDeliveryFee");
  if (!input) return 0;
  const parsed = parsePtBrNumber(input.value, 0);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function computeSubtotal() {
  return state.cart.reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.qty) || 1), 0);
}

function setMode(nextMode) {
  state.mode = nextMode === "DELIVERY" ? "DELIVERY" : "COUNTER";
  const btnCounter = document.getElementById("btnModeCounter");
  const btnDelivery = document.getElementById("btnModeDelivery");
  const deliveryFields = document.getElementById("deliveryFields");

  if (btnCounter) btnCounter.classList.toggle("active", state.mode === "COUNTER");
  if (btnDelivery) btnDelivery.classList.toggle("active", state.mode === "DELIVERY");
  if (deliveryFields) deliveryFields.classList.toggle("active", state.mode === "DELIVERY");

  renderTotals();
}

function renderCatalog() {
  const grid = document.getElementById("posCatalogGrid");
  if (!grid) return;

  const catalog = getMenuCatalog();
  grid.innerHTML = catalog
    .map(
      (item) => `
      <button type="button" class="product-tile" data-add-menu="${item.id}">
        <div>
          <div class="product-name">${item.name}</div>
          <div class="product-meta">${item.category || "GERAL"} · ${item.station || "COZINHA"}</div>
        </div>
        <div class="product-price">R$ ${formatNumberPtBr(item.price)}</div>
      </button>
    `
    )
    .join("");

  grid.querySelectorAll("[data-add-menu]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.addMenu;
      const product = catalog.find((p) => p.id === id);
      if (!product) return;

      const existing = state.cart.find((c) => c.id === product.id);
      if (existing) {
        existing.qty += 1;
      } else {
        state.cart.push({
          id: product.id,
          name: product.name,
          station: product.station || "COZINHA",
          price: Number(product.price) || 0,
          qty: 1
        });
      }
      renderCartAndTotals();
    });
  });
}

function renderCartAndTotals() {
  const listEl = document.getElementById("posCartList");
  if (listEl) {
    if (state.cart.length === 0) {
      listEl.innerHTML = `<div class="muted" style="font-size:0.85rem;">Clique em um item do cardápio para adicionar ao pedido.</div>`;
    } else {
      listEl.innerHTML = state.cart
        .map(
          (item, idx) => `
          <div class="cart-row">
            <div>
              <strong>${item.name}</strong>
              <div class="muted" style="font-size:0.76rem;">R$ ${formatNumberPtBr(item.price)} un. · ${item.station}</div>
            </div>
            <div class="qty-controls">
              <button type="button" class="btn-mini" data-dec-idx="${idx}">-</button>
              <strong>${item.qty}</strong>
              <button type="button" class="btn-mini" data-inc-idx="${idx}">+</button>
              <button type="button" class="btn-mini" data-rem-idx="${idx}">x</button>
            </div>
          </div>
        `
        )
        .join("");

      listEl.querySelectorAll("[data-dec-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const i = Number(btn.dataset.decIdx);
          if (!state.cart[i]) return;
          if (state.cart[i].qty > 1) {
            state.cart[i].qty -= 1;
          } else {
            state.cart.splice(i, 1);
          }
          renderCartAndTotals();
        });
      });

      listEl.querySelectorAll("[data-inc-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const i = Number(btn.dataset.incIdx);
          if (!state.cart[i]) return;
          state.cart[i].qty += 1;
          renderCartAndTotals();
        });
      });

      listEl.querySelectorAll("[data-rem-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const i = Number(btn.dataset.remIdx);
          state.cart.splice(i, 1);
          renderCartAndTotals();
        });
      });
    }
  }

  renderTotals();
}

function renderTotals() {
  const subtotal = computeSubtotal();
  const fee = getDeliveryFeeValue();
  const total = subtotal + fee;

  const subEl = document.getElementById("posSubtotalText");
  const feeEl = document.getElementById("posDeliveryFeeText");
  const totEl = document.getElementById("posGrandTotalText");

  if (subEl) subEl.textContent = `R$ ${formatNumberPtBr(subtotal)}`;
  if (feeEl) feeEl.textContent = `R$ ${formatNumberPtBr(fee)}`;
  if (totEl) totEl.textContent = `R$ ${formatNumberPtBr(total)}`;
}

function renderRecentPosOrders() {
  const tbody = document.getElementById("posRecentOrdersBody");
  if (!tbody) return;

  const entries = getTableRows("FINANCIAL_ENTRIES").filter((e) => e.origin === "POS");
  if (entries.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="muted">Nenhuma venda de balcão ou delivery registrada.</td></tr>`;
    return;
  }

  tbody.innerHTML = entries
    .slice()
    .reverse()
    .slice(0, 8)
    .map(
      (e) => `
      <tr>
        <td><strong>${e.referenceCode || e.id}</strong></td>
        <td>${e.channel || "BALCAO"}</td>
        <td>${e.customer || "CONSUMIDOR"}</td>
        <td>R$ ${formatNumberPtBr(e.amount)}</td>
      </tr>
    `
    )
    .join("");
}

function submitPosSale() {
  const statusEl = document.getElementById("posStatusBanner");
  if (state.cart.length === 0) {
    if (statusEl) statusEl.textContent = "Adicione ao menos 1 item antes de confirmar a venda.";
    return;
  }

  const session = getSession() || { operator: "CAIXA 01", role: "CASHIER" };
  const customerInput = document.getElementById("posCustomerName")?.value || "";
  const paymentMethod = document.getElementById("posPaymentMethod")?.value || "PIX";
  const notes = normalizeText(document.getElementById("posOrderNotes")?.value || "");
  const phone = normalizeText(document.getElementById("posCustomerPhone")?.value || "");
  const address = normalizeText(document.getElementById("posDeliveryAddress")?.value || "");

  const channel = state.mode === "DELIVERY" ? "DELIVERY" : "BALCAO";
  const customer = normalizeText(customerInput) || (state.mode === "DELIVERY" ? "CLIENTE ENTREGA" : "BALCAO");
  const fee = getDeliveryFeeValue();
  const subtotal = computeSubtotal();
  const grandTotal = subtotal + fee;

  const nowIso = new Date().toISOString();
  const existingPos = getTableRows("FINANCIAL_ENTRIES").filter((e) => e.origin === "POS");
  const codePrefix = state.mode === "DELIVERY" ? "DLV" : "BLC";
  const refCode = normalizeDeliveryCode(`${codePrefix}-${String(existingPos.length + 1).padStart(3, "0")}`);

  for (const item of state.cart) {
    const orderId = `POS-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    appendTableRow("ORDERS", {
      id: orderId,
      tabCode: refCode,
      location: channel,
      itemId: item.id,
      itemName: item.name,
      station: item.station || "COZINHA",
      qty: item.qty,
      price: item.price,
      notes,
      status: "SENT_TO_KDS",
      operator: session.operator,
      createdAt: nowIso
    });

    appendTableRow("KITCHEN_ORDERS", {
      id: `KDS-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      orderId,
      source: "POS",
      tabCode: refCode,
      location: `${channel} · ${customer}`,
      itemName: item.name,
      station: item.station || "COZINHA",
      qty: item.qty,
      notes,
      status: "QUEUED",
      createdAt: nowIso,
      createdAtLabel: formatTimePtBr(nowIso)
    });
  }

  appendTableRow("FINANCIAL_ENTRIES", {
    id: `FIN-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    origin: "POS",
    channel,
    referenceCode: refCode,
    customer,
    phone,
    address,
    deliveryFee: fee,
    paymentMethod,
    amount: grandTotal,
    status: "SETTLED",
    operator: session.operator,
    createdAt: nowIso
  });

  appendTableRow("AUDIT_LOGS", {
    id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: nowIso,
    operator: session.operator,
    module: "POS",
    action: `POS_${channel}_SALE`,
    details: normalizeText(`Venda ${refCode} (${customer}) por R$ ${formatNumberPtBr(grandTotal)}`)
  });

  state.cart = [];
  if (document.getElementById("posCustomerName")) document.getElementById("posCustomerName").value = "";
  if (document.getElementById("posOrderNotes")) document.getElementById("posOrderNotes").value = "";
  if (document.getElementById("posCustomerPhone")) document.getElementById("posCustomerPhone").value = "";
  if (document.getElementById("posDeliveryAddress")) document.getElementById("posDeliveryAddress").value = "";

  if (statusEl) {
    statusEl.textContent = `Venda ${refCode} registrada (R$ ${formatNumberPtBr(grandTotal)}) e enviada ao KDS e Financeiro.`;
  }

  renderCartAndTotals();
  renderRecentPosOrders();
}

document.addEventListener("DOMContentLoaded", () => {
  renderHeader();
  renderCatalog();
  renderCartAndTotals();
  renderRecentPosOrders();

  document.getElementById("btnModeCounter")?.addEventListener("click", () => setMode("COUNTER"));
  document.getElementById("btnModeDelivery")?.addEventListener("click", () => setMode("DELIVERY"));
  document.getElementById("posDeliveryFee")?.addEventListener("input", renderTotals);
  document.getElementById("btnSubmitPosOrder")?.addEventListener("click", submitPosSale);

  subscribeTempDb(() => {
    renderHeader();
    renderCatalog();
    renderRecentPosOrders();
  });
});
