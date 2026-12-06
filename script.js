
const STORAGE_KEY = "pocketExpenseTracker.v1";
const BUDGET_KEY = "pocketExpenseTracker.budget.v1";

const $ = (id) => document.getElementById(id);

const money = (value) => new Intl.NumberFormat("en-IE", {
  style: "currency",
  currency: "EUR"
}).format(Number(value) || 0);

const categoryIcons = {
  "Food & drink": "☕",
  Shopping: "🛍️",
  Transport: "🚆",
  Bills: "🧾",
  Entertainment: "🎬",
  Health: "🌿",
  Beauty: "🎀",
  Education: "📚",
  Travel: "✈️",
  Other: "♡"
};

let expenses = loadExpenses();
let monthlyBudget = loadBudget();
let activePeriod = "day";
let periodOffset = 0;
let toastTimer;

function loadExpenses() {
  try {
    const saved = JSON.parse(
      localStorage.getItem(STORAGE_KEY) || "[]"
    );
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function loadBudget() {
  try {
    const value = Number(localStorage.getItem(BUDGET_KEY));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function saveExpenses() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(expenses)
  );
}

function saveBudget() {
  if (monthlyBudget) {
    localStorage.setItem(BUDGET_KEY, String(monthlyBudget));
  } else {
    localStorage.removeItem(BUDGET_KEY);
  }
}

function dateKey(date) {
  const d = new Date(date);

  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function parseDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function startOfWeek(date) {
  const d = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  );

  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day);

  return d;
}

function endOfWeek(date) {
  const d = startOfWeek(date);
  d.setDate(d.getDate() + 6);
  return d;
}

function sameMonth(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth()
  );
}

function addDays(date, amount) {
  const d = new Date(date);
  d.setDate(d.getDate() + amount);
  return d;
}

function addMonths(date, amount) {
  return new Date(
    date.getFullYear(),
    date.getMonth() + amount,
    1
  );
}

function selectedAnchor() {
  const today = new Date();

  if (activePeriod === "day") {
    return addDays(today, periodOffset);
  }

  if (activePeriod === "week") {
    const start = startOfWeek(today);
    start.setDate(start.getDate() + periodOffset * 7);
    return start;
  }

  return addMonths(
    new Date(today.getFullYear(), today.getMonth(), 1),
    periodOffset
  );
}

function periodExpenses() {
  const anchor = selectedAnchor();

  return expenses.filter((item) => {
    const date = parseDate(item.date);

    if (activePeriod === "day") {
      return dateKey(date) === dateKey(anchor);
    }

    if (activePeriod === "week") {
      const start = startOfWeek(anchor);
      const end = endOfWeek(anchor);
      return date >= start && date <= end;
    }

    return sameMonth(date, anchor);
  }).sort((a, b) =>
    b.date.localeCompare(a.date) ||
    b.createdAt - a.createdAt
  );
}

function sum(items) {
  return items.reduce(
    (total, item) => total + Number(item.amount),
    0
  );
}

function formatShortDate(value) {
  return parseDate(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short"
  });
}

function formatPeriodTitle() {
  const anchor = selectedAnchor();

  if (activePeriod === "day") {
    return anchor.toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "long",
      year: "numeric"
    });
  }

  if (activePeriod === "week") {
    const end = endOfWeek(anchor);

    return `${formatShortDate(dateKey(anchor))} – ${formatShortDate(dateKey(end))}`;
  }

  return anchor.toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric"
  });
}

function currentMonthExpenses() {
  const now = new Date();

  return expenses.filter((item) =>
    sameMonth(parseDate(item.date), now)
  );
}

function renderDashboard() {
  const now = new Date();

  $("todayDate").textContent =
    now.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short"
    });

  $("monthTotal").textContent =
    money(sum(currentMonthExpenses()));

  $("dayTotal").textContent = money(
    sum(expenses.filter(
      (item) => item.date === dateKey(now)
    ))
  );

  const weekStart = startOfWeek(now);
  const weekEnd = endOfWeek(now);

  $("weekTotal").textContent = money(
    sum(expenses.filter((item) => {
      const d = parseDate(item.date);
      return d >= weekStart && d <= weekEnd;
    }))
  );

  if (monthlyBudget) {
    const spent = sum(currentMonthExpenses());
    const percent = Math.min(
      (spent / monthlyBudget) * 100,
      100
    );

    $("budgetText").textContent =
      `${money(spent)} / ${money(monthlyBudget)}`;

    $("budgetProgress").style.width = `${percent}%`;

    $("setBudgetButton").textContent =
      "✎ Edit monthly budget";
  } else {
    $("budgetText").textContent = "Not set";
    $("budgetProgress").style.width = "0%";

    $("setBudgetButton").textContent =
      "＋ Set monthly budget";
  }
}

function renderSheet() {
  const items = periodExpenses();

  $("periodTitle").textContent = formatPeriodTitle();
  $("periodTotal").textContent = money(sum(items));

  $("entryCount").textContent =
    `${items.length} ${items.length === 1 ? "entry" : "entries"}`;

  const list = $("expenseList");

  if (!items.length) {
    list.innerHTML = `
      <div class="empty-state">
        <span>♡</span>
        <strong>No expenses here yet</strong>
        <p>Add an expense to start filling this sheet.</p>
      </div>
    `;
    return;
  }

  list.innerHTML = items.map((item) => `
    <article class="expense-item">
      <div class="category-icon">
        ${categoryIcons[item.category] || "♡"}
      </div>

      <div class="expense-info">
        <p class="expense-name">
          ${escapeHTML(item.name)}
        </p>

        <div class="expense-meta">
          ${escapeHTML(item.category)} ·
          ${formatShortDate(item.date)}
          ${item.note ? ` · ${escapeHTML(item.note)}` : ""}
        </div>
      </div>

      <div class="expense-right">
        <strong class="expense-amount">
          ${money(item.amount)}
        </strong>

        <div class="item-actions">
          <button type="button" data-edit="${item.id}">
            Edit
          </button>

          <button type="button" data-delete="${item.id}">
            Delete
          </button>
        </div>
      </div>
    </article>
  `).join("");
}

function renderCategories() {
  const items = currentMonthExpenses();
  const totals = {};

  items.forEach((item) => {
    totals[item.category] =
      (totals[item.category] || 0) +
      Number(item.amount);
  });

  const sorted = Object.entries(totals)
    .sort((a, b) => b[1] - a[1]);

  const container = $("categoryBreakdown");

  if (!sorted.length) {
    container.innerHTML = `
      <p class="muted-label">
        Your category breakdown will appear here.
      </p>
    `;
    return;
  }

  const max = sorted[0][1] || 1;

  container.innerHTML = sorted.map(([category, amount]) => `
    <div class="category-row">
      <div class="category-row-top">
        <span>
          ${categoryIcons[category] || "♡"}
          ${escapeHTML(category)}
        </span>
        <span>${money(amount)}</span>
      </div>

      <div class="category-track">
        <div class="category-fill"
          style="width:${(amount / max) * 100}%">
        </div>
      </div>
    </div>
  `).join("");
}

function render() {
  renderDashboard();
  renderSheet();
  renderCategories();

  document.querySelectorAll(".tab").forEach((tab) => {
    const selected =
      tab.dataset.period === activePeriod;

    tab.classList.toggle("active", selected);

    tab.setAttribute(
      "aria-selected",
      String(selected)
    );
  });
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function showToast(message) {
  const toast = $("toast");

  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2200);
}

function openNewExpense() {
  $("expenseForm").reset();

  $("expenseId").value = "";
  $("expenseDate").value = dateKey(new Date());

  $("formTitle").textContent = "Add an expense";
  $("saveExpenseButton").textContent = "Save expense";

  $("expenseDialog").showModal();
}

function openEditExpense(id) {
  const item = expenses.find(
    (expense) => expense.id === id
  );

  if (!item) return;

  $("expenseId").value = item.id;
  $("expenseName").value = item.name;
  $("expenseAmount").value = item.amount;
  $("expenseDate").value = item.date;
  $("expenseCategory").value = item.category;
  $("expenseNote").value = item.note || "";

  $("formTitle").textContent = "Edit expense";
  $("saveExpenseButton").textContent = "Save changes";

  $("expenseDialog").showModal();
}

function deleteExpense(id) {
  const item = expenses.find(
    (expense) => expense.id === id
  );

  if (!item) return;

  if (!confirm(
    `Delete "${item.name}"? This cannot be undone.`
  )) return;

  expenses = expenses.filter(
    (expense) => expense.id !== id
  );

  saveExpenses();
  render();
  showToast("Expense deleted");
}

function handleExpenseSubmit(event) {
  event.preventDefault();

  const id = $("expenseId").value;
  const name = $("expenseName").value.trim();
  const amount = Number($("expenseAmount").value);
  const date = $("expenseDate").value;

  if (!name || !Number.isFinite(amount) ||
      amount <= 0 || !date) {
    showToast("Please check the expense details");
    return;
  }

  const existing = expenses.find(
    (item) => item.id === id
  );

  const item = {
    id: id || (
      crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`
    ),
    name,
    amount: Math.round(amount * 100) / 100,
    date,
    category: $("expenseCategory").value,
    note: $("expenseNote").value.trim(),
    createdAt: existing
      ? existing.createdAt
      : Date.now()
  };

  if (existing) {
    expenses = expenses.map((entry) =>
      entry.id === id ? item : entry
    );
  } else {
    expenses.push(item);
  }

  saveExpenses();
  $("expenseDialog").close();
  render();

  showToast(
    existing ? "Changes saved" : "Expense added"
  );
}

function exportData() {
  const backup = {
    expenses,
    monthlyBudget,
    exportedAt: new Date().toISOString()
  };

  const blob = new Blob(
    [JSON.stringify(backup, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download =
    `pocket-expenses-${dateKey(new Date())}.json`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);

  showToast("Backup exported");
}

function init() {
  $("todayLabel").textContent =
    "YOUR MONEY, IN ONE PLACE";

  $("addExpenseButton").addEventListener(
    "click",
    openNewExpense
  );

  $("expenseForm").addEventListener(
    "submit",
    handleExpenseSubmit
  );

  $("setBudgetButton").addEventListener("click", () => {
    $("budgetAmount").value = monthlyBudget || "";
    $("budgetDialog").showModal();
  });

  $("budgetForm").addEventListener("submit", (event) => {
    event.preventDefault();

    const amount = Number($("budgetAmount").value);

    if (!Number.isFinite(amount) || amount <= 0) {
      showToast("Enter a budget greater than zero");
      return;
    }

    monthlyBudget = Math.round(amount * 100) / 100;

    saveBudget();
    $("budgetDialog").close();
    render();

    showToast("Budget saved");
  });

  $("removeBudgetButton").addEventListener("click", () => {
    monthlyBudget = null;

    saveBudget();
    $("budgetDialog").close();
    render();

    showToast("Budget removed");
  });

  document.querySelectorAll("[data-close]").forEach((button) => {
    button.addEventListener("click", () => {
      $(button.dataset.close).close();
    });
  });

  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      activePeriod = tab.dataset.period;
      periodOffset = 0;
      render();
    });
  });

  $("previousPeriod").addEventListener("click", () => {
    periodOffset--;
    renderSheet();
  });

  $("nextPeriod").addEventListener("click", () => {
    if (periodOffset < 0) {
      periodOffset++;
      renderSheet();
    }
  });

  $("expenseList").addEventListener("click", (event) => {
    const editButton =
      event.target.closest("[data-edit]");

    const deleteButton =
      event.target.closest("[data-delete]");

    if (editButton) {
      openEditExpense(editButton.dataset.edit);
    }

    if (deleteButton) {
      deleteExpense(deleteButton.dataset.delete);
    }
  });

  $("exportButton").addEventListener(
    "click",
    exportData
  );

  render();
}

document.addEventListener("DOMContentLoaded", init);
