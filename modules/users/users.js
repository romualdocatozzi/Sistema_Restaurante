import {
  getSession,
  clearSession,
  getTableRows,
  setTableRows,
  upsertTableRow,
  appendTableRow,
  subscribeTempDb
} from "../../shared/api-client.js";
import { formatDateTimeBR } from "../../shared/formatters.js";
import {
  MODULE_DEFINITIONS,
  SYSTEM_PERMISSIONS,
  applyStandardTopbar,
  resolveOperatorPermissions
} from "../../shared/topbar-permissions.js";

const DEFAULT_OPERATORS = [
  {
    id: "USR-MANAGER-01",
    operator: "GERENCIA 01",
    role: "MANAGER",
    pin: "9999",
    canAccessAdminPanel: true,
    canManageMenu: true,
    canSettleFinance: true,
    canResetTestDb: true,
    allowedModules: MODULE_DEFINITIONS.map((m) => m.id),
    active: true
  },
  {
    id: "USR-WAITER-LUCAS",
    operator: "LUCAS",
    role: "WAITER",
    pin: "1234",
    canAccessAdminPanel: false,
    canManageMenu: false,
    canSettleFinance: false,
    canResetTestDb: false,
    allowedModules: ["service", "kitchen-kds", "pos"],
    active: true
  },
  {
    id: "USR-WAITER-ANA",
    operator: "ANA",
    role: "WAITER",
    pin: "1234",
    canAccessAdminPanel: false,
    canManageMenu: false,
    canSettleFinance: false,
    canResetTestDb: false,
    allowedModules: ["service", "kitchen-kds", "pos"],
    active: true
  },
  {
    id: "USR-CASHIER-01",
    operator: "CAIXA 01",
    role: "CASHIER",
    pin: "1234",
    canAccessAdminPanel: false,
    canManageMenu: false,
    canSettleFinance: true,
    canResetTestDb: false,
    allowedModules: ["finance", "pos", "service", "reports"],
    active: true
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

function getUsers() {
  const rows = getTableRows("SYSTEM_USERS");
  if (rows.length > 0) return rows;
  setTableRows("SYSTEM_USERS", DEFAULT_OPERATORS);
  return DEFAULT_OPERATORS;
}

function setAllowedModulesChecks(moduleIds) {
  const allowedSet = new Set(Array.isArray(moduleIds) ? moduleIds : []);
  document.querySelectorAll('input[type="checkbox"][data-mod-perm]').forEach((cb) => {
    cb.checked = allowedSet.has(cb.getAttribute("data-mod-perm"));
  });
}

function getAllowedModulesFromForm() {
  const list = [];
  document.querySelectorAll('input[type="checkbox"][data-mod-perm]').forEach((cb) => {
    if (cb.checked) {
      list.push(cb.getAttribute("data-mod-perm"));
    }
  });
  return list;
}

function applyRolePresetToForm(role) {
  const preset = SYSTEM_PERMISSIONS[role] || SYSTEM_PERMISSIONS.WAITER;
  document.getElementById("permAdminPanel").checked = Boolean(preset.canAccessAdminPanel);
  document.getElementById("permManageMenu").checked = Boolean(preset.canManageMenu);
  document.getElementById("permSettleFinance").checked = Boolean(preset.canSettleFinance);
  document.getElementById("permResetDb").checked = Boolean(preset.canResetTestDb);
  setAllowedModulesChecks(preset.allowedModules || []);
}

function syncModulesFromOperationalFlags() {
  const role = document.getElementById("userRole").value;
  const preset = SYSTEM_PERMISSIONS[role] || SYSTEM_PERMISSIONS.WAITER;
  const canAdmin = document.getElementById("permAdminPanel").checked;
  const canMenu = document.getElementById("permManageMenu").checked;
  const canFinance = document.getElementById("permSettleFinance").checked;

  const mods = new Set(preset.allowedModules || []);
  if (canAdmin) {
    MODULE_DEFINITIONS.forEach((m) => mods.add(m.id));
  }
  if (canMenu) mods.add("menu");
  if (canFinance) {
    mods.add("finance");
    mods.add("pos");
    mods.add("reports");
  }
  setAllowedModulesChecks(Array.from(mods));
}

function setMsg(text, isError = false) {
  const el = document.getElementById("userFormMsg");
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

function renderUsersTable(perms) {
  const tbody = document.getElementById("usersTableBody");
  const countEl = document.getElementById("usersCount");
  const users = getUsers();

  if (countEl) countEl.textContent = String(users.length);
  if (!tbody) return;

  tbody.innerHTML = users
    .map((u) => {
      const resolved = resolveOperatorPermissions({ operator: u.operator, role: u.role }, u);
      const canAdmin = Boolean(resolved.canAccessAdminPanel);
      const isActive = u.active !== false;
      const roleLabel = SYSTEM_PERMISSIONS[u.role]?.label || u.role;
      const modCount = resolved.allowedModules.length;
      return `
        <tr>
          <td><strong>${escapeHtml(u.operator)}</strong></td>
          <td>${escapeHtml(roleLabel)}</td>
          <td>${modCount === 1 ? `1 módulo (${escapeHtml(resolved.allowedModules[0])})` : `${modCount} módulos`}</td>
          <td>${canAdmin ? `<span class="badge-on">Permitido</span>` : `<span class="muted">Restrito</span>`}</td>
          <td>${isActive ? `<span class="badge-on">Ativo</span>` : `<span class="badge-off">Inativo</span>`}</td>
          <td>
            <div class="actions-cell">
              <button type="button" class="btn small" data-action="edit" data-id="${escapeAttr(u.id)}" ${!perms.canManageUsers ? "disabled" : ""}>Editar</button>
              <button type="button" class="btn small" data-action="toggle-active" data-id="${escapeAttr(u.id)}" ${!perms.canManageUsers ? "disabled" : ""}>
                ${isActive ? "Desativar" : "Ativar"}
              </button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

function renderAuditTable() {
  const tbody = document.getElementById("auditTableBody");
  if (!tbody) return;

  const modFilter = document.getElementById("auditModuleFilter")?.value || "";
  const logs = getTableRows("AUDIT_LOGS")
    .filter((entry) => !modFilter || entry.module === modFilter)
    .slice()
    .reverse();

  if (!logs.length) {
    tbody.innerHTML = `<tr><td colspan="5" style="color:#9fb0c0; text-align:center; padding:18px;">Nenhum evento de auditoria encontrado.</td></tr>`;
    return;
  }

  tbody.innerHTML = logs
    .map(
      (entry) => `
      <tr>
        <td>${formatDateTimeBR(entry.createdAt || entry.timestamp)}</td>
        <td><strong>${escapeHtml(entry.module || "")}</strong></td>
        <td>${escapeHtml(entry.operator || "")}</td>
        <td>${escapeHtml(entry.action || "")}</td>
        <td>${escapeHtml(entry.details || "")}</td>
      </tr>
    `
    )
    .join("");
}

function init() {
  const session = ensureSession();
  if (!session) return;

  const perms = resolveOperatorPermissions(session);
  syncTopbar(session);
  applyRolePresetToForm("MANAGER");

  if (!perms.canManageUsers) {
    setMsg("Seu perfil possui visualização de usuários e auditoria, mas não pode alterar permissões.", true);
    document.getElementById("btnSaveUser").disabled = true;
  }

  document.getElementById("userRole").addEventListener("change", (event) => {
    applyRolePresetToForm(event.target.value);
  });

  ["permAdminPanel", "permManageMenu", "permSettleFinance"].forEach((id) => {
    document.getElementById(id)?.addEventListener("change", syncModulesFromOperationalFlags);
  });

  document.getElementById("userForm").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!perms.canManageUsers) {
      setMsg("Permissão negada para alterar operadores.", true);
      return;
    }

    const operator = document.getElementById("userOperatorName").value.trim().toUpperCase();
    const role = document.getElementById("userRole").value;
    const pin = document.getElementById("userPin").value.trim();
    const canAccessAdminPanel = document.getElementById("permAdminPanel").checked;
    const canManageMenu = document.getElementById("permManageMenu").checked;
    const canSettleFinance = document.getElementById("permSettleFinance").checked;
    const canResetTestDb = document.getElementById("permResetDb").checked;
    const allowedModules = getAllowedModulesFromForm();
    const active = document.getElementById("userActive").checked;

    if (!operator || !pin) {
      setMsg("Informe o nome do operador e a senha/PIN.", true);
      return;
    }

    const existing = getUsers().find((u) => String(u.operator || "").toUpperCase() === operator);
    const id = existing ? existing.id : `USR-${Date.now()}`;
    const row = {
      id,
      operator,
      role,
      pin,
      canAccessAdminPanel,
      canManageMenu,
      canSettleFinance,
      canResetTestDb,
      allowedModules,
      active
    };

    upsertTableRow("SYSTEM_USERS", row);
    appendTableRow("AUDIT_LOGS", {
      id: `AUD-${Date.now()}`,
      module: "USERS",
      action: existing ? "UPDATE_OPERATOR" : "CREATE_OPERATOR",
      operator: session.operator,
      details: `${operator} (${role}) · Módulos: ${allowedModules.length}`,
      createdAt: new Date().toISOString()
    });

    document.getElementById("userForm").reset();
    document.getElementById("userActive").checked = true;
    applyRolePresetToForm("MANAGER");
    setMsg(existing ? "Operador e permissões atualizados." : "Operador cadastrado com sucesso.");
    renderUsersTable(perms);
    renderAuditTable();
  });

  document.getElementById("usersTableBody").addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-action]");
    if (!btn || !perms.canManageUsers) return;

    const action = btn.dataset.action;
    const id = btn.dataset.id;
    const target = getUsers().find((u) => String(u.id) === String(id));
    if (!target) return;

    if (action === "edit") {
      const resolved = resolveOperatorPermissions({ operator: target.operator, role: target.role }, target);
      document.getElementById("userOperatorName").value = target.operator || "";
      document.getElementById("userRole").value = target.role || "WAITER";
      document.getElementById("userPin").value = target.pin || "";
      document.getElementById("permAdminPanel").checked = Boolean(target.canAccessAdminPanel);
      document.getElementById("permManageMenu").checked = Boolean(target.canManageMenu);
      document.getElementById("permSettleFinance").checked = Boolean(target.canSettleFinance);
      document.getElementById("permResetDb").checked = Boolean(target.canResetTestDb);
      setAllowedModulesChecks(resolved.allowedModules);
      document.getElementById("userActive").checked = target.active !== false;
      setMsg(`Carregado ${target.operator} para edição.`);
      return;
    }

    if (action === "toggle-active") {
      const nextActive = target.active === false;
      upsertTableRow("SYSTEM_USERS", { ...target, active: nextActive });
      appendTableRow("AUDIT_LOGS", {
        id: `AUD-${Date.now()}`,
        module: "USERS",
        action: "TOGGLE_OPERATOR_STATUS",
        operator: session.operator,
        details: `${target.operator} -> ${nextActive ? "ATIVO" : "INATIVO"}`,
        createdAt: new Date().toISOString()
      });
      renderUsersTable(perms);
      renderAuditTable();
    }
  });

  document.getElementById("auditModuleFilter").addEventListener("change", renderAuditTable);

  subscribeTempDb(() => {
    const activeSession = getSession() || session;
    syncTopbar(activeSession);
    renderUsersTable(resolveOperatorPermissions(activeSession));
    renderAuditTable();
  });

  renderUsersTable(perms);
  renderAuditTable();
}

init();
