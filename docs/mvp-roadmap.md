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

## Phase 2: Policy Tracking, Media Transparency & Signed Multi-Source Feeds
*Authoritative detail plan: [docs/phase2-spec.md](phase2-spec.md). All v1 artifacts (`world_data.json`, `manifest.json`) stay 100% backward-compatible with `core/`.*

- **Milestone 2.1 — Trust Tier 2 (`SignedMultiSource`), Attester Registry & Correction Log:**
  - **WP-2.1a (`packages/schema/`):** Add `AttesterRegistrySchema`, `AttestationBundleSchema`, public Accuracy/Correction Ledger types, and shared `buildCanonicalAttestationMessage()`.
  - **WP-2.1b (`pipeline/`, `data/`):** Implement offline-testable `ed25519` & `ecdsa-p256` signing/verification (`node:crypto`), seed `data/attesters.json` (public keys only) and `data/attestations.json`.
  - **WP-2.1c (`web/`):** Implement `VerifierPort` (Tier 1 SHA-256 + Tier 2 Web Crypto `Ed25519`/`ECDSA P-256` + Phase 3 hook) and upgrade TopBar / Verification Modal with signature checks, attester registry, and correction ledger.
- **Milestone 2.2 — Structured Political Context & Milestone Policy Tracker:**
  - **WP-2.2a–c (`packages/schema/`, `pipeline/`, `data/`, `web/`):** Fixture-first Wikidata SPARQL political context + verifiable government goal milestones (`Declared | Legislated | InProgress | MetricMet | MetricMissed`) separating measured status from neutral side-by-side pro/contra citations (`data/policy_context.json`).
- **Milestone 2.3 — Media Transparency & RSF 5-Context Depth:**
  - **WP-2.3a–c (`packages/schema/`, `pipeline/`, `data/`, `web/`):** Fixture-first Data360 RSF sub-indices (`PLC`, `ECC`, `LGC`, `SLC`, `SFTY`) + `MediaOutlet` structural transparency registry (`data/media_context.json`) rendered in the Country Drawer.
- **Milestone 2.4 — Phase 2 CI Automation, Hardening & Live Deploy:**
  - Integrate Phase 2 sidecars + optional CI Ed25519 signing into `.github/workflows/ci.yml` and `update-data.yml`, run full `@verifier` review, and verify live GitHub Pages deployment.

## Phase 3: Midnight ZK Attestations & Bridging Media Trust
*Authoritative detail plan: [docs/phase3-spec.md](phase3-spec.md). All v1 and Phase 2 artifacts remain 100% backward-compatible with `core/` and €0/month static PWA hosting.*

- **Milestone 3.1 — Phase 3 Schemas & Bridging Matrix-Factorization Engine (`packages/schema/`, `pipeline/`, `data/`):**
  - **WP-3.1a (`packages/schema/`):** Add `zk.ts` (`ZkAttestationBundleSchema`, `ThresholdComplianceClaimSchema`, `DustSponsorPolicySchema`) and `bridging.ts` (`BridgingClaimsBundleSchema`, `BridgingConsensusStatusSchema`).
  - **WP-3.1b (`pipeline/`, `data/`):** Implement deterministic bridging matrix-factorization engine with anti-brigading unit tests + `build:phase3-offline` emitting `data/bridging_claims.json` and `data/zk_attestations.json`.
- **Milestone 3.2 — Midnight Compact Smart Contracts & DUST Sponsor Relay (`contracts/`):**
  - **WP-3.2a (`contracts/`):** Author `bridging_vote.compact` and `threshold_attestation.compact`, plus offline-tested TypeScript adapters (`MidnightIndexerClient`, gasless `DustSponsorRelay` with epoch rate limits, and `LocalSimulationProver`).
- **Milestone 3.3 — Browser `VerifierPort` Tier 3 & Bridging UI (`web/`):**
  - **WP-3.3a (`web/src/lib/core/`):** Extend `VerifierPort` with `MidnightIndexerVerifier` (nullifier uniqueness + snapshot binding + honest `onchain_indexer` vs. `reference_simulation` separation).
  - **WP-3.3b (`web/src/lib/components/`, `web/src/lib/i18n/`):** Activate Tier 3 in `AttributionModal`, add Bridging Media Consensus + interactive local ZK nullifier preview to `MediaPressTab`, fully localized in all 7 languages (incl. RTL).
- **Milestone 3.4 — Phase 3 CI Hardening, `@verifier` & Live Deploy:**
  - Integrate `@biruni/contracts` and Phase 3 offline checks into `.github/workflows/ci.yml` and `arch_guard.mjs`, pass `@verifier`, and verify live GitHub Pages deployment.
