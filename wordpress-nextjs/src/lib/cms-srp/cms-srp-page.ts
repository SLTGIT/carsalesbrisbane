import type { InventoryFilterState } from "@/types/inventory";
import { unstable_cache } from "next/cache";
import { stripHtml } from "@/lib/json-ld";
import { parseInventorySearchParams } from "@/lib/inventory/query";

/**
 * Filters as WordPress sends them. Each facet may be a single value, a
 * comma-separated list or an array (multi-select), and maps to the same
 * `/search` query parameter.
 */
type CmsSrpFacetValue = string | string[] | null;

export type CmsSrpApiFilters = {
  make?: string;
  body_type?: CmsSrpFacetValue;
  fuel_type?: CmsSrpFacetValue;
  transmission?: CmsSrpFacetValue;
  /** 4WD / RWD / FWD (feed `DriveType`), same as `driveType=` on `/search`. */
  drive_type?: CmsSrpFacetValue;
  price_range?: string;
};

/** One question + answer from the SRP page's FAQ repeater (answer may be HTML). */
export type CmsSrpFaq = { question: string; answer: string };

/** Optional SEO fields from CMS (document title / meta description). */
export type CmsSrpMeta = {
  title?: string;
  description?: string;
};

export type CmsSrpPagePayload = {
  id: number;
  page_slug: string;
  hero_heading: string;
  hero_description: string;
  /** When present, drives `<title>` / meta description and JSON-LD page name; hero copy stays on `hero_*`. */
  meta?: CmsSrpMeta | null;
  filters: CmsSrpApiFilters;
  /** "SEO Content" WYSIWYG (HTML), shown below the car listing. */
  seo_content?: string | null;
  /** FAQ repeater, shown below the SEO content and as FAQPage JSON-LD. */
  faqs?: CmsSrpFaq[];
};

function wordpressJsonBase(): string | null {
  const raw =
    process.env.WORDPRESS_API_URL?.trim() ||
    process.env.NEXT_PUBLIC_WORDPRESS_API_URL?.trim();
  if (!raw) return null;
  return raw.replace(/\/$/, "");
}

function facetCsvToParam(s: CmsSrpFacetValue | undefined): string {
  const parts = Array.isArray(s) ? s.map(String) : String(s ?? "").split(",");
  return parts
    .map((x) => x.trim())
    .filter(Boolean)
    .join(",");
}

/** Parse values like `10000-25000`, `10000 - 30000`, or a single amount as max price. */
export function parseSrpApiPriceRange(
  raw: string | undefined | null,
): { minPrice: number | null; maxPrice: number | null } {
  const s = (raw ?? "").trim();
  if (!s) return { minPrice: null, maxPrice: null };
  const dash = s.match(/(\d+)\s*[-–—]\s*(\d+)/);
  if (dash) {
    const a = parseInt(dash[1], 10);
    const b = parseInt(dash[2], 10);
    if (Number.isFinite(a) && Number.isFinite(b)) {
      return {
        minPrice: Math.min(a, b),
        maxPrice: Math.max(a, b),
      };
    }
  }
  const one = s.match(/\d{3,}/);
  if (one) {
    const n = parseInt(one[0], 10);
    if (Number.isFinite(n)) return { minPrice: null, maxPrice: n };
  }
  return { minPrice: null, maxPrice: null };
}

/**
 * Build {@link InventoryFilterState} from the CMS SRP `filters` object (same semantics as `/search` query params).
 */
export function inventoryFiltersFromCmsSrpApi(
  api: CmsSrpApiFilters,
): InventoryFilterState {
  const raw: Record<string, string> = {};
  const make = api.make?.trim();
  if (make) raw.make = make;
  const bodyType = facetCsvToParam(api.body_type);
  if (bodyType) raw.bodyType = bodyType;
  const fuelType = facetCsvToParam(api.fuel_type);
  if (fuelType) raw.fuelType = fuelType;
  const transmission = facetCsvToParam(api.transmission);
  if (transmission) raw.transmission = transmission;
  const driveType = facetCsvToParam(api.drive_type);
  if (driveType) raw.driveType = driveType;
  const { minPrice, maxPrice } = parseSrpApiPriceRange(api.price_range);
  if (minPrice !== null) raw.minPrice = String(minPrice);
  if (maxPrice !== null) raw.maxPrice = String(maxPrice);
  return parseInventorySearchParams(raw);
}

/**
 * Dimensions implied by the CMS SRP when the URL has no query string (mirrors `/search/{make}` path augment).
 */
export function cmsSrpPathAugmentFromFilters(
  f: InventoryFilterState,
): Partial<InventoryFilterState> {
  const p: Partial<InventoryFilterState> = {};
  if (f.make.trim()) p.make = f.make;
  if (f.model.trim()) p.model = f.model;
  if (f.bodyType.length) p.bodyType = [...f.bodyType];
  if (f.fuelType.length) p.fuelType = [...f.fuelType];
  if (f.bodyColour.length) p.bodyColour = [...f.bodyColour];
  if (f.driveType.length) p.driveType = [...f.driveType];
  if (f.transmission.length) p.transmission = [...f.transmission];
  if (f.type.length) p.type = [...f.type];
  if (f.minPrice !== null || f.maxPrice !== null) {
    p.minPrice = f.minPrice;
    p.maxPrice = f.maxPrice;
  }
  if (f.minYear !== null || f.maxYear !== null) {
    p.minYear = f.minYear;
    p.maxYear = f.maxYear;
  }
  if (f.condition.trim()) p.condition = f.condition;
  return p;
}

function parseCmsSrpPagePayload(data: unknown): CmsSrpPagePayload | null {
  if (!data || typeof data !== "object") return null;
  const o = data as Record<string, unknown>;
  if (!Number.isFinite(Number(o.id))) return null;
  if (typeof o.page_slug !== "string") return null;
  if (typeof o.hero_heading !== "string") return null;
  if (typeof o.hero_description !== "string") return null;
  if (o.filters == null || typeof o.filters !== "object") return null;
  let meta: CmsSrpMeta | null = null;
  if (o.meta != null && typeof o.meta === "object") {
    const m = o.meta as Record<string, unknown>;
    const title = typeof m.title === "string" ? m.title : undefined;
    const description =
      typeof m.description === "string" ? m.description : undefined;
    if (title != null || description != null) {
      meta = { title, description };
    }
  }
  return {
    id: Number(o.id),
    page_slug: o.page_slug,
    hero_heading: o.hero_heading,
    hero_description: o.hero_description,
    meta,
    filters: o.filters as CmsSrpApiFilters,
    seo_content: typeof o.seo_content === "string" ? o.seo_content : null,
    faqs: parseCmsSrpFaqs(o.faqs),
  };
}

/**
 * FAQ repeater rows: `[{ question, answer }]` (also accepts a JSON string).
 * Rows missing a question or answer are dropped. The answer keeps its HTML.
 */
function parseCmsSrpFaqs(raw: unknown): CmsSrpFaq[] {
  let rows = raw;
  if (typeof rows === "string") {
    try {
      rows = JSON.parse(rows);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(rows)) return [];
  const out: CmsSrpFaq[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const question = typeof r.question === "string" ? r.question.trim() : "";
    const answer = typeof r.answer === "string" ? r.answer.trim() : "";
    if (question && stripHtml(answer).trim()) out.push({ question, answer });
  }
  return out;
}

export type CmsSrpResolvedSeo = {
  documentTitle: string;
  documentDescription: string;
  /** When CMS sent `meta`, use these for JSON-LD listing page name/description (aligned with `<title>` / meta desc). */
  listingJsonLd: { title: string; description: string } | null;
};

/**
 * Resolves document + structured-data strings: prefers `meta.title` / `meta.description`, then hero fields.
 */
export function resolveCmsSrpSeoCopy(srp: CmsSrpPagePayload): CmsSrpResolvedSeo {
  const heroTitle =
    stripHtml(srp.hero_heading).trim() || "Vehicles for sale";
  const heroDesc =
    stripHtml(srp.hero_description).trim() || heroTitle;
  const metaTitle =
    srp.meta?.title != null ? stripHtml(String(srp.meta.title)).trim() : "";
  const metaDesc =
    srp.meta?.description != null
      ? stripHtml(String(srp.meta.description)).trim()
      : "";
  const hasMeta = Boolean(metaTitle || metaDesc);
  const documentTitle = metaTitle || heroTitle;
  const documentDescription = metaDesc || metaTitle || heroDesc;
  const listingJsonLd = hasMeta
    ? {
        title: metaTitle || heroTitle,
        description: metaDesc || metaTitle || heroDesc,
      }
    : null;
  return { documentTitle, documentDescription, listingJsonLd };
}

const CMS_SRP_CACHE_SECONDS = (() => {
  const n = Number.parseInt(process.env.CMS_SRP_CACHE_SECONDS ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : 600;
})();

async function fetchCmsSrpPageBySlugUncached(
  slug: string,
): Promise<CmsSrpPagePayload | null> {
  const base = wordpressJsonBase();
  if (!base || !slug.trim()) return null;
  const url = `${base}/custom/v1/srp-pages/${encodeURIComponent(slug.trim())}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`CMS SRP fetch failed: ${res.status} ${res.statusText}`);
  }
  const data: unknown = await res.json();
  return parseCmsSrpPagePayload(data);
}

const fetchCmsSrpPageBySlugCached = unstable_cache(
  async (slug: string): Promise<CmsSrpPagePayload | null> =>
    fetchCmsSrpPageBySlugUncached(slug),
  ["cms-srp-page"],
  {
    revalidate: CMS_SRP_CACHE_SECONDS,
    tags: ["cms-srp-pages"],
  },
);

/**
 * Loads CMS-configured SRP data from WordPress `custom/v1/srp-pages/{slug}`.
 * Results are cached across requests (see `CMS_SRP_CACHE_SECONDS`, default 600s).
 * Returns `null` if missing or invalid; throws on transient HTTP errors (not cached).
 */
export async function fetchCmsSrpPageBySlug(
  slug: string,
): Promise<CmsSrpPagePayload | null> {
  const s = slug.trim();
  if (!s) return null;
  return fetchCmsSrpPageBySlugCached(s);
}

async function fetchCmsSrpPageListUncached(): Promise<CmsSrpPagePayload[]> {
  const base = wordpressJsonBase();
  if (!base) return [];
  const res = await fetch(`${base}/custom/v1/srp-pages`, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`CMS SRP list fetch failed: ${res.status} ${res.statusText}`);
  }
  const data: unknown = await res.json();
  if (!Array.isArray(data)) return [];
  return data
    .map(parseCmsSrpPagePayload)
    .filter((p): p is CmsSrpPagePayload => p !== null);
}

const fetchCmsSrpPageListCached = unstable_cache(
  fetchCmsSrpPageListUncached,
  ["cms-srp-page-list"],
  {
    revalidate: CMS_SRP_CACHE_SECONDS,
    tags: ["cms-srp-pages"],
  },
);

/** Every CMS SRP page (WordPress `custom/v1/srp-pages`). Empty on error. */
export async function fetchCmsSrpPageList(): Promise<CmsSrpPagePayload[]> {
  try {
    return await fetchCmsSrpPageListCached();
  } catch (err) {
    console.error("[cms-srp] list", err);
    return [];
  }
}

/**
 * The one filter a listing applies, as a comparable key (e.g. `bodyType=utility`),
 * or null when it applies none or more than one. A price or year range counts
 * as one filter.
 */
export function singleInventoryFilterKey(f: InventoryFilterState): string | null {
  const parts: string[] = [];
  const list = (a: string[]) =>
    a.map((x) => x.trim().toLowerCase()).filter(Boolean).sort().join(",");
  if (f.q.trim()) parts.push(`q=${f.q.trim().toLowerCase()}`);
  if (f.condition.trim()) parts.push(`condition=${f.condition.trim().toLowerCase()}`);
  if (f.make.trim()) parts.push(`make=${f.make.trim().toLowerCase()}`);
  if (f.model.trim()) parts.push(`model=${f.model.trim().toLowerCase()}`);
  if (f.bodyType.length) parts.push(`bodyType=${list(f.bodyType)}`);
  if (f.fuelType.length) parts.push(`fuelType=${list(f.fuelType)}`);
  if (f.bodyColour.length) parts.push(`bodyColour=${list(f.bodyColour)}`);
  if (f.driveType.length) parts.push(`driveType=${list(f.driveType)}`);
  if (f.transmission.length) parts.push(`transmission=${list(f.transmission)}`);
  if (f.type.length) parts.push(`type=${list(f.type)}`);
  if (f.minPrice !== null || f.maxPrice !== null) {
    parts.push(`price=${f.minPrice ?? ""}-${f.maxPrice ?? ""}`);
  }
  if (f.minYear !== null || f.maxYear !== null) {
    parts.push(`year=${f.minYear ?? ""}-${f.maxYear ?? ""}`);
  }
  if (f.minSeats !== null) parts.push(`seats=${f.minSeats}`);
  return parts.length === 1 ? parts[0] : null;
}

/**
 * Custom (CMS) SRP page that lists exactly the same single filter as an
 * automatic `/search/{slug}` page, e.g. `/search/utility` →
 * `/search/used-utes-for-sale-brisbane`. Two URLs with the same cars compete
 * in Google, so the automatic page points its canonical at the custom one.
 * Returns the custom page path, or null when there is none.
 */
export async function cmsSrpCanonicalPathForFilters(
  filters: InventoryFilterState,
  currentSlug?: string,
): Promise<string | null> {
  const key = singleInventoryFilterKey(filters);
  if (!key) return null;
  const current = currentSlug?.trim().toLowerCase();
  const pages = await fetchCmsSrpPageList();
  const match = pages.find(
    (p) =>
      p.page_slug.trim().toLowerCase() !== current &&
      singleInventoryFilterKey(inventoryFiltersFromCmsSrpApi(p.filters)) === key,
  );
  return match ? `/search/${match.page_slug.trim()}` : null;
}

async function fetchPublishedCmsSrpModifiedUncached(): Promise<[number, string][]> {
  const base = wordpressJsonBase();
  if (!base) return [];
  // The custom endpoint has no dates; WordPress core REST does. Anonymous
  // requests only ever return published posts.
  const res = await fetch(
    `${base}/wp/v2/srp_pages?per_page=100&status=publish&_fields=id,modified_gmt`,
    { headers: { Accept: "application/json" }, cache: "no-store" },
  );
  if (!res.ok) {
    throw new Error(`CMS SRP dates fetch failed: ${res.status} ${res.statusText}`);
  }
  const data: unknown = await res.json();
  if (!Array.isArray(data)) return [];
  const out: [number, string][] = [];
  for (const row of data) {
    const o = row as Record<string, unknown>;
    const id = Number(o.id);
    const modified = typeof o.modified_gmt === "string" ? o.modified_gmt : "";
    if (Number.isFinite(id) && modified) out.push([id, modified]);
  }
  return out;
}

const fetchPublishedCmsSrpModifiedCached = unstable_cache(
  fetchPublishedCmsSrpModifiedUncached,
  ["cms-srp-page-modified"],
  {
    revalidate: CMS_SRP_CACHE_SECONDS,
    tags: ["cms-srp-pages"],
  },
);

/**
 * Published CMS SRP pages with their last-modified time (UTC), for the
 * sitemap. A page that is not published is left out. If the dates cannot be
 * fetched, every listed page is returned without a date.
 */
export async function fetchPublishedCmsSrpPagesWithModified(): Promise<
  { page: CmsSrpPagePayload; modified: Date | null }[]
> {
  const pages = await fetchCmsSrpPageList();
  let modified: Map<number, string> | null = null;
  try {
    modified = new Map(await fetchPublishedCmsSrpModifiedCached());
  } catch (err) {
    console.error("[cms-srp] modified dates", err);
  }
  return pages
    .filter((p) => !modified || modified.has(p.id))
    .map((page) => {
      const raw = modified?.get(page.id);
      const d = raw ? new Date(`${raw}Z`) : null;
      return { page, modified: d && !Number.isNaN(d.getTime()) ? d : null };
    });
}
