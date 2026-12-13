# Biruni — Session Handoff

> Update before running `/compact` or switching milestones (keep under ~15 lines).

- **Goal:** **Phase 1 MVP COMPLETE** (`M1.1`–`M1.4`, `WP-1.1a`–`WP-1.4a`, all verifier **ACCEPT**). Ready for static deploy (Cloudflare Pages / GitHub Pages) and Linux CI `moon prove` check, then Phase 2.
- **Done:**
  - **M1.1 (`core/`):** MoonBit 1.0 RC1 codec, `OBL-01`–`OBL-06` scoring/trend engine, 4 presets, ESM/Wasm bridge + pre-indexed `compute_map_scores` fast path (`< 16 ms`), verifier **ACCEPT**.
  - **M1.2 (`packages/schema/`, `pipeline/`, `data/`, `.github/workflows/`):** Zod v4 (`^4.6.6`, 0 high CVEs, 16/16), 13 fixtures, offline ETL (14/14), `data/world_data.json` (218 entities, 1,825 claims), `data/countries.geojson` (171 features), `data/manifest.json`, verifier **ACCEPT**.
  - **M1.3 (`web/`, pushed `98a26a7`):** Dark Observatory Svelte 5 PWA (EN UI), SHA-256 verification, MapLibre `feature-state` choropleth + `InsufficientData` hatch, presets, 10 live sliders (`4.3 ms` median), `0–100`/Z-Score & `Arith`/`Geom`, URL sync, Glass-Box drawer (desktop + mobile bottom sheet), `Sources & Licenses` modal, offline `sw.js`, verifier **ACCEPT**.
  - **M1.4 (`WP-1.4a`, uncommitted):** Formally specified `core/src/proofs/` (`"proof-enabled": true`, `obligations_spec.mbtp`, `invariants.mbt`, WhyML verified via `moonc-prove -emit-only`, Z3 5.1.0 NIA checks `unsat`), deterministic `Double` property suite (`core/src/obligations_property_test.mbt`, 45/45 `wasm` + `js`), Linux CI `z3` + `moon prove` wired in `.github/workflows/ci.yml`, verifier **ACCEPT**.
- **Tried / Dead Ends:** `moon 0.1.20261126` on Windows omits `share/why3/provers-detection-data.conf` (and `moon prove` prelude covers `Int`/`UInt`/`FixedArray`, not `Double`/`Map`/`Json`); `selune` CLI is not installed locally.
- **Next:** Commit & push `WP-1.4a` (on user Go) to trigger Linux CI (`moon prove` + full workspace gates), then deploy `web/dist/` to Cloudflare Pages / GitHub Pages or start Phase 2.
- **Never:** Never add scoring math in TS/Svelte; never weaken tests or proof predicates.
