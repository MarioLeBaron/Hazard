"use client";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { DICT, type Dict, type Lang } from "@/lib/i18n/dict";

/** Client-side language (works offline: no server round-trip to switch). */
type Ctx = { lang: Lang; t: Dict; toggle: () => void };
const LangCtx = createContext<Ctx | null>(null);

export function LangProvider({ initial, children }: { initial: Lang; children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => {
    if (typeof window === "undefined") return initial;
    try { const s = localStorage.getItem("lang"); if (s === "en" || s === "es") return s; } catch {}
    return initial;
  });
  const toggle = useCallback(() => {
    setLang((l) => {
      const next = l === "en" ? "es" : "en";
      document.cookie = `lang=${next}; path=/; max-age=31536000; samesite=lax`;
      try { localStorage.setItem("lang", next); } catch {}
      document.documentElement.lang = next;
      return next;
    });
  }, []);
  return <LangCtx.Provider value={{ lang, t: DICT[lang], toggle }}>{children}</LangCtx.Provider>;
}

export function useLang(): Ctx {
  const c = useContext(LangCtx);
  if (!c) throw new Error("useLang outside LangProvider");
  return c;
}
