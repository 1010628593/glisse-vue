import { fileURLToPath } from "node:url";
import vue from "@vitejs/plugin-vue";
import vueJsx from "@vitejs/plugin-vue-jsx";
import { defineConfig } from "vite";

// The docs run against the library source, so a change to the glass shows here at once.
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [vue(), vueJsx()],
  resolve: {
    alias: {
      "glisse-vue": fileURLToPath(new URL("../src/index.ts", import.meta.url)),
    },
  },
  server: { port: 43123, host: true, strictPort: true },
});
