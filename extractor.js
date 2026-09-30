/**
 * DataHarvest — page extractor.
 * Injected on demand with chrome.scripting (no always-on content script).
 * Exposes window.__dataHarvest; also exported for Node tests.
 */
(function (root) {
  "use strict";

  const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,24}/gi;
  const PHONE_RE = /(?:\+|00)?\d[\d\s().-]{7,}\d/g;
  const IGNORED_EMAIL_EXT = /\.(png|jpe?g|gif|webp|svg|css|js)$/i;
  const HIGHLIGHT_CLASS = "dataharvest-highlight";
  const STYLE_ID = "dataharvest-style";

  function clean(text) {
    return (text || "").replace(/\s+/g, " ").trim();
  }

  /**
   * Read one value from an element.
   * spec: "text" | "html" | "href" | "src" | "@attr" (any attribute) | "value"
   */
  function readValue(el, spec) {
    if (!el) return "";
    switch (spec) {
      case "text":
        return clean(el.innerText !== undefined && el.innerText !== "" ? el.innerText : el.textContent);
      case "html":
        return el.innerHTML.trim();
      case "href":
        return el.href || el.getAttribute("href") || "";
      case "src":
        return el.currentSrc || el.src || el.getAttribute("src") || el.getAttribute("data-src") || "";
      case "value":
        return el.value || "";
      default:
        if (spec && spec.startsWith("@")) return clean(el.getAttribute(spec.slice(1)) || "");
        return clean(el.textContent);
    }
  }

  /**
   * Parse row field definitions, one per line:  name: css selector @attribute
   *   title: h2
   *   url: a @href
   *   image: img @src
   *   price: .price
   * An empty selector ("self: @data-id") reads from the container itself.
   */
  function parseFields(definition) {
    return String(definition || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"))
      .map((line, i) => {
        const m = line.match(/^([^:]+):\s*(.*)$/);
        const name = m ? m[1].trim() : `field_${i + 1}`;
        let rest = m ? m[2].trim() : line;
        let attr = "text";
        const attrMatch = rest.match(/\s*@([\w:-]+)\s*$/);
        if (attrMatch) {
          const a = attrMatch[1].toLowerCase();
          attr = ["href", "src", "html", "text", "value"].includes(a) ? a : "@" + attrMatch[1];
          rest = rest.slice(0, attrMatch.index).trim();
        }
        return { name, selector: rest, attr };
      });
  }

  function validateSelector(doc, selector) {
    try {
      doc.querySelector(selector);
      return null;
    } catch (e) {
      return `Invalid CSS selector: ${selector}`;
    }
  }

  /** Mode "single": one column of values. */
  function extractSingle(doc, { selector, extractType = "text", maxItems = 500 }) {
    const err = validateSelector(doc, selector);
    if (err) throw new Error(err);
    const out = [];
    for (const el of doc.querySelectorAll(selector)) {
      if (out.length >= maxItems) break;
      const value = readValue(el, extractType);
      if (value) out.push({ value });
    }
    return out;
  }

  /** Mode "rows": one record per container element with several named fields. */
  function extractRows(doc, { container, fields, maxItems = 500 }) {
    const err = validateSelector(doc, container);
    if (err) throw new Error(err);
    const defs = typeof fields === "string" ? parseFields(fields) : fields;
    if (!defs.length) throw new Error("Define at least one field (e.g. \"title: h2\").");
    for (const f of defs) {
      if (f.selector) {
        const e = validateSelector(doc, f.selector);
        if (e) throw new Error(e);
      }
    }
    const out = [];
    for (const box of doc.querySelectorAll(container)) {
      if (out.length >= maxItems) break;
      const row = {};
      let filled = 0;
      for (const f of defs) {
        const el = f.selector ? box.querySelector(f.selector) : box;
        row[f.name] = readValue(el, f.attr);
        if (row[f.name]) filled++;
      }
      if (filled) out.push(row);
    }
    return out;
  }

  function normalizePhone(raw) {
    const digits = raw.replace(/[^\d+]/g, "");
    const count = digits.replace(/\D/g, "").length;
    return count >= 9 && count <= 15 ? digits : "";
  }

  /** Mode "contacts": emails and phone numbers from mailto:/tel: links and visible text. */
  function extractContacts(doc, { maxItems = 500 } = {}) {
    const seen = new Set();
    const out = [];
    const add = (type, value, source) => {
      const key = `${type}:${value.toLowerCase()}`;
      if (!value || seen.has(key) || out.length >= maxItems) return;
      seen.add(key);
      out.push({ type, value, source, page: doc.location ? doc.location.href : "" });
    };

    for (const a of doc.querySelectorAll('a[href^="mailto:" i]')) {
      const email = decodeURIComponent(a.getAttribute("href").slice(7).split("?")[0]).trim();
      if (email) add("email", email, "mailto link");
    }
    for (const a of doc.querySelectorAll('a[href^="tel:" i]')) {
      const phone = normalizePhone(decodeURIComponent(a.getAttribute("href").slice(4)));
      if (phone) add("phone", phone, "tel link");
    }

    const text = doc.body ? doc.body.innerText || doc.body.textContent || "" : "";
    for (const m of text.match(EMAIL_RE) || []) {
      if (!IGNORED_EMAIL_EXT.test(m)) add("email", m, "page text");
    }
    for (const m of text.match(PHONE_RE) || []) {
      // skip dates / ISO timestamps / long numeric ids that look like phones
      if (/^\d{4}[-/.]\d{2}[-/.]\d{2}/.test(m.trim())) continue;
      const phone = normalizePhone(m);
      if (phone) add("phone", phone, "page text");
    }
    return out;
  }

  function highlight(doc, selector) {
    doc.querySelectorAll("." + HIGHLIGHT_CLASS).forEach((el) => el.classList.remove(HIGHLIGHT_CLASS));
    if (!selector) return 0;
    const err = validateSelector(doc, selector);
    if (err) throw new Error(err);
    if (!doc.getElementById(STYLE_ID)) {
      const style = doc.createElement("style");
      style.id = STYLE_ID;
      style.textContent = `.${HIGHLIGHT_CLASS}{outline:2px solid #89b4fa!important;background:rgba(137,180,250,.12)!important}`;
      (doc.head || doc.documentElement).appendChild(style);
    }
    const els = doc.querySelectorAll(selector);
    els.forEach((el) => el.classList.add(HIGHLIGHT_CLASS));
    if (els[0] && els[0].scrollIntoView) els[0].scrollIntoView({ block: "center", behavior: "smooth" });
    return els.length;
  }

  function run(request, doc) {
    doc = doc || root.document;
    try {
      let data;
      if (request.action === "highlight") {
        return { success: true, count: highlight(doc, request.selector) };
      } else if (request.mode === "rows") {
        data = extractRows(doc, request);
      } else if (request.mode === "contacts") {
        data = extractContacts(doc, request);
      } else {
        data = extractSingle(doc, request);
      }
      return {
        success: true,
        data,
        count: data.length,
        page: { url: doc.location ? doc.location.href : "", title: doc.title || "" },
      };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  const api = { run, parseFields, extractSingle, extractRows, extractContacts, highlight, readValue, normalizePhone };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.__dataHarvest = api;
})(typeof window !== "undefined" ? window : globalThis);
