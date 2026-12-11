import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Tests only. Kept apart from vite.config.js so the PWA plugin never runs here.
export default defineConfig({
  plugins: [react()],
  esbuild: { jsx: "automatic" },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.js"],
    include: ["src/**/*.test.{js,jsx}"],
    css: false,
  },
});
