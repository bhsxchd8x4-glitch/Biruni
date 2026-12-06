# Architecture Specification — Biruni

## 1. Design Philosophy
**Biruni** follows a **Static-First, Deterministic-Core, Midnight-Ready** architecture across only **two ecosystems** (MoonBit + TypeScript):
- **Zero-trust calculation:** All scoring runs locally in the user's browser inside a deterministic MoonBit WebAssembly module.
- **Zero server cost in v1:** Public datasets are fetched on a schedule via GitHub Actions using a fixture-backed TypeScript ETL pipeline, canonicalized, hashed, and deployed alongside the static Svelte 5 PWA.
- **Clean evolution path:** Verification and entity schemas are abstracted from Day 1 so Phase 2 cryptographic signatures and Phase 3 **Midnight** zero-knowledge attestations drop in without refactoring the core or UI.

## 2. Four-Layer System Overview

| Layer | Technology | Responsibility in MVP (v1) | Evolution (Phase 2–3) |
| :--- | :--- | :--- | :--- |
| **1. Data Pipeline (`pipeline/` + `packages/schema/`)** | **TypeScript (Node 22+ / pnpm / Zod)** via GitHub Actions | Decoupled `fetch:fixtures` + offline `build:offline` for 10 public indicators across 4 domains; normalizes to ISO-3, validates via Zod, writes `world_data.json` + `manifest.json` | Adds Wikidata/open-gov policy trackers, multi-source signed feeds (`ed25519`/`ECDSA P-256`) |
| **2. Deterministic Core (`core/`)** | **MoonBit 1.0 RC1** → Wasm / JS (+ `moon prove` / Selûne MARS in M1.4) | Validates snapshot & manifest integrity, computes normalized scores, trends, coverage, freshness, and Glass-Box breakdowns | Consumes verified Tier-2 signatures and Tier-3 Midnight attestation summaries in the same `Claim` schema |
| **3. Interactive Frontend (`web/`)** | **Svelte 5 (Runes)** + TypeScript + Vite + **MapLibre GL JS** (PWA) | Renders choropleth world map, presets, live weight sliders, Z-score toggle, and Glass-Box country drawer | Integrates `Midnight.js` client wallet/proof flow and bridging media-trust UI |
| **4. Trust & Anchoring (`data/` + future `contracts/`)** | Public Git repo + SHA-256 `manifest.json` | Immutable versioned snapshots verifiable by anyone | IPFS mirroring + Midnight Compact smart contracts + indexer & DUST sponsor relay |

## 3. End-to-End Data Flow (v1)
1. **Fixture Capture & Offline ETL (`pipeline/`):** `fetch:fixtures` retrieves raw upstream responses once and caches them with SHA-256 hashes under `pipeline/fixtures/`. `build:offline` maps values onto ISO-3166-1 Alpha-3 codes, validates against `@biruni/schema` (Zod), and writes canonical `data/world_data.json` and `data/manifest.json`.
2. **Client Boot (`web/`):** Browser loads the lightweight Svelte 5 PWA, `countries.geojson`, `world_data.json`, `manifest.json`, and the compiled MoonBit Wasm module.
3. **Core Initialization (`core/`):** `load_snapshot(snapshot_json, manifest_json)` parses the snapshot, verifies schema bounds and integrity metadata, and caches the immutable `WorldSnapshot` inside Wasm memory.
4. **Interactive Recomputation:** Whenever the user selects a preset, drags a slider, or toggles `AnchoredPercent`/`ZScore` or `Arithmetic`/`Geometric`, `web/` passes the small `WeightProfile` JSON to `compute_all_scores(profile_json)`. MoonBit recomputes all ~195 countries in `< 16 ms`, and the isolated MapLibre controller updates feature styling smoothly.
5. **Glass-Box Inspection:** Clicking a country calls `compute_entity_detail(entity_id, profile_json)` and renders every calculation step, historical delta, reliability badge, and primary-source link inside the Svelte 5 drawer.

## 4. Wasm Bridge Contract (`core` ↔ `web`)

| Exported Function | Arguments | Return Value (JSON-encoded) | Notes |
| :--- | :--- | :--- | :--- |
| `load_snapshot` | `snapshot_json: String`, `manifest_json: String` | `Result[SnapshotSummary, CoreError]` | Validates schema, hashes, and caches snapshot state once per session |
| `compute_all_scores` | `profile_json: String` | `Array[ScoreOutcome]` | Fast batch calculation for map coloring (~195 entities) |
| `compute_entity_detail` | `entity_id: String`, `profile_json: String` | `ScoreOutcome` | Full `IndicatorBreakdown` trace with history & `VerificationRef` proofs |
| `get_presets` | *(none)* | `Array[WeightProfile]` | Returns documented starting perspectives (`Balanced`, `Economy`, `Ecology`, `Freedom & Media`) |

## 5. Midnight-Ready Extension Boundaries (Prepared in v1)
To guarantee seamless integration with **Midnight** (Compact smart contracts, `Midnight.js`, zk-SNARKs, selective disclosure, and `DUST` sponsorship) in Phase 3 without breaking v1:
1. **Decoupled Proof Array (`VerificationRef`):** Every `Claim` carries `proofs: Array[VerificationRef]`. In v1, proofs use `SourceUrlHash`. Later phases append `CryptographicSignature` and `MidnightZk` without altering scoring logic.
2. **Entity-Agnostic Model (`EntityKind`):** Entities are typed as `Country | Organization | MediaOutlet | Event`. Phase 1 populates `Country`; Phases 2–3 populate organizations, media outlets, and verifiable policy milestones/events in the exact same structure.
3. **Verification Adapter Port (`VerifierPort`):** The frontend and pipeline read verification state behind an interface. In v1, `GitManifestVerifier` checks `manifest.json`. In Phase 3, `MidnightIndexerVerifier` augments claims with on-chain verified attestation states.

### Division of Labor: Midnight vs. MoonBit
- **Midnight (`contracts/` in Phase 3):** Proves private conditions locally via zk-SNARKs (e.g., unique verified human + per-article nullifier, or audited corporate CO₂ threshold without revealing private ledgers) and records only the verified public outcome on-chain.
- **MoonBit (`core/`):** Consumes public snapshots plus verified attestation outcomes to deterministically compute transparent scores and breakdowns in the browser.
