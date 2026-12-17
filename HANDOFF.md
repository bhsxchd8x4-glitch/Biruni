# Biruni — Session Handoff

> Update before running `/compact` or switching milestones (keep under ~15 lines).

- **Goal:** **Phase 1–3, 7-lang i18n, UX & Context Data LIVE** (`https://bhsxchd8x4-glitch.github.io/Biruni/`, `75be1d9`). **Release & Quality Package** (production `README.md`, dual `MIT`/`AGPL-3.0-or-later` licenses, `CONTRIBUTING.md`, `SECURITY.md`, Open Graph `og-card.jpg`, 11/11 `@biruni/web` test suite wired into CI, modal focus trap & `aria-sort` a11y) built locally; next: commit/push.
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
  - **Release & Quality Package (uncommitted):** Production `README.md`, dual licenses (`MIT` core/schema/pipeline/contracts + `AGPL-3.0-or-later` web), `CONTRIBUTING.md`, `SECURITY.md`, `web/public/og-card.jpg` + OG/Twitter meta tags, `@biruni/web` test suite (`web/test/`, 11/11 pass) wired into `.github/workflows/ci.yml`, `trapModalFocus` & `aria-sort` a11y.
- **Next:** Commit & push Release & Quality Package on user Go; later connect live Midnight Preview/Preprod indexer + NIGHT-backed DUST sponsor relay (requires user testnet wallet/VPS).
- **Never:** Never add scoring math in TS/Svelte; never weaken tests or proof predicates.
