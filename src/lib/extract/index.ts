import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import sharp from "sharp";
import { createWorker } from "tesseract.js";
import { toCents } from "@/lib/money";
import type { ReceiptDraft } from "@/lib/receipt-draft";
import { claudeAvailable, extractWithClaude, NotAReceiptError } from "./claude";
import { expandItemName } from "./item-names";
import { localePrefersDayFirst, parseReceipt } from "./parser";

export { NotAReceiptError };

/** Straightens (EXIF rotation) and shrinks a phone photo for storage and OCR. */
export async function normalizeImage(input: Buffer): Promise<Buffer> {
  return sharp(input)
    .rotate()
    .resize({ width: 2000, height: 3000, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 85 })
    .toBuffer();
}

/**
 * Reads a receipt: Claude when an API key is configured, free Tesseract OCR otherwise
 * (or when the Claude call fails).
 */
export async function extractReceipt(image: Buffer, locale?: string): Promise<Omit<ReceiptDraft, "imageId">> {
  if (claudeAvailable()) {
    try {
      return await extractWithClaude(image, "image/jpeg");
    } catch (error) {
      if (error instanceof NotAReceiptError) throw error;
      console.error("Claude extraction failed, falling back to Tesseract:", describe(error));
      const draft = await extractWithTesseract(image, locale);
      draft.warnings.unshift("AI reading wasn't available, so basic OCR was used. Check the items carefully.");
      return draft;
    }
  }
  return extractWithTesseract(image, locale);
}

async function extractWithTesseract(image: Buffer, locale?: string): Promise<Omit<ReceiptDraft, "imageId">> {
  // Tesseract reads best at roughly 30px-tall characters, in high-contrast grayscale.
  const { width = 0 } = await sharp(image).metadata();
  const prepared = await sharp(image)
    .resize({ width: Math.max(width, 1800) })
    .grayscale()
    .normalize()
    .sharpen()
    .png()
    .toBuffer();
  const worker = await createWorker("eng");
  let text: string;
  try {
    ({ data: { text } } = await worker.recognize(prepared));
  } finally {
    await worker.terminate();
  }

  const lines = text.split("\n");
  const parsed = parseReceipt(lines, { dayFirst: localePrefersDayFirst(locale) });
  const warnings = ["Read with basic OCR. Add an Anthropic API key for much better results."];
  if (!parsed.date) warnings.push("No date found on the receipt, so today's date was used.");
  if (parsed.items.length === 0) warnings.push("No items could be read. You can add them by hand.");

  return {
    storeName: parsed.storeName ?? "",
    storeLocation: null,
    purchasedAt: parsed.date ?? new Date().toISOString().slice(0, 10),
    currency: guessCurrency(text, locale),
    subtotalCents: toCents(parsed.subtotal),
    taxCents: toCents(parsed.tax),
    totalCents: toCents(parsed.total),
    rawText: text,
    extractedBy: "TESSERACT",
    items: parsed.items.map((item) => ({
      rawName: item.name,
      name: expandItemName(item.name),
      brand: null,
      category: null,
      quantity: item.quantity,
      unitPriceCents: null,
      priceCents: toCents(item.price) ?? 0,
      code: item.code,
    })),
    warnings,
  };
}

function guessCurrency(text: string, locale?: string): string {
  if (text.includes("₹") || /\b(rs\.?|inr|gstin)\b/i.test(text)) return "INR";
  if (text.includes("£")) return "GBP";
  if (text.includes("€")) return "EUR";
  const region = locale?.split("-")[1]?.toUpperCase();
  const byRegion: Record<string, string> = { IN: "INR", GB: "GBP", CA: "CAD", AU: "AUD", DE: "EUR", FR: "EUR" };
  return (region && byRegion[region]) || "USD";
}

function describe(error: unknown): string {
  if (error instanceof Anthropic.APIError) return `${error.status ?? "network"} ${error.message}`;
  return error instanceof Error ? error.message : String(error);
}
