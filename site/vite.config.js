import { defineConfig } from "vite";
import solid from "vite-plugin-solid";

// Built into ../docs, which GitHub Pages serves at https://gene-94.github.io/peekless/
export default defineConfig({
  base: "/peekless/",
  plugins: [solid()],
  build: { outDir: "../docs", emptyOutDir: true, assetsInlineLimit: 0 },
});
