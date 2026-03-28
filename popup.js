/**
 * DataHarvest — Popup Script
 * Handles UI interactions, communicates with content script,
 * and manages local storage for results and settings.
 */

let results = [];
let settings = { delimiter: ",", maxItems: 500 };

// ── Init ──────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", async () => {
  await loadSettings();
  await loadResults();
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
      document.getElementById(`tab-${target}-content`).classList.add("active");
    });
  });
}

// ── Extract Tab ───────────────────────────────────────────────────
function initExtractTab() {
  document.getElementById("extract-btn").addEventListener("click", extractData);
}

async function extractData() {
  const selector = document.getElementById("selector-input").value.trim();
  const extractType = document.querySelector('input[name="extract-type"]:checked').value;
  const status = document.getElementById("extract-status");

  if (!selector) {
    showStatus(status, "Please enter a CSS selector.", true);
    return;
  }

  const btn = document.getElementById("extract-btn");
  btn.disabled = true;
  btn.textContent = "Extracting...";
  showStatus(status, "");

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const response = await chrome.tabs.sendMessage(tab.id, {
      action: "extract",
      selector,
      extractType,
      maxItems: settings.maxItems,
    });

    if (response.success) {
      results = [...results, ...response.data];
      await chrome.storage.local.set({ results });
      updateResultsBadge();
      renderResults();
      showStatus(status, `✓ Extracted ${response.count} items`);
    } else {
      showStatus(status, `Error: ${response.error}`, true);
    }
  } catch (err) {
    showStatus(status, `Could not access page: ${err.message}`, true);
  } finally {
    btn.disabled = false;
    btn.textContent = "Extract from Page";
  }
}

// ── Results Tab ───────────────────────────────────────────────────
function initResultsTab() {
  document.getElementById("export-csv").addEventListener("click", exportCSV);
  document.getElementById("export-json").addEventListener("click", exportJSON);
  document.getElementById("clear-btn").addEventListener("click", clearResults);
}

function renderResults() {
  const list = document.getElementById("results-list");
  document.getElementById("results-count").textContent = `${results.length} items`;

  if (!results.length) {
    list.innerHTML = '<div class="empty-state">No data yet. Extract from a page first.</div>';
    return;
  }

  list.innerHTML = results
    .slice(-200)
    .map((item) => `<div class="result-item">${escapeHtml(item)}</div>`)
    .join("");
}

async function clearResults() {
  results = [];
  await chrome.storage.local.set({ results });
  updateResultsBadge();
  renderResults();
}

function exportCSV() {
  if (!results.length) return;
  const csv = results.map((r) => `"${r.replace(/"/g, '""')}"`).join("\n");
  downloadFile(`dataharvest_${Date.now()}.csv`, "text/csv", csv);
}

function exportJSON() {
  if (!results.length) return;
  downloadFile(
    `dataharvest_${Date.now()}.json`,
    "application/json",
    JSON.stringify(results, null, 2)
  );
}

function downloadFile(filename, type, content) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ── Settings Tab ──────────────────────────────────────────────────
function initSettingsTab() {
  document.getElementById("save-settings").addEventListener("click", saveSettings);
}

async function loadSettings() {
  const stored = await chrome.storage.local.get("settings");
  if (stored.settings) {
    settings = { ...settings, ...stored.settings };
    document.getElementById("delimiter-select").value = settings.delimiter;
    document.getElementById("max-items").value = settings.maxItems;
  }
}

async function saveSettings() {
  settings.delimiter = document.getElementById("delimiter-select").value;
  settings.maxItems = parseInt(document.getElementById("max-items").value, 10);
  await chrome.storage.local.set({ settings });
  showStatus(document.getElementById("settings-status"), "✓ Settings saved");
}

// ── Helpers ───────────────────────────────────────────────────────
async function loadResults() {
  const stored = await chrome.storage.local.get("results");
  results = stored.results || [];
  updateResultsBadge();
  renderResults();
}

function updateResultsBadge() {
  const badge = document.getElementById("count-badge");
  if (results.length > 0) {
    badge.textContent = results.length > 999 ? "999+" : results.length;
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
  }
}

function showStatus(el, msg, isError = false) {
  el.textContent = msg;
  el.className = "status" + (isError ? " error" : "");
  if (msg && !isError) setTimeout(() => (el.textContent = ""), 3000);
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
