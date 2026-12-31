import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // The files share one database, and the pending badge counts every card in it.
  test: { fileParallelism: false, globalSetup: "tests/global-setup.ts" },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
