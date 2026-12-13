import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const webRoot = resolve(here, "..");
const repoRoot = resolve(webRoot, "..");
const sourceDir = join(repoRoot, "core", "_build", "js", "release", "build");
const targetDir = join(webRoot, "vendor", "biruni-core");

const FILES = ["core.js", "core.d.ts", "moonbit.d.ts"];

mkdirSync(targetDir, { recursive: true });

for (const file of FILES) {
  const src = join(sourceDir, file);
  if (!existsSync(src)) {
    console.error(
      `Missing MoonBit release build artifact: ${src}\nRun 'moon build --target js --release --frozen --deny-warn' inside core/ first.`,
    );
    process.exit(1);
  }
  const dest = join(targetDir, file);
  copyFileSync(src, dest);
  const digest = createHash("sha256").update(readFileSync(dest)).digest("hex").slice(0, 12);
  console.log(`synced ${file} -> web/vendor/biruni-core/${file} (sha256:${digest})`);
}
