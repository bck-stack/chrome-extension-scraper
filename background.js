/**
 * DataHarvest — Background Service Worker
 * Handles extension lifecycle and cross-tab communication.
 */

chrome.runtime.onInstalled.addListener(() => {
  console.log("DataHarvest installed");
  chrome.storage.local.set({ results: [], settings: { delimiter: ",", maxItems: 500 } });
});

// Handle download completion
chrome.downloads.onChanged.addListener((delta) => {
  if (delta.state?.current === "complete") {
    console.log(`[DataHarvest] Download complete: ${delta.id}`);
  }
});
