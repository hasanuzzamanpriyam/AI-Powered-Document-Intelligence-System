import type { Metadata } from "next";
import "./globals.css";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Document Intelligence",
  description: "Upload, extract, validate, and search invoice documents",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="min-h-screen">
          <header className="border-b border-line bg-[#FBF8F2]/90 backdrop-blur sticky top-0 z-10">
            <div className="mx-auto max-w-7xl px-6 py-4 flex items-end justify-between gap-6">
              <div>
                <p className="label mb-2">AI Document Operations</p>
                <Link href="/" className="font-serif text-3xl tracking-tight text-ink">LedgerDesk</Link>
              </div>
              <nav className="flex items-center gap-5 text-sm text-muted">
                <Link href="/" className="hover:text-ink">Documents</Link>
                <Link href="/search" className="hover:text-ink">Search</Link>
                <span className="hidden md:inline text-xs font-mono text-muted/80">PDF / OCR / CSV / XLSX</span>
              </nav>
            </div>
          </header>
          <main className="mx-auto max-w-7xl px-6 py-8">{children}</main>
        </div>
      </body>
    </html>
  );
}
