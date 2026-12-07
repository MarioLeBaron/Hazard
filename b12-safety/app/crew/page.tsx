import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { getLangCookie } from "@/lib/i18n/server";
import { LangProvider } from "@/lib/client/lang";
import { CrewApp } from "./CrewApp";

export default async function CrewPage() {
  const me = await getMe();
  if (!me) redirect("/login");
  if (me.role === "employee") redirect("/home");
  return (
    <LangProvider initial={(await getLangCookie()) ?? me.preferred_language}>
      <CrewApp ownerId={me.id} />
    </LangProvider>
  );
}
