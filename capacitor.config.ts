import type { CapacitorConfig } from "@capacitor/cli";

/** The game as an Android app: the same pages, inside the package. */
const config: CapacitorConfig = {
  // the name Google Play knows it by: it can never change once published
  appId: "it.elgao.sboccia",
  appName: "Sboccia",
  webDir: "dist-app",
  backgroundColor: "#B7C5CD",
  plugins: {
    SystemBars: {
      // dark icons over the cloth, also when the phone is in dark mode
      style: "LIGHT",
      initialViewportFitValueHint: "cover",
    },
  },
};

export default config;
