# Biruni — Session Handoff

> Update before running `/compact` or switching milestones (keep under ~15 lines).

- **Goal:** Phase 1 MVP — **Milestones 1.1, 1.2 & 1.3 COMPLETE & verified** (`WP-1.1a`–`WP-1.3c`). Ready for **Milestone 1.4 (`WP-1.4a` Formal Verification & Hardening Sprint in `core/`)**.
- **Done:**
  - **M1.1 (`core/`):** MoonBit 1.0 RC1 codec, `OBL-01`–`OBL-06` scoring/trend engine, 4 presets, ESM/Wasm bridge + pre-indexed `compute_map_scores` fast path (`< 16 ms`), 39/39 tests (`wasm` + `js`), verifier **ACCEPT**.
  - **M1.2 (`packages/schema/`, `pipeline/`, `data/`, `.github/workflows/`):** Zod schema (16/16), 13 fixtures, offline ETL (14/14), `data/world_data.json` (218 entities, 1,825 claims), `data/countries.geojson` (171 features), `data/manifest.json`, verifier **ACCEPT**.
  - **M1.3 (`web/`):** `WP-1.3a` (`bbc5ec9`), `WP-1.3b` (`667a3e1`) & `WP-1.3c` (`98a26a7`) pushed; `zod` upgraded to `^4.6.6` (`4.6.7`, uncommitted) — `pnpm audit --audit-level=high` now **0 vulnerabilities** and all workspace gates green.
- **Tried / Dead Ends:** Full `compute_all_scores` serialized 1.1 MB breakdown proofs (~84 ms); solved via additive `compute_map_scores` (4.3 ms median in browser, 0 diffs across 218 entities). Local `moon prove` (`moon 0.1.20261126`) is available; `selune` CLI is not installed locally.
- **Next:** Commit & push `zod` security fix (on user Go), then **Milestone 1.4 (`WP-1.4a`)**: enable `proof_enabled = true`, formalize `OBL-01`–`OBL-06` in `core/src/*_spec.mbtp` and verify with `moon prove`.
- **Never:** Never add scoring math in TS/Svelte; never weaken tests or proof predicates.
