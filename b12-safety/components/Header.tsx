import Link from "next/link";
import { LangToggle } from "./LangToggle";
import type { Dict, Lang } from "@/lib/i18n/dict";

export function Header({ t, lang }: { t: Dict; lang: Lang }) {
  return (
    <header className="flex items-center justify-between gap-3 border-b-4 border-ink bg-ink px-4 py-3 text-white">
      <Link href="/" className="text-2xl font-black tracking-tight">
        <span className="text-safety">B12</span> {lang === "es" ? "Seguridad" : "Safety"}
      </Link>
      <LangToggle lang={lang} label={t.language} />
    </header>
  );
}
