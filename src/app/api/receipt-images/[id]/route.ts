import type { NextRequest } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(_req: NextRequest, ctx: RouteContext<"/api/receipt-images/[id]">) {
  const { id } = await ctx.params;
  const image = await prisma.receiptImage.findUnique({ where: { id }, select: { data: true, mimeType: true } });
  if (!image) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(image.data), {
    headers: {
      "Content-Type": image.mimeType,
      // Images never change once stored.
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
