# Biruni — Project Constitution (AGENTS.md)

## Mission & Spirit
Build **Biruni**, an open-source, verifiable, browser-first (PWA) interactive world map that visualizes the measurable state of countries using strictly public, primary-source data. Named after the polymath **Al-Biruni (973–1048)**—who empirically measured Earth's radius and pioneered unbiased comparative study by letting primary sources speak for themselves—every score in Biruni must be a **Glass Box**: transparent raw values, documented normalization, user-controllable weights, explicit data-coverage/freshness indicators, and verifiable source hashes.

## Tech Stack (Locked for v1)
Only **two ecosystems** live in this repository:
1. **MoonBit 1.0 RC1 (`core/`):** Deterministic scoring, normalization, trend calculation, and integrity verification compiled to Wasm/JS (+ `moon prove` and Selûne MARS 1.0 in the Milestone 1.4 Hardening Sprint). Zero business logic or scoring math in TypeScript.
2. **TypeScript (`pnpm` Workspace, Node 22+ LTS):**
   - **`packages/schema/`**: Shared Zod schemas and TypeScript types for `world_data.json`, `manifest.json`, and the Wasm bridge contract.
   - **`pipeline/`**: Deterministic TypeScript ETL scripts (`fetch`, `zod`, `node:crypto`) producing canonical snapshots and SHA-256 manifests.
   - **`web/`**: **Svelte 5 (Runes)** + TypeScript + Vite + **MapLibre GL JS** static PWA.

## Architecture Principles (Non-Negotiable)
1. **Static-First MVP (v1):** No backend database, no user accounts, no smart-contract runtime in v1. Data snapshots are built via scheduled GitHub Actions (`pipeline/`) and hosted statically (`data/`).
2. **Deterministic Core in MoonBit (`core/`):** All domain logic, schema/manifest validation, normalization (`AnchoredPercent` & `ZScore`), aggregation (`Arithmetic` & `Geometric`), and 3y/5y trend computation live strictly in `core/`.
3. **Midnight-Ready by Construction:** Domain models separate `Entity`, `Claim`, and `VerificationRef` (Trust Tiers 0–3) so Phase 2 cryptographic signatures (`ed25519` / `ECDSA P-256`) and Phase 3 **Midnight** zero-knowledge attestations (`Compact` + `Midnight.js` + gasless `DUST` sponsorship) attach cleanly without rewriting `core/` or `web/`.
4. **No Silent Defaults or Hidden Bias:** Missing data is never imputed as `0` or global averages. Countries below `min_coverage_ratio` return `ScoreOutcome::InsufficientData`.

## Orchestrator Mode & Quota-Efficient Execution Rules (Mandatory)
This project is built with **Antigravity Orchestrator Mode** under a strict token/quota budget. Follow these three operational rules without exception:
1. **Atomic Sub-Tasks & Fresh Contexts:** Never run monolithic multi-hour threads across milestones. Decompose every milestone into small, isolated work packages (see `docs/mvp-roadmap.md`) with clear file boundaries, inputs, and verification commands. Each sub-agent / fresh thread must touch only its assigned package and exit cleanly once its verification gate passes.
2. **Defer Formal Proofs to Milestone 1.4 (Hardening Sprint):** In **Milestone 1.1**, enforce all six invariants (`OBL-01` through `OBL-06`) via fast unit and property tests (`moon test`). **Do NOT run `moon prove` or wire `core/obligations.mars` during Milestone 1.1.** Formal proofs (`*_spec.mbtp` + `core/obligations.mars`) are executed exclusively in **Milestone 1.4** after the live map works end-to-end in Milestone 1.3.
3. **Fixture-First Offline ETL:** In **Milestone 1.2**, separate raw HTTP fetching (`pnpm --filter @biruni/pipeline fetch:fixtures`) from transformation (`pnpm --filter @biruni/pipeline build:offline`). Freeze each upstream API response once under `pipeline/fixtures/` and run all parsing, ISO-3 normalization, anchor math, and tests offline against those local fixtures. Never burn agent retries hammering live upstream APIs.

## Repository Layout
- `AGENTS.md` — Global workspace instructions (this file).
- `pnpm-workspace.yaml` — TypeScript monorepo definition (`packages/*`, `pipeline`, `web`).
- `.agents/rules/` — Scoped Antigravity rules (`moonbit-core.md`, `data-pipeline.md`, `web-frontend.md`).
- `docs/` — Authoritative design specifications:
  - `docs/architecture.md` — System architecture, Wasm bridge, and Midnight extension boundaries.
  - `docs/scoring-model.md` — Normalization, aggregation, Dalio-inspired extensions (trends, unit scope, reliability, Z-score), anti-bias, verification tiers, and bridging media trust.
  - `docs/data-sources.md` — Approved v1 APIs (10 indicators across 4 domains), GeoJSON geometry, licenses, and ETL safeguards.
  - `docs/product-and-economics.md` — Svelte 5 PWA UX, static hosting, open-source licensing, and Midnight DUST sponsorship economics.
  - `docs/obligations-spec.md` — Two-stage enforcement of `OBL-01` through `OBL-06` (`moon test` in M1.1 → `moon prove` / MARS in M1.4).
  - `docs/mvp-roadmap.md` — Orchestrator-ready work packages from MVP v1 (M1.1–M1.4) to Phase 3.
- `core/` — MoonBit 1.0 RC1 deterministic scoring & verification engine.
- `packages/schema/` — Shared Zod schemas & TypeScript types mirroring `core/src/model.mbt`.
- `pipeline/` — Deterministic TypeScript ETL with local fixture cache (`pipeline/fixtures/`).
- `data/` — Canonical snapshots, Natural Earth GeoJSON, and integrity manifests.
- `web/` — Static Svelte 5 + MapLibre GL JS PWA frontend.

## Workflow & Verification Gates
Before considering any work package complete, run only the gates relevant to that package:
- **MoonBit Core (M1.1):** Follow MoonBit 1.0 RC1 manifest conventions (`moon.mod`, `moon.pkg`). Run `moon check --frozen --deny-warn`, `moon test --frozen --deny-warn --target wasm`, and `moon test --frozen --deny-warn --target js`.
- **MoonBit Formal Hardening (M1.4 only):** Enable `proof_enabled = true`, verify `*_spec.mbtp` with `moon prove`, and (if Selûne is connected) validate `./bin/selune mars check core/obligations.mars --fresh`.
- **Schema & Pipeline (M1.2):** Run `pnpm --filter @biruni/schema typecheck` and `pnpm --filter @biruni/pipeline test:offline` (against frozen `pipeline/fixtures/`).
- **Frontend (M1.3):** Run `pnpm --filter @biruni/web check` (`svelte-check`), `pnpm --filter @biruni/web build` (`vite build`), and verify interactive slider recomputation latency stays under 16 ms.
- Never weaken or delete existing tests, formal proof predicates (`*_spec.mbtp`), or MARS obligations to make a build pass.

## Verification Evidence, Verifier & Continuity
- **Done means:** Every claimed check was actually executed with the last 15 lines of output shown, every code claim cites file path + line number, and anything not executed is explicitly marked `"not verified"`.
- **Read-Only Verifier (`@verifier`):** After each Work Package (`WP-1.1a`–`WP-1.4a`), invoke the read-only subagent `.agents/agents/verifier.md` in a fresh context before reporting the package complete. The Stop hook `.agents/hooks.json` (`no_done_while_red.mjs`) automatically blocks completion while fast checks for modified packages are red.
- **Escalation & Fix Cap:** Maximum **2 fix rounds** per failed gate. If the exact same error repeats twice, stop immediately and escalate to the user instead of burning quota.
- **Gates by Cost of Undo:**
  - *Easy undo* (docs, isolated tests) -> green verification gate.
  - *Cleanup undo* (core scoring math, shared Zod schema, Wasm bridge, MapLibre controller) -> green gate + `@verifier` `ACCEPT`.
  - *No undo* (`git push`, deploy, file deletion, `.env*` secrets, paid APIs) -> explicit user confirmation first.
- **Context Hygiene & Lessons:** Keep `AGENTS.md` stable at the top of sessions (prompt caching). Before `/compact` or switching milestones, update `HANDOFF.md` (~15 lines). Record verified lessons from real failures in `team/lessons.md` (keep under ~40 lines; prune stale entries).
- **Never:** Never read, print, or modify `.env*` secrets; never push or deploy without explicit user approval.
