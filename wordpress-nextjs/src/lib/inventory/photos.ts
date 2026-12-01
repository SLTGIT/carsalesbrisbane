import type { DealerVehicle } from "@/types/inventory";

/**
 * New stock often goes live before the yard team has photographed it. A card
 * without a photo is an empty grey box, so these cars stay listed but never
 * lead a list, and never appear in showcase blocks (featured, latest, similar).
 */
export function vehicleHasPhoto(v: DealerVehicle): boolean {
  // Same photo the card shows (`dealerVehicleToListing` uses the first one).
  return Boolean(v.Photos?.[0]?.PhotoUrl?.trim());
}

/** Cars with photos first; order inside each group is kept as given. */
export function photosFirst(vehicles: DealerVehicle[]): DealerVehicle[] {
  const withPhoto: DealerVehicle[] = [];
  const without: DealerVehicle[] = [];
  for (const v of vehicles) (vehicleHasPhoto(v) ? withPhoto : without).push(v);
  return [...withPhoto, ...without];
}
