import {
  buildUrlset,
  getSitemapPathSegment,
  resolveSitemapOrigin,
  xmlResponse,
} from "@/lib/sitemap-xml";
import { NextResponse } from "next/server";
import { fetchDealerInventory } from "@/lib/dealer-solutions/fetch-inventory";
import {
  filterDealerVehicles,
  mergeInventoryFiltersWithPathAugment,
  parseInventorySearchParams,
} from "@/lib/inventory/query";
import { resolveSearchPathSlug } from "@/lib/inventory/search-path-slugs";
import { dealerVehicleLastUpdatedMs } from "@/lib/inventory/new-arrival";
import {
  cmsSrpCanonicalPathForFilters,
  fetchPublishedCmsSrpPagesWithModified,
} from "@/lib/cms-srp/cms-srp-page";

export const revalidate = 3600;

const staticRoutes = [
  "",
  "/about-us",
  "/blog",
  "/contact",
  "/finance-centre",
  "/sell-my-car",
  "/search",
  "/terms-of-service",
  "/privacy-policy",
  "/finance-disclaimer",
] as const;

/**
 * Main automatic search pages (`/search/{slug}`) worth listing. Each is only
 * listed while it has stock, and under its canonical URL: when a custom SRP
 * page uses the same single filter (e.g. `wagon` → `suv`), the custom page is
 * listed instead, never both.
 */
const AUTOMATIC_SRP_SLUGS = ["4wd", "hatchback", "wagon", "diesel"] as const;

type SitemapUrl = { path: string; lastmod: Date | null };

/** Custom SRP pages from WordPress, lastmod = the page's modified date. */
async function cmsSrpUrls(): Promise<SitemapUrl[]> {
  try {
    const pages = await fetchPublishedCmsSrpPagesWithModified();
    return pages.map(({ page, modified }) => ({
      path: `/search/${page.page_slug.trim()}`,
      lastmod: modified,
    }));
  } catch {
    return [];
  }
}

/** Automatic search pages, lastmod = latest update among their cars. */
async function automaticSrpUrls(): Promise<SitemapUrl[]> {
  try {
    const vehicles = await fetchDealerInventory();
    const urls: SitemapUrl[] = [];
    for (const slug of AUTOMATIC_SRP_SLUGS) {
      const resolved = resolveSearchPathSlug(slug, vehicles);
      if (!resolved) continue;
      const filters = mergeInventoryFiltersWithPathAugment(
        parseInventorySearchParams({}),
        resolved.pathAugment,
      );
      const matches = filterDealerVehicles(vehicles, filters);
      if (matches.length === 0) continue;
      // Feed times are Brisbane local but parse as UTC, so they can sit a few
      // hours ahead; a sitemap date must never be in the future.
      const updated = Math.min(
        Date.now(),
        Math.max(...matches.map((v) => dealerVehicleLastUpdatedMs(v) ?? 0)),
      );
      urls.push({
        path:
          (await cmsSrpCanonicalPathForFilters(filters, slug)) ??
          `/search/${slug}`,
        lastmod: updated > 0 ? new Date(updated) : null,
      });
    }
    return urls;
  } catch {
    return [];
  }
}

type RouteParams = { segment: string };

export async function GET(
  _req: Request,
  ctx: { params: Promise<RouteParams> },
) {
  const { segment } = await ctx.params;
  if (segment !== getSitemapPathSegment()) {
    return new NextResponse(null, { status: 404 });
  }

  const origin = await resolveSitemapOrigin();
  const now = new Date();
  const [cms, automatic] = await Promise.all([cmsSrpUrls(), automaticSrpUrls()]);

  // One entry per URL; a custom page's own entry (with its date) wins.
  const seen = new Set<string>();
  const entries: { loc: string; lastmod?: Date }[] = [];
  const add = (path: string, lastmod: Date | null) => {
    if (seen.has(path)) return;
    seen.add(path);
    entries.push({ loc: `${origin}${path || "/"}`, lastmod: lastmod ?? undefined });
  };
  for (const route of staticRoutes) add(route, now);
  for (const u of cms) add(u.path, u.lastmod);
  for (const u of automatic) add(u.path, u.lastmod);

  return xmlResponse(buildUrlset(entries));
}
