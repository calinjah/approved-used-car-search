import assert from "node:assert/strict";
import { test } from "node:test";
import { makeCriteria, parseOptionalInt } from "../src/criteria.js";
import * as search from "../src/search.js";

const listing = (priceGbp, mileageMiles, registrationDate) => ({ priceGbp, mileageMiles, registrationDate });
const base = { maxPrice: null, maxMileage: null, minYear: null, fuelTypes: [], transmissions: [] };

test("rank: cheapest, then lowest mileage, then newest", () => {
  const a = listing(15000, 20000, "2021-01-01");
  const b = listing(14000, 40000, "2020-01-01");
  const c = listing(15000, 10000, "2020-01-01");
  const d = listing(15000, 10000, "2022-01-01");
  assert.deepEqual(search.rank([a, b, c, d]), [b, d, c, a]);
});

test("criteria require a brand", () => {
  assert.throws(() => makeCriteria({ ...base, models: {} }), /at least one brand/);
});

test("criteria reject unknown fuel", () => {
  assert.throws(() => makeCriteria({ ...base, models: { Toyota: [] }, fuelTypes: ["Steam"] }), /Unknown fuel/);
});

test("criteria reject non-positive numbers", () => {
  assert.throws(() => makeCriteria({ ...base, models: { Toyota: [] }, maxPrice: 0 }), /positive/);
});

test("parseOptionalInt: blank is no limit, commas allowed, words rejected", () => {
  assert.equal(parseOptionalInt("Max price", "  "), null);
  assert.equal(parseOptionalInt("Max price", "30,000"), 30000);
  assert.throws(() => parseOptionalInt("Max price", "cheap"), /whole number/);
});

test("search rejects an unsupported brand", async () => {
  await assert.rejects(search.search(async () => assert.fail("no call"), makeCriteria({ ...base, models: { Audi: [] } }), {}), /Unsupported/);
});

test("modelCodes maps names to codes, empty means any, unknown throws", () => {
  const options = { Toyota: { RAV4: "RA", Yaris: "YA" } };
  assert.deepEqual(search.modelCodes("Toyota", ["Yaris", "RAV4"], options), ["YA", "RA"]);
  assert.deepEqual(search.modelCodes("Lexus", [], options), []);
  assert.throws(() => search.modelCodes("Toyota", ["Supra"], options), /Unknown Toyota models/);
});
