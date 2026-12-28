import { notFound, permanentRedirect } from "next/navigation";
import JsonLd from "@/components/JsonLd";
import VehicleVdpRefPage from "@/components/vehicles/VehicleVdpRefPage";
import {
  loadVehicleVdpBySlug,
  loadVehicleVdpMetaBySlug,
} from "@/lib/openai/loadVehicleVdpBySlug";
import { formatVehicleVdpBrowserTitle } from "@/lib/wordpress/vdp-meta";
import { dealerVehicleToListing } from "@/lib/inventory/transform";
import {
  vehicleCardPrimaryLine,
  vehicleCardTrimLine,
  vehiclePhotoName,
} from "@/lib/inventory/card-display";
import { buildVehicleSlug } from "@/lib/inventory/slug";
import {
  inventoryListingHref,
  parseInventorySearchParams,
} from "@/lib/inventory/query";
import { getSimilarVehicles } from "@/lib/inventory/similar";
import {
  findSimilarForSoldCar,
  soldCarReferenceFromVehicle,
} from "@/lib/inventory/sold-similar";
import type { DealerVehicle } from "@/types/inventory";
import type { VehicleImage } from "@/types/vehicle";
import type { SimilarCarItem } from "@/components/vehicles/VehicleSimilarCarousel";
import {
  defaultOpenGraphLogoImage,
  getCurrentUrlAndRoute,
  normalizePublicSiteBase,
  resolvePublicOriginFromRequest,
  siteUrlMetadataFields,
} from "@/lib/site-url";
import {
  dealerPhoneToE164Au,
  upgradeHttpToHttpsUrl,
  vehicleVdpCarListingGraphJsonLd,
} from "@/lib/json-ld";

import { getGoogleReviews } from "@/lib/google-reviews";
import { usefulVdpFaqs } from "@/lib/openai/vdp-faq-filter";
import { findRecentlySoldBySlug } from "@/lib/inventory/sold-archive";
import { fetchDealerInventory } from "@/lib/dealer-solutions/fetch-inventory";
import SoldVehicleView from "@/components/vehicles/SoldVehicleView";
import "./vdp-ref.scss";

/**
 * Align with dealer inventory (5 min); VDP meta templates refresh faster via `vdp-meta` cache tag.
 *
 * Do not add `generateStaticParams` here. Next would then save each car page
 * and show the first visitor the old copy however old it is: a sold car or an
 * old price, days later. It would also break the page (500), because
 * not-found.tsx reads headers(). Cloudflare saves these pages for 5 minutes
 * instead; see `headers()` in next.config.ts.
 */
export const revalidate = 300;

interface VehicleDetailPageProps {
  params: Promise<{ slug: string }>;
}

function absoluteShareUrl(path: string): string {
  const base = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  if (base) return `${normalizePublicSiteBase(base)}${path}`;
  return path;
}

function absoluteAssetUrl(url: string, pageUrl: string): string {
  const u = url.trim();
  if (!u) return "";
  if (/^https?:\/\//i.test(u)) return u;
  let base = "";
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  if (raw) base = normalizePublicSiteBase(raw);
  if (!base) {
    try {
      base = new URL(pageUrl).origin;
    } catch {
      return u;
    }
  }
  if (u.startsWith("/")) return `${base}${u}`;
  return `${base}/${u}`;
}

function toSimilarItem(v: DealerVehicle): SimilarCarItem {
  const l = dealerVehicleToListing(v);
  const tags = [l.body_type, l.transmission, l.fuel_type].filter(
    Boolean
  ) as string[];
  return {
    slug: l.slug,
    title: l.title.length > 72 ? `${l.title.slice(0, 69)}…` : l.title,
    year: l.year,
    make: l.make,
    model: l.model,
    image: l.featured_image,
    condition: l.condition,
    price: l.formatted_price || "—",
    odometer:
      l.odometer != null && l.odometer > 0
        ? `${l.odometer.toLocaleString("en-AU")} km`
        : null,
    location: l.location_short,
    tags,
  };
}

export async function generateMetadata({ params }: VehicleDetailPageProps) {
  const { slug } = await params;
  const res = await loadVehicleVdpMetaBySlug(slug);
  if (!res.ok) {
    if (res.error === "not_found") {
      const sold = await findRecentlySoldBySlug(slug);
      if (sold) {
        const l = dealerVehicleToListing(sold.vehicle);
        return {
          title: `SOLD: ${vehicleCardPrimaryLine(l)} | Car Sales Brisbane`,
          description:
            "This vehicle has been sold. See similar used cars in stock at Car Sales Brisbane, proudly supported by Statewide Auto Group.",
          // Sold stock is kept for visitors, not for search results.
          robots: { index: false, follow: true },
        };
      }
    }
    return { title: "Vehicle not found | Car Sales Brisbane" };
  }
  const { listing, vehicle: v, seoTitle, metaDescription, featuredImage, canonicalPath } =
    res;
  const image = featuredImage || listing.featured_image;
  const { currentUrl, currentRoute } =
    await getCurrentUrlAndRoute(canonicalPath);
  const pageTitle = formatVehicleVdpBrowserTitle(seoTitle);
  const desc = metaDescription;
  const origin = new URL(currentUrl).origin;
  return {
    title: pageTitle,
    description: desc,
    ...siteUrlMetadataFields(currentUrl, currentRoute),
    openGraph: image
      ? {
          title: pageTitle,
          description: desc,
          url: currentUrl,
          images: [{ url: image, alt: pageTitle }],
        }
      : {
          title: pageTitle,
          description: desc,
          url: currentUrl,
          images: [defaultOpenGraphLogoImage(origin)],
        },
  };
}

export default async function VehicleDetailPage({
  params,
}: VehicleDetailPageProps) {
  const { slug } = await params;
  const res = await loadVehicleVdpBySlug(slug);
  if (res.ok === false && res.error === "redirect") {
    permanentRedirect(res.redirectTo);
  }
  if (!res.ok) {
    // Sold in the last 30 days: keep the page, clearly marked SOLD.
    const sold = await findRecentlySoldBySlug(slug);
    if (!sold) notFound();
    return renderSoldVehicle(sold.vehicle);
  }

  const { vehicle: v, listing, snapshot, ai, seo, allVehicles } = res;
  const canonicalSlug = buildVehicleSlug(v);
  const sharePath = `/cars/${canonicalSlug}`;
  let shareUrl = absoluteShareUrl(sharePath);
  if (!shareUrl.startsWith("http")) {
    shareUrl = `${await resolvePublicOriginFromRequest()}${sharePath}`;
  }

  const featured = v.Photos?.[0]?.PhotoUrl ?? listing.featured_image ?? "";
  const galleryImages: VehicleImage[] = (v.Photos ?? []).slice(1).map((p, i) => ({
    id: i,
    url: p.PhotoUrl,
    thumbnail: p.PhotoUrl,
    medium: p.PhotoUrl,
    large: p.PhotoUrl,
    alt: listing.title,
  }));

  // Full "YEAR Make Model Badge Series" — the same string the cards show, so a
  // buyer arriving from the grid sees the variant they clicked.
  const headline = listing.headline || listing.title;

  // The h1 shows that same name over two lines, exactly as the card does.
  // Reusing the card's helpers keeps the split in one place, so a change to how
  // a variant is worded cannot land on the grid and miss the detail page.
  const titlePrimary = vehicleCardPrimaryLine(listing);
  const titleVariant = vehicleCardTrimLine(listing);

  // Social proof beside the buttons. getGoogleReviews() returns null on any
  // failure and caches for an hour, so an outage costs the rating line only.
  const reviewsSummary = await getGoogleReviews();
  const dealerPhone = process.env.NEXT_PUBLIC_DEALER_PHONE || "07 3390 3057";
  const telHref = `tel:${dealerPhone.replace(/\s/g, "")}`;
  const priceMain =
    listing.show_drive_away && listing.drive_away_price
      ? listing.drive_away_price
      : listing.formatted_price || "—";
  const enquiryItemImage = absoluteAssetUrl(featured, shareUrl);
  const enquiryItem = {
    image: enquiryItemImage,
    make: v.Make?.trim() || "",
    model: v.Model?.trim() || "",
    year: String(listing.year),
    stock: listing.stock_number || String(v.ItemID),
    rego: "",
    status: "In stock",
    tag: "Car Sales Brisbane",
    url: shareUrl,
    condition: listing.condition || v.Condition || "used",
    price: priceMain !== "—" ? priceMain : "",
  };

  const similar = getSimilarVehicles(allVehicles, v, 6).map(toSimilarItem);

  const condLower = (listing.condition || "used").toLowerCase();
  const catalogHref =
    condLower === "new" ? "/search" : "/search";
  const catalogLabel = condLower === "new" ? "New Cars" : "Used Cars";
  const breadcrumbMake = (v.Make?.trim() || listing.make || "").trim();
  const breadcrumbMakeHref = breadcrumbMake
    ? inventoryListingHref(
        {
          ...parseInventorySearchParams({}),
          make: breadcrumbMake.toLowerCase(),
          page: 1,
        },
        allVehicles
      )
    : "/search";

  const priceCaption =
    listing.show_drive_away && listing.drive_away_price
      ? "Drive away price"
      : "Excl. Govt. Charges";

  const { currentUrl: pageUrl } = await getCurrentUrlAndRoute(sharePath);
  const pageUrlHttps = upgradeHttpToHttpsUrl(pageUrl);
  const origin = new URL(pageUrlHttps).origin;
  const vdpJsonLd = vehicleVdpCarListingGraphJsonLd(origin, v, listing, {
    canonicalPageUrl: pageUrlHttps,
    description: seo.metaDescription,
    dealerPhoneE164: dealerPhoneToE164Au(dealerPhone),
    inventoryVehicles: allVehicles,
    // Same filter the page renders with — schema and page must agree.
    faqs: usefulVdpFaqs(ai.faqs),
  });

  return (
    <>
      <JsonLd data={vdpJsonLd} />
      <VehicleVdpRefPage
        snapshot={snapshot}
        ai={ai}
        headline={headline}
        titlePrimary={titlePrimary}
        titleVariant={titleVariant}
        featuredImage={featured}
        galleryImages={galleryImages}
        listingTitle={listing.title}
        photoName={vehiclePhotoName(listing)}
        showDriveAway={Boolean(
          listing.show_drive_away && listing.drive_away_price
        )}
        priceMain={priceMain}
        priceCaption={priceCaption}
        catalogHref={catalogHref}
        catalogLabel={catalogLabel}
        breadcrumbMake={breadcrumbMake}
        breadcrumbMakeHref={breadcrumbMakeHref}
        telHref={telHref}
        dealerPhone={dealerPhone}
        enquiryItem={enquiryItem}
        similarItems={similar}
        shareUrl={pageUrlHttps}
        cmsOverview={seo.overview}
        // Arrival in stock drives the "New Arrival" badge, not the last edit.
        lastUpdated={
          (v.ReceiptDate != null ? String(v.ReceiptDate) : null) ??
          listing.last_updated ??
          null
        }
        ratingScore={reviewsSummary?.averageScore}
        ratingCount={reviewsSummary?.reviewCount}
      />
    </>
  );
}


/**
 * SOLD view for a vehicle that left the feed within the retention window.
 * No price and no offer schema: the page must not read as available stock.
 */
async function renderSoldVehicle(v: DealerVehicle) {
  const listing = dealerVehicleToListing(v);
  const allVehicles = await fetchDealerInventory();
  // Same model → make → body → ±$5k price, photos only (as on the 404 page).
  const similar = findSimilarForSoldCar(
    soldCarReferenceFromVehicle(v),
    allVehicles,
    v.ItemID,
  );
  const dealerPhone = process.env.NEXT_PUBLIC_DEALER_PHONE || "07 3390 3057";
  const shareUrl = absoluteShareUrl(`/cars/${buildVehicleSlug(v)}`);
  const featured = v.Photos?.[0]?.PhotoUrl ?? listing.featured_image ?? "";
  const galleryImages: VehicleImage[] = (v.Photos ?? []).slice(1).map((p, i) => ({
    id: i,
    url: p.PhotoUrl,
    thumbnail: p.PhotoUrl,
    medium: p.PhotoUrl,
    large: p.PhotoUrl,
    alt: `${listing.title} (sold)`,
  }));
  const odometer =
    listing.odometer != null && listing.odometer > 0
      ? `${listing.odometer.toLocaleString("en-AU")} km`
      : "";
  const specs = [
    { label: "Odometer", value: odometer },
    { label: "Transmission", value: listing.transmission ?? "" },
    { label: "Body type", value: listing.body_type ?? "" },
    { label: "Fuel", value: listing.fuel_type ?? "" },
    { label: "Colour", value: listing.body_colour ?? "" },
  ].filter((s) => String(s.value).trim());

  return (
    <SoldVehicleView
      titleLine={vehicleCardPrimaryLine(listing)}
      variantLine={vehicleCardTrimLine(listing)}
      featuredImage={featured}
      galleryImages={galleryImages}
      photoName={vehiclePhotoName(listing)}
      specs={specs}
      enquiryItem={{
        image: absoluteAssetUrl(featured, shareUrl),
        make: v.Make?.trim() || "",
        model: v.Model?.trim() || "",
        year: String(listing.year),
        stock: listing.stock_number || String(v.ItemID),
        rego: "",
        status: "Sold",
        tag: "Car Sales Brisbane",
        url: shareUrl,
        condition: listing.condition || v.Condition || "used",
        price: "",
      }}
      similarItems={similar.vehicles.map(toSimilarItem)}
      similarHref={similar.matched ? similar.seeAllHref : undefined}
      telHref={`tel:${dealerPhone.replace(/\s/g, "")}`}
      dealerPhone={dealerPhone}
    />
  );
}
