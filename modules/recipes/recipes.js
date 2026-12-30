import {
  getSession,
  clearSession,
  getTableRows,
  upsertTableRow,
  deleteTableRow,
  appendTableRow,
  subscribeTempDb
} from "../../shared/api-client.js";
import { formatMoneyBR, formatNumberBR } from "../../shared/formatters.js";
import {
  applyStandardTopbar,
  resolveOperatorPermissions
} from "../../shared/topbar-permissions.js";

const DEFAULT_TARGET_CMV = 30.0;

const draftState = {
  ingredients: [],
  searchQuery: "",
  stationFilter: "ALL"
};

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
    .replace(/%/g, "")
    .replace(/\s+/g, "")
    .replace(/\.(?=\d{3}(?:,|$))/g, "")
    .replace(",", ".");
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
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

function getRecipes() {
  return getTableRows("TECHNICAL_RECIPES");
}

function computeRecipeMetrics(ingredients, yieldQty, salePrice) {
  const safeYield = Number.isFinite(yieldQty) && yieldQty > 0 ? yieldQty : 1;
  const totalCost = (ingredients || []).reduce(
    (sum, ing) => sum + Number(ing.qty || 0) * Number(ing.unitCost || 0),
    0
  );
  const costPerPortion = totalCost / safeYield;
  const cmvPct = salePrice > 0 ? (costPerPortion / salePrice) * 100 : 0;
  return { totalCost, costPerPortion, cmvPct };
}

function getCmvBadgeClass(cmvPct, targetCmv) {
  const target = Number.isFinite(targetCmv) && targetCmv > 0 ? targetCmv : DEFAULT_TARGET_CMV;
  if (cmvPct <= target) return "cmv-ok";
  if (cmvPct <= target + 5) return "cmv-warn";
  return "cmv-high";
}

function renderDraftIngredients() {
  const listEl = document.getElementById("draftIngredientsList");
  if (!listEl) return;

  if (!draftState.ingredients.length) {
    listEl.innerHTML = `<div class="muted" style="font-size:0.8rem;">Nenhum ingrediente adicionado à ficha.</div>`;
  } else {
    listEl.innerHTML = draftState.ingredients
      .map((ing, idx) => {
        const lineCost = Number(ing.qty || 0) * Number(ing.unitCost || 0);
        return `
          <div class="ing-row">
            <div>
              <strong>${escapeHtml(ing.name)}</strong>
              <div class="muted" style="font-size:0.75rem;">
                ${formatNumberBR(ing.qty)} ${escapeHtml(ing.unit)} x ${formatMoneyBR(ing.unitCost)} = ${formatMoneyBR(lineCost)}
              </div>
            </div>
            <button type="button" class="btn small danger" data-remove-ing="${idx}">Remover</button>
          </div>
        `;
      })
      .join("");
  }

  const yieldQty = parseDecimalBR(document.getElementById("recipeYieldQty")?.value);
  const targetCmv = parseDecimalBR(document.getElementById("recipeTargetCmv")?.value);
  const salePrice = parseDecimalBR(document.getElementById("recipeSalePrice")?.value);
  const { totalCost, costPerPortion, cmvPct } = computeRecipeMetrics(
    draftState.ingredients,
    Number.isFinite(yieldQty) && yieldQty > 0 ? yieldQty : 1,
    Number.isFinite(salePrice) && salePrice > 0 ? salePrice : 0
  );

  const elTotal = document.getElementById("draftTotalCost");
  const elPortion = document.getElementById("draftCostPerPortion");
  const elCmv = document.getElementById("draftCmvPct");

  if (elTotal) elTotal.textContent = formatMoneyBR(totalCost);
  if (elPortion) elPortion.textContent = formatMoneyBR(costPerPortion);
  if (elCmv) {
    elCmv.textContent = `${formatNumberBR(cmvPct)}%`;
    const badgeClass = getCmvBadgeClass(cmvPct, targetCmv);
    elCmv.className = `sum-val ${badgeClass === "cmv-high" ? "danger" : badgeClass === "cmv-ok" ? "" : "warn"}`.trim();
  }
}

function getFilteredRecipes(rows) {
  const query = String(draftState.searchQuery || "").trim().toLowerCase();
  const station = draftState.stationFilter || "ALL";

  return rows.filter((rec) => {
    const recStation = String(rec.station || "COZINHA").toUpperCase();
    if (station !== "ALL" && recStation !== station) return false;
    if (!query) return true;

    const ingText = (rec.ingredients || [])
      .map((i) => `${i.name || ""} ${i.unit || ""}`)
      .join(" ")
      .toLowerCase();
    const hay = `${rec.name || ""} ${rec.prepNotes || ""} ${ingText}`.toLowerCase();
    return hay.includes(query);
  });
}

function renderRecipesTable() {
  const tbody = document.getElementById("recipesTableBody");
  const countEl = document.getElementById("recipesCount");
  const allRows = getRecipes();
  const rows = getFilteredRecipes(allRows);

  if (countEl) countEl.textContent = String(rows.length);
  if (!tbody) return;

  if (!rows.length) {
    const emptyMsg = allRows.length
      ? "Nenhuma ficha técnica corresponde ao filtro aplicado."
      : "Nenhuma ficha técnica cadastrada em TECHNICAL_RECIPES.";
    tbody.innerHTML = `<tr><td colspan="5" style="color:#9fb0c0; text-align:center; padding:18px;">${escapeHtml(emptyMsg)}</td></tr>`;
    return;
  }

  tbody.innerHTML = rows
    .map((rec) => {
      const yieldQty = Number(rec.yieldQty || 1);
      const salePrice = Number(rec.salePrice || 0);
      const targetCmv = Number(rec.targetCmv || DEFAULT_TARGET_CMV);
      const { costPerPortion, cmvPct } = computeRecipeMetrics(rec.ingredients || [], yieldQty, salePrice);
      const cmvClass = getCmvBadgeClass(cmvPct, targetCmv);
      const ingSummary = (rec.ingredients || [])
        .map((i) => `${formatNumberBR(i.qty)}${i.unit} ${i.name}`)
        .join(" · ");

      return `
        <tr>
          <td>
            <strong>${escapeHtml(rec.name)}</strong>
            <div class="muted" style="font-size:0.76rem;">Estação: ${escapeHtml(rec.station || "COZINHA")}</div>
            ${ingSummary ? `<div class="muted" style="font-size:0.75rem; margin-top:2px;">${escapeHtml(ingSummary)}</div>` : ""}
            ${rec.prepNotes ? `<div style="font-size:0.76rem; margin-top:4px;">${escapeHtml(rec.prepNotes)}</div>` : ""}
          </td>
          <td>${formatNumberBR(yieldQty)} porção(ões)</td>
          <td>${formatMoneyBR(costPerPortion)}</td>
          <td>
            <div>${formatMoneyBR(salePrice)}</div>
            <div class="${cmvClass}" style="font-size:0.76rem;">CMV: ${formatNumberBR(cmvPct)}% (Meta: ${formatNumberBR(targetCmv)}%)</div>
          </td>
          <td>
            <div class="actions-cell">
              <button type="button" class="btn small" data-action="edit" data-id="${escapeAttr(rec.id)}">Editar</button>
              <button type="button" class="btn small danger" data-action="delete" data-id="${escapeAttr(rec.id)}">Excluir</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

function setMsg(text, isError = false) {
  const el = document.getElementById("recipeFormMsg");
  if (!el) return;
  el.textContent = text;
  el.className = isError ? "form-msg error" : "form-msg";
}

function resetRecipeForm() {
  document.getElementById("editingRecipeId").value = "";
  document.getElementById("recipeForm").reset();
  document.getElementById("recipeYieldQty").value = "1";
  document.getElementById("recipeTargetCmv").value = formatNumberBR(DEFAULT_TARGET_CMV);
  document.getElementById("recipeFormTitle").textContent = "Nova Ficha Técnica";
  document.getElementById("btnCancelRecipeEdit").style.display = "none";
  draftState.ingredients = [];
  renderDraftIngredients();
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

function init() {
  const session = ensureSession();
  if (!session) return;

  resolveOperatorPermissions(session);
  syncTopbar(session);
  document.getElementById("recipeTargetCmv").value = formatNumberBR(DEFAULT_TARGET_CMV);
  renderDraftIngredients();
  renderRecipesTable();

  document.getElementById("recipeSearchInput")?.addEventListener("input", (event) => {
    draftState.searchQuery = event.target.value || "";
    renderRecipesTable();
  });

  document.getElementById("recipeStationFilter")?.addEventListener("change", (event) => {
    draftState.stationFilter = event.target.value || "ALL";
    renderRecipesTable();
  });

  document.getElementById("btnAddIngredient").addEventListener("click", () => {
    const name = document.getElementById("ingName").value.trim().toUpperCase();
    const unit = document.getElementById("ingUnit").value;
    const qty = parseDecimalBR(document.getElementById("ingQty").value);
    const unitCost = parseDecimalBR(document.getElementById("ingUnitCost").value);

    if (!name || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(unitCost) || unitCost < 0) {
      setMsg("Informe nome, quantidade maior que zero e custo unitário válido.", true);
      return;
    }

    draftState.ingredients.push({ name, unit, qty, unitCost });
    document.getElementById("ingName").value = "";
    document.getElementById("ingQty").value = "";
    document.getElementById("ingUnitCost").value = "";
    setMsg("");
    renderDraftIngredients();
  });

  document.getElementById("draftIngredientsList").addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-remove-ing]");
    if (!btn) return;
    const idx = Number(btn.dataset.removeIng);
    if (Number.isInteger(idx) && idx >= 0) {
      draftState.ingredients.splice(idx, 1);
      renderDraftIngredients();
    }
  });

  document.getElementById("recipeYieldQty").addEventListener("input", renderDraftIngredients);
  document.getElementById("recipeTargetCmv").addEventListener("input", renderDraftIngredients);
  document.getElementById("recipeSalePrice").addEventListener("input", renderDraftIngredients);

  document.getElementById("recipeForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const editingId = document.getElementById("editingRecipeId").value.trim();
    const name = document.getElementById("recipeName").value.trim().toUpperCase();
    const station = document.getElementById("recipeStation").value;
    const yieldQty = parseDecimalBR(document.getElementById("recipeYieldQty").value);
    const targetCmv = parseDecimalBR(document.getElementById("recipeTargetCmv").value);
    const salePrice = parseDecimalBR(document.getElementById("recipeSalePrice").value);
    const prepNotes = document.getElementById("recipePrepNotes").value.trim();

    if (!name || !Number.isFinite(yieldQty) || yieldQty <= 0 || !Number.isFinite(salePrice) || salePrice <= 0) {
      setMsg("Preencha o nome da receita, rendimento e preço sugerido válidos.", true);
      return;
    }

    const id = editingId || `RCP-${Date.now()}`;
    const row = {
      id,
      name,
      station,
      yieldQty,
      targetCmv: Number.isFinite(targetCmv) && targetCmv > 0 ? targetCmv : DEFAULT_TARGET_CMV,
      salePrice,
      ingredients: draftState.ingredients.map((i) => ({ ...i })),
      prepNotes,
      updatedAt: new Date().toISOString()
    };

    upsertTableRow("TECHNICAL_RECIPES", row);
    appendTableRow("AUDIT_LOGS", {
      id: `AUD-${Date.now()}`,
      module: "RECIPES",
      action: editingId ? "UPDATE_RECIPE" : "CREATE_RECIPE",
      operator: session.operator,
      details: `${name} (${formatMoneyBR(salePrice)})`,
      createdAt: new Date().toISOString()
    });

    resetRecipeForm();
    setMsg(editingId ? "Ficha técnica atualizada." : "Ficha técnica salva.");
    renderRecipesTable();
  });

  document.getElementById("btnCancelRecipeEdit").addEventListener("click", () => {
    resetRecipeForm();
    setMsg("");
  });

  document.getElementById("recipesTableBody").addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;
    const current = getRecipes().find((r) => String(r.id) === String(id));
    if (!current) return;

    if (action === "edit") {
      document.getElementById("editingRecipeId").value = current.id;
      document.getElementById("recipeName").value = current.name || "";
      document.getElementById("recipeStation").value = current.station || "COZINHA";
      document.getElementById("recipeYieldQty").value = formatNumberBR(Number(current.yieldQty || 1));
      document.getElementById("recipeTargetCmv").value = formatNumberBR(Number(current.targetCmv || DEFAULT_TARGET_CMV));
      document.getElementById("recipeSalePrice").value = formatNumberBR(Number(current.salePrice || 0));
      document.getElementById("recipePrepNotes").value = current.prepNotes || "";
      document.getElementById("recipeFormTitle").textContent = `Editando: ${current.name}`;
      document.getElementById("btnCancelRecipeEdit").style.display = "inline-flex";
      draftState.ingredients = Array.isArray(current.ingredients)
        ? current.ingredients.map((i) => ({ ...i }))
        : [];
      renderDraftIngredients();
      return;
    }

    if (action === "delete") {
      deleteTableRow("TECHNICAL_RECIPES", id);
      appendTableRow("AUDIT_LOGS", {
        id: `AUD-${Date.now()}`,
        module: "RECIPES",
        action: "DELETE_RECIPE",
        operator: session.operator,
        details: `Excluída ficha ${current.name} (${id})`,
        createdAt: new Date().toISOString()
      });
      renderRecipesTable();
    }
  });

  subscribeTempDb(() => {
    const activeSession = getSession() || session;
    syncTopbar(activeSession);
    renderRecipesTable();
  });
}

init();
