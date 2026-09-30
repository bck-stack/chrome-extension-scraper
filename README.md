# Lead Gen Chrome Extension (DataHarvest)

A powerful, visual web scraper that extracts structured data from any webpage directly in your browser without writing code.

✔ Bypasses complex scraping setups by running directly as a Chrome Extension
✔ Saves hours of manual copy-pasting with one-click multi-page exports (CSV/JSON)
✔ Zero technical knowledge required for end-users via point-and-click targeting

## Use Cases
- **Lead Generation:** Quickly extract emails, names, and links from directories and social profiles.
- **E-commerce Competitor Analysis:** Scrape product prices and titles across store pages effortlessly.
- **Market Research:** Gather lists and data sets from websites that lack public APIs.

---

## Tech Stack

- **Manifest V3** — modern Chrome extension API
- **Vanilla JavaScript** — zero runtime dependencies
- **chrome.scripting** — extractor injected only when you click (no script running on every site)
- **Chrome Storage API** — results, settings and your last selectors persist between sessions
- **node:test + jsdom** — tests for the extractor and exporters

Permissions are minimal: `activeTab`, `scripting`, `storage`. The extension can only read the tab you
are on, and only when you use it.

---

## Installation (Developer Mode)

```
1. Clone this repo
2. Open Chrome → chrome://extensions
3. Enable "Developer mode" (top right)
4. Click "Load unpacked"
5. Select the lead-gen-chrome-extension folder
```

The extension appears in your toolbar immediately and works on tabs that were already open.

---

## Usage

1. Navigate to any webpage and click the DataHarvest icon
2. Pick a **mode**:
   - **Single field** — a CSS selector (e.g. `.product-title`) and what to read: Text / Links / Images / any attribute
   - **Rows** — an item container (e.g. `.product-card`) plus fields, one per line:
     ```
     title: h2
     price: .price
     url: a @href
     image: img @src
     id: @data-id
     ```
   - **Contacts** — finds emails and phone numbers (mailto:/tel: links and page text), de-duplicated
3. Use **Preview** to highlight the matching elements on the page
4. Click **Extract from Page**, repeat on more pages — results accumulate
5. **Results** tab → export **CSV** or **JSON**, or **Copy** straight into Excel / Google Sheets

CSV files are UTF-8 with BOM (Excel shows Turkish and other characters correctly), the delimiter is
configurable (use `;` for Excel in TR/EU locales) and cells starting with `= + - @` are neutralised.

---

## Example Selectors

| Target | Mode | Selector / Fields |
|--------|------|-------------------|
| All headings | Single | `h2, h3` |
| Product titles | Single | `.product-name` |
| All links | Single (Links) | `a[href]` |
| Image sources | Single (Images) | `img.product-image` |
| Product listing | Rows | container `.product-card` · `title: h2` · `price: .price` · `url: a @href` |
| Table | Rows | container `table tbody tr` · `name: td:nth-child(1)` · `email: td:nth-child(3)` |
| Contact page | Contacts | — |

---

## Settings

| Setting | Default |
|---|---|
| CSV delimiter | `,` (`;` and Tab available) |
| Max items per extraction | 500 |
| Remove duplicate rows | on |
| Add page URL column | on (`source_url`) |

---

## Development

```bash
npm install     # dev tooling only (jsdom for tests)
npm test        # extractor + exporter tests
npm run zip     # dataharvest-<version>.zip for the Chrome Web Store
```

| File | Purpose |
|---|---|
| `manifest.json` | MV3 manifest |
| `popup.html / .css / .js` | UI, storage, export |
| `extractor.js` | Injected into the page: single / rows / contacts extraction, highlighting |
| `exporters.js` | CSV/JSON helpers |
| `background.js` | Defaults on install (never wipes data on update) |

---

## Screenshot

![Preview](screenshots/preview.png)

---

## License

MIT
