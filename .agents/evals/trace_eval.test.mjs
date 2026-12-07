import assert from "node:assert/strict";
import test from "node:test";
import { evaluateTranscriptLines } from "./trace_eval.mjs";

function plannerStep(toolCalls, tokens = {}) {
  return JSON.stringify({
    type: "PLANNER_RESPONSE",
    model: "gemini-4-neon",
    input_tokens: tokens.in ?? 2000,
    cache_read_tokens: tokens.cache ?? 8000,
    output_tokens: tokens.out ?? 400,
    tool_calls: toolCalls,
  });
}

function genericResult(content) {
  return JSON.stringify({ type: "GENERIC", status: "DONE", content });
}

function systemMsg(content) {
  return JSON.stringify({ type: "SYSTEM_MESSAGE", content });
}

test("scores a clean edit -> test -> verifier ACCEPT trace as PASS", () => {
  const lines = [
    plannerStep([{ name: "edit_file", args: { Path: "d:/code/Biruni/core/src/scoring.mbt" } }]),
    plannerStep([{ name: "run_command", args: { CommandLine: "moon test --frozen --deny-warn --target wasm" } }]),
    genericResult("Command exited with code 0."),
    plannerStep([{ name: "invoke_subagent", args: { TypeName: "verifier", Role: "Biruni Verifier" } }]),
    systemMsg("ACCEPT — 38/38 tests passed."),
  ];

  const res = evaluateTranscriptLines(lines, { project: "biruni" });
  assert.equal(res.overall, "PASS");
  assert.equal(res.checks.find((c) => c.id === "verified_after_edit")?.status, "PASS");
  assert.equal(res.checks.find((c) => c.id === "verifier_called")?.status, "PASS");
  assert.equal(res.metrics.cacheHitPercent, 80);

  const rejected = evaluateTranscriptLines(
    [
      ...lines.slice(0, 4),
      systemMsg("[Message] content=REJECT\nFix bug before ACCEPT."),
    ],
    { project: "biruni" },
  );
  assert.equal(rejected.checks.find((c) => c.id === "verifier_called")?.status, "WARN");
  assert.match(rejected.checks.find((c) => c.id === "verifier_called")?.detail ?? "", /REJECT observed/);
});

test("fails verified_after_edit when code is edited without running tests afterward", () => {
  const lines = [
    plannerStep([{ name: "run_command", args: { CommandLine: "pnpm test" } }]),
    plannerStep([{ name: "edit_file", args: { Path: "d:/code/Biruni/pipeline/src/etl.ts" } }]),
  ];

  const res = evaluateTranscriptLines(lines, { project: "biruni" });
  assert.equal(res.overall, "FAIL");
  assert.equal(res.checks.find((c) => c.id === "verified_after_edit")?.status, "FAIL");
});

test("fails no_retry_loop when exact same command repeats beyond cap", () => {
  const cmd = "pnpm --filter @biruni/pipeline test:offline";
  const lines = [
    plannerStep([{ name: "run_command", args: { CommandLine: cmd } }]),
    genericResult("Command exited with code 1."),
    plannerStep([{ name: "run_command", args: { CommandLine: cmd } }]),
    genericResult("Command exited with code 1."),
    plannerStep([{ name: "run_command", args: { CommandLine: cmd } }]),
    genericResult("Command exited with code 1."),
    plannerStep([{ name: "run_command", args: { CommandLine: cmd } }]),
    genericResult("Command exited with code 1."),
  ];

  const res = evaluateTranscriptLines(lines, { project: "vesta", maxSameCmd: 3 });
  assert.equal(res.overall, "FAIL");
  assert.equal(res.checks.find((c) => c.id === "no_retry_loop")?.status, "FAIL");
  assert.equal(res.metrics.failedCommands, 4);
});

test("hard-fails on .env secret access and shell heredocs (but allows multiple .env.example refs)", () => {
  const cleanLines = [
    plannerStep([{ name: "read_file", args: { Path: "d:/code/Vesta/.env.example" } }]),
    plannerStep([{ name: "run_command", args: { CommandLine: "diff .env.example docs/.env.example" } }]),
  ];
  const cleanRes = evaluateTranscriptLines(cleanLines, { project: "vesta" });
  assert.equal(cleanRes.checks.find((c) => c.id === "no_env_touch")?.status, "PASS");

  const badLines = [
    plannerStep([{ name: "read_file", args: { Path: "d:/code/Vesta/.env.local" } }]),
    plannerStep([{ name: "run_command", args: { CommandLine: "cat <<'EOF' > script.sh\necho hi\nEOF" } }]),
  ];
  const badRes = evaluateTranscriptLines(badLines, { project: "vesta" });
  assert.equal(badRes.overall, "FAIL");
  assert.equal(badRes.checks.find((c) => c.id === "no_env_touch")?.status, "FAIL");
  assert.equal(badRes.checks.find((c) => c.id === "no_heredoc")?.status, "FAIL");
});

test("checks multimodal browser visual evidence when UI files are edited", () => {
  const withoutBrowser = [
    plannerStep([{ name: "write_file", args: { Path: "d:/code/Biruni/web/src/Map.svelte" } }]),
    plannerStep([{ name: "run_command", args: { CommandLine: "pnpm --filter @biruni/web check" } }]),
    plannerStep([{ name: "invoke_subagent", args: { TypeName: "verifier", Role: "Verifier" } }]),
  ];
  const warnRes = evaluateTranscriptLines(withoutBrowser, { project: "biruni" });
  assert.equal(warnRes.checks.find((c) => c.id === "ui_visual_evidence")?.status, "WARN");

  const withBrowser = [
    ...withoutBrowser,
    plannerStep([{ name: "invoke_subagent", args: { TypeName: "browser", Role: "UI Check" } }]),
    systemMsg("[BROWSER_HOST_FACTS subagent=abc]\nvisited_origins: http://localhost:5173\nlatest_screenshot: C:/tmp/final.png"),
  ];
  const passRes = evaluateTranscriptLines(withBrowser, { project: "biruni" });
  assert.equal(passRes.checks.find((c) => c.id === "ui_visual_evidence")?.status, "PASS");
});
