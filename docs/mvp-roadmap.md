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

---

## Phase 4: Post-Launch Roadmap — From Reference System to Living Platform
*Status baseline: Phases 1–3, formal `moon prove` + Z3 CI, `Compact 0.37.0` (Ledger 9) CI, 7-lang RTL i18n, Solo Mode, 36 policy goals (32 countries), and 35 media outlets (28 countries) are live on `main` (`43c5927`).*

*Execution labels:* `[Autonomous]` packages can be built and verified end-to-end in fresh agent sessions without user secrets or paid infrastructure. `[User-Gated]` packages require explicit user decisions, secrets, a domain, or testnet/VPS setup.

### Build 1 — Live Trust & Distribution
- **WP-4.1a `[User-Gated]` ✅ DONE — Live Tier-2 CI Signing (`data/`, GitHub Secrets):**
  - Generated dedicated Ed25519 CI signing key in RAM (`biruni.ci.ed25519-2027`, `key_class: "ci_pipeline"`, SPKI SHA-256 `36543f84517f72bc231afebf6d30b4b016e05a5b5a717aeba4f91fa68833bfe3`), uploaded private key & attester ID directly to GitHub Secrets (`BIRUNI_ATTESTER_PRIVATE_KEY_PEM`, `BIRUNI_ATTESTER_ID`) with zero disk/log exposure, registered public key in `data/attesters.json`, and signed `data/attestations.json` for live browser-verified Tier 2 (`SignedMultiSource`).
- **WP-4.1b `[Autonomous]` ✅ DONE — Newsroom Embed Mode (`?embed=1`) & Copy-Embed Dialog (`web/`):**
  - Chromeless embed view (`?embed=1`, preserving preset, weights, solo indicator, focus, mode, year, and locale) with compact Biruni/Open-in-Biruni badge and attribution across all 7 languages (incl. Arabic RTL).
  - Localized "Copy Embed Code" (`<iframe>`) modal (`EmbedModal.svelte`) with height presets, focus toggle, HTML attribute escaping, and unit tests.
  - *Gate:* `@biruni/web check` (0 errors/warnings), `test` (16/16), `build`, `arch_guard.mjs`, browser visual QA (DE & AR RTL), and `@verifier` **ACCEPT**.
- **WP-4.1c `[User-Gated]` — Custom Domain & Cloudflare Pages Mirror:**
  - Attach custom domain and configure a secondary static mirror on Cloudflare Pages for censorship/uptime resilience.

### Build 2 — Historical Map Time-Machine & i18n Polish
- **WP-4.2a `[Autonomous]` ✅ DONE — Historical Map Time-Machine (`2016–2025`) (`core/`, `packages/schema/`, `web/`):**
  - Extended MoonBit `core/` (`project_claim_as_of`, `extract_available_years`, `compute_map_scores_for_year`, `compute_entity_detail_for_year`, `get_available_years`, lazy per-year index cache, plus `in_historical_window` formal proof predicate) — zero scoring math in TS, zero future leakage, strictly enforcing `OBL-01`–`OBL-06`.
  - Added Play/Pause `TimeMachineBar.svelte` scrubber on the map with bidirectional `?year=` URL sync across all 7 languages and rebuilt `web/vendor/biruni-core/`.
  - *Gate:* MoonBit `check` + `test` (`wasm` + `js`, 46/46), `@biruni/schema` (28/28), `@biruni/web check` + `test` (16/16, warm benchmark **2.68–2.86 ms avg / 3.04–3.28 ms max < 16 ms**) + `build`, `arch_guard.mjs`, browser visual QA, and `@verifier` **ACCEPT**.
- **WP-4.2b `[Autonomous]` ✅ DONE — Political Context i18n Polish (`web/`):**
  - Translated 40 Wikidata `government_form` labels (100% of all 28 distinct forms in `data/policy_context.json` + 12 additional P122 forms) across all 7 locales (incl. Arabic RTL) via `i18n.governmentForm(...)`, eliminating mixed-language labels in `PolicyContextTab`.
  - *Gate:* `@biruni/web check`, `test` (100% completeness test across 7 locales), `build`, `arch_guard.mjs`, browser visual QA (DE & AR RTL), and `@verifier` **ACCEPT**.

### Build 3 — Data & Indicator Depth v2
- **WP-4.3a `[User-Gated]` ✅ DONE — Indicator Expansion v2 (`10 → 17` Primary Indicators) (`core/`, `pipeline/`, `data/`, `web/`, `docs/`):**
  - Expanded from 10 to **17 key-free primary indicators across 4 domains** (`5` Quality of Life, `4` Economy, `4` Ecology, `4` Rule of Law & Media): added `wdi_under5_mortality` (UN IGME), `wdi_basic_water` (WHO/UNICEF JMP), `wdi_internet_users` (ITU), `wdi_unemployment_ilo` (ILO), `wdi_protected_areas` (UNEP-WCMC), `wdi_forest_area` (FAO), and `vdem_political_corruption` (V-Dem).
  - Updated MoonBit `core/src/presets.mbt` (exact 25 % equal-domain weight in `Balanced` on the `0.5` slider grid) and added fused zero-allocation scalar scoring in `core/src/bridge.mbt` (`compute_map_scores` & `compute_map_deltas` strictly `< 16 ms`).
  - Rebuilt canonical `data/world_data.json` (**218 entities, 3,192 claims**), `data/manifest.json` (20 sources), `data/attestations.json`, `data/zk_attestations.json`, localized all 17 indicators + units across all 7 languages (incl. Arabic RTL), bumped `sw.js` to `v10`, and updated `docs/data-sources.md` & `docs/METHODOLOGY.md`.
- **WP-4.3b `[Autonomous]` ✅ DONE — Community Data PR Validator (`pipeline/`, `.github/workflows/`):**
  - Added offline validator `pipeline/src/validate-community-data.ts` (`pnpm --filter @biruni/pipeline validate:community`), wired into `.github/workflows/ci.yml` and dedicated path-filtered `.github/workflows/validate-community-data.yml`, enforcing Zod schemas, unique IDs, valid ISO-3 codes, strict public HTTPS URLs, known linked indicators, and balanced supporting/critical citations for `pipeline/data/policy_goals.json` (36 goals) & `pipeline/data/media_outlets.json` (35 outlets).
  - *Gate:* `@biruni/pipeline typecheck` + `validate:community` + `test:offline` (34/34) + `arch_guard.mjs`, and `@verifier` **ACCEPT**.

### Build 4 — Midnight Preprod Live Pilot
- **WP-4.4a `[User-Gated]` 🟡 INFRA READY — Preprod Contract Deployment (`contracts/`, `.github/workflows/`):**
  - Added provider-agnostic Preprod config (`contracts/src/preprod-config.ts`, supporting `dust.pub` and `Demeter` while failing closed on decommissioned legacy & Blockfrost endpoints), zero-VPS `.github/workflows/midnight-preprod.yml` (ephemeral `midnightntwrk/proof-server:9.0.2` + `compact 0.37.0` on free `ubuntu-latest`), and `docs/midnight-preprod-pilot.md`. Remaining user step: supply free `dust.pub`/`Demeter` Preprod endpoint + faucet-funded Preprod testnet seed to deploy & anchor.
- **WP-4.4b `[User-Gated]` 🟡 INFRA READY — Live Ledger-9 Indexer v4 Integration (`contracts/`, `web/`):**
  - Added `createBridgingVoteLedgerDecoder` (`contracts/src/ledger9-decoder.ts`), fail-closed `syncOnchainZkBundle` (`contracts/src/sync-onchain-zk.ts`, `pnpm --filter @biruni/contracts sync:preprod`), and browser fail-closed `invalid_onchain_claim` enforcement in `web/src/lib/core/verifier-port.ts`. Ready to flip `data/zk_attestations.json` to live `onchain_indexer` Tier 3 as soon as contract addresses are deployed.
- **WP-4.4c `[User-Gated]` — Gasless DUST Sponsor Relay & Proof Server Pilot (`contracts/`):**
  - Host `midnightntwrk/proof-server:9.0.2` and a compact `DustSponsorRelay` service on a small VPS (or Cloud Run) for the first real gasless citizen bridging vote. *(Deferred per user choice — pilot runs zero-VPS first.)*

### Build 5 — Ecosystem & Grants
- **WP-4.5a `[Autonomous]` ✅ DONE — Local Verification CLI (`@biruni/cli`):**
  - Added workspace package `packages/cli/` (`@biruni/cli`) for journalists, researchers, and AI agents:
    - `biruni verify`: offline Tier-1 SHA-256 manifest, Tier-2 Ed25519/ECDSA-P256 SPKI fingerprint & signature, and Tier-3 ZK bundle verification (fail-closed on `onchain_indexer` with null `indexer_endpoint`, `--json` + deterministic exit codes `0`/`1`/`2`).
    - `biruni inspect <ISO3> [--year YYYY] [--preset ID]`: invokes the MoonBit core (`web/vendor/biruni-core/core.js`, zero TS scoring math) to print deterministic scores and Glass-Box calculation traces in the terminal.
    - `biruni prove-threshold`: generates local `reference_simulation` selective-disclosure threshold proofs via `@biruni/contracts` without exposing private raw values or blinding salts.
  - Wired build, typecheck, and 10/10 tests into `.github/workflows/ci.yml`.
  - *Gate:* `@biruni/cli build` + `typecheck` + `test` (10/10), `arch_guard.mjs`, and `@verifier` **ACCEPT**.
- **WP-4.5b `[User-Gated]` — Public-Interest Grant Package:**
  - Prepare applications (Prototype Fund, EU NGI / NLnet, Midnight Ecosystem Grant) backed by the formally proved core, live PWA, and Preprod ZK pilot.

### Build 6 — Trajectory Analytics, Global Coverage, Accessibility & Methodology
- **WP-4.6a `[Autonomous]` ✅ DONE — Delta Map Mode & Biggest Movers (`core/`, `packages/schema/`, `web/`):**
  - Extended MoonBit `core/` (`EntityScoreDelta`, `ScoreDeltaOutcome`, `compute_map_deltas`, 47/47 `wasm` + `js` tests, zero scoring math in TS, strictly enforcing `OBL-01`–`OBL-06`) and rebuilt `web/vendor/biruni-core/`.
  - Added diverging "Change / Delta" map view mode (`?delta=YYYY-YYYY`), period selector in `TimeMachineBar.svelte`, delta hover readout, and "Biggest Movers" (top risers & decliners + sortable table + CSV/JSON export) tab in `RankingsModal.svelte` across all 7 languages (incl. Arabic RTL).
  - *Gate:* MoonBit `check` + `test` (`wasm` + `js`, 47/47), `@biruni/schema` (28/28), `@biruni/web check` (0 errors/warnings) + `test` (warm `compute_map_deltas` **4.45–5.00 ms avg < 16 ms**) + `build`, `arch_guard.mjs`, and `@verifier` **ACCEPT**.
- **WP-4.6b `[Autonomous]` ✅ DONE — Global Content Coverage to 50+ Countries (`pipeline/data/`, `pipeline/src/`, `data/`):**
  - Expanded `pipeline/data/policy_goals.json` (**59 goals across 55 countries**, all balanced `supporting` + `critical`), `pipeline/data/media_outlets.json` (**62 audited outlets across 55 countries**), and Phase 3 bridging claims (**60 claims across 55 countries**) across Africa, Southeast/South Asia, Latin America, MENA, and Northern/Southern/Central Europe.
  - Rebuilt `data/policy_context.json`, `data/media_context.json`, `data/bridging_claims.json`, and `data/zk_attestations.json` cleanly offline while leaving `data/world_data.json` and `data/manifest.json` byte-identical.
  - *Gate:* `pnpm --filter @biruni/pipeline validate:community` (0 issues), `typecheck`, `test:offline` (34/34), `verify:attestations`, `@biruni/web test`, `arch_guard.mjs`, and `@verifier` **ACCEPT**.
- **WP-4.6c `[Autonomous]` ✅ DONE — Colorblind-Safe Palette, a11y & PWA Update Banner (`web/`):**
  - Added toggleable colorblind-safe Cividis (sequential `0–100`) and Blue–Gold (diverging Z-Score & Delta) palette with `?palette=cb` URL sync across map, legend badge, and `ControlBar` in all 7 languages.
  - Enforced `prefers-reduced-motion: reduce` across CSS transitions, MapLibre `fitBounds` (`duration: 0`), and Time-Machine playback, and added a non-intrusive Service Worker update banner (`sw.js` v9 + `sw-updates.ts` with first-visit reload guard).
  - *Gate:* `@biruni/web check` (0 errors/warnings) + `test` (19/19) + `build`, `arch_guard.mjs`, and `@verifier` **ACCEPT**.
- **WP-4.6d `[Autonomous]` ✅ DONE — Citable Methodology & Transparency Dossier (`docs/METHODOLOGY.md`, `README.md`, `web/`):**
  - Authored `docs/METHODOLOGY.md` documenting exact MoonBit formulas, live snapshot anchors, `InsufficientData` rules, formal `OBL-01`–`OBL-06` invariants, anti-bias guardrails, primary-source licenses, CLI reproducibility, and BibTeX citation.
  - Linked `docs/METHODOLOGY.md` from `README.md` and `HowItWorksModal.svelte` across all 7 languages (incl. Arabic RTL with mobile-safe wrapping).
  - *Gate:* `@biruni/web check` (0 errors/warnings) + `test` (19/19) + `build`, `arch_guard.mjs`, and `@verifier` **ACCEPT**.
