import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5179,
    allowedHosts: ['qweillo.app', '*', 'http://localhost:5173'],
  },
});
