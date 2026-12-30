import {
  getSession,
  clearSession,
  getTableRows,
  setTableRows,
  upsertTableRow,
  deleteTableRow,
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

const DEFAULT_MENU_ITEMS = [
  { id: "ITM-01", code: "01", name: "X-BURGER DA CASA", category: "LANCHES", station: "COZINHA", price: 32.0, description: "Pao brioche, blend da casa 160g, queijo prato e molho especial.", available: true },
  { id: "ITM-02", code: "02", name: "BATATA FRITA MEDIA", category: "PORCOES", station: "COZINHA", price: 22.0, description: "Porcao crocante temperada com ervas finas.", available: true },
  { id: "ITM-03", code: "03", name: "REFRIGERANTE LATA", category: "BEBIDAS", station: "BAR", price: 7.5, description: "Lata 350ml bem gelada.", available: true },
  { id: "ITM-04", code: "04", name: "CHOPP PILSEN 300ML", category: "BEBIDAS", station: "BAR", price: 11.0, description: "Chopp claro tirado na hora.", available: true }
];

const state = {
  search: ""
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
    titleText: "04 · Cardápio & QR Code",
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

function getMenuItems() {
  const rows = getTableRows("MENU_ITEMS");
  if (rows.length > 0) return rows;
  return setTableRows("MENU_ITEMS", DEFAULT_MENU_ITEMS);
}

function renderMenuTable() {
  const tbody = document.getElementById("menuTableBody");
  const countEl = document.getElementById("menuCount");
  const allRows = getMenuItems();
  const q = normalizeText(state.search);

  const filtered = allRows.filter((item) => {
    if (!q) return true;
    const hay = `${item.name || ""} ${item.category || ""} ${item.station || ""}`;
    return normalizeText(hay).includes(q);
  });

  if (countEl) countEl.textContent = String(filtered.length);
  if (!tbody) return;

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" class="muted">Nenhum item encontrado no cardápio.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((item) => {
      const available = item.available !== false;
      return `
        <tr>
          <td>
            <strong>${escapeHtml(item.name)}</strong>
            ${item.description ? `<br><small class="muted">${escapeHtml(item.description)}</small>` : ""}
          </td>
          <td>${escapeHtml(item.category || "GERAL")}</td>
          <td>${escapeHtml(item.station || "COZINHA")}</td>
          <td>R$ ${formatNumberPtBr(item.price)}</td>
          <td>
            <span class="${available ? "status-on" : "status-off"}">${available ? "DISPONÍVEL" : "INDISPONÍVEL"}</span>
          </td>
          <td>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="btn small" data-edit-id="${escapeHtml(item.id)}">Editar</button>
              <button type="button" class="btn small" data-toggle-id="${escapeHtml(item.id)}">${available ? "Pausar" : "Ativar"}</button>
              <button type="button" class="btn small danger" data-delete-id="${escapeHtml(item.id)}">Excluir</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");

  tbody.querySelectorAll("[data-edit-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = allRows.find((r) => String(r.id) === String(btn.dataset.editId));
      if (!target) return;
      document.getElementById("editingMenuId").value = target.id;
      document.getElementById("menuItemName").value = target.name || "";
      document.getElementById("menuItemCategory").value = target.category || "";
      document.getElementById("menuItemStation").value = target.station || "COZINHA";
      document.getElementById("menuItemPrice").value = formatNumberPtBr(target.price || 0);
      document.getElementById("menuItemDesc").value = target.description || "";
      document.getElementById("menuItemAvailable").checked = target.available !== false;
      document.getElementById("menuFormTitle").textContent = `Editando: ${target.name}`;
      document.getElementById("btnCancelMenuEdit").style.display = "inline-flex";
    });
  });

  tbody.querySelectorAll("[data-toggle-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = allRows.find((r) => String(r.id) === String(btn.dataset.toggleId));
      if (!target) return;
      const nextAvail = target.available === false;
      upsertTableRow("MENU_ITEMS", { ...target, available: nextAvail });
      appendTableRow("AUDIT_LOGS", {
        id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        timestamp: new Date().toISOString(),
        operator: ensureSession()?.operator || "OPERADOR",
        module: "MENU",
        action: "TOGGLE_MENU_ITEM",
        details: normalizeText(`${target.name} -> ${nextAvail ? "DISPONIVEL" : "INDISPONIVEL"}`)
      });
      renderMenuTable();
    });
  });

  tbody.querySelectorAll("[data-delete-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.deleteId;
      const target = allRows.find((r) => String(r.id) === String(id));
      deleteTableRow("MENU_ITEMS", id);
      appendTableRow("AUDIT_LOGS", {
        id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        timestamp: new Date().toISOString(),
        operator: ensureSession()?.operator || "OPERADOR",
        module: "MENU",
        action: "DELETE_MENU_ITEM",
        details: normalizeText(`Removido item ${target?.name || id}`)
      });
      renderMenuTable();
    });
  });
}

function resetMenuForm() {
  document.getElementById("editingMenuId").value = "";
  document.getElementById("menuItemForm").reset();
  document.getElementById("menuItemAvailable").checked = true;
  document.getElementById("menuFormTitle").textContent = "Novo Item do Cardápio";
  document.getElementById("btnCancelMenuEdit").style.display = "none";
}

function setupQrWidget() {
  const digitalUrl = `${window.location.origin}/Sistema_Restaurante/modules/menu/digital_menu.html`;
  const urlEl = document.getElementById("menuQrUrlText");
  const imgEl = document.getElementById("menuQrImage");
  const copyBtn = document.getElementById("btnCopyMenuQr");

  if (urlEl) urlEl.textContent = digitalUrl;
  if (imgEl) {
    imgEl.src = `https://api.qrserver.com/v1/create-qr-code/?size=170x170&data=${encodeURIComponent(digitalUrl)}`;
  }
  if (copyBtn) {
    copyBtn.addEventListener("click", () => {
      if (navigator.clipboard) {
        navigator.clipboard.writeText(digitalUrl).catch(() => {});
      }
    });
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const session = ensureSession();
  if (!session) return;

  renderHeader(session);
  getMenuItems();
  setupQrWidget();
  renderMenuTable();

  document.getElementById("menuSearchInput")?.addEventListener("input", (event) => {
    state.search = event.target.value || "";
    renderMenuTable();
  });

  document.getElementById("btnCancelMenuEdit")?.addEventListener("click", () => {
    resetMenuForm();
    document.getElementById("menuFormMsg").textContent = "";
  });

  document.getElementById("menuItemForm")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const editingId = document.getElementById("editingMenuId").value.trim();
    const name = normalizeText(document.getElementById("menuItemName").value);
    const category = normalizeText(document.getElementById("menuItemCategory").value) || "GERAL";
    const station = document.getElementById("menuItemStation").value || "COZINHA";
    const price = parsePtBrNumber(document.getElementById("menuItemPrice").value, NaN);
    const description = String(document.getElementById("menuItemDesc").value || "").trim();
    const available = document.getElementById("menuItemAvailable").checked;
    const msgEl = document.getElementById("menuFormMsg");

    if (!name || !Number.isFinite(price) || price <= 0) {
      if (msgEl) msgEl.textContent = "Informe nome do item e preço válido maior que zero.";
      return;
    }

    const id = editingId || `ITM-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    upsertTableRow("MENU_ITEMS", {
      id,
      code: id.slice(-4),
      name,
      category,
      station,
      price,
      description,
      available
    });

    appendTableRow("AUDIT_LOGS", {
      id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      operator: session.operator,
      module: "MENU",
      action: editingId ? "UPDATE_MENU_ITEM" : "CREATE_MENU_ITEM",
      details: normalizeText(`${name} (${category}) - R$ ${formatNumberPtBr(price)}`)
    });

    resetMenuForm();
    if (msgEl) msgEl.textContent = editingId ? "Item atualizado no cardápio." : "Item adicionado ao cardápio.";
    renderMenuTable();
  });

  subscribeTempDb(() => {
    const activeSession = getSession() || session;
    renderHeader(activeSession);
    renderMenuTable();
  });
});