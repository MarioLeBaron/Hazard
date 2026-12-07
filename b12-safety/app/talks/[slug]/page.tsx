import { notFound } from "next/navigation";
import { Header } from "@/components/Header";
import { BigLink } from "@/components/BigButton";
import { getDict } from "@/lib/i18n/server";
import { allTalks, talkBySlug } from "@/lib/content/talks";
import { categoryLabel } from "@/lib/i18n/dict";

export function generateStaticParams() {
  return allTalks().map((t) => ({ slug: t.slug }));
}

export default async function TalkPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const talk = talkBySlug(slug);
  if (!talk) notFound();
  const { t, lang } = await getDict();
  const c = talk[lang];
  return (
    <>
      <Header t={t} lang={lang} />
      <main className="mx-auto flex max-w-xl flex-col gap-6 p-4 pb-16">
        <div>
          <p className="text-lg font-bold">#{talk.number} · {categoryLabel(talk.category, lang)}</p>
          <h1 className="text-3xl font-black leading-tight">{c.title}</h1>
          <p className="mt-2 text-base">{t.calOsha}: {talk.cal_osha_refs.join(", ")}</p>
        </div>

        <section aria-label={t.video} className="flex aspect-video items-center justify-center rounded-xl bg-ink text-lg font-bold text-safety">
          {c.video_url ? <video src={c.video_url} controls className="h-full w-full rounded-xl" /> : t.videoPending}
        </section>

        <section>
          <h2 className="mb-2 text-2xl font-black">{t.keyPoints}</h2>
          <ol className="flex flex-col gap-2">
            {c.key_points.map((p, i) => (
              <li key={i} className="flex gap-3 rounded-xl border-4 border-ink p-3 text-lg">
                <span className="font-black">{i + 1}</span><span>{p}</span>
              </li>
            ))}
          </ol>
        </section>

        <section>
          <h2 className="mb-2 text-2xl font-black">{t.script}</h2>
          <div className="flex flex-col gap-3 text-lg leading-relaxed">
            {c.script.split("\n\n").map((para, i) => <p key={i}>{para}</p>)}
          </div>
        </section>

        <section>
          <h2 className="mb-2 text-2xl font-black">{t.quiz}</h2>
          {c.quiz.map((q, i) => (
            <div key={i} className="mb-3 rounded-xl border-4 border-ink p-3">
              <p className="mb-2 text-lg font-bold">{i + 1}. {q.question}</p>
              <ul className="flex flex-col gap-1">
                {q.options.map((o, j) => (
                  <li key={j} className={`rounded-lg p-2 text-lg ${j === talk.quiz_key[i] ? "bg-green-100 font-bold" : ""}`}>
                    {j === talk.quiz_key[i] ? "✔ " : "○ "}{o}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        {talk.review_notes.length > 0 && (
          <section className="rounded-xl border-4 border-warn bg-orange-50 p-3">
            <h2 className="mb-2 text-xl font-black">⚠ {t.reviewNotes}</h2>
            <ul className="list-disc pl-6 text-base">{talk.review_notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
          </section>
        )}
        <BigLink href="/talks">← {t.back}</BigLink>
      </main>
    </>
  );
}
