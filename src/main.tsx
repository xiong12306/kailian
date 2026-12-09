import { Dexie } from "dexie";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/smiley-sans/chinese-simplified-400-italic.css";
import "./index.css";
import App from "./app/App";
import { reloadOnUpdate } from "./app/reloadOnUpdate";
import { PICTURE_URLS } from "./domain/demos";
import { startAutoSync } from "./sync/auto";

// The database before string ids and sync; nobody had data worth keeping in it.
void Dexie.delete("kailian");

const root = document.getElementById("root");
if (!root) throw new Error("index.html 里缺少 #root");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Runs for the app's whole life, so the function that stops it is not kept.
startAutoSync();

if ("serviceWorker" in navigator) reloadOnUpdate(navigator.serviceWorker, () => location.reload());

// Fetch every exercise picture while there is a connection, so the service worker has them in the gym.
// crossOrigin makes the responses readable, which is what lets them be cached.
for (const url of PICTURE_URLS) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = url;
}
