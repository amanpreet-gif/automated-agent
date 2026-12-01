import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // Forward /api/... to the Express backend so the browser never makes cross-origin calls in dev.
    proxy: { "/api": "https://automated-agent-jzdi.onrender.com" },
  },
});
