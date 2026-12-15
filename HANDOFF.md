# Biruni — Session Handoff

> Update before running `/compact` or switching milestones (keep under ~15 lines).

- **Goal:** **Phase 1 MVP LIVE** (`https://bhsxchd8x4-glitch.github.io/Biruni/`, `3f2142b`). **Phase 2 (`M2.1` Trust Tier 2) built locally** (`docs/phase2-spec.md`); next: `M2.2` (Policy & Wikidata) & `M2.3` (Media & RSF 5-Context).
- **Done:**
  - **M1.1 (`core/`):** MoonBit 1.0 RC1 codec, `OBL-01`–`OBL-06` scoring/trend engine, 4 presets, ESM/Wasm bridge + pre-indexed `compute_map_scores` fast path (`< 16 ms`), verifier **ACCEPT**.
  - **M1.2 (`packages/schema/`, `pipeline/`, `data/`, `.github/workflows/`):** Zod v4 (`^4.6.6`, 0 high CVEs, 16/16), 13 fixtures, offline ETL (14/14), `data/world_data.json` (218 entities, 1,825 claims), `data/countries.geojson` (171 features), `data/manifest.json`, verifier **ACCEPT**.
  - **M1.3 (`web/`) + Deploy:** `WP-1.3a`–`WP-1.3c` + UX Polish (`2289ac2`); base-path hardening (`VITE_BASE_PATH`, relative manifest, scope-aware `sw.js` v3) + `.github/workflows/deploy.yml` for GitHub Pages (uncommitted).
  - **M1.4 (`WP-1.4a`, pushed `cb074ac`):** Formally specified `core/src/proofs/` (`"proof-enabled": true`), deterministic `Double` property suite (45/45 `wasm` + `js`), **GitHub Actions Linux CI (`49135755483`) 100% GREEN** including real `moon prove` + Z3!
- **Tried / Dead Ends:** `moon 0.1.20261126` on Windows omits `share/why3/`; Linux CI (`moon 0.1.20261207` + `z3`) discharges all formal goals cleanly. `sw.js` must use network-first for HTML navigation so new deploys never serve stale `index.html`.
  - **M2.1 (`WP-2.1a`–`WP-2.1c`, uncommitted):** `AttesterRegistrySchema` & `AttestationBundleSchema` (`@biruni/schema`, 21/21), Node/WebCrypto `Ed25519` + `ECDSA P-256` signing/verify (`@biruni/pipeline`, 18/18), `data/attesters.json` & `data/attestations.json`, browser `VerifierPort` + 3-tab Verification & Ledger modal (`@biruni/web`, 0 errors/0 warnings).
- **Next:** Commit & push `M2.1` on user Go (auto-deploys to GitHub Pages), then start **M2.2** (Wikidata political context + milestone Policy Tracker).
- **Never:** Never add scoring math in TS/Svelte; never weaken tests or proof predicates.
