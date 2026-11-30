import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { toCents } from "@/lib/money";
import { CATEGORIES, type ReceiptDraft } from "@/lib/receipt-draft";

const ExtractedReceipt = z.object({
  is_receipt: z.boolean().describe("False if the image isn't a shopping receipt or bill."),
  store_name: z.string().describe("The store or business name, properly capitalized, e.g. 'Walmart'."),
  store_location: z.string().nullable().describe("City / address line if printed, else null."),
  purchased_at: z.string().nullable().describe("Purchase date as YYYY-MM-DD, or null if not visible."),
  currency: z.string().describe("ISO 4217 code inferred from symbols, address or country, e.g. USD, INR, GBP."),
  subtotal: z.number().nullable(),
  tax: z.number().nullable().describe("Total of all tax lines."),
  total: z.number().nullable().describe("The final amount charged."),
  items: z.array(
    z.object({
      raw_name: z.string().describe("The item text exactly as printed, without the price or code."),
      name: z
        .string()
        .describe("A clear, readable product name with abbreviations expanded, e.g. 'GV WHL MLK GAL' → 'Great Value Whole Milk, 1 gal'."),
      brand: z.string().nullable(),
      category: z.enum(CATEGORIES),
      barcode: z.string().nullable().describe("UPC/EAN/item number digits printed on the item's line, else null."),
      quantity: z.number().describe("Count, or weight for items sold by weight. 1 if not shown."),
      unit_price: z.number().nullable(),
      line_total: z.number().describe("What was charged for this line, after any discount applied to it."),
    }),
  ),
});

const SYSTEM_PROMPT = `You read photos of shopping receipts and bills and extract their contents as structured data for a personal receipt archive. People search this archive later for things they bought ("when did I buy that blender, and where?"), so item names must be readable and accurate.

- List every purchased product line, in printed order. Leave out subtotal, tax, total, payment, change, savings summaries and loyalty lines.
- Expand store abbreviations using what you know about the store, e.g. at Walmart "GV" is Great Value, at Costco "KS" is Kirkland Signature. Don't invent details you can't infer; when unsure, stay close to the printed text.
- If a discount or coupon line applies to the item above it, subtract it from that item's line_total rather than listing it separately.
- Amounts are plain numbers in the receipt's currency (3.49, not "$3.49").
- If part of the receipt is cut off or unreadable, extract what you can.`;

export function claudeAvailable(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

/** Reads a receipt photo with Claude's vision model and returns a draft for review. */
export async function extractWithClaude(image: Buffer, mimeType: string): Promise<Omit<ReceiptDraft, "imageId">> {
  const client = new Anthropic();
  const response = await client.beta.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 16000,
    output_config: {
      effort: "medium",
      format: betaZodOutputFormat(ExtractedReceipt),
    },
    // If the request is declined, the API retries it on a fallback model automatically.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: mimeType as "image/jpeg" | "image/png" | "image/webp",
              data: image.toString("base64"),
            },
          },
          { type: "text", text: "Extract this receipt." },
        ],
      },
    ],
  });

  if (response.stop_reason === "refusal") throw new Error("Claude declined to read this image");
  const out = response.parsed_output;
  if (!out) throw new Error(`Claude returned no usable data (stop reason: ${response.stop_reason})`);
  if (!out.is_receipt) throw new NotAReceiptError();

  const day = out.purchased_at && /^\d{4}-\d{2}-\d{2}$/.test(out.purchased_at) ? out.purchased_at : null;
  return {
    storeName: out.store_name,
    storeLocation: out.store_location,
    purchasedAt: day ?? new Date().toISOString().slice(0, 10),
    currency: /^[A-Z]{3}$/.test(out.currency) ? out.currency : "USD",
    subtotalCents: toCents(out.subtotal),
    taxCents: toCents(out.tax),
    totalCents: toCents(out.total),
    rawText: "",
    extractedBy: "CLAUDE",
    items: out.items.map((item) => ({
      rawName: item.raw_name,
      name: item.name,
      brand: item.brand,
      category: item.category,
      quantity: item.quantity > 0 ? item.quantity : 1,
      unitPriceCents: toCents(item.unit_price),
      priceCents: toCents(item.line_total) ?? 0,
      code: item.barcode?.replace(/\D/g, "") || null,
    })),
    warnings: day ? [] : ["No date found on the receipt, so today's date was used."],
  };
}

export class NotAReceiptError extends Error {
  constructor() {
    super("That doesn't look like a receipt. Try a clearer photo of the whole receipt.");
  }
}
