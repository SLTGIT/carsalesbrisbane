import type { DealerVehicle } from "@/types/inventory";
import { parseInventorySearchParams, priceNum, sortDealerVehicles, inventoryListingHref } from "./query";
import { slugifyInventoryPart } from "./slug";
import { vehicleHasPhoto } from "./photos";

/*
  Similar in-stock cars for a car that is no longer listed.

  People reach sold cars from old Facebook posts, ads and shared links. Showing
  them the newest arrivals loses them; showing cars like the one they wanted
  keeps them. Ranking: same model → same make → same body type → similar price
  (±$5,000). Only cars with photos.
*/

const PRICE_WINDOW = 5000;
const MAX_RESULTS = 6;
const MIN_RESULTS = 3;

/** Multi-word makes, so `land-rover-defender` splits as Land Rover + Defender even when none is in stock. */
const MULTI_WORD_MAKES = [
  "mercedes-benz",
  "land-rover",
  "alfa-romeo",
  "aston-martin",
  "rolls-royce",
  "great-wall",
  "harley-davidson",
  "range-rover",
];

/**
 * Body type for popular models, used when the sold model has no twin in stock
 * (the body is not in the URL). A sold Navara with no Nissan in stock still
 * gets other utes.
 */
const MODEL_BODY_HINTS: Record<string, string> = {
  hilux: "Utility",
  ranger: "Utility",
  navara: "Utility",
  triton: "Utility",
  "d-max": "Utility",
  dmax: "Utility",
  "bt-50": "Utility",
  amarok: "Utility",
  colorado: "Utility",
  rodeo: "Utility",
  gladiator: "Utility",
  musso: "Utility",
  landcruiser: "Wagon",
  "landcruiser-prado": "Wagon",
  prado: "Wagon",
  pajero: "Wagon",
  "pajero-sport": "Wagon",
  patrol: "Wagon",
  pathfinder: "Wagon",
  everest: "Wagon",
  fortuner: "Wagon",
  "mu-x": "Wagon",
  territory: "Wagon",
  outlander: "Wagon",
  rav4: "Wagon",
  "cx-5": "Wagon",
  "x-trail": "Wagon",
  tucson: "Wagon",
  sportage: "Wagon",
  "santa-fe": "Wagon",
  kluger: "Wagon",
  defender: "Wagon",
  discovery: "Wagon",
  "range-rover": "Wagon",
};

/**
 * The feed names the same shape several ways ("Utility", "Dual Cab",
 * "Cab Chassis"…); compare body types by group so a sold ute finds all utes.
 */
function bodyGroup(body: string | null | undefined): string {
  const b = (body ?? "").trim().toLowerCase();
  if (!b) return "";
  if (/\bute\b|utility|cab\b|cab chassis|pick ?up/.test(b)) return "ute";
  if (/wagon|suv/.test(b)) return "wagon";
  return b;
}

/** What we know about the car that left. Any field may be unknown. */
export type SoldCarReference = {
  year: number | null;
  makeSlug: string;
  modelSlug: string;
  /** Display names; title-cased from the URL when the car is not in stock. */
  makeName: string;
  modelName: string;
  bodyType: string | null;
  price: number | null;
};

export type SoldCarSimilar = {
  vehicles: DealerVehicle[];
  /** False when nothing matched and `vehicles` are just the latest arrivals. */
  matched: boolean;
  /** SRP for "See all similar cars". */
  seeAllHref: string;
};

function titleCaseSlug(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function makeSlugOf(v: DealerVehicle): string {
  return slugifyInventoryPart(v.Make ?? "");
}

function modelSlugOf(v: DealerVehicle): string {
  return slugifyInventoryPart(v.Model ?? "");
}

/** URL model vs feed model: exact, or one is the other plus extra words. */
function modelMatches(v: DealerVehicle, modelSlug: string): boolean {
  const m = modelSlugOf(v);
  if (!m || !modelSlug) return false;
  return m === modelSlug || modelSlug.startsWith(`${m}-`) || m.startsWith(`${modelSlug}-`);
}

function mostCommon(values: string[]): string | null {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: string | null = null;
  let n = 0;
  for (const [v, c] of counts) if (c > n) [best, n] = [v, c];
  return best;
}

function median(nums: number[]): number | null {
  const s = nums.filter((n) => n > 0).sort((a, b) => a - b);
  if (!s.length) return null;
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

/**
 * Read year, make and model from a vehicle URL slug:
 * `{condition}-[{colour}-]{year}-{make}-{model}-{stock}`,
 * e.g. `used-white-2018-toyota-hilux-00100001`.
 * Body type and price are not in the URL; they are taken from the same model
 * in stock when there is one. Returns null when the slug has no year.
 */
export function soldCarReferenceFromSlug(
  slug: string,
  stock: DealerVehicle[],
): SoldCarReference | null {
  const tokens = slug.trim().toLowerCase().split("-").filter(Boolean);
  const yearAt = tokens.findIndex((t, i) => i > 0 && /^(19|20)\d{2}$/.test(t));
  if (yearAt < 0) return null;

  let rest = tokens.slice(yearAt + 1);
  // Drop the stock segment: `00100001`, or `id-12345` when the car had no SKU.
  rest = rest.length >= 3 && rest[rest.length - 2] === "id" ? rest.slice(0, -2) : rest.slice(0, -1);
  if (!rest.length) return null;

  const joined = rest.join("-");
  const knownMakes = [
    ...new Set([...stock.map(makeSlugOf).filter(Boolean), ...MULTI_WORD_MAKES]),
  ].sort((a, b) => b.length - a.length);
  const makeSlug =
    knownMakes.find((m) => joined === m || joined.startsWith(`${m}-`)) ?? rest[0];
  const modelSlug = joined.slice(makeSlug.length).replace(/^-/, "");

  const sameMake = stock.filter((v) => makeSlugOf(v) === makeSlug);
  const exactModel = sameMake.filter((v) => modelSlugOf(v) === modelSlug);
  const sameModel = exactModel.length
    ? exactModel
    : sameMake.filter((v) => modelMatches(v, modelSlug));

  return {
    year: parseInt(tokens[yearAt], 10),
    makeSlug,
    modelSlug,
    makeName: sameMake[0]?.Make?.trim() || titleCaseSlug(makeSlug),
    modelName: sameModel[0]?.Model?.trim() || titleCaseSlug(modelSlug),
    bodyType:
      mostCommon(sameModel.map((v) => (v.BodyType ?? "").trim())) ??
      MODEL_BODY_HINTS[modelSlug] ??
      MODEL_BODY_HINTS[modelSlug.split("-")[0]] ??
      null,
    price: median(sameModel.map(priceNum)),
  };
}

/** Reference from a full vehicle record (e.g. the sold-car archive). */
export function soldCarReferenceFromVehicle(v: DealerVehicle): SoldCarReference {
  const price = priceNum(v);
  return {
    year: Number.isFinite(v.ManufactureYear) ? v.ManufactureYear : null,
    makeSlug: makeSlugOf(v),
    modelSlug: modelSlugOf(v),
    makeName: v.Make?.trim() ?? "",
    modelName: v.Model?.trim() ?? "",
    bodyType: v.BodyType?.trim() || null,
    price: price > 0 ? price : null,
  };
}

/**
 * 3–6 in-stock cars like the reference, with photos only, plus the SRP that
 * lists all of them. Falls back to the latest arrivals when nothing matches.
 */
export function findSimilarForSoldCar(
  ref: SoldCarReference | null,
  stock: DealerVehicle[],
  excludeItemId?: number,
): SoldCarSimilar {
  const pool = stock.filter(
    (v) => vehicleHasPhoto(v) && v.ItemID !== excludeItemId,
  );
  const latest = () => sortDealerVehicles(pool, "new-arrival");

  if (!ref) {
    return { vehicles: latest().slice(0, MIN_RESULTS), matched: false, seeAllHref: "/search" };
  }

  // Inside a tier: closest year, then closest price.
  const closeness = (a: DealerVehicle, b: DealerVehicle) => {
    const yd = (v: DealerVehicle) => (ref.year ? Math.abs(v.ManufactureYear - ref.year) : 0);
    const pd = (v: DealerVehicle) => (ref.price ? Math.abs(priceNum(v) - ref.price) : 0);
    return yd(a) - yd(b) || pd(a) - pd(b);
  };

  const sameMake = (v: DealerVehicle) => makeSlugOf(v) === ref.makeSlug;
  const tiers: ((v: DealerVehicle) => boolean)[] = [
    // Exact model before close variants (Landcruiser before Landcruiser Prado).
    (v) => sameMake(v) && modelSlugOf(v) === ref.modelSlug,
    (v) => sameMake(v) && modelMatches(v, ref.modelSlug),
    sameMake,
  ];
  const group = bodyGroup(ref.bodyType);
  if (group) tiers.push((v) => bodyGroup(v.BodyType) === group);
  if (ref.price) {
    const p = ref.price;
    tiers.push((v) => {
      const n = priceNum(v);
      return n > 0 && Math.abs(n - p) <= PRICE_WINDOW;
    });
  }

  const picked: DealerVehicle[] = [];
  const tierHits: DealerVehicle[][] = [];
  for (const test of tiers) {
    const hits = pool.filter(test);
    tierHits.push(hits);
    for (const v of [...hits].sort(closeness)) {
      if (picked.length >= MAX_RESULTS) break;
      if (!picked.includes(v)) picked.push(v);
    }
  }

  const matched = picked.length > 0;
  if (picked.length < MIN_RESULTS) {
    for (const v of latest()) {
      if (picked.length >= MIN_RESULTS) break;
      if (!picked.includes(v)) picked.push(v);
    }
  }

  return {
    vehicles: picked,
    matched,
    seeAllHref: seeAllHref(ref, stock, tierHits, Boolean(group)),
  };
}

/** Narrowest search page that has stock: make+model → make → body → price → all. */
function seeAllHref(
  ref: SoldCarReference,
  stock: DealerVehicle[],
  [exactModel = [], closeModel = [], make = [], body = []]: DealerVehicle[][],
  hasBodyTier: boolean,
): string {
  const base = parseInventorySearchParams({});
  const modelCar = exactModel[0] ?? closeModel[0];
  if (modelCar) {
    return inventoryListingHref(
      {
        ...base,
        make: modelCar.Make.trim().toLowerCase(),
        model: modelCar.Model.trim().toLowerCase(),
      },
      stock,
    );
  }
  if (make[0]) {
    return inventoryListingHref({ ...base, make: make[0].Make.trim().toLowerCase() }, stock);
  }
  // Body tier is only present when the body is known. Use every feed spelling
  // in that group ("Utility", "Dual Cab"…) so the page lists all of them.
  const bodyValues = hasBodyTier
    ? [...new Set(body.map((v) => v.BodyType.trim()).filter(Boolean))]
    : [];
  if (bodyValues.length) {
    return inventoryListingHref({ ...base, bodyType: bodyValues }, stock);
  }
  if (ref.price) {
    return inventoryListingHref(
      {
        ...base,
        minPrice: Math.max(0, ref.price - PRICE_WINDOW),
        maxPrice: ref.price + PRICE_WINDOW,
      },
      stock,
    );
  }
  return "/search";
}
