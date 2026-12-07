import { describe, it, expect } from "vitest";
import { readTalkFiles } from "@/lib/content/load-files";
import { videoPath } from "@/lib/content/schema";

describe("talk content", () => {
  const talks = readTalkFiles();
  it("has all 52 talks, numbered 1–52", () => {
    expect(talks.map((t) => t.number)).toEqual(Array.from({ length: 52 }, (_, i) => i + 1));
  });
  it("slugs are unique", () => expect(new Set(talks.map((t) => t.slug)).size).toBe(talks.length));
  it("REVIEW in refs always comes with a note", () => {
    for (const t of talks) if (t.cal_osha_refs.includes("REVIEW")) expect(t.review_notes.length, `#${t.number}`).toBeGreaterThan(0);
  });
  it("EN and ES quizzes have the same shape (one shared answer key)", () => {
    for (const t of talks) expect(t.es.quiz.length).toBe(t.en.quiz.length);
  });
  it("one separate video file per talk per language", () => {
    const paths = talks.flatMap((t) => [videoPath(t, "en"), videoPath(t, "es")]);
    expect(new Set(paths).size).toBe(104);
    expect(videoPath(talks[0], "es")).toBe("01-iipp-reporting-injuries/es.mp4");
  });
});
