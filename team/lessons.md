# Biruni — Team Lessons Learned

> Keep this file short (max ~40 lines). Add a lesson only after a real bug, failed gate, or user correction. Prune stale rules regularly.

## Core (`core/` — MoonBit)
- MoonBit 1.0 RC1 (`moon 0.1.20261126`) under `--deny-warn`: use `#derive(Eq, Debug)` instead of legacy `derive(Show, Eq)` and explicit `Map([])` instead of ambiguous `{}`.
- On Windows, `C:\Users\Faker\.moon\bin\moon.exe` fails inside the standard sandbox (`UnauthorizedAccessException`) — try sandbox first, then re-run with `BypassSandbox: true`.

## Schema & Pipeline (`packages/schema/`, `pipeline/`, `data/`)
- Keep strict 64-char lowercase hex SHA-256 validation in `ManifestSchema`; in tests against `data/manifest.example.json`, assert raw placeholder rejection and validate a cloned copy with valid test hashes.
- WHO GHO OData `WHOSIS_000001` migrated `Dim1` from `'BTSX'` to `'SEX_BTSX'` (`Dim1Type: "SEX"`). Always keep non-empty payload sanity checks in `fetch:fixtures` so upstream schema shifts fail loudly.

## Frontend (`web/` — Svelte 5 + MapLibre)
- _(no entries yet)_

## Orchestrator & Workflow
- `.agents/agents/verifier.md`: never list both `read_file` and `view_file` under `tools` (both resolve to `read_file` and fail subagent executor init).
- Global Stop hook (`.agents/hooks/no_done_while_red.mjs`) inspects all modified packages via `git status`: when parallel workers edit disjoint packages (`core/` and `packages/schema/`), a mid-edit compile error in one blocks turn completion of the other until both are green.
