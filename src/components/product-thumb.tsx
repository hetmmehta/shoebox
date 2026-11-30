import { ShoppingBag } from "lucide-react";
import { cn } from "@/lib/utils";

/** The product photo, a shimmer while it's being looked up, or a bag icon when none was found. */
export function ProductThumb({
  item,
  size = 48,
  className,
}: {
  item: { imageUrl: string | null; imageStatus: string; name: string };
  size?: number;
  className?: string;
}) {
  const box = cn("shrink-0 overflow-hidden rounded-lg border bg-white", className);
  if (item.imageUrl) {
    return (
      // Plain <img>: product photos come from several Open Food Facts hosts and our own API.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={item.imageUrl}
        alt={item.name}
        width={size}
        height={size}
        loading="lazy"
        className={cn(box, "object-contain p-1")}
        style={{ width: size, height: size }}
      />
    );
  }
  if (item.imageStatus === "PENDING") {
    return <div className={cn(box, "animate-pulse bg-muted")} style={{ width: size, height: size }} aria-label="Finding photo" />;
  }
  return (
    <div className={cn(box, "flex items-center justify-center bg-muted text-muted-foreground")} style={{ width: size, height: size }}>
      <ShoppingBag style={{ width: size * 0.4, height: size * 0.4 }} />
    </div>
  );
}

/** A colored circle with the store's first letter. */
export function StoreBadge({ name, size = 40 }: { name: string; size?: number }) {
  const colors = ["bg-blue-500", "bg-emerald-500", "bg-orange-500", "bg-pink-500", "bg-violet-500", "bg-teal-500", "bg-indigo-500", "bg-red-500", "bg-amber-600", "bg-cyan-600"];
  let hash = 0;
  for (const ch of name.toLowerCase()) hash = (hash * 31 + ch.charCodeAt(0)) & 0xffff;
  return (
    <div
      className={cn("flex shrink-0 items-center justify-center rounded-full font-semibold text-white", colors[hash % colors.length])}
      style={{ width: size, height: size, fontSize: size * 0.42 }}
      aria-hidden
    >
      {name.trim()[0]?.toUpperCase() ?? "?"}
    </div>
  );
}
