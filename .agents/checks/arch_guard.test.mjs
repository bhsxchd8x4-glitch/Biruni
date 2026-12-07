import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { runArchGuard } from "./arch_guard.mjs";

function makeTempRepo() {
  const root = mkdtempSync(join(tmpdir(), "biruni-arch-guard-"));
  mkdirSync(join(root, "web", "src"), { recursive: true });
  mkdirSync(join(root, "pipeline", "src"), { recursive: true });
  return root;
}

test("passes on clean Svelte 5 and isolated pipeline files", () => {
  const root = makeTempRepo();
  try {
    writeFileSync(
      join(root, "web", "src", "Map.svelte"),
      `<script lang="ts">\n  import { helper } from "../my-pipeline/helper.js";\n  let { scores } = $props();\n  const count = $derived(scores.length + helper());\n</script>\n<div>{count}</div>\n`,
    );
    writeFileSync(
      join(root, "pipeline", "src", "etl.ts"),
      `import { WorldSnapshotSchema } from "@biruni/schema";\nimport { fmt } from "../my-web/fmt.js";\nexport const ok = Boolean(WorldSnapshotSchema && fmt);\n`,
    );
    const res = runArchGuard(root);
    assert.equal(res.ok, true);
    assert.equal(res.violations.length, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("catches legacy Svelte 4 syntax, cross-boundary imports, and web scoring math", () => {
  const root = makeTempRepo();
  try {
    writeFileSync(
      join(root, "web", "src", "Bad.svelte"),
      `<script lang="ts">\n  import { x } from "@biruni/pipeline";\n  import { y } from "../pipeline";\n  export let country;\n  $: doubled = country * 2;\n  function computeZScore(v: number) { return v; }\n</script>\n`,
    );
    writeFileSync(
      join(root, "pipeline", "src", "bad.ts"),
      `import { ui } from "../web";\nexport const ref = ui;\n`,
    );
    const res = runArchGuard(root);
    assert.equal(res.ok, false);
    const rules = res.violations.map((v) => v.rule);
    assert.equal(rules.filter((r) => r === "boundary-web-no-pipeline-import").length, 2);
    assert.ok(rules.includes("svelte5-runes-only"));
    assert.ok(rules.includes("no-scoring-math-in-web"));
    assert.ok(rules.includes("boundary-pipeline-no-web-import"));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
