import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { getLangCookie } from "@/lib/i18n/server";
import { LangProvider } from "@/lib/client/lang";
import { EmployeeApp } from "./EmployeeApp";

export default async function HomePage() {
  const me = await getMe();
  if (!me) redirect("/login");
  return (
    <LangProvider initial={(await getLangCookie()) ?? me.preferred_language}>
      <EmployeeApp ownerId={me.id} />
    </LangProvider>
  );
}
