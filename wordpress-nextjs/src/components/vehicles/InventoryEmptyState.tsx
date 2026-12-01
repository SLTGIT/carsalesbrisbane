import Link from "next/link";
import dynamic from "next/dynamic";
import type { InventoryFilterState } from "@/types/inventory";
import type { QuickSearchChip } from "@/lib/inventory/quick-search-chips";
import { describeInventorySearch } from "@/lib/inventory/srp-filter-text";
import InventoryQuickChips from "./InventoryQuickChips";
import type { VehicleEnquiryItemPayload } from "./VehicleEnquiryForm";

const VehicleEnquiryForm = dynamic(() => import("./VehicleEnquiryForm"));

const DEALER_PHONE = process.env.NEXT_PUBLIC_DEALER_PHONE || "07 3390 3057";

/**
 * Shown when a search returns 0 cars.
 *
 * An empty box is a dead end, and the buyer leaves. Instead we keep them with
 * two ways forward: categories that have stock right now, and a "find me
 * something similar" form that turns the search they made into a lead.
 */
export default function InventoryEmptyState({
  filters,
  chips,
  pageUrl,
}: {
  filters: InventoryFilterState;
  /** Popular searches built from current stock (empty when the feed is down). */
  chips: QuickSearchChip[];
  /** Absolute URL of this search, recorded on the lead. */
  pageUrl: string;
}) {
  const searched = describeInventorySearch(filters);
  const comments = [
    "I searched your stock but couldn't find a match. Please let me know if you get something like this in.",
    searched.length ? `What I was looking for:\n${searched.join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const item: VehicleEnquiryItemPayload = {
    image: "",
    make: filters.make,
    model: filters.model,
    year: "",
    stock: "",
    rego: "",
    status: "Not in stock",
    tag: "Search with no results",
    url: pageUrl,
    condition: filters.condition,
  };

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

      <div className="inventory-empty__form cs-card p-4">
        <h3 className="h5 fw-bold mb-3">Find me something similar</h3>
        <VehicleEnquiryForm
          idPrefix="srp-empty-similar"
          item={item}
          formType="Find Me Something Similar"
          initialComments={comments}
          submitLabel="Find me something similar"
        />
      </div>

      <p className="inventory-empty__footer small cs-muted mb-0">
        Or call{" "}
        <a href={`tel:${DEALER_PHONE.replace(/\s/g, "")}`}>{DEALER_PHONE}</a>,
        or <Link href="/search">view all vehicles</Link>.
      </p>
    </div>
  );
}
