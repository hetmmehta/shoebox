# Shoebox

Scan your receipts and keep every bill in one place. Each item on a receipt becomes searchable, so "when did I buy that, where, and for how much?" takes one search. Where we can find one, each item gets a product photo.

![A saved receipt: line items with product photos next to the original scan](docs/screenshots/receipt.png)

## Features

- **Scan from your phone or computer.** Take a photo (opens the rear camera on phones) or upload or drag in an image.
- **AI receipt reading.** Claude reads the store, date, totals and every line item, and turns abbreviations into readable names ("GV WHL MLK GAL" → "Great Value Whole Milk, 1 gal").
- **Works without an API key.** Free Tesseract OCR plus a rule-based parser takes over if no key is set or the API call fails.
- **Review before saving.** The scan sits next to the editable results, with a warning when the items don't add up to the subtotal.
- **Search everything you've bought** by item name, printed name, brand, category or barcode.
- **Filter** by store and date range (presets or custom), and **sort** by date, price or name. Filters live in the URL, so a filtered view can be bookmarked.
- **Product photos** from Open Food Facts: an exact match when the receipt prints a barcode (Walmart, Target and others do), a best-effort name search otherwise. You can upload your own photo for any item.
- **Price history.** Each item shows the other times you bought it.

## Screenshots

The stores below are made up. The screenshots are from the running app: the review screen comes from a real scan read by the free Tesseract fallback (no API key), and the product photos were found by the app's own Open Food Facts lookup.

**1. Scan, then review.** The photo sits next to the editable results. Item names and prices can be fixed before saving.

![Review screen: the scanned receipt beside the extracted store, date, items and totals](docs/screenshots/review.png)

**2. Search everything you've bought.** Filter by store and date, and sort by date, price or name.

![Item list across all receipts, with product photos](docs/screenshots/items.png)

![Searching for "cheerios": three purchases and the total spent](docs/screenshots/search.png)

**3. Item details and price history.**

![An item's page: product photo, price, store and the other times it was bought](docs/screenshots/item.png)

**4. Receipts, grouped by month.**

![Receipt list grouped by month with monthly totals](docs/screenshots/receipts.png)

**5. On a phone.** Every screen works from 320px phones up to desktop. "Take photo" opens the rear camera.

<p>
  <img src="docs/screenshots/mobile-scan.png" alt="Scan screen on a phone" width="260">
  &nbsp;
  <img src="docs/screenshots/mobile-items.png" alt="Item list on a phone" width="260">
  &nbsp;
  <img src="docs/screenshots/mobile-receipt.png" alt="A receipt on a phone" width="260">
</p>

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router, Server Components, Server Actions, Cache Components/PPR) |
| Language | TypeScript |
| UI | React 19, Tailwind CSS v4, shadcn/ui |
| Database | PostgreSQL 17 + Prisma 7 (driver adapter `@prisma/adapter-pg`) |
| AI | Claude (`claude-opus-5-5`) via `@anthropic-ai/sdk`, structured outputs with a Zod schema |
| OCR fallback | Tesseract.js, with `sharp` image preprocessing |
| Tests | Vitest |

## Getting started

Requirements: Node 24 (`nvm use`), pnpm and Docker.

```bash
pnpm install
pnpm db:up              # Postgres in Docker on localhost:5433
cp .env.example .env    # then add ANTHROPIC_API_KEY (optional, recommended)
pnpm db:migrate
pnpm dev                # http://localhost:3000
```

To scan from your phone during development, open `http://<your-computer's-LAN-IP>:3000` on the phone while it's on the same Wi-Fi.

## How it works

```
photo ─▶ browser shrinks it to ~2000px ─▶ scanReceipt() server action
          ├─ sharp: fix rotation, resize, JPEG ─▶ stored in Postgres (ReceiptImage)
          └─ ANTHROPIC_API_KEY set?
               yes ─▶ Claude vision + Zod structured output ─▶ draft
               no / failed ─▶ Tesseract OCR ─▶ rule-based parser ─▶ draft
draft ─▶ review form (edit anything) ─▶ saveReceipt() ─▶ Receipt + LineItems
                                          └─ after(): look up product photos in the background
```

- **Money** is stored as integer cents, and **purchase dates** as calendar days (noon UTC), so nothing rounds or shifts a day across time zones.
- **Product photos.** Receipts often print a UPC without its check digit (Walmart prints a leading 0 plus 11 digits), so the lookup also tries the code with a computed GS1 check digit. Produce codes (PLUs) are skipped. Text searches are rate-limited to Open Food Facts' 10 per minute and must share at least two words with the item name.
- **The fallback parser** (`src/lib/extract/parser.ts`) handles tax flags (`3.48 N`), UPCs, Costco item numbers, `2 @ 1.99` quantity lines, weighed items, qty × rate columns on Indian and European bills, and US vs. day-first date formats (taken from the browser's locale).

## Scripts

| | |
|---|---|
| `pnpm dev` | Dev server |
| `pnpm build` / `pnpm start` | Production build / server |
| `pnpm test` | Unit tests (parser, barcodes, filters, money) |
| `pnpm lint` | ESLint |
| `pnpm db:up` / `pnpm db:migrate` | Start Postgres / apply migrations |

## Not built yet

- **Accounts.** This is single-user; add Auth.js or Better Auth plus a `userId` on `Receipt` before sharing a deployment.
- **Image storage.** Scans are stored in Postgres, which is fine for personal use. At scale, move them to S3 or R2.
- **Orphaned uploads.** A photo that's scanned but never saved stays in `ReceiptImage`; a periodic cleanup job should delete it.
