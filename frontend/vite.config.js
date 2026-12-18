import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Absolute asset paths: relative ones break when a page such as /cart/CART2 is opened directly
  base: "/",
  server: {
    port: 5174,
    // In development the backend runs separately; forward /api so the page and the API share
    // one origin, as in production (the sign-in cookie only works that way)
    proxy: {
      "/api": "http://localhost:8001",
    },
  },
  build: {
    outDir: "dist",
  },
});
