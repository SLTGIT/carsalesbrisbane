import type { Metadata } from "next";
import type { DealerVehicle } from "@/types/inventory";
import { fetchDealerInventory } from "@/lib/dealer-solutions/fetch-inventory";
import {
  filterDealerVehicles,
  mergeInventoryFiltersWithPathAugment,
  parseInventorySearchParams,
} from "@/lib/inventory/query";
import { labelFromSearchPathSlug } from "@/lib/inventory/srp-not-found";
import { permanentRedirect } from "next/navigation";
import {
  resolveSearchPathSlug,
  searchPathSlugAlias,
} from "@/lib/inventory/search-path-slugs";
import { mergeSiteUrlMetadata } from "@/lib/site-url";
import {
  cmsSrpMetadataForSlug,
  renderCmsSrpSearchPage,
} from "@/lib/cms-srp/render-cms-srp-search";
import { cmsSrpCanonicalPathForFilters } from "@/lib/cms-srp/cms-srp-page";
import { resolveSrpSearchMeta } from "@/lib/wordpress/srp-search-meta";
import SearchPageView from "../SearchPageView";

export const dynamic = "force-dynamic";

/**
 * `/search/{slug}` that is not a real filter value (e.g. `/search/toyota-hilux`)
 * or has no stock. The page still shows all cars with a "not found" note so
 * the buyer is not stranded, but it is a duplicate of `/search`: keep it out
 * of Google and point the canonical at `/search`.
 */
function fallbackSrpMetadata(label: string): Promise<Metadata> {
  return mergeSiteUrlMetadata(
    {
      title: `${label} – Used Cars for Sale | Car Sales Brisbane`,
      robots: { index: false, follow: true },
    },
    "/search",
  );
}

function withQueryString(
  pathname: string,
  raw: Record<string, string | string[] | undefined> | undefined,
): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(raw ?? {})) {
    if (value === undefined) continue;
    for (const v of Array.isArray(value) ? value : [value]) qs.append(key, v);
  }
  const s = qs.toString();
  return s ? `${pathname}?${s}` : pathname;
}

interface SearchMakePageProps {
  params: Promise<{ make: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({
  params,
}: SearchMakePageProps): Promise<Metadata> {
  const { make } = await params;
  const slug = make.trim().toLowerCase();
  const cmsMeta = await cmsSrpMetadataForSlug(slug);
  if (cmsMeta) {
    return mergeSiteUrlMetadata(cmsMeta, `/search/${slug}`);
  }
  const alias = searchPathSlugAlias(slug);
  if (alias) {
    // The page redirects; this only matters if a crawler reads the head first.
    return fallbackSrpMetadata(labelFromSearchPathSlug(slug));
  }
  const vehicles: DealerVehicle[] = await fetchDealerInventory().catch(() => []);
  const resolved = resolveSearchPathSlug(slug, vehicles);
  if (!resolved) {
    return fallbackSrpMetadata(labelFromSearchPathSlug(slug));
  }
  const filters = mergeInventoryFiltersWithPathAugment(
    parseInventorySearchParams({}),
    resolved.pathAugment,
  );
  // Same single filter as a custom SRP page → canonical points there.
  const pathname =
    (await cmsSrpCanonicalPathForFilters(filters, slug)) ?? `/search/${slug}`;
  if (
    vehicles.length > 0 &&
    filterDealerVehicles(vehicles, filters).length === 0
  ) {
    // Real value but nothing in stock: the page shows all cars instead.
    return fallbackSrpMetadata(resolved.heroLabel);
  }
  const meta = await resolveSrpSearchMeta(filters, {
    pathHeroLabel: resolved.heroLabel,
  });
  return mergeSiteUrlMetadata(
    { title: meta.title, description: meta.description },
    pathname,
  );
}

export default async function SearchByMakePage({
  params,
  searchParams,
}: SearchMakePageProps) {
  const { make } = await params;
  const slug = make.trim().toLowerCase();
  const raw = await searchParams;
  const cmsSrp = await renderCmsSrpSearchPage(slug, raw ?? {});
  if (cmsSrp) return cmsSrp;

  const alias = searchPathSlugAlias(slug);
  if (alias) permanentRedirect(withQueryString(`/search/${alias}`, raw));

  const vehicles: DealerVehicle[] = await fetchDealerInventory().catch(() => []);
  const resolved = resolveSearchPathSlug(slug, vehicles);
  const fromQuery = parseInventorySearchParams(raw);

  if (!resolved) {
    return (
      <SearchPageView
        filters={fromQuery}
        pathAugment={null}
        pathHeroLabel={null}
        srpNotFoundLabel={labelFromSearchPathSlug(slug)}
        listingBasePathname="/search"
        initialSearchParams={raw}
      />
    );
  }

  const filters = mergeInventoryFiltersWithPathAugment(
    fromQuery,
    resolved.pathAugment,
  );

  const filtered = filterDealerVehicles(vehicles, filters);
  if (filtered.length === 0 && vehicles.length > 0) {
    return (
      <SearchPageView
        filters={fromQuery}
        pathAugment={null}
        pathHeroLabel={null}
        srpNotFoundLabel={resolved.heroLabel}
        listingBasePathname="/search"
        initialSearchParams={raw}
      />
    );
  }

  // Keep JSON-LD in line with the canonical (custom SRP page when one matches).
  const cmsCanonical = await cmsSrpCanonicalPathForFilters(
    mergeInventoryFiltersWithPathAugment(
      parseInventorySearchParams({}),
      resolved.pathAugment,
    ),
    slug,
  );

  return (
    <SearchPageView
      filters={filters}
      pathAugment={resolved.pathAugment}
      pathHeroLabel={resolved.heroLabel}
      canonicalPathname={cmsCanonical}
      initialSearchParams={raw}
    />
  );
}
