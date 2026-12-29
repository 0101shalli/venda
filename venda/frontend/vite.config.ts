import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: {
    port: 3000,
    headers: { "X-Venda-Version": "1" }, // lets launch.py recognise this server
    proxy: {
      "/api": {
        target: `http://127.0.0.1:${loadEnv(mode, ".", "STORE_").STORE_API_PORT || "8000"}`,
        changeOrigin: true,
        secure: false,
      },
    },
  },
}));
