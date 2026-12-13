// Biruni — Deterministic Property-Based Hardening Suite for OBL-01 through OBL-06 (WP-1.4a)
// Complements the formal integer/basis-point contracts in `core/src/proofs/` by exercising
// full IEEE-754 `Double` normalization (`Linear`, `Log10`, `TargetBand`), `Arithmetic` /
// `Geometric` / `ZScore` aggregation, permutations, scale invariance, and trust-tier gates.

///|
let prop_valid_sha : String = "a6b611dd647e449720e2be7b7950c9abefb7978ecb6698afda0856fb1a06a5ee"

///|
fn prop_proof(tier : @core.TrustTier) -> @core.VerificationRef {
  match tier {
    @core.TrustTier::Raw | @core.TrustTier::AnchoredSnapshot =>
      {
        tier,
        payload: @core.VerificationPayload::SourceUrlHash({
          source_url: "https://example.org/primary-source",
          fetched_at_utc: "2026-12-06T00:00:00Z",
          payload_sha256: prop_valid_sha,
        }),
      }
    @core.TrustTier::SignedMultiSource =>
      {
        tier,
        payload: @core.VerificationPayload::CryptographicSignature({
          attester_id: "attester-01",
          algorithm: "ed25519",
          signature_hex: prop_valid_sha,
          signed_at_utc: "2026-12-06T00:00:00Z",
        }),
      }
    @core.TrustTier::ZkAttested =>
      {
        tier,
        payload: @core.VerificationPayload::MidnightZk({
          network: "midnight-testnet",
          contract_id: "biruni-v1",
          tx_ref: prop_valid_sha,
          nullifier_hash: prop_valid_sha,
          verified_rule_id: "rule-01",
        }),
      }
  }
}

///|
fn prop_spec(
  id : String,
  domain : @core.Domain,
  polarity : @core.Polarity,
  transform : @core.ScaleTransform,
  anchor_min : Double,
  anchor_max : Double,
) -> @core.IndicatorSpec {
  {
    id,
    domain,
    label: id,
    unit: "u",
    unit_scope: @core.UnitScope::Index,
    polarity,
    transform,
    reliability: @core.MethodReliability::High,
    anchor_min,
    anchor_max,
    reference_mean: (anchor_min + anchor_max) / 2.0,
    reference_stddev: (anchor_max - anchor_min) / 4.0,
    publisher: "Primary Publisher",
    license: "CC-BY-4.0",
    methodology_url: "https://example.org/methodology",
  }
}

///|
fn prop_claim(
  entity_id : String,
  indicator_id : String,
  value : Double,
  year : Int,
  tier : @core.TrustTier,
) -> @core.Claim {
  {
    claim_id: "\{entity_id}:\{indicator_id}:\{year}",
    indicator_id,
    value,
    observed_year: year,
    history: [
      { year: year - 5, value: value * 0.9 },
      { year: year - 3, value: value * 0.95 },
      { year, value },
    ],
    proofs: [prop_proof(tier)],
  }
}

///|
fn prop_near(a : Double, b : Double, eps : Double) -> Bool {
  (a - b).abs() <= eps
}

///|
test "WP-1.4a OBL-01 property sweep: finite [0.0, 100.0] bounds across extreme values and all modes" {
  let specs : Array[@core.IndicatorSpec] = [
    prop_spec(
      "lin_hi",
      @core.Domain::QualityOfLife,
      @core.Polarity::HigherIsBetter,
      @core.ScaleTransform::Linear,
      10.0,
      90.0,
    ),
    prop_spec(
      "log_hi",
      @core.Domain::Economy,
      @core.Polarity::HigherIsBetter,
      @core.ScaleTransform::Log10,
      100.0,
      100000.0,
    ),
    prop_spec(
      "log_lo",
      @core.Domain::Ecology,
      @core.Polarity::LowerIsBetter,
      @core.ScaleTransform::Log10,
      0.1,
      25.0,
    ),
    prop_spec(
      "band",
      @core.Domain::RuleOfLawAndMedia,
      @core.Polarity::TargetBand(1.0, 3.0),
      @core.ScaleTransform::Linear,
      -2.0,
      20.0,
    ),
  ]

  let samples : Array[Double] = [
    -1.0e12,
    -100.0,
    -0.0,
    0.0,
    0.0001,
    1.0,
    2.0,
    3.0,
    10.0,
    50.0,
    90.0,
    50000.0,
    1.0e12,
    @double.not_a_number,
    @double.infinity,
    @double.neg_infinity,
  ]

  for spec in specs {
    for x in samples {
      let s = @core.normalize_indicator(
        spec,
        x,
        @core.NormalizationMode::AnchoredPercent,
      )
      assert_true(s.is_finite())
      assert_true(s >= 0.0 && s <= 100.0)
    }
  }

  // Sweep Arithmetic and Geometric aggregation bounds over extreme score pairs
  let agg_modes : Array[@core.AggregationMode] = [
    @core.AggregationMode::Arithmetic,
    @core.AggregationMode::Geometric,
  ]
  for mode in agg_modes {
    for i = 0; i <= 10; i = i + 1 {
      let s1 = i.to_double() * 10.0
      let s2 = (10 - i).to_double() * 10.0
      let w1 = (i + 1).to_double() * 0.37
      let w2 = (11 - i).to_double() * 1.13
      let out = @core.aggregate_scores(
        [(w1, s1), (w2, s2)],
        mode,
        @core.NormalizationMode::AnchoredPercent,
      )
      assert_true(out.is_finite())
      assert_true(out >= 0.0 && out <= 100.0)
    }
  }
}

///|
test "WP-1.4a OBL-02 property sweep: bit-identical determinism across permutations and map fast-path" {
  let s_a = prop_spec(
    "ind_a",
    @core.Domain::QualityOfLife,
    @core.Polarity::HigherIsBetter,
    @core.ScaleTransform::Linear,
    0.0,
    100.0,
  )
  let s_b = prop_spec(
    "ind_b",
    @core.Domain::Economy,
    @core.Polarity::HigherIsBetter,
    @core.ScaleTransform::Log10,
    100.0,
    100000.0,
  )
  let s_c = prop_spec(
    "ind_c",
    @core.Domain::Ecology,
    @core.Polarity::LowerIsBetter,
    @core.ScaleTransform::Linear,
    0.0,
    50.0,
  )

  let c_a = prop_claim("DEU", "ind_a", 78.5, 2025, @core.TrustTier::AnchoredSnapshot)
  let c_b = prop_claim("DEU", "ind_b", 48200.0, 2025, @core.TrustTier::AnchoredSnapshot)
  let c_c = prop_claim("DEU", "ind_c", 9.4, 2025, @core.TrustTier::AnchoredSnapshot)

  let e1 : @core.EntityRecord = {
    id: "DEU",
    kind: @core.EntityKind::Country,
    name: "Germany",
    region: "Europe",
    claims: [c_a, c_b, c_c],
  }
  let e1_rev : @core.EntityRecord = {
    id: "DEU",
    kind: @core.EntityKind::Country,
    name: "Germany",
    region: "Europe",
    claims: [c_c, c_b, c_a],
  }
  let e2 : @core.EntityRecord = {
    id: "ARG",
    kind: @core.EntityKind::Country,
    name: "Argentina",
    region: "Americas",
    claims: [
      prop_claim("ARG", "ind_a", 62.0, 2024, @core.TrustTier::AnchoredSnapshot),
      prop_claim("ARG", "ind_c", 14.0, 2024, @core.TrustTier::AnchoredSnapshot),
    ],
  }

  let profile : @core.WeightProfile = {
    profile_id: "perm_check",
    normalization: @core.NormalizationMode::AnchoredPercent,
    aggregation: @core.AggregationMode::Geometric,
    min_coverage_ratio: 0.6,
    min_trust_tier: @core.TrustTier::AnchoredSnapshot,
    indicator_weights: Map([("ind_c", 2.0), ("ind_a", 1.5), ("ind_b", 2.5)]),
  }

  let snap_orders : Array[@core.WorldSnapshot] = [
    {
      schema_version: "1.0.0",
      snapshot_id: "2026-12-06T00:00:00Z",
      reference_year: 2026,
      indicators: [s_a, s_b, s_c],
      entities: [e1, e2],
    },
    {
      schema_version: "1.0.0",
      snapshot_id: "2026-12-06T00:00:00Z",
      reference_year: 2026,
      indicators: [s_c, s_a, s_b],
      entities: [e2, e1_rev],
    },
    {
      schema_version: "1.0.0",
      snapshot_id: "2026-12-06T00:00:00Z",
      reference_year: 2026,
      indicators: [s_b, s_c, s_a],
      entities: [e1_rev, e2],
    },
  ]

  let baseline_outcomes = @core.score_all_entities(snap_orders[0], profile)
  let baseline_json = match @core.encode_score_outcomes(baseline_outcomes) {
    Ok(s) => s
    Err(e) => fail("encode baseline failed: \{e.code}")
  }
  let baseline_map_json = match
    @core.encode_score_outcomes(
      @core.score_all_entities_for_map(snap_orders[0], profile),
    ) {
    Ok(s) => s
    Err(e) => fail("encode map baseline failed: \{e.code}")
  }

  for i = 0; i < snap_orders.length(); i = i + 1 {
    let full_outcomes = @core.score_all_entities(snap_orders[i], profile)
    let encoded = match @core.encode_score_outcomes(full_outcomes) {
      Ok(s) => s
      Err(e) => fail("encode perm[\{i}] failed: \{e.code}")
    }
    assert_eq(encoded, baseline_json)

    let map_outcomes = @core.score_all_entities_for_map(snap_orders[i], profile)
    let map_encoded = match @core.encode_score_outcomes(map_outcomes) {
      Ok(s) => s
      Err(e) => fail("encode map perm[\{i}] failed: \{e.code}")
    }
    assert_eq(map_encoded, baseline_map_json)
    assert_eq(map_outcomes.length(), full_outcomes.length())
    for j = 0; j < full_outcomes.length(); j = j + 1 {
      match (full_outcomes[j], map_outcomes[j]) {
        (@core.ScoreOutcome::Computed(fs), @core.ScoreOutcome::Computed(ms)) => {
          assert_eq(ms.entity_id, fs.entity_id)
          assert_eq(ms.overall_score, fs.overall_score)
          assert_eq(ms.domain_scores, fs.domain_scores)
          assert_eq(ms.coverage_ratio, fs.coverage_ratio)
          assert_eq(ms.freshness_score, fs.freshness_score)
          assert_eq(ms.overall_trend, fs.overall_trend)
          assert_eq(ms.breakdowns.length(), 0)
        }
        (
          @core.ScoreOutcome::InsufficientData(fe, fr),
          @core.ScoreOutcome::InsufficientData(me, mr),
        ) => {
          assert_eq(me, fe)
          assert_eq(mr, fr)
        }
        _ => fail("full vs map variant mismatch at perm[\{i}][\{j}]")
      }
    }
  }
}

///|
test "WP-1.4a OBL-03 & OBL-04 property sweep: coverage exclusion & positive weight scale invariance" {
  let specs : Array[@core.IndicatorSpec] = [
    prop_spec(
      "i1",
      @core.Domain::QualityOfLife,
      @core.Polarity::HigherIsBetter,
      @core.ScaleTransform::Linear,
      0.0,
      100.0,
    ),
    prop_spec(
      "i2",
      @core.Domain::Economy,
      @core.Polarity::HigherIsBetter,
      @core.ScaleTransform::Log10,
      500.0,
      80000.0,
    ),
    prop_spec(
      "i3",
      @core.Domain::Ecology,
      @core.Polarity::LowerIsBetter,
      @core.ScaleTransform::Linear,
      0.0,
      30.0,
    ),
  ]

  // Entity missing i3 -> covered weight is (1.5 + 2.5) / (1.5 + 2.5 + 2.0) = 4/6 = 0.6667
  let partial_entity : @core.EntityRecord = {
    id: "PRT",
    kind: @core.EntityKind::Country,
    name: "Partial",
    region: "Test",
    claims: [
      prop_claim("PRT", "i1", 72.0, 2025, @core.TrustTier::AnchoredSnapshot),
      prop_claim("PRT", "i2", 24000.0, 2025, @core.TrustTier::AnchoredSnapshot),
    ],
  }
  let snap : @core.WorldSnapshot = {
    schema_version: "1.0.0",
    snapshot_id: "2026-12-06T00:00:00Z",
    reference_year: 2026,
    indicators: specs,
    entities: [partial_entity],
  }

  // OBL-03: threshold 0.70 must reject 0.6667 coverage without imputing i3 = 0
  let strict_profile : @core.WeightProfile = {
    profile_id: "strict_cov",
    normalization: @core.NormalizationMode::AnchoredPercent,
    aggregation: @core.AggregationMode::Arithmetic,
    min_coverage_ratio: 0.7,
    min_trust_tier: @core.TrustTier::AnchoredSnapshot,
    indicator_weights: Map([("i1", 1.5), ("i2", 2.5), ("i3", 2.0)]),
  }
  match @core.score_entity(snap, partial_entity, strict_profile) {
    @core.ScoreOutcome::InsufficientData(
      eid,
      @core.InsufficientReason::CoverageBelowThreshold(actual, req),
    ) => {
      assert_eq(eid, "PRT")
      assert_true(actual < req)
      assert_true(prop_near(actual, 4.0 / 6.0, 1.0e-12))
    }
    _ => fail("expected CoverageBelowThreshold for partial entity")
  }

  // OBL-04: positive scaling constants k across Arithmetic, Geometric, and ZScore
  let scales : Array[Double] = [0.001, 0.125, 0.5, 3.7, 42.0, 1000.0]
  let combos : Array[(@core.NormalizationMode, @core.AggregationMode)] = [
    (@core.NormalizationMode::AnchoredPercent, @core.AggregationMode::Arithmetic),
    (@core.NormalizationMode::AnchoredPercent, @core.AggregationMode::Geometric),
    (@core.NormalizationMode::ZScore, @core.AggregationMode::Arithmetic),
  ]

  for combo in combos {
    let (norm, agg) = combo
    let base_profile : @core.WeightProfile = {
      profile_id: "scale_base",
      normalization: norm,
      aggregation: agg,
      min_coverage_ratio: 0.6,
      min_trust_tier: @core.TrustTier::AnchoredSnapshot,
      indicator_weights: Map([("i1", 1.5), ("i2", 2.5), ("i3", 2.0)]),
    }
    let base_score = match @core.score_entity(snap, partial_entity, base_profile) {
      @core.ScoreOutcome::Computed(s) => s
      _ => fail("expected Computed base outcome")
    }
    for k in scales {
      let scaled_profile : @core.WeightProfile = {
        ..base_profile,
        indicator_weights: Map([
          ("i1", 1.5 * k),
          ("i2", 2.5 * k),
          ("i3", 2.0 * k),
        ]),
      }
      match @core.score_entity(snap, partial_entity, scaled_profile) {
        @core.ScoreOutcome::Computed(sc) => {
          assert_true(prop_near(sc.overall_score, base_score.overall_score, 1.0e-9))
          assert_true(prop_near(sc.coverage_ratio, base_score.coverage_ratio, 1.0e-12))
          assert_true(prop_near(sc.freshness_score, base_score.freshness_score, 1.0e-12))
          assert_eq(sc.domain_scores.length(), base_score.domain_scores.length())
          for dom_key, base_dom_val in base_score.domain_scores {
            match sc.domain_scores.get(dom_key) {
              Some(scaled_dom_val) =>
                assert_true(prop_near(scaled_dom_val, base_dom_val, 1.0e-9))
              None => fail("missing domain score \{dom_key} for k=\{k}")
            }
          }
        }
        _ => fail("expected Computed scaled outcome for k=\{k}")
      }
    }
  }
}

///|
test "WP-1.4a OBL-05 property sweep: polarity monotonicity across Linear/Log10 and Arithmetic/Geometric" {
  let hi_lin = prop_spec(
    "hi_lin",
    @core.Domain::QualityOfLife,
    @core.Polarity::HigherIsBetter,
    @core.ScaleTransform::Linear,
    10.0,
    90.0,
  )
  let hi_log = prop_spec(
    "hi_log",
    @core.Domain::Economy,
    @core.Polarity::HigherIsBetter,
    @core.ScaleTransform::Log10,
    500.0,
    100000.0,
  )
  let lo_lin = prop_spec(
    "lo_lin",
    @core.Domain::Ecology,
    @core.Polarity::LowerIsBetter,
    @core.ScaleTransform::Linear,
    0.0,
    40.0,
  )
  let lo_log = prop_spec(
    "lo_log",
    @core.Domain::Ecology,
    @core.Polarity::LowerIsBetter,
    @core.ScaleTransform::Log10,
    0.2,
    25.0,
  )

  let fixed_claim = prop_claim(
    "MON",
    "hi_lin",
    55.0,
    2025,
    @core.TrustTier::AnchoredSnapshot,
  )
  let aggs : Array[@core.AggregationMode] = [
    @core.AggregationMode::Arithmetic,
    @core.AggregationMode::Geometric,
  ]

  for agg in aggs {
    let snap_hi : @core.WorldSnapshot = {
      schema_version: "1.0.0",
      snapshot_id: "2026-12-06T00:00:00Z",
      reference_year: 2026,
      indicators: [hi_lin, hi_log],
      entities: [],
    }
    let prof_hi : @core.WeightProfile = {
      profile_id: "mon_hi",
      normalization: @core.NormalizationMode::AnchoredPercent,
      aggregation: agg,
      min_coverage_ratio: 0.5,
      min_trust_tier: @core.TrustTier::AnchoredSnapshot,
      indicator_weights: Map([("hi_lin", 1.0), ("hi_log", 2.0)]),
    }
    let mut prev_hi = -1.0
    for step = 0; step <= 25; step = step + 1 {
      let val = 200.0 + step.to_double() * 4500.0
      let ent : @core.EntityRecord = {
        id: "MON",
        kind: @core.EntityKind::Country,
        name: "Mono",
        region: "Test",
        claims: [
          fixed_claim,
          prop_claim("MON", "hi_log", val, 2025, @core.TrustTier::AnchoredSnapshot),
        ],
      }
      match @core.score_entity(snap_hi, ent, prof_hi) {
        @core.ScoreOutcome::Computed(sc) => {
          assert_true(sc.overall_score + 1.0e-12 >= prev_hi)
          prev_hi = sc.overall_score
        }
        _ => fail("expected Computed outcome in HigherIsBetter sweep")
      }
    }

    let snap_lo : @core.WorldSnapshot = {
      schema_version: "1.0.0",
      snapshot_id: "2026-12-06T00:00:00Z",
      reference_year: 2026,
      indicators: [hi_lin, lo_lin, lo_log],
      entities: [],
    }
    let prof_lo : @core.WeightProfile = {
      profile_id: "mon_lo",
      normalization: @core.NormalizationMode::AnchoredPercent,
      aggregation: agg,
      min_coverage_ratio: 0.5,
      min_trust_tier: @core.TrustTier::AnchoredSnapshot,
      indicator_weights: Map([("hi_lin", 1.0), ("lo_lin", 1.5), ("lo_log", 1.5)]),
    }
    let mut prev_lo = 101.0
    for step = 0; step <= 25; step = step + 1 {
      let v_lin = step.to_double() * 2.0
      let v_log = 0.1 + step.to_double() * 1.2
      let ent : @core.EntityRecord = {
        id: "MON",
        kind: @core.EntityKind::Country,
        name: "Mono",
        region: "Test",
        claims: [
          fixed_claim,
          prop_claim("MON", "lo_lin", v_lin, 2025, @core.TrustTier::AnchoredSnapshot),
          prop_claim("MON", "lo_log", v_log, 2025, @core.TrustTier::AnchoredSnapshot),
        ],
      }
      match @core.score_entity(snap_lo, ent, prof_lo) {
        @core.ScoreOutcome::Computed(sc) => {
          assert_true(sc.overall_score <= prev_lo + 1.0e-12)
          prev_lo = sc.overall_score
        }
        _ => fail("expected Computed outcome in LowerIsBetter sweep")
      }
    }
  }
}

///|
test "WP-1.4a OBL-06 property sweep: trust-tier matrix and anchor/stddev rejection" {
  let claim_raw = prop_claim("T", "i1", 50.0, 2025, @core.TrustTier::Raw)
  let claim_empty : @core.Claim = { ..claim_raw, proofs: [] }
  let claim_t1 = prop_claim(
    "T",
    "i1",
    50.0,
    2025,
    @core.TrustTier::AnchoredSnapshot,
  )
  let claim_t2 = prop_claim(
    "T",
    "i1",
    50.0,
    2025,
    @core.TrustTier::SignedMultiSource,
  )
  let claim_t3 = prop_claim("T", "i1", 50.0, 2025, @core.TrustTier::ZkAttested)

  let all_claims = [claim_raw, claim_empty, claim_t1, claim_t2, claim_t3]

  // Even when min_trust_tier is Raw, OBL-06 must NEVER admit Raw or empty proofs
  assert_eq(
    @core.filter_eligible_claims(all_claims, @core.TrustTier::Raw).length(),
    3,
  )
  assert_eq(
    @core.filter_eligible_claims(
      all_claims,
      @core.TrustTier::AnchoredSnapshot,
    ).length(),
    3,
  )
  assert_eq(
    @core.filter_eligible_claims(
      all_claims,
      @core.TrustTier::SignedMultiSource,
    ).length(),
    2,
  )
  assert_eq(
    @core.filter_eligible_claims(all_claims, @core.TrustTier::ZkAttested).length(),
    1,
  )

  // Reject inverted anchors, zero stddev, and non-positive Log10 anchor_min
  let invalid_specs : Array[@core.IndicatorSpec] = [
    prop_spec(
      "bad_eq",
      @core.Domain::Economy,
      @core.Polarity::HigherIsBetter,
      @core.ScaleTransform::Linear,
      50.0,
      50.0,
    ),
    prop_spec(
      "bad_inv",
      @core.Domain::Economy,
      @core.Polarity::HigherIsBetter,
      @core.ScaleTransform::Linear,
      80.0,
      20.0,
    ),
    {
      ..prop_spec(
        "bad_std",
        @core.Domain::Economy,
        @core.Polarity::HigherIsBetter,
        @core.ScaleTransform::Linear,
        0.0,
        100.0,
      ),
      reference_stddev: 0.0,
    },
    prop_spec(
      "bad_log",
      @core.Domain::Economy,
      @core.Polarity::HigherIsBetter,
      @core.ScaleTransform::Log10,
      0.0,
      100.0,
    ),
  ]

  for bad in invalid_specs {
    let snap : @core.WorldSnapshot = {
      schema_version: "1.0.0",
      snapshot_id: "2026-12-06T00:00:00Z",
      reference_year: 2026,
      indicators: [bad],
      entities: [],
    }
    match @core.validate_snapshot(snap) {
      Ok(_) => fail("expected validate_snapshot to reject \{bad.id}")
      Err(_) => ()
    }
  }
}
