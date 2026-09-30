const { test } = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");

const ex = require("../extractor.js");
const exp = require("../exporters.js");

const HTML = `<!doctype html><html><head><title>Shop</title></head><body>
  <div class="card" data-id="1"><h2>Lamp</h2><span class="price">€19,90</span><a href="/p/1">view</a><img src="/i/1.jpg"></div>
  <div class="card" data-id="2"><h2>Desk</h2><span class="price">€120</span><a href="/p/2">view</a></div>
  <div class="card" data-id="3"></div>
  <footer>Contact: sales@shop.com or +90 (212) 555 12 34. Logo: logo@2x.png. Date 2024-05-01.
    <a href="mailto:Info@Shop.com?subject=hi">mail</a> <a href="tel:+902125551234">call</a></footer>
</body></html>`;

const doc = () => new JSDOM(HTML, { url: "https://shop.test/list" }).window.document;

test("single mode reads text, links and attributes", () => {
  const d = doc();
  assert.deepEqual(ex.extractSingle(d, { selector: "h2", extractType: "text" }).map((r) => r.value), ["Lamp", "Desk"]);
  assert.equal(ex.extractSingle(d, { selector: ".card a", extractType: "href" })[0].value, "https://shop.test/p/1");
  assert.deepEqual(ex.extractSingle(d, { selector: ".card", extractType: "@data-id" }).map((r) => r.value), ["1", "2", "3"]);
  assert.equal(ex.extractSingle(d, { selector: "h2", maxItems: 1 }).length, 1);
});

test("rows mode builds records and skips empty containers", () => {
  const rows = ex.extractRows(doc(), {
    container: ".card",
    fields: "title: h2\nprice: .price\nurl: a @href\nimage: img @src\nid: @data-id",
  });
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], { title: "Lamp", price: "€19,90", url: "https://shop.test/p/1", image: "https://shop.test/i/1.jpg", id: "1" });
  assert.equal(rows[1].image, "");
});

test("contacts mode dedupes emails/phones and ignores image names and dates", () => {
  const found = ex.extractContacts(doc());
  const emails = found.filter((f) => f.type === "email").map((f) => f.value.toLowerCase());
  const phones = found.filter((f) => f.type === "phone").map((f) => f.value);
  assert.deepEqual(emails.sort(), ["info@shop.com", "sales@shop.com"]);
  assert.deepEqual(phones, ["+902125551234"]);
});

test("invalid selectors return a clear error instead of throwing", () => {
  const res = ex.run({ action: "extract", mode: "single", selector: "div[" }, doc());
  assert.equal(res.success, false);
  assert.match(res.error, /Invalid CSS selector/);
});

test("highlight counts matches and adds a single style tag", () => {
  const d = doc();
  assert.equal(ex.highlight(d, ".card"), 3);
  ex.highlight(d, "h2");
  assert.equal(d.querySelectorAll("#dataharvest-style").length, 1);
  assert.equal(d.querySelectorAll(".dataharvest-highlight").length, 2);
});

test("parseFields handles attributes and missing names", () => {
  assert.deepEqual(ex.parseFields("url: a @href\n# comment\n.price"), [
    { name: "url", selector: "a", attr: "href" },
    { name: "field_2", selector: ".price", attr: "text" },
  ]);
});

test("CSV export: columns, quoting, formula neutralising, BOM, delimiter", () => {
  const csv = exp.toCSV([{ a: "x", b: 'say "hi"' }, { a: "=1+1", c: "1;2" }], ";");
  assert.ok(csv.startsWith("﻿"));
  const lines = csv.slice(1).split("\r\n");
  assert.equal(lines[0], "a;b;c");
  assert.equal(lines[1], 'x;"say ""hi""";');
  assert.equal(lines[2], "'=1+1;;\"1;2\"");
  assert.equal(exp.normalizeDelimiter("tab"), "\t");
  assert.equal(exp.dedupe([{ a: 1 }, { a: 1 }, { a: 2 }]).length, 2);
});
