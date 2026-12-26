import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5179,
    strictPort: true,
    allowedHosts: ["*","http://localhost:5179",".qweillo.app"],
    proxy: {
      "/api": {
        target: "http://127.0.0.1:7000",
        changeOrigin: true,
      },
    },
  },
});
