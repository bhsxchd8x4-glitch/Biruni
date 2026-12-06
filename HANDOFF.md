# Biruni — Session Handoff

> Update before running `/compact` or switching milestones (keep under ~15 lines).

- **Goal:** Phase 1 MVP — **Milestones 1.1 & 1.2 COMPLETE & verified** (`WP-1.1a`–`WP-1.1c`, `WP-1.2a`–`WP-1.2c`). Ready for **Milestone 1.3 (`web/`)**: `WP-1.3a` → `WP-1.3b` → `WP-1.3c`.
- **Done:**
  - **M1.1 (`core/`):** MoonBit 1.0 RC1 codec, `OBL-01`–`OBL-06` scoring/trend engine, 4 presets, and ESM/Wasm bridge (`load_snapshot`, `compute_all_scores`, `compute_entity_detail`, `get_presets`), 38/38 tests (`wasm` + `js`), `biruni-verifier` **ACCEPT**.
  - **M1.2 (`packages/schema/`, `pipeline/`, `data/`, `.github/workflows/`):** Shared Zod schema (16/16 tests), 13 live fixtures cached in gitignored `pipeline/fixtures/`, offline ETL (14/14 tests), canonical `data/world_data.json` (218 entities, 1,825 claims), `data/countries.geojson` (171 features, `-99` fixed), `data/manifest.json`, weekly Action, `biruni-verifier` **ACCEPT**.
- **Tried / Dead Ends:** `moon` (`C:\Users\Faker\.moon\bin`) and `pnpm install/add` need `BypassSandbox: true` on Windows; WHO GHO uses `SEX_BTSX`; Data360 RSF mixes `SCORE` & `RANK` (`UNIT_MEASURE === "SCORE"`).
- **Next:** Commit & push Wave 3 (on user Go), then Milestone 1.3 sequentially: `WP-1.3a` (Svelte 5 + MapLibre + MoonBit bridge shell) → `WP-1.3b` (presets, sliders `< 16 ms`, Z-Score/Geometric toggles, URL sync) → `WP-1.3c` (Glass-Box drawer, attribution footer, PWA polish).
- **Never:** Do not run `moon prove` until `WP-1.4a`; never add scoring math in TS/Svelte; never weaken tests.
