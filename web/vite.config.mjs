import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Built next to the compiled server, which serves it
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { outDir: "../dist/utils/web/public", emptyOutDir: true },
});
