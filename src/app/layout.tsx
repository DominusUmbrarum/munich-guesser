import type { Metadata, Viewport } from "next";
import "@fontsource-variable/hanken-grotesk";
import "./globals.css";
import { SessionCookieSync } from "@/components/SessionCookieSync";
import { DESIGN_BOOT } from "@/lib/designBoot";

export const metadata: Metadata = {
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
  title: "E-Ship Lernkarten",
  description: "Karteikarten für die E-Ship-Klausur am 16.12. – mit Lernplan, Swipen und Sync zwischen Handy und Laptop.",
  appleWebApp: { capable: true, title: "E-Ship", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#0B0B0D",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" data-design="aura" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: DESIGN_BOOT }} />
      </head>
      <body>
        {children}
        <SessionCookieSync />
      </body>
    </html>
  );
}
