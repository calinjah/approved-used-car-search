// Search every chosen brand and return the overall top listings.

import * as toyotaEurope from "./toyotaEurope.js";

export const TOP_N = 10;
export const CANDIDATES_PER_BRAND = 100;
export const SUPPORTED_BRANDS = Object.keys(toyotaEurope.SITES);

const POUNDS_PER_YEAR_OF_AGE = 1000;
const POUNDS_PER_10K_MILES = 800;

function parseIsoDate(text) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) throw new Error(`Expected a YYYY-MM-DD date, got "${text}".`);
  return match.slice(1).map(Number);
}

/** Whole months from `from` to `to`, both "YYYY-MM-DD". */
function monthsBetween(from, to) {
  const [y1, m1, d1] = parseIsoDate(from);
  const [y2, m2, d2] = parseIsoDate(to);
  return (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
}

/** Best-buy score in £: price + £1,000 per year of age + £800 per 10,000 miles. Lower is better. */
export function bestBuyScore(listing, today) {
  const ageYears = monthsBetween(listing.registrationDate, today) / 12;
  return Math.round(
    listing.priceGbp + ageYears * POUNDS_PER_YEAR_OF_AGE + (listing.mileageMiles / 10000) * POUNDS_PER_10K_MILES,
  );
}

/** Lowest best-buy score first; on a tie, the cheaper car. Each listing gets its `bestBuyScore`. */
export function rank(listings, today) {
  parseIsoDate(today);
  return listings
    .map((l) => ({ ...l, bestBuyScore: bestBuyScore(l, today) }))
    .sort((a, b) => a.bestBuyScore - b.bestBuyScore || a.priceGbp - b.priceGbp);
}

/** Model name -> code for one brand. */
export function fetchModelOptions(post, brand) {
  return toyotaEurope.fetchModelOptions(post, toyotaEurope.SITES[brand]);
}

/** Codes for the chosen model names of `brand`; an empty list means any model. */
export function modelCodes(brand, models, modelOptions) {
  if (models.length === 0) return [];
  const options = modelOptions[brand];
  const unknown = models.filter((m) => !(m in options));
  if (unknown.length) throw new Error(`Unknown ${brand} models: ${unknown.join(", ")}.`);
  return models.map((m) => options[m]);
}

/**
 * The 10 best buys among up to 100 matching approved cars per brand (the cheapest 100).
 * `modelOptions` (brand -> name -> code) must cover every brand for which `criteria` names models.
 * `today` is the local date as "YYYY-MM-DD".
 */
export async function search(post, criteria, modelOptions, today) {
  const unsupported = Object.keys(criteria.models).filter((b) => !SUPPORTED_BRANDS.includes(b));
  if (unsupported.length) throw new Error(`Unsupported brands: ${unsupported.join(", ")}.`);
  const perBrand = await Promise.all(
    Object.entries(criteria.models).map(([brand, models]) =>
      toyotaEurope.search(post, toyotaEurope.SITES[brand], criteria, modelCodes(brand, models, modelOptions), CANDIDATES_PER_BRAND),
    ),
  );
  return rank(perBrand.flat(), today).slice(0, TOP_N);
}
