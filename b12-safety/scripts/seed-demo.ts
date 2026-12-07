import { serviceClient } from "./env";
import { loadDemoData } from "../lib/seed/demo-data";

if (process.env.NODE_ENV === "production" && !process.argv.includes("--force")) {
  console.error("Refusing to seed demo data with NODE_ENV=production. Pass --force if you really mean it.");
  process.exit(1);
}
const r = await loadDemoData(serviceClient());
console.log(`✓ demo data: ${r.people} people, ${r.meetings} meetings, ${r.signatures} signatures`);
