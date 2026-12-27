# Biruni — Session Handoff

> Update before running `/compact` or switching milestones (keep under ~15 lines).

- **Goal:** **Phase 4 Autonomous Batch 2 (`WP-4.5a`, `WP-4.6a`–`WP-4.6d`) 100% DONE & `@verifier` ACCEPTED** (awaiting user Commit + Push approval). All autonomous Phase 4 work packages are now complete; only `[User-Gated]` builds remain.
- **Done:**
  - **M1.1 (`core/`):** MoonBit 1.0 RC1 codec, `OBL-01`–`OBL-06` scoring/trend engine, 4 presets, ESM/Wasm bridge + pre-indexed `compute_map_scores` fast path (`< 16 ms`), verifier **ACCEPT**.
  - **M1.2 (`packages/schema/`, `pipeline/`, `data/`, `.github/workflows/`):** Zod v4 (`^4.6.6`, 0 high CVEs, 16/16), 13 fixtures, offline ETL (14/14), `data/world_data.json` (218 entities, 1,825 claims), `data/countries.geojson` (171 features), `data/manifest.json`, verifier **ACCEPT**.
  - **M1.3 (`web/`) + Deploy:** `WP-1.3a`–`WP-1.3c` + UX Polish (`2289ac2`); base-path hardening (`VITE_BASE_PATH`, relative manifest, scope-aware `sw.js` v3) + `.github/workflows/deploy.yml` for GitHub Pages (uncommitted).
  - **M1.4 (`WP-1.4a`, pushed `cb074ac`):** Formally specified `core/src/proofs/` (`"proof-enabled": true`), deterministic `Double` property suite (45/45 `wasm` + `js`), **GitHub Actions Linux CI (`49135755483`) 100% GREEN** including real `moon prove` + Z3!
- **Tried / Dead Ends:** `moon 0.1.20261126` on Windows omits `share/why3/`; Linux CI (`moon 0.1.20261207` + `z3`) discharges all formal goals cleanly. `sw.js` must use network-first for HTML navigation so new deploys never serve stale `index.html`.
  - **M2.1 (`WP-2.1a`–`WP-2.1c`, pushed `c9fe901` & LIVE):** Trust Tier 2 Ed25519/ECDSA-P256 `VerifierPort`, `data/attesters.json` & `data/attestations.json`, 3-tab Verification/Ledger modal verified live on GitHub Pages; verifier **ACCEPT**.
  - **M2.2 (`WP-2.2a`–`WP-2.2c`, pushed `2ab780e` & LIVE):** Hardened Wikidata SPARQL (`BestRank`, `pq:P582`, `wdt:P570`, `en,mul`) + 10 policy milestones (`data/policy_context.json`), `Policy & Context` tab verified live; verifier **ACCEPT**.
  - **M2.3 + M2.4 (`e8d1e89` & LIVE):** RSF 5-context (`178` countries) + `10` audited `MediaOutlet` disclosures (`data/media_context.json`), `Media & Press` drawer tab verified live, weekly `update-data.yml`; verifier **ACCEPT**.
  - **i18n (`9529c1a` + `c22caeb` + `8f2486a`, LIVE):** 7 languages (`EN`, `DE`, `FR`, `ES`, `AR` full RTL, `PT`, `TR`), `Intl.DisplayNames` (~220 countries), multilingual search, `?lang=` URL sync.
  - **Phase 3 (M3.1–M3.4, pushed `d112549` + `905fc6c`, LIVE):** `@biruni/schema` ZK/Bridging schemas (28/28), deterministic `biruni-bridging-mf-v1` engine, `@biruni/contracts` (5/5), Tier-3 `VerifierPort` + Bridging UI across 7 langs.
  - **UX & Data Expansion (pushed `f38f5b6` + `75be1d9`, LIVE):** 28 policy goals (4 domains, 24 countries), 27 audited media outlets (20 countries), 18 bridging claims (13 countries); 10y `SparklineChart`, 3-country `CompareModal` (`?compare=`), `RankingsModal` (CSV/JSON export), all 218 snapshot entities searchable (`sw.js` v8).
  - **Release & Quality Package (pushed `7839ef0`, LIVE):** Production `README.md`, dual licenses (`MIT` + full `LICENSES/AGPL-3.0.txt`), `CONTRIBUTING.md`, `SECURITY.md`, `og-card.jpg` + OG/Twitter meta tags, `@biruni/web` test suite (11/11) in CI, `trapModalFocus` & `aria-sort` a11y.
  - **Solo Mode & Community Templates (pushed `ac8c478`, LIVE):** Single-indicator solo isolation in `WeightsPanel` & `CountryDrawer` (7 langs + solo Core-Bridge test), keyboard shortcuts (`R`/`C`/`W`), `.github/ISSUE_TEMPLATE/`, `PULL_REQUEST_TEMPLATE.md`, and `@biruni/web test` gate in `deploy.yml`.
  - **Pipeline Hardening & Live Data Refresh (`408f082` + PR #1 `6b6a64a`, LIVE):** Wikidata vandalism sanity guard (`isSuspiciousWikidataLabel`) + exponential fetch retries across all 3 fetchers; weekly `update-data.yml` green & PR #1 merged cleanly.
  - **Midnight Ledger 9 Upgrade (`640cfc3`, LIVE):** Both `.compact` contracts pinned to `pragma language_version >= 0.29.0;` and verified by real `compact 0.37.0` Linux CI job (7s, 100% green), `MidnightIndexerClient` upgraded to Indexer v4 with fail-closed address/network checks, `.gitattributes` (LF) & live Ed25519 Web Crypto test added.
  - **Maintenance, Live-Audit UX Fixes & Data Expansion (`43c5927`, LIVE):** All 3 GitHub workflows upgraded to Node-24-native actions (0 warnings in CI & Deploy); 5 UX fixes from live browser audit; expanded to **36 policy goals (32 countries)** and **35 audited media outlets (28 countries)**.
  - **Phase 4 Roadmap (`bec28d7`):** Added Builds 1–5 (`WP-4.1a`–`WP-4.5b`) to `docs/mvp-roadmap.md`, tagging `[Autonomous]` vs. `[User-Gated]` work packages.
  - **Phase 4 Autonomous Batch 1 (`4c95575`, LIVE & CI GREEN):** `WP-4.1b` (Newsroom Embed `?embed=1`), `WP-4.2b` (40 Wikidata `government_form` i18n), `WP-4.2a` (2016–2025 Time-Machine in MoonBit + UI), `WP-4.3b` (Offline Community PR Validator).
  - **Phase 4 Autonomous Batch 2 (all 5 `@verifier` ACCEPT, uncommitted):**
    - `WP-4.5a`: Local CLI `@biruni/cli` (`verify`, `inspect`, `prove-threshold`, 10/10 tests, wired into `ci.yml`).
    - `WP-4.6a`: MoonBit `compute_map_deltas` (47/47 `wasm`/`js`, warm **4.5 ms avg < 16 ms**, rebuilt `web/vendor/biruni-core/`) + diverging Delta Map Mode (`?delta=YYYY-YYYY`) & Biggest Movers tab in `RankingsModal.svelte` (7 langs).
    - `WP-4.6b`: Expanded global coverage to **55 countries** across all 3 sidecars (**59 policy goals**, **62 media outlets**, **60 bridging claims**); `world_data.json` & `manifest.json` byte-identical.
    - `WP-4.6c`: Colorblind-safe Cividis / Blue–Gold palette (`?palette=cb`), `prefers-reduced-motion`, and Service Worker v9 update banner (`sw-updates.ts` with first-visit reload guard).
    - `WP-4.6d`: Citable `docs/METHODOLOGY.md` (formulas, anchors, `OBL-01`–`OBL-06`, licenses, BibTeX) linked from `README.md` & `HowItWorksModal.svelte` (7 langs).
- **Next:** Commit & push Phase 4 Batch 2 on user approval, verify GitHub Actions CI (`moon prove` + Compact + TS/CLI/Web) & Pages deploy, then proceed with `[User-Gated]` builds (`WP-4.1a`, `WP-4.1c`, `WP-4.3a`, `WP-4.4a`–`c`, `WP-4.5b`).
- **Never:** Never add scoring math in TS/Svelte; never weaken tests or proof predicates.
