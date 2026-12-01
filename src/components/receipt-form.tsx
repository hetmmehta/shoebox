"use client";

import { AlertTriangle, Plus, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveReceipt } from "@/app/actions";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoney, parseMoneyInput } from "@/lib/money";
import { CATEGORIES, itemsLookIncomplete, type DraftItem, type ReceiptDraft } from "@/lib/receipt-draft";

/** Review what was read from a scan (or edit a saved receipt) and save it. */
export function ReceiptForm({ initial, cancelHref }: { initial: ReceiptDraft; cancelHref: string }) {
  const [draft, setDraft] = useState(initial);
  const [saving, startSaving] = useTransition();
  // Stable keys for item rows, including ones added in the form.
  const [keys, setKeys] = useState(() => initial.items.map((_, i) => `k${i}`));

  const set = <K extends keyof ReceiptDraft>(key: K, value: ReceiptDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const setItem = (index: number, changes: Partial<DraftItem>) =>
    setDraft((d) => ({ ...d, items: d.items.map((item, i) => (i === index ? { ...item, ...changes } : item)) }));
  const removeItem = (index: number) => {
    setDraft((d) => ({ ...d, items: d.items.filter((_, i) => i !== index) }));
    setKeys((k) => k.filter((_, i) => i !== index));
  };
  const addItem = () => {
    setDraft((d) => ({
      ...d,
      items: [...d.items, { rawName: "", name: "", brand: null, category: null, quantity: 1, unitPriceCents: null, priceCents: 0, code: null }],
    }));
    setKeys((k) => [...k, `n${Date.now()}`]);
  };

  const itemsTotal = draft.items.reduce((s, i) => s + i.priceCents, 0);
  const incomplete = itemsLookIncomplete(draft);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startSaving(async () => {
      const result = await saveReceipt(draft);
      if (result?.error) toast.error(result.error);
    });
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      {draft.imageId && (
        <div className="lg:sticky lg:top-20 lg:self-start">
          <details className="group rounded-xl border bg-card" open>
            <summary className="cursor-pointer px-4 py-3 text-sm font-medium lg:hidden">Show scanned receipt</summary>
            <a href={`/api/receipt-images/${draft.imageId}`} target="_blank" rel="noreferrer" className="block p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/receipt-images/${draft.imageId}`}
                alt="Scanned receipt"
                className="mx-auto max-h-[70vh] w-auto rounded-lg object-contain"
              />
            </a>
          </details>
        </div>
      )}

      <div className={draft.imageId ? "space-y-6" : "space-y-6 lg:col-span-2"}>
        {draft.warnings.length > 0 && (
          <div className="space-y-1 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
            {draft.warnings.map((w) => (
              <p key={w} className="flex gap-2">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {w}
              </p>
            ))}
          </div>
        )}

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Store & date</CardTitle>
            {draft.extractedBy === "CLAUDE" && (
              <Badge variant="secondary">
                <Sparkles /> Read by AI
              </Badge>
            )}
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Store" className="sm:col-span-2">
              <Input value={draft.storeName} onChange={(e) => set("storeName", e.target.value)} placeholder="e.g. Walmart" required />
            </Field>
            <Field label="Location">
              <Input value={draft.storeLocation ?? ""} onChange={(e) => set("storeLocation", e.target.value || null)} placeholder="Optional" />
            </Field>
            <Field label="Date">
              <Input type="date" value={draft.purchasedAt} onChange={(e) => e.target.value && set("purchasedAt", e.target.value)} required />
            </Field>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Items ({draft.items.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            {draft.items.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">No items yet.</p>}
            <ul className="divide-y">
              {draft.items.map((item, index) => (
                // Phones: the name gets the full first line; price sits beside qty/category below it.
                // Wider screens: name and price share the first line.
                <li key={keys[index]} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 py-3">
                  <div className="col-span-2 min-w-0 space-y-1 sm:col-span-1">
                    <Input
                      value={item.name}
                      onChange={(e) => setItem(index, { name: e.target.value })}
                      placeholder="Item name"
                      aria-label="Item name"
                      className="font-medium"
                    />
                    {item.rawName && item.rawName !== item.name && (
                      <p className="truncate px-1 font-mono text-xs text-muted-foreground">Printed: {item.rawName}</p>
                    )}
                  </div>
                  <div className="col-start-2 row-start-2 flex items-start gap-1 sm:row-start-1">
                    <MoneyInput
                      cents={item.priceCents}
                      onChange={(cents) => setItem(index, { priceCents: cents ?? 0 })}
                      aria-label="Price"
                      className="w-24 text-right tabular-nums"
                    />
                    <Button type="button" variant="ghost" size="icon" onClick={() => removeItem(index)} aria-label="Remove item">
                      <Trash2 />
                    </Button>
                  </div>
                  <div className="col-start-1 row-start-2 flex min-w-0 flex-wrap items-center gap-2 text-sm text-muted-foreground sm:col-span-2">
                    <label className="flex items-center gap-1.5">
                      Qty
                      <Input
                        type="number"
                        min="0"
                        step="any"
                        value={item.quantity}
                        onChange={(e) => setItem(index, { quantity: Number(e.target.value) || 1 })}
                        className="h-7 w-14 sm:w-16"
                      />
                    </label>
                    <select
                      aria-label="Category"
                      value={item.category ?? ""}
                      onChange={(e) => setItem(index, { category: e.target.value || null })}
                      className="h-7 max-w-full min-w-0 rounded-md border border-input bg-background px-1.5 text-sm dark:bg-input/30"
                    >
                      <option value="">No category</option>
                      {CATEGORIES.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                    {item.code && <span className="font-mono text-xs break-all">#{item.code}</span>}
                  </div>
                </li>
              ))}
            </ul>
            <Button type="button" variant="outline" onClick={addItem} className="w-full">
              <Plus /> Add item
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Totals</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <Field label="Subtotal">
                <MoneyInput cents={draft.subtotalCents} onChange={(c) => set("subtotalCents", c)} />
              </Field>
              <Field label="Tax">
                <MoneyInput cents={draft.taxCents} onChange={(c) => set("taxCents", c)} />
              </Field>
              <Field label="Total">
                <MoneyInput cents={draft.totalCents} onChange={(c) => set("totalCents", c)} />
              </Field>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Items add up to</span>
              <span className="tabular-nums">{formatMoney(itemsTotal, draft.currency)}</span>
            </div>
            {incomplete && (
              <p className="flex gap-2 text-sm text-amber-700 dark:text-amber-400">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                The items don&apos;t add up to the receipt&apos;s subtotal. A line may have been missed. Compare with the scan.
              </p>
            )}
            <Field label="Currency" className="w-28">
              <Input
                value={draft.currency}
                maxLength={3}
                onChange={(e) => set("currency", e.target.value.toUpperCase())}
                className="uppercase"
              />
            </Field>
          </CardContent>
        </Card>

        <div className="sticky bottom-0 -mx-4 flex justify-end gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
          <Link href={cancelHref} className={buttonVariants({ variant: "outline", size: "lg" })}>
            Cancel
          </Link>
          <Button type="submit" size="lg" disabled={saving}>
            {saving ? "Saving…" : "Save receipt"}
          </Button>
        </div>
      </div>
    </form>
  );
}

function Field({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <Label className="mb-1.5 block text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

/** A money field that lets you type freely ("3.", "3,5") and reports cents. */
function MoneyInput({
  cents,
  onChange,
  ...props
}: { cents: number | null; onChange: (cents: number | null) => void } & Omit<React.ComponentProps<"input">, "onChange" | "value">) {
  const [text, setText] = useState(cents == null ? "" : (cents / 100).toFixed(2));
  return (
    <Input
      inputMode="decimal"
      placeholder="0.00"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        onChange(parseMoneyInput(e.target.value));
      }}
      onBlur={() => setText(cents == null ? "" : (cents / 100).toFixed(2))}
      {...props}
    />
  );
}
