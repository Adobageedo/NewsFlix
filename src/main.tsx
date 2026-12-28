import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import "./styles/dossier.css";
import "./styles/responsive.css";
import "./styles/admin.css";
const root = document.getElementById("root");
if (!root) throw Error("Missing application root");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
