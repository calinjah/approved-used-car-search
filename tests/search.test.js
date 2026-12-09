import assert from "node:assert/strict";
import { test } from "node:test";
import { makeCriteria, parseOptionalInt } from "../src/criteria.js";
import * as search from "../src/search.js";

const listing = (priceGbp, mileageMiles, registrationDate) => ({ priceGbp, mileageMiles, registrationDate });
const base = { maxPrice: null, maxMileage: null, minYear: null, fuelTypes: [], transmissions: [] };

test("bestBuyScore adds £1,000 per year of age and £800 per 10,000 miles to the price", () => {
  assert.equal(search.bestBuyScore(listing(20000, 0, "2026-12-09"), "2026-12-09"), 20000);
  assert.equal(search.bestBuyScore(listing(20000, 10000, "2026-12-09"), "2026-12-09"), 20800);
  assert.equal(search.bestBuyScore(listing(20000, 0, "2024-12-09"), "2026-12-09"), 22000);
  assert.equal(search.bestBuyScore(listing(20000, 25000, "2021-06-09"), "2026-12-09"), 27500);
});

test("rank: lowest best-buy score first, cheaper price on a tie, and the score is attached", () => {
  const today = "2026-12-09";
  const old = listing(15000, 60000, "2018-12-09"); // 15000 + 8000 + 4800 = 27800
  const newer = listing(20000, 10000, "2024-12-09"); // 20000 + 2000 + 800 = 22800
  const tieDear = listing(22000, 10000, "2026-12-09"); // 22000 + 0 + 800 = 22800
  const ranked = search.rank([old, tieDear, newer], today);
  assert.deepEqual(ranked.map((l) => l.priceGbp), [20000, 22000, 15000]);
  assert.deepEqual(ranked.map((l) => l.bestBuyScore), [22800, 22800, 27800]);
});

test("rank rejects a malformed today", () => {
  assert.throws(() => search.rank([], "09/12/2026"), /YYYY-MM-DD/);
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
  await assert.rejects(
    search.search(async () => assert.fail("no call"), makeCriteria({ ...base, models: { Audi: [] } }), {}, "2026-12-09"),
    /Unsupported/,
  );
});

test("search scores up to 100 approved cars per brand and returns the 10 best buys", async () => {
  const { readFileSync } = await import("node:fs");
  const fixture = JSON.parse(readFileSync(new URL("./fixtures/toyota_results.json", import.meta.url)));
  const limits = [];
  const post = async (url, body) => {
    limits.push(body.offset);
    return { ...fixture, totalResultCount: 3 };
  };
  const results = await search.search(post, makeCriteria({ ...base, models: { Toyota: [] } }), {}, "2026-12-09");
  assert.equal(search.CANDIDATES_PER_BRAND, 100);
  assert.deepEqual(limits, [0]);
  assert.equal(results.length, 2);
  assert.ok(results.every((l) => typeof l.bestBuyScore === "number"));
});

test("modelCodes maps names to codes, empty means any, unknown throws", () => {
  const options = { Toyota: { RAV4: "RA", Yaris: "YA" } };
  assert.deepEqual(search.modelCodes("Toyota", ["Yaris", "RAV4"], options), ["YA", "RA"]);
  assert.deepEqual(search.modelCodes("Lexus", [], options), []);
  assert.throws(() => search.modelCodes("Toyota", ["Supra"], options), /Unknown Toyota models/);
});
