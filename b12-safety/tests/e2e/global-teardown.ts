import { serviceClient } from "../../scripts/env";

/** E2E records are append-only and stay; just hide the test crews/people so the demo dashboard stays clean. */
export async function teardown() {
  const sb = serviceClient();
  await sb.from("crews").update({ active: false }).like("name", "E2E Crew %");
  await sb.from("profiles").update({ active: false }).like("full_name", "E2E %");
}
