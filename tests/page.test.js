import assert from "node:assert/strict";
import { test } from "node:test";
import { localIsoDate, monthYear, parseModels, readForm, renderModelGroup, renderOptions, renderResults, summaryLabel } from "../src/page.js";

const listing = {
  brand: "Toyota",
  model: "RAV4",
  version: "Icon <Hybrid>",
  priceGbp: 21146,
  mileageMiles: 29594,
  registrationDate: "2021-07-07",
  fuelType: "Hybrid",
  transmission: "Automatic",
  dealerName: "RRG Bradford",
  dealerTown: "Bradford",
  dealerPostcode: "BD1 4SF",
  url: "https://www.toyota.co.uk/used-vehicles-in-stock/pdp.toyota-rav4-abc",
  sourceSite: "https://www.toyota.co.uk/used-vehicles-in-stock",
  bestBuyScore: 29829,
};

test("readForm builds criteria from form fields", () => {
  const c = readForm({
    brand: ["Toyota", "Lexus"],
    model: ["Toyota:RAV4"],
    maxPrice: "30,000",
    maxMileage: "",
    minYear: "2021",
    fuel: ["Hybrid"],
    transmission: ["Automatic"],
  });
  assert.deepEqual(c.models, { Toyota: ["RAV4"], Lexus: [] });
  assert.equal(c.maxPrice, 30000);
  assert.equal(c.maxMileage, null);
  assert.equal(c.minYear, 2021);
});

test("readForm requires a brand and numeric limits", () => {
  const empty = { brand: [], model: [], maxPrice: "", maxMileage: "", minYear: "", fuel: [], transmission: [] };
  assert.throws(() => readForm(empty), /at least one brand/);
  assert.throws(() => readForm({ ...empty, brand: ["Toyota"], maxPrice: "cheap" }), /whole number/);
});

test("parseModels rejects malformed values and unchosen brands", () => {
  assert.throws(() => parseModels(["Toyota"], ["RAV4"]), /Brand:Model/);
  assert.throws(() => parseModels(["Toyota"], ["Lexus:NX"]), /not chosen/);
});

test("results link to the listing and source site, and escape text", () => {
  const html = renderResults([listing]);
  assert.match(html, /href="https:\/\/www\.toyota\.co\.uk\/used-vehicles-in-stock\/pdp\.toyota-rav4-abc"/);
  assert.match(html, />www\.toyota\.co\.uk<\/a>/);
  assert.match(html, /Icon &lt;Hybrid&gt;/);
  assert.match(html, /£21,146/);
  assert.match(html, /Jul 2021/);
  assert.match(html, /Best-buy score £29,829/);
});

test("empty results say so", () => {
  assert.match(renderResults([]), /No approved listings match/);
});

test("model group is alphabetical, headed by the brand, with Brand:Model values", () => {
  const html = renderModelGroup("Toyota", ["Yaris", "bZ4X", "RAV4"]);
  assert.match(html, /<div class="group-name">Toyota<\/div>/);
  assert.ok(html.indexOf("Toyota:bZ4X") < html.indexOf("Toyota:RAV4"));
  assert.ok(html.indexOf("Toyota:RAV4") < html.indexOf("Toyota:Yaris"));
  assert.match(html, /data-label="rav4"/);
});

test("options render as escaped checkbox rows", () => {
  const html = renderOptions("brand", ["Toyota", "A&B"]);
  assert.match(html, /<input type="checkbox" name="brand" value="Toyota">/);
  assert.match(html, /value="A&amp;B"/);
});

test("summaryLabel names up to two choices, then counts the rest", () => {
  assert.equal(summaryLabel([], "Any model"), "Any model");
  assert.equal(summaryLabel(["Toyota:RAV4"], "Any model"), "RAV4");
  assert.equal(summaryLabel(["Toyota", "Lexus"], "Choose brands"), "Toyota, Lexus");
  assert.equal(summaryLabel(["Toyota:RAV4", "Lexus:NX", "Lexus:UX"], "Any model"), "RAV4, NX +1 more");
});

test("localIsoDate formats the local calendar date", () => {
  assert.equal(localIsoDate(new Date(2026, 0, 5, 23, 30)), "2026-01-05");
});

test("monthYear reads the calendar date without a time zone shift", () => {
  assert.equal(monthYear("2021-01-01"), "Jan 2021");
});
