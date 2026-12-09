import assert from "node:assert/strict";
import { test } from "node:test";
import * as watch from "../src/watch.js";

const values = {
  brand: ["Toyota", "Lexus"],
  model: ["Toyota:RAV4", "Lexus:NX"],
  maxPrice: "30000",
  maxMileage: "40000",
  minYear: "2021",
  fuel: ["Hybrid"],
  transmission: ["Automatic"],
};

const listing = (id, price) => ({
  brand: "Toyota",
  model: "RAV4",
  version: "Icon",
  priceGbp: price,
  mileageMiles: 20000,
  registrationDate: "2022-03-01",
  fuelType: "Hybrid",
  transmission: "Automatic",
  dealerName: "Dealer",
  dealerTown: "Town",
  dealerPostcode: "AB1 2CD",
  url: `https://www.toyota.co.uk/used-vehicles-in-stock/pdp.toyota-rav4-${id}`,
  sourceSite: "https://www.toyota.co.uk/used-vehicles-in-stock",
  bestBuyScore: price + 4000,
});

test("describeSearch summarises every choice", () => {
  assert.equal(
    watch.describeSearch(values),
    "Toyota RAV4, Lexus NX · up to £30,000 · up to 40,000 miles · from 2021 · Hybrid · Automatic",
  );
  assert.equal(
    watch.describeSearch({ ...values, model: [], maxPrice: "", maxMileage: "", minYear: "", fuel: [], transmission: [] }),
    "Toyota, Lexus · any model",
  );
});

test("the issue link carries the search, and the body round-trips through parseWatchBody", () => {
  const url = new URL(watch.watchIssueUrl("calinjah/approved-used-car-search", values));
  assert.equal(url.origin + url.pathname, "https://github.com/calinjah/approved-used-car-search/issues/new");
  assert.match(url.searchParams.get("title"), /^Watch: Toyota RAV4, Lexus NX/);
  assert.deepEqual(watch.parseWatchBody(url.searchParams.get("body")), values);
});

test("parseWatchBody rejects a body without the watch marker or with a bad search", () => {
  assert.throws(() => watch.parseWatchBody("just a normal issue"), /not a watch/);
  const body = watch.watchIssueBody({ ...values, maxPrice: "cheap" });
  assert.throws(() => watch.parseWatchBody(body), /whole number/);
});

test("isWatchIssue spots the marker", () => {
  assert.equal(watch.isWatchIssue(watch.watchIssueBody(values)), true);
  assert.equal(watch.isWatchIssue("hello"), false);
  assert.equal(watch.isWatchIssue(null), false);
});

test("seen URLs are read back from earlier comments, and only unseen cars are new", () => {
  const first = watch.renderWatchComment([listing("a", 20000), listing("b", 21000)], [listing("a", 20000), listing("b", 21000)]);
  const seen = watch.seenUrls(["unrelated comment", first]);
  assert.deepEqual([...seen].sort(), [listing("a", 0).url, listing("b", 0).url]);
  const fresh = watch.newListings([listing("a", 20000), listing("c", 19000)], seen);
  assert.deepEqual(fresh.map((l) => l.url), [listing("c", 0).url]);
});

test("the comment lists each new car with price, score and link", () => {
  const comment = watch.renderWatchComment([listing("a", 20000)], [listing("a", 20000), listing("b", 21000)]);
  assert.match(comment, /1 new car/);
  assert.match(comment, /\[Toyota RAV4 Icon\]\(https:\/\/www\.toyota\.co\.uk\/used-vehicles-in-stock\/pdp\.toyota-rav4-a\)/);
  assert.match(comment, /£20,000/);
  assert.match(comment, /best-buy score £24,000/);
  assert.match(comment, /<!-- seen: \S+toyota-rav4-a \S+toyota-rav4-b -->/);
});
