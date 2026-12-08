import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/smiley-sans/chinese-simplified-400-italic.css";
import "./index.css";
import App from "./app/App";
import { reloadOnUpdate } from "./app/reloadOnUpdate";
import { DEMO_URLS, STILL_URLS } from "./domain/demos";

const root = document.getElementById("root");
if (!root) throw new Error("index.html 里缺少 #root");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if ("serviceWorker" in navigator) reloadOnUpdate(navigator.serviceWorker, () => location.reload());

// Fetch every exercise picture while there is a connection, so the service worker has them in the gym.
// crossOrigin makes the responses readable, which is what lets them be cached.
for (const url of [...STILL_URLS, ...DEMO_URLS]) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = url;
}
