"use client";

import { Camera, FileImage, Keyboard, Loader2 } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { blankDraft, scanReceipt } from "@/app/actions";
import { ReceiptForm } from "@/components/receipt-form";
import { Button } from "@/components/ui/button";
import type { ReceiptDraft } from "@/lib/receipt-draft";
import { cn } from "@/lib/utils";

/**
 * Shrinks a phone photo in the browser before upload: a 12 MP photo is 4–8 MB, but receipts read
 * fine at 2000px, and the upload is much faster on mobile data.
 */
async function shrinkImage(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
    return blob ?? file;
  } catch {
    return file; // e.g. HEIC in a browser that can't decode it: let the server try
  }
}

export function Scanner() {
  const [draft, setDraft] = useState<ReceiptDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [working, startWork] = useTransition();
  const cameraInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  function handleFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setPreview(URL.createObjectURL(file));
    startWork(async () => {
      const form = new FormData();
      form.set("image", await shrinkImage(file), "receipt.jpg");
      form.set("locale", navigator.language);
      const result = await scanReceipt(form);
      if (result.ok) setDraft(result.draft);
      else setError(result.error);
    });
  }

  if (draft) return <ReceiptForm initial={draft} cancelHref="/receipts" />;

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFile(e.dataTransfer.files[0]);
        }}
        className={cn(
          "relative flex min-h-80 flex-col items-center justify-center gap-5 overflow-hidden rounded-2xl border-2 border-dashed p-8 text-center transition-colors",
          dragging ? "border-primary bg-primary/5" : "border-border",
        )}
      >
        {working ? (
          <>
            {preview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="" className="absolute inset-0 h-full w-full object-cover opacity-15 blur-sm" />
            )}
            <Loader2 className="relative size-10 animate-spin text-primary" />
            <div className="relative space-y-1">
              <p className="text-lg font-medium">Reading your receipt…</p>
              <p className="text-sm text-muted-foreground">Finding the store, date and every item. This takes a few seconds.</p>
            </div>
          </>
        ) : (
          <>
            <div className="rounded-full bg-primary/10 p-4 text-primary">
              <Camera className="size-8" />
            </div>
            <div className="space-y-1">
              <p className="text-lg font-medium">Scan a receipt</p>
              <p className="text-sm text-muted-foreground">
                Take a photo with the whole receipt in view, or drop an image here.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Button size="lg" onClick={() => cameraInput.current?.click()}>
                <Camera /> Take photo
              </Button>
              <Button size="lg" variant="outline" onClick={() => fileInput.current?.click()}>
                <FileImage /> Upload image
              </Button>
            </div>
          </>
        )}
        {/* capture="environment" opens the rear camera on phones; desktops get a file picker. */}
        <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={(e) => handleFile(e.target.files?.[0])} />
        <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => handleFile(e.target.files?.[0])} />
      </div>

      {error && <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

      <div className="text-center">
        <Button variant="link" disabled={working} onClick={() => startWork(async () => setDraft(await blankDraft()))}>
          <Keyboard /> Or type in a receipt by hand
        </Button>
      </div>
    </div>
  );
}
