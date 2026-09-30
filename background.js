/**
 * DataHarvest — Background Service Worker
 * Sets defaults on first install without wiping data on updates.
 */

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  const stored = await chrome.storage.local.get(["results", "settings"]);
  const defaults = { delimiter: ",", maxItems: 500, dedupe: true, addSource: true };
  await chrome.storage.local.set({
    results: stored.results || [],
    settings: { ...defaults, ...(stored.settings || {}) },
  });
  console.log(`DataHarvest ${reason === "install" ? "installed" : "updated"}`);
});
