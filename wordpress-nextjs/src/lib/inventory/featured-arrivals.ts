import type { DealerVehicle } from "@/types/inventory";
import { isBike } from "@/lib/dealer-solutions/fetch-inventory";
import { priceNum } from "./query";
import { vehicleHasPhoto } from "./photos";

const DEFAULT_LIMIT = 4;

/**
 * Pick vehicles for the home “featured arrivals” row: priced stock with a
 * photo, newest year first, then higher price.
 */
export function pickFeaturedArrivalVehicles(
  vehicles: DealerVehicle[],
  limit = DEFAULT_LIMIT
): DealerVehicle[] {
  return [...vehicles]
    // A featured card without a photo is an empty grey box: leave those out.
    .filter((v) => priceNum(v) > 0 && !isBike(v) && vehicleHasPhoto(v))
    .sort((a, b) => {
      if (b.ManufactureYear !== a.ManufactureYear)
        return b.ManufactureYear - a.ManufactureYear;
      return priceNum(b) - priceNum(a);
    })
    .slice(0, limit);
}

/** Rough indicative weekly payment (matches common dealer-site rounding). */
export function estimatedWeeklyFinance(priceAud: number): number {
  if (!Number.isFinite(priceAud) || priceAud <= 0) return 0;
  return Math.max(25, Math.round(priceAud / 221));
}
