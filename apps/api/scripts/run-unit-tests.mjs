import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadApiEsbuild } from "./esbuild-shared.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { build, bundleSharedPlugin } = await loadApiEsbuild(root);

const testsDir = join(root, "tests");
const suites = readdirSync(testsDir)
  .filter((name) => name.endsWith(".test.ts"))
  .sort();
const outfiles = [];

for (const suite of suites) {
  const outfile = join(root, ".corge", suite.replace(/\.ts$/, ".mjs"));
  await build({
    entryPoints: [join(testsDir, suite)],
    bundle: true,
    platform: "node",
    target: "node24",
    format: "esm",
    packages: "external",
    plugins: [bundleSharedPlugin],
    outfile,
  });
  outfiles.push(outfile);
}

execFileSync(process.execPath, ["--test", ...outfiles], { stdio: "inherit" });
