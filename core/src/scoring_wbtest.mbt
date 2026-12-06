// Biruni — Whitebox Scoring, Normalization, Aggregation & Trend Invariant Tests
// Enforces OBL-01 through OBL-06 via deterministic unit & property-style tests.

///|
fn approx_eq(a : Double, b : Double, eps : Double) -> Bool {
  (a - b).abs() <= eps
}

///|
fn make_scoring_spec(
  id : String,
  domain : Domain,
  polarity : Polarity,
  transform : ScaleTransform,
  anchor_min : Double,
  anchor_max : Double,
  reference_mean : Double,
  reference_stddev : Double,
) -> IndicatorSpec {
  {
    id,
    domain,
    label: "Indicator \{id}",
    unit: "unit",
    unit_scope: Index,
    polarity,
    transform,
    reliability: High,
    anchor_min,
    anchor_max,
    reference_mean,
    reference_stddev,
    publisher: "Test Publisher",
    license: "CC-BY-4.0",
    methodology_url: "https://example.org/method",
  }
}

///|
fn make_scoring_claim(
  entity_id : String,
  indicator_id : String,
  value : Double,
  observed_year : Int,
  history : Array[HistoricalPoint],
  proofs : Array[VerificationRef],
) -> Claim {
  {
    claim_id: "\{entity_id}:\{indicator_id}:\{observed_year}",
    indicator_id,
    value,
    observed_year,
    history,
    proofs,
  }
}

///|
fn make_profile(
  normalization : NormalizationMode,
  aggregation : AggregationMode,
  min_coverage_ratio : Double,
  min_trust_tier : TrustTier,
  weights : Array[(String, Double)],
) -> WeightProfile {
  {
    profile_id: "test_profile",
    normalization,
    aggregation,
    min_coverage_ratio,
    min_trust_tier,
    indicator_weights: Map(weights),
  }
}

// ============================================================================
// 1. validate_weight_profile Tests
// ============================================================================

///|
test "validate_weight_profile accepts valid modes and rejects invalid profiles" {
  let valid = make_profile(
    AnchoredPercent,
    Geometric,
    0.6,
    AnchoredSnapshot,
    [("b", 0.4), ("a", -0.0), ("c", 0.6)],
  )
  match validate_weight_profile(valid) {
    Ok(canon) => {
      assert_eq(canon.min_coverage_ratio, 0.6)
      assert_eq(canon.indicator_weights.get("a"), Some(0.0))
      assert_eq(canon.indicator_weights.get("b"), Some(0.4))
      assert_eq(canon.indicator_weights.get("c"), Some(0.6))
    }
    Err(e) => fail("expected valid profile, got \{e.code}: \{e.message}")
  }

  // ZScore + Arithmetic is valid
  let valid_z = make_profile(
    ZScore,
    Arithmetic,
    0.5,
    SignedMultiSource,
    [("a", 1.0)],
  )
  match validate_weight_profile(valid_z) {
    Ok(_) => ()
    Err(e) => fail("expected ZScore + Arithmetic to pass, got \{e.code}")
  }

  // Reject ZScore + Geometric
  let bad_combo = make_profile(
    ZScore,
    Geometric,
    0.6,
    AnchoredSnapshot,
    [("a", 1.0)],
  )
  match validate_weight_profile(bad_combo) {
    Err(e) => assert_eq(e.code, "INVALID_MODE_COMBINATION")
    Ok(_) => fail("expected ZScore + Geometric to be rejected")
  }

  // Reject Raw trust tier (OBL-06)
  let bad_tier = make_profile(
    AnchoredPercent,
    Arithmetic,
    0.6,
    Raw,
    [("a", 1.0)],
  )
  match validate_weight_profile(bad_tier) {
    Err(e) => assert_eq(e.code, "INVALID_TRUST_TIER")
    Ok(_) => fail("expected Raw min_trust_tier to be rejected")
  }

  // Reject min_coverage_ratio out of bounds or non-finite
  for bad_cov in [-0.01, 1.01] {
    let p = make_profile(
      AnchoredPercent,
      Arithmetic,
      bad_cov,
      AnchoredSnapshot,
      [("a", 1.0)],
    )
    match validate_weight_profile(p) {
      Err(e) => assert_eq(e.code, "INVALID_COVERAGE_RATIO")
      Ok(_) => fail("expected coverage \{bad_cov} to be rejected")
    }
  }
  for non_finite in [@double.not_a_number, @double.infinity, @double.neg_infinity] {
    let p_cov = make_profile(
      AnchoredPercent,
      Arithmetic,
      non_finite,
      AnchoredSnapshot,
      [("a", 1.0)],
    )
    match validate_weight_profile(p_cov) {
      Err(e) => assert_eq(e.code, "NON_FINITE_NUMBER")
      Ok(_) => fail("expected non-finite min_coverage_ratio to be rejected")
    }

    let p_w = make_profile(
      AnchoredPercent,
      Arithmetic,
      0.6,
      AnchoredSnapshot,
      [("a", non_finite)],
    )
    match validate_weight_profile(p_w) {
      Err(e) => assert_eq(e.code, "NON_FINITE_NUMBER")
      Ok(_) => fail("expected non-finite indicator weight to be rejected")
    }
  }

  // Reject negative weight
  let neg_w = make_profile(
    AnchoredPercent,
    Arithmetic,
    0.6,
    AnchoredSnapshot,
    [("a", 1.0), ("b", -0.25)],
  )
  match validate_weight_profile(neg_w) {
    Err(e) => assert_eq(e.code, "INVALID_WEIGHT")
    Ok(_) => fail("expected negative weight to be rejected")
  }
}

// ============================================================================
// 2. OBL-01 — Strict Bounds & Finite Arithmetic
// ============================================================================

///|
test "OBL-01 AnchoredPercent normalization stays strictly finite in [0.0, 100.0]" {
  let specs : Array[IndicatorSpec] = [
    make_scoring_spec(
      "lin_hi",
      QualityOfLife,
      HigherIsBetter,
      Linear,
      20.0,
      92.0,
      56.0,
      19.0,
    ),
    make_scoring_spec(
      "lin_lo",
      Ecology,
      LowerIsBetter,
      Linear,
      0.0,
      25.0,
      5.0,
      4.5,
    ),
    make_scoring_spec(
      "lin_band",
      Economy,
      TargetBand(1.0, 3.0),
      Linear,
      -2.0,
      20.0,
      3.5,
      4.0,
    ),
    make_scoring_spec(
      "log_hi",
      Economy,
      HigherIsBetter,
      Log10,
      1200.0,
      95000.0,
      24800.0,
      23100.0,
    ),
    make_scoring_spec(
      "log_lo",
      Ecology,
      LowerIsBetter,
      Log10,
      0.1,
      50.0,
      6.0,
      5.0,
    ),
    make_scoring_spec(
      "log_band",
      Economy,
      TargetBand(10.0, 100.0),
      Log10,
      1.0,
      1000.0,
      50.0,
      30.0,
    ),
  ]

  let probe_values : Array[Double] = [
    @double.neg_infinity,
    -1.0e12,
    -100.0,
    -2.0,
    -0.0,
    0.0,
    1.0e-9,
    0.1,
    1.0,
    2.0,
    3.0,
    10.0,
    20.0,
    50.0,
    92.0,
    100.0,
    1200.0,
    50000.0,
    95000.0,
    1.0e12,
    @double.infinity,
    @double.not_a_number,
  ]

  for spec in specs {
    for raw in probe_values {
      let score = normalize_indicator(spec, raw, AnchoredPercent)
      assert_true(score.is_finite())
      assert_true(score >= 0.0 && score <= 100.0)
    }
  }

  // Exact analytical checks
  let lin_hi = specs[0]
  assert_true(approx_eq(normalize_indicator(lin_hi, 20.0, AnchoredPercent), 0.0, 1.0e-12))
  assert_true(approx_eq(normalize_indicator(lin_hi, 56.0, AnchoredPercent), 50.0, 1.0e-12))
  assert_true(approx_eq(normalize_indicator(lin_hi, 92.0, AnchoredPercent), 100.0, 1.0e-12))
  assert_true(approx_eq(normalize_indicator(lin_hi, -999.0, AnchoredPercent), 0.0, 1.0e-12))
  assert_true(approx_eq(normalize_indicator(lin_hi, 999.0, AnchoredPercent), 100.0, 1.0e-12))

  let lin_lo = specs[1]
  assert_true(approx_eq(normalize_indicator(lin_lo, 0.0, AnchoredPercent), 100.0, 1.0e-12))
  assert_true(approx_eq(normalize_indicator(lin_lo, 12.5, AnchoredPercent), 50.0, 1.0e-12))
  assert_true(approx_eq(normalize_indicator(lin_lo, 25.0, AnchoredPercent), 0.0, 1.0e-12))

  let lin_band = specs[2]
  assert_true(approx_eq(normalize_indicator(lin_band, 1.0, AnchoredPercent), 100.0, 1.0e-12))
  assert_true(approx_eq(normalize_indicator(lin_band, 2.0, AnchoredPercent), 100.0, 1.0e-12))
  assert_true(approx_eq(normalize_indicator(lin_band, 3.0, AnchoredPercent), 100.0, 1.0e-12))
  assert_true(approx_eq(normalize_indicator(lin_band, -0.5, AnchoredPercent), 50.0, 1.0e-12))
  assert_true(approx_eq(normalize_indicator(lin_band, -2.0, AnchoredPercent), 0.0, 1.0e-12))
  assert_true(approx_eq(normalize_indicator(lin_band, 11.5, AnchoredPercent), 50.0, 1.0e-12))
  assert_true(approx_eq(normalize_indicator(lin_band, 20.0, AnchoredPercent), 0.0, 1.0e-12))

  // Log10 TargetBand midpoint check: 10^0.5 and 10^2.5 both yield 50.0
  let log_band = specs[5]
  assert_true(approx_eq(normalize_indicator(log_band, 3.1622776601683795, AnchoredPercent), 50.0, 1.0e-9))
  assert_true(approx_eq(normalize_indicator(log_band, 316.22776601683796, AnchoredPercent), 50.0, 1.0e-9))
  assert_true(approx_eq(normalize_indicator(log_band, 50.0, AnchoredPercent), 100.0, 1.0e-12))

  // TargetBand boundary edge: low <= anchor_min and high >= anchor_max
  let edge_band = make_scoring_spec(
    "edge_band",
    Economy,
    TargetBand(0.0, 100.0),
    Linear,
    0.0,
    100.0,
    50.0,
    10.0,
  )
  assert_true(approx_eq(normalize_indicator(edge_band, -5.0, AnchoredPercent), 0.0, 1.0e-12))
  assert_true(approx_eq(normalize_indicator(edge_band, 105.0, AnchoredPercent), 0.0, 1.0e-12))
  assert_true(approx_eq(normalize_indicator(edge_band, 50.0, AnchoredPercent), 100.0, 1.0e-12))

  // ZScore spot checks across all polarities
  assert_true(approx_eq(normalize_indicator(lin_hi, 75.0, ZScore), 1.0, 1.0e-12))
  assert_true(approx_eq(normalize_indicator(lin_lo, 9.5, ZScore), -1.0, 1.0e-12))
  assert_true(approx_eq(normalize_indicator(lin_lo, 0.5, ZScore), 1.0, 1.0e-12))
  assert_true(approx_eq(normalize_indicator(lin_band, 2.0, ZScore), 0.0, 1.0e-12))
  assert_true(approx_eq(normalize_indicator(lin_band, -3.0, ZScore), -1.0, 1.0e-12))
  assert_true(approx_eq(normalize_indicator(lin_band, 7.0, ZScore), -1.0, 1.0e-12))
}

///|
test "OBL-01 aggregators stay strictly within [0.0, 100.0] and Geometric is non-compensatory" {
  let edge_cases : Array[Array[(Double, Double)]] = [
    [(1.0, 0.0), (1.0, 0.0)],
    [(1.0, 100.0), (1.0, 100.0)],
    [(1.0, 0.0), (1.0, 100.0)],
    [(0.001, 100.0), (1000.0, 100.0)],
    [(1.0, 95.0), (1.0, 5.0)],
  ]
  for pairs in edge_cases {
    let arith = aggregate_scores(pairs, Arithmetic, AnchoredPercent)
    let geom = aggregate_scores(pairs, Geometric, AnchoredPercent)
    assert_true(arith.is_finite() && arith >= 0.0 && arith <= 100.0)
    assert_true(geom.is_finite() && geom >= 0.0 && geom <= 100.0)
  }

  // Non-compensatory property: (95, 5) equal weights -> Arith = 50.0, Geom = sqrt(475) ~= 21.79449
  let unbalanced : Array[(Double, Double)] = [(1.0, 95.0), (1.0, 5.0)]
  let arith = aggregate_scores(unbalanced, Arithmetic, AnchoredPercent)
  let geom = aggregate_scores(unbalanced, Geometric, AnchoredPercent)
  assert_true(approx_eq(arith, 50.0, 1.0e-12))
  assert_true(approx_eq(geom, 21.79449471770337, 1.0e-9))
  assert_true(geom < arith - 25.0)

  // Damped floor = 1.0: (100, 0) equal weights -> exp((ln(100) + ln(1)) / 2) = 10.0
  let floored : Array[(Double, Double)] = [(1.0, 100.0), (1.0, 0.0)]
  let geom_floor = aggregate_scores(floored, Geometric, AnchoredPercent)
  assert_true(approx_eq(geom_floor, 10.0, 1.0e-9))
}

// ============================================================================
// 3. OBL-02 — Bit-Identical Determinism
// ============================================================================

///|
test "OBL-02 permuted inputs produce bit-identical ScoreOutcomes and JSON" {
  let ind_a = make_scoring_spec(
    "ind_a",
    QualityOfLife,
    HigherIsBetter,
    Linear,
    0.0,
    100.0,
    50.0,
    15.0,
  )
  let ind_b = make_scoring_spec(
    "ind_b",
    Economy,
    HigherIsBetter,
    Log10,
    1000.0,
    100000.0,
    25000.0,
    20000.0,
  )
  let ind_c = make_scoring_spec(
    "ind_c",
    Ecology,
    LowerIsBetter,
    Linear,
    0.0,
    20.0,
    6.0,
    4.0,
  )

  let claim_deu_a_1 = make_scoring_claim(
    "DEU",
    "ind_a",
    82.0,
    2025,
    [
      { year: 2020, value: 75.0 },
      { year: 2022, value: 79.0 },
      { year: 2025, value: 82.0 },
    ],
    [valid_source_proof()],
  )
  let claim_deu_a_2 = make_scoring_claim(
    "DEU",
    "ind_a",
    82.0,
    2025,
    [
      { year: 2025, value: 82.0 },
      { year: 2020, value: 75.0 },
      { year: 2022, value: 79.0 },
    ],
    [valid_source_proof()],
  )
  let claim_deu_b = make_scoring_claim(
    "DEU",
    "ind_b",
    60000.0,
    2024,
    [{ year: 2021, value: 52000.0 }, { year: 2024, value: 60000.0 }],
    [valid_source_proof()],
  )
  let claim_deu_c = make_scoring_claim(
    "DEU",
    "ind_c",
    7.5,
    2023,
    [{ year: 2018, value: 9.2 }, { year: 2020, value: 8.1 }],
    [valid_source_proof()],
  )

  let claim_fra_a = make_scoring_claim(
    "FRA",
    "ind_a",
    78.0,
    2025,
    [],
    [valid_source_proof()],
  )
  let claim_fra_c = make_scoring_claim(
    "FRA",
    "ind_c",
    4.5,
    2025,
    [{ year: 2022, value: 5.0 }],
    [valid_source_proof()],
  )

  let snap1 : WorldSnapshot = {
    schema_version: "1.0.0",
    snapshot_id: "2026-12-06T00:00:00Z",
    reference_year: 2026,
    indicators: [ind_a, ind_b, ind_c],
    entities: [
      {
        id: "DEU",
        kind: Country,
        name: "Germany",
        region: "Europe",
        claims: [claim_deu_a_1, claim_deu_b, claim_deu_c],
      },
      {
        id: "FRA",
        kind: Country,
        name: "France",
        region: "Europe",
        claims: [claim_fra_a, claim_fra_c],
      },
    ],
  }
  let snap2 : WorldSnapshot = {
    schema_version: "1.0.0",
    snapshot_id: "2026-12-06T00:00:00Z",
    reference_year: 2026,
    indicators: [ind_c, ind_a, ind_b],
    entities: [
      {
        id: "FRA",
        kind: Country,
        name: "France",
        region: "Europe",
        claims: [claim_fra_c, claim_fra_a],
      },
      {
        id: "DEU",
        kind: Country,
        name: "Germany",
        region: "Europe",
        claims: [claim_deu_c, claim_deu_b, claim_deu_a_2],
      },
    ],
  }

  let p1 = make_profile(
    AnchoredPercent,
    Geometric,
    0.6,
    AnchoredSnapshot,
    [("ind_a", 0.3), ("ind_b", 0.5), ("ind_c", 0.2)],
  )
  let p2 = make_profile(
    AnchoredPercent,
    Geometric,
    0.6,
    AnchoredSnapshot,
    [("ind_c", 0.2), ("ind_a", 0.3), ("ind_b", 0.5)],
  )

  let out1 = score_all_entities(snap1, p1)
  let out2 = score_all_entities(snap2, p2)
  assert_eq(out1, out2)

  let json1 = match encode_score_outcomes(out1) {
    Ok(s) => s
    Err(e) => fail("encode out1 failed: \{e.code}")
  }
  let json2 = match encode_score_outcomes(out2) {
    Ok(s) => s
    Err(e) => fail("encode out2 failed: \{e.code}")
  }
  assert_eq(json1, json2)
}

// ============================================================================
// 4. OBL-03 — No Silent Imputation & InsufficientData Reasons
// ============================================================================

///|
test "OBL-03 missing claims are never imputed as 0.0 and coverage gate fires" {
  let ind_a = make_scoring_spec(
    "ind_a",
    QualityOfLife,
    HigherIsBetter,
    Linear,
    0.0,
    100.0,
    50.0,
    15.0,
  )
  let ind_b = make_scoring_spec(
    "ind_b",
    Economy,
    HigherIsBetter,
    Linear,
    0.0,
    100.0,
    50.0,
    15.0,
  )
  let ind_c = make_scoring_spec(
    "ind_c",
    Ecology,
    HigherIsBetter,
    Linear,
    0.0,
    100.0,
    50.0,
    15.0,
  )

  // Entity has ONLY ind_a = 80.0 (ind_b missing, ind_c present but 0-weight)
  let entity : EntityRecord = {
    id: "ISL",
    kind: Country,
    name: "Iceland",
    region: "Europe",
    claims: [
      make_scoring_claim("ISL", "ind_a", 80.0, 2025, [], [valid_source_proof()]),
      make_scoring_claim("ISL", "ind_c", 90.0, 2025, [], [valid_source_proof()]),
    ],
  }
  let snap : WorldSnapshot = {
    schema_version: "1.0.0",
    snapshot_id: "2026-12-06T00:00:00Z",
    reference_year: 2026,
    indicators: [ind_a, ind_b, ind_c],
    entities: [entity],
  }

  // Case 1: ind_a has 0.7 weight, ind_b has 0.3 weight (missing), min_coverage = 0.6 -> Computed!
  // Overall score MUST be 80.0 (renormalized), NOT 0.7 * 80.0 = 56.0!
  let p_pass = make_profile(
    AnchoredPercent,
    Arithmetic,
    0.6,
    AnchoredSnapshot,
    [("ind_a", 0.7), ("ind_b", 0.3), ("ind_c", 0.0)],
  )
  match score_entity(snap, entity, p_pass) {
    Computed(s) => {
      assert_true(approx_eq(s.overall_score, 80.0, 1.0e-12))
      assert_true(approx_eq(s.coverage_ratio, 0.7, 1.0e-12))
      // Economy (missing) and Ecology (0-weight) MUST NOT appear in domain_scores
      assert_eq(s.domain_scores.contains("QualityOfLife"), true)
      assert_eq(s.domain_scores.contains("Economy"), false)
      assert_eq(s.domain_scores.contains("Ecology"), false)

      // Breakdowns sorted by indicator_id: ind_a, ind_b, ind_c
      assert_eq(s.breakdowns.length(), 3)
      assert_eq(s.breakdowns[0].indicator_id, "ind_a")
      assert_true(approx_eq(s.breakdowns[0].effective_weight, 1.0, 1.0e-12))

      // ind_b is missing -> None fields, zero effective_weight, zero proofs
      let bd_b = s.breakdowns[1]
      assert_eq(bd_b.indicator_id, "ind_b")
      assert_eq(bd_b.raw_value, None)
      assert_eq(bd_b.observed_year, None)
      assert_eq(bd_b.normalized_score, None)
      assert_eq(bd_b.effective_weight, 0.0)
      assert_eq(bd_b.freshness_factor, 0.0)
      assert_eq(bd_b.delta_3y, None)
      assert_eq(bd_b.delta_5y, None)
      assert_eq(bd_b.trend, Unknown)
      assert_eq(bd_b.highest_trust_tier, None)
      assert_eq(bd_b.proofs.length(), 0)

      // ind_c has 0 weight -> effective_weight = 0.0
      assert_eq(s.breakdowns[2].indicator_id, "ind_c")
      assert_eq(s.breakdowns[2].effective_weight, 0.0)
    }
    InsufficientData(_, _) => fail("expected Computed outcome with 0.7 >= 0.6 coverage")
  }

  // Case 2: ind_a has 0.5 weight, ind_b has 0.5 weight (missing), min_coverage = 0.6 -> CoverageBelowThreshold
  let p_low_cov = make_profile(
    AnchoredPercent,
    Arithmetic,
    0.6,
    AnchoredSnapshot,
    [("ind_a", 0.5), ("ind_b", 0.5)],
  )
  match score_entity(snap, entity, p_low_cov) {
    InsufficientData(id, CoverageBelowThreshold(actual, required)) => {
      assert_eq(id, "ISL")
      assert_true(approx_eq(actual, 0.5, 1.0e-12))
      assert_true(approx_eq(required, 0.6, 1.0e-12))
    }
    _ => fail("expected CoverageBelowThreshold(0.5, 0.6)")
  }

  // Case 3: Only ind_b weighted (missing on ISL) -> NoValidClaims
  let p_no_claims = make_profile(
    AnchoredPercent,
    Arithmetic,
    0.0,
    AnchoredSnapshot,
    [("ind_b", 1.0)],
  )
  match score_entity(snap, entity, p_no_claims) {
    InsufficientData(id, NoValidClaims) => assert_eq(id, "ISL")
    _ => fail("expected NoValidClaims")
  }

  // Case 4: All weights zero -> AllWeightsZero
  let p_zero = make_profile(
    AnchoredPercent,
    Arithmetic,
    0.6,
    AnchoredSnapshot,
    [("ind_a", 0.0), ("ind_b", 0.0)],
  )
  match score_entity(snap, entity, p_zero) {
    InsufficientData(id, AllWeightsZero) => assert_eq(id, "ISL")
    _ => fail("expected AllWeightsZero")
  }
}

// ============================================================================
// 5. OBL-04 — Positive Weight Scale Invariance
// ============================================================================

///|
test "OBL-04 scaling all positive weights by k > 0 leaves scores invariant" {
  let ind_a = make_scoring_spec(
    "ind_a",
    QualityOfLife,
    HigherIsBetter,
    Linear,
    0.0,
    100.0,
    50.0,
    15.0,
  )
  let ind_b = make_scoring_spec(
    "ind_b",
    Economy,
    HigherIsBetter,
    Log10,
    1000.0,
    100000.0,
    25000.0,
    20000.0,
  )
  let ind_c = make_scoring_spec(
    "ind_c",
    Economy,
    TargetBand(1.0, 3.0),
    Linear,
    -2.0,
    20.0,
    3.5,
    4.0,
  )
  let ind_d = make_scoring_spec(
    "ind_d",
    Ecology,
    LowerIsBetter,
    Linear,
    0.0,
    25.0,
    5.0,
    4.5,
  )

  let entity : EntityRecord = {
    id: "DEU",
    kind: Country,
    name: "Germany",
    region: "Europe",
    claims: [
      make_scoring_claim(
        "DEU",
        "ind_a",
        84.0,
        2025,
        [{ year: 2022, value: 80.0 }],
        [valid_source_proof()],
      ),
      make_scoring_claim(
        "DEU",
        "ind_b",
        72000.0,
        2024,
        [{ year: 2021, value: 65000.0 }],
        [valid_source_proof()],
      ),
      make_scoring_claim(
        "DEU",
        "ind_c",
        2.4,
        2023,
        [{ year: 2020, value: 0.5 }],
        [valid_source_proof()],
      ),
      make_scoring_claim(
        "DEU",
        "ind_d",
        7.8,
        2022,
        [{ year: 2019, value: 8.5 }],
        [valid_source_proof()],
      ),
    ],
  }
  let snap : WorldSnapshot = {
    schema_version: "1.0.0",
    snapshot_id: "2026-12-06T00:00:00Z",
    reference_year: 2026,
    indicators: [ind_a, ind_b, ind_c, ind_d],
    entities: [entity],
  }

  let base_weights : Array[(String, Double)] = [
    ("ind_a", 0.25),
    ("ind_b", 0.35),
    ("ind_c", 0.15),
    ("ind_d", 0.25),
  ]
  let modes : Array[(NormalizationMode, AggregationMode)] = [
    (AnchoredPercent, Arithmetic),
    (AnchoredPercent, Geometric),
    (ZScore, Arithmetic),
  ]
  let scales : Array[Double] = [0.001, 0.5, 3.7, 1000.0]

  for mode_pair in modes {
    let (norm_mode, agg_mode) = mode_pair
    let base_profile = make_profile(
      norm_mode, agg_mode, 0.6, AnchoredSnapshot, base_weights,
    )
    let base_score = match score_entity(snap, entity, base_profile) {
      Computed(s) => s
      InsufficientData(_, _) => fail("expected base Computed score")
    }

    for k in scales {
      let scaled_weights : Array[(String, Double)] = []
      for pair in base_weights {
        let (id, w) = pair
        scaled_weights.push((id, w * k))
      }
      let scaled_profile = make_profile(
        norm_mode, agg_mode, 0.6, AnchoredSnapshot, scaled_weights,
      )
      let scaled_score = match score_entity(snap, entity, scaled_profile) {
        Computed(s) => s
        InsufficientData(_, _) => fail("expected scaled Computed score")
      }

      assert_true(
        approx_eq(base_score.overall_score, scaled_score.overall_score, 1.0e-9),
      )
      assert_true(
        approx_eq(
          base_score.coverage_ratio,
          scaled_score.coverage_ratio,
          1.0e-9,
        ),
      )
      assert_true(
        approx_eq(
          base_score.freshness_score,
          scaled_score.freshness_score,
          1.0e-9,
        ),
      )
      assert_eq(base_score.overall_trend, scaled_score.overall_trend)

      for domain_k in ["QualityOfLife", "Economy", "Ecology"] {
        match
          (
            base_score.domain_scores.get(domain_k),
            scaled_score.domain_scores.get(domain_k),
          ) {
          (Some(v1), Some(v2)) => assert_true(approx_eq(v1, v2, 1.0e-9))
          _ => fail("expected domain \{domain_k} in both scores")
        }
      }

      assert_eq(base_score.breakdowns.length(), scaled_score.breakdowns.length())
      for i in 0..<base_score.breakdowns.length() {
        assert_true(
          approx_eq(
            base_score.breakdowns[i].effective_weight,
            scaled_score.breakdowns[i].effective_weight,
            1.0e-9,
          ),
        )
      }
    }
  }
}

// ============================================================================
// 6. OBL-05 — Polarity Monotonicity
// ============================================================================

///|
test "OBL-05 polarity monotonicity across HigherIsBetter and LowerIsBetter" {
  let fixed_spec = make_scoring_spec(
    "fixed",
    QualityOfLife,
    HigherIsBetter,
    Linear,
    0.0,
    100.0,
    50.0,
    15.0,
  )
  let varied_specs : Array[(IndicatorSpec, Bool)] = [
    (
      make_scoring_spec(
        "var_lin_hi",
        Economy,
        HigherIsBetter,
        Linear,
        10.0,
        90.0,
        50.0,
        15.0,
      ),
      true,
    ),
    (
      make_scoring_spec(
        "var_log_hi",
        Economy,
        HigherIsBetter,
        Log10,
        100.0,
        100000.0,
        10000.0,
        15000.0,
      ),
      true,
    ),
    (
      make_scoring_spec(
        "var_lin_lo",
        Ecology,
        LowerIsBetter,
        Linear,
        0.0,
        50.0,
        10.0,
        8.0,
      ),
      false,
    ),
    (
      make_scoring_spec(
        "var_log_lo",
        Ecology,
        LowerIsBetter,
        Log10,
        0.5,
        100.0,
        10.0,
        12.0,
      ),
      false,
    ),
  ]

  let grid : Array[Double] = [
    -100.0, 0.0, 0.25, 0.5, 5.0, 10.0, 25.0, 50.0, 75.0, 90.0, 100.0, 500.0,
    5000.0, 50000.0, 200000.0,
  ]
  let modes : Array[(NormalizationMode, AggregationMode)] = [
    (AnchoredPercent, Arithmetic),
    (AnchoredPercent, Geometric),
    (ZScore, Arithmetic),
  ]

  for spec_pair in varied_specs {
    let (var_spec, higher_is_better) = spec_pair
    for mode_pair in modes {
      let (norm_mode, agg_mode) = mode_pair
      let profile = make_profile(
        norm_mode,
        agg_mode,
        0.5,
        AnchoredSnapshot,
        [("fixed", 0.4), (var_spec.id, 0.6)],
      )

      let mut prev_score : Double? = None
      for raw in grid {
        let entity : EntityRecord = {
          id: "TST",
          kind: Country,
          name: "Testland",
          region: "Global",
          claims: [
            make_scoring_claim(
              "TST",
              "fixed",
              65.0,
              2025,
              [],
              [valid_source_proof()],
            ),
            make_scoring_claim(
              "TST",
              var_spec.id,
              raw,
              2025,
              [],
              [valid_source_proof()],
            ),
          ],
        }
        let snap : WorldSnapshot = {
          schema_version: "1.0.0",
          snapshot_id: "2026-12-06T00:00:00Z",
          reference_year: 2026,
          indicators: [fixed_spec, var_spec],
          entities: [entity],
        }
        let current = match score_entity(snap, entity, profile) {
          Computed(s) => s.overall_score
          InsufficientData(_, _) => fail("expected Computed score in monotonicity sweep")
        }
        match prev_score {
          Some(prev) =>
            if higher_is_better {
              assert_true(current + 1.0e-12 >= prev)
            } else {
              assert_true(current <= prev + 1.0e-12)
            }
          None => ()
        }
        prev_score = Some(current)
      }
    }
  }
}

// ============================================================================
// 7. OBL-06 — Provenance & Trust-Tier Gate in Scoring
// ============================================================================

///|
test "OBL-06 Raw, empty, mismatched, and under-tiered claims are excluded from scores" {
  let ind_1 = make_scoring_spec(
    "ind_1",
    QualityOfLife,
    HigherIsBetter,
    Linear,
    0.0,
    100.0,
    50.0,
    15.0,
  )
  let ind_2 = make_scoring_spec(
    "ind_2",
    Economy,
    HigherIsBetter,
    Linear,
    0.0,
    100.0,
    50.0,
    15.0,
  )
  let ind_3 = make_scoring_spec(
    "ind_3",
    Ecology,
    HigherIsBetter,
    Linear,
    0.0,
    100.0,
    50.0,
    15.0,
  )
  let ind_4 = make_scoring_spec(
    "ind_4",
    RuleOfLawAndMedia,
    HigherIsBetter,
    Linear,
    0.0,
    100.0,
    50.0,
    15.0,
  )

  let raw_proof : VerificationRef = {
    tier: Raw,
    payload: valid_source_proof().payload,
  }
  let mismatch_proof : VerificationRef = {
    tier: SignedMultiSource,
    payload: valid_source_proof().payload,
  }

  let entity : EntityRecord = {
    id: "CHK",
    kind: Country,
    name: "Checkland",
    region: "Global",
    claims: [
      make_scoring_claim("CHK", "ind_1", 90.0, 2025, [], [valid_source_proof()]),
      make_scoring_claim("CHK", "ind_2", 10.0, 2025, [], [raw_proof]),
      make_scoring_claim("CHK", "ind_3", 10.0, 2025, [], []),
      make_scoring_claim("CHK", "ind_4", 10.0, 2025, [], [mismatch_proof]),
    ],
  }
  let snap : WorldSnapshot = {
    schema_version: "1.0.0",
    snapshot_id: "2026-12-06T00:00:00Z",
    reference_year: 2026,
    indicators: [ind_1, ind_2, ind_3, ind_4],
    entities: [entity],
  }

  // Only ind_1 is valid (weight 0.25 out of 1.0) -> coverage 0.25 < 0.60 -> InsufficientData
  // Even if caller passes min_trust_tier: Raw directly without validate_weight_profile!
  let p_raw = make_profile(
    AnchoredPercent,
    Arithmetic,
    0.6,
    Raw,
    [("ind_1", 0.25), ("ind_2", 0.25), ("ind_3", 0.25), ("ind_4", 0.25)],
  )
  match score_entity(snap, entity, p_raw) {
    InsufficientData(id, CoverageBelowThreshold(actual, required)) => {
      assert_eq(id, "CHK")
      assert_true(approx_eq(actual, 0.25, 1.0e-12))
      assert_true(approx_eq(required, 0.6, 1.0e-12))
    }
    _ => fail("expected CoverageBelowThreshold when Raw/empty/mismatched excluded")
  }

  // Raising min_trust_tier to SignedMultiSource excludes ind_1 (Tier 1) -> NoValidClaims
  let p_t2 = make_profile(
    AnchoredPercent,
    Arithmetic,
    0.2,
    SignedMultiSource,
    [("ind_1", 0.5), ("ind_2", 0.5)],
  )
  match score_entity(snap, entity, p_t2) {
    InsufficientData(id, NoValidClaims) => assert_eq(id, "CHK")
    _ => fail("expected NoValidClaims when no claim meets SignedMultiSource")
  }

  // Upgrading ind_1 with SignedMultiSource + ZkAttested allows scoring at ZkAttested
  let entity_zk : EntityRecord = {
    ..entity,
    claims: [
      make_scoring_claim(
        "CHK",
        "ind_1",
        90.0,
        2025,
        [],
        [valid_source_proof(), valid_sig_proof(), valid_zk_proof()],
      ),
    ],
  }
  let p_zk = make_profile(
    AnchoredPercent,
    Arithmetic,
    0.6,
    ZkAttested,
    [("ind_1", 1.0)],
  )
  match score_entity(snap, entity_zk, p_zk) {
    Computed(s) => {
      assert_true(approx_eq(s.overall_score, 90.0, 1.0e-12))
      assert_eq(s.breakdowns[0].highest_trust_tier, Some(ZkAttested))
    }
    InsufficientData(_, _) => fail("expected ZkAttested claim to pass ZkAttested gate")
  }
}

// ============================================================================
// 8. Freshness Curve & Polarity-Aware Trends
// ============================================================================

///|
test "compute_freshness_factor follows exact age decay curve" {
  assert_true(approx_eq(compute_freshness_factor(2026, 2027), 1.0, 1.0e-12))
  assert_true(approx_eq(compute_freshness_factor(2026, 2026), 1.0, 1.0e-12))
  assert_true(approx_eq(compute_freshness_factor(2026, 2025), 1.0, 1.0e-12))
  assert_true(approx_eq(compute_freshness_factor(2026, 2024), 1.0, 1.0e-12))
  assert_true(approx_eq(compute_freshness_factor(2026, 2023), 0.8, 1.0e-12))
  assert_true(approx_eq(compute_freshness_factor(2026, 2022), 0.6, 1.0e-12))
  assert_true(approx_eq(compute_freshness_factor(2026, 2021), 0.4, 1.0e-12))
  assert_true(approx_eq(compute_freshness_factor(2026, 2020), 0.2, 1.0e-12))
  assert_true(approx_eq(compute_freshness_factor(2026, 2015), 0.2, 1.0e-12))
}

///|
test "compute_claim_trend handles exact/fallback baselines and polarity-aware directions" {
  let hi_spec = make_scoring_spec(
    "hi",
    QualityOfLife,
    HigherIsBetter,
    Linear,
    0.0,
    100.0,
    50.0,
    15.0,
  )
  let lo_spec = make_scoring_spec(
    "lo",
    Ecology,
    LowerIsBetter,
    Linear,
    0.0,
    100.0,
    50.0,
    15.0,
  )

  // HigherIsBetter rising by +5.0 over 3y -> Improving
  let c_hi_up = make_scoring_claim(
    "DEU",
    "hi",
    80.0,
    2025,
    [
      { year: 2020, value: 70.0 },
      { year: 2022, value: 75.0 },
      { year: 2025, value: 80.0 },
    ],
    [valid_source_proof()],
  )
  let (d3, d5, dir, nd) = compute_claim_trend(hi_spec, c_hi_up)
  assert_eq(d3, Some(5.0))
  assert_eq(d5, Some(10.0))
  assert_eq(dir, Improving)
  assert_eq(nd, Some(5.0))

  // LowerIsBetter falling by -6.0 over 3y (e.g. CO2 dropping) -> Improving!
  let c_lo_down = make_scoring_claim(
    "DEU",
    "lo",
    20.0,
    2025,
    [{ year: 2022, value: 26.0 }, { year: 2020, value: 30.0 }],
    [valid_source_proof()],
  )
  let (lo_d3, lo_d5, lo_dir, lo_nd) = compute_claim_trend(lo_spec, c_lo_down)
  assert_eq(lo_d3, Some(-6.0))
  assert_eq(lo_d5, Some(-10.0))
  assert_eq(lo_dir, Improving)
  assert_eq(lo_nd, Some(6.0))

  // LowerIsBetter rising by +4.0 over 3y -> Declining!
  let c_lo_up = make_scoring_claim(
    "DEU",
    "lo",
    30.0,
    2025,
    [{ year: 2022, value: 26.0 }],
    [valid_source_proof()],
  )
  let (_, _, lo_up_dir, _) = compute_claim_trend(lo_spec, c_lo_up)
  assert_eq(lo_up_dir, Declining)

  // Small change within [-1.0, +1.0] -> Stable
  let c_stable = make_scoring_claim(
    "DEU",
    "hi",
    50.5,
    2025,
    [{ year: 2022, value: 50.0 }],
    [valid_source_proof()],
  )
  let (_, _, stable_dir, _) = compute_claim_trend(hi_spec, c_stable)
  assert_eq(stable_dir, Stable)

  // Missing 3y baseline, fallback to 5y baseline within [target - 1, target + 1] (2019 for target 2020)
  let c_5y_fallback = make_scoring_claim(
    "DEU",
    "hi",
    60.0,
    2025,
    [{ year: 2019, value: 70.0 }],
    [valid_source_proof()],
  )
  let (fb_d3, fb_d5, fb_dir, fb_nd) = compute_claim_trend(hi_spec, c_5y_fallback)
  assert_eq(fb_d3, None)
  assert_eq(fb_d5, Some(-10.0))
  assert_eq(fb_dir, Declining)
  assert_eq(fb_nd, Some(-10.0))

  // No usable baseline (only same year and too-old year 2010) -> Unknown
  let c_unknown = make_scoring_claim(
    "DEU",
    "hi",
    60.0,
    2025,
    [{ year: 2010, value: 40.0 }, { year: 2025, value: 60.0 }],
    [valid_source_proof()],
  )
  let (u_d3, u_d5, u_dir, u_nd) = compute_claim_trend(hi_spec, c_unknown)
  assert_eq(u_d3, None)
  assert_eq(u_d5, None)
  assert_eq(u_dir, Unknown)
  assert_eq(u_nd, None)
}
