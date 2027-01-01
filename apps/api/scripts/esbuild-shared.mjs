import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

export async function loadApiEsbuild(apiRoot) {
  const rootReq = createRequire(join(apiRoot, "package.json"));
  const corgeEntry = realpathSync(rootReq.resolve("@corgelabs/corge"));
  const corgePkgJson = join(dirname(corgeEntry), "..", "package.json");
  const esbuildPath = createRequire(corgePkgJson).resolve("esbuild");
  const { build } = await import(pathToFileURL(esbuildPath).href);
  const sharedEntry = join(apiRoot, "..", "..", "packages", "shared", "src", "index.ts");
  const emailsEntry = join(apiRoot, "..", "..", "packages", "emails", "dist", "index.mjs");
  const bundleSharedPlugin = {
    name: "bundle-ledgertray-workspace",
    setup(buildApi) {
      buildApi.onResolve({ filter: /^@ledgertray\/shared$/ }, () => ({
        path: sharedEntry,
      }));
      buildApi.onResolve({ filter: /^@ledgertray\/emails$/ }, () => ({
        path: emailsEntry,
      }));
    },
  };
  return { build, bundleSharedPlugin };
}
