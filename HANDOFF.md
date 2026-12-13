# Biruni — Session Handoff

> Update before running `/compact` or switching milestones (keep under ~15 lines).

- **Goal:** Phase 1 MVP — **M1.1, M1.2 & `WP-1.3a` COMPLETE & verified**. Next: **`WP-1.3b`** → **`WP-1.3c`** (Milestone 1.3 `web/`).
- **Done:**
  - **M1.1 (`core/`):** MoonBit 1.0 RC1 codec, `OBL-01`–`OBL-06` scoring/trend engine, 4 presets, ESM/Wasm bridge, 38/38 tests (`wasm` + `js`), verifier **ACCEPT**.
  - **M1.2 (`packages/schema/`, `pipeline/`, `data/`, `.github/workflows/`):** Zod schema (16/16), 13 fixtures, offline ETL (14/14), `data/world_data.json` (218 entities, 1,825 claims), `data/countries.geojson` (171 features), `data/manifest.json`, verifier **ACCEPT**.
  - **WP-1.3a (`web/`):** Svelte 5 (Runes) + Vite + MapLibre GL JS Dark Observatory shell (EN UI), MoonBit ESM synced to `web/vendor/biruni-core/`, SHA-256 snapshot verification, `feature-state` choropleth + diagonal hatch for `InsufficientData`, Desktop (`1440×900`) & Mobile (`390×844`) visual gate passed, verifier **ACCEPT** (uncommitted).
- **Tried / Dead Ends:** `moon` (`C:\Users\Faker\.moon\bin`) and `pnpm install/add` need `BypassSandbox: true` on Windows; pnpm v12 uses `allowBuilds: { esbuild: true }` in `pnpm-workspace.yaml`; `pnpm audit --audit-level=high` reports pre-existing `zod` advisory in `packages/schema` & `pipeline`.
- **Next:** Commit & push `WP-1.3a` (on user Go), then **`WP-1.3b`** (floating preset bar, 10 live weight sliders `< 16 ms`, `0–100`/`Z-Score` diverging toggle, `Arithmetic`/`Geometric` toggle, bidirectional URL query-param sync) → **`WP-1.3c`** (Glass-Box drawer, full attribution, PWA offline cache).
- **Never:** Do not run `moon prove` until `WP-1.4a`; never add scoring math in TS/Svelte; never weaken tests.
