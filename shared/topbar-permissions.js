import { getSession, getTableRows } from "./api-client.js";

const ROLE_LABELS = {
  MANAGER: "Gerência",
  ADMIN: "Gerência",
  WAITER: "Atendimento",
  CASHIER: "Caixa",
  KITCHEN: "Cozinha"
};

const ALL_MODULES = ["service", "kitchen-kds", "pos", "menu", "inventory", "recipes", "finance", "users", "reports"];

export const SYSTEM_PERMISSIONS = Object.freeze({
  MANAGER: {
    role: "MANAGER",
    label: "Gerência",
    canAccessAdminPanel: true,
    canResetTestDb: true,
    canManageMenu: true,
    canSettleFinance: true,
    canViewKitchen: true,
    canManageUsers: true,
    allowedModules: [...ALL_MODULES]
  },
  ADMIN: {
    role: "ADMIN",
    label: "Gerência",
    canAccessAdminPanel: true,
    canResetTestDb: true,
    canManageMenu: true,
    canSettleFinance: true,
    canViewKitchen: true,
    canManageUsers: true,
    allowedModules: [...ALL_MODULES]
  },
  WAITER: {
    role: "WAITER",
    label: "Atendimento",
    canAccessAdminPanel: false,
    canResetTestDb: false,
    canManageMenu: false,
    canSettleFinance: false,
    canViewKitchen: true,
    canManageUsers: false,
    allowedModules: ["service", "kitchen-kds", "pos"]
  },
  CASHIER: {
    role: "CASHIER",
    label: "Caixa",
    canAccessAdminPanel: false,
    canResetTestDb: false,
    canManageMenu: false,
    canSettleFinance: true,
    canViewKitchen: true,
    canManageUsers: false,
    allowedModules: ["finance", "pos", "service", "reports"]
  },
  KITCHEN: {
    role: "KITCHEN",
    label: "Cozinha",
    canAccessAdminPanel: false,
    canResetTestDb: false,
    canManageMenu: false,
    canSettleFinance: false,
    canViewKitchen: true,
    canManageUsers: false,
    allowedModules: ["kitchen-kds", "inventory", "recipes"]
  }
});

const ADMIN_PANEL_URL = "/Sistema_Restaurante/index.html";
const LOGIN_REDIRECT_URL = "/Sistema_Restaurante/index.html?login=1";

function findOperatorRecord(session) {
  if (!session || !session.operator) return null;
  try {
    const users = getTableRows("SYSTEM_USERS");
    if (!Array.isArray(users) || users.length === 0) return null;
    const targetName = String(session.operator).trim().toUpperCase();
    return users.find((u) => String(u?.operator || "").trim().toUpperCase() === targetName) || null;
  } catch (_err) {
    return null;
  }
}

export function resolveOperatorPermissions(session, explicitRecord = null) {
  const activeSession = session || getSession() || { operator: "OPERADOR", role: "WAITER" };
  const record = explicitRecord || findOperatorRecord(activeSession);
  const role = String(record?.role || activeSession?.role || "WAITER").trim().toUpperCase();
  const preset = SYSTEM_PERMISSIONS[role] || SYSTEM_PERMISSIONS.WAITER;

  const isManager = role === "MANAGER" || role === "ADMIN";
  const isCashier = role === "CASHIER";
  const isKitchen = role === "KITCHEN";
  const label = ROLE_LABELS[role] || role;
  const operator = String(record?.operator || activeSession?.operator || "OPERADOR").trim() || "OPERADOR";

  const canAccessAdminPanel =
    record && record.canAccessAdminPanel !== undefined
      ? Boolean(record.canAccessAdminPanel)
      : Boolean(preset.canAccessAdminPanel);

  const canManageMenu =
    record && record.canManageMenu !== undefined
      ? Boolean(record.canManageMenu)
      : Boolean(preset.canManageMenu);

  const canSettleFinance =
    record && record.canSettleFinance !== undefined
      ? Boolean(record.canSettleFinance)
      : Boolean(preset.canSettleFinance);

  const canResetTestDb =
    record && record.canResetTestDb !== undefined
      ? Boolean(record.canResetTestDb)
      : Boolean(preset.canResetTestDb);

  const canManageUsers =
    record && record.canManageUsers !== undefined
      ? Boolean(record.canManageUsers)
      : Boolean(preset.canManageUsers);

  const moduleSet = new Set(Array.isArray(preset.allowedModules) ? preset.allowedModules : []);
  if (isManager || canAccessAdminPanel) {
    ALL_MODULES.forEach((m) => moduleSet.add(m));
  }
  if (canManageMenu) {
    moduleSet.add("menu");
  }
  if (canSettleFinance || isCashier) {
    moduleSet.add("finance");
    moduleSet.add("pos");
    moduleSet.add("reports");
  }
  if (canManageUsers) {
    moduleSet.add("users");
  }
  if (isKitchen) {
    moduleSet.add("kitchen-kds");
    moduleSet.add("inventory");
    moduleSet.add("recipes");
  }

  return {
    operator,
    role,
    roleLabel: label,
    label,
    canAccessAdminPanel,
    canResetTestDb,
    canManageMenu,
    canSettleFinance,
    canViewKitchen: true,
    canManageUsers,
    allowedModules: Array.from(moduleSet)
  };
}

function navigateTo(url) {
  if (!url) return;
  try {
    window.location.assign(url);
  } catch (_err) {
    window.location.href = url;
  }
}

function createActionButton({ label, className = "btn", title = "", onClick, href = "" }) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = className;
  btn.textContent = label;
  if (title) btn.title = title;

  btn.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (typeof onClick === "function") {
      onClick(event);
    } else if (href) {
      navigateTo(href);
    }
  });

  return btn;
}

export function applyStandardTopbar(opts = {}) {
  const session = opts.session || getSession() || { operator: "OPERADOR", role: "WAITER" };
  const perms = resolveOperatorPermissions(session, opts.operatorRecord || null);
  const operatorName = perms.operator;

  const includeAdminButton = opts.includeAdminButton !== undefined ? Boolean(opts.includeAdminButton) : true;
  const adminHref = opts.adminHref || ADMIN_PANEL_URL;
  const loginHref = opts.loginHref || LOGIN_REDIRECT_URL;
  const adminLabel = opts.adminLabel || "Painel ADM";
  const logoutLabel = opts.logoutLabel || "Trocar Operador / Sair";

  const headerEl = document.querySelector("header.topbar") || document.querySelector("header");
  let targetLeft = opts.leftContainer || opts.titleElement?.parentElement || null;
  let rightContainer = opts.rightContainer || null;

  if (headerEl && (!targetLeft || !rightContainer)) {
    let leftDiv = headerEl.querySelector(".topbar-left");
    let rightDiv = headerEl.querySelector(".topbar-right");
    if (!leftDiv || !rightDiv) {
      const titleText = opts.titleText || document.querySelector("h1, .page-title")?.textContent || document.title;
      headerEl.innerHTML = "";
      leftDiv = document.createElement("div");
      leftDiv.className = "topbar-left";
      const h1 = document.createElement("h1");
      h1.className = "page-title";
      h1.textContent = titleText;
      leftDiv.appendChild(h1);

      rightDiv = document.createElement("div");
      rightDiv.className = "topbar-right";
      headerEl.appendChild(leftDiv);
      headerEl.appendChild(rightDiv);
    }
    if (!targetLeft) targetLeft = leftDiv;
    if (!rightContainer) rightContainer = rightDiv;
  }

  if (targetLeft) {
    if (opts.titleText) {
      const h = opts.titleElement || targetLeft.querySelector("h1, .page-title");
      if (h) h.textContent = opts.titleText;
    }

    targetLeft.querySelectorAll("[data-topbar-admin-btn], #btnLogoutService, #btnLogoutKds, #btnLogoutFinance").forEach((el) => el.remove());
    targetLeft.querySelectorAll("a, button").forEach((el) => {
      const txt = (el.textContent || "").trim();
      if (txt === "Painel ADM" || txt === "Trocar Senha / Sair" || txt === "Trocar Operador / Sair") {
        el.remove();
      }
    });

    if (includeAdminButton) {
      const adminBtn = createActionButton({
        label: adminLabel,
        className: "btn",
        title: "Voltar ao Painel ADM",
        href: adminHref
      });
      adminBtn.setAttribute("data-topbar-admin-btn", "1");

      const heading = opts.titleElement || targetLeft.querySelector("h1, .page-title");
      if (heading) {
        targetLeft.insertBefore(adminBtn, heading);
      } else {
        targetLeft.prepend(adminBtn);
      }
    }
  }

  if (!rightContainer) return perms;

  if (headerEl) {
    headerEl.querySelectorAll("[data-topbar-admin-btn]").forEach((el, idx) => {
      if (el.parentElement !== targetLeft || idx > 0) el.remove();
    });
  }

  rightContainer.innerHTML = "";

  const pill = document.createElement("span");
  pill.className = "operator-pill";
  pill.innerHTML = `Operador: <strong>${operatorName}</strong> <span class="role-tag">(${perms.roleLabel})</span>`;
  rightContainer.appendChild(pill);

  const logoutBtn = createActionButton({
    label: logoutLabel,
    className: "btn",
    title: "Encerrar sessão e trocar operador",
    onClick: () => {
      if (typeof opts.onLogout === "function") {
        opts.onLogout();
      } else {
        navigateTo(loginHref);
      }
    }
  });
  rightContainer.appendChild(logoutBtn);

  const extraList = Array.isArray(opts.extraButtons)
    ? opts.extraButtons
    : Array.isArray(opts.extraRightElements)
      ? opts.extraRightElements
      : [];

  extraList.forEach((cfg) => {
    if (!cfg) return;
    if (cfg instanceof HTMLElement) {
      rightContainer.appendChild(cfg);
    } else if (cfg.label) {
      rightContainer.appendChild(
        createActionButton({
          label: cfg.label,
          className: cfg.className || "btn",
          title: cfg.title || "",
          onClick: cfg.onClick,
          href: cfg.href || ""
        })
      );
    }
  });

  return perms;
}
