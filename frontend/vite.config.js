import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// The frontend only talks to the API Gateway.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: { "/api": env.GATEWAY_URL || "http://localhost:4000" },
    },
  };
});
