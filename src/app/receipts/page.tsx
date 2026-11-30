import { ReceiptText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyState, ListSkeleton } from "@/components/empty-state";
import { FilterBar } from "@/components/filter-bar";
import { StoreBadge } from "@/components/product-thumb";
import { parseFilters } from "@/lib/filters";
import { formatDay, formatMoney } from "@/lib/money";
import { listStores, searchReceipts } from "@/lib/queries";

export const metadata: Metadata = { title: "Receipts" };

export default function ReceiptsPage(props: PageProps<"/receipts">) {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Receipts</h1>
      <Suspense fallback={<ListSkeleton />}>
        <ReceiptList searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function ReceiptList({ searchParams }: { searchParams: PageProps<"/receipts">["searchParams"] }) {
  await connection();
  const filters = parseFilters(await searchParams);
  const [stores, receipts] = await Promise.all([listStores(), searchReceipts(filters)]);

  if (stores.length === 0) {
    return <EmptyState icon={<ReceiptText />} title="No receipts yet" body="Scanned receipts show up here, grouped by month." />;
  }

  // Group by month, newest first.
  const months = new Map<string, typeof receipts>();
  for (const r of receipts) {
    const key = r.purchasedAt.toISOString().slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), r]);
  }

  return (
    <div className="space-y-6">
      <FilterBar filters={filters} stores={stores} placeholder="Search stores or items…" />
      {receipts.length === 0 && (
        <EmptyState icon={<ReceiptText />} title="No matching receipts" body="Try a different search, or clear the filters." showScan={false} />
      )}
      {[...months].map(([month, list]) => {
        const label = new Date(`${month}-15T12:00:00Z`).toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
        const spent = list.reduce((s, r) => s + (r.totalCents ?? 0), 0);
        return (
          <section key={month} className="space-y-2">
            <div className="flex items-baseline justify-between px-1 text-sm">
              <h2 className="font-medium">{label}</h2>
              <span className="text-muted-foreground tabular-nums">{formatMoney(spent, list[0].currency)}</span>
            </div>
            <ul className="divide-y rounded-xl border bg-card">
              {list.map((r) => (
                <li key={r.id}>
                  <Link href={`/receipts/${r.id}`} className="flex items-center gap-3 px-3 py-3 hover:bg-muted/50 sm:px-4">
                    <StoreBadge name={r.storeName} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{r.storeName}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatDay(r.purchasedAt)} · {r._count.items} item{r._count.items === 1 ? "" : "s"}
                      </p>
                    </div>
                    <span className="tabular-nums">{formatMoney(r.totalCents, r.currency)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
