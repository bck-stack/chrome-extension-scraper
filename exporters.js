/**
 * DataHarvest — CSV/JSON export helpers (used by the popup, tested in Node).
 */
(function (root) {
  "use strict";

  /** Column order: first-seen order across all rows. */
  function columnsOf(rows) {
    const cols = [];
    const seen = new Set();
    for (const row of rows) {
      for (const key of Object.keys(row)) {
        if (!seen.has(key)) {
          seen.add(key);
          cols.push(key);
        }
      }
    }
    return cols;
  }

  function escapeCell(value, delimiter) {
    let s = value === undefined || value === null ? "" : String(value);
    // Neutralise spreadsheet formulas (CSV injection) in scraped data.
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    const mustQuote = s.includes('"') || s.includes("\n") || s.includes("\r") || s.includes(delimiter);
    return mustQuote ? `"${s.replace(/"/g, '""')}"` : s;
  }

  function toCSV(rows, delimiter = ",") {
    if (!rows.length) return "";
    const cols = columnsOf(rows);
    const lines = [cols.map((c) => escapeCell(c, delimiter)).join(delimiter)];
    for (const row of rows) lines.push(cols.map((c) => escapeCell(row[c], delimiter)).join(delimiter));
    // BOM so Excel opens UTF-8 (Turkish characters etc.) correctly
    return "﻿" + lines.join("\r\n");
  }

  function dedupe(rows) {
    const seen = new Set();
    return rows.filter((row) => {
      const key = JSON.stringify(row);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function normalizeDelimiter(value) {
    return value === "\\t" || value === "tab" ? "\t" : value || ",";
  }

  const api = { columnsOf, escapeCell, toCSV, dedupe, normalizeDelimiter };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.DataHarvestExport = api;
})(typeof window !== "undefined" ? window : globalThis);
