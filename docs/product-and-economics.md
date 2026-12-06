# Product UX, Hosting & Sustainable Economics — Biruni

## 1. Platform & User Experience
- **Delivery Model:** Browser-first **Progressive Web App (PWA)** built with **Svelte 5**—minimal JS footprint (~3–5 KB framework overhead), zero install friction, instant URL shareability, offline support for the latest cached snapshot, and installable on desktop/mobile without app-store gatekeeping.
- **URL-Shareable Perspectives:** All map state encodes cleanly into query parameters (e.g., `/?preset=ecology&focus=DEU&mode=zscore&agg=geom`) so users can link exact viewpoints inside public discussions.
- **3-Second UX Rule:**
  1. Full-screen choropleth world map immediately on load (no dashboard clutter, no login wall).
  2. Top/side floating bar for one-click perspective presets, expandable weight sliders, and mode switches (`0–100` vs. `Z-Score`, `Arithmetic` vs. `Geometric`).
  3. Clicking any country opens the **Glass-Box Drawer** (Svelte native slide transition; right panel on desktop, bottom sheet on mobile) displaying overall score, 3y/5y trend arrow, coverage & freshness badges, expandable per-indicator calculation steps, and clickable primary-source links.
- **Optional Local Companion (Phase 3 only):** Power users, enterprises, or autonomous AI agents generating local Midnight ZK proofs or running automated attestations can optionally use a lightweight CLI / MCP package. Normal citizens always stay in the browser.

## 2. Hosting & Operational Resilience

| Phase | Infrastructure | Estimated Cost | Censorship / Mirror Resilience |
| :--- | :--- | :--- | :--- |
| **v1 (MVP)** | Static Svelte 5 PWA + JSON snapshots on **Cloudflare Pages** (unlimited bandwidth free tier) or **GitHub Pages**; scheduled GitHub Actions for TypeScript ETL | **€0/month** (+ ~€10–15/yr domain) | Anyone can fork the repo and deploy an identical mirror in 2 minutes |
| **Phase 2 (Policy & Signed Feeds)** | Static frontend + lightweight serverless endpoints (e.g., Cloudflare Workers) for signed claim indexing | **€0–15/month** | Snapshots & manifests mirrored to Git + IPFS |
| **Phase 3 (Midnight ZK & Bridging)** | Static frontend + compact VPS (e.g., Hetzner / Fly.io) running Midnight indexer & DUST sponsor relay | **€15–50/month** | Public attestation state lives on Midnight; frontends remain replaceable |

## 3. Open-Source Strategy & Funding Model
Open source is a **core trust requirement**, not an afterthought: closed scoring formulas or opaque pipelines would contradict Biruni's mission.
- **Dual-Layer Licensing:**
  - `core/` (MoonBit scoring engine), `packages/schema/`, `pipeline/`, and schemas: **MIT or Apache-2.0** (maximum auditability and reuse by researchers/journalists).
  - `web/` and future platform services: **AGPL-3.0** (prevents commercial forks from secretly altering the public platform without sharing changes).
- **Public Good Access:** Reading, exploring, weighting, and verifying data remains **permanently free without paywalls**.
- **Sustainable Revenue & Grants (Phase 2–3):**
  - **Public-interest grants:** Prototype Fund (Germany), EU NGI (Next Generation Internet), civic-tech foundations, and Midnight ecosystem grants.
  - **B2B / Institutional Pro Services:** High-frequency historical API access, custom embeddable widgets for newsrooms/researchers, and enterprise ESG/compliance ZK attestation workflows.

## 4. Transaction Fee Economics (Midnight `NIGHT` / `DUST` Model)
Traditional gas blockchains make free citizen tools economically unviable because every write burns capital. Midnight's dual-resource design solves this structurally:
1. **Reads Are Free (99% of Traffic):** Exploring the map, adjusting weights, and inspecting proofs happen 100% locally with zero blockchain transactions.
2. **Renewable Capacity (`NIGHT` → `DUST`):** Midnight transaction fees are paid in non-transferable `DUST`, which regenerates passively from holding `NIGHT` (analogous to a solar panel generating electricity without being consumed).
3. **Polluter/Enterprise Pays for Commercial Writes:** Enterprises proving compliance thresholds or commercial AI agents submitting automated attestations fund their own `NIGHT`/`DUST` capacity or purchase a hosted B2B quota.
4. **Gasless Citizen Participation via DUST Sponsorship:** Citizens verifying or bridging media claims never buy crypto. They generate and sign their ZK proof locally in the browser; the platform's sponsor relay attaches only the `DUST` fee—never gaining access to the user's private inputs or authorization keys.
5. **Anti-Spam Protection:** A modest, grant- or B2B-funded `NIGHT` reserve generates renewable `DUST` continuously, protected against draining by Midnight unique-human ZK nullifiers and per-epoch rate limits.
