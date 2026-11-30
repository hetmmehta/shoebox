"use client";

import { Search, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DATE_RANGES, ITEM_SORTS, type Filters } from "@/lib/filters";
import { cn } from "@/lib/utils";

const selectClass =
  "h-9 rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

/** Search box plus store, date and sort filters. Everything lives in the URL. */
export function FilterBar({
  filters,
  stores,
  placeholder,
  showSort = false,
}: {
  filters: Filters;
  stores: string[];
  placeholder: string;
  showSort?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(filters.q);

  function update(changes: Partial<Filters>) {
    const next = { ...filters, ...changes };
    const params = new URLSearchParams();
    if (next.q) params.set("q", next.q);
    if (next.store) params.set("store", next.store);
    if (next.range !== "any") params.set("range", next.range);
    if (next.range === "custom") {
      if (next.from) params.set("from", next.from);
      if (next.to) params.set("to", next.to);
    }
    if (showSort && next.sort !== "newest") params.set("sort", next.sort);
    const query = params.toString();
    startTransition(() => router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false }));
  }

  // Search as you type, after a short pause.
  useEffect(() => {
    if (q.trim() === filters.q) return;
    const t = setTimeout(() => update({ q: q.trim() }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const active = filters.q || filters.store || filters.range !== "any";

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={placeholder}
          className="h-11 pl-9 text-base"
          aria-label="Search"
          autoFocus={false}
        />
        {pending && (
          <div className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-muted-foreground" />
        )}
      </div>
      <div className={cn("flex flex-wrap items-center gap-2", pending && "opacity-70")}>
        <select
          aria-label="Store"
          className={selectClass}
          value={filters.store ?? ""}
          onChange={(e) => update({ store: e.target.value || null })}
        >
          <option value="">All stores</option>
          {stores.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          aria-label="Date"
          className={selectClass}
          value={filters.range}
          onChange={(e) => update({ range: e.target.value as Filters["range"] })}
        >
          {Object.entries(DATE_RANGES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        {filters.range === "custom" && (
          <>
            <Input
              type="date"
              aria-label="From"
              className="h-9 w-auto"
              defaultValue={filters.from ?? ""}
              onChange={(e) => update({ from: e.target.value || null })}
            />
            <span className="text-sm text-muted-foreground">to</span>
            <Input
              type="date"
              aria-label="To"
              className="h-9 w-auto"
              defaultValue={filters.to ?? ""}
              onChange={(e) => update({ to: e.target.value || null })}
            />
          </>
        )}
        {showSort && (
          <select
            aria-label="Sort"
            className={selectClass}
            value={filters.sort}
            onChange={(e) => update({ sort: e.target.value as Filters["sort"] })}
          >
            {Object.entries(ITEM_SORTS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        )}
        {active && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setQ("");
              update({ q: "", store: null, range: "any", from: null, to: null });
            }}
          >
            <X /> Clear
          </Button>
        )}
      </div>
    </div>
  );
}
