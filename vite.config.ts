import { defineConfig } from "vite";

export default defineConfig({
  server: {
    port: 5188,
    host: "0.0.0.0",
    watch: { ignored: ["**/data/**", "**/config.json"] },
  },
});
