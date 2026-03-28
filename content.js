/**
 * DataHarvest — Chrome Extension
 * Content script: injected into pages to extract data via CSS selectors.
 */

/**
 * Extract data from the active page using a CSS selector.
 * @param {string} selector - CSS selector string
 * @param {string} extractType - 'text' | 'href' | 'src'
 * @param {number} maxItems - Maximum number of items to return
 * @returns {string[]} Array of extracted values
 */
function extractData(selector, extractType, maxItems = 500) {
  const elements = document.querySelectorAll(selector);
  const results = [];

  for (const el of elements) {
    if (results.length >= maxItems) break;

    let value = "";
    if (extractType === "text") {
      value = el.textContent?.trim() || "";
    } else if (extractType === "href") {
      value = el.href || el.getAttribute("href") || "";
    } else if (extractType === "src") {
      value = el.src || el.getAttribute("src") || "";
    }

    if (value) results.push(value);
  }

  return results;
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (request.action === "extract") {
    try {
      const data = extractData(
        request.selector,
        request.extractType,
        request.maxItems
      );
      sendResponse({ success: true, data, count: data.length });
    } catch (err) {
      sendResponse({ success: false, error: err.message });
    }
  }
  return true; // Keep channel open for async
});

// Highlight matching elements on request
chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (request.action === "highlight") {
    document.querySelectorAll(".dataharvest-highlight").forEach((el) => {
      el.classList.remove("dataharvest-highlight");
    });

    if (request.selector) {
      const style = document.createElement("style");
      style.id = "dataharvest-style";
      style.textContent =
        ".dataharvest-highlight { outline: 2px solid #89b4fa !important; background: rgba(137,180,250,0.1) !important; }";
      document.head.appendChild(style);

      document.querySelectorAll(request.selector).forEach((el) => {
        el.classList.add("dataharvest-highlight");
      });
    }
    sendResponse({ success: true });
  }
  return true;
});
