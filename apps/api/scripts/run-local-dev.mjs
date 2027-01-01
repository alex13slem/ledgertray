import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadApiEsbuild } from "./esbuild-shared.mjs";

const bundleOnly = process.argv.includes("--bundle-only");
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { build, bundleSharedPlugin } = await loadApiEsbuild(root);

const outfile = join(root, ".corge", "server.mjs");
await build({
  entryPoints: [join(root, "src", "server.ts")],
  bundle: true,
  platform: "node",
  target: "node24",
  format: "esm",
  packages: "external",
  plugins: [bundleSharedPlugin],
  outfile,
});

if (!bundleOnly) {
  const envArgs = [
    `--env-file-if-exists=${join(root, "..", "..", ".env")}`,
    `--env-file-if-exists=${join(root, ".env")}`,
  ];
  execFileSync(process.execPath, [...envArgs, outfile], { stdio: "inherit" });
}
