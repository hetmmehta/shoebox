"use client";

import { ImagePlus, RefreshCw, Trash2 } from "lucide-react";
import { useRef, useTransition } from "react";
import { toast } from "sonner";
import { deleteReceipt, removeItemImage, retryItemImage, uploadItemImage } from "@/app/actions";
import { Button } from "@/components/ui/button";

export function ItemPhotoActions({ id, hasImage }: { id: string; hasImage: boolean }) {
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  return (
    <div className="flex flex-wrap justify-center gap-2">
      <Button variant="outline" size="sm" disabled={pending} onClick={() => input.current?.click()}>
        <ImagePlus /> {hasImage ? "Change photo" : "Add photo"}
      </Button>
      <Button variant="outline" size="sm" disabled={pending} onClick={() => start(() => retryItemImage(id))}>
        <RefreshCw /> Find online again
      </Button>
      {hasImage && (
        <Button variant="ghost" size="sm" disabled={pending} onClick={() => start(() => removeItemImage(id))}>
          <Trash2 /> Remove
        </Button>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const form = new FormData();
          form.set("image", file);
          start(async () => {
            const result = await uploadItemImage(id, form);
            if (result?.error) toast.error(result.error);
          });
          e.target.value = "";
        }}
      />
    </div>
  );
}

export function DeleteReceiptButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="destructive"
      disabled={pending}
      onClick={() => {
        if (confirm("Delete this receipt and all its items?")) start(() => deleteReceipt(id));
      }}
    >
      <Trash2 /> Delete
    </Button>
  );
}
