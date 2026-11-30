import { Search } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyState, ListSkeleton } from "@/components/empty-state";
import { FilterBar } from "@/components/filter-bar";
import { PendingRefresher } from "@/components/pending-refresher";
import { ProductThumb } from "@/components/product-thumb";
import { hasActiveFilters, parseFilters } from "@/lib/filters";
import { formatDay, formatMoney } from "@/lib/money";
import { listStores, searchItems } from "@/lib/queries";

export default function ItemsPage(props: PageProps<"/">) {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Everything you&apos;ve bought</h1>
        <p className="text-sm text-muted-foreground">Search any item across all your receipts.</p>
      </div>
      <Suspense fallback={<ListSkeleton />}>
        <ItemResults searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function ItemResults({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  await connection();
  const filters = parseFilters(await searchParams);
  const [stores, { items, count, totalCents }] = await Promise.all([listStores(), searchItems(filters)]);

  if (stores.length === 0) {
    return (
      <EmptyState
        icon={<Search />}
        title="No receipts yet"
        body="Scan a receipt and every item on it becomes searchable, with product photos where we can find them."
      />
    );
  }

  const currency = items[0]?.receipt.currency ?? "USD";
  return (
    <div className="space-y-4">
      <FilterBar filters={filters} stores={stores} placeholder="Search items, brands, barcodes…" showSort />
      <PendingRefresher active={items.some((i) => i.imageStatus === "PENDING")} />

      {hasActiveFilters(filters) && (
        <p className="text-sm text-muted-foreground">
          {count} item{count === 1 ? "" : "s"} · {formatMoney(totalCents, currency)} spent
          {count > items.length && ` · showing first ${items.length}`}
        </p>
      )}

      {items.length === 0 ? (
        <EmptyState icon={<Search />} title="Nothing found" body="Try a different word, or clear the filters." showScan={false} />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {items.map((item) => (
            <li key={item.id}>
              <Link href={`/items/${item.id}`} className="flex items-center gap-3 px-3 py-3 hover:bg-muted/50 sm:px-4">
                <ProductThumb item={item} size={52} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{item.name}</p>
                  {item.rawName.toLowerCase() !== item.name.toLowerCase() && (
                    <p className="truncate font-mono text-xs text-muted-foreground">{item.rawName}</p>
                  )}
                  <p className="truncate text-xs text-muted-foreground">
                    {item.receipt.storeName} · {formatDay(item.receipt.purchasedAt)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="tabular-nums">{formatMoney(item.priceCents, item.receipt.currency)}</p>
                  {item.quantity !== 1 && <p className="text-xs text-muted-foreground">× {item.quantity}</p>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
