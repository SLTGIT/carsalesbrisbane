"use client";

import { useEffect, useState } from "react";
import type { VehicleListing } from "@/types/inventory";
import { useInventorySearchUrl } from "@/components/vehicles/InventorySearchUrlContext";
import VehicleGrid from "@/components/vehicles/VehicleGrid";
import SrpSourcingCard from "@/components/vehicles/SrpSourcingCard";

/** The sourcing card goes after this many cars (or after the last, if fewer). */
const SOURCING_AFTER = 6;

export default function InventorySrpVehicleGrid({
  listings,
}: {
  listings: VehicleListing[];
}) {
  const { resultsView } = useInventorySearchUrl();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const view = mounted ? resultsView : "list";
  const before = listings.slice(0, SOURCING_AFTER);
  const after = listings.slice(SOURCING_AFTER);

  // Two car lists around the card, so the card is not an item of the car list.
  return (
    <div className="inventory-results-split">
      <VehicleGrid listings={before} view={view} showNewArrivalBadge />
      <SrpSourcingCard />
      {after.length > 0 ? (
        <VehicleGrid listings={after} view={view} showNewArrivalBadge />
      ) : null}
    </div>
  );
}
