// Search every chosen brand and return the overall top listings.

import * as toyotaEurope from "./toyotaEurope.js";

export const TOP_N = 10;
export const SUPPORTED_BRANDS = Object.keys(toyotaEurope.SITES);

/** Cheapest first; on equal price, lower mileage, then newer registration. */
export function rank(listings) {
  return [...listings].sort(
    (a, b) =>
      a.priceGbp - b.priceGbp ||
      a.mileageMiles - b.mileageMiles ||
      b.registrationDate.localeCompare(a.registrationDate),
  );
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

/** `modelOptions` (brand -> name -> code) must cover every brand for which `criteria` names models. */
export async function search(post, criteria, modelOptions) {
  const unsupported = Object.keys(criteria.models).filter((b) => !SUPPORTED_BRANDS.includes(b));
  if (unsupported.length) throw new Error(`Unsupported brands: ${unsupported.join(", ")}.`);
  const perBrand = await Promise.all(
    Object.entries(criteria.models).map(([brand, models]) =>
      toyotaEurope.search(post, toyotaEurope.SITES[brand], criteria, modelCodes(brand, models, modelOptions), TOP_N),
    ),
  );
  return rank(perBrand.flat()).slice(0, TOP_N);
}
