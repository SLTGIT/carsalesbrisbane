import Link from "next/link";
import type { InventoryFilterState } from "@/types/inventory";
import type { QuickSearchChip } from "@/lib/inventory/quick-search-chips";
import { describeInventorySearch } from "@/lib/inventory/srp-filter-text";
import InventoryQuickChips from "./InventoryQuickChips";
import SrpSourcingCard from "./SrpSourcingCard";

const DEALER_PHONE = process.env.NEXT_PUBLIC_DEALER_PHONE || "07 3390 3057";

/**
 * Shown when a search returns 0 cars.
 *
 * An empty box is a dead end, and the buyer leaves. Instead we keep them with
 * two ways forward: categories that have stock right now, and the short
 * "we'll find it for you" sourcing form, pre-filled with what they searched.
 */
export default function InventoryEmptyState({
  filters,
  chips,
}: {
  filters: InventoryFilterState;
  /** Popular searches built from current stock (empty when the feed is down). */
  chips: QuickSearchChip[];
}) {
  // "Make: Ferrari", "Price: up to $2,000" → "Ferrari, up to $2,000"
  const carWanted = describeInventorySearch(filters)
    .map((line) => line.slice(line.indexOf(": ") + 2))
    .join(", ");

  return (
    <div className="inventory-empty">
      <div className="inventory-empty__intro">
        <h2 className="h4 fw-bold mb-2">No exact matches in stock right now</h2>
        <p className="cs-muted mb-0">
          New cars arrive every week. Tell us what you are after and we will
          find it for you, or try one of the popular searches below.
        </p>
      </div>

      {chips.length > 0 ? (
        <div className="inventory-empty__chips">
          <InventoryQuickChips chips={chips} />
        </div>
      ) : null}

      <SrpSourcingCard defaultCarWanted={carWanted} />

      <p className="inventory-empty__footer small cs-muted mb-0">
        Or call{" "}
        <a href={`tel:${DEALER_PHONE.replace(/\s/g, "")}`}>{DEALER_PHONE}</a>,
        or <Link href="/search">view all vehicles</Link>.
      </p>
    </div>
  );
}
