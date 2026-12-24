import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  // relative links only: it works in any folder of any site
  base: "./",
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "Sboccia",
        short_name: "Sboccia",
        description:
          "Un rompicapo da ricamare: libera i fili, riordina i rocchetti e fai sbocciare un fiore dopo l’altro.",
        lang: "it",
        display: "standalone",
        orientation: "portrait",
        background_color: "#B7C5CD",
        theme_color: "#B7C5CD",
        categories: ["games", "puzzle"],
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "icons/maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: { globPatterns: ["**/*.{html,js,css,woff2,png}"] },
    }),
  ],
  test: { include: ["test/**/*.test.ts"] },
});
