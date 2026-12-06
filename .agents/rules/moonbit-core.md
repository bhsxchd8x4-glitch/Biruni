---
trigger: glob
description: "Strict coding, determinism, two-stage verification, and quota-safe rules for the Biruni MoonBit 1.0 RC1 scoring engine in core/."
globs: **/core/**/*
---

# MoonBit Core Rules (`core/`)

## Toolchain & Manifest Conventions (MoonBit 1.0 RC1 + Selûne)
- Use MoonBit 1.0 RC1 manifest formats: `moon.mod` at `core/` root and `moon.pkg` per package (do not generate legacy `moon.mod.json` or `moon.pkg.json` unless required by an external tool).
- Keep all packages warning-free across targets:
  - `moon check --frozen --deny-warn`
  - `moon test --frozen --deny-warn --target wasm`
  - `moon test --frozen --deny-warn --target js`
- Use `*_wbtest.mbt` for internal whitebox invariant tests and `*_test.mbt` for public API blackbox tests.

## Two-Stage Verification Gate (Quota-Safe Orchestrator Policy)
- **Stage 1 — Milestone 1.1 (Default during initial MVP build):**
  - Implement and enforce all six invariants (`OBL-01` through `OBL-06`) through comprehensive deterministic unit and property-style tests (`moon test`).
  - **Do NOT enable `proof_enabled = true`, write `*_spec.mbtp`, run `moon prove`, or wire `core/obligations.mars` during Milestone 1.1.** Avoid burning autonomous retry loops on formal proof tooling before the end-to-end map works.
- **Stage 2 — Milestone 1.4 (Dedicated Hardening Sprint, only when explicitly scheduled):**
  - Enable `proof_enabled = true` in `core/src/moon.pkg`, add `*_spec.mbtp` predicates verified with `moon prove`, and initialize `core/obligations.mars` from Selûne's MARS 1.0 template (`examples/hello-selune/obligations.mars`) checked via `./bin/selune mars check core/obligations.mars --fresh`.

## Architectural Boundaries
- `core/` must remain **pure, deterministic, and I/O-free**. No HTTP calls, no filesystem reads, no DOM access, no non-deterministic clocks or RNG.
- All timestamps and reference years must be passed explicitly via `WorldSnapshot` or function parameters.
- All exported Wasm/JS bridge functions must follow the contract in `docs/architecture.md`:
  - `load_snapshot(snapshot_json, manifest_json)`
  - `compute_all_scores(profile_json)`
  - `compute_entity_detail(entity_id, profile_json)`
  - `get_presets()`

## Non-Negotiable Scoring & Security Invariants
1. **Bounds (OBL-01):** Every computed `AnchoredPercent` score must lie strictly in `[0.0, 100.0]`. Never emit `NaN` or `Infinity`.
2. **Determinism (OBL-02):** Identical inputs (`WorldSnapshot`, `WeightProfile`) must yield bit-identical outputs regardless of JSON key or array order.
3. **No Silent Imputation (OBL-03):** Missing claims (`None`) must never be treated as `0.0`. If covered weight ratio `< min_coverage_ratio`, return `ScoreOutcome::InsufficientData`.
4. **Weight Scale Invariance (OBL-04):** Scaling all positive weights by any constant `k > 0` must not alter computed scores.
5. **Monotonicity (OBL-05):** Increasing a `HigherIsBetter` indicator with active weight `> 0` must never decrease the entity's overall score (and symmetrically for `LowerIsBetter`).
6. **Trust-Tier Enforcement (OBL-06):** Claims with `TrustTier::Raw` or an empty `proofs` array must be rejected from productive score calculations.
7. **Schema Sanity (OBL-06):** Reject snapshots where `anchor_max <= anchor_min`, `reference_stddev <= 0.0`, or non-finite floats appear.
