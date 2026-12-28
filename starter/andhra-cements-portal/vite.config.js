import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// GitHub Pages serves the portal from a repository subpath.
// Vercel preview deployments serve it from the domain root.
export default defineConfig({
  plugins: [react()],
  base: process.env.VERCEL ? "/" : "/Commercial-reports-portal/",
});
