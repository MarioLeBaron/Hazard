import "server-only";
import { readTalkFiles } from "./load-files";
import type { TalkFile } from "./schema";

let cache: TalkFile[] | null = null;
/** Talks straight from /content (Phase 1 preview). From Phase 2 on, the app reads them from Supabase. */
export function allTalks(): TalkFile[] {
  if (!cache) cache = readTalkFiles();
  return cache;
}
export const talkBySlug = (slug: string) => allTalks().find((t) => t.slug === slug);
