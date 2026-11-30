"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import sharp from "sharp";
import { prisma } from "@/lib/db";
import { extractReceipt, normalizeImage, NotAReceiptError } from "@/lib/extract";
import { lookUpPendingImages } from "@/lib/image-jobs";
import { dayToDate } from "@/lib/money";
import { receiptDraftSchema, type ReceiptDraft } from "@/lib/receipt-draft";

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

export type ScanResult = { ok: true; draft: ReceiptDraft } | { ok: false; error: string };

/** Stores the photo, reads it, and returns a draft for the user to review. Nothing else is saved yet. */
export async function scanReceipt(formData: FormData): Promise<ScanResult> {
  const file = formData.get("image");
  const locale = String(formData.get("locale") ?? "") || undefined;
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a photo of a receipt." };
  if (!file.type.startsWith("image/")) return { ok: false, error: "That file isn't an image." };
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, error: "That photo is too large (8 MB max)." };

  let image: Buffer;
  try {
    image = await normalizeImage(Buffer.from(await file.arrayBuffer()));
  } catch {
    return { ok: false, error: "Couldn't open that image. Try a JPEG or PNG." };
  }

  try {
    const [extracted, stored] = await Promise.all([
      extractReceipt(image, locale),
      prisma.receiptImage.create({ data: { data: new Uint8Array(image), mimeType: "image/jpeg" }, select: { id: true } }),
    ]);
    return { ok: true, draft: { ...extracted, imageId: stored.id } };
  } catch (error) {
    if (error instanceof NotAReceiptError) return { ok: false, error: error.message };
    console.error("Scan failed:", error);
    return { ok: false, error: "Something went wrong reading the receipt. Please try again." };
  }
}

/** A blank draft for typing in a receipt by hand. */
export async function blankDraft(): Promise<ReceiptDraft> {
  return {
    imageId: null,
    storeName: "",
    storeLocation: null,
    purchasedAt: new Date().toISOString().slice(0, 10),
    currency: "USD",
    subtotalCents: null,
    taxCents: null,
    totalCents: null,
    rawText: "",
    extractedBy: "MANUAL",
    items: [],
    warnings: [],
  };
}

export async function saveReceipt(input: ReceiptDraft): Promise<{ error: string } | void> {
  const parsed = receiptDraftSchema.safeParse(input);
  if (!parsed.success) return { error: "Some fields are invalid. Check the amounts and date." };
  const draft = parsed.data;

  const storeName = draft.storeName.trim() || "Unknown Store";
  const items = draft.items
    .map((item, position) => ({ ...item, position, name: item.name.trim() || item.rawName.trim(), rawName: item.rawName.trim() || item.name.trim() }))
    .filter((item) => item.name);

  const fields = {
    storeName,
    storeLocation: draft.storeLocation?.trim() || null,
    purchasedAt: dayToDate(draft.purchasedAt),
    currency: draft.currency.toUpperCase(),
    subtotalCents: draft.subtotalCents,
    taxCents: draft.taxCents,
    totalCents: draft.totalCents,
  };

  const receiptId = await prisma.$transaction(async (tx) => {
    if (!draft.receiptId) {
      const receipt = await tx.receipt.create({
        data: {
          ...fields,
          rawText: draft.rawText,
          extractedBy: draft.extractedBy,
          items: {
            create: items.map((item) => {
              const fresh = { ...item };
              delete fresh.id;
              return fresh;
            }),
          },
        },
      });
      if (draft.imageId) {
        await tx.receiptImage.updateMany({ where: { id: draft.imageId, receiptId: null }, data: { receiptId: receipt.id } });
      }
      return receipt.id;
    }

    // Editing: update kept items, delete removed ones, add new ones.
    const existing = await tx.lineItem.findMany({ where: { receiptId: draft.receiptId } });
    const existingById = new Map(existing.map((i) => [i.id, i]));
    const keptIds = new Set(items.flatMap((i) => (i.id && existingById.has(i.id) ? [i.id] : [])));

    await tx.receipt.update({ where: { id: draft.receiptId }, data: fields });
    await tx.lineItem.deleteMany({ where: { receiptId: draft.receiptId, id: { notIn: [...keptIds] } } });
    for (const { id, ...item } of items) {
      const old = id ? existingById.get(id) : undefined;
      if (old) {
        // A changed name or barcode means the old product photo may be wrong.
        const identityChanged = old.name !== item.name || old.code !== item.code;
        await tx.lineItem.update({
          where: { id: old.id },
          data: {
            ...item,
            ...(identityChanged && old.imageStatus !== "CUSTOM"
              ? { imageStatus: "PENDING", imageUrl: null, productTitle: null }
              : {}),
          },
        });
      } else {
        await tx.lineItem.create({ data: { ...item, receiptId: draft.receiptId! } });
      }
    }
    return draft.receiptId;
  });

  after(lookUpPendingImages);
  redirect(`/receipts/${receiptId}`);
}

export async function deleteReceipt(id: string) {
  await prisma.receipt.delete({ where: { id } });
  redirect("/receipts");
}

/** Clears an item's photo and searches for it again. */
export async function retryItemImage(id: string) {
  await prisma.lineItem.update({
    where: { id },
    data: { imageStatus: "PENDING", imageUrl: null, productTitle: null, customImage: null },
  });
  after(lookUpPendingImages);
  refresh();
}

/** Replaces an item's photo with one the user uploads. */
export async function uploadItemImage(id: string, formData: FormData): Promise<{ error: string } | void> {
  const file = formData.get("image");
  if (!(file instanceof File) || !file.type.startsWith("image/")) return { error: "Choose an image." };
  if (file.size > MAX_UPLOAD_BYTES) return { error: "That photo is too large (8 MB max)." };
  try {
    const data = await sharp(Buffer.from(await file.arrayBuffer()))
      .rotate()
      .resize({ width: 600, height: 600, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toBuffer();
    await prisma.lineItem.update({
      where: { id },
      data: { customImage: new Uint8Array(data), imageStatus: "CUSTOM", imageUrl: `/api/items/${id}/image?v=${Date.now()}` },
    });
  } catch {
    return { error: "Couldn't open that image." };
  }
  refresh();
}

export async function removeItemImage(id: string) {
  await prisma.lineItem.update({
    where: { id },
    // NOT_FOUND keeps the background lookup from putting a photo back.
    data: { customImage: null, imageUrl: null, imageStatus: "NOT_FOUND" },
  });
  refresh();
}
