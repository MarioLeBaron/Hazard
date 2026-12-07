import { z } from "zod";

export const END_EN = "What's one hazard on our site today related to this?";
export const END_ES = "¿Qué peligro hay hoy en nuestra obra relacionado con esto?";

const QuizQuestion = z.object({
  question: z.string().min(1),
  options: z.array(z.string().min(1)).length(3),
});

const TalkContent = z.object({
  title: z.string().min(1),
  script: z.string().min(1),
  key_points: z.array(z.string().min(1)).length(5),
  quiz: z.array(QuizQuestion).length(3),
  video_url: z.string().url().nullable(),
});

export const TalkFile = z.object({
  number: z.number().int().positive(),
  slug: z.string().regex(/^[a-z0-9-]+$/),
  category: z.string().min(1),
  version: z.number().int().positive(),
  cal_osha_refs: z.array(z.string()).min(1),
  review_notes: z.array(z.string()),
  quiz_key: z.array(z.number().int().min(0).max(2)).length(3),
  en: TalkContent.refine((c) => c.script.trim().endsWith(END_EN), "EN script must end with the discussion question"),
  es: TalkContent.refine((c) => c.script.trim().endsWith(END_ES), "ES script must end with the discussion question"),
});

export type TalkFile = z.infer<typeof TalkFile>;
export type TalkContent = z.infer<typeof TalkContent>;
export type Lang = "en" | "es";

/** Storage path convention for a talk's video — one file per talk per language. */
export const videoPath = (t: Pick<TalkFile, "number" | "slug">, lang: Lang) =>
  `${String(t.number).padStart(2, "0")}-${t.slug}/${lang}.mp4`;
