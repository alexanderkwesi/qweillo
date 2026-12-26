import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5179,
    strictPort: true,
    allowedHosts: ["*","http://localhost:5179",".qweillo.app"],
    proxy: {
      "/api": {
        target: "http://qweillo-0a10ff.localhost:8100",
        changeOrigin: true,
      },
    },
  },
});
