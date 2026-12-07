import type { Metadata, Viewport } from "next";
import "./globals.css";
import { getLang } from "@/lib/i18n/server";

export const metadata: Metadata = { title: "B12 Safety", description: "Toolbox talks & sign-off" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffd400" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
