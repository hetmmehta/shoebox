import { titleCase } from "./item-names";

export interface ParsedItem {
  name: string;
  price: number;
  quantity: number;
  code: string | null;
}

export interface ParsedReceipt {
  storeName: string | null;
  /** YYYY-MM-DD */
  date: string | null;
  subtotal: number | null;
  tax: number | null;
  total: number | null;
  items: ParsedItem[];
}

export interface ParserOptions {
  /** Whether "03/04/26" means 3 April (true) or March 4 (false). */
  dayFirst?: boolean;
  now?: Date;
}

/**
 * Rule-based receipt parser for plain OCR text (one printed row per line).
 * Used when Claude isn't available. Aims for "mostly right"; the review screen catches the rest.
 */
export function parseReceipt(rawLines: string[], options: ParserOptions = {}): ParsedReceipt {
  const dayFirst = options.dayFirst ?? false;
  const now = options.now ?? new Date();
  const lines = rawLines.map(normalize).filter(Boolean);

  const result: ParsedReceipt = {
    storeName: findStoreName(lines),
    date: null,
    subtotal: null,
    tax: null,
    total: null,
    items: [],
  };
  for (const line of lines) {
    result.date = findDate(line, dayFirst, now);
    if (result.date) break;
  }

  const totals: number[] = [];
  let pendingName: string | null = null;

  for (const line of lines) {
    const price = trailingPrice(line);
    const kind = summaryKind(line.toLowerCase());

    if (kind) {
      if (price) {
        if (kind === "subtotal") result.subtotal = price.value;
        else if (kind === "tax") result.tax = (result.tax ?? 0) + price.value;
        else if (kind === "total") totals.push(price.value);
      }
      pendingName = null;
      continue;
    }

    const qty = quantityLine(line);
    if (qty) {
      const lineTotal = qty.lineTotal ?? round2(qty.quantity * qty.unitPrice);
      const last = result.items[result.items.length - 1];
      if (pendingName) {
        result.items.push({ name: pendingName, price: lineTotal, quantity: qty.quantity, code: null });
      } else if (last) {
        last.quantity = qty.quantity;
        last.price = lineTotal;
      }
      pendingName = null;
      continue;
    }

    if (price && !price.negative) {
      const item = cleanItem(line.slice(0, price.index));
      if (item) {
        result.items.push({ ...item, price: price.value });
        pendingName = null;
        continue;
      }
    }
    // A name on its own line, with "2 @ 1.99  3.98" on the next.
    pendingName = !price && letterCount(line) >= 3 && !findDate(line, dayFirst, now) ? (cleanItem(line)?.name ?? null) : null;
  }

  result.total = totals.length ? Math.max(...totals) : null;
  if (result.total == null && result.subtotal != null) {
    result.total = round2(result.subtotal + (result.tax ?? 0));
  }
  return result;
}

// MARK: - Lines

const round2 = (n: number) => Math.round(n * 100) / 100;

export function normalize(line: string): string {
  return line.replace(/\s+/g, " ").trim();
}

function letterCount(s: string): number {
  return (s.match(/\p{L}/gu) ?? []).length;
}

/**
 * A price at the end of a line: "4.99", "$4.99", "4,99", "1,234.56", "4.99-", "-4.99",
 * optionally followed by a tax flag such as "N", "T", "X" or "NF".
 */
export function trailingPrice(line: string): { value: number; negative: boolean; index: number } | null {
  const m = /(?:^|\s)(-)?[$€£₹]?\s?(\d{1,3}(?:[,.]\d{3})+|\d+)[.,](\d{2})(-)?(?:\s+[A-Z*]{1,2})?$/.exec(line);
  if (!m) return null;
  const value = Number.parseFloat(`${m[2].replace(/\D/g, "")}.${m[3]}`);
  return { value, negative: Boolean(m[1] || m[4]), index: m.index };
}

type SummaryKind = "subtotal" | "tax" | "total" | "other";

/** Lines that aren't products: totals, tax, payment, change, savings, loyalty points... */
export function summaryKind(lower: string): SummaryKind | null {
  if (/\bsub[\s-]?total\b/.test(lower)) return "subtotal";
  if (/\b(you saved|savings|saved|discount|coupon|points|rewards?|items? sold|# ?items|number of items)\b/.test(lower)) return "other";
  if (/\b(sales )?tax\b|\b(hst|gst|pst|cgst|sgst|vat)\b/.test(lower)) return "tax";
  if (/\b(grand )?total\b|\bbalance due\b|\bamount due\b|\btotal due\b/.test(lower)) return "total";
  if (/\b(change|cash|visa|mastercard|master card|amex|american express|discover|debit|credit|card #|card no|tend(er)?|payment|paid|auth(orization)?|approv(ed|al)|balance|refund|rounding|gratuity|acct)\b/.test(lower)) return "other";
  return null;
}

/** "2 @ 1.99   3.98", "3 X 0.50", "1.52 lb @ 0.58 /lb  0.88" */
export function quantityLine(line: string): { quantity: number; unitPrice: number; lineTotal: number | null } | null {
  const m =
    /^(\d+(?:[.,]\d+)?)\s*(?:lbs?|kg|g|oz|ea|pcs?)?\s*(?:@|x|X|×)\s*[$€£₹]?(\d+[.,]\d{2})(?:\s*\/\s*[a-zA-Z]+)?(?:\s+[$€£₹]?(\d+[.,]\d{2}))?(?:\s+[A-Z*]{1,2})?$/.exec(line);
  if (!m) return null;
  const num = (s?: string) => (s ? Number.parseFloat(s.replace(",", ".")) : null);
  return { quantity: num(m[1])!, unitPrice: num(m[2])!, lineTotal: num(m[3]) };
}

const TAX_FLAGS = new Set(["N", "T", "X", "F", "NF", "TF", "FN", "O", "S", "B", "E", "*"]);

/** Cleans the text before the price into an item name, pulling out any UPC or item number. */
export function cleanItem(text: string): { name: string; quantity: number; code: string | null } | null {
  let name = text.trim();
  let quantity = 1;

  // "Milk 2 30.00": quantity and unit-price columns (common on Indian and European bills).
  const qtyRate = /\s(\d+(?:\.\d+)?)\s+[$€£₹]?\d+[.,]\d{2}$/.exec(name);
  if (qtyRate) {
    quantity = Number.parseFloat(qtyRate[1]);
    name = name.slice(0, qtyRate.index);
  }

  let tokens = name.split(" ").filter(Boolean);
  let code: string | null = null;
  const startsWithLetterThenNumber = tokens.length > 2 && tokens[0].length === 1 && /^\d+$/.test(tokens[1]);

  tokens = tokens.filter((token) => {
    // "007874235186", "071-08-0510", or Walmart produce codes like "000000004011K"
    const isCode = /^\d[\d-]{4,}[A-Z]?$/.test(token) && token.replace(/\D/g, "").length >= 5;
    if (isCode && !code) code = token.replace(/\D/g, "");
    return !isCode;
  });
  if (startsWithLetterThenNumber) tokens.shift(); // Costco's "E 1234567 KS WATER"
  while (tokens.length > 1 && TAX_FLAGS.has(tokens[tokens.length - 1])) tokens.pop();
  while (tokens.length && !/[\p{L}\p{N}]/u.test(tokens[0])) tokens.shift();

  const cleaned = tokens.join(" ").replace(/^[\s\-*#:.]+|[\s\-*#:.]+$/g, "");
  if (letterCount(cleaned) < 2) return null;
  return { name: cleaned, quantity, code };
}

// MARK: - Store

const KNOWN_STORES: [RegExp, string][] = [
  [/\bwal[\s-]?mart/, "Walmart"], [/\bsam'?s club/, "Sam's Club"], [/\bcostco/, "Costco"],
  [/\btarget\b/, "Target"], [/\bkroger/, "Kroger"], [/\bwhole foods/, "Whole Foods"],
  [/\btrader joe/, "Trader Joe's"], [/\bsafeway/, "Safeway"], [/\balbertsons/, "Albertsons"],
  [/\bpublix/, "Publix"], [/\bwegmans/, "Wegmans"], [/\bh-?e-?b\b/, "H-E-B"], [/\baldi\b/, "Aldi"],
  [/\blidl\b/, "Lidl"], [/\bmeijer/, "Meijer"], [/\bfood lion/, "Food Lion"], [/\bsprouts/, "Sprouts"],
  [/\bcvs\b/, "CVS"], [/\bwalgreens/, "Walgreens"], [/\brite aid/, "Rite Aid"],
  [/\bhome depot/, "The Home Depot"], [/\blowe'?s\b/, "Lowe's"], [/\bbest buy/, "Best Buy"],
  [/\bikea\b/, "IKEA"], [/\bstarbucks/, "Starbucks"], [/\bdollar general/, "Dollar General"],
  [/\bdollar tree/, "Dollar Tree"], [/\b7-?eleven/, "7-Eleven"], [/\btesco\b/, "Tesco"],
  [/\bsainsbury/, "Sainsbury's"], [/\basda\b/, "Asda"], [/\bloblaws/, "Loblaws"],
  [/\bd-?mart\b/, "DMart"], [/\breliance (fresh|smart|retail)/, "Reliance"], [/\bspencer'?s/, "Spencer's"],
];

export function findStoreName(lines: string[]): string | null {
  const text = lines.slice(0, 15).join("\n").toLowerCase();
  let best: { index: number; name: string } | null = null;
  for (const [pattern, name] of KNOWN_STORES) {
    const m = pattern.exec(text);
    if (m && (!best || m.index < best.index)) best = { index: m.index, name };
  }
  if (best) return best.name;

  // Otherwise the first line near the top that reads like a name, not an address or phone number.
  const skip = /(welcome|receipt|invoice|bill|store #|store no|tel|phone|www\.|http|\.com|gstin|cashier|date|time)/;
  for (const line of lines.slice(0, 6)) {
    if (letterCount(line) < 3 || (line.match(/\d/g) ?? []).length > 2) continue;
    if (skip.test(line.toLowerCase()) || trailingPrice(line)) continue;
    return line.split(" ").map(titleCase).join(" ");
  }
  return null;
}

// MARK: - Date

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export function findDate(line: string, dayFirst: boolean, now = new Date()): string | null {
  const lower = line.toLowerCase();
  let y: number | undefined, m: number | undefined, d: number | undefined;
  let g: RegExpExecArray | null;

  if ((g = /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/.exec(lower))) {
    [y, m, d] = [+g[1], +g[2], +g[3]];
  } else if ((g = /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/.exec(lower))) {
    const [a, b] = [+g[1], +g[2]];
    y = +g[3];
    if (a > 12) [d, m] = [a, b];
    else if (b > 12) [m, d] = [a, b];
    else if (dayFirst) [d, m] = [a, b];
    else [m, d] = [a, b];
  } else if ((g = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4}|\d{2})\b/.exec(lower))) {
    [m, d, y] = [MONTHS.indexOf(g[1]) + 1, +g[2], +g[3]];
  } else if ((g = /\b(\d{1,2})(?:st|nd|rd|th)?[\s-]+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?[\s-]+(\d{4}|\d{2})\b/.exec(lower))) {
    [d, m, y] = [+g[1], MONTHS.indexOf(g[2]) + 1, +g[3]];
  }

  if (y == null || m == null || d == null || m < 1 || m > 12 || d < 1 || d > 31) return null;
  if (y < 100) y += 2000;
  if (y < 2000 || y > now.getUTCFullYear() + 1) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCDate() !== d) return null; // e.g. 31 February
  return date.toISOString().slice(0, 10);
}

/** Whether a locale writes the day before the month (en-GB, en-IN, de...) or after (en-US). */
export function localePrefersDayFirst(locale: string | undefined): boolean {
  try {
    const parts = new Intl.DateTimeFormat(locale, { day: "numeric", month: "numeric" }).formatToParts(new Date(2026, 0, 31));
    return parts.findIndex((p) => p.type === "day") < parts.findIndex((p) => p.type === "month");
  } catch {
    return false;
  }
}
