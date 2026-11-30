import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { dateWindow, type Filters } from "@/lib/filters";
import { dateToDay } from "@/lib/money";
import type { ReceiptDraft } from "@/lib/receipt-draft";

export async function listStores(): Promise<string[]> {
  const rows = await prisma.receipt.findMany({ distinct: ["storeName"], select: { storeName: true }, orderBy: { storeName: "asc" } });
  return rows.map((r) => r.storeName);
}

/** Matches a search against every name an item might be known by. */
function itemTextMatch(q: string): Prisma.LineItemWhereInput {
  const contains = { contains: q, mode: "insensitive" as const };
  return { OR: [{ name: contains }, { rawName: contains }, { brand: contains }, { productTitle: contains }, { category: contains }, { code: { contains: q } }] };
}

export async function searchItems(f: Filters) {
  const window = dateWindow(f);
  const where: Prisma.LineItemWhereInput = {
    ...(f.q ? itemTextMatch(f.q) : {}),
    receipt: {
      ...(f.store ? { storeName: f.store } : {}),
      ...(window.gte || window.lt ? { purchasedAt: window } : {}),
    },
  };
  const orderBy: Prisma.LineItemOrderByWithRelationInput[] = {
    newest: [{ receipt: { purchasedAt: "desc" as const } }, { position: "asc" as const }],
    oldest: [{ receipt: { purchasedAt: "asc" as const } }, { position: "asc" as const }],
    "price-desc": [{ priceCents: "desc" as const }],
    "price-asc": [{ priceCents: "asc" as const }],
    name: [{ name: "asc" as const }],
  }[f.sort];

  const [items, count, sum] = await Promise.all([
    prisma.lineItem.findMany({
      where,
      orderBy,
      take: 200,
      omit: { customImage: true },
      include: { receipt: { select: { id: true, storeName: true, purchasedAt: true, currency: true } } },
    }),
    prisma.lineItem.count({ where }),
    prisma.lineItem.aggregate({ where, _sum: { priceCents: true } }),
  ]);
  return { items, count, totalCents: sum._sum.priceCents ?? 0 };
}

export async function searchReceipts(f: Filters) {
  const window = dateWindow(f);
  return prisma.receipt.findMany({
    where: {
      ...(f.store ? { storeName: f.store } : {}),
      ...(window.gte || window.lt ? { purchasedAt: window } : {}),
      ...(f.q
        ? { OR: [{ storeName: { contains: f.q, mode: "insensitive" } }, { items: { some: itemTextMatch(f.q) } }] }
        : {}),
    },
    orderBy: [{ purchasedAt: "desc" }, { createdAt: "desc" }],
    take: 500,
    include: { _count: { select: { items: true } } },
  });
}

export async function getReceipt(id: string) {
  return prisma.receipt.findUnique({
    where: { id },
    include: {
      image: { select: { id: true } },
      items: { orderBy: { position: "asc" }, omit: { customImage: true } },
    },
  });
}

export async function getItem(id: string) {
  const item = await prisma.lineItem.findUnique({
    where: { id },
    omit: { customImage: true },
    include: { receipt: { select: { id: true, storeName: true, purchasedAt: true, currency: true } } },
  });
  if (!item) return null;

  // Other times this was bought: same barcode, or same printed name.
  const others = await prisma.lineItem.findMany({
    where: {
      id: { not: item.id },
      OR: [
        ...(item.code ? [{ code: item.code }] : []),
        { rawName: { equals: item.rawName, mode: "insensitive" as const } },
        { name: { equals: item.name, mode: "insensitive" as const } },
      ],
    },
    orderBy: { receipt: { purchasedAt: "desc" } },
    take: 50,
    omit: { customImage: true },
    include: { receipt: { select: { id: true, storeName: true, purchasedAt: true, currency: true } } },
  });
  return { item, others };
}

export function receiptToDraft(receipt: NonNullable<Awaited<ReturnType<typeof getReceipt>>>): ReceiptDraft {
  return {
    receiptId: receipt.id,
    imageId: receipt.image?.id ?? null,
    storeName: receipt.storeName,
    storeLocation: receipt.storeLocation,
    purchasedAt: dateToDay(receipt.purchasedAt),
    currency: receipt.currency,
    subtotalCents: receipt.subtotalCents,
    taxCents: receipt.taxCents,
    totalCents: receipt.totalCents,
    rawText: receipt.rawText,
    extractedBy: receipt.extractedBy,
    items: receipt.items.map((i) => ({
      id: i.id,
      rawName: i.rawName,
      name: i.name,
      brand: i.brand,
      category: i.category,
      quantity: i.quantity,
      unitPriceCents: i.unitPriceCents,
      priceCents: i.priceCents,
      code: i.code,
    })),
    warnings: [],
  };
}
