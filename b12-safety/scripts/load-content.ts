import { serviceClient } from "./env";
import { readTalkFiles } from "../lib/content/load-files";
import { loadContent } from "../lib/seed/load-content";

const r = await loadContent(serviceClient(), readTalkFiles());
console.log(`✓ ${r.talks} talks, ${r.newVersions} new version(s)`);
