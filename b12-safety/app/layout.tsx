import type { Metadata, Viewport } from "next";
import "./globals.css";
import { getLang } from "@/lib/i18n/server";
import { RegisterSW } from "@/components/RegisterSW";

export const metadata: Metadata = {
  title: "B12 Safety",
  description: "Toolbox talks & sign-off · B12 Drywall, Inc.",
  icons: { icon: "/brand/icon-192.png", apple: "/brand/icon-192.png" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0a0a0a" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang}>
      <body className="min-h-dvh">
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
