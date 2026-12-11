import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// GitHub Pages is hosted below a repository path; Vercel previews use the domain root.
const base = process.env.VERCEL ? "/" : "/Commercial-reports-portal/";

export default defineConfig({
  plugins: [react()],
  base,
});
