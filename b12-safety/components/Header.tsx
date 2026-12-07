import Image from "next/image";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { LangToggle } from "./LangToggle";
import type { Dict, Lang } from "@/lib/i18n/dict";

export function Header({ t, lang }: { t: Dict; lang: Lang }) {
  return (
    <header className="flex items-center justify-between gap-3 border-b-4 border-ink bg-ink px-4 py-3 text-white">
      <Link href="/" className="flex items-center gap-3 text-2xl font-black tracking-tight" aria-label={BRAND.legalName}>
        <span className="rounded-md bg-white p-1">
          <Image src={BRAND.logoPublicPath} alt={BRAND.shortName} width={44} height={43} priority unoptimized />
        </span>
        <span className="text-safety">{lang === "es" ? "Seguridad" : "Safety"}</span>
      </Link>
      <LangToggle lang={lang} label={t.language} />
    </header>
  );
}
