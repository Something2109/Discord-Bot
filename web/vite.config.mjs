import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Built next to the compiled server, which serves it
export default defineConfig({
  plugins: [react()],
  build: { outDir: "../dist/utils/web/public", emptyOutDir: true },
});
