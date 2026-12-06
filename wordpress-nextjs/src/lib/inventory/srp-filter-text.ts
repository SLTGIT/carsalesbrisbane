import type { InventoryFilterState } from "@/types/inventory";

function titleCaseWord(s: string): string {
  const t = s.trim();
  if (!t) return "";
  return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
}

function titleCasePhrase(s: string): string {
  return s
    .split(/\s+/)
    .filter(Boolean)
    .map(titleCaseWord)
    .join(" ");
}

function conditionPrefix(filters: InventoryFilterState): string {
  const c = filters.condition.trim().toLowerCase();
  if (c === "new") return "new";
  if (c === "used") return "used";
  return "";
}

function joinFilterParts(...segments: string[]): string {
  return segments
    .map((s) => s.trim())
    .filter(Boolean)
    .join(" ");
}

function formatAud(n: number): string {
  return `$${n.toLocaleString("en-AU")}`;
}

function rangeText(
  min: number | null,
  max: number | null,
  fmt: (n: number) => string,
): string {
  if (min !== null && max !== null) return `${fmt(min)} – ${fmt(max)}`;
  if (min !== null) return `from ${fmt(min)}`;
  if (max !== null) return `up to ${fmt(max)}`;
  return "";
}

/**
 * Every active filter as "Label: value" lines, for the "find me something
 * similar" message on an empty search, so the team sees exactly what the
 * buyer searched for. Empty when no filters are applied.
 */
export function describeInventorySearch(filters: InventoryFilterState): string[] {
  const lines: [string, string][] = [
    ["Condition", titleCaseWord(filters.condition)],
    ["Make", titleCasePhrase(filters.make)],
    ["Model", titleCasePhrase(filters.model)],
    ["Body type", filters.bodyType.join(", ")],
    ["Fuel", filters.fuelType.join(", ")],
    ["Drive", filters.driveType.join(", ")],
    ["Transmission", filters.transmission.join(", ")],
    ["Colour", filters.bodyColour.join(", ")],
    ["Type", filters.type.join(", ")],
    ["Price", rangeText(filters.minPrice, filters.maxPrice, formatAud)],
    ["Year", rangeText(filters.minYear, filters.maxYear, String)],
    ["Seats", filters.minSeats !== null ? `${filters.minSeats}+` : ""],
    ["Keywords", filters.q.trim()],
  ];
  return lines
    .filter(([, value]) => value.trim())
    .map(([label, value]) => `${label}: ${value}`);
}

/**
 * Human-readable filter phrase for SRP meta templates (`{filterText}`).
 * e.g. "Hyundai", "used Hyundai", "SUV", "new cars".
 */
export function buildSrpSearchFilterText(
  filters: InventoryFilterState,
  opts?: { pathHeroLabel?: string | null },
): string {
  const pathLabel = opts?.pathHeroLabel?.trim();
  const prefix = conditionPrefix(filters);

  if (pathLabel) {
    const lower = pathLabel.toLowerCase();
    if (lower.startsWith("new ") || lower.startsWith("used ")) {
      return pathLabel;
    }
    if (/^\$/.test(pathLabel) || /^\d{4}$/.test(pathLabel)) {
      return pathLabel;
    }
    return joinFilterParts(prefix, pathLabel);
  }

  if (filters.make.trim()) {
    return joinFilterParts(
      prefix,
      titleCasePhrase(filters.make),
      filters.model.trim() ? titleCasePhrase(filters.model) : "",
    );
  }

  if (filters.bodyType.length === 1) {
    return joinFilterParts(prefix, titleCasePhrase(filters.bodyType[0]));
  }
  if (filters.fuelType.length === 1) {
    return joinFilterParts(prefix, titleCasePhrase(filters.fuelType[0]));
  }
  if (filters.driveType.length === 1) {
    return joinFilterParts(prefix, titleCasePhrase(filters.driveType[0]));
  }
  if (filters.transmission.length === 1) {
    return joinFilterParts(prefix, titleCasePhrase(filters.transmission[0]));
  }
  if (filters.type.length === 1) {
    return joinFilterParts(prefix, titleCasePhrase(filters.type[0]));
  }

  return joinFilterParts(prefix, "cars");
}
