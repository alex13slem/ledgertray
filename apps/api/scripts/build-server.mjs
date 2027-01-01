import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadApiEsbuild } from "./esbuild-shared.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { build, bundleSharedPlugin } = await loadApiEsbuild(root);

const distDir = join(root, "dist");
mkdirSync(distDir, { recursive: true });

await build({
  entryPoints: [join(root, "src", "server.ts")],
  bundle: true,
  platform: "node",
  target: "node24",
  format: "esm",
  packages: "external",
  plugins: [bundleSharedPlugin],
  sourcemap: true,
  outfile: join(distDir, "server.mjs"),
});
