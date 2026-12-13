# Biruni — Session Handoff

> Update before running `/compact` or switching milestones (keep under ~15 lines).

- **Goal:** Phase 1 MVP — **M1.1, M1.2, `WP-1.3a` & `WP-1.3b` COMPLETE & verified**. Next: **`WP-1.3c`** (final Milestone 1.3 package), then Milestone 1.4 (`WP-1.4a`).
- **Done:**
  - **M1.1 (`core/`):** MoonBit 1.0 RC1 codec, `OBL-01`–`OBL-06` scoring/trend engine, 4 presets, ESM/Wasm bridge + pre-indexed `compute_map_scores` fast path (`< 16 ms`), 39/39 tests (`wasm` + `js`), verifier **ACCEPT**.
  - **M1.2 (`packages/schema/`, `pipeline/`, `data/`, `.github/workflows/`):** Zod schema (16/16), 13 fixtures, offline ETL (14/14), `data/world_data.json` (218 entities, 1,825 claims), `data/countries.geojson` (171 features), `data/manifest.json`, verifier **ACCEPT**.
  - **WP-1.3a (`web/`, pushed `bbc5ec9`):** Svelte 5 + Vite + MapLibre Dark Observatory shell (EN UI), SHA-256 verification, `feature-state` choropleth + diagonal hatch, Desktop & Mobile visual gate, verifier **ACCEPT**.
  - **WP-1.3b (`web/`, `core/`, `packages/schema/`, uncommitted):** Floating preset bar, 10 domain-grouped live sliders (8 browser slider updates: **4.3 ms median / 8.4 ms max**), `0–100`/`Z-Score` diverging palette, `Arith`/`Geom` (`Geom` guarded under `ZScore`), bidirectional URL sync (`?preset=&mode=&agg=&w=&focus=`), Desktop & Mobile visual gate, verifier **ACCEPT**.
- **Tried / Dead Ends:** Full `compute_all_scores` serialized 1.1 MB breakdown proofs (~84 ms); solved cleanly via additive `compute_map_scores` using immutable pre-indexed claim metrics (0 diffs across 218 entities, ~4.3 ms). `pnpm audit --audit-level=high` has pre-existing `zod` advisory in `packages/schema` & `pipeline`.
- **Next:** Commit & push `WP-1.3b` (on user Go), then **`WP-1.3c`** (animated Glass-Box country drawer with full calculation trace/reliability/primary-source links, full attribution modal/footer, PWA manifest & service worker offline cache).
- **Never:** Do not run `moon prove` until `WP-1.4a`; never add scoring math in TS/Svelte; never weaken tests.
