# Biruni — Session Handoff

> Update before running `/compact` or switching milestones (keep under ~15 lines).

- **Goal:** Phase 1 MVP — Waves 1 & 2 (`WP-1.1a`, `WP-1.2a`, `WP-1.1b`, `WP-1.2b`) DONE & verified; Wave 3 (`WP-1.1c` + `WP-1.2c`) ready for Go.
- **Done:**
  - `WP-1.1a` + `WP-1.1b` (`core/`): MoonBit 1.0 RC1 module, canonical JSON codec, `OBL-01`–`OBL-06` scoring/normalization/trend engine, 30/30 tests green (`wasm` + `js`), `biruni-verifier` **ACCEPT**.
  - `WP-1.2a` (`packages/schema/`): Shared Zod schemas & TS types mirroring `core/`, 16/16 tests green, `biruni-verifier` **ACCEPT**.
  - `WP-1.2b` (`pipeline/`): `@biruni/pipeline` fixture fetcher, 8/8 offline tests green, all 13 live upstream datasets captured & SHA-256 verified in gitignored `pipeline/fixtures/` (WHO GHO `SEX_BTSX` updated in `docs/data-sources.md`), `biruni-verifier` **ACCEPT**.
- **Tried / Dead Ends:** `moon` (`C:\Users\Faker\.moon\bin`) and `pnpm install/add` need `BypassSandbox: true` on Windows; WHO GHO `WHOSIS_000001` migrated `Dim1` from `BTSX` to `SEX_BTSX`.
- **Next:** Wave 3 in parallel after Go: `WP-1.1c` (Wasm/JS bridge + 4 presets + `validate.mbt` strict hex/anchor-type cleanup in `core/`) + `WP-1.2c` (offline ETL, `-99` fix, canonical `data/world_data.json`, `data/countries.geojson`, `data/manifest.json`, `test:offline` + scheduled GitHub Action in `pipeline/` & `data/`).
- **Never:** Do not run `moon prove` in M1.1; do not hit live APIs in M1.2 retry loops; never weaken tests.
