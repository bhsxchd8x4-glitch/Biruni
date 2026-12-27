// Biruni — Formally Specified Obligation Kernel (`OBL-01` through `OBL-06`)
// Pure integer/basis-point mathematical kernel discharged by `moon prove` (Why3 + Z3).
// Basis points (`0..10000`) represent `[0.00, 100.00]` with exact integer arithmetic.

///|
/// OBL-01 (Strict Score Bounds): Clamps any basis-point score strictly into `[0, 10000]`.
pub fn clamp_score_bps(x : Int) -> Int where {
  proof_ensure: result => in_score_bps_bounds(result),
} {
  if x < 0 {
    0
  } else if x > 10000 {
    10000
  } else {
    x
  }
}

///|
/// OBL-02 (Order-Independent Determinism): Commutative canonical pair minimum.
pub fn canonical_min(a : Int, b : Int) -> Int where {
  proof_ensure: result => result <= a && result <= b,
  proof_ensure: result => result == a || result == b,
} {
  if a <= b {
    a
  } else {
    b
  }
}

///|
/// OBL-02 (Order-Independent Determinism): Commutative canonical pair maximum.
pub fn canonical_max(a : Int, b : Int) -> Int where {
  proof_ensure: result => result >= a && result >= b,
  proof_ensure: result => result == a || result == b,
} {
  if a >= b {
    a
  } else {
    b
  }
}

///|
/// OBL-03 (No Silent Imputation / Coverage Threshold):
/// Returns `true` iff `total_w > 0`, `covered_w > 0`, and `covered_w / total_w >= min_bps / 10000`.
pub fn check_coverage_bps(
  covered_w : Int,
  total_w : Int,
  min_bps : Int,
) -> Bool where {
  proof_ensure: result => result == false || meets_coverage_bps(covered_w, total_w, min_bps),
  proof_ensure: result => result == true || !meets_coverage_bps(covered_w, total_w, min_bps),
} {
  total_w > 0 && covered_w > 0 && covered_w * 10000 >= total_w * min_bps
}

///|
/// OBL-04 (Positive Weight Scale Invariance — Coverage Threshold):
/// Scaling both `covered_w` and `total_w` by any positive factor `k > 0` preserves
/// the exact coverage threshold decision.
pub fn scaled_coverage_invariant(
  covered_w : Int,
  total_w : Int,
  min_bps : Int,
  k : Int,
) -> Bool where {
  proof_require: k > 0,
  proof_ensure: result => result == true,
} {
  let base = check_coverage_bps(covered_w, total_w, min_bps)
  let scaled = check_coverage_bps(covered_w * k, total_w * k, min_bps)
  if base {
    scaled
  } else {
    !scaled
  }
}

///|
/// OBL-01 & OBL-04 (Bounded Weighted Pair Mean):
/// Computes `(w1 * s1 + w2 * s2) / (w1 + w2)` for positive weights and basis-point scores,
/// guaranteeing both `[0, 10000]` bounds and exact rational-quotient postcondition.
pub fn weighted_pair_mean_bps(w1 : Int, s1 : Int, w2 : Int, s2 : Int) -> Int where {
  proof_require: w1 > 0 && w2 > 0,
  proof_require: in_score_bps_bounds(s1) && in_score_bps_bounds(s2),
  proof_ensure: result => in_score_bps_bounds(result),
  proof_ensure: result => result == (w1 * s1 + w2 * s2) / (w1 + w2),
} {
  (w1 * s1 + w2 * s2) / (w1 + w2)
}

///|
/// OBL-04 (Positive Weight Scale Invariance — Exact Rational Weighted Pair Mean):
/// Scaling positive weights `(w1, w2)` by any `k > 0` preserves the exact rational
/// weighted mean without truncation loss:
/// `(w1*k*s1 + w2*k*s2) * (w1 + w2) == (w1*s1 + w2*s2) * (w1*k + w2*k)`.
pub fn scaled_weighted_pair_mean_invariant(
  w1 : Int,
  s1 : Int,
  w2 : Int,
  s2 : Int,
  k : Int,
) -> Bool where {
  proof_require: w1 > 0 && w2 > 0 && k > 0,
  proof_require: in_score_bps_bounds(s1) && in_score_bps_bounds(s2),
  proof_ensure: result => result == true,
} {
  let base_num = w1 * s1 + w2 * s2
  let base_den = w1 + w2
  let scaled_num = w1 * k * s1 + w2 * k * s2
  let scaled_den = w1 * k + w2 * k
  scaled_num * base_den == base_num * scaled_den
}

///|
/// OBL-05 helper: Clamps raw value `x` into `[anchor_min, anchor_max]` and returns its
/// non-negative distance `x_clamped - anchor_min` in `[0, anchor_max - anchor_min]`.
pub fn clamped_anchor_offset(
  x : Int,
  anchor_min : Int,
  anchor_max : Int,
) -> Int where {
  proof_require: anchor_max > anchor_min,
  proof_ensure: result => 0 <= result && result <= anchor_max - anchor_min,
  proof_ensure: result => (x <= anchor_min && result == 0) ||
  (x >= anchor_max && result == anchor_max - anchor_min) ||
  (x > anchor_min && x < anchor_max && result == x - anchor_min),
} {
  if x <= anchor_min {
    0
  } else if x >= anchor_max {
    anchor_max - anchor_min
  } else {
    x - anchor_min
  }
}

///|
/// OBL-05 (Polarity Monotonicity — HigherIsBetter):
/// Increasing a raw value `x1 <= x2` never decreases the clamped linear basis-point score.
pub fn linear_higher_is_better_bps(
  x : Int,
  anchor_min : Int,
  anchor_max : Int,
) -> Int where {
  proof_require: anchor_max > anchor_min,
  proof_ensure: result => in_score_bps_bounds(result),
  proof_ensure: result => linear_higher_spec(x, anchor_min, anchor_max, result),
} {
  if x <= anchor_min {
    0
  } else if x >= anchor_max {
    10000
  } else {
    (x - anchor_min) * 10000 / (anchor_max - anchor_min)
  }
}

///|
/// OBL-05 (Polarity Monotonicity — LowerIsBetter):
/// Increasing a raw value `x1 <= x2` never increases the clamped linear basis-point score.
pub fn linear_lower_is_better_bps(
  x : Int,
  anchor_min : Int,
  anchor_max : Int,
) -> Int where {
  proof_require: anchor_max > anchor_min,
  proof_ensure: result => in_score_bps_bounds(result),
  proof_ensure: result => linear_lower_spec(x, anchor_min, anchor_max, result),
} {
  10000 - linear_higher_is_better_bps(x, anchor_min, anchor_max)
}

///|
/// OBL-05 (Monotonicity Witness): Proves over the shared positive span `anchor_max - anchor_min`
/// that `x1 <= x2` implies non-decreasing HigherIsBetter numerator and non-increasing LowerIsBetter
/// numerator (`0 <= off1 <= off2 <= span` and `span - off1 >= span - off2`).
pub fn polarity_monotonicity_holds(
  x1 : Int,
  x2 : Int,
  anchor_min : Int,
  anchor_max : Int,
) -> Bool where {
  proof_require: anchor_max > anchor_min && x1 <= x2,
  proof_ensure: result => result == true,
} {
  let span = anchor_max - anchor_min
  let h1_num = clamped_anchor_offset(x1, anchor_min, anchor_max) * 10000
  let h2_num = clamped_anchor_offset(x2, anchor_min, anchor_max) * 10000
  let l1_num = span * 10000 - h1_num
  let l2_num = span * 10000 - h2_num
  h1_num <= h2_num && l1_num >= l2_num
}

///|
/// OBL-06 (Trust-Tier Gate): Rejects `Raw` (`tier_rank <= 0`), empty proofs (`proof_count <= 0`),
/// and any claim below `min_tier_rank`.
pub fn is_claim_tier_eligible(
  tier_rank : Int,
  min_tier_rank : Int,
  proof_count : Int,
) -> Bool where {
  proof_ensure: result => result == false || valid_trust_claim(tier_rank, min_tier_rank, proof_count),
  proof_ensure: result => result == true || !valid_trust_claim(tier_rank, min_tier_rank, proof_count),
  proof_ensure: result => tier_rank > 0 || result == false,
  proof_ensure: result => proof_count > 0 || result == false,
} {
  tier_rank >= 1 && min_tier_rank >= 1 && tier_rank >= min_tier_rank && proof_count >= 1
}

///|
/// OBL-06 (Anchor & Stddev Sanity Gate): Rejects `anchor_max <= anchor_min` or `stddev <= 0`.
pub fn are_anchors_valid(
  anchor_min : Int,
  anchor_max : Int,
  stddev : Int,
) -> Bool where {
  proof_ensure: result => result == false || valid_indicator_anchors(anchor_min, anchor_max, stddev),
  proof_ensure: result => result == true || !valid_indicator_anchors(anchor_min, anchor_max, stddev),
} {
  anchor_max > anchor_min && stddev > 0
}

///|
/// Time-Machine OBL-03 / Anti-Future-Leakage Gate:
/// Returns `true` iff `obs_year <= as_of_year` (no future leakage) and `as_of_year - obs_year <= 5`
/// (within the 6-year rolling window; stale observations are omitted rather than imputed).
pub fn is_in_historical_window(obs_year : Int, as_of_year : Int) -> Bool where {
  proof_ensure: result => result == false || in_historical_window(obs_year, as_of_year),
  proof_ensure: result => result == true || !in_historical_window(obs_year, as_of_year),
  proof_ensure: result => obs_year <= as_of_year || result == false,
} {
  obs_year <= as_of_year && as_of_year - obs_year <= 5
}
