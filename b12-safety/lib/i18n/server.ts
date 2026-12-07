import { cookies } from "next/headers";
import { DICT, type Lang } from "./dict";

export async function getLang(): Promise<Lang> {
  const c = (await cookies()).get("lang")?.value;
  return c === "es" ? "es" : "en";
}
export async function getDict() {
  const lang = await getLang();
  return { lang, t: DICT[lang] };
}

/** Cookie value only (null if the person never picked a language) — lets profile preference win. */
export async function getLangCookie(): Promise<Lang | null> {
  const c = (await cookies()).get("lang")?.value;
  return c === "es" || c === "en" ? c : null;
}
