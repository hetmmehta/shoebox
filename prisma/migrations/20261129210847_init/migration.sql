-- CreateEnum
CREATE TYPE "ExtractionMethod" AS ENUM ('CLAUDE', 'TESSERACT', 'MANUAL');

-- CreateEnum
CREATE TYPE "ImageStatus" AS ENUM ('PENDING', 'FOUND', 'NOT_FOUND', 'CUSTOM');

-- CreateTable
CREATE TABLE "Receipt" (
    "id" TEXT NOT NULL,
    "storeName" TEXT NOT NULL,
    "storeLocation" TEXT,
    "purchasedAt" TIMESTAMP(3) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "subtotalCents" INTEGER,
    "taxCents" INTEGER,
    "totalCents" INTEGER,
    "rawText" TEXT NOT NULL DEFAULT '',
    "extractedBy" "ExtractionMethod" NOT NULL DEFAULT 'MANUAL',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Receipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReceiptImage" (
    "id" TEXT NOT NULL,
    "receiptId" TEXT,
    "data" BYTEA NOT NULL,
    "mimeType" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReceiptImage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LineItem" (
    "id" TEXT NOT NULL,
    "receiptId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "rawName" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "brand" TEXT,
    "category" TEXT,
    "quantity" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "unitPriceCents" INTEGER,
    "priceCents" INTEGER NOT NULL,
    "code" TEXT,
    "imageStatus" "ImageStatus" NOT NULL DEFAULT 'PENDING',
    "imageUrl" TEXT,
    "productTitle" TEXT,
    "customImage" BYTEA,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LineItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Receipt_storeName_idx" ON "Receipt"("storeName");

-- CreateIndex
CREATE INDEX "Receipt_purchasedAt_idx" ON "Receipt"("purchasedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ReceiptImage_receiptId_key" ON "ReceiptImage"("receiptId");

-- CreateIndex
CREATE INDEX "LineItem_receiptId_idx" ON "LineItem"("receiptId");

-- CreateIndex
CREATE INDEX "LineItem_name_idx" ON "LineItem"("name");

-- CreateIndex
CREATE INDEX "LineItem_imageStatus_idx" ON "LineItem"("imageStatus");

-- AddForeignKey
ALTER TABLE "ReceiptImage" ADD CONSTRAINT "ReceiptImage_receiptId_fkey" FOREIGN KEY ("receiptId") REFERENCES "Receipt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LineItem" ADD CONSTRAINT "LineItem_receiptId_fkey" FOREIGN KEY ("receiptId") REFERENCES "Receipt"("id") ON DELETE CASCADE ON UPDATE CASCADE;
