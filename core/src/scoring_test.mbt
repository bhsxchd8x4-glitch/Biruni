// Biruni — Blackbox Public API Scoring & Determinism Tests

///|
let scoring_example_world_data_json : String =
  #|{
  #|  "schema_version": "1.0.0",
  #|  "snapshot_id": "2026-12-06T00:00:00Z",
  #|  "reference_year": 2026,
  #|  "indicators": [
  #|    {
  #|      "id": "rsf_press_freedom",
  #|      "domain": "RuleOfLawAndMedia",
  #|      "label": "World Press Freedom Index",
  #|      "unit": "Score (0-100)",
  #|      "unit_scope": "Index",
  #|      "polarity": {
  #|        "type": "HigherIsBetter"
  #|      },
  #|      "transform": "Linear",
  #|      "reliability": "Medium",
  #|      "anchor_min": 20.0,
  #|      "anchor_max": 92.0,
  #|      "reference_mean": 56.4,
  #|      "reference_stddev": 19.8,
  #|      "publisher": "Reporters Without Borders (via World Bank Data360)",
  #|      "license": "External - Attribution Required",
  #|      "methodology_url": "https://rsf.org/en/methodology-used-compiling-world-press-freedom-index"
  #|    },
  #|    {
  #|      "id": "wdi_gdp_pcap_ppp",
  #|      "domain": "Economy",
  #|      "label": "GDP per capita (PPP)",
  #|      "unit": "Intl. $",
  #|      "unit_scope": "PerCapita",
  #|      "polarity": {
  #|        "type": "HigherIsBetter"
  #|      },
  #|      "transform": "Log10",
  #|      "reliability": "High",
  #|      "anchor_min": 1200.0,
  #|      "anchor_max": 95000.0,
  #|      "reference_mean": 24800.0,
  #|      "reference_stddev": 23100.0,
  #|      "publisher": "World Bank (WDI)",
  #|      "license": "CC-BY-4.0",
  #|      "methodology_url": "https://data.worldbank.org/indicator/NY.GDP.PCAP.PP.CD"
  #|    }
  #|  ],
  #|  "entities": [
  #|    {
  #|      "id": "DEU",
  #|      "kind": "Country",
  #|      "name": "Germany",
  #|      "region": "Europe & Central Asia",
  #|      "claims": [
  #|        {
  #|          "claim_id": "DEU:rsf_press_freedom:2025",
  #|          "indicator_id": "rsf_press_freedom",
  #|          "value": 83.84,
  #|          "observed_year": 2025,
  #|          "history": [
  #|            {
  #|              "year": 2020,
  #|              "value": 87.84
  #|            },
  #|            {
  #|              "year": 2022,
  #|              "value": 82.04
  #|            },
  #|            {
  #|              "year": 2025,
  #|              "value": 83.84
  #|            }
  #|          ],
  #|          "proofs": [
  #|            {
  #|              "tier": "AnchoredSnapshot",
  #|              "payload": {
  #|                "type": "SourceUrlHash",
  #|                "source_url": "https://data360api.worldbank.org/data360/data?DATABASE_ID=RWB_PFI&INDICATOR=RWB_PFI_OVRL",
  #|                "fetched_at_utc": "2026-12-06T00:05:12Z",
  #|                "payload_sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
  #|              }
  #|            }
  #|          ]
  #|        },
  #|        {
  #|          "claim_id": "DEU:wdi_gdp_pcap_ppp:2025",
  #|          "indicator_id": "wdi_gdp_pcap_ppp",
  #|          "value": 72599.0,
  #|          "observed_year": 2025,
  #|          "history": [
  #|            {
  #|              "year": 2020,
  #|              "value": 56956.0
  #|            },
  #|            {
  #|              "year": 2022,
  #|              "value": 66132.0
  #|            },
  #|            {
  #|              "year": 2025,
  #|              "value": 72599.0
  #|            }
  #|          ],
  #|          "proofs": [
  #|            {
  #|              "tier": "AnchoredSnapshot",
  #|              "payload": {
  #|                "type": "SourceUrlHash",
  #|                "source_url": "https://api.worldbank.org/v2/country/all/indicator/NY.GDP.PCAP.PP.CD?format=json&per_page=20000&date=2016:2026",
  #|                "fetched_at_utc": "2026-12-06T00:04:50Z",
  #|                "payload_sha256": "7d865e959b2466918c9863afca942d0fb89d7c9ac0c99bafc3749504ded97730"
  #|              }
  #|            }
  #|          ]
  #|        }
  #|      ]
  #|    }
  #|  ]
  #|}

///|
fn near(a : Double, b : Double, eps : Double) -> Bool {
  (a - b).abs() <= eps
}

///|
test "end-to-end scoring of data/world_data.example.json DEU fixture" {
  let decoded = match @core.decode_world_snapshot(scoring_example_world_data_json) {
    Ok(s) => s
    Err(e) => fail("decode_world_snapshot failed: \{e.code} \{e.message}")
  }
  let snapshot = match @core.validate_snapshot(decoded) {
    Ok(s) => s
    Err(e) => fail("validate_snapshot failed: \{e.code} \{e.message}")
  }

  let profile : @core.WeightProfile = {
    profile_id: "balanced_v1",
    normalization: @core.NormalizationMode::AnchoredPercent,
    aggregation: @core.AggregationMode::Arithmetic,
    min_coverage_ratio: 0.6,
    min_trust_tier: @core.TrustTier::AnchoredSnapshot,
    indicator_weights: Map([
      ("rsf_press_freedom", 0.5),
      ("wdi_gdp_pcap_ppp", 0.5),
    ]),
  }
  let valid_profile = match @core.validate_weight_profile(profile) {
    Ok(p) => p
    Err(e) => fail("validate_weight_profile failed: \{e.code}")
  }

  let outcomes = @core.score_all_entities(snapshot, valid_profile)
  assert_eq(outcomes.length(), 1)

  match outcomes[0] {
    @core.ScoreOutcome::Computed(deu) => {
      assert_eq(deu.entity_id, "DEU")
      assert_true(near(deu.coverage_ratio, 1.0, 1.0e-12))
      assert_true(near(deu.freshness_score, 1.0, 1.0e-12))
      assert_eq(deu.overall_trend, @core.TrendDirection::Improving)

      // rsf_press_freedom: (83.84 - 20.0) / (92.0 - 20.0) * 100 = 88.666666...
      // wdi_gdp_pcap_ppp: (log10(72599) - log10(1200)) / (log10(95000) - log10(1200)) * 100 ~= 93.8476...
      assert_true(deu.overall_score > 90.0 && deu.overall_score < 93.0)
      assert_eq(deu.domain_scores.contains("RuleOfLawAndMedia"), true)
      assert_eq(deu.domain_scores.contains("Economy"), true)
      assert_eq(deu.domain_scores.contains("Ecology"), false)
      assert_eq(deu.domain_scores.contains("QualityOfLife"), false)

      // Breakdowns are canonically sorted by indicator_id via MoonBit's String::compare
      // (shortlex: "wdi_gdp_pcap_ppp" len 16 precedes "rsf_press_freedom" len 17)
      assert_eq(deu.breakdowns.length(), 2)
      let gdp_bd = deu.breakdowns[0]
      assert_eq(gdp_bd.indicator_id, "wdi_gdp_pcap_ppp")
      assert_eq(gdp_bd.raw_value, Some(72599.0))
      assert_eq(gdp_bd.observed_year, Some(2025))
      assert_true(near(gdp_bd.effective_weight, 0.5, 1.0e-12))
      assert_true(near(gdp_bd.freshness_factor, 1.0, 1.0e-12))
      match gdp_bd.delta_3y {
        Some(v) => assert_true(near(v, 6467.0, 1.0e-9))
        None => fail("expected DEU gdp delta_3y")
      }
      match gdp_bd.delta_5y {
        Some(v) => assert_true(near(v, 15643.0, 1.0e-9))
        None => fail("expected DEU gdp delta_5y")
      }
      assert_eq(gdp_bd.trend, @core.TrendDirection::Improving)
      assert_eq(
        gdp_bd.highest_trust_tier,
        Some(@core.TrustTier::AnchoredSnapshot),
      )
      assert_eq(gdp_bd.proofs.length(), 1)

      let rsf_bd = deu.breakdowns[1]
      assert_eq(rsf_bd.indicator_id, "rsf_press_freedom")
      assert_eq(rsf_bd.raw_value, Some(83.84))
      assert_eq(rsf_bd.observed_year, Some(2025))
      assert_true(near(rsf_bd.effective_weight, 0.5, 1.0e-12))
      assert_true(near(rsf_bd.freshness_factor, 1.0, 1.0e-12))
      match rsf_bd.delta_3y {
        Some(v) => assert_true(near(v, 1.8, 1.0e-9))
        None => fail("expected DEU rsf delta_3y")
      }
      match rsf_bd.delta_5y {
        Some(v) => assert_true(near(v, -4.0, 1.0e-9))
        None => fail("expected DEU rsf delta_5y")
      }
      assert_eq(rsf_bd.trend, @core.TrendDirection::Improving)
      assert_eq(
        rsf_bd.highest_trust_tier,
        Some(@core.TrustTier::AnchoredSnapshot),
      )
      assert_eq(rsf_bd.proofs.length(), 1)

      // Canonical JSON roundtrip check
      let encoded = match @core.encode_score_outcome(outcomes[0]) {
        Ok(s) => s
        Err(e) => fail("encode_score_outcome failed: \{e.code}")
      }
      match @core.decode_score_outcome(encoded) {
        Ok(roundtripped) => assert_eq(roundtripped, outcomes[0])
        Err(e) => fail("decode_score_outcome failed: \{e.code}")
      }
    }
    @core.ScoreOutcome::InsufficientData(_, _) =>
      fail("expected Computed score for DEU fixture")
  }
}

///|
test "public API OBL-02 determinism and Geometric vs Arithmetic comparison" {
  let decoded = match @core.decode_world_snapshot(scoring_example_world_data_json) {
    Ok(s) => s
    Err(e) => fail("decode failed: \{e.code}")
  }

  // Construct a permuted snapshot (reversed indicators, reversed claims, reversed history)
  let deu = decoded.entities[0]
  let reversed_claims : Array[@core.Claim] = []
  for i = deu.claims.length() - 1; i >= 0; i = i - 1 {
    let c = deu.claims[i]
    let rev_hist : Array[@core.HistoricalPoint] = []
    for j = c.history.length() - 1; j >= 0; j = j - 1 {
      rev_hist.push(c.history[j])
    }
    reversed_claims.push({ ..c, history: rev_hist })
  }
  let permuted_snapshot : @core.WorldSnapshot = {
    ..decoded,
    indicators: [decoded.indicators[1], decoded.indicators[0]],
    entities: [{ ..deu, claims: reversed_claims }],
  }

  let profile_a : @core.WeightProfile = {
    profile_id: "geo_a",
    normalization: @core.NormalizationMode::AnchoredPercent,
    aggregation: @core.AggregationMode::Geometric,
    min_coverage_ratio: 0.6,
    min_trust_tier: @core.TrustTier::AnchoredSnapshot,
    indicator_weights: Map([
      ("rsf_press_freedom", 0.4),
      ("wdi_gdp_pcap_ppp", 0.6),
    ]),
  }
  let profile_b : @core.WeightProfile = {
    ..profile_a,
    indicator_weights: Map([
      ("wdi_gdp_pcap_ppp", 0.6),
      ("rsf_press_freedom", 0.4),
    ]),
  }

  let res_a = @core.score_all_entities(decoded, profile_a)
  let res_b = @core.score_all_entities(permuted_snapshot, profile_b)
  assert_eq(res_a, res_b)

  let json_a = match @core.encode_score_outcomes(res_a) {
    Ok(s) => s
    Err(e) => fail("encode res_a failed: \{e.code}")
  }
  let json_b = match @core.encode_score_outcomes(res_b) {
    Ok(s) => s
    Err(e) => fail("encode res_b failed: \{e.code}")
  }
  assert_eq(json_a, json_b)

  // Verify Geometric <= Arithmetic for unequal indicator scores (AM-GM inequality)
  let profile_arith : @core.WeightProfile = {
    ..profile_a,
    aggregation: @core.AggregationMode::Arithmetic,
  }
  let arith_out = @core.score_entity(decoded, deu, profile_arith)
  let geom_out = @core.score_entity(decoded, deu, profile_a)
  match (arith_out, geom_out) {
    (@core.ScoreOutcome::Computed(a), @core.ScoreOutcome::Computed(g)) => {
      assert_true(g.overall_score <= a.overall_score)
      assert_true(g.overall_score >= 0.0 && g.overall_score <= 100.0)
    }
    _ => fail("expected Computed outcomes for both Arithmetic and Geometric")
  }
}

///|
test "public API ZScore mode and weighted freshness aggregation" {
  let decoded = match @core.decode_world_snapshot(scoring_example_world_data_json) {
    Ok(s) => s
    Err(e) => fail("decode failed: \{e.code}")
  }

  // Age one claim to 2022 (age 4 -> freshness 0.6) and keep the other at 2025 (age 1 -> freshness 1.0)
  let deu = decoded.entities[0]
  let aged_entity : @core.EntityRecord = {
    ..deu,
    claims: [
      { ..deu.claims[0], observed_year: 2022 },
      { ..deu.claims[1], observed_year: 2025 },
    ],
  }
  let snapshot : @core.WorldSnapshot = { ..decoded, entities: [aged_entity] }

  let z_profile : @core.WeightProfile = {
    profile_id: "dalio_z",
    normalization: @core.NormalizationMode::ZScore,
    aggregation: @core.AggregationMode::Arithmetic,
    min_coverage_ratio: 0.6,
    min_trust_tier: @core.TrustTier::AnchoredSnapshot,
    indicator_weights: Map([
      ("rsf_press_freedom", 0.25),
      ("wdi_gdp_pcap_ppp", 0.75),
    ]),
  }
  let validated_z = match @core.validate_weight_profile(z_profile) {
    Ok(p) => p
    Err(e) => fail("expected valid ZScore profile, got \{e.code}")
  }

  match @core.score_entity(snapshot, aged_entity, validated_z) {
    @core.ScoreOutcome::Computed(s) => {
      // Weighted freshness = 0.25 * 0.6 + 0.75 * 1.0 = 0.90
      assert_true(near(s.freshness_score, 0.9, 1.0e-12))
      // Both DEU indicators are well above reference_mean -> positive Z-score
      assert_true(s.overall_score > 1.5 && s.overall_score.is_finite())
    }
    @core.ScoreOutcome::InsufficientData(_, _) =>
      fail("expected Computed ZScore outcome")
  }
}
