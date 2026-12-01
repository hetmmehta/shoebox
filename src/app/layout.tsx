import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { ReceiptText, ScanLine } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { buttonVariants } from "@/components/ui/button";
import "./globals.css";

const geistSans = Geist({ variable: "--font-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Shoebox", template: "%s · Shoebox" },
  description: "Scan your receipts and search everything you've ever bought.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-background">
        <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur">
          <div className="mx-auto flex h-14 max-w-5xl items-center gap-1 px-4">
            <Link href="/" className="mr-1 flex items-center gap-2 font-semibold tracking-tight sm:mr-3" aria-label="Shoebox home">
              <ReceiptText className="size-5 text-primary" />
              {/* The smallest phones (< 360px) only have room for the icon. */}
              <span className="hidden min-[360px]:inline">Shoebox</span>
            </Link>
            <nav className="flex items-center gap-1 text-sm">
              <Link href="/" className="rounded-md px-2.5 py-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
                Items
              </Link>
              <Link href="/receipts" className="rounded-md px-2.5 py-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
                Receipts
              </Link>
            </nav>
            <Link href="/scan" className={buttonVariants({ className: "ml-auto" })}>
              <ScanLine /> Scan
            </Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
        <Toaster position="top-center" />
      </body>
    </html>
  );
}
