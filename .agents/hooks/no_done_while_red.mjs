/**
 * Antigravity Stop hook for Biruni (cross-platform: Windows + macOS/Linux).
 *
 * Blocks turn completion while fast verification gates are red for modified packages.
 * Runs only checks for packages that actually have changes AND are already scaffolded.
 * Never runs `moon prove` (reserved for M1.4) or live network fetches.
 */

import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const MAX_EXECUTIONS = 3;
const OUTPUT_TAIL_CHARS = 1500;
const IS_WIN = process.platform === "win32";

function emit(decision, reason) {
  const payload = reason ? { decision, reason } : { decision };
  process.stdout.write(JSON.stringify(payload));
}

function readHookInput() {
  try {
    const raw = readFileSync(0, "utf8").trim();
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function resolveRepoRoot(hookInput) {
  if (Array.isArray(hookInput.workspacePaths) && hookInput.workspacePaths.length > 0) {
    const candidate = hookInput.workspacePaths[0];
    if (typeof candidate === "string" && existsSync(candidate)) {
      return candidate;
    }
  }
  if (typeof hookInput.cwd === "string" && hookInput.cwd && existsSync(hookInput.cwd)) {
    return hookInput.cwd;
  }
  // .agents/hooks/no_done_while_red.mjs -> repo root is 2 levels up
  const here = dirname(fileURLToPath(import.meta.url));
  return resolve(here, "..", "..");
}

function changedFiles(repo) {
  if (!existsSync(join(repo, ".git"))) return [];
  const res = spawnSync("git", ["status", "--porcelain"], {
    cwd: repo,
    encoding: "utf8",
    timeout: 15_000,
  });
  if (res.status !== 0 || !res.stdout) return [];

  const files = [];
  for (const line of res.stdout.split(/\r?\n/)) {
    if (line.length < 4) continue;
    let entry = line.slice(3).trim();
    if (entry.includes(" -> ")) {
      entry = entry.split(" -> ")[1].trim();
    }
    entry = entry.replace(/^"|"$/g, "").replace(/\\/g, "/");
    if (entry) files.push(entry);
  }
  return files;
}

function hasNpmScript(packageJsonPath, scriptName) {
  if (!existsSync(packageJsonPath)) return false;
  try {
    const pkg = JSON.parse(readFileSync(packageJsonPath, "utf8"));
    return Boolean(pkg?.scripts && Object.prototype.hasOwnProperty.call(pkg.scripts, scriptName));
  } catch {
    return false;
  }
}

function resolveMoonBin() {
  const homeBin = join(homedir(), ".moon", "bin", IS_WIN ? "moon.exe" : "moon");
  if (existsSync(homeBin)) return homeBin;
  const probe = spawnSync(IS_WIN ? "moon.exe" : "moon", ["version"], {
    encoding: "utf8",
    timeout: 5_000,
  });
  return probe.status === 0 ? (IS_WIN ? "moon.exe" : "moon") : null;
}

function resolvePnpmBin() {
  const candidates = IS_WIN ? ["pnpm.cmd", "pnpm"] : ["pnpm"];
  for (const bin of candidates) {
    const probe = spawnSync(bin, ["-v"], {
      encoding: "utf8",
      shell: IS_WIN && bin.endsWith(".cmd"),
      timeout: 5_000,
    });
    if (probe.status === 0) return bin;
  }
  return null;
}

function buildChecks(repo, files) {
  const checks = [];
  const touchedCore = files.some((f) => f.startsWith("core/"));
  const touchedSchema = files.some((f) => f.startsWith("packages/schema/"));
  const touchedPipeline = files.some((f) => f.startsWith("pipeline/"));
  const touchedWeb = files.some((f) => f.startsWith("web/"));

  if (touchedCore && existsSync(join(repo, "core", "moon.mod"))) {
    const moon = resolveMoonBin();
    if (moon) {
      const coreDir = join(repo, "core");
      checks.push({
        label: "moon check (core/)",
        bin: moon,
        args: ["check", "--frozen", "--deny-warn"],
        cwd: coreDir,
        shell: false,
      });
      checks.push({
        label: "moon test --target wasm (core/)",
        bin: moon,
        args: ["test", "--frozen", "--deny-warn", "--target", "wasm"],
        cwd: coreDir,
        shell: false,
      });
      checks.push({
        label: "moon test --target js (core/)",
        bin: moon,
        args: ["test", "--frozen", "--deny-warn", "--target", "js"],
        cwd: coreDir,
        shell: false,
      });
    }
  }

  const needPnpm = touchedSchema || touchedPipeline || touchedWeb;
  if (needPnpm) {
    const pnpm = resolvePnpmBin();
    if (pnpm) {
      const useShell = IS_WIN && pnpm.endsWith(".cmd");
      if (touchedSchema && hasNpmScript(join(repo, "packages", "schema", "package.json"), "typecheck")) {
        checks.push({
          label: "schema typecheck",
          bin: pnpm,
          args: ["--filter", "@biruni/schema", "typecheck"],
          cwd: repo,
          shell: useShell,
        });
      }
      if (touchedPipeline && hasNpmScript(join(repo, "pipeline", "package.json"), "test:offline")) {
        checks.push({
          label: "pipeline test:offline",
          bin: pnpm,
          args: ["--filter", "@biruni/pipeline", "test:offline"],
          cwd: repo,
          shell: useShell,
        });
      }
      if (touchedWeb && hasNpmScript(join(repo, "web", "package.json"), "check")) {
        checks.push({
          label: "web svelte-check",
          bin: pnpm,
          args: ["--filter", "@biruni/web", "check"],
          cwd: repo,
          shell: useShell,
        });
      }
      if (touchedWeb && hasNpmScript(join(repo, "web", "package.json"), "build")) {
        checks.push({
          label: "web vite build",
          bin: pnpm,
          args: ["--filter", "@biruni/web", "build"],
          cwd: repo,
          shell: useShell,
        });
      }
    }
  }

  const archGuardPath = join(repo, ".agents", "checks", "arch_guard.mjs");
  if (files.length > 0 && existsSync(archGuardPath)) {
    checks.push({
      label: "architecture guard",
      bin: process.execPath,
      args: [archGuardPath, repo],
      cwd: repo,
      shell: false,
    });
  }

  return checks;
}

function main() {
  const hookInput = readHookInput();

  const terminationReason = hookInput.terminationReason ?? "NO_TOOL_CALL";
  if (terminationReason && terminationReason !== "NO_TOOL_CALL") {
    emit("stop");
    return;
  }

  const executionNum = Number(hookInput.executionNum ?? 0);
  if (executionNum >= MAX_EXECUTIONS) {
    emit("stop");
    return;
  }

  const repo = resolveRepoRoot(hookInput);
  const files = changedFiles(repo);
  if (files.length === 0) {
    emit("stop");
    return;
  }

  const checks = buildChecks(repo, files);
  if (checks.length === 0) {
    emit("stop");
    return;
  }

  for (const check of checks) {
    const res = spawnSync(check.bin, check.args, {
      cwd: check.cwd,
      encoding: "utf8",
      shell: check.shell,
      timeout: 120_000,
    });

    if (res.error) {
      emit(
        "continue",
        `Gate '${check.label}' failed to execute: ${res.error.message}\n` +
          "Fix the root cause before finishing. Never weaken or delete tests."
      );
      return;
    }

    if (res.status !== 0) {
      const combined = `${res.stdout ?? ""}\n${res.stderr ?? ""}`.trim();
      const tail =
        combined.length > OUTPUT_TAIL_CHARS
          ? combined.slice(-OUTPUT_TAIL_CHARS)
          : combined;
      emit(
        "continue",
        `Gate '${check.label}' is RED (exit ${res.status}).\n` +
          "Fix the root cause. Never weaken or delete assertions/tests.\n" +
          "If the exact same error repeats twice, stop and escalate to the user.\n\n" +
          tail
      );
      return;
    }
  }

  emit("stop");
}

main();
