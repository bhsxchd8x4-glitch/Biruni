/**
 * Deterministic Architecture & Hygiene Guard for Biruni (Layer 2).
 *
 * Fast, zero-dependency static checks run in the Stop hook and GitHub PR CI:
 * 1. No committed/tracked .env secret files (only .env.example allowed).
 * 2. Strict workspace boundaries: web/ never imports pipeline/, pipeline/ never imports web/.
 * 3. Svelte 5 Runes only in web/src/*.svelte (no legacy `export let` or `$:` statements).
 * 4. No scoring/normalization math function definitions in web/src/ (belongs in MoonBit core/).
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const CODE_EXTS = new Set([".ts", ".tsx", ".js", ".mjs", ".svelte"]);
const IGNORE_DIRS = new Set(["node_modules", "dist", ".svelte-kit", ".git", "target", "_build"]);

const FORBIDDEN_SCORING_FN =
  /\b(?:function\s+|(?:export\s+)?const\s+)(?:compute(?:All)?Scores?|normalize(?:Anchored|ZScore|Indicator)|computeZScore|computeGeometric(?:Mean)?|computeArithmetic(?:Mean)?|computeTrend(?:Direction)?|calculateScore)\b/;

function walkFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    if (IGNORE_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      walkFiles(full, out);
    } else if (st.isFile() && CODE_EXTS.has(extname(entry))) {
      out.push(full);
    }
  }
  return out;
}

function checkTrackedEnvFiles(repoRoot, violations) {
  if (!existsSync(join(repoRoot, ".git"))) return;
  const res = spawnSync("git", ["ls-files"], {
    cwd: repoRoot,
    encoding: "utf8",
    timeout: 10_000,
  });
  if (res.status !== 0 || !res.stdout) return;

  for (const rawLine of res.stdout.split(/\r?\n/)) {
    const file = rawLine.trim().replace(/\\/g, "/");
    if (!file) continue;
    const base = file.split("/").pop() ?? "";
    if (/^\.env(?:\..+)?$/i.test(base) && !/^\.env\.example$/i.test(base)) {
      violations.push({
        rule: "no-tracked-env",
        file,
        line: 1,
        message: "Secret environment file must never be tracked in Git.",
      });
    }
  }
}

function extractSvelteScriptBlocks(content) {
  const blocks = [];
  const regex = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = regex.exec(content)) !== null) {
    const startOffset = match.index + match[0].indexOf(">") + 1;
    const startLine = content.slice(0, startOffset).split(/\r?\n/).length;
    blocks.push({ body: match[1], startLine });
  }
  return blocks;
}

function checkWebFile(repoRoot, filePath, violations) {
  const rel = relative(repoRoot, filePath).replace(/\\/g, "/");
  const content = readFileSync(filePath, "utf8");
  const lines = content.split(/\r?\n/);

  lines.forEach((line, idx) => {
    if (line.includes("arch-guard: allow")) return;

    if (/from\s+["'](?:@biruni\/pipeline(?:\/|["'])|\.\.?\/(?:.*\/)?pipeline(?:\/|["']))/.test(line)) {
      violations.push({
        rule: "boundary-web-no-pipeline-import",
        file: rel,
        line: idx + 1,
        message: "web/ must not import from pipeline/. Share contracts via @biruni/schema.",
      });
    }

    if (FORBIDDEN_SCORING_FN.test(line)) {
      violations.push({
        rule: "no-scoring-math-in-web",
        file: rel,
        line: idx + 1,
        message: "Scoring/normalization logic belongs strictly in MoonBit core/, never in web/.",
      });
    }
  });

  if (extname(filePath) === ".svelte") {
    for (const block of extractSvelteScriptBlocks(content)) {
      const scriptLines = block.body.split(/\r?\n/);
      scriptLines.forEach((line, offset) => {
        if (line.includes("arch-guard: allow")) return;
        const lineNo = block.startLine + offset;
        if (/^\s*export\s+let\s+/.test(line)) {
          violations.push({
            rule: "svelte5-runes-only",
            file: rel,
            line: lineNo,
            message: "Legacy Svelte 4 `export let` detected; use `$props()` instead.",
          });
        }
        if (/^\s*\$:\s+/.test(line)) {
          violations.push({
            rule: "svelte5-runes-only",
            file: rel,
            line: lineNo,
            message: "Legacy Svelte 4 `$:` reactive label detected; use `$derived` / `$effect`.",
          });
        }
      });
    }
  }
}

function checkPipelineFile(repoRoot, filePath, violations) {
  const rel = relative(repoRoot, filePath).replace(/\\/g, "/");
  const lines = readFileSync(filePath, "utf8").split(/\r?\n/);

  lines.forEach((line, idx) => {
    if (line.includes("arch-guard: allow")) return;
    if (/from\s+["'](?:@biruni\/web(?:\/|["'])|\.\.?\/(?:.*\/)?web(?:\/|["']))/.test(line)) {
      violations.push({
        rule: "boundary-pipeline-no-web-import",
        file: rel,
        line: idx + 1,
        message: "pipeline/ must not import from web/. Share contracts via @biruni/schema.",
      });
    }
  });
}

export function runArchGuard(repoRoot) {
  const violations = [];
  checkTrackedEnvFiles(repoRoot, violations);

  for (const filePath of walkFiles(join(repoRoot, "web", "src"))) {
    checkWebFile(repoRoot, filePath, violations);
  }
  for (const filePath of walkFiles(join(repoRoot, "pipeline", "src"))) {
    checkPipelineFile(repoRoot, filePath, violations);
  }

  return {
    ok: violations.length === 0,
    violations,
  };
}

const isDirectRun =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const here = dirname(fileURLToPath(import.meta.url));
  const repoRoot = process.argv[2] ? resolve(process.argv[2]) : resolve(here, "..", "..");
  const result = runArchGuard(repoRoot);

  if (result.ok) {
    console.log("arch-guard: PASS (0 violations)");
    process.exit(0);
  }

  console.error(`arch-guard: FAIL (${result.violations.length} violation(s))`);
  for (const v of result.violations) {
    console.error(`  - [${v.rule}] ${v.file}:${v.line} — ${v.message}`);
  }
  process.exit(1);
}
