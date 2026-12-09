// What the user is searching for: brands, models and must-haves.

export const FUEL_TYPES = ["Petrol", "Diesel", "Hybrid", "Plug-In Hybrid", "All-Electric"];
export const TRANSMISSIONS = ["Automatic", "Manual"];

/**
 * Validates and returns a search.
 * `models` maps each chosen brand to model names; an empty list means any model.
 * Number fields are positive integers or null (no limit).
 */
export function makeCriteria({ models, maxPrice, maxMileage, minYear, fuelTypes, transmissions }) {
  if (Object.keys(models).length === 0) throw new Error("Choose at least one brand.");
  for (const [name, value] of [["Max price", maxPrice], ["Max mileage", maxMileage], ["Registered from", minYear]]) {
    if (value !== null && !(Number.isInteger(value) && value > 0)) {
      throw new Error(`${name} must be a positive whole number, got ${value}.`);
    }
  }
  const badFuels = fuelTypes.filter((f) => !FUEL_TYPES.includes(f));
  if (badFuels.length) throw new Error(`Unknown fuel types: ${badFuels.join(", ")}.`);
  const badGearboxes = transmissions.filter((t) => !TRANSMISSIONS.includes(t));
  if (badGearboxes.length) throw new Error(`Unknown transmissions: ${badGearboxes.join(", ")}.`);
  return { models, maxPrice, maxMileage, minYear, fuelTypes, transmissions };
}

/** Parses an optional whole-number form field: "" means no limit. Commas are allowed. */
export function parseOptionalInt(label, raw) {
  const text = raw.trim().replaceAll(",", "");
  if (text === "") return null;
  if (!/^\d+$/.test(text)) throw new Error(`${label} must be a whole number, got "${raw}".`);
  return Number(text);
}
