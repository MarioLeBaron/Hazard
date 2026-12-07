import { Header } from "@/components/Header";
import { getDict } from "@/lib/i18n/server";
import { SetupForm } from "./SetupForm";

export default async function SetupPage() {
  const { t, lang } = await getDict();
  return (
    <>
      <Header t={t} lang={lang} />
      <main className="mx-auto flex max-w-xl flex-col gap-4 p-4">
        <h1 className="text-3xl font-black">{t.setup}</h1>
        <ol className="list-decimal pl-6 text-lg">
          <li>Run <code>supabase/setup.sql</code> in Supabase → SQL Editor (see README).</li>
          <li>Enter the SETUP_TOKEN you put in Vercel.</li>
          <li>Press 1 (talks), then 2 (your own Safety Manager login). Press 3 only for a test/demo copy. Safe to press again.</li>
        </ol>
        <SetupForm />
      </main>
    </>
  );
}
