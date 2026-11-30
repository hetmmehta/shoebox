import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";

/** Serves a photo the user uploaded for an item. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/items/[id]/image">) {
  const { id } = await ctx.params;
  const item = await prisma.lineItem.findUnique({ where: { id }, select: { customImage: true } });
  if (!item?.customImage) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(item.customImage), {
    headers: {
      "Content-Type": "image/jpeg",
      // The URL carries a version (?v=…) that changes when the photo does.
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
