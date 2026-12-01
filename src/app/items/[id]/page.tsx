import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/empty-state";
import { ItemPhotoActions } from "@/components/item-actions";
import { PendingRefresher } from "@/components/pending-refresher";
import { ProductThumb } from "@/components/product-thumb";
import { formatDay, formatMoney } from "@/lib/money";
import { getItem } from "@/lib/queries";

export const metadata: Metadata = { title: "Item" };

export default function ItemPage(props: PageProps<"/items/[id]">) {
  return (
    <Suspense fallback={<ListSkeleton rows={3} />}>
      <ItemDetail params={props.params} />
    </Suspense>
  );
}

async function ItemDetail({ params }: { params: PageProps<"/items/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const result = await getItem(id);
  if (!result) notFound();
  const { item, others } = result;
  const money = (cents: number) => formatMoney(cents, item.receipt.currency);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PendingRefresher active={item.imageStatus === "PENDING"} />
      <Link href="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> All items
      </Link>

      <div className="flex flex-col items-center gap-4 text-center">
        <ProductThumb item={item} size={220} className="rounded-2xl" />
        <div className="w-full min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">{item.name}</h1>
          <p className="font-mono text-sm text-muted-foreground wrap-anywhere">{item.rawName}</p>
        </div>
        <ItemPhotoActions id={item.id} hasImage={Boolean(item.imageUrl)} />
        {item.imageStatus === "FOUND" && (
          <p className="text-xs text-muted-foreground">
            {item.productTitle && <>Matched “{item.productTitle}”. </>}
            Photo from{" "}
            <a href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer" className="underline">
              Open Food Facts
            </a>
            . It may not be the exact product.
          </p>
        )}
      </div>

      <dl className="divide-y rounded-xl border bg-card text-sm">
        <Row label="Price" value={money(item.priceCents)} />
        {item.quantity !== 1 && <Row label="Quantity" value={String(item.quantity)} />}
        {item.quantity !== 1 && <Row label="Each" value={money(item.unitPriceCents ?? Math.round(item.priceCents / item.quantity))} />}
        {item.brand && <Row label="Brand" value={item.brand} />}
        {item.category && <Row label="Category" value={item.category} />}
        {item.code && <Row label="Barcode / item #" value={item.code} mono />}
        <Link href={`/receipts/${item.receipt.id}`} className="flex justify-between gap-4 px-4 py-3 hover:bg-muted/50">
          <dt className="shrink-0 text-muted-foreground">Bought at</dt>
          <dd className="text-right font-medium text-primary">
            {item.receipt.storeName}, {formatDay(item.receipt.purchasedAt)} →
          </dd>
        </Link>
      </dl>

      {others.length > 0 && (
        <section className="space-y-2">
          <h2 className="px-1 text-sm font-medium">Other times you bought this</h2>
          <ul className="divide-y rounded-xl border bg-card text-sm">
            {others.map((o) => (
              <li key={o.id}>
                <Link href={`/items/${o.id}`} className="flex justify-between gap-4 px-4 py-3 hover:bg-muted/50">
                  <span className="min-w-0">
                    {o.receipt.storeName} <span className="text-muted-foreground">· {formatDay(o.receipt.purchasedAt)}</span>
                  </span>
                  <span className="tabular-nums">{formatMoney(o.priceCents, o.receipt.currency)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-4 px-4 py-3">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className={mono ? "min-w-0 font-mono break-all" : "min-w-0 text-right break-words"}>{value}</dd>
    </div>
  );
}
