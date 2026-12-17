# Biruni — Verifiable Glass-Box World Atlas

[![CI — Core, Workspace & Harness Gates](https://github.com/bhsxchd8x4-glitch/Biruni/actions/workflows/ci.yml/badge.svg)](https://github.com/bhsxchd8x4-glitch/Biruni/actions/workflows/ci.yml)
[![Deploy Biruni PWA](https://github.com/bhsxchd8x4-glitch/Biruni/actions/workflows/deploy.yml/badge.svg)](https://github.com/bhsxchd8x4-glitch/Biruni/actions/workflows/deploy.yml)

**Live App:** https://bhsxchd8x4-glitch.github.io/Biruni/

Named after the polymath **Al-Biruni (973–1048)**—who empirically measured Earth's radius and pioneered unbiased comparative study by letting primary sources speak for themselves—**Biruni** is an open-source, verifiable, browser-first (PWA) interactive world map built strictly on public primary-source data.

Every score in Biruni is a **Glass Box**: transparent raw values, documented normalization anchors, user-controllable weights, explicit coverage and freshness indicators, 10-year historical series, and cryptographically verifiable source manifests.

---

## Key Capabilities

- **Formally Verified Deterministic Core (`core/` — MoonBit 1.0 RC1):**
  - All normalization (`0–100` Winsorized Anchored Percent & `Z-Score`), aggregation (`Arithmetic` & non-compensatory `Geometric`), coverage/freshness math, and 3y/5y trends run deterministically inside the MoonBit core (`< 16 ms` live slider recomputation).
  - Six core invariants (`OBL-01`–`OBL-06`) formally verified via `moon prove` + Z3 in GitHub Actions CI.
  - **Anti-Bias by Construction:** Missing data is never imputed as `0` or global averages. Countries below `min_coverage_ratio` render honestly as `InsufficientData` with neutral hatching.
- **Interactive Glass-Box Frontend (`web/` — Svelte 5 + MapLibre GL JS PWA):**
  - **218 countries** searchable and inspectable (171 Natural Earth polygons on the choropleth map + 47 small states such as Singapore `SGP` reachable via search, comparison, rankings, and deep links).
  - **10-Year Historical Sparklines:** Inline sparklines + expandable interactive time-series charts directly from `claim.history`.
  - **Side-by-Side Comparison (`?compare=DEU,AUT,SGP`):** Compare up to 3 countries across overall scores, 4 domains, all 10 indicators with sparklines, and non-scored policy/media context.
  - **Global Rankings & Reproducible Export:** Sortable and filterable table with one-click **CSV** and **JSON** export embedding the exact `WeightProfile`, `snapshot_id`, and `world_data_sha256`.
  - **7 Languages with Full RTL Support:** English (`EN`), German (`DE`), French (`FR`), Spanish (`ES`), Arabic (`AR`, full RTL layout), Portuguese (`PT`), and Turkish (`TR`) with localized country names (`Intl.DisplayNames`).
  - **Zero-Backend Static PWA:** Offline-capable service worker (`sw.js`), instant URL-shareable perspectives (`?preset=ecology&mode=zscore&focus=DEU&lang=de`), €0/month static hosting.
- **Multi-Tier Trust & Context Sidecars (`packages/schema/`, `pipeline/`, `contracts/`, `data/`):**
  - **Trust Tier 1 (`AnchoredSnapshot`):** SHA-256 verification of canonical snapshots against `data/manifest.json`.
  - **Trust Tier 2 (`SignedMultiSource`):** Offline-verifiable Ed25519 & ECDSA P-256 attestations, attester registry (`data/attesters.json`), and public correction ledger (`data/attestations.json`).
  - **Policy & Political Context (`data/policy_context.json`):** 216 Wikidata political profiles + **28 verifiable government policy milestones** across 24 countries and all 4 domains with side-by-side supporting and critical primary sources (strictly non-scored).
  - **Media Transparency & Bridging Consensus (`data/media_context.json`, `data/bridging_claims.json`):** 178 countries with RSF 5-context sub-indices + **27 audited media outlets** across 20 countries + **18 bridging claims** evaluated via deterministic anti-brigading matrix factorization (`biruni-bridging-mf-v1`).
  - **Phase 3 Midnight ZK Readiness (`contracts/`):** Midnight **Compact** smart contracts (`bridging_vote.compact`, `threshold_attestation.compact`), GraphQL indexer client, gasless `DUST` sponsor relay guard, and Tier-3 browser `VerifierPort` (honestly separating `reference_simulation` from live `onchain_indexer`).

---

## Approved Primary Data Sources (v1 Core Indicators)

| Domain | Indicator | Publisher | License |
| :--- | :--- | :--- | :--- |
| **Quality of Life** | Life Expectancy at Birth | WHO GHO | CC-BY-3.0 IGO |
| **Quality of Life** | PM2.5 Air Pollution (µg/m³) | World Bank WDI | CC-BY-4.0 |
| **Economy** | GDP per Capita, PPP (Intl. $) | World Bank WDI | CC-BY-4.0 |
| **Economy** | Income Inequality (Gini Index) | World Bank WDI | CC-BY-4.0 |
| **Economy** | Consumer Price Inflation (Target Band 1–3%) | World Bank WDI | CC-BY-4.0 |
| **Ecology** | CO₂ Emissions per Capita (t) | Our World in Data | CC-BY-4.0 |
| **Ecology** | Renewable Energy Share (%) | World Bank WDI | CC-BY-4.0 |
| **Rule of Law & Media** | World Press Freedom Index (+ 5 Context Sub-Indices) | Reporters Without Borders (via Data360) | CC-BY-4.0 |
| **Rule of Law & Media** | Access to Justice | V-Dem Institute (via Data360) | CC-BY-SA-4.0 |
| **Rule of Law & Media** | Institutional Accountability | V-Dem Institute (via Data360) | CC-BY-SA-4.0 |

*Cartographic boundaries use Natural Earth `1:110m` Admin 0 (Public Domain, de facto boundaries) with explicit ISO-3 normalization.*

---

## Repository Structure

```text
Biruni/
├── core/                 # MoonBit 1.0 RC1 scoring engine + moon prove formal specs (MIT)
├── packages/schema/      # Shared Zod v4 schemas & TypeScript contracts (MIT)
├── pipeline/             # Fixture-first deterministic ETL & bridging engine (MIT)
├── contracts/            # Midnight Compact ZK contracts & TS adapters (MIT)
├── data/                 # Canonical static JSON snapshots, GeoJSON & SHA-256 manifest
├── web/                  # Svelte 5 + MapLibre GL JS static PWA frontend (AGPL-3.0-or-later)
├── docs/                 # Architecture, scoring model, obligations & phase specs
└── .github/workflows/    # CI (incl. moon prove + Z3), weekly data refresh & Pages deploy
```

---

## Local Development & Verification

### Prerequisites
- **Node.js 22+ LTS** and **pnpm**
- **MoonBit CLI** (only required when editing `core/`; `web/` ships with the synced ESM artifact under `web/vendor/biruni-core/`)

### Quick Start
```bash
pnpm install
pnpm --filter @biruni/web dev
```

### Run All Verification Gates
```bash
# Architecture & hygiene guard (no scoring math in web/, Svelte 5 Runes only, no tracked .env)
node .agents/checks/arch_guard.mjs

# Schema, Pipeline (offline), Contracts & Web tests
pnpm --filter @biruni/schema test
pnpm --filter @biruni/pipeline test:offline
pnpm --filter @biruni/contracts test
pnpm --filter @biruni/web test

# Frontend typecheck & production build
pnpm --filter @biruni/web check
pnpm --filter @biruni/web build

# MoonBit core tests & formal proofs (requires MoonBit CLI + Z3)
cd core
moon check --frozen --deny-warn
moon test --frozen --deny-warn --target wasm
moon test --frozen --deny-warn --target js
moon prove --frozen --deny-warn --verbose
```

---

## Documentation
- [docs/architecture.md](docs/architecture.md) — System architecture, Wasm/ESM bridge & Midnight extension boundaries
- [docs/scoring-model.md](docs/scoring-model.md) — Normalization, aggregation, trends, anti-bias & media trust separation
- [docs/data-sources.md](docs/data-sources.md) — Indicator matrix, API endpoints, licenses & ETL safeguards
- [docs/obligations-spec.md](docs/obligations-spec.md) — Formal invariants (`OBL-01`–`OBL-06`)
- [docs/phase2-spec.md](docs/phase2-spec.md) & [docs/phase3-spec.md](docs/phase3-spec.md) — Trust Tier 2, Policy/Media sidecars & Midnight ZK specs
- [docs/product-and-economics.md](docs/product-and-economics.md) — PWA UX, zero-cost static hosting, licensing & DUST sponsorship model

---

## Licensing
Biruni uses a **dual-layer open-source license** (see [LICENSE](LICENSE)):
- **`core/`, `packages/schema/`, `pipeline/`, `contracts/`, `docs/`:** **MIT License** — maximum auditability and reuse by researchers, journalists, and independent verifiers.
- **`web/`:** **GNU AGPL-3.0-or-later** — ensures public mirrors and forks of the user-facing platform keep their scoring UI and modifications transparent.
- **Data snapshots (`data/`):** Retain upstream open licenses (World Bank / OWID / RSF `CC-BY-4.0`, WHO `CC-BY-3.0 IGO`, V-Dem `CC-BY-SA-4.0`, Wikidata `CC0`, Natural Earth Public Domain).

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).
