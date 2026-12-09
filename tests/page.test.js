import assert from "node:assert/strict";
import { test } from "node:test";
import { monthYear, parseModels, readForm, renderModelBoxes, renderResults } from "../src/page.js";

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
});

test("empty results say so", () => {
  assert.match(renderResults([]), /No approved listings match/);
});

test("model boxes are alphabetical and carry Brand:Model values", () => {
  const html = renderModelBoxes("Toyota", ["Yaris", "bZ4X", "RAV4"]);
  assert.ok(html.indexOf("Toyota:bZ4X") < html.indexOf("Toyota:RAV4"));
  assert.ok(html.indexOf("Toyota:RAV4") < html.indexOf("Toyota:Yaris"));
});

test("monthYear reads the calendar date without a time zone shift", () => {
  assert.equal(monthYear("2021-01-01"), "Jan 2021");
});
