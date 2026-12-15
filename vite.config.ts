import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [react()],
  server: {host:"127.0.0.1"},
  resolve: {
    extensions: [".mjs", ".js", ".ts", ".tsx", ".json"],
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    assetsInlineLimit: 100000000,
    chunkSizeWarningLimit: 1500,
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
  },
});
