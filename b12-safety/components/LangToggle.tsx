"use client";
import { useRouter } from "next/navigation";
import type { Lang } from "@/lib/i18n/dict";

/** Big EN/ES switch. Remembered in a cookie (server) + localStorage (offline use later). */
export function LangToggle({ lang, label }: { lang: Lang; label: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        const next = lang === "en" ? "es" : "en";
        document.cookie = `lang=${next}; path=/; max-age=31536000; samesite=lax`;
        try { localStorage.setItem("lang", next); } catch {}
        router.refresh();
      }}
      className="min-h-16 min-w-28 rounded-xl border-4 border-ink bg-safety px-4 text-lg font-bold text-ink active:translate-y-0.5"
      aria-label={label}
    >
      {label}
    </button>
  );
}
