// Biruni — Public API Codec & Determinism Blackbox Tests

///|
let example_world_data_json : String =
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
let example_manifest_json : String =
  #|{
  #|  "schema_version": "1.0.0",
  #|  "snapshot_id": "2026-12-06T00:00:00Z",
  #|  "pipeline_commit_sha": "0000000000000000000000000000000000000000",
  #|  "artifacts": {
  #|    "world_data": {
  #|      "path": "data/world_data.json",
  #|      "sha256": "REPLACE_WITH_ACTUAL_SHA256",
  #|      "byte_size": 0,
  #|      "entity_count": 195,
  #|      "claim_count": 1720
  #|    },
  #|    "countries_geojson": {
  #|      "path": "data/countries.geojson",
  #|      "sha256": "REPLACE_WITH_ACTUAL_SHA256",
  #|      "source": "Natural Earth 1:110m Admin 0 Countries (Public Domain)"
  #|    }
  #|  },
  #|  "upstream_sources": [
  #|    {
  #|      "id": "worldbank_wdi",
  #|      "endpoint": "https://api.worldbank.org/v2/country/all/indicator/NY.GDP.PCAP.PP.CD?format=json&per_page=20000&date=2016:2026",
  #|      "fetched_at_utc": "2026-12-06T00:04:50Z",
  #|      "raw_response_sha256": "7d865e959b2466918c9863afca942d0fb89d7c9ac0c99bafc3749504ded97730",
  #|      "license": "CC-BY-4.0"
  #|    }
  #|  ],
  #|  "anchors": [
  #|    {
  #|      "type": "git_commit",
  #|      "ref": "main@0000000000000000000000000000000000000000",
  #|      "anchored_at_utc": "2026-12-06T00:06:00Z"
  #|    }
  #|  ]
  #|}

///|
test "decode and validate data/world_data.example.json fixture" {
  let decoded = match @core.decode_world_snapshot(example_world_data_json) {
    Ok(s) => s
    Err(e) => fail("decode_world_snapshot failed: \{e.code} \{e.message}")
  }
  assert_eq(decoded.schema_version, "1.0.0")
  assert_eq(decoded.reference_year, 2026)
  assert_eq(decoded.indicators.length(), 2)
  assert_eq(decoded.indicators[0].id, "rsf_press_freedom")
  assert_eq(decoded.indicators[1].id, "wdi_gdp_pcap_ppp")
  assert_eq(decoded.indicators[1].transform, @core.ScaleTransform::Log10)
  assert_eq(decoded.entities.length(), 1)
  assert_eq(decoded.entities[0].id, "DEU")
  assert_eq(decoded.entities[0].claims.length(), 2)
  assert_eq(decoded.entities[0].claims[0].history.length(), 3)

  let validated = match @core.validate_snapshot(decoded) {
    Ok(v) => v
    Err(e) => fail("validate_snapshot failed: \{e.code} \{e.message}")
  }
  let encoded = match @core.encode_world_snapshot(validated) {
    Ok(s) => s
    Err(e) => fail("encode_world_snapshot failed: \{e.code} \{e.message}")
  }
  let roundtripped = match @core.decode_world_snapshot(encoded) {
    Ok(s) => s
    Err(e) => fail("roundtrip decode failed: \{e.code} \{e.message}")
  }
  assert_eq(roundtripped, validated)
}

///|
test "decode and validate data/manifest.example.json fixture" {
  let manifest = match @core.decode_manifest(example_manifest_json) {
    Ok(m) => m
    Err(e) => fail("decode_manifest failed: \{e.code} \{e.message}")
  }
  assert_eq(manifest.schema_version, "1.0.0")
  assert_eq(manifest.artifacts.world_data.sha256, "REPLACE_WITH_ACTUAL_SHA256")
  assert_eq(manifest.anchors.length(), 1)
  assert_eq(manifest.anchors[0].anchor_type, "git_commit")

  // Example manifest has placeholder SHA-256 -> validate_manifest MUST reject it
  match @core.validate_manifest(manifest) {
    Err(e) => assert_eq(e.code, "INVALID_HASH_FORMAT")
    Ok(_) => fail("expected placeholder SHA-256 in example manifest to fail")
  }

  // With real 64-char hex hashes -> validate_manifest accepts & roundtrips cleanly
  let valid_manifest : @core.Manifest = {
    ..manifest,
    artifacts: {
      world_data: {
        ..manifest.artifacts.world_data,
        sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      },
      countries_geojson: {
        ..manifest.artifacts.countries_geojson,
        sha256: "7d865e959b2466918c9863afca942d0fb89d7c9ac0c99bafc3749504ded97730",
      },
    },
  }
  match @core.validate_manifest(valid_manifest) {
    Ok(v) => {
      let encoded = match @core.encode_manifest(v) {
        Ok(s) => s
        Err(e) => fail("encode_manifest failed: \{e.code}")
      }
      assert_true(encoded.contains("\"type\":\"git_commit\""))
      assert_true(
        encoded.contains(
          "\"ref\":\"main@0000000000000000000000000000000000000000\"",
        ),
      )
      match @core.decode_manifest(encoded) {
        Ok(decoded) => assert_eq(decoded, v)
        Err(e) => fail("manifest roundtrip decode failed: \{e.code}")
      }
    }
    Err(e) => fail("expected valid manifest to pass: \{e.code} \{e.message}")
  }
}

///|
test "roundtrip WorldSnapshot with TargetBand and all proof variants" {
  let snap : @core.WorldSnapshot = {
    schema_version: "1.0.0",
    snapshot_id: "2026-12-06T00:00:00Z",
    reference_year: 2026,
    indicators: [
      {
        id: "cpi_inflation",
        domain: @core.Domain::Economy,
        label: "CPI Inflation",
        unit: "%",
        unit_scope: @core.UnitScope::Ratio,
        polarity: @core.Polarity::TargetBand(1.0, 3.0),
        transform: @core.ScaleTransform::Linear,
        reliability: @core.MethodReliability::High,
        anchor_min: -2.0,
        anchor_max: 20.0,
        reference_mean: 3.5,
        reference_stddev: 4.0,
        publisher: "IMF",
        license: "Public",
        methodology_url: "https://imf.org",
      },
      {
        id: "co2_per_capita",
        domain: @core.Domain::Ecology,
        label: "CO2 per capita",
        unit: "t",
        unit_scope: @core.UnitScope::PerCapita,
        polarity: @core.Polarity::LowerIsBetter,
        transform: @core.ScaleTransform::Linear,
        reliability: @core.MethodReliability::Experimental,
        anchor_min: 0.0,
        anchor_max: 25.0,
        reference_mean: 5.0,
        reference_stddev: 4.5,
        publisher: "OWID",
        license: "CC-BY-4.0",
        methodology_url: "https://ourworldindata.org",
      },
    ],
    entities: [
      {
        id: "ORG_1",
        kind: @core.EntityKind::Organization,
        name: "Example Corp",
        region: "Global",
        claims: [
          {
            claim_id: "ORG_1:co2_per_capita:2025",
            indicator_id: "co2_per_capita",
            value: 3.2,
            observed_year: 2025,
            history: [{ year: 2022, value: 4.1 }, { year: 2025, value: 3.2 }],
            proofs: [
              {
                tier: @core.TrustTier::AnchoredSnapshot,
                payload: @core.VerificationPayload::SourceUrlHash({
                  source_url: "https://example.org/data.json",
                  fetched_at_utc: "2026-12-06T00:00:00Z",
                  payload_sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
                }),
              },
              {
                tier: @core.TrustTier::SignedMultiSource,
                payload: @core.VerificationPayload::CryptographicSignature({
                  attester_id: "did:web:auditor.example",
                  algorithm: "ed25519",
                  signature_hex: "aabbccdd",
                  signed_at_utc: "2026-12-06T00:05:00Z",
                }),
              },
              {
                tier: @core.TrustTier::ZkAttested,
                payload: @core.VerificationPayload::MidnightZk({
                  network: "mainnet",
                  contract_id: "0xcontract",
                  tx_ref: "0xtx",
                  nullifier_hash: "0xnullifier",
                  verified_rule_id: "co2_threshold_v1",
                }),
              },
            ],
          },
        ],
      },
    ],
  }

  let validated = match @core.validate_snapshot(snap) {
    Ok(v) => v
    Err(e) => fail("validate failed: \{e.code}")
  }
  let encoded = match @core.encode_world_snapshot(validated) {
    Ok(s) => s
    Err(e) => fail("encode failed: \{e.code}")
  }
  assert_true(
    encoded.contains("{\"type\":\"TargetBand\",\"low\":1,\"high\":3}"),
  )
  assert_true(encoded.contains("\"type\":\"CryptographicSignature\""))
  assert_true(encoded.contains("\"type\":\"MidnightZk\""))
  match @core.decode_world_snapshot(encoded) {
    Ok(decoded) => assert_eq(decoded, validated)
    Err(e) => fail("decode failed: \{e.code}")
  }
}

///|
test "roundtrip WeightProfile with sorted weight keys" {
  let w : Map[String, Double] = Map([
    ("z_ind", 0.5),
    ("a_ind", 0.2),
    ("m_ind", 0.3),
  ])
  let profile : @core.WeightProfile = {
    profile_id: "custom_zscore",
    normalization: @core.NormalizationMode::ZScore,
    aggregation: @core.AggregationMode::Geometric,
    min_coverage_ratio: 0.6,
    min_trust_tier: @core.TrustTier::SignedMultiSource,
    indicator_weights: w,
  }
  let encoded = match @core.encode_weight_profile(profile) {
    Ok(s) => s
    Err(e) => fail("encode_weight_profile failed: \{e.code}")
  }
  assert_true(
    encoded.contains(
      "\"indicator_weights\":{\"a_ind\":0.2,\"m_ind\":0.3,\"z_ind\":0.5}",
    ),
  )
  match @core.decode_weight_profile(encoded) {
    Ok(decoded) => assert_eq(decoded, profile)
    Err(e) => fail("decode_weight_profile failed: \{e.code}")
  }
}

///|
test "roundtrip ScoreOutcome Computed and InsufficientData variants" {
  let domains : Map[String, Double] = Map([
    ("RuleOfLawAndMedia", 84.0),
    ("Economy", 76.5),
  ])
  let computed = @core.ScoreOutcome::Computed({
    entity_id: "DEU",
    overall_score: 80.25,
    domain_scores: domains,
    coverage_ratio: 1.0,
    freshness_score: 0.95,
    overall_trend: @core.TrendDirection::Improving,
    breakdowns: [
      {
        indicator_id: "wdi_gdp_pcap_ppp",
        raw_value: Some(72599.0),
        observed_year: Some(2025),
        normalized_score: Some(92.1),
        effective_weight: 0.5,
        freshness_factor: 0.95,
        delta_3y: Some(6467.0),
        delta_5y: Some(15643.0),
        trend: @core.TrendDirection::Improving,
        highest_trust_tier: Some(@core.TrustTier::AnchoredSnapshot),
        proofs: [],
      },
      {
        indicator_id: "missing_ind",
        raw_value: None,
        observed_year: None,
        normalized_score: None,
        effective_weight: 0.0,
        freshness_factor: 0.0,
        delta_3y: None,
        delta_5y: None,
        trend: @core.TrendDirection::Unknown,
        highest_trust_tier: None,
        proofs: [],
      },
    ],
  })

  let encoded_c = match @core.encode_score_outcome(computed) {
    Ok(s) => s
    Err(e) => fail("encode Computed failed: \{e.code}")
  }
  assert_true(encoded_c.contains("\"type\":\"Computed\""))
  assert_true(
    encoded_c.contains(
      "\"domain_scores\":{\"Economy\":76.5,\"RuleOfLawAndMedia\":84}",
    ),
  )
  assert_true(encoded_c.contains("\"raw_value\":null"))
  assert_true(encoded_c.contains("\"highest_trust_tier\":null"))

  match @core.decode_score_outcome(encoded_c) {
    Ok(@core.ScoreOutcome::Computed(s)) => {
      assert_eq(s.entity_id, "DEU")
      // breakdowns are canonically sorted by indicator_id
      assert_eq(s.breakdowns[0].indicator_id, "missing_ind")
      assert_eq(s.breakdowns[0].raw_value, None)
      assert_eq(s.breakdowns[0].highest_trust_tier, None)
      assert_eq(s.breakdowns[1].indicator_id, "wdi_gdp_pcap_ppp")
      assert_eq(s.breakdowns[1].observed_year, Some(2025))
    }
    _ => fail("expected Computed outcome")
  }

  // Test decoding omitted optional keys as None
  let omitted_optionals =
    #|{"type":"Computed","score":{"entity_id":"FRA","overall_score":70.0,"domain_scores":{},"coverage_ratio":0.8,"freshness_score":1.0,"overall_trend":"Stable","breakdowns":[{"indicator_id":"x","effective_weight":0.0,"freshness_factor":0.0,"trend":"Unknown","proofs":[]}]}}
  match @core.decode_score_outcome(omitted_optionals) {
    Ok(@core.ScoreOutcome::Computed(s)) => {
      assert_eq(s.breakdowns[0].raw_value, None)
      assert_eq(s.breakdowns[0].observed_year, None)
      assert_eq(s.breakdowns[0].normalized_score, None)
      assert_eq(s.breakdowns[0].delta_3y, None)
      assert_eq(s.breakdowns[0].delta_5y, None)
      assert_eq(s.breakdowns[0].highest_trust_tier, None)
    }
    Err(e) => fail("omitted optionals should decode as None: \{e.message}")
    _ => fail("expected Computed")
  }

  // InsufficientData variants
  let reasons : Array[@core.ScoreOutcome] = [
    @core.ScoreOutcome::InsufficientData(
      "ATA",
      @core.InsufficientReason::CoverageBelowThreshold(0.25, 0.6),
    ),
    @core.ScoreOutcome::InsufficientData(
      "ATA",
      @core.InsufficientReason::NoValidClaims,
    ),
    @core.ScoreOutcome::InsufficientData(
      "ATA",
      @core.InsufficientReason::AllWeightsZero,
    ),
  ]
  for item in reasons {
    let enc = match @core.encode_score_outcome(item) {
      Ok(s) => s
      Err(e) => fail("encode InsufficientData failed: \{e.code}")
    }
    match @core.decode_score_outcome(enc) {
      Ok(dec) => assert_eq(dec, item)
      Err(e) => fail("decode InsufficientData failed: \{e.code}")
    }
  }
}

///|
test "roundtrip SnapshotSummary and CoreError" {
  let summary : @core.SnapshotSummary = {
    schema_version: "1.0.0",
    snapshot_id: "2026-12-06T00:00:00Z",
    reference_year: 2026,
    indicator_count: 10,
    entity_count: 195,
    claim_count: 1720,
    world_data_sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  }
  let enc_sum = match @core.encode_snapshot_summary(summary) {
    Ok(s) => s
    Err(e) => fail("encode_snapshot_summary failed: \{e.code}")
  }
  match @core.decode_snapshot_summary(enc_sum) {
    Ok(dec) => assert_eq(dec, summary)
    Err(e) => fail("decode_snapshot_summary failed: \{e.code}")
  }

  let err_with_path : @core.CoreError = {
    code: "INVALID_ANCHOR_RANGE",
    message: "anchor_max <= anchor_min",
    path: Some("$.indicators[0].anchor_max"),
  }
  let enc_e1 = match @core.encode_core_error(err_with_path) {
    Ok(s) => s
    Err(e) => fail("encode_core_error failed: \{e.code}")
  }
  match @core.decode_core_error(enc_e1) {
    Ok(dec) => assert_eq(dec, err_with_path)
    Err(e) => fail("decode_core_error failed: \{e.code}")
  }

  let err_no_path : @core.CoreError = {
    code: "JSON_PARSE_ERROR",
    message: "unexpected EOF",
    path: None,
  }
  let enc_e2 = match @core.encode_core_error(err_no_path) {
    Ok(s) => s
    Err(e) => fail("encode_core_error failed: \{e.code}")
  }
  assert_true(enc_e2.contains("\"path\":null"))
  match @core.decode_core_error(enc_e2) {
    Ok(dec) => assert_eq(dec, err_no_path)
    Err(e) => fail("decode_core_error failed: \{e.code}")
  }

  // Omitted path key on decode -> None
  match @core.decode_core_error("{\"code\":\"E\",\"message\":\"m\"}") {
    Ok(dec) => assert_eq(dec.path, None)
    Err(e) => fail("expected omitted path to decode as None: \{e.message}")
  }
}

///|
test "OBL-02 determinism: permuted arrays and maps yield identical canonical JSON" {
  let ind_a : @core.IndicatorSpec = {
    id: "ind_a",
    domain: @core.Domain::QualityOfLife,
    label: "A",
    unit: "u",
    unit_scope: @core.UnitScope::Index,
    polarity: @core.Polarity::HigherIsBetter,
    transform: @core.ScaleTransform::Linear,
    reliability: @core.MethodReliability::High,
    anchor_min: 0.0,
    anchor_max: 100.0,
    reference_mean: 50.0,
    reference_stddev: 10.0,
    publisher: "P",
    license: "CC0",
    methodology_url: "https://example.org",
  }
  let ind_b : @core.IndicatorSpec = { ..ind_a, id: "ind_b" }

  let claim_a_1 : @core.Claim = {
    claim_id: "DEU:ind_a:2025",
    indicator_id: "ind_a",
    value: 70.0,
    observed_year: 2025,
    history: [{ year: 2020, value: 60.0 }, { year: 2025, value: 70.0 }],
    proofs: [],
  }
  let claim_a_2 : @core.Claim = {
    ..claim_a_1,
    history: [{ year: 2025, value: 70.0 }, { year: 2020, value: 60.0 }],
  }
  let claim_b : @core.Claim = {
    claim_id: "DEU:ind_b:2025",
    indicator_id: "ind_b",
    value: 80.0,
    observed_year: 2025,
    history: [],
    proofs: [],
  }

  let snap_order_1 : @core.WorldSnapshot = {
    schema_version: "1.0.0",
    snapshot_id: "2026-12-06T00:00:00Z",
    reference_year: 2026,
    indicators: [ind_a, ind_b],
    entities: [
      {
        id: "DEU",
        kind: @core.EntityKind::Country,
        name: "Germany",
        region: "Europe",
        claims: [claim_a_1, claim_b],
      },
      {
        id: "USA",
        kind: @core.EntityKind::Country,
        name: "United States",
        region: "North America",
        claims: [],
      },
    ],
  }
  let snap_order_2 : @core.WorldSnapshot = {
    schema_version: "1.0.0",
    snapshot_id: "2026-12-06T00:00:00Z",
    reference_year: 2026,
    indicators: [ind_b, ind_a],
    entities: [
      {
        id: "USA",
        kind: @core.EntityKind::Country,
        name: "United States",
        region: "North America",
        claims: [],
      },
      {
        id: "DEU",
        kind: @core.EntityKind::Country,
        name: "Germany",
        region: "Europe",
        claims: [claim_b, claim_a_2],
      },
    ],
  }

  let json_1 = match @core.encode_world_snapshot(snap_order_1) {
    Ok(s) => s
    Err(e) => fail("encode 1 failed: \{e.code}")
  }
  let json_2 = match @core.encode_world_snapshot(snap_order_2) {
    Ok(s) => s
    Err(e) => fail("encode 2 failed: \{e.code}")
  }
  assert_eq(json_1, json_2)

  // Permuted WeightProfile maps yield identical JSON
  let p1 : @core.WeightProfile = {
    profile_id: "det",
    normalization: @core.NormalizationMode::AnchoredPercent,
    aggregation: @core.AggregationMode::Arithmetic,
    min_coverage_ratio: 0.6,
    min_trust_tier: @core.TrustTier::AnchoredSnapshot,
    indicator_weights: Map([("b", 1.0), ("a", 2.0), ("c", 3.0)]),
  }
  let p2 : @core.WeightProfile = {
    ..p1,
    indicator_weights: Map([("c", 3.0), ("b", 1.0), ("a", 2.0)]),
  }
  let pj1 = match @core.encode_weight_profile(p1) {
    Ok(s) => s
    Err(e) => fail("encode p1 failed: \{e.code}")
  }
  let pj2 = match @core.encode_weight_profile(p2) {
    Ok(s) => s
    Err(e) => fail("encode p2 failed: \{e.code}")
  }
  assert_eq(pj1, pj2)
}

///|
test "codec rejects malformed JSON, duplicate keys, bad enums, and non-finite encodes" {
  match @core.decode_core_error("{bad json") {
    Err(e) => assert_eq(e.code, "JSON_PARSE_ERROR")
    Ok(_) => fail("expected parse error")
  }

  match
    @core.decode_core_error("{\"code\":\"A\",\"code\":\"B\",\"message\":\"m\"}") {
    Err(e) => assert_eq(e.code, "JSON_PARSE_ERROR")
    Ok(_) => fail("expected duplicate key error")
  }

  match
    @core.decode_weight_profile(
      "{\"profile_id\":\"p\",\"normalization\":\"Bogus\",\"aggregation\":\"Arithmetic\",\"min_coverage_ratio\":0.6,\"min_trust_tier\":\"AnchoredSnapshot\",\"indicator_weights\":{}}",
    ) {
    Err(e) => assert_eq(e.code, "JSON_DECODE_ERROR")
    Ok(_) => fail("expected decode error for unknown NormalizationMode")
  }

  // Encoding NaN must fail cleanly (OBL-01)
  let bad_profile : @core.WeightProfile = {
    profile_id: "bad",
    normalization: @core.NormalizationMode::AnchoredPercent,
    aggregation: @core.AggregationMode::Arithmetic,
    min_coverage_ratio: @double.not_a_number,
    min_trust_tier: @core.TrustTier::AnchoredSnapshot,
    indicator_weights: Map([]),
  }
  match @core.encode_weight_profile(bad_profile) {
    Err(e) => assert_eq(e.code, "NON_FINITE_NUMBER")
    Ok(_) => fail("expected NaN encoding to fail")
  }
}
