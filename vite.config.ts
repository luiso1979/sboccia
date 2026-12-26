import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { VitePWA } from "vite-plugin-pwa";

const icon = (name: string, size: number) => ({
  src: `icons/${name}.png`,
  sizes: `${size}x${size}`,
  type: "image/png",
});

/** Pictures shown by the browser when it asks whether to install the game. */
const shot = (name: string, sizes: string, label: string) => ({
  src: `shots/${name}.jpg`,
  sizes,
  type: "image/jpeg",
  form_factor: name === "wide" ? ("wide" as const) : ("narrow" as const),
  label,
});

export default defineConfig(({ mode }) => ({
  // relative links only: it works in any folder of any site
  base: "./",
  // the pages for the Android app, apart from those for the site
  build: { outDir: mode === "app" ? "dist-app" : "dist" },
  plugins: [
    react(),
    VitePWA({
      // inside the app every file is already on the phone
      disable: mode === "app",
      // src/app/version.ts registers it, and lets new versions in
      injectRegister: false,
      registerType: "prompt",
      manifest: {
        name: "Sboccia",
        short_name: "Sboccia",
        description:
          "Un rompicapo da ricamare: libera i fili, riordina i rocchetti e fai sbocciare un fiore dopo l’altro.",
        lang: "it",
        display: "standalone",
        background_color: "#B7C5CD",
        theme_color: "#B7C5CD",
        categories: ["games", "puzzle"],
        icons: [
          icon("icon-192", 192),
          icon("icon-512", 512),
          { ...icon("maskable-512", 512), purpose: "maskable" },
        ],
        shortcuts: [
          {
            name: "Fiore del giorno",
            url: "./#/giorno",
            icons: [icon("icon-192", 192)],
          },
        ],
        screenshots: [
          shot("table", "780x1560", "Tiri i fili fino ai rocchetti"),
          shot("bloomed", "780x1560", "Il fiore è sbocciato"),
          shot("collection", "780x1560", "La raccolta dei fiori fatti"),
          shot(
            "wide",
            "1280x800",
            "Dal tavolo ai rocchetti, dai rocchetti al fiore",
          ),
        ],
      },
      workbox: { globPatterns: ["**/*.{html,js,css,woff2,png}"] },
    }),
  ],
  test: { include: ["test/**/*.test.ts"] },
}));
