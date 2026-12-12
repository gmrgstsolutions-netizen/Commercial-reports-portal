import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// GitHub Pages is hosted below a repository path; Vercel previews use the domain root.
const base = process.env.VERCEL ? "/" : "/Commercial-reports-portal/";

export default defineConfig({
  plugins: [react()],
  base,
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (id.includes("/react/") || id.includes("/react-dom/") || id.includes("/scheduler/")) return "vendor-react";
          if (id.includes("/@supabase/")) return "vendor-supabase";
          if (id.includes("/xlsx/") || id.includes("/xlsx-js-style/")) return "vendor-spreadsheet";
          if (id.includes("/exceljs/")) return "vendor-exceljs";
        },
      },
    },
  },
});
