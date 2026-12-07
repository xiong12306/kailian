/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Served from https://xiong12306.github.io/kailian/
export default defineConfig({
  base: "/kailian/",
  plugins: [react(), tailwindcss()],
  test: { environment: "jsdom", setupFiles: ["./src/test-setup.ts"] },
});
