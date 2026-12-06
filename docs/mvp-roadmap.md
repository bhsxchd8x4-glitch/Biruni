# Phased Delivery Roadmap — Biruni (Orchestrator-Ready)

> **Orchestrator Rule:** Execute Phase 1 strictly as small, isolated work packages (`WP-1.x`). Each work package runs in a fresh sub-agent context, touches only its listed directories, and finishes as soon as its verification gate passes.

## Phase 1: MVP v1 — Verifiable World Map (Static-First)
**Goal:** A live, ultra-lightweight, zero-cost Svelte 5 PWA showing ~195 countries across 10 open indicators with full Glass-Box transparency and a verified MoonBit core.

---

### Milestone 1.1 — MoonBit Core (`core/`)
*Note: Enforce `OBL-01`–`OBL-06` via `moon test` here. Defer `moon prove` and `core/obligations.mars` to Milestone 1.4.*

- **WP-1.1a — Module & JSON Codec (`core/`):**
  - Initialize `core/moon.mod` and `core/src/moon.pkg` around `core/src/model.mbt`.
  - Implement canonical JSON deserialization/serialization for `WorldSnapshot`, `WeightProfile`, `ScoreOutcome`, and `manifest.json` metadata + `validate_snapshot()` (OBL-06).
  - *Gate:* `moon check --frozen --deny-warn` & JSON roundtrip tests pass on `--target wasm` and `--target js`.
- **WP-1.1b — Normalization, Aggregation & Trend Engine (`core/`):**
  - Implement `AnchoredPercent` (Winsorized + `Linear`/`Log10` + `TargetBand`), `ZScore`, `Arithmetic`, `Geometric` (floor `1.0`), coverage/freshness calculation, and 3y/5y trend deltas.
  - Add whitebox (`*_wbtest.mbt`) and blackbox (`*_test.mbt`) invariant tests covering `OBL-01` through `OBL-06`.
  - *Gate:* `moon test --frozen --deny-warn --target wasm` & `--target js` pass with 0 warnings.
- **WP-1.1c — Wasm/JS Bridge & Presets (`core/`):**
  - Export `load_snapshot`, `compute_all_scores`, `compute_entity_detail`, and `get_presets` (`Balanced`, `Economy`, `Ecology`, `Freedom & Media`).
  - *Gate:* Build Wasm/JS artifacts cleanly and verify calls against `data/world_data.example.json`.

---

### Milestone 1.2 — Shared Schema & Fixture-First TypeScript Pipeline (`packages/schema/`, `pipeline/`, `data/`)
*Note: Can run in parallel with M1.1 after `core/src/model.mbt` contract review.*

- **WP-1.2a — Shared Zod Schema (`packages/schema/`):**
  - Scaffold `@biruni/schema` mirroring `core/src/model.mbt` and `data/manifest.example.json` in Zod + strict TypeScript types.
  - *Gate:* `pnpm --filter @biruni/schema typecheck` and validation test against `data/*.example.json`.
- **WP-1.2b — Fixture Fetcher (`pipeline/`):**
  - Implement `fetch:fixtures` (Node 22+ `fetch` + `node:crypto`) to fetch the 10 v1 indicators (World Bank v2, Data360 RSF/V-Dem, WHO GHO, OWID CO₂ CSV) and Natural Earth `1:110m` Admin 0 GeoJSON once into `pipeline/fixtures/` + `fixtures-meta.json`.
  - *Gate:* Single live capture succeeds and populates local `pipeline/fixtures/` with SHA-256 hashes.
- **WP-1.2c — Offline ETL, `-99` Fix & Canonical Snapshot (`pipeline/`, `data/`):**
  - Implement `build:offline` reading strictly from `pipeline/fixtures/`: ISO-3 normalization, Natural Earth `-99` fix (`FRA`/`NOR` + `XKX`/`TWN`), 6-year rolling window + 10-year history, deterministic anchors/Z-score stats, Zod validation, and canonical `data/world_data.json` + `data/manifest.json`.
  - Add `test:offline` against committed mini-fixtures in `pipeline/test/fixtures/` and a scheduled GitHub Action workflow.
  - *Gate:* `pnpm --filter @biruni/pipeline test:offline` & `build:offline` succeed with zero network calls.

---

### Milestone 1.3 — Interactive Svelte 5 PWA Frontend (`web/`)

- **WP-1.3a — Svelte 5 Scaffold, Wasm Loader & MapLibre Shell (`web/`):**
  - Scaffold Vite + Svelte 5 (Runes) + TypeScript + MapLibre GL JS PWA importing `@biruni/schema`.
  - Load MoonBit Wasm/JS module, `data/world_data.json`, `data/manifest.json`, and `data/countries.geojson`.
  - Isolate imperative MapLibre controller with choropleth coloring and neutral hatching for `InsufficientData`.
  - *Gate:* `svelte-check` & `vite build` pass; map renders live data in browser.
- **WP-1.3b — Presets, Live Sliders, Z-Score Mode & URL Sync (`web/`):**
  - Build floating preset bar, expandable 10-indicator weight sliders, `0–100`/`Z-Score` toggle (diverging palette), `Arithmetic`/`Geometric` toggle, and bidirectional URL query-param state sync.
  - *Gate:* Verify `< 16 ms` recomputation latency via MoonBit core during live slider drag.
- **WP-1.3c — Glass-Box Country Drawer, Attribution & PWA Polish (`web/`):**
  - Build animated Glass-Box drawer (desktop side panel, mobile bottom sheet) with score, 3y/5y trend arrow, coverage/freshness badges, expandable calculation trace, reliability tags, primary-source links, Natural Earth *de facto* boundary footer, and PWA manifest/offline caching.
  - *Gate:* Full `svelte-check`, `vite build`, and static deploy verification (Cloudflare Pages / GitHub Pages).

---

### Milestone 1.4 — Formal Verification & Hardening Sprint (`core/`)
*Executed ONLY after Milestone 1.3 is live and verified end-to-end.*

- **WP-1.4a — `moon prove` Predicates & Selûne MARS (`core/`):**
  - Enable `proof_enabled = true` in `core/src/moon.pkg` and formalize `OBL-01`–`OBL-06` in `core/src/*_spec.mbtp`.
  - Initialize `core/obligations.mars` from Selûne's MARS 1.0 template (`examples/hello-selune/obligations.mars`) and bind every obligation to tests/proofs.
  - *Gate:* `moon prove` passes and `./bin/selune mars check core/obligations.mars --fresh` succeeds.

---

## Phase 2: Policy Tracking & Signed Multi-Source Feeds
- Introduce `EntityKind::Event` and `EntityKind::Organization` records.
- Add structured political context (Wikidata SPARQL + national open-data portals + milestone-based government goal trackers separating measured status from pro/contra causal evidence).
- Enable **Trust Tier 2 (`SignedMultiSource`)** using `ed25519` / `ECDSA P-256` signatures for accredited NGOs, auditors, and automated verification agents.
- Add public attester accuracy/correction logs and structural transparency scoring for media outlets.

## Phase 3: Midnight ZK Attestations & Bridging Media Trust
- Add `contracts/` workspace using Midnight **Compact** smart contracts and `Midnight.js`.
- Enable **Trust Tier 3 (`ZkAttested`)**:
  - Privacy-preserving citizen media-claim reviews using unique-human ZK proofs + per-claim nullifiers.
  - Bridging matrix-factorization consensus (cross-partisan agreement requirement).
  - Enterprise selective-disclosure threshold proofs (e.g., audited ESG/emissions compliance without leaking private ledgers).
- Deploy Midnight indexer + gasless **DUST sponsor relay** backed by grant/B2B-funded `NIGHT` capacity.
