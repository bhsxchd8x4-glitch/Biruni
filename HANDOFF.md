# Biruni — Session Handoff

> Update before running `/compact` or switching milestones (keep under ~15 lines).

- **Goal:** **Phase 1 MVP COMPLETE** (`M1.1`–`M1.4`, `WP-1.1a`–`WP-1.4a`, all verifier **ACCEPT**). Ready for static deploy (Cloudflare Pages / GitHub Pages) and Linux CI `moon prove` check, then Phase 2.
- **Done:**
  - **M1.1 (`core/`):** MoonBit 1.0 RC1 codec, `OBL-01`–`OBL-06` scoring/trend engine, 4 presets, ESM/Wasm bridge + pre-indexed `compute_map_scores` fast path (`< 16 ms`), verifier **ACCEPT**.
  - **M1.2 (`packages/schema/`, `pipeline/`, `data/`, `.github/workflows/`):** Zod v4 (`^4.6.6`, 0 high CVEs, 16/16), 13 fixtures, offline ETL (14/14), `data/world_data.json` (218 entities, 1,825 claims), `data/countries.geojson` (171 features), `data/manifest.json`, verifier **ACCEPT**.
  - **M1.3 (`web/`):** `WP-1.3a`–`WP-1.3c` pushed (`98a26a7`) + **UX Polish (uncommitted)**: real-time Country Search (`/` / `Ctrl+K`, smooth camera fly-to, live MoonBit score pill), plain-English `? Guide` (`How Biruni Works` modal), and `sw.js` v2 network-first HTML caching (`biruni-pwa-v2`); verifier **ACCEPT**.
  - **M1.4 (`WP-1.4a`, pushed `cb074ac`):** Formally specified `core/src/proofs/` (`"proof-enabled": true`), deterministic `Double` property suite (45/45 `wasm` + `js`), **GitHub Actions Linux CI (`49135755483`) 100% GREEN** including real `moon prove` + Z3!
- **Tried / Dead Ends:** `moon 0.1.20261126` on Windows omits `share/why3/`; Linux CI (`moon 0.1.20261207` + `z3`) discharges all formal goals cleanly. `sw.js` must use network-first for HTML navigation so new deploys never serve stale `index.html`.
- **Next:** Commit & push UX Polish (`CountrySearch`, `HowItWorksModal`, `sw.js` v2) on user Go, then deploy `web/dist/` to Cloudflare Pages / GitHub Pages or start Phase 2.
- **Never:** Never add scoring math in TS/Svelte; never weaken tests or proof predicates.
