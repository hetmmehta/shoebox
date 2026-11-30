import { z } from "zod";

export const CATEGORIES = [
  "Produce",
  "Meat & Seafood",
  "Dairy & Eggs",
  "Bakery",
  "Pantry",
  "Frozen",
  "Beverages",
  "Snacks",
  "Household",
  "Personal Care",
  "Health",
  "Baby",
  "Pet",
  "Electronics",
  "Clothing",
  "Home & Garden",
  "Dining",
  "Other",
] as const;

export const draftItemSchema = z.object({
  /** Set when editing an item that's already saved. */
  id: z.string().optional(),
  rawName: z.string(),
  name: z.string(),
  brand: z.string().nullable(),
  category: z.string().nullable(),
  quantity: z.number().positive(),
  unitPriceCents: z.number().int().nullable(),
  priceCents: z.number().int(),
  code: z.string().nullable(),
});

/** What the review form edits: extracted from a scan, or loaded from a saved receipt. */
export const receiptDraftSchema = z.object({
  receiptId: z.string().optional(),
  imageId: z.string().nullable(),
  storeName: z.string(),
  storeLocation: z.string().nullable(),
  /** Calendar day, YYYY-MM-DD. */
  purchasedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  currency: z.string().length(3),
  subtotalCents: z.number().int().nullable(),
  taxCents: z.number().int().nullable(),
  totalCents: z.number().int().nullable(),
  rawText: z.string(),
  extractedBy: z.enum(["CLAUDE", "TESSERACT", "MANUAL"]),
  items: z.array(draftItemSchema),
  /** Notes for the reviewer (e.g. "Read with basic OCR"); not saved. */
  warnings: z.array(z.string()),
});

export type ReceiptDraft = z.infer<typeof receiptDraftSchema>;
export type DraftItem = z.infer<typeof draftItemSchema>;

/** True when the items don't add up to the subtotal (or total less tax): probably a missed line. */
export function itemsLookIncomplete(draft: ReceiptDraft): boolean {
  const expected =
    draft.subtotalCents ?? (draft.totalCents != null ? draft.totalCents - (draft.taxCents ?? 0) : null);
  if (expected == null || expected <= 0) return false;
  const sum = draft.items.reduce((s, i) => s + i.priceCents, 0);
  return Math.abs(expected - sum) > 1;
}
