import { describe, expect, it } from "vitest";
import { barcodeCandidates, checkDigit, searchQuery } from "../product-images";
import { dateWindow, parseFilters } from "../filters";
import { itemsLookIncomplete, type ReceiptDraft } from "../receipt-draft";
import { parseMoneyInput } from "../money";

describe("barcodes", () => {
  it("computes GS1 check digits", () => {
    expect(checkDigit("07874235186")).toBe(5); // Great Value whole milk: 078742351865
    expect(checkDigit("301762042200")).toBe(3); // Nutella: 3017620422003
  });

  it("recovers the real UPC from a Walmart receipt code", () => {
    expect(barcodeCandidates("007874235186")).toContain("078742351865");
  });

  it("ignores codes that can't be barcodes", () => {
    expect(barcodeCandidates("1234")).toEqual([]);
    expect(barcodeCandidates("000000004011")).toEqual([]); // banana PLU
  });
});

describe("searchQuery", () => {
  it("prefers the readable name and drops sizes", () => {
    expect(searchQuery({ name: "Great Value Whole Milk, 1 gal", rawName: "GV WHL MLK GAL", brand: "Great Value" })).toBe(
      "Great Value Whole Milk",
    );
  });

  it("expands the printed name when no better name exists", () => {
    expect(searchQuery({ name: "GV WHL MLK GAL", rawName: "GV WHL MLK GAL", brand: null })).toBe("Great Value Whole Milk");
  });
});

describe("filters", () => {
  it("parses URL params defensively", () => {
    expect(parseFilters({ q: " milk ", store: "Walmart", range: "bogus", sort: "price-desc" })).toEqual({
      q: "milk",
      store: "Walmart",
      range: "any",
      from: null,
      to: null,
      sort: "price-desc",
    });
  });

  it("builds date windows", () => {
    const now = new Date("2026-11-29T12:00:00Z");
    expect(dateWindow({ range: "lastyear", from: null, to: null }, now)).toEqual({
      gte: new Date("2025-01-01T00:00:00Z"),
      lt: new Date("2026-01-01T00:00:00Z"),
    });
    expect(dateWindow({ range: "custom", from: "2026-11-01", to: "2026-11-01" }, now)).toEqual({
      gte: new Date("2026-11-01T00:00:00Z"),
      lt: new Date("2026-11-02T00:00:00Z"),
    });
  });
});

describe("money & drafts", () => {
  it("parses money input", () => {
    expect(parseMoneyInput("3.49")).toBe(349);
    expect(parseMoneyInput("$3,5")).toBe(350);
    expect(parseMoneyInput("")).toBeNull();
  });

  it("flags drafts whose items don't add up", () => {
    const base = { subtotalCents: 500, taxCents: null, totalCents: null } as ReceiptDraft;
    expect(itemsLookIncomplete({ ...base, items: [{ priceCents: 500 }] } as ReceiptDraft)).toBe(false);
    expect(itemsLookIncomplete({ ...base, items: [{ priceCents: 300 }] } as ReceiptDraft)).toBe(true);
  });
});
