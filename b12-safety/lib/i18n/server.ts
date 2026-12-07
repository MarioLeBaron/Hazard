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
