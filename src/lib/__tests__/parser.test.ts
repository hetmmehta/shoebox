import { describe, expect, it } from "vitest";
import { expandItemName } from "../extract/item-names";
import { cleanItem, findDate, localePrefersDayFirst, parseReceipt, quantityLine, summaryKind, trailingPrice } from "../extract/parser";

const now = new Date("2026-11-29T12:00:00Z");

describe("parseReceipt", () => {
  it("reads a Walmart-style receipt with UPCs and tax flags", () => {
    const lines = [
      "Walmart >|<",
      "Save money. Live better.",
      "( 555 ) 123 - 4567",
      "1234 MAIN ST ANYTOWN TX 75001",
      "ST# 0123 OP# 00001 TE# 01 TR# 04567",
      "GV WHL MLK GAL 007874235186 F 3.48 N",
      "BANANAS 000000004011K 1.38 N",
      "2.31 lb @ 0.58 /lb 1.34 N",
      "TIDE PODS 42CT 003700087652 25.97 X",
      "GREETING CARD 008135012345 3.99 X",
      "SUBTOTAL 34.82",
      "TAX 1 6.250 % 1.87",
      "TOTAL 36.69",
      "VISA TEND 36.69",
      "CHANGE DUE 0.00",
      "11/28/26 14:32:07",
      "# ITEMS SOLD 5",
    ];
    const r = parseReceipt(lines, { now });
    expect(r.storeName).toBe("Walmart");
    expect(r.date).toBe("2026-11-28");
    expect(r.subtotal).toBe(34.82);
    expect(r.tax).toBe(1.87);
    expect(r.total).toBe(36.69);
    expect(r.items).toEqual([
      { name: "GV WHL MLK GAL", price: 3.48, quantity: 1, code: "007874235186" },
      { name: "BANANAS", price: 1.34, quantity: 2.31, code: "000000004011" },
      { name: "TIDE PODS 42CT", price: 25.97, quantity: 1, code: "003700087652" },
      { name: "GREETING CARD", price: 3.99, quantity: 1, code: "008135012345" },
    ]);
  });

  it("handles a name with the quantity on the next line", () => {
    const r = parseReceipt(["TRADER JOE'S", "ORGANIC BANANAS", "2 @ 0.29 0.58", "TOTAL 0.58"], { now });
    expect(r.storeName).toBe("Trader Joe's");
    expect(r.items).toEqual([{ name: "ORGANIC BANANAS", price: 0.58, quantity: 2, code: null }]);
  });

  it("strips Costco's item-number prefix", () => {
    const r = parseReceipt(["COSTCO WHOLESALE", "E 1234567 KS WATER 40PK 4.99 A"], { now });
    expect(r.items[0]).toEqual({ name: "KS WATER 40PK", price: 4.99, quantity: 1, code: "1234567" });
  });

  it("reads qty and rate columns on an Indian bill", () => {
    const r = parseReceipt(["SPENCER'S RETAIL", "Date: 05/11/2026", "Amul Butter 500g 2 245.00 490.00", "Grand Total 490.00"], {
      dayFirst: true,
      now,
    });
    expect(r.storeName).toBe("Spencer's");
    expect(r.date).toBe("2026-11-05");
    expect(r.items[0]).toEqual({ name: "Amul Butter 500g", price: 490, quantity: 2, code: null });
    expect(r.total).toBe(490);
  });

  it("falls back to the first name-like line for unknown stores", () => {
    const r = parseReceipt(["CORNER BAKERY & CAFE", "12 Elm St", "SOURDOUGH LOAF 6.50"], { now });
    expect(r.storeName).toBe("Corner Bakery & Cafe");
  });

  it("computes the total from subtotal and tax when no total line is read", () => {
    const r = parseReceipt(["SUBTOTAL 10.00", "SALES TAX 0.80"], { now });
    expect(r.total).toBe(10.8);
  });
});

describe("line helpers", () => {
  it("finds trailing prices in many formats", () => {
    expect(trailingPrice("MILK 3.49")?.value).toBe(3.49);
    expect(trailingPrice("MILK $3.49 N")?.value).toBe(3.49);
    expect(trailingPrice("TV 1,299.99")?.value).toBe(1299.99);
    expect(trailingPrice("KÄSE 2,49")?.value).toBe(2.49);
    expect(trailingPrice("COUPON 1.00-")?.negative).toBe(true);
    expect(trailingPrice("STORE 1234")).toBeNull();
    expect(trailingPrice("14:32:07")).toBeNull();
  });

  it("classifies summary lines without catching products", () => {
    expect(summaryKind("subtotal 10.00")).toBe("subtotal");
    expect(summaryKind("total 10.00")).toBe("total");
    expect(summaryKind("hst 13% 1.30")).toBe("tax");
    expect(summaryKind("total savings 2.00")).toBe("other");
    expect(summaryKind("visa ************1234 10.00")).toBe("other");
    expect(summaryKind("greeting card 3.99")).toBeNull();
    expect(summaryKind("taxi toy 3.99")).toBeNull();
  });

  it("parses quantity lines", () => {
    expect(quantityLine("2 @ 1.99 3.98")).toEqual({ quantity: 2, unitPrice: 1.99, lineTotal: 3.98 });
    expect(quantityLine("3 X 0.50")).toEqual({ quantity: 3, unitPrice: 0.5, lineTotal: null });
    expect(quantityLine("MILK 3.49")).toBeNull();
  });

  it("rejects text that isn't an item name", () => {
    expect(cleanItem("12345678")).toBeNull();
    expect(cleanItem("* *")).toBeNull();
  });
});

describe("dates", () => {
  it("reads common formats", () => {
    expect(findDate("2026-03-04 10:00", false, now)).toBe("2026-03-04");
    expect(findDate("03/04/26", false, now)).toBe("2026-03-04");
    expect(findDate("03/04/26", true, now)).toBe("2026-04-03");
    expect(findDate("25/12/2025", false, now)).toBe("2025-12-25");
    expect(findDate("Nov 28, 2026 2:30 PM", false, now)).toBe("2026-11-28");
    expect(findDate("28 Nov 2026", false, now)).toBe("2026-11-28");
  });

  it("rejects impossible dates", () => {
    expect(findDate("02/31/26", false, now)).toBeNull();
    expect(findDate("01/01/1999", false, now)).toBeNull();
    expect(findDate("ST# 0123 OP# 00001", false, now)).toBeNull();
  });

  it("knows which locales write the day first", () => {
    expect(localePrefersDayFirst("en-US")).toBe(false);
    expect(localePrefersDayFirst("en-GB")).toBe(true);
    expect(localePrefersDayFirst("en-IN")).toBe(true);
  });
});

describe("expandItemName", () => {
  it("expands receipt abbreviations", () => {
    expect(expandItemName("GV WHL MLK GAL")).toBe("Great Value Whole Milk Gallon");
    expect(expandItemName("KS ORG EGGS 2DZ")).toBe("Kirkland Signature Organic Eggs 2dz");
  });
});
