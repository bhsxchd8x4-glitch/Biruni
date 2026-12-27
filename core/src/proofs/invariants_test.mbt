// Biruni — Executable Unit Tests for the Formally Specified `core/src/proofs/` Kernel

///|
test "OBL-01..OBL-06 proof kernel executable sanity checks" {
  // OBL-01
  assert_eq(@proofs.clamp_score_bps(-500), 0)
  assert_eq(@proofs.clamp_score_bps(4250), 4250)
  assert_eq(@proofs.clamp_score_bps(25000), 10000)

  // OBL-02
  assert_eq(@proofs.canonical_min(17, 4), @proofs.canonical_min(4, 17))
  assert_eq(@proofs.canonical_max(17, 4), @proofs.canonical_max(4, 17))

  // OBL-03 & OBL-04
  assert_eq(@proofs.check_coverage_bps(6, 10, 6000), true)
  assert_eq(@proofs.check_coverage_bps(5, 10, 6000), false)
  assert_eq(@proofs.check_coverage_bps(0, 10, 0), false)
  assert_eq(@proofs.scaled_coverage_invariant(6, 10, 6000, 7), true)
  assert_eq(@proofs.scaled_coverage_invariant(5, 10, 6000, 13), true)
  assert_eq(@proofs.weighted_pair_mean_bps(2, 4000, 3, 9000), 7000)
  assert_eq(@proofs.weighted_pair_mean_bps(10, 4000, 15, 9000), 7000)
  assert_eq(@proofs.scaled_weighted_pair_mean_invariant(2, 4000, 3, 9000, 5), true)
  assert_eq(@proofs.scaled_weighted_pair_mean_invariant(7, 1234, 11, 8765, 9), true)

  // OBL-05
  assert_eq(@proofs.polarity_monotonicity_holds(10, 25, 0, 100), true)
  assert_eq(@proofs.linear_higher_is_better_bps(50, 0, 100), 5000)
  assert_eq(@proofs.linear_lower_is_better_bps(50, 0, 100), 5000)
  assert_eq(@proofs.linear_higher_is_better_bps(120, 0, 100), 10000)
  assert_eq(@proofs.linear_lower_is_better_bps(120, 0, 100), 0)

  // OBL-06
  assert_eq(@proofs.is_claim_tier_eligible(0, 1, 1), false)
  assert_eq(@proofs.is_claim_tier_eligible(1, 1, 0), false)
  assert_eq(@proofs.is_claim_tier_eligible(1, 2, 1), false)
  assert_eq(@proofs.is_claim_tier_eligible(2, 1, 1), true)
  assert_eq(@proofs.are_anchors_valid(10, 10, 5), false)
  assert_eq(@proofs.are_anchors_valid(10, 20, 0), false)
  assert_eq(@proofs.are_anchors_valid(10, 20, 5), true)

  // Time-Machine anti-future-leakage & 6-year rolling window
  assert_eq(@proofs.is_in_historical_window(2020, 2020), true)
  assert_eq(@proofs.is_in_historical_window(2015, 2020), true)
  assert_eq(@proofs.is_in_historical_window(2014, 2020), false)
  assert_eq(@proofs.is_in_historical_window(2021, 2020), false)
}
