import fs from "node:fs";
import path from "node:path";
import { TalkFile } from "./schema";

/** Reads + validates every /content/talks/*.json. Throws with all problems listed. */
export function readTalkFiles(root = /* turbopackIgnore: true */ process.cwd()): TalkFile[] {
  const dir = path.join(root, "content", "talks");
  const problems: string[] = [];
  const talks: TalkFile[] = [];
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
    const parsed = TalkFile.safeParse(JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")));
    if (parsed.success) talks.push(parsed.data);
    else problems.push(`${f}: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
  }
  if (problems.length) throw new Error("Invalid talk files:\n" + problems.join("\n"));
  return talks;
}
