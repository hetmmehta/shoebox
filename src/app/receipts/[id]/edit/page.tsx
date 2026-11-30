import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/empty-state";
import { ReceiptForm } from "@/components/receipt-form";
import { getReceipt, receiptToDraft } from "@/lib/queries";

export const metadata: Metadata = { title: "Edit receipt" };

export default function EditReceiptPage(props: PageProps<"/receipts/[id]/edit">) {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Edit receipt</h1>
      <Suspense fallback={<ListSkeleton />}>
        <Editor params={props.params} />
      </Suspense>
    </div>
  );
}

async function Editor({ params }: { params: PageProps<"/receipts/[id]/edit">["params"] }) {
  await connection();
  const { id } = await params;
  const receipt = await getReceipt(id);
  if (!receipt) notFound();
  return <ReceiptForm initial={receiptToDraft(receipt)} cancelHref={`/receipts/${id}`} />;
}
