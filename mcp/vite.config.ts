import { defineConfig } from "vite";
import { builtinModules } from "node:module";

// Node-/SSR-Build: wir bauen einen Server, kein Frontend-Bundle.
// Entry ist src/index.ts, Ausgabe nach dist/index.js (ESM).
export default defineConfig({
  build: {
    target: "node20",
    outDir: "dist",
    ssr: true,
    minify: false,
    rollupOptions: {
      input: "src/index.ts",
      output: {
        entryFileNames: "index.js",
        format: "es",
      },
      // node_modules nicht ins Bundle ziehen -> klein & einfach deploybar.
      external: [
        ...builtinModules,
        ...builtinModules.map((m) => `node:${m}`),
        /^@modelcontextprotocol\//,
        "express",
        "zod",
      ],
    },
  },
  ssr: {
    target: "node",
  },
});
