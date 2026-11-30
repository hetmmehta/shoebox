import { expandItemName } from "@/lib/extract/item-names";

/**
 * Finds a product photo for a receipt item in the free Open Food Facts databases
 * (food, beauty and household products; no API key needed).
 *
 * A printed barcode (Walmart, Target and many others print one per item) is an exact match.
 * Without one it falls back to a text search on the item's name, which is a best guess.
 */

export type LookupOutcome =
  | { status: "found"; imageUrl: string; title: string | null }
  | { status: "not_found" }
  | { status: "failed" };

const USER_AGENT = "Shoebox/1.0 (receipt organizer)";
const PRODUCT_HOSTS = ["world.openfoodfacts.org", "world.openbeautyfacts.org", "world.openproductsfacts.org"];

/** Open Food Facts allows about 10 searches a minute; barcode reads are far less limited. */
const SEARCH_SPACING_MS = 6500;
let lastSearch = 0;

export async function findProductImage(item: {
  name: string;
  rawName: string;
  brand: string | null;
  code: string | null;
}): Promise<LookupOutcome> {
  let networkError = false;

  if (item.code) {
    for (const candidate of barcodeCandidates(item.code)) {
      const outcome = await productByBarcode(candidate);
      if (outcome.status === "found") return outcome;
      if (outcome.status === "failed") networkError = true;
    }
  }

  const query = searchQuery(item);
  if (query.split(" ").length >= 1 && query.length >= 3) {
    const outcome = await search(query);
    if (outcome.status === "found") return outcome;
    if (outcome.status === "failed") networkError = true;
  }
  return networkError ? { status: "failed" } : { status: "not_found" };
}

// MARK: - Barcodes

/**
 * Receipts often print a UPC without its check digit (Walmart prints 12 digits: a leading 0
 * plus the 11-digit UPC body). Try the code as printed and with a computed check digit.
 */
export function barcodeCandidates(code: string): string[] {
  const digits = code.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 14) return [];
  // Produce codes (PLUs) like "000000004011" for bananas are padded 4–5 digit numbers, not barcodes.
  if (digits.replace(/^0+/, "").length <= 6) return [];
  const candidates = [digits];
  if (digits.length < 13) candidates.push(digits + checkDigit(digits));
  if (digits.startsWith("0")) {
    const trimmed = digits.slice(1);
    candidates.push(trimmed + checkDigit(trimmed));
  }
  return [...new Set(candidates)].filter((c) => c.length >= 8);
}

/** GS1 check digit (UPC / EAN): weights 3,1,3,1... from the right. */
export function checkDigit(body: string): number {
  const sum = [...body].reverse().reduce((total, ch, i) => total + Number(ch) * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10;
}

async function productByBarcode(barcode: string): Promise<LookupOutcome> {
  let failed = false;
  for (const host of PRODUCT_HOSTS) {
    const json = await fetchJSON(
      `https://${host}/api/v2/product/${barcode}.json?fields=product_name,brands,image_front_url,image_url`,
    );
    if (!json) {
      failed = true;
      continue;
    }
    const product = json.status === 1 ? (json.product as Record<string, unknown>) : null;
    const imageUrl = product && ((product.image_front_url as string) || (product.image_url as string));
    if (product && imageUrl) {
      const name = String(product.product_name ?? "").trim();
      const brand = String(product.brands ?? "").split(",")[0].trim();
      const title = name ? (brand && !name.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${name}` : name) : null;
      return { status: "found", imageUrl, title };
    }
  }
  return failed ? { status: "failed" } : { status: "not_found" };
}

// MARK: - Text search

const NOISE = new Set(["oz", "lb", "lbs", "each", "pack", "count", "gallon", "gal", "quart", "pint", "dozen", "ct", "pk", "fl", "ml", "l", "g", "kg"]);

export function searchQuery(item: { name: string; rawName: string; brand: string | null }): string {
  const base = item.name && item.name !== item.rawName ? item.name : expandItemName(item.rawName);
  const words = `${item.brand && !base.toLowerCase().includes(item.brand.toLowerCase()) ? item.brand + " " : ""}${base}`
    .split(/[\s,()]+/)
    .filter((w) => w.length > 1 && /\p{L}/u.test(w) && !NOISE.has(w.toLowerCase()));
  return words.join(" ");
}

async function search(query: string): Promise<LookupOutcome> {
  const wait = SEARCH_SPACING_MS - (Date.now() - lastSearch);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastSearch = Date.now();

  const url = new URL("https://search.openfoodfacts.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("page_size", "5");
  url.searchParams.set("fields", "code,product_name,brands");
  const json = await fetchJSON(url.toString());
  if (!json) return { status: "failed" };

  // Take the hit sharing the most words with the query, so "milk" doesn't come back as cheese.
  const queryWords = new Set(query.toLowerCase().split(" "));
  let best: { score: number; code: string } | null = null;
  for (const hit of (json.hits as Record<string, unknown>[]) ?? []) {
    if (typeof hit.code !== "string") continue;
    const brands = Array.isArray(hit.brands) ? hit.brands.join(" ") : String(hit.brands ?? "");
    const words = new Set(`${hit.product_name ?? ""} ${brands.replace(/\b\w\w:/g, "")}`.toLowerCase().split(/[^\p{L}\p{N}]+/u));
    const score = [...queryWords].filter((w) => words.has(w)).length;
    if (!best || score > best.score) best = { score, code: hit.code };
  }
  if (!best || best.score < Math.min(2, queryWords.size)) return { status: "not_found" };
  return productByBarcode(best.code);
}

async function fetchJSON(url: string): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(20_000) });
    // The product API answers unknown barcodes with a 404 and a JSON "not found" body.
    if (!res.ok && res.status !== 404) return null;
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}
