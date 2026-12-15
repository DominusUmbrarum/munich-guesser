import type { Metadata } from "next";
import Link from "next/link";
import { RetryWithFreshSession } from "@/components/RetryWithFreshSession";

export const metadata: Metadata = { title: "Seite nicht gefunden", robots: { index: false, follow: false } };

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-void px-6 text-center text-ink">
      <div>
        <p className="text-6xl font-semibold tracking-tight">404</p>
        <p className="mt-3 text-ink/70">Diese Seite gibt es nicht.</p>
        <Link href="/" className="mt-8 inline-flex h-12 items-center rounded-full bg-fg/[0.08] px-6 font-medium hover:bg-fg/[0.14]">
          Zur Startseite
        </Link>
      </div>
      <RetryWithFreshSession />
    </main>
  );
}
