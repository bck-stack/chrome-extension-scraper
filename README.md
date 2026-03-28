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
- **Vanilla JavaScript** — zero dependencies, fast and lightweight
- **Chrome Storage API** — persistent results between sessions
- **Chrome Downloads API** — direct file export

---

## Installation (Developer Mode)

```
1. Clone this repo
2. Open Chrome → chrome://extensions
3. Enable "Developer mode" (top right)
4. Click "Load unpacked"
5. Select the chrome-extension-scraper folder
```

The extension appears in your toolbar immediately.

---

## Usage

1. Navigate to any webpage
2. Click the DataHarvest icon in the toolbar
3. Enter a CSS selector (e.g. `.product-title`, `h2`, `table td:nth-child(2)`)
4. Choose: Text / Links / Images
5. Click **Extract from Page**
6. Switch to **Results** tab → export CSV or JSON

---

## Example Selectors

| Target | Selector |
|--------|----------|
| All headings | `h2, h3` |
| Product titles | `.product-name` |
| Table cells | `table td` |
| All links | `a[href]` |
| Image sources | `img.product-image` |

---

## Screenshot

![Preview](screenshots/preview.png)

---

## License

MIT
