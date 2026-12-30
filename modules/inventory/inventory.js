import {
  getSession,
  clearSession,
  getTableRows,
  upsertTableRow,
  appendTableRow,
  subscribeTempDb
} from "../../shared/api-client.js";
import { formatMoneyBR, formatNumberBR, formatDateTimeBR } from "../../shared/formatters.js";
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

function parseDecimalBR(raw) {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : NaN;
  const cleaned = String(raw || "")
    .replace(/R\$/gi, "")
    .replace(/\s+/g, "")
    .replace(/\.(?=\d{3}(?:,|$))/g, "")
    .replace(",", ".");
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
}

function syncTopbar(session) {
  const rightContainer = document.getElementById("moduleTopbarRight");
  if (!rightContainer) return;
  applyStandardTopbar({
    rightContainer,
    session,
    onLogout: () => {
      clearSession();
      window.location.href = "/Sistema_Restaurante/index.html?login=1";
    }
  });
}

function getSupplies() {
  return getTableRows("INVENTORY_ITEMS");
}

function getMovements() {
  return getTableRows("INVENTORY_MOVEMENTS");
}

function populateSupplySelect() {
  const select = document.getElementById("moveSupplySelect");
  if (!select) return;
  const rows = getSupplies();
  if (!rows.length) {
    select.innerHTML = `<option value="">Cadastre um insumo primeiro</option>`;
    return;
  }
  select.innerHTML = rows
    .map((item) => `<option value="${escapeAttr(item.id)}">${escapeHtml(item.name)} (${escapeHtml(item.unit || "UN")})</option>`)
    .join("");
}

function renderSummary() {
  const items = getSupplies();
  const movements = getMovements();

  const lowCount = items.filter((it) => Number(it.quantity || 0) <= Number(it.minQuantity || 0)).length;
  const totalValue = items.reduce(
    (acc, it) => acc + Number(it.quantity || 0) * Number(it.unitCost || 0),
    0
  );

  const elTotal = document.getElementById("kpiTotalItems");
  const elLow = document.getElementById("kpiLowStock");
  const elVal = document.getElementById("kpiStockValue");
  const elMov = document.getElementById("kpiMovementsCount");

  if (elTotal) elTotal.textContent = String(items.length);
  if (elLow) elLow.textContent = String(lowCount);
  if (elVal) elVal.textContent = formatMoneyBR(totalValue);
  if (elMov) elMov.textContent = String(movements.length);
}

function renderInventoryTable() {
  const tbody = document.getElementById("inventoryTableBody");
  if (!tbody) return;

  const query = (document.getElementById("supplySearch")?.value || "").trim().toLowerCase();
  const areaFilter = document.getElementById("supplyAreaFilter")?.value || "";

  const rows = getSupplies().filter((item) => {
    const matchArea = !areaFilter || item.area === areaFilter;
    const matchQuery = !query || String(item.name || "").toLowerCase().includes(query);
    return matchArea && matchQuery;
  });

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="6" style="color:#9fb0c0; text-align:center; padding:18px;">Nenhum insumo cadastrado em INVENTORY_ITEMS.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows
    .map((item) => {
      const qty = Number(item.quantity || 0);
      const minQty = Number(item.minQuantity || 0);
      const unit = item.unit || "UN";
      let statusHtml = `<span class="status-ok">NORMAL</span>`;
      if (qty <= 0) {
        statusHtml = `<span class="status-zero">ZERADO</span>`;
      } else if (qty <= minQty) {
        statusHtml = `<span class="status-low">ABAIXO DO MÍNIMO</span>`;
      }

      return `
        <tr>
          <td><strong>${escapeHtml(item.name)}</strong></td>
          <td>${escapeHtml(item.area || "COZINHA")}</td>
          <td>${formatNumberBR(qty)} ${escapeHtml(unit)}</td>
          <td>${formatNumberBR(minQty)} ${escapeHtml(unit)}</td>
          <td>${formatMoneyBR(Number(item.unitCost || 0))}</td>
          <td>${statusHtml}</td>
        </tr>
      `;
    })
    .join("");
}

function renderMovementsTable() {
  const tbody = document.getElementById("movementsTableBody");
  if (!tbody) return;

  const rows = getMovements().slice().reverse();
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="6" style="color:#9fb0c0; text-align:center; padding:18px;">Nenhuma movimentação registrada em INVENTORY_MOVEMENTS.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows
    .map(
      (mov) => `
      <tr>
        <td>${formatDateTimeBR(mov.createdAt || mov.timestamp)}</td>
        <td><strong>${escapeHtml(mov.itemName || "")}</strong></td>
        <td>${escapeHtml(mov.type || "")}</td>
        <td>${formatNumberBR(Number(mov.quantity || 0))} ${escapeHtml(mov.unit || "")}</td>
        <td>${escapeHtml(mov.operator || "")}</td>
        <td>${escapeHtml(mov.reason || "-")}</td>
      </tr>
    `
    )
    .join("");
}

function setMsg(id, text, isError = false) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = text;
  el.className = isError ? "form-msg error" : "form-msg";
}

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(val) {
  return escapeHtml(val).replace(/'/g, "&#39;");
}

function refreshAll() {
  renderSummary();
  populateSupplySelect();
  renderInventoryTable();
  renderMovementsTable();
}

function init() {
  const session = ensureSession();
  if (!session) return;

  resolveOperatorPermissions(session);
  syncTopbar(session);
  refreshAll();

  document.getElementById("supplyForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const name = document.getElementById("supplyName").value.trim().toUpperCase();
    const area = document.getElementById("supplyArea").value;
    const unit = document.getElementById("supplyUnit").value;
    const quantity = parseDecimalBR(document.getElementById("supplyQty").value);
    const minQuantity = parseDecimalBR(document.getElementById("supplyMinQty").value);
    const unitCost = parseDecimalBR(document.getElementById("supplyCost").value);

    if (!name || !Number.isFinite(quantity) || quantity < 0 || !Number.isFinite(minQuantity) || minQuantity < 0 || !Number.isFinite(unitCost) || unitCost < 0) {
      setMsg("supplyFormMsg", "Preencha nome e valores numéricos válidos.", true);
      return;
    }

    const existing = getSupplies().find((it) => String(it.name || "").toUpperCase() === name);
    const id = existing ? existing.id : `SUP-${Date.now()}`;
    const row = {
      id,
      name,
      area,
      unit,
      quantity,
      minQuantity,
      unitCost,
      updatedAt: new Date().toISOString()
    };

    upsertTableRow("INVENTORY_ITEMS", row);
    appendTableRow("AUDIT_LOGS", {
      id: `AUD-${Date.now()}`,
      module: "INVENTORY",
      action: existing ? "UPDATE_SUPPLY" : "CREATE_SUPPLY",
      operator: session.operator,
      details: `${name} (${formatNumberBR(quantity)} ${unit})`,
      createdAt: new Date().toISOString()
    });

    document.getElementById("supplyForm").reset();
    setMsg("supplyFormMsg", existing ? "Insumo atualizado no estoque." : "Insumo salvo no estoque.");
    refreshAll();
  });

  document.getElementById("movementForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const supplyId = document.getElementById("moveSupplySelect").value;
    const type = document.getElementById("moveType").value;
    const qty = parseDecimalBR(document.getElementById("moveQty").value);
    const reason = document.getElementById("moveReason").value.trim().toUpperCase();

    if (!supplyId || !Number.isFinite(qty) || qty <= 0) {
      setMsg("moveFormMsg", "Selecione um insumo e informe uma quantidade maior que zero.", true);
      return;
    }

    const item = getSupplies().find((it) => String(it.id) === String(supplyId));
    if (!item) {
      setMsg("moveFormMsg", "Insumo não encontrado.", true);
      return;
    }

    let nextQty = Number(item.quantity || 0);
    if (type === "ENTRADA") {
      nextQty += qty;
    } else if (type === "SAIDA" || type === "PERDA") {
      nextQty = Math.max(0, nextQty - qty);
    } else if (type === "CONTAGEM") {
      nextQty = qty;
    }

    upsertTableRow("INVENTORY_ITEMS", {
      ...item,
      quantity: nextQty,
      updatedAt: new Date().toISOString()
    });

    appendTableRow("INVENTORY_MOVEMENTS", {
      id: `MOV-${Date.now()}`,
      supplyId: item.id,
      itemName: item.name,
      unit: item.unit || "UN",
      type,
      quantity: qty,
      resultingQuantity: nextQty,
      reason: reason || type,
      operator: session.operator,
      createdAt: new Date().toISOString()
    });

    appendTableRow("AUDIT_LOGS", {
      id: `AUD-${Date.now()}`,
      module: "INVENTORY",
      action: `STOCK_${type}`,
      operator: session.operator,
      details: `${item.name}: ${type} ${formatNumberBR(qty)} ${item.unit || "UN"}`,
      createdAt: new Date().toISOString()
    });

    document.getElementById("moveForm").reset();
    setMsg("moveFormMsg", "Movimentação registrada e saldo atualizado.");
    refreshAll();
  });

  document.getElementById("supplySearch").addEventListener("input", renderInventoryTable);
  document.getElementById("supplyAreaFilter").addEventListener("change", renderInventoryTable);

  subscribeTempDb(() => {
    const activeSession = getSession() || session;
    syncTopbar(activeSession);
    refreshAll();
  });
}

init();
