import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/smiley-sans/chinese-simplified-400-italic.css";
import "./index.css";
import App from "./app/App";

const root = document.getElementById("root");
if (!root) throw new Error("index.html 里缺少 #root");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
