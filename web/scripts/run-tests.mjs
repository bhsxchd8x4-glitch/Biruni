import { createRequire } from "node:module";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, "..");
const testDir = path.join(webRoot, "test");

// Resolve esbuild via vite's dependency tree so no duplicate package is required.
const webRequire = createRequire(path.join(webRoot, "package.json"));
const viteEntry = webRequire.resolve("vite");
const viteRequire = createRequire(viteEntry);
const esbuild = viteRequire("esbuild");

const testFiles = readdirSync(testDir)
  .filter((name) => name.endsWith(".test.ts"))
  .sort()
  .map((name) => path.join(testDir, name));

if (testFiles.length === 0) {
  console.error("No *.test.ts files found in web/test/");
  process.exit(1);
}

const outDir = mkdtempSync(path.join(tmpdir(), "biruni-web-test-"));
let exitCode = 1;

try {
  await esbuild.build({
    entryPoints: testFiles,
    outdir: outDir,
    outExtension: { ".js": ".mjs" },
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node22",
    sourcemap: "inline",
    logLevel: "warning",
  });

  const builtFiles = readdirSync(outDir)
    .filter((name) => name.endsWith(".test.mjs"))
    .sort()
    .map((name) => path.join(outDir, name));

  const res = spawnSync(process.execPath, ["--test", ...builtFiles], {
    cwd: webRoot,
    stdio: "inherit",
  });

  exitCode = res.status ?? 1;
} finally {
  rmSync(outDir, { recursive: true, force: true });
}

process.exit(exitCode);
