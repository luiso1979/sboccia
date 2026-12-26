import "@fontsource/overlock/latin-400.css";
import "@fontsource/overlock/latin-700.css";
import "@fontsource/overlock/latin-900.css";
import "./app/styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App.tsx";
import { drawOpening } from "./app/install.ts";
import { onBackButton } from "./app/native.ts";
import { goBack } from "./app/route.ts";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

onBackButton(goBack);

// long after the first flower is on the screen
setTimeout(drawOpening, 2000);
