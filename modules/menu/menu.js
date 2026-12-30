import {
  getSession,
  clearSession,
  getTableRows,
  upsertTableRow,
  deleteTableRow,
  appendAuditLog,
  subscribeTempDb
} from "../../shared/api-client.js";
import { formatMoneyBR } from "../../shared/formatters.js";
import {
  applyStandardTopbar,
  resolveOperatorPermissions
} from "../../shared/topbar-permissions.js";

const DIGITAL_MENU_URL = `${window.location.origin}/Sistema_Restaurante/modules/menu/digital_menu.html`;

const DEFAULT_STARTER_ITEMS = [
  {
    id: "MENU-001",
    name: "X-BURGER DA CASA",
    category: "LANCHES",
    station: "COZINHA",
    price: 32.0,
    active: true,
    description: "Blend bovino 160g, queijo prato, pão brioche e molho da casa."
  },
  {
    id: "MENU-002",
    name: "REFRIGERANTE LATA",
    category: "BEBIDAS",
    station: "BAR",
    price: 7.5,
    active: true,
    description: "Lata 350ml gelada."
  }
];

function ensureSession() {
  const session = getSession();
  if (!session || !session.operator) {
    window.location.href = "/Sistema_Restaurante/index.html?login=1";
    return null;
  }
  return session;
}

function parsePriceBR(raw) {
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

function getMenuItems() {
  return getTableRows("MENU_ITEMS");
}

function renderMenuTable(session, perms) {
  const tbody = document.getElementById("menuTableBody");
  const countEl = document.getElementById("itemsCount");
  const query = (document.getElementById("searchInput")?.value || "").trim().toLowerCase();
  const catFilter = document.getElementById("categoryFilter")?.value || "";

  const rows = getMenuItems().filter((item) => {
    const matchesCat = !catFilter || item.category === catFilter;
    const matchesQuery =
      !query ||
      String(item.name || "").toLowerCase().includes(query) ||
      String(item.description || "").toLowerCase().includes(query);
    return matchesCat && matchesQuery;
  });

  if (countEl) countEl.textContent = String(rows.length);
  if (!tbody) return;

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="6" style="color:#9fb0c0; text-align:center; padding:18px;">Nenhum item encontrado em MENU_ITEMS.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows
    .map((item) => {
      const isActive = item.active !== false;
      return `
        <tr>
          <td>
            <strong>${escapeHtml(item.name)}</strong>
            ${item.description ? `<div style="font-size:0.78rem; color:#9fb0c0;">${escapeHtml(item.description)}</div>` : ""}
          </td>
          <td>${escapeHtml(item.category || "LANCHES")}</td>
          <td>${escapeHtml(item.station || "COZINHA")}</td>
          <td>${formatMoneyBR(Number(item.price || 0))}</td>
          <td><span class="${isActive ? "badge-ok" : "badge-off"}">${isActive ? "Disponível" : "Indisponível"}</span></td>
          <td>
            <div class="actions-cell">
              <button class="btn small" type="button" data-action="toggle" data-id="${escapeAttr(item.id)}" ${!perms.canManageMenu ? "disabled" : ""}>
                ${isActive ? "Pausar" : "Ativar"}
              </button>
              <button class="btn small" type="button" data-action="edit" data-id="${escapeAttr(item.id)}" ${!perms.canManageMenu ? "disabled" : ""}>
                Editar
              </button>
              <button class="btn small danger" type="button" data-action="delete" data-id="${escapeAttr(item.id)}" ${!perms.canManageMenu ? "disabled" : ""}>
                Excluir
              </button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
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

function setFormMessage(text, isError = false) {
  const el = document.getElementById("formMsg");
  if (!el) return;
  el.textContent = text;
  el.className = isError ? "form-msg error" : "form-msg";
}

function resetForm() {
  document.getElementById("editingItemId").value = "";
  document.getElementById("menuItemForm").reset();
  document.getElementById("formTitle").textContent = "Novo Item do Cardápio";
  document.getElementById("btnCancelEdit").style.display = "none";
}

function initQr() {
  const img = document.getElementById("qrCodeImg");
  const label = document.getElementById("qrUrlLabel");
  if (label) label.textContent = DIGITAL_MENU_URL;
  if (img) {
    img.src = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(DIGITAL_MENU_URL)}`;
  }
  document.getElementById("btnCopyQr")?.addEventListener("click", () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(DIGITAL_MENU_URL).catch(() => {});
    }
    setFormMessage("Link do cardápio virtual copiado.");
  });
}

function init() {
  const session = ensureSession();
  if (!session) return;

  const perms = resolveOperatorPermissions(session);
  syncTopbar(session);
  initQr();

  if (!perms.canManageMenu) {
    setFormMessage("Seu perfil possui visualização do cardápio, mas não pode alterar preços ou itens.", true);
    document.getElementById("btnSaveItem").disabled = true;
  }

  document.getElementById("menuItemForm").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!perms.canManageMenu) {
      setFormMessage("Permissão negada para alterar o cardápio.", true);
      return;
    }

    const editingId = document.getElementById("editingItemId").value.trim();
    const name = document.getElementById("itemName").value.trim().toUpperCase();
    const category = document.getElementById("itemCategory").value;
    const station = document.getElementById("itemStation").value;
    const price = parsePriceBR(document.getElementById("itemPrice").value);
    const active = document.getElementById("itemActive").value === "true";
    const description = document.getElementById("itemDesc").value.trim();

    if (!name || !Number.isFinite(price) || price < 0) {
      setFormMessage("Informe um nome válido e um preço igual ou maior que zero.", true);
      return;
    }

    const id = editingId || `MENU-${Date.now()}`;
    const row = { id, name, category, station, price, active, description };
    upsertTableRow("MENU_ITEMS", row);
    appendAuditLog({
      module: "MENU",
      action: editingId ? "UPDATE_MENU_ITEM" : "CREATE_MENU_ITEM",
      operator: session.operator,
      details: `${name} (${formatMoneyBR(price)})`
    });

    resetForm();
    setFormMessage(editingId ? "Item atualizado no cardápio." : "Item adicionado ao cardápio.");
    renderMenuTable(session, perms);
  });

  document.getElementById("btnCancelEdit").addEventListener("click", () => {
    resetForm();
    setFormMessage("");
  });

  document.getElementById("menuTableBody").addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-action]");
    if (!btn || !perms.canManageMenu) return;

    const action = btn.dataset.action;
    const id = btn.dataset.id;
    const current = getMenuItems().find((r) => String(r.id) === String(id));
    if (!current) return;

    if (action === "edit") {
      document.getElementById("editingItemId").value = current.id;
      document.getElementById("itemName").value = current.name || "";
      document.getElementById("itemCategory").value = current.category || "LANCHES";
      document.getElementById("itemStation").value = current.station || "COZINHA";
      document.getElementById("itemPrice").value = formatMoneyBR(Number(current.price || 0)).replace("R$", "").trim();
      document.getElementById("itemActive").value = current.active !== false ? "true" : "false";
      document.getElementById("itemDesc").value = current.description || "";
      document.getElementById("formTitle").textContent = `Editando: ${current.name}`;
      document.getElementById("btnCancelEdit").style.display = "inline-flex";
      return;
    }

    if (action === "toggle") {
      const nextActive = current.active === false;
      upsertTableRow("MENU_ITEMS", { ...current, active: nextActive });
      appendAuditLog({
        module: "MENU",
        action: "TOGGLE_MENU_AVAILABILITY",
        operator: session.operator,
        details: `${current.name} -> ${nextActive ? "DISPONIVEL" : "INDISPONIVEL"}`
      });
      renderMenuTable(session, perms);
      return;
    }

    if (action === "delete") {
      deleteTableRow("MENU_ITEMS", id);
      appendAuditLog({
        module: "MENU",
        action: "DELETE_MENU_ITEM",
        operator: session.operator,
        details: `Removido ${current.name} (${id})`
      });
      renderMenuTable(session, perms);
    }
  });

  document.getElementById("searchInput").addEventListener("input", () => renderMenuTable(session, perms));
  document.getElementById("categoryFilter").addEventListener("change", () => renderMenuTable(session, perms));

  subscribeTempDb(() => {
    const activeSession = getSession() || session;
    syncTopbar(activeSession);
    renderMenuTable(activeSession, resolveOperatorPermissions(activeSession));
  });

  renderMenuTable(session, perms);
}

init();