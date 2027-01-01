import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import sveltePlugin from "esbuild-svelte";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const distDir = join(root, "dist");
mkdirSync(distDir, { recursive: true });

await build({
  entryPoints: [join(root, "src", "index.ts")],
  bundle: true,
  platform: "node",
  target: "node24",
  format: "esm",
  mainFields: ["svelte", "module", "main"],
  conditions: ["svelte", "import", "module", "default"],
  plugins: [
    sveltePlugin({
      compilerOptions: {
        generate: "server",
        css: "injected",
      },
      preprocess: [],
    }),
  ],
  outfile: join(distDir, "index.mjs"),
});

console.log("[emails] built dist/index.mjs");
