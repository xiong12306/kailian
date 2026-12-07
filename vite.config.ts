/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

const BASE = "/kailian/";

// Served from https://xiong12306.github.io/kailian/
export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "开练",
        short_name: "开练",
        description: "练什么、吃多少、体重怎么变，都记在手机上的健身助手",
        lang: "zh-CN",
        display: "standalone",
        background_color: "#0E1014",
        theme_color: "#0E1014",
        start_url: BASE,
        scope: BASE,
        icons: [
          { src: "pwa-192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512.png", sizes: "512x512", type: "image/png" },
          { src: "pwa-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // The app shell: code, styles, the page, icons and the woff2 display font (no browser here needs the .woff).
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        // The pose model and its wasm are 20 MB; they are cached at runtime the first time the form check loads them.
        globIgnores: ["mediapipe/**", "models/**"],
        // The Smiley Sans woff2 is about 1.15 MB.
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        // RegExps, not functions: a function would be copied into sw.js as source text and lose BASE.
        runtimeCaching: [
          {
            urlPattern: new RegExp(`^[^?#]*${BASE}mediapipe/`),
            handler: "CacheFirst",
            options: { cacheName: "mediapipe", cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: new RegExp(`^[^?#]*${BASE}models/`),
            handler: "CacheFirst",
            options: { cacheName: "models", cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
  test: { environment: "jsdom", setupFiles: ["./src/test-setup.ts"] },
});
