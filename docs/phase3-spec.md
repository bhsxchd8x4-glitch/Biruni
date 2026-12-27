# Phase 3 Specification — Midnight ZK Attestations & Bridging Media Trust

> **Parent Plan:** [docs/mvp-roadmap.md](mvp-roadmap.md) (Phase 3). Keep both documents synchronized before closing any Phase 3 milestone.

## 1. Phase 3 Goals & Non-Negotiable Constraints
Phase 3 activates **Trust Tier 3 (`ZkAttested`)** and **Bridging Media Trust** while preserving **100% backward compatibility** with the formally verified v1 MoonBit core (`core/`, `data/world_data.json`, `data/manifest.json`) and **€0/month static PWA hosting** on GitHub Pages:

1. **Zero Breaking Changes to v1 & Phase 2:** All v1 and Phase 2 artifacts (`world_data.json`, `countries.geojson`, `manifest.json`, `attesters.json`, `attestations.json`, `policy_context.json`, `media_context.json`) stay untouched in schema `1.0.0`. All `moon prove` proofs (`OBL-01`–`OBL-06`) stay green.
2. **Honest Glass-Box Mode Separation (No Fake On-Chain Claims):**
   - Until a live Midnight indexer (Preview/Preprod/Mainnet) is connected, ZK attestations and bridging simulations are explicitly typed and rendered as `verification_mode: "reference_simulation"`.
   - Production Tier 3 (`ZkAttested`) status is **only** granted in the UI when `verification_mode === "onchain_indexer"`, nullifiers are globally unique per claim, and snapshot/contract bindings match.
3. **Strict Separation of Media Signals (`docs/scoring-model.md` §7):**
   - **Structural Transparency Index** (Phase 2: ownership, corrections log, editorial charter, primary-source links) and **Bridging Consensus on Claims** (Phase 3: cross-partisan matrix factorization over anonymous ZK nullifier votes) are **never collapsed** into a single opaque popularity score.
4. **Zero-Knowledge & Gasless Citizen Economics (`docs/product-and-economics.md` §4):**
   - Citizens generate unique-human + per-claim nullifier proofs locally (`witness` never leaves the device).
   - **Who pays (`DUST` sponsor) ≠ who authorizes (citizen ZK proof).** The sponsor relay enforces nullifier uniqueness and per-epoch rate limits so `NIGHT`-backed `DUST` capacity cannot be drained by spam.
   - No private keys, wallet seeds, or `.env` secrets ever enter Git.

---

## 2. Canonical Phase 3 Artifacts & Workspaces

| Milestone | Artifact / Workspace | Schema Module (`@biruni/schema`) | Producer / Runtime | Consumer (`web/`) |
| :--- | :--- | :--- | :--- | :--- |
| **M3.1** | `data/bridging_claims.json` & `data/zk_attestations.json` | `packages/schema/src/bridging.ts`, `packages/schema/src/zk.ts` | `pipeline/src/bridging-engine.ts` + `build:phase3-offline` | Country Drawer `Media & Press` tab & Verification Modal |
| **M3.2** | `contracts/` (`@biruni/contracts`) | Reuses `@biruni/schema` | Midnight **Compact** contracts (`bridging_vote.compact`, `threshold_attestation.compact`) + TS GraphQL Indexer & DUST Sponsor Relay adapters | Optional live Midnight indexer / proof-server bridge |
| **M3.3** | `web/src/lib/core/verifier-port.ts` + UI | `@biruni/schema` | `MidnightIndexerVerifier` (Tier 3) + Bridging Media UI + 7 languages (incl. RTL) | Verification Modal Tier 3 + Media Bridging Consensus & local ZK preview |
| **M3.4** | `.github/workflows/ci.yml`, `arch_guard.mjs`, `HANDOFF.md` | — | CI gates + `@verifier` review + live GitHub Pages check | Production PWA |

---

## 3. Milestone 3.1 — Phase 3 Schemas & Bridging Matrix-Factorization Engine

### Mathematical Guardrail (Anti-Brigading Matrix Factorization)
Following the Community Notes bridging model (`docs/scoring-model.md` §7.2):
- Each anonymous voter $u$ (represented solely by a pseudonymous cohort/epoch handle — never an identity) rates claims $n \in \{1 \dots N\}$ with $r_{u,n} \in \{+1\text{ (helpful/corroborated)}, -1\text{ (disputed/misleading)}\}$.
- The deterministic regularized factorization minimizes:
  $$\mathcal{L} = \sum_{(u,n) \in \Omega} \left(\mu + i_u + i_n + f_u f_n - r_{u,n}\right)^2 + \lambda_i (i_u^2 + i_n^2) + \lambda_f (f_u^2 + f_n^2)$$
  with stronger regularization on the common-ground intercept $i_n$ ($\lambda_i > \lambda_f$) so partisan patterns are absorbed into the latent viewpoint factor $f_u f_n$ first.
- A claim reaches:
  - `bridging_consensus_helpful` **only if** $i_n \ge +0.35$, $|f_n| \le 0.55$, and both negative-factor and positive-factor voter camps have $\ge 2$ corroborating nullifiers;
  - `bridging_consensus_disputed` **only if** $i_n \le -0.35$, $|f_n| \le 0.55$, and both camps corroborate the dispute;
  - `polarized_no_consensus` when vote volume meets threshold but agreement stays confined to one viewpoint pole ($|f_n| > 0.55$ or one-sided camp support);
  - `insufficient_votes` when total verified unique nullifiers $< 6$.

### Work Packages (`M3.1`)
- **WP-3.1a (`packages/schema/`):**
  - Add `packages/schema/src/zk.ts`: `ZkAttestationRecordSchema`, `ZkAttestationBundleSchema`, `ThresholdComplianceClaimSchema`, `DustSponsorPolicySchema`, `buildCanonicalNullifierDomain()` + unit tests.
  - Add `packages/schema/src/bridging.ts`: `BridgingConsensusStatusSchema`, `BridgingClaimRecordSchema`, `BridgingClaimsBundleSchema`, `BridgingVoteInputSchema` + unit tests.
  - Extend `MidnightNetworkSchema` in `packages/schema/src/verification.ts` with `"preprod"` and `"preview"` alongside `"mainnet"` and `"testnet"` (backward-compatible).
- **WP-3.1b (`pipeline/`, `data/`):**
  - Implement deterministic `pipeline/src/bridging-engine.ts` (`solveBridgingConsensus`, `deriveDeterministicNullifier`, `buildPhase3Artifacts`).
  - Add strict offline unit tests (`pipeline/test/bridging-engine.test.ts`) proving:
    1. Bit-for-bit determinism across repeated runs.
    2. **Anti-brigading invariant:** 40 one-sided partisan votes never trigger `bridging_consensus_helpful` (classified `polarized_no_consensus`).
    3. **Cross-partisan convergence:** Agreement from opposing latent camps yields `bridging_consensus_helpful` / `bridging_consensus_disputed`.
    4. **Nullifier deduplication:** Duplicate nullifiers for the same `(claim_id, secret)` are rejected deterministically.
  - Add `pnpm --filter @biruni/pipeline build:phase3-offline` emitting canonical `data/bridging_claims.json` and `data/zk_attestations.json` bound to `data/manifest.json` and `data/media_context.json`.

---

## 4. Milestone 3.2 — Midnight Compact Smart Contracts & DUST Sponsor Relay (`contracts/`)
- **WP-3.2a (`contracts/`):**
  - Add workspace package `@biruni/contracts` in `pnpm-workspace.yaml` targeting **Midnight Ledger 9** (`Compact Toolchain 0.37.0` / `Language 0.29.0` / `Midnight.js 6.0.0` / `Proof Server 9.0.2`).
  - Author two idiomatic Midnight Compact contracts (compiled in GitHub CI via `compact compile --skip-zk`):
    - `contracts/src/compact/bridging_vote.compact`: private unique-human witness + per-claim nullifier (`persistentHash`) + duplicate-vote prevention in public `ledger` + `disclose()` of only the nullifier and vote direction.
    - `contracts/src/compact/threshold_attestation.compact`: private audited metric witness + threshold comparison inside `circuit` + `disclose()` of only `(entity_id, rule_id, passed, commitment)`.
  - Implement TypeScript Midnight integration layer (`contracts/src/indexer-client.ts`, `contracts/src/dust-sponsor.ts`, `contracts/src/simulation-prover.ts`) with full offline tests proving:
    - Official **Midnight Indexer v4 (Ledger 9)** `contractAction` raw `state` + `transaction.hash` + `unshieldedBalances` GraphQL querying with pluggable `stateDecoder`, address-binding checks, and nullifier uniqueness verification (plus backward-compatible Biruni gateway mode).
    - DUST sponsorship separation (`who pays ≠ who authorizes`), per-epoch rate limiting, and anti-drain quota enforcement.
    - Local zero-dependency proof/nullifier simulation for CI and static PWA previews.

---

## 5. Milestone 3.3 — Browser `VerifierPort` Tier 3 & Bridging UI (`web/`)
- **WP-3.3a (`web/src/lib/core/`):**
  - Upgrade `VerifierPort` (`verifier-port.ts`) with `MidnightIndexerVerifier`: verifies `data/zk_attestations.json` (plus optional configured live indexer GraphQL URL), checks nullifier uniqueness, manifest digest binding, and reports honest `verified_tier3_onchain` vs. `verified_tier3_simulation` status.
  - Load `bridging_claims.json` and `zk_attestations.json` in `snapshot-loader.ts`, `vite.config.ts`, and `sw.js` (`biruni-pwa-v5`).
- **WP-3.3b (`web/src/lib/components/` + `web/src/lib/i18n/`):**
  - Upgrade `AttributionModal.svelte` Tier 3 card & live ZK proof inspection section (including selective-disclosure threshold attestations and DUST sponsor policy summary).
  - Upgrade `MediaPressTab.svelte` with a clearly separated **Bridging Media Consensus** section (cross-partisan meter, consensus badge, nullifier count, primary source link, and an interactive local **ZK Nullifier & Gasless DUST Flow Preview** explaining how private citizen votes work without sending personal data).
  - Complete translations across all 7 locales (`en`, `de`, `fr`, `es`, `ar` RTL, `pt`, `tr`).

---

## 6. Milestone 3.4 — CI Hardening, `@verifier` & Live Deployment
- Wire `@biruni/contracts` build/test and `build:phase3-offline` verification into `.github/workflows/ci.yml` and `.agents/checks/arch_guard.mjs`.
- Run independent `@verifier` review, update `HANDOFF.md`, deploy to GitHub Pages on user Go, and verify live in browser (LTR + Arabic RTL).
