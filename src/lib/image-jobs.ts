import "server-only";
import { prisma } from "@/lib/db";
import { findProductImage } from "@/lib/product-images";

let running: Promise<void> | null = null;
let rerun = false;

/**
 * Looks up product photos for every item still marked PENDING, one at a time.
 * Safe to call often: concurrent calls fold into the run already in progress.
 */
export function lookUpPendingImages(): Promise<void> {
  if (running) {
    rerun = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        rerun = false;
        if (!(await runOnce())) break; // offline: leave the rest for next time
      } while (rerun);
    } finally {
      running = null;
    }
  })();
  return running;
}

/** Returns false if the network failed, so remaining items stay PENDING. */
async function runOnce(): Promise<boolean> {
  const pending = await prisma.lineItem.findMany({
    where: { imageStatus: "PENDING" },
    select: { id: true, name: true, rawName: true, brand: true, code: true },
    orderBy: { createdAt: "asc" },
    take: 200,
  });

  for (const item of pending) {
    const outcome = await findProductImage(item);
    if (outcome.status === "failed") return false;
    // updateMany so an item deleted or edited meanwhile is simply skipped.
    await prisma.lineItem.updateMany({
      where: { id: item.id, imageStatus: "PENDING", name: item.name, code: item.code },
      data:
        outcome.status === "found"
          ? { imageStatus: "FOUND", imageUrl: outcome.imageUrl, productTitle: outcome.title }
          : { imageStatus: "NOT_FOUND" },
    });
  }
  return true;
}
