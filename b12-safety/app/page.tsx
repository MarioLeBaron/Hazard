import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { BigLink } from "@/components/BigButton";
import { getDict } from "@/lib/i18n/server";
import { getMe, homeFor } from "@/lib/supabase/server";

export default async function Home() {
  const me = process.env.NEXT_PUBLIC_SUPABASE_URL ? await getMe() : null;
  if (me) redirect(homeFor(me.role));
  const { t, lang } = await getDict();
  return (
    <>
      <Header t={t} lang={lang} />
      <main className="mx-auto flex max-w-xl flex-col gap-5 p-5">
        <h1 className="text-3xl font-black">{t.tagline}</h1>
        <p className="rounded-xl border-4 border-safety bg-yellow-50 p-4 text-lg">{t.phase1Note}</p>
        <BigLink href="/login" primary>{t.login}</BigLink>
        <BigLink href="/talks">{t.talkLibrary}</BigLink>
      </main>
    </>
  );
}
