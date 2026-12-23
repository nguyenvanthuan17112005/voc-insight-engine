import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/inter/vietnamese-400.css";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/vietnamese-600.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/vietnamese-700.css";
import "@fontsource/inter/latin-700.css";
import "./index.css";
import App from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
