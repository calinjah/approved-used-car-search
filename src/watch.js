// Watched searches. A watch is a GitHub issue whose body holds the search's form values as JSON.
// A daily job (scripts/watch.js) reruns each one and comments with cars it hasn't reported before.
// Pure functions only: the page builds the issue link, the job parses issues and writes comments.

import { monthYear, readForm } from "./page.js";

const WATCH_MARKER = "<!-- car-watch -->";
const SEEN = /<!-- seen: ([^>]*) -->/g;
const gbp = (n) => `£${n.toLocaleString("en-GB")}`;
const miles = (n) => n.toLocaleString("en-GB");

/** One line describing a search, from its form values. */
export function describeSearch(values) {
  const cars = values.brand
    .map((brand) => {
      const models = values.model.filter((m) => m.startsWith(`${brand}:`)).map((m) => m.slice(brand.length + 1));
      return models.length ? models.map((m) => `${brand} ${m}`).join(", ") : brand;
    })
    .join(", ");
  const parts = [values.model.length ? cars : `${cars} · any model`];
  const criteria = readForm(values);
  if (criteria.maxPrice !== null) parts.push(`up to ${gbp(criteria.maxPrice)}`);
  if (criteria.maxMileage !== null) parts.push(`up to ${miles(criteria.maxMileage)} miles`);
  if (criteria.minYear !== null) parts.push(`from ${criteria.minYear}`);
  if (values.fuel.length) parts.push(values.fuel.join(", "));
  if (values.transmission.length) parts.push(values.transmission.join(", "));
  return parts.join(" · ");
}

export function watchIssueBody(values) {
  return [
    "I'm watching this approved used car search. Once a day, new matching cars in the top 10 best buys are posted here as a comment.",
    "",
    "Close this issue to stop watching.",
    "",
    WATCH_MARKER,
    "```json",
    JSON.stringify(values),
    "```",
  ].join("\n");
}

/** Link that opens a new GitHub issue for watching the search. Validates the search first. */
export function watchIssueUrl(repo, values) {
  const params = new URLSearchParams({ title: `Watch: ${describeSearch(values)}`, body: watchIssueBody(values) });
  return `https://github.com/${repo}/issues/new?${params}`;
}

export const isWatchIssue = (body) => typeof body === "string" && body.includes(WATCH_MARKER);

/** The form values held in a watch issue's body. Throws if it isn't a valid watch. */
export function parseWatchBody(body) {
  if (!isWatchIssue(body)) throw new Error("This issue is not a watch.");
  const match = /```json\n([\s\S]*?)\n```/.exec(body.slice(body.indexOf(WATCH_MARKER)));
  if (!match) throw new Error("The watch has no search JSON.");
  const values = JSON.parse(match[1]);
  readForm(values); // validates
  return values;
}

/** URLs of every car already reported in the issue's comments. */
export function seenUrls(commentBodies) {
  const seen = new Set();
  for (const body of commentBodies) for (const match of body.matchAll(SEEN)) match[1].split(" ").filter(Boolean).forEach((u) => seen.add(u));
  return seen;
}

export const newListings = (listings, seen) => listings.filter((l) => !seen.has(l.url));

/** Comment for new cars. It records every top-10 URL, so cars that drop out and return aren't repeated. */
export function renderWatchComment(fresh, top) {
  const lines = fresh.map(
    (l) =>
      `- [${l.brand} ${l.model} ${l.version}](${l.url}): ${gbp(l.priceGbp)}, ${miles(l.mileageMiles)} miles, ` +
      `${monthYear(l.registrationDate)}, ${l.fuelType}, ${l.transmission}, best-buy score ${gbp(l.bestBuyScore)}. ` +
      `${l.dealerName}, ${l.dealerTown}`,
  );
  return [
    `**${fresh.length} new car${fresh.length === 1 ? "" : "s"}** in the top 10 best buys for this search:`,
    "",
    ...lines,
    "",
    `<!-- seen: ${top.map((l) => l.url).join(" ")} -->`,
  ].join("\n");
}
