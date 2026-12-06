import { fetchDealerInventory } from "@/lib/dealer-solutions/fetch-inventory";
import {
  allResearchMakeSlugs,
  resolveMakeFilterFromPathSlug,
} from "@/lib/research/research-make-slugs";
import { parseInventorySearchParams } from "@/lib/inventory/query";
import { cmsSrpCanonicalPathForFilters } from "@/lib/cms-srp/cms-srp-page";
import {
  buildUrlset,
  getSitemapPathSegment,
  resolveSitemapOrigin,
  xmlResponse,
} from "@/lib/sitemap-xml";
import { NextResponse } from "next/server";

export const revalidate = 3600;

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
  let paths: string[] = [];

  try {
    const vehicles = await fetchDealerInventory();
    // A make with its own custom SRP page (e.g. Toyota) is listed under that
    // page's URL — the automatic `/search/{make}` canonicalises to it.
    paths = await Promise.all(
      allResearchMakeSlugs(vehicles).map(async (slug) => {
        const filters = {
          ...parseInventorySearchParams({}),
          make: resolveMakeFilterFromPathSlug(slug, vehicles).trim().toLowerCase(),
        };
        return (
          (await cmsSrpCanonicalPathForFilters(filters, slug)) ?? `/search/${slug}`
        );
      }),
    );
  } catch {
    paths = [];
  }

  const urls = [...new Set(paths)].map((p) => ({ loc: `${origin}${p}` }));
  return xmlResponse(buildUrlset(urls));
}
