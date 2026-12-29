import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { ThemeProvider } from "./context/ThemeContext";
import App from "./App";
import { clearAuth, getAuth } from "./services/auth";
import { getLang } from "./utils/locale";
import "./styles.css";

const originalFetch = window.fetch.bind(window);
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  // Only our own API may see the token.
  const url = new URL(input instanceof Request ? input.url : input, window.location.href);
  const token = getAuth()?.token;
  if (!token || url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) {
    return originalFetch(input, init);
  }
  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${token}`);
  headers.set("X-Lang", getLang()); // the language of printed documents
  const response = await originalFetch(input, { ...init, headers });
  // The session ended (12 hours, disabled account, new password): sign in again.
  if (response.status === 401 && getAuth()?.token === token) {
    clearAuth();
    window.location.reload();
  }
  return response;
};

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
