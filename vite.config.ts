import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    outDir: "dist/client",
    emptyOutDir: true,
    sourcemap: false,
    target: "es2022",
    cssMinify: true,
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: "tanstack", test: /@tanstack/ }, { name: "react-runtime", test: /node_modules\/react(-dom)?\// }] } } },
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:4825",
        changeOrigin: false,
      },
      "/robots.txt": {
        target: "http://127.0.0.1:4825",
        changeOrigin: false,
      },
    },
  },
});
