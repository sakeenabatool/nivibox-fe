// Sentry first (Assignment 7): it must be initialised before the app renders.
import { initSentry, rootErrorOptions } from "./monitoring/sentry";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "./App.jsx";
import AppErrorBoundary from "./components/AppErrorBoundary.jsx";
import { AuthProvider } from "./context/AuthProvider.jsx";
import "./index.css";

initSentry();

createRoot(document.getElementById("root"), rootErrorOptions).render(
    <StrictMode>
        {/* Last resort: errors outside the page boundary in Layout (e.g. the navbar). */}
        <AppErrorBoundary inLayout={false}>
            <BrowserRouter>
                <AuthProvider>
                    <App />
                </AuthProvider>
            </BrowserRouter>
        </AppErrorBoundary>
    </StrictMode>
);
