import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import "./products.css";
import "./settings.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// No browser menu (Back, Refresh, Print) on right-click; text boxes keep theirs for copy and paste.
document.addEventListener("contextmenu", (e) => {
  if (!(e.target as Element).closest("input, textarea")) e.preventDefault();
});
