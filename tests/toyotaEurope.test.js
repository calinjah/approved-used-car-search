import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { makeCriteria } from "../src/criteria.js";
import * as te from "../src/toyotaEurope.js";

const loadResults = () => JSON.parse(readFileSync(new URL("./fixtures/toyota_results.json", import.meta.url)));
const criteria = (overrides = {}) =>
  makeCriteria({ models: { Toyota: [] }, maxPrice: null, maxMileage: null, minYear: null, fuelTypes: [], transmissions: [], ...overrides });

const apiPage = (modelCodes, results) => ({
  totalResultCount: results.length,
  results,
  aggregations: { usedCarModel: modelCodes.map((c) => ({ valueId: c, resultCount: 1 })) },
});

function resultForModel(name) {
  const r = loadResults().results[0];
  r.product.model.description = name;
  return r;
}

// Regression: model options used to be scraped from the brand's stock page, which the
// site's cache sometimes serves without them. They must come from the listings API only.
test("model options name each of the brand's model codes from the listings API", async () => {
  const calls = [];
  const post = async (url, body) => {
    calls.push(body);
    const model = body.filters.find((f) => f.filterId === "usedCarModel");
    if (!model) return apiPage(["RA", "YA", "4045"], []); // 4045 is another make's model
    const names = { RA: "RAV4", YA: "Yaris" };
    const code = model.valueIds[0];
    return apiPage([], code in names ? [resultForModel(names[code])] : []);
  };
  assert.deepEqual(await te.fetchModelOptions(post, te.TOYOTA), { RAV4: "RA", Yaris: "YA" });
  assert.equal(calls[0].resultCount, 0);
  assert.deepEqual(calls[0].filters, [{ filterId: "usedCarBrand", valueIds: ["38"] }]);
});

test("buildRequest maps every must-have to an API filter", () => {
  const body = te.buildRequest(
    te.TOYOTA,
    criteria({ maxPrice: 25000, maxMileage: 30000, minYear: 2021, fuelTypes: ["Hybrid", "Plug-In Hybrid"], transmissions: ["Automatic"] }),
    ["RA"],
    50,
  );
  assert.deepEqual(body.filters, [
    { filterId: "usedCarBrand", valueIds: ["38"] },
    { filterId: "usedCarModel", valueIds: ["RA"] },
    { filterId: "cash", min: null, max: 25000 },
    { filterId: "usedCarMileage", min: null, max: 30000 },
    { filterId: "usedCarYear", min: 2021, max: null },
    { filterId: "usedCarFuelType", valueIds: ["5", "6"] },
    { filterId: "usedCarTransmission", valueIds: ["AT"] },
  ]);
  assert.equal(body.offset, 50);
  assert.equal(body.distributorCode, "94081");
  assert.equal(body.sortOrder, "cashAsc");
});

test("buildRequest with any model and no must-haves only filters brand", () => {
  const body = te.buildRequest(te.LEXUS, criteria({ models: { Lexus: [] } }), [], 0);
  assert.deepEqual(body.filters, [{ filterId: "usedCarBrand", valueIds: ["22"] }]);
  assert.equal(body.distributorCode, "9408L");
});

test("parseListing reads an API result", () => {
  const l = te.parseListing(te.TOYOTA, loadResults().results[0]);
  assert.equal(l.brand, "Toyota");
  assert.equal(l.model, "Land Cruiser");
  assert.equal(l.priceGbp, 82990);
  assert.equal(l.mileageMiles, 10);
  assert.equal(l.registrationDate, "2026-09-28");
  assert.equal(l.fuelType, "Hybrid");
  assert.equal(l.transmission, "Automatic");
  assert.equal(l.dealerName, "Listers Toyota (Cheltenham)");
  assert.equal(l.dealerPostcode, "GL51 9DT");
  assert.equal(l.sourceSite, "https://www.toyota.co.uk/used-vehicles-in-stock");
});

test("listing URL matches the site's canonical listing page", () => {
  assert.equal(
    te.parseListing(te.TOYOTA, loadResults().results[0]).url,
    "https://www.toyota.co.uk/used-vehicles-in-stock/pdp.toyota-land-cruiser-2026-5d-suv-lwb-automatic-hybrid-d9d4d22f-96d6-447b-95f6-cddf3b71781d",
  );
});

test("parseListing rejects mileage not in miles", () => {
  const r = loadResults().results[0];
  r.mileage.unit.description = "km";
  assert.throws(() => te.parseListing(te.TOYOTA, r), /expected miles/);
});

test("approved check uses the brand's programme code", () => {
  const [approved, , notApproved] = loadResults().results;
  assert.equal(te.isApproved(te.TOYOTA, approved), true);
  assert.equal(te.isApproved(te.TOYOTA, notApproved), false);
});

test("search drops non-approved cars and pages until stock runs out", async () => {
  const offsets = [];
  const post = async (url, body) => {
    offsets.push(body.offset);
    return { ...loadResults(), totalResultCount: 6 };
  };
  const listings = await te.search(post, te.TOYOTA, criteria(), [], 10);
  assert.equal(listings.length, 4);
  assert.deepEqual(offsets, [0, 3]);
});

test("search stops once the limit is reached", async () => {
  let calls = 0;
  const post = async () => (calls++, loadResults());
  const listings = await te.search(post, te.TOYOTA, criteria(), [], 1);
  assert.equal(listings.length, 1);
  assert.equal(calls, 1);
});
