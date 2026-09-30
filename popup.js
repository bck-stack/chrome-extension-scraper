/**
 * DataHarvest — Popup Script
 * Injects the extractor into the active tab on demand, stores results
 * and exports them as CSV / JSON.
 */

const { toCSV, dedupe, columnsOf, normalizeDelimiter } = window.DataHarvestExport;

const DEFAULT_SETTINGS = { delimiter: ",", maxItems: 500, dedupe: true, addSource: true };
const MAX_STORED_ROWS = 20000;

let results = [];
let settings = { ...DEFAULT_SETTINGS };
const $ = (id) => document.getElementById(id);

// ── Init ──────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", async () => {
  $("version").textContent = "v" + chrome.runtime.getManifest().version;
  await loadSettings();
  await loadResults();
  await restoreForm();
  initTabs();
  initExtractTab();
  initResultsTab();
  initSettingsTab();
});

// ── Tabs ──────────────────────────────────────────────────────────
function initTabs() {
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.tab;
      document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
      tab.classList.add("active");
      $(`tab-${target}-content`).classList.add("active");
    });
  });
}

// ── Page access ───────────────────────────────────────────────────
async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) throw new Error("No active tab.");
  if (!/^(https?|file):/.test(tab.url || "")) {
    throw new Error("This page can't be read (browser pages and the Web Store are protected).");
  }
  return tab;
}

/** Inject extractor.js (idempotent) and run a request in the page. */
async function runInPage(request) {
  const tab = await activeTab();
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["extractor.js"] });
  const [injection] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: (req) => window.__dataHarvest.run(req),
    args: [request],
  });
  return injection.result;
}

// ── Extract Tab ───────────────────────────────────────────────────
function currentMode() {
  return $("mode-select").value;
}

function showMode(mode) {
  document.querySelectorAll("[data-mode]").forEach((el) => el.classList.toggle("hidden", el.dataset.mode !== mode));
}

function initExtractTab() {
  $("mode-select").addEventListener("change", () => {
    showMode(currentMode());
    saveForm();
  });
  document.querySelectorAll('input[name="extract-type"]').forEach((r) =>
    r.addEventListener("change", () => {
      $("attr-input").classList.toggle("hidden", r.value !== "attr" || !r.checked);
      saveForm();
    }),
  );
  ["selector-input", "container-input", "fields-input", "attr-input"].forEach((id) => $(id).addEventListener("input", saveForm));
  $("extract-btn").addEventListener("click", extractData);
  $("highlight-btn").addEventListener("click", () => preview($("selector-input").value.trim()));
  $("highlight-rows-btn").addEventListener("click", () => preview($("container-input").value.trim()));
  $("selector-input").addEventListener("keydown", (e) => e.key === "Enter" && extractData());
}

async function preview(selector) {
  const status = $("extract-status");
  if (!selector) return showStatus(status, "Enter a selector first.", true);
  try {
    const res = await runInPage({ action: "highlight", selector });
    if (res.success) showStatus(status, `${res.count} element(s) match — highlighted on the page.`);
    else showStatus(status, res.error, true);
  } catch (err) {
    showStatus(status, err.message, true);
  }
}

function buildRequest() {
  const mode = currentMode();
  const base = { action: "extract", mode, maxItems: settings.maxItems };
  if (mode === "rows") {
    const container = $("container-input").value.trim();
    const fields = $("fields-input").value;
    if (!container) throw new Error("Enter the item container selector.");
    if (!fields.trim()) throw new Error('Add at least one field, e.g. "title: h2".');
    return { ...base, container, fields };
  }
  if (mode === "contacts") return base;

  const selector = $("selector-input").value.trim();
  if (!selector) throw new Error("Please enter a CSS selector.");
  let extractType = document.querySelector('input[name="extract-type"]:checked').value;
  if (extractType === "attr") {
    const attr = $("attr-input").value.trim();
    if (!attr) throw new Error("Enter the attribute name.");
    extractType = "@" + attr;
  }
  return { ...base, selector, extractType };
}

async function extractData() {
  const status = $("extract-status");
  const btn = $("extract-btn");
  let request;
  try {
    request = buildRequest();
  } catch (err) {
    return showStatus(status, err.message, true);
  }

  btn.disabled = true;
  btn.textContent = "Extracting…";
  showStatus(status, "");
  try {
    const response = await runInPage(request);
    if (!response || !response.success) throw new Error((response && response.error) || "Extraction failed.");

    let rows = response.data;
    if (settings.addSource) rows = rows.map((r) => ({ ...r, source_url: response.page.url }));
    const before = results.length;
    results = results.concat(rows);
    if (settings.dedupe) results = dedupe(results);
    if (results.length > MAX_STORED_ROWS) results = results.slice(-MAX_STORED_ROWS);
    await chrome.storage.local.set({ results });

    updateResultsBadge();
    renderResults();
    const added = results.length - before;
    const skipped = response.count - added;
    showStatus(status, `✓ Found ${response.count}, added ${added}${skipped > 0 ? ` (${skipped} duplicates skipped)` : ""}`);
  } catch (err) {
    showStatus(status, err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = "Extract from Page";
  }
}

async function saveForm() {
  const form = {
    mode: currentMode(),
    selector: $("selector-input").value,
    container: $("container-input").value,
    fields: $("fields-input").value,
    attr: $("attr-input").value,
    extractType: document.querySelector('input[name="extract-type"]:checked').value,
  };
  await chrome.storage.local.set({ form });
}

async function restoreForm() {
  const { form } = await chrome.storage.local.get("form");
  if (form) {
    $("mode-select").value = form.mode || "single";
    $("selector-input").value = form.selector || "";
    $("container-input").value = form.container || "";
    $("fields-input").value = form.fields || "";
    $("attr-input").value = form.attr || "";
    const radio = document.querySelector(`input[name="extract-type"][value="${form.extractType || "text"}"]`);
    if (radio) radio.checked = true;
    $("attr-input").classList.toggle("hidden", form.extractType !== "attr");
  }
  showMode(currentMode());
}

// ── Results Tab ───────────────────────────────────────────────────
function initResultsTab() {
  $("export-csv").addEventListener("click", exportCSV);
  $("export-json").addEventListener("click", exportJSON);
  $("copy-btn").addEventListener("click", copyResults);
  $("clear-btn").addEventListener("click", clearResults);
}

function renderResults() {
  const list = $("results-list");
  $("results-count").textContent = `${results.length} item${results.length === 1 ? "" : "s"}`;
  list.textContent = "";

  if (!results.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "No data yet. Extract from a page first.";
    list.appendChild(empty);
    return;
  }

  const cols = columnsOf(results).filter((c) => c !== "source_url");
  for (const row of results.slice(-200).reverse()) {
    const item = document.createElement("div");
    item.className = "result-item";
    item.textContent = cols.length === 1 ? String(row[cols[0]] ?? "") : cols.map((c) => `${c}: ${row[c] ?? ""}`).join("  ·  ");
    item.title = row.source_url || "";
    list.appendChild(item);
  }
}

async function clearResults() {
  if (results.length && !confirm(`Delete all ${results.length} results?`)) return;
  results = [];
  await chrome.storage.local.set({ results });
  updateResultsBadge();
  renderResults();
}

function exportCSV() {
  if (!results.length) return showStatus($("results-status"), "Nothing to export.", true);
  downloadFile(`dataharvest_${timestamp()}.csv`, "text/csv;charset=utf-8", toCSV(results, normalizeDelimiter(settings.delimiter)));
}

function exportJSON() {
  if (!results.length) return showStatus($("results-status"), "Nothing to export.", true);
  downloadFile(`dataharvest_${timestamp()}.json`, "application/json", JSON.stringify(results, null, 2));
}

async function copyResults() {
  if (!results.length) return;
  await navigator.clipboard.writeText(toCSV(results, "\t").replace(/^﻿/, ""));
  showStatus($("results-status"), "✓ Copied — paste into Excel or Google Sheets");
}

function downloadFile(filename, type, content) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function timestamp() {
  return new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
}

// ── Settings Tab ──────────────────────────────────────────────────
function initSettingsTab() {
  $("save-settings").addEventListener("click", saveSettings);
}

async function loadSettings() {
  const stored = await chrome.storage.local.get("settings");
  settings = { ...DEFAULT_SETTINGS, ...(stored.settings || {}) };
  if (settings.delimiter === "\t" || settings.delimiter === "\\t") settings.delimiter = "tab";
  $("delimiter-select").value = settings.delimiter;
  $("max-items").value = settings.maxItems;
  $("dedupe").checked = settings.dedupe;
  $("add-source").checked = settings.addSource;
}

async function saveSettings() {
  const max = parseInt($("max-items").value, 10);
  settings = {
    delimiter: $("delimiter-select").value,
    maxItems: Number.isFinite(max) ? Math.min(Math.max(max, 10), 5000) : DEFAULT_SETTINGS.maxItems,
    dedupe: $("dedupe").checked,
    addSource: $("add-source").checked,
  };
  $("max-items").value = settings.maxItems;
  await chrome.storage.local.set({ settings });
  showStatus($("settings-status"), "✓ Settings saved");
}

// ── Helpers ───────────────────────────────────────────────────────
async function loadResults() {
  const stored = await chrome.storage.local.get("results");
  // Older versions stored plain strings — convert them to rows.
  results = (stored.results || []).map((r) => (typeof r === "string" ? { value: r } : r));
  updateResultsBadge();
  renderResults();
}

function updateResultsBadge() {
  const badge = $("count-badge");
  if (results.length > 0) {
    badge.textContent = results.length > 999 ? "999+" : String(results.length);
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
  }
}

function showStatus(el, msg, isError = false) {
  el.textContent = msg;
  el.className = "status" + (isError ? " error" : "");
  if (msg && !isError) setTimeout(() => { if (el.textContent === msg) el.textContent = ""; }, 4000);
}
