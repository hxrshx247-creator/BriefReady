import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";
import "./landing.css";
import "./setup.css";
import "./review.css";

const root = document.getElementById("root")!;

// The page asks for this script again when it is late or fails (vite.config.ts), so a second copy may arrive.
if (!root.dataset.started) {
  root.dataset.started = "true";
  try {
    sessionStorage.removeItem("briefready.reloaded");
  } catch {
    // Storage is blocked. Nothing was saved there either.
  }
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
