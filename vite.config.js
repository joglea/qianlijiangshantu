import { defineConfig } from "vite";
export default defineConfig({
  base: "./",
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 5000,
    rollupOptions: {
      input: [
        "index.html",
        "folio.html",
        "mountains.html",
        "review.html",
        "forms.html",
      ],
    },
  },
  server: {
    host: "127.0.0.1",
    port: 5190,
    strictPort: true,
    fs: { allow: [".."] },
  },
  preview: { host: "127.0.0.1", port: 4190, strictPort: true },
});
