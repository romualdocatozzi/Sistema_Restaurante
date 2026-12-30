import {
  getSession,
  clearSession,
  getTableRows,
  upsertTableRow,
  appendTableRow,
  subscribeTempDb
} from "../../shared/api-client.js";
import {
  formatNumberPtBr,
  parsePtBrNumber,
  normalizeText
} from "../../shared/formatters.js";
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

function escapeAttr(val) {
  return escapeHtml(val).replace(/'/g, "&#39;");
}

function formatDateTimePtBr(isoOrTs) {
  if (!isoOrTs) return "-";
  const d = new Date(isoOrTs);
  if (Number.isNaN(d.getTime())) return String(isoOrTs);
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function renderHeader(session) {
  const activeSession = session || ensureSession();
  if (!activeSession) return;
  const perms = resolveOperatorPermissions(activeSession);
  const rightContainer = document.getElementById("moduleTopbarRight");
  if (!rightContainer) return;

  applyStandardTopbar({
    rightContainer,
    titleText: "05 · Estoque",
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

function getSupplies() {
  return getTableRows("INVENTORY_ITEMS");
}

function getMovements() {
  return getTableRows("INVENTORY_MOVEMENTS");
}

function populateSupplySelect(selectedId = "") {
  const select = document.getElementById("moveSupplySelect");
  if (!select) return;
  const rows = getSupplies();
  if (!rows.length) {
    select.innerHTML = `<option value="">Cadastre um insumo primeiro</option>`;
    return;
  }
  const currentVal = selectedId || select.value;
  select.innerHTML = rows
    .map(
      (item) =>
        `<option value="${escapeAttr(item.id)}" ${String(item.id) === String(currentVal) ? "selected" : ""}>${escapeHtml(item.name)} (${escapeHtml(item.unit || "UN")})</option>`
    )
    .join("");
}

function renderSummary() {
  const items = getSupplies();
  const movements = getMovements();

  const lowCount = items.filter((it) => Number(it.quantity || 0) <= Number(it.minQuantity || 0)).length;
  const totalValue = items.reduce(
    (acc, it) => acc + (Number(it.quantity) || 0) * (Number(it.unitCost) || 0),
    0
  );

  const elTotal = document.getElementById("kpiTotalItems");
  const elLow = document.getElementById("kpiLowStock");
  const elVal = document.getElementById("kpiStockValue");
  const elMov = document.getElementById("kpiMovementsCount");

  if (elTotal) elTotal.textContent = String(items.length);
  if (elLow) elLow.textContent = String(lowCount);
  if (elVal) elVal.textContent = `R$ ${formatNumberPtBr(totalValue)}`;
  if (elMov) elMov.textContent = String(movements.length);
}

function renderInventoryTable() {
  const tbody = document.getElementById("inventoryTableBody");
  if (!tbody) return;

  const query = normalizeText(document.getElementById("supplySearch")?.value || "");
  const areaFilter = normalizeText(document.getElementById("supplyAreaFilter")?.value || "");

  const rows = getSupplies().filter((item) => {
    const itemArea = normalizeText(item.area || "COZINHA");
    const matchArea = !areaFilter || itemArea === areaFilter;
    const matchQuery = !query || normalizeText(`${item.name || ""} ${item.area || ""} ${item.unit || ""}`).includes(query);
    return matchArea && matchQuery;
  });

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="muted" style="text-align:center; padding:18px;">Nenhum insumo cadastrado em INVENTORY_ITEMS.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows
    .map((item) => {
      const qty = Number(item.quantity) || 0;
      const minQty = Number(item.minQuantity) || 0;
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
          <td>${formatNumberPtBr(qty)} ${escapeHtml(unit)}</td>
          <td>${formatNumberPtBr(minQty)} ${escapeHtml(unit)}</td>
          <td>R$ ${formatNumberPtBr(Number(item.unitCost) || 0)}</td>
          <td>${statusHtml}</td>
          <td>
            <button type="button" class="btn small" data-edit-supply="${escapeAttr(item.id)}">Editar</button>
          </td>
        </tr>
      `;
    })
    .join("");

  tbody.querySelectorAll("[data-edit-supply]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = getSupplies().find((it) => String(it.id) === String(btn.dataset.editSupply));
      if (!target) return;
      document.getElementById("editingSupplyId").value = target.id;
      document.getElementById("supplyName").value = target.name || "";
      document.getElementById("supplyArea").value = target.area || "COZINHA";
      document.getElementById("supplyUnit").value = target.unit || "UN";
      document.getElementById("supplyQty").value = formatNumberPtBr(Number(target.quantity) || 0);
      document.getElementById("supplyMinQty").value = formatNumberPtBr(Number(target.minQuantity) || 0);
      document.getElementById("supplyCost").value = formatNumberPtBr(Number(target.unitCost) || 0);
      document.getElementById("supplyFormTitle").textContent = `Editando: ${target.name}`;
      document.getElementById("btnCancelSupplyEdit").style.display = "inline-flex";
      populateSupplySelect(target.id);
    });
  });
}

function renderMovementsTable() {
  const tbody = document.getElementById("movementsTableBody");
  if (!tbody) return;

  const rows = getMovements().slice().reverse();
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="muted" style="text-align:center; padding:18px;">Nenhuma movimentação registrada em INVENTORY_MOVEMENTS.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows
    .map(
      (mov) => `
      <tr>
        <td>${escapeHtml(formatDateTimePtBr(mov.createdAt || mov.timestamp))}</td>
        <td><strong>${escapeHtml(mov.itemName || "")}</strong></td>
        <td>${escapeHtml(mov.type || "")}</td>
        <td>${formatNumberPtBr(Number(mov.quantity) || 0)} ${escapeHtml(mov.unit || "")}</td>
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

function resetSupplyForm() {
  document.getElementById("editingSupplyId").value = "";
  document.getElementById("supplyForm").reset();
  document.getElementById("supplyFormTitle").textContent = "Cadastrar / Atualizar Insumo";
  document.getElementById("btnCancelSupplyEdit").style.display = "none";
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

  renderHeader(session);
  refreshAll();

  document.getElementById("btnCancelSupplyEdit")?.addEventListener("click", () => {
    resetSupplyForm();
    setMsg("supplyFormMsg", "");
  });

  document.getElementById("supplyForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const activeSession = ensureSession();
    if (!activeSession) return;

    const editingId = document.getElementById("editingSupplyId").value.trim();
    const name = normalizeText(document.getElementById("supplyName").value);
    const area = normalizeText(document.getElementById("supplyArea").value) || "COZINHA";
    const unit = normalizeText(document.getElementById("supplyUnit").value) || "UN";
    const quantity = parsePtBrNumber(document.getElementById("supplyQty").value, NaN);
    const minQuantity = parsePtBrNumber(document.getElementById("supplyMinQty").value, NaN);
    const unitCost = parsePtBrNumber(document.getElementById("supplyCost").value, NaN);

    if (
      !name ||
      !Number.isFinite(quantity) ||
      quantity < 0 ||
      !Number.isFinite(minQuantity) ||
      minQuantity < 0 ||
      !Number.isFinite(unitCost) ||
      unitCost < 0
    ) {
      setMsg("supplyFormMsg", "Preencha nome e valores numéricos válidos.", true);
      return;
    }

    const existing =
      (editingId ? getSupplies().find((it) => String(it.id) === editingId) : null) ||
      getSupplies().find((it) => normalizeText(it.name) === name);

    const id = existing ? existing.id : `SUP-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const nowIso = new Date().toISOString();
    const row = {
      id,
      name,
      area,
      unit,
      quantity,
      minQuantity,
      unitCost,
      updatedAt: nowIso
    };

    upsertTableRow("INVENTORY_ITEMS", row);
    appendTableRow("AUDIT_LOGS", {
      id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: nowIso,
      module: "INVENTORY",
      action: existing ? "UPDATE_SUPPLY" : "CREATE_SUPPLY",
      operator: activeSession.operator,
      details: normalizeText(`${name} (${formatNumberPtBr(quantity)} ${unit})`),
      createdAt: nowIso
    });

    resetSupplyForm();
    setMsg("supplyFormMsg", existing ? "Insumo atualizado no estoque." : "Insumo salvo no estoque.", false);
    refreshAll();
    populateSupplySelect(id);
  });

  document.getElementById("movementForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const activeSession = ensureSession();
    if (!activeSession) return;

    const supplyId = document.getElementById("moveSupplySelect").value;
    const type = normalizeText(document.getElementById("moveType").value);
    const qty = parsePtBrNumber(document.getElementById("moveQty").value, NaN);
    const reason = normalizeText(document.getElementById("moveReason").value);

    if (!supplyId || !Number.isFinite(qty) || qty <= 0) {
      setMsg("moveFormMsg", "Selecione um insumo e informe uma quantidade maior que zero.", true);
      return;
    }

    const item = getSupplies().find((it) => String(it.id) === String(supplyId));
    if (!item) {
      setMsg("moveFormMsg", "Insumo não encontrado.", true);
      return;
    }

    let nextQty = Number(item.quantity) || 0;
    if (type === "ENTRADA") {
      nextQty += qty;
    } else if (type === "SAIDA" || type === "PERDA") {
      nextQty = Math.max(0, nextQty - qty);
    } else if (type === "CONTAGEM") {
      nextQty = qty;
    }

    const nowIso = new Date().toISOString();
    upsertTableRow("INVENTORY_ITEMS", {
      ...item,
      quantity: nextQty,
      updatedAt: nowIso
    });

    appendTableRow("INVENTORY_MOVEMENTS", {
      id: `MOV-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      supplyId: item.id,
      itemName: item.name,
      unit: item.unit || "UN",
      type,
      quantity: qty,
      resultingQuantity: nextQty,
      reason: reason || type,
      operator: activeSession.operator,
      createdAt: nowIso
    });

    appendTableRow("AUDIT_LOGS", {
      id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: nowIso,
      module: "INVENTORY",
      action: normalizeText(`STOCK_${type}`),
      operator: activeSession.operator,
      details: normalizeText(`${item.name}: ${type} ${formatNumberPtBr(qty)} ${item.unit || "UN"}`),
      createdAt: nowIso
    });

    document.getElementById("moveForm").reset();
    populateSupplySelect(item.id);
    setMsg("moveFormMsg", "Movimentação registrada e saldo atualizado.", false);
    refreshAll();
  });

  document.getElementById("supplySearch").addEventListener("input", renderInventoryTable);
  document.getElementById("supplyAreaFilter").addEventListener("change", renderInventoryTable);

  subscribeTempDb(() => {
    const activeSession = getSession() || session;
    renderHeader(activeSession);
    refreshAll();
  });
}

init();
