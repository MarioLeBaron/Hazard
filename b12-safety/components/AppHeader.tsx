"use client";
import Image from "next/image";
import { BRAND } from "@/lib/brand";
import { useLang } from "@/lib/client/lang";

/** Header for the offline-capable app screens (client-side language switch). */
export function AppHeader({ title }: { title?: string }) {
  const { t, lang, toggle } = useLang();
  return (
    <header className="flex items-center justify-between gap-3 border-b-4 border-ink bg-ink px-4 py-3 text-white">
      <div className="flex items-center gap-3 text-2xl font-black tracking-tight">
        <span className="rounded-md bg-white p-1">
          <Image src={BRAND.logoPublicPath} alt={BRAND.shortName} width={44} height={43} priority unoptimized />
        </span>
        <span className="text-safety">{title ?? (lang === "es" ? "Seguridad" : "Safety")}</span>
      </div>
      <button type="button" onClick={toggle} aria-label={t.language}
        className="min-h-16 min-w-28 rounded-xl border-4 border-ink bg-safety px-4 text-lg font-bold text-ink active:translate-y-0.5">
        {t.language}
      </button>
    </header>
  );
}
