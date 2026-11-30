/** Store / date / search filters, kept in the URL so filtered views can be bookmarked and shared. */

export const DATE_RANGES = {
  any: "Any time",
  "30d": "Last 30 days",
  "90d": "Last 3 months",
  year: "This year",
  lastyear: "Last year",
  custom: "Custom range",
} as const;

export type DateRange = keyof typeof DATE_RANGES;

export const ITEM_SORTS = {
  newest: "Newest first",
  oldest: "Oldest first",
  "price-desc": "Price: high to low",
  "price-asc": "Price: low to high",
  name: "Name",
} as const;

export type ItemSort = keyof typeof ITEM_SORTS;

export interface Filters {
  q: string;
  store: string | null;
  range: DateRange;
  /** YYYY-MM-DD, only for the custom range */
  from: string | null;
  to: string | null;
  sort: ItemSort;
}

type Params = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

export function parseFilters(params: Params): Filters {
  const range = first(params.range);
  const sort = first(params.sort);
  const from = first(params.from);
  const to = first(params.to);
  return {
    q: first(params.q).trim().slice(0, 100),
    store: first(params.store) || null,
    range: range in DATE_RANGES ? (range as DateRange) : "any",
    from: isDay(from) ? from : null,
    to: isDay(to) ? to : null,
    sort: sort in ITEM_SORTS ? (sort as ItemSort) : "newest",
  };
}

/** The date window a filter covers, as [start, end) in UTC. */
export function dateWindow(f: Pick<Filters, "range" | "from" | "to">, now = new Date()): { gte?: Date; lt?: Date } {
  const y = now.getUTCFullYear();
  const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);
  switch (f.range) {
    case "30d":
      return { gte: daysAgo(30) };
    case "90d":
      return { gte: daysAgo(91) };
    case "year":
      return { gte: new Date(Date.UTC(y, 0, 1)) };
    case "lastyear":
      return { gte: new Date(Date.UTC(y - 1, 0, 1)), lt: new Date(Date.UTC(y, 0, 1)) };
    case "custom":
      return {
        ...(f.from ? { gte: new Date(`${f.from}T00:00:00Z`) } : {}),
        ...(f.to ? { lt: new Date(new Date(`${f.to}T00:00:00Z`).getTime() + 86_400_000) } : {}),
      };
    default:
      return {};
  }
}

export function hasActiveFilters(f: Filters): boolean {
  return Boolean(f.q || f.store || f.range !== "any");
}
