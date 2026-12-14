import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Unique id of this build. The app compares it with /version.json to know a newer release exists.
const BUILD_ID = Date.now().toString(36);

const versionFile = () => ({
  name: "emit-version-json",
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ build: BUILD_ID }) });
  },
});

export default defineConfig({
  define: { __APP_BUILD__: JSON.stringify(BUILD_ID) },
  plugins: [
    react(),
    versionFile(),

    // ─── PWA PLUGIN (Silent Automatic Updates) ───
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: null,
      includeAssets: ["ak-logo.png", "apple-touch-icon.png", "favicon-64.png"],
      manifest: {
        name: "AKSoftech Attendance Management System",
        short_name: "AKSoftech Attendance",
        description:
          "AKSoftech Attendance Management System",
        theme_color: "#173B82",
        background_color: "#FFFFFF",
        display: "standalone",
        orientation: "portrait",
        scope: "/",
        start_url: "/",
        lang: "en",
        categories: ["education", "productivity"],
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
          { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
        shortcuts: [
          {
            name: "Mark Attendance",
            short_name: "Attendance",
            description: "Mark today's attendance",
            url: "/attendance/mark",
            icons: [{ src: "/icon-192.png", sizes: "192x192" }],
          },
          {
            name: "Students",
            short_name: "Students",
            description: "View students list",
            url: "/students",
            icons: [{ src: "/icon-192.png", sizes: "192x192" }],
          },
          {
            name: "Reports",
            short_name: "Reports",
            description: "View reports",
            url: "/reports",
            icons: [{ src: "/icon-192.png", sizes: "192x192" }],
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff,woff2}"],
        globIgnores: ["version.json"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api/, /^\/version\.json/],
        cleanupOutdatedCaches: true,
        clientsClaim: false, // open pages keep running; the new version applies on next open
        skipWaiting: true,
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "google-fonts-cache",
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "gstatic-fonts-cache",
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Examination data (marks, results, status) is never served from a cached copy.
            urlPattern: /\/api\/v1\/exams(\/|\?|$)/i,
            handler: "NetworkOnly",
          },
          {
            urlPattern: /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.onrender\.com\/api\//i,
            handler: "NetworkFirst",
            options: {
              cacheName: "api-cache",
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 60 * 5,
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /\/api\/.*/i,
            handler: "NetworkFirst",
            options: {
              cacheName: "local-api-cache",
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 60 * 5,
              },
            },
          },
          {
            urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp|ico)$/i,
            handler: "CacheFirst",
            options: {
              cacheName: "image-cache",
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
        ],
      },
      devOptions: {
        enabled: false,
        type: "module",
      },
    }),
  ],

  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },

  server: {
    host: "0.0.0.0",
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:5000",
        changeOrigin: true,
      },
    },
  },

  build: {
    outDir: "dist",
    sourcemap: false,
    target: "esnext",
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            if (
              id.includes("react-dom") ||
              id.includes("react/") ||
              id.includes("react-is") ||
              id.includes("scheduler")
            ) {
              return "vendor-react";
            }
            if (id.includes("react-router")) {
              return "vendor-router";
            }
            if (id.includes("@mui/icons-material")) {
              return "vendor-mui-icons";
            }
            if (
              id.includes("@mui/material") ||
              id.includes("@mui/system") ||
              id.includes("@mui/base") ||
              id.includes("@mui/utils") ||
              id.includes("@emotion/react") ||
              id.includes("@emotion/styled") ||
              id.includes("@emotion/cache") ||
              id.includes("@emotion/serialize") ||
              id.includes("@emotion/utils")
            ) {
              return "vendor-mui-core";
            }
            if (
              id.includes("recharts") ||
              id.includes("d3-") ||
              id.includes("victory-") ||
              id.includes("react-smooth")
            ) {
              return "vendor-charts";
            }
            if (id.includes("exceljs") || id.includes("file-saver")) {
              return "vendor-excel";
            }
            if (id.includes("jspdf")) {
              return "vendor-pdf";
            }
            if (
              id.includes("react-hook-form") ||
              id.includes("yup") ||
              id.includes("@hookform")
            ) {
              return "vendor-forms";
            }
            if (id.includes("axios")) {
              return "vendor-axios";
            }
            if (id.includes("notistack")) {
              return "vendor-notistack";
            }
            if (id.includes("@tanstack")) {
              return "vendor-tanstack";
            }
            if (id.includes("workbox") || id.includes("vite-plugin-pwa")) {
              return "vendor-pwa";
            }
            if (
              id.includes("date-fns") ||
              id.includes("dayjs") ||
              id.includes("lodash")
            ) {
              return "vendor-utils";
            }
            if (id.includes("react-dropzone")) {
              return "vendor-dropzone";
            }
            return "vendor";
          }
        },
      },
    },
  },

  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "react-router-dom",
      "@mui/material",
      "@mui/icons-material",
      "@emotion/react",
      "@emotion/styled",
      "axios",
      "@tanstack/react-query",
    ],
  },
});
