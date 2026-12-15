# Biruni — Team Lessons Learned

> Keep this file short (max ~40 lines). Add a lesson only after a real bug, failed gate, or user correction. Prune stale rules regularly.

## Core (`core/` — MoonBit)
- MoonBit 1.0 RC1 (`moon 0.1.20261126`) under `--deny-warn`: use `#derive(Eq, Debug)` (not `derive(Show, Eq)`), `Map([])` (not `{}`), `Ref(x)` (not `Ref::new(x)`), and `pkgtype(kind: "foreign_library")` + `#export_name("...")` + `options(link: { "js": { "format": "esm" } })` (not `link.js.exports`).
- On Windows, `C:\Users\Faker\.moon\bin\moon.exe` fails inside the standard sandbox (`UnauthorizedAccessException`) — try sandbox first, then re-run with `BypassSandbox: true`.
- `moon prove` (`0.1.20261126`) prelude supports `Int`/`UInt`/`Int64`/`FixedArray` (not `Double`/`Map`/`Json`), and the Windows package omits `share/why3/`. In `proof_ensure` on `Bool` functions, write `result == false || pred(...)` + `result == true || !pred(...)` (never `result == pred(...)`, which emits Why3 `bool = prop`).

## Schema & Pipeline (`packages/schema/`, `pipeline/`, `data/`)
- Keep strict 64-char lowercase hex SHA-256 validation in `ManifestSchema`; in tests against `data/manifest.example.json`, assert raw placeholder rejection and validate a cloned copy with valid test hashes.
- WHO GHO OData `WHOSIS_000001` migrated `Dim1` from `'BTSX'` to `'SEX_BTSX'` (`Dim1Type: "SEX"`). Keep non-empty payload sanity checks in `fetch:fixtures` so upstream schema shifts fail loudly.
- World Bank Data360 RSF (`RWB_PFI_OVRL`) returns both `UNIT_MEASURE === "SCORE"` and `"RANK"` rows — always filter strictly to `UNIT_MEASURE === "SCORE"`.
- Wikidata SPARQL (`P122`/`P35`/`P6`): always enforce `wikibase:BestRank`, exclude `wikibase:DeprecatedRank`, reject statements with `pq:P582` end time, prioritize `PreferredRank` + latest `pq:P580` start time (never alphabetical tie-break first), and use `"en,mul"` in the label service.

## Frontend (`web/` — Svelte 5 + MapLibre)
- pnpm v12 requires `allowBuilds: { esbuild: true }` (not `onlyBuiltDependencies`) in `pnpm-workspace.yaml` so Vite's `esbuild` postinstall runs cleanly.
- Sync the compiled MoonBit ESM artifact to `web/vendor/biruni-core/` (outside `web/src/` so `arch_guard.mjs` scans only app source and GitHub CI `typescript-and-harness` builds `web/` without needing MoonBit CLI).
- Register MapLibre's `styleimagemissing` listener for canvas-generated patterns (`insufficient-data-hatch`) to avoid first-frame missing-image warnings.
- Wrap initial perspective reads inside `untrack(...)` in the MapLibre mount `$effect` so reactive slider/preset updates never destroy and remount the WebGL map.
- Use `compute_map_scores` (pre-indexed immutable snapshot metrics, empty `breakdowns`) for live slider drags (`~4.3 ms`) and `compute_entity_detail` on demand for the focused country (`compute_all_scores` serializes 1.1 MB of proofs and takes `~50–84 ms`).

## Orchestrator & Workflow
- `.agents/agents/verifier.md`: never list both `read_file` and `view_file` under `tools` (both resolve to `read_file` and fail subagent executor init).
- Global Stop hook (`.agents/hooks/no_done_while_red.mjs`) inspects all modified packages via `git status`: when parallel workers edit disjoint packages (`core/` and `packages/schema/`), a mid-edit compile error in one blocks turn completion of the other until both are green.
