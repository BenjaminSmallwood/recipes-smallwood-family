import { formatAmountIn } from "../lib/recipe";
import { initShoppingList, updateShoppingButton } from "./shopping-list.js";
import { initTimers } from "./timers.js";

// ── Sidebar Toggle (mobile) ──
function initSidebarToggle() {
  const toggle = document.getElementById("sidebar-toggle");
  const sidebar = document.getElementById("sidebar");
  const overlay = document.getElementById("sidebar-overlay");
  if (!toggle || !sidebar || !overlay) return;

  // The overlay is re-rendered on each navigation, so look it up when needed
  function openSidebar() {
    sidebar.classList.remove("-translate-x-full");
    document.getElementById("sidebar-overlay")?.classList.remove("hidden");
  }

  function closeSidebar() {
    sidebar.classList.add("-translate-x-full");
    document.getElementById("sidebar-overlay")?.classList.add("hidden");
  }

  overlay.addEventListener("click", closeSidebar);

  // Toggle and sidebar are persisted via transition:persist — only attach these listeners once,
  // otherwise stacked toggle handlers cancel each other out after a navigation
  if (toggle.dataset.sidebarBound) return;
  toggle.dataset.sidebarBound = "true";

  toggle.addEventListener("click", () => {
    const isOpen = !sidebar.classList.contains("-translate-x-full");
    isOpen ? closeSidebar() : openSidebar();
  });

  // Close sidebar on recipe link click (mobile)
  sidebar.querySelectorAll(".recipe-link").forEach((link) => {
    link.addEventListener("click", () => {
      if (window.innerWidth < 768) closeSidebar();
    });
  });
}

// ── Search Filtering ──
// Every word must appear somewhere in the title, category or ingredients,
// so "chicken beans" finds recipes with both. Works on any element carrying
// data-title / data-category / data-ingredients (sidebar links, home page cards).
function matchRecipe(el, words) {
  const title = el.dataset.title || "";
  const category = el.dataset.category || "";
  const ingredients = (el.dataset.ingredients || "").split("|").filter(Boolean);
  const inIngredients = (word) => ingredients.some((ing) => ing.toLowerCase().includes(word));
  const match = words.every((word) => title.includes(word) || category.includes(word) || inIngredients(word));
  // Ingredients that explain the match when the title alone doesn't
  const titleWords = words.filter((word) => title.includes(word));
  const matchedIngredients = match && titleWords.length < words.length
    ? ingredients.filter((ing) => words.some((word) => !title.includes(word) && ing.toLowerCase().includes(word)))
    : [];
  return { match, matchedIngredients };
}

let wasSearching = false;

function filterRecipes(query) {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);

  const categories = document.querySelectorAll(".recipe-category");
  categories.forEach((cat) => {
    let anyVisible = false;
    cat.querySelectorAll(".recipe-link").forEach((link) => {
      const { match, matchedIngredients } = matchRecipe(link, words);
      link.closest("li").style.display = match ? "" : "none";
      if (match) anyVisible = true;

      const hint = link.querySelector(".recipe-match");
      if (!hint) return;
      hint.hidden = !matchedIngredients.length;
      hint.textContent = matchedIngredients.length
        ? `with ${matchedIngredients.slice(0, 2).join(", ")}${matchedIngredients.length > 2 ? ` +${matchedIngredients.length - 2} more` : ""}`
        : "";
    });
    cat.style.display = anyVisible ? "" : "none";
    if (words.length && anyVisible) cat.open = true;
  });
  // Searching opens every group with a match; clearing the search closes them all again
  if (wasSearching && !words.length) categories.forEach((cat) => (cat.open = false));
  wasSearching = words.length > 0;

  const sidebarEmpty = document.getElementById("search-empty");
  if (sidebarEmpty) sidebarEmpty.hidden = [...categories].some((cat) => cat.style.display !== "none");

  // Home page grid (only present on the index page), also narrowed by the filter buttons
  const cards = document.querySelectorAll(".recipe-card");
  let anyCard = false;
  cards.forEach((card) => {
    const inGroup = !activeGroup || (card.dataset.groups || "").split("|").includes(activeGroup);
    const match = inGroup && matchRecipe(card, words).match;
    card.hidden = !match;
    if (match) anyCard = true;
  });
  const gridEmpty = document.getElementById("grid-empty");
  if (gridEmpty) gridEmpty.hidden = anyCard || !cards.length;
}

// ── Grid Filter Buttons ──
// One group at a time: tapping a button shows only that group, tapping it again clears it
let activeGroup = null;

function initGridFilters() {
  const bar = document.getElementById("grid-filters");
  activeGroup = null;
  if (!bar) return;

  bar.addEventListener("click", (e) => {
    const button = e.target.closest("[data-group]");
    if (!button) return;
    activeGroup = activeGroup === button.dataset.group ? null : button.dataset.group;
    bar.querySelectorAll("[data-group]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.group === activeGroup));
    });
    filterRecipes(document.getElementById("recipe-search")?.value || "");
  });
}

function initSearch() {
  const input = document.getElementById("recipe-search");
  if (!input) return;

  // The search box is persisted across navigations, so re-apply its query to the new page
  filterRecipes(input.value);

  if (input.dataset.searchBound) return;
  input.dataset.searchBound = "true";
  input.addEventListener("input", () => filterRecipes(input.value));
}

// ── Recipe Scaling ──
function initScaling() {
  const view = document.getElementById("recipe-view");
  if (!view) return;

  const display = document.getElementById("multiplier-display");
  const decrease = document.getElementById("multiplier-decrease");
  const increase = document.getElementById("multiplier-increase");
  if (!display) return;

  let multiplier = 1;
  let units = getUnits();

  function updateScale() {
    display.textContent = `×${multiplier}`;
    view.dataset.multiplier = multiplier;

    document.querySelectorAll(".ingredient-item").forEach((item) => {
      const scaled = Number(item.dataset.baseQty) * multiplier;
      const qtyEl = item.querySelector(".ingredient-qty");
      if (qtyEl) qtyEl.textContent = formatAmountIn(scaled, item.dataset.unit || "", units);
    });

    // Each placeholder carries its own portion of the ingredient in data-qty
    document.querySelectorAll(".ingredient-ref[data-qty]").forEach((span) => {
      const scaled = Number(span.dataset.qty) * multiplier;
      span.textContent = `${formatAmountIn(scaled, span.dataset.unit || "", units)} ${span.dataset.ingredient}`;
    });

    document.querySelectorAll("[data-base-servings-display]").forEach((el) => {
      el.textContent = Number(el.dataset.baseServingsDisplay) * multiplier;
    });

    // Scaled amounts change line lengths, so re-fit the print card
    paginatePrintCard();
    updateShoppingButton();
  }

  if (decrease) {
    decrease.addEventListener("click", () => {
      if (multiplier > 1) {
        multiplier--;
        updateScale();
      }
    });
  }

  if (increase) {
    increase.addEventListener("click", () => {
      multiplier++;
      updateScale();
    });
  }

  // US / Metric toggle; the choice is remembered for every recipe
  const unitsToggle = document.getElementById("units-toggle");
  function showUnits() {
    unitsToggle?.querySelectorAll("[data-units]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.units === units));
    });
  }
  unitsToggle?.addEventListener("click", (e) => {
    const button = e.target.closest("[data-units]");
    if (!button) return;
    units = button.dataset.units;
    try { localStorage.setItem("units", units); } catch (e) {}
    showUnits();
    updateScale();
  });
  showUnits();
  // The page is rendered in US units; switch over if metric was chosen before
  if (units === "metric") updateScale();
}

function getUnits() {
  try { return localStorage.getItem("units") === "metric" ? "metric" : "us"; } catch (e) { return "us"; }
}

// ── Cook Mode ──
// Tap an ingredient or step to check it off. Kept for the browser tab's session,
// so it survives moving between pages but not closing the tab.
function initCookMode() {
  const view = document.getElementById("recipe-view");
  if (!view) return;
  const key = `cooking:${view.dataset.slug}`;
  const reset = document.getElementById("cook-reset");

  let done = new Set();
  try { done = new Set(JSON.parse(sessionStorage.getItem(key)) || []); } catch (e) {}

  function show() {
    view.querySelectorAll("[data-check]").forEach((el) => el.classList.toggle("is-done", done.has(el.dataset.check)));
    if (reset) reset.hidden = !done.size;
  }

  function save() {
    try {
      if (done.size) sessionStorage.setItem(key, JSON.stringify([...done]));
      else sessionStorage.removeItem(key);
    } catch (e) {}
  }

  view.addEventListener("click", (e) => {
    // Timers, links and other buttons inside a step do their own thing
    if (e.target.closest("button, a")) return;
    const item = e.target.closest("[data-check]");
    if (!item) return;
    done.has(item.dataset.check) ? done.delete(item.dataset.check) : done.add(item.dataset.check);
    save();
    show();
  });

  reset?.addEventListener("click", () => {
    done.clear();
    save();
    show();
  });

  show();
}

// ── Print Recipe Card ──
// Fits the card's front side; whatever doesn't fit moves to a back side.
function paginatePrintCard() {
  const card = document.getElementById("print-card");
  if (!card) return;

  const front = card.querySelector(".rc-front");
  const backSheet = card.querySelector(".rc-back-sheet");
  const back = backSheet.querySelector(".rc-back");
  const frontIngredients = front.querySelector(".rc-ingredient-list");
  const frontSteps = front.querySelector(".rc-step-list");
  const backIngredientsSection = back.querySelector(".rc-ingredients");
  const backIngredients = back.querySelector(".rc-ingredient-list");
  const backSteps = back.querySelector(".rc-step-list");
  const backBody = back.querySelector(".rc-body");
  const continued = front.querySelector(".rc-continued");
  const credit = card.querySelector(".rc-credit");

  // Reset: everything back on the front
  frontIngredients.append(...backIngredients.children);
  frontSteps.append(...backSteps.children);
  if (credit) front.append(credit);
  continued.hidden = true;
  backSheet.hidden = true;
  backIngredientsSection.hidden = true;
  backBody.classList.remove("rc-steps-only");

  const overflows = (el) => el.scrollHeight > el.clientHeight + 1;
  const ingredientsCol = front.querySelector(".rc-ingredients");
  const stepsCol = front.querySelector(".rc-steps");

  // Keep the ingredient list whole: shrink the photo (to a point) before splitting it
  const image = front.querySelector(".rc-image");
  if (image) {
    let height = 1.2;
    image.style.height = `${height}in`;
    while (overflows(ingredientsCol) && height > 0.65) {
      height -= 0.05;
      image.style.height = `${height}in`;
    }
  }

  if (!overflows(ingredientsCol) && !overflows(stepsCol)) return;

  backSheet.hidden = false;
  continued.hidden = false;
  if (credit) back.append(credit);

  while (overflows(stepsCol) && frontSteps.children.length) {
    backSteps.prepend(frontSteps.lastElementChild);
  }
  while (overflows(ingredientsCol) && frontIngredients.children.length > 1) {
    backIngredients.prepend(frontIngredients.lastElementChild);
  }

  if (backIngredients.children.length) {
    backIngredientsSection.hidden = false;
  } else {
    backBody.classList.add("rc-steps-only");
  }
}

function initPrintCard() {
  const button = document.getElementById("print-card-button");
  if (!button) return;

  paginatePrintCard();
  // Re-fit once the image has its final size (it's fixed-height, but be safe)
  document.querySelector("#print-card .rc-image")?.addEventListener("load", paginatePrintCard);
  button.addEventListener("click", () => {
    paginatePrintCard();
    window.print();
  });
}

window.addEventListener("beforeprint", paginatePrintCard);

// ── Wake Lock ──
let wakeLock = null;
let wakeLockDesired = false;

function initWakeLock() {
  const toggle = document.getElementById("wake-lock-toggle");
  const icon = document.getElementById("wake-lock-icon");
  if (!toggle || !("wakeLock" in navigator)) {
    if (toggle) toggle.style.display = "none";
    return;
  }

  function updateUI(active) {
    if (active) {
      toggle.classList.add("text-primary");
      icon.setAttribute("fill", "currentColor");
    } else {
      toggle.classList.remove("text-primary");
      icon.setAttribute("fill", "none");
    }
  }

  // Sync UI to current state (button persists across navigations)
  updateUI(wakeLockDesired);

  // Button is persisted via transition:persist — only attach the listener once
  if (toggle.dataset.wakeLockBound) return;
  toggle.dataset.wakeLockBound = "true";

  toggle.addEventListener("click", async () => {
    if (wakeLockDesired) {
      wakeLockDesired = false;
      updateUI(false);
      if (wakeLock) {
        try { await wakeLock.release(); } catch (e) {}
        wakeLock = null;
      }
    } else {
      wakeLockDesired = true;
      updateUI(true);
      try {
        wakeLock = await navigator.wakeLock.request("screen");
        wakeLock.addEventListener("release", () => {
          wakeLock = null;
        });
      } catch (e) {
        wakeLockDesired = false;
        updateUI(false);
      }
    }
  });

  // Re-acquire wake lock when page becomes visible again
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState === "visible" && wakeLockDesired && !wakeLock) {
      try {
        wakeLock = await navigator.wakeLock.request("screen");
        wakeLock.addEventListener("release", () => {
          wakeLock = null;
        });
      } catch (e) {}
    }
  });
}

// ── Theme (light / dark / system) ──
// The initial theme is applied by an inline script in BaseLayout to avoid a flash
function getThemePref() {
  try { return localStorage.getItem("theme") || "system"; } catch (e) { return "system"; }
}

function initThemeToggle() {
  const group = document.getElementById("theme-toggle");
  if (!group) return;
  const options = group.querySelectorAll(".theme-option");

  function updateUI() {
    const pref = getThemePref();
    options.forEach((btn) => {
      const selected = btn.dataset.themeOption === pref;
      btn.setAttribute("aria-checked", String(selected));
      btn.classList.toggle("text-primary", selected);
      btn.classList.toggle("bg-gray-100", selected);
      btn.classList.toggle("dark:bg-gray-800", selected);
    });
  }

  updateUI();

  // Toggle is persisted via transition:persist — only attach listeners once
  if (group.dataset.themeBound) return;
  group.dataset.themeBound = "true";

  options.forEach((btn) => {
    btn.addEventListener("click", () => {
      try { localStorage.setItem("theme", btn.dataset.themeOption); } catch (e) {}
      window.applyTheme?.();
      updateUI();
    });
  });

  // Follow OS changes while set to "system"
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (getThemePref() === "system") window.applyTheme?.();
  });
}

// ── Initialize ──
function init() {
  initSidebarToggle();
  initGridFilters();
  initSearch();
  initScaling();
  initCookMode();
  initTimers();
  initPrintCard();
  initShoppingList();
  initWakeLock();
  initThemeToggle();
}

// Run on initial load and after view transitions
document.addEventListener("DOMContentLoaded", init);
document.addEventListener("astro:after-swap", init);
