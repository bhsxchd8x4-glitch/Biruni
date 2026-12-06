# Formal Obligations Specification (Two-Stage Enforcement)

This document defines the six mandatory invariants (`OBL-01` through `OBL-06`) for Biruni's `core/`.

## Two-Stage Enforcement Policy (Quota-Safe)
- **Stage 1 — Milestone 1.1 (MVP Build):** Enforce every obligation below with thorough deterministic unit and property-style tests in `core/src/*_wbtest.mbt` and `core/src/*_test.mbt` (`moon test --frozen --deny-warn --target wasm` and `--target js`). **Do NOT invoke `moon prove` or wire `core/obligations.mars` yet.**
- **Stage 2 — Milestone 1.4 (Formal Hardening Sprint, after live MVP map runs in M1.3):**
  1. Translate `OBL-01`–`OBL-06` into `core/obligations.mars` (starting from Selûne's `examples/hello-selune/obligations.mars` template) and verify via `./bin/selune mars check core/obligations.mars --fresh`.
  2. Enable `proof_enabled = true` in `core/src/moon.pkg`, write formal predicates in `core/src/*_spec.mbtp`, and verify via `moon prove`.

## Mandatory Invariants (OBL-01 through OBL-06)

### OBL-01 — Strict Score Bounds & Finite Arithmetic
- **Requirement (EARS):** WHILE `normalization == AnchoredPercent`, THE scoring engine SHALL guarantee that every computed `normalized_score`, `domain_score`, and `overall_score` is finite (not `NaN`, not `Infinity`) and satisfies `0.0 <= score <= 100.0`.
- **Proof / Test Binding:** Clamp function + Winsorized transform + Arithmetic/Geometric aggregators.

### OBL-02 — Bit-Identical Determinism
- **Requirement (EARS):** GIVEN identical logical contents of `WorldSnapshot` and `WeightProfile`, THE scoring engine SHALL produce bit-identical `ScoreOutcome` outputs regardless of input ordering of `indicators`, `entities`, `claims`, or `history`.
- **Proof / Test Binding:** Canonical sort before processing + pure functional evaluation with no external state.

### OBL-03 — No Silent Imputation of Missing Data
- **Requirement (EARS):** WHEN an indicator claim is absent for an entity, THE scoring engine SHALL exclude its weight rather than substituting `0.0` or a global average; AND IF the covered weight ratio falls strictly below `profile.min_coverage_ratio`, THE scoring engine SHALL return `ScoreOutcome::InsufficientData(entity_id, CoverageBelowThreshold(actual, required))`.
- **Proof / Test Binding:** Coverage calculator + outcome dispatcher.

### OBL-04 — Positive Weight Scale Invariance
- **Requirement (EARS):** FOR ANY scaling constant `k > 0.0` (within normal finite floating-point range), multiplying all active weights `w_i` in `WeightProfile` by `k` SHALL NOT change any entity's `overall_score` or `domain_scores` (within strict floating-point epsilon `1e-9`).
- **Proof / Test Binding:** Weight normalization denominator invariant in both `Arithmetic` and `Geometric` modes.

### OBL-05 — Polarity Monotonicity
- **Requirement (EARS):** WHEN a single indicator with `polarity == HigherIsBetter` and active weight `w_i > 0.0` increases its raw value (all other claims and weights held constant), THE entity's `overall_score` SHALL NOT decrease; symmetrically, WHEN a `LowerIsBetter` indicator increases its raw value, THE entity's `overall_score` SHALL NOT increase.
- **Proof / Test Binding:** Monotonicity lemma over `normalize_indicator` and both aggregators.

### OBL-06 — Provenance & Trust-Tier Gate
- **Requirement (EARS):** THE scoring engine SHALL reject any `Claim` whose highest verified proof tier is below `profile.min_trust_tier`, whose `tier == TrustTier::Raw`, or whose `proofs` array is empty; AND THE snapshot loader SHALL reject any `IndicatorSpec` with `anchor_max <= anchor_min` or `reference_stddev <= 0.0`.
- **Proof / Test Binding:** `validate_snapshot()` and `filter_eligible_claims()` guards.
