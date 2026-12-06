---
trigger: glob
description: "TypeScript ETL, fixture-first offline dev, Zod schema, source provenance, ISO-3 normalization, and manifest integrity rules for pipeline/, packages/schema/, and data/."
globs: **/pipeline/**/*, **/packages/schema/**/*, **/data/**/*
---

# Data Pipeline, Shared Schema & Snapshot Rules (`pipeline/`, `packages/schema/`, `data/`)

## Runtime & Stack (Locked)
- Write all pipeline code strictly in **TypeScript (Node 22+ LTS, ESM, strict `tsconfig.json`)** inside the `pnpm` workspace. Do not introduce Python scripts or a secondary runtime.
- Define all shared JSON contract schemas in `packages/schema/` using **Zod** so both `pipeline/` and `web/` validate against the exact same types mirrored in `core/src/model.mbt`.
- Use Node built-ins (`fetch`, `node:crypto` for SHA-256, `node:fs/promises`) and minimal vetted npm packages (e.g., `csv-parse` for OWID CSV, `shapefile` or direct Natural Earth vector GeoJSON).

## Fixture-First Offline Development (Mandatory for Orchestrator Efficiency)
- Strictly decouple **network fetching** from **data transformation**:
  1. `pnpm --filter @biruni/pipeline fetch:fixtures` — Downloads raw upstream payloads **once** (World Bank v2, Data360 RSF/V-Dem, WHO GHO, OWID CSV, Natural Earth GeoJSON) and freezes them locally in `pipeline/fixtures/` alongside a `fixtures-meta.json` recording exact URLs, fetch timestamps, and raw SHA-256 hashes.
  2. `pnpm --filter @biruni/pipeline build:offline` — Reads strictly from `pipeline/fixtures/` (zero network calls) to produce `data/world_data.json`, `data/countries.geojson`, and `data/manifest.json`.
  3. `pnpm --filter @biruni/pipeline test:offline` — Runs all parsing, ISO-3 mapping, anchor calculation, and Zod schema tests strictly offline against frozen fixtures (plus small deterministic edge-case fixtures).
- Never hit live upstream APIs in edit/test retry loops during development. Only re-run `fetch:fixtures` when explicitly refreshing snapshots or in scheduled CI.
- Add `pipeline/fixtures/` raw bulk downloads to `.gitignore` (or keep only minimal cropped test fixtures in `pipeline/test/fixtures/` committed to Git) so the repo stays lean.

## Approved Sources Only (v1)
- Fetch data exclusively from the documented public, key-free APIs and catalogs listed in `docs/data-sources.md` (World Bank API v2, World Bank Data360 API v1, WHO GHO OData API, Our World in Data Catalog CSV, Natural Earth Admin 0 GeoJSON).
- Never scrape HTML pages or bypass terms of service.
- Always preserve original publisher attribution, license string, source URL, and methodology URL in every `IndicatorSpec` and `SourceUrlHashProof`.

## Mandatory ETL Safeguards
1. **Natural Earth `-99` Bug:** When processing Natural Earth Admin 0 GeoJSON, never use `ISO_A3 == "-99"` as an entity key (affects France, Norway, and disputed territories). Always fall back to `ISO_A3_EH` (`FRA`, `NOR`) and use an explicit mapping table for special entities (`XKX`, `TWN`).
2. **Strict ISO-3166-1 Alpha-3 Keys:** Normalize all upstream identifiers (including World Bank ISO-2 / aggregate codes) to validated ISO-3166-1 Alpha-3 codes. Filter out World Bank regional aggregates (`region.id == "NA"`, e.g., `WLD`, `EUU`, `LIC`).
3. **Latest Valid Value + History:** Select the most recent valid numeric value within a 6-year rolling window for `Claim.value` and record its `observed_year`. Include ascending historical observations in `Claim.history` (up to 10 years) so the MoonBit core can compute `delta_3y`, `delta_5y`, and `TrendDirection`.
4. **No Null/Zero Placeholders:** If an indicator has no valid value for a country in the window, omit the `Claim` completely. Never write `0`, `null`, `NaN`, or interpolated guesses.
5. **Canonical Output & Hashing:** Sort `indicators` by `id`, `entities` by `id`, `claims` by `indicator_id`, and `history` ascending by `year`. Serialize JSON with deterministic key order before computing SHA-256 hashes for `data/manifest.json`.
6. **Fail Loudly:** Validate final outputs with Zod before writing. Abort with a non-zero exit code if an upstream schema changes unexpectedly, an anchor range is invalid (`anchor_max <= anchor_min`), or SHA-256 verification fails.
