import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit tests for plain TypeScript helpers (validation, formatting). Run: npm test
export default defineConfig({
  resolve: {
    // Same "@/…" imports as in the app (tsconfig "paths")
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
