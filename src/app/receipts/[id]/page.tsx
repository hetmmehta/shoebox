import { ChevronLeft, Pencil, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/empty-state";
import { DeleteReceiptButton } from "@/components/item-actions";
import { PendingRefresher } from "@/components/pending-refresher";
import { ProductThumb, StoreBadge } from "@/components/product-thumb";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { formatDay, formatMoney } from "@/lib/money";
import { getReceipt } from "@/lib/queries";

export const metadata: Metadata = { title: "Receipt" };

export default function ReceiptPage(props: PageProps<"/receipts/[id]">) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <ReceiptDetail params={props.params} />
    </Suspense>
  );
}

async function ReceiptDetail({ params }: { params: PageProps<"/receipts/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const receipt = await getReceipt(id);
  if (!receipt) notFound();
  const money = (cents: number | null) => formatMoney(cents, receipt.currency);
  const itemsTotal = receipt.items.reduce((s, i) => s + i.priceCents, 0);

  return (
    <div className="space-y-6">
      <PendingRefresher active={receipt.items.some((i) => i.imageStatus === "PENDING")} />
      <Link href="/receipts" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> Receipts
      </Link>

      <div className="flex flex-wrap items-center gap-4">
        <StoreBadge name={receipt.storeName} size={56} />
        {/* basis-56: when the title gets narrower than this, Edit/Delete wrap onto their own line. */}
        <div className="min-w-0 flex-1 basis-56">
          <h1 className="text-2xl font-semibold tracking-tight break-words">{receipt.storeName}</h1>
          <p className="text-sm text-muted-foreground">
            {formatDay(receipt.purchasedAt, "long")}
            {receipt.storeLocation && ` · ${receipt.storeLocation}`}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href={`/receipts/${receipt.id}/edit`} className={buttonVariants({ variant: "outline" })}>
            <Pencil /> Edit
          </Link>
          <DeleteReceiptButton id={receipt.id} />
        </div>
      </div>

      {/* grid-cols-1 (minmax(0,1fr)) so long item names truncate instead of widening the page on phones. */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-4">
          <ul className="divide-y rounded-xl border bg-card">
            {receipt.items.map((item) => (
              <li key={item.id}>
                <Link href={`/items/${item.id}`} className="flex items-center gap-3 px-3 py-3 hover:bg-muted/50 sm:px-4">
                  <ProductThumb item={item} size={48} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{item.name}</p>
                    <p className="truncate font-mono text-xs text-muted-foreground">{item.rawName}</p>
                  </div>
                  <div className="text-right">
                    <p className="tabular-nums">{money(item.priceCents)}</p>
                    {item.quantity !== 1 && <p className="text-xs text-muted-foreground">× {item.quantity}</p>}
                  </div>
                </Link>
              </li>
            ))}
            {receipt.items.length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">No items on this receipt.</li>}
          </ul>

          <dl className="space-y-1.5 rounded-xl border bg-card p-4 text-sm">
            {receipt.subtotalCents != null && <Row label="Subtotal" value={money(receipt.subtotalCents)} />}
            {receipt.taxCents != null && <Row label="Tax" value={money(receipt.taxCents)} />}
            <Row label="Total" value={money(receipt.totalCents ?? itemsTotal)} bold />
          </dl>
          {receipt.extractedBy === "CLAUDE" && (
            <Badge variant="secondary">
              <Sparkles /> Read by AI
            </Badge>
          )}
        </div>

        {receipt.image && (
          <a href={`/api/receipt-images/${receipt.image.id}`} target="_blank" rel="noreferrer" className="block self-start rounded-xl border bg-card p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/receipt-images/${receipt.image.id}`} alt="Scanned receipt" className="mx-auto max-h-[75vh] rounded-lg object-contain" />
          </a>
        )}
      </div>
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={bold ? "flex justify-between border-t pt-1.5 font-semibold" : "flex justify-between text-muted-foreground"}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
