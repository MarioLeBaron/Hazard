import Link from "next/link";
import { Header } from "@/components/Header";
import { getDict } from "@/lib/i18n/server";
import { allTalks } from "@/lib/content/talks";

export default async function TalksPage() {
  const { t, lang } = await getDict();
  const talks = allTalks();
  return (
    <>
      <Header t={t} lang={lang} />
      <main className="mx-auto max-w-xl p-4">
        <h1 className="mb-1 text-3xl font-black">{t.talkLibrary}</h1>
        <p className="mb-4 text-lg">{talks.length} {t.talks}</p>
        <ul className="flex flex-col gap-3">
          {talks.map((k) => {
            const review = k.cal_osha_refs.includes("REVIEW") || k.review_notes.length > 0;
            return (
              <li key={k.slug}>
                <Link href={`/talks/${k.slug}`} className="flex min-h-16 items-center gap-3 rounded-xl border-4 border-ink p-3 active:bg-yellow-50">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-ink text-xl font-black text-safety">{k.number}</span>
                  <span className="flex-1 text-lg font-bold leading-tight">{k[lang].title}</span>
                  {review && <span className="rounded bg-warn px-2 py-1 text-sm font-bold text-white">{t.needsReview}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      </main>
    </>
  );
}
