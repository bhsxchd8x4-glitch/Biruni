# Biruni — Session Handoff

> Update before running `/compact` or switching milestones (keep under ~15 lines).

- **Goal:** **Phase 1–3 & 7-lang i18n LIVE** (`https://bhsxchd8x4-glitch.github.io/Biruni/`, `905fc6c`). **UX Expansion & Global Context Data** (10y Sparklines/History, Side-by-Side Compare `?compare=`, Global Rankings + CSV/JSON export, 28 policy goals, 27 media outlets, 18 bridging claims) built locally; next: commit/push + live check.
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
  - **UX & Data Expansion (uncommitted):** Context data expanded to 28 policy goals (all 4 domains, 24 countries), 27 audited media outlets (20 countries), 18 bridging claims (13 countries, 29/29 pipeline tests); frontend adds 10y `SparklineChart` history in `CountryDrawer`, 3-country `CompareModal` (`?compare=`), and `RankingsModal` with reproducible CSV/JSON export + all 218 snapshot entities searchable across all 7 languages (`sw.js` v8).
- **Next:** Commit & push UX + Context Data expansion on user Go (auto-deploys to GitHub Pages + runs CI); later connect live Midnight Preview/Preprod indexer + NIGHT-backed DUST sponsor relay.
- **Never:** Never add scoring math in TS/Svelte; never weaken tests or proof predicates.
