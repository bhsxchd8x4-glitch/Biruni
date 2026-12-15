# Biruni — Session Handoff

> Update before running `/compact` or switching milestones (keep under ~15 lines).

- **Goal:** **Phase 1, 2 & 7-lang i18n LIVE** (`https://bhsxchd8x4-glitch.github.io/Biruni/`, `8f2486a`). **Phase 3 (M3.1–M3.4: Midnight Compact contracts, Bridging Matrix-Factorization, Tier-3 `VerifierPort` & Bridging UI in 7 langs) built locally**; next: commit/push + live check.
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
  - **Phase 3 (M3.1–M3.4, uncommitted, `docs/phase3-spec.md`):** `@biruni/schema` ZK/Bridging schemas (28/28), deterministic `biruni-bridging-mf-v1` engine + anti-brigading tests (29/29) + `data/bridging_claims.json` & `data/zk_attestations.json`, `@biruni/contracts` (`bridging_vote.compact`, `threshold_attestation.compact`, `DustSponsorRelay`, `MidnightIndexerClient`, 5/5), Tier-3 `VerifierPort` + Bridging Media UI & local ZK nullifier preview across all 7 languages.
- **Next:** Commit & push Phase 3 on user Go (auto-deploys to GitHub Pages + runs CI), verify Tier 3 modal + Bridging Media Consensus live (LTR + AR RTL); later connect live Midnight Preview/Preprod indexer + NIGHT-backed DUST sponsor relay.
- **Never:** Never add scoring math in TS/Svelte; never weaken tests or proof predicates.
