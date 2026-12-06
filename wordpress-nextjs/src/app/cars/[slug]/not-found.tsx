import Link from "next/link";
import { headers } from "next/headers";
import { fetchDealerInventory } from "@/lib/dealer-solutions/fetch-inventory";
import { dealerVehicleToListing } from "@/lib/inventory/transform";
import {
  findSimilarForSoldCar,
  soldCarReferenceFromSlug,
  type SoldCarReference,
  type SoldCarSimilar,
} from "@/lib/inventory/sold-similar";
import VehicleCard from "@/components/vehicles/VehicleCard";
// Same source the vehicle page uses for Car Sales Brisbane's number.
const DEALER_PHONE = process.env.NEXT_PUBLIC_DEALER_PHONE || "07 3390 3057";
const DEALER_PHONE_TEL = DEALER_PHONE.replace(/\s/g, "");

export const metadata = {
  title: "This vehicle is no longer listed | Car Sales Brisbane",
  robots: { index: false, follow: true },
};

/** `/cars/{slug}` of this request; set by `src/proxy.ts` (not-found gets no params). */
async function requestedVehicleSlug(): Promise<string> {
  const path = (await headers()).get("x-pathname") ?? "";
  const m = path.match(/^\/cars\/([^/?#]+)/);
  if (!m) return "";
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return m[1];
  }
}

/**
 * A vehicle that has left the feed (or was never in it).
 *
 * The inventory feed only carries current stock, so a car that sells simply
 * disappears. People still arrive at its URL from Google, old Facebook posts,
 * ads and shared links — the most motivated buyers. The page stays a 404 with
 * noindex, but reads make, model and year from the URL and shows similar cars
 * in stock (with photos), plus a link to the matching search page.
 */
export default async function VehicleNotFound() {
  let ref: SoldCarReference | null = null;
  let similar: SoldCarSimilar = { vehicles: [], matched: false, seeAllHref: "/search" };
  try {
    const vehicles = await fetchDealerInventory();
    ref = soldCarReferenceFromSlug(await requestedVehicleSlug(), vehicles);
    similar = findSimilarForSoldCar(ref, vehicles);
  } catch {
    // Feed unavailable: the page still has to offer a way forward.
  }

  const listings = similar.vehicles.map(dealerVehicleToListing);
  const carName = ref
    ? [ref.year, ref.makeName, ref.modelName].filter(Boolean).join(" ")
    : "";

  return (
    <section className="py-5">
      <div className="container py-lg-4">
        <div className="row justify-content-center text-center mb-4">
          <div className="col-lg-8">
            <h1 className="display-6 fw-bold cs-title-tight mb-3">
              {carName
                ? `This ${carName} is no longer listed`
                : "This vehicle is no longer listed"}
            </h1>
            <p className="lead cs-muted mb-4">
              It has most likely been sold. We get new stock in regularly, and
              we can look for something similar — tell us what you were after
              and we will come back to you.
            </p>
            <div className="d-flex flex-wrap gap-3 justify-content-center">
              <Link className="btn btn-primary cs-pill px-4" href="/contact">
                Find me something similar
              </Link>
              <Link
                className="btn btn-outline-primary cs-pill px-4"
                href={similar.seeAllHref}
              >
                {similar.matched ? "See all similar cars" : "Browse current stock"}
              </Link>
              <a
                className="btn btn-outline-primary cs-pill px-4"
                href={`tel:${DEALER_PHONE_TEL}`}
              >
                Call {DEALER_PHONE}
              </a>
            </div>
          </div>
        </div>

        {listings.length > 0 ? (
          <>
            <h2 className="h4 fw-bold text-center mb-3">
              {similar.matched ? "Similar cars in stock" : "Latest arrivals"}
            </h2>
            <div className="row g-4">
              {listings.map((listing) => (
                <div className="col-md-6 col-lg-4" key={listing.slug}>
                  <VehicleCard listing={listing} />
                </div>
              ))}
            </div>
            {similar.matched ? (
              <p className="text-center mt-4 mb-0">
                <Link
                  className="btn btn-outline-primary cs-pill px-4"
                  href={similar.seeAllHref}
                >
                  See all similar cars
                </Link>
              </p>
            ) : null}
          </>
        ) : null}
      </div>
    </section>
  );
}
