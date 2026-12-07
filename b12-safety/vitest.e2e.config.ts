import { defineConfig } from "vitest/config";
import path from "node:path";
const __dirname = import.meta.dirname;

/**
 * End-to-end tests: need the local Supabase stack (npm run local:up) and a running app
 * (npm run build && npm start, or E2E_BASE_URL=...). Run with: npm run test:e2e
 */
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname), "server-only": path.resolve(__dirname, "tests/stubs/empty.ts") } },
  test: { include: ["tests/e2e/**/*.e2e.ts"], testTimeout: 90_000, hookTimeout: 90_000, fileParallelism: false, globalSetup: ["tests/e2e/global-teardown.ts"] },
});
