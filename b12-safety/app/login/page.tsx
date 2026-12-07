import { redirect } from "next/navigation";
import { getMe, homeFor } from "@/lib/supabase/server";
import { getLang } from "@/lib/i18n/server";
import { LangProvider } from "@/lib/client/lang";
import { LoginForm } from "./LoginForm";

export default async function LoginPage() {
  const me = await getMe();
  if (me) redirect(homeFor(me.role));
  return (
    <LangProvider initial={await getLang()}>
      <LoginForm />
    </LangProvider>
  );
}
