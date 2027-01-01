// Biruni — Blackbox Wasm/JS Bridge & Perspective Presets Tests (WP-1.1c)

///|
let bridge_example_world_data_json : String =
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
let bridge_valid_manifest_json : String =
  #|{
  #|  "schema_version": "1.0.0",
  #|  "snapshot_id": "2026-12-06T00:00:00Z",
  #|  "pipeline_commit_sha": "0000000000000000000000000000000000000000",
  #|  "artifacts": {
  #|    "world_data": {
  #|      "path": "data/world_data.json",
  #|      "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  #|      "byte_size": 2400,
  #|      "entity_count": 1,
  #|      "claim_count": 2
  #|    },
  #|    "countries_geojson": {
  #|      "path": "data/countries.geojson",
  #|      "sha256": "7d865e959b2466918c9863afca942d0fb89d7c9ac0c99bafc3749504ded97730",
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
let bridge_placeholder_manifest_json : String =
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
  #|  "upstream_sources": [],
  #|  "anchors": []
  #|}

///|
fn bridge_parse_json(raw : String) -> Json raise {
  @json.parse(raw)
}

///|
fn bridge_near(a : Double, b : Double, eps : Double) -> Bool {
  (a - b).abs() <= eps
}

///|
test "default_presets and get_presets cover all 17 v2 indicators and pass validation" {
  let expected_ids = [
    "who_life_expectancy", "wdi_pm25_air_pollution", "wdi_under5_mortality",
    "wdi_basic_water", "wdi_internet_users", "wdi_gdp_pcap_ppp",
    "wdi_gini_index", "wdi_cpi_inflation", "wdi_unemployment_ilo",
    "owid_co2_per_capita", "wdi_renewable_energy_share", "wdi_protected_areas",
    "wdi_forest_area", "rsf_press_freedom", "vdem_accountability",
    "vdem_access_to_justice", "vdem_political_corruption",
  ]
  let presets = @core.default_presets()
  assert_eq(presets.length(), 4)
  assert_eq(presets[0].profile_id, "balanced")
  assert_eq(presets[1].profile_id, "economy")
  assert_eq(presets[2].profile_id, "ecology")
  assert_eq(presets[3].profile_id, "freedom_and_media")

  for preset in presets {
    assert_eq(preset.normalization, @core.NormalizationMode::AnchoredPercent)
    assert_eq(preset.aggregation, @core.AggregationMode::Arithmetic)
    assert_true(bridge_near(preset.min_coverage_ratio, 0.60, 1.0e-12))
    assert_eq(preset.min_trust_tier, @core.TrustTier::AnchoredSnapshot)
    assert_eq(preset.indicator_weights.length(), 17)
    for id in expected_ids {
      match preset.indicator_weights.get(id) {
        Some(w) => assert_true(w > 0.0)
        None => fail("preset \{preset.profile_id} missing indicator \{id}")
      }
    }
    match @core.validate_weight_profile(preset) {
      Ok(_) => ()
      Err(e) =>
        fail("preset \{preset.profile_id} failed validation: \{e.code}")
    }
  }

  // Verify Balanced equal-domain sums (each domain = 10.0, 25% share)
  let bal = presets[0].indicator_weights
  let qol_sum = bal.get("who_life_expectancy").unwrap() +
    bal.get("wdi_pm25_air_pollution").unwrap() +
    bal.get("wdi_under5_mortality").unwrap() +
    bal.get("wdi_basic_water").unwrap() +
    bal.get("wdi_internet_users").unwrap()
  let econ_sum = bal.get("wdi_gdp_pcap_ppp").unwrap() +
    bal.get("wdi_gini_index").unwrap() +
    bal.get("wdi_cpi_inflation").unwrap() +
    bal.get("wdi_unemployment_ilo").unwrap()
  let eco_sum = bal.get("owid_co2_per_capita").unwrap() +
    bal.get("wdi_renewable_energy_share").unwrap() +
    bal.get("wdi_protected_areas").unwrap() +
    bal.get("wdi_forest_area").unwrap()
  let rol_sum = bal.get("rsf_press_freedom").unwrap() +
    bal.get("vdem_accountability").unwrap() +
    bal.get("vdem_access_to_justice").unwrap() +
    bal.get("vdem_political_corruption").unwrap()
  assert_true(bridge_near(qol_sum, 10.0, 1.0e-12))
  assert_true(bridge_near(econ_sum, 10.0, 1.0e-12))
  assert_true(bridge_near(eco_sum, 10.0, 1.0e-12))
  assert_true(bridge_near(rol_sum, 10.0, 1.0e-12))

  // Verify get_presets() JSON round-trip matches default_presets()
  let presets_json = @core.get_presets()
  match bridge_parse_json(presets_json) {
    Array(arr) => {
      assert_eq(arr.length(), 4)
      for i, item in arr {
        match @core.decode_weight_profile(item.stringify()) {
          Ok(decoded) => assert_eq(decoded, presets[i])
          Err(e) => fail("failed to decode preset[\{i}]: \{e.code}")
        }
      }
    }
    _ => fail("expected JSON array from get_presets()")
  }
}

///|
test "bridge returns SNAPSHOT_NOT_LOADED before load_snapshot" {
  @core.reset_loaded_snapshot()
  let balanced_json = match @core.encode_weight_profile(@core.default_presets()[0]) {
    Ok(s) => s
    Err(e) => fail("encode preset failed: \{e.code}")
  }

  let all_res = @core.compute_all_scores(balanced_json)
  match @core.decode_core_error(all_res) {
    Ok(err) => assert_eq(err.code, "SNAPSHOT_NOT_LOADED")
    Err(e) => fail("expected CoreError JSON, got decode error: \{e.code}")
  }

  let detail_res = @core.compute_entity_detail("DEU", balanced_json)
  match @core.decode_core_error(detail_res) {
    Ok(err) => assert_eq(err.code, "SNAPSHOT_NOT_LOADED")
    Err(e) => fail("expected CoreError JSON, got decode error: \{e.code}")
  }
}

///|
test "load_snapshot succeeds on valid example snapshot + valid-SHA manifest" {
  @core.reset_loaded_snapshot()
  let res_json = @core.load_snapshot(
    bridge_example_world_data_json,
    bridge_valid_manifest_json,
  )
  match bridge_parse_json(res_json) {
    Object(obj) => {
      assert_eq(obj.get("ok"), Some(Json::boolean(true)))
      match obj.get("value") {
        Some(val_json) =>
          match @core.decode_snapshot_summary(val_json.stringify()) {
            Ok(summary) => {
              assert_eq(summary.schema_version, "1.0.0")
              assert_eq(summary.snapshot_id, "2026-12-06T00:00:00Z")
              assert_eq(summary.reference_year, 2026)
              assert_eq(summary.indicator_count, 2)
              assert_eq(summary.entity_count, 1)
              assert_eq(summary.claim_count, 2)
              assert_eq(
                summary.world_data_sha256,
                "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
              )
            }
            Err(e) => fail("decode_snapshot_summary failed: \{e.code}")
          }
        None => fail("missing value field in LoadSnapshotResult")
      }
    }
    _ => fail("expected JSON object from load_snapshot")
  }
}

///|
test "load_snapshot rejects mismatched schema_version, snapshot_id, placeholder SHA, and OBL-06 violations" {
  @core.reset_loaded_snapshot()

  // 1. Placeholder SHA-256 in manifest
  let placeholder_res = @core.load_snapshot(
    bridge_example_world_data_json,
    bridge_placeholder_manifest_json,
  )
  match bridge_parse_json(placeholder_res) {
    Object(obj) => {
      assert_eq(obj.get("ok"), Some(Json::boolean(false)))
      match obj.get("error") {
        Some(err_json) =>
          match @core.decode_core_error(err_json.stringify()) {
            Ok(err) => assert_eq(err.code, "INVALID_HASH_FORMAT")
            Err(e) => fail("decode error failed: \{e.code}")
          }
        None => fail("missing error field")
      }
    }
    _ => fail("expected JSON object")
  }

  // 2. Mismatched schema_version
  let manifest_v2 = bridge_valid_manifest_json.replace(
    old="\"schema_version\": \"1.0.0\"",
    new="\"schema_version\": \"2.0.0\"",
  )
  let mismatch_ver_res = @core.load_snapshot(
    bridge_example_world_data_json,
    manifest_v2,
  )
  match bridge_parse_json(mismatch_ver_res) {
    Object(obj) => {
      assert_eq(obj.get("ok"), Some(Json::boolean(false)))
      match obj.get("error") {
        Some(err_json) =>
          match @core.decode_core_error(err_json.stringify()) {
            Ok(err) => assert_eq(err.code, "SCHEMA_VERSION_MISMATCH")
            Err(e) => fail("decode error failed: \{e.code}")
          }
        None => fail("missing error field")
      }
    }
    _ => fail("expected JSON object")
  }

  // 3. Mismatched snapshot_id
  let manifest_other_id = bridge_valid_manifest_json.replace(
    old="\"snapshot_id\": \"2026-12-06T00:00:00Z\"",
    new="\"snapshot_id\": \"2026-12-07T00:00:00Z\"",
  )
  let mismatch_id_res = @core.load_snapshot(
    bridge_example_world_data_json,
    manifest_other_id,
  )
  match bridge_parse_json(mismatch_id_res) {
    Object(obj) => {
      assert_eq(obj.get("ok"), Some(Json::boolean(false)))
      match obj.get("error") {
        Some(err_json) =>
          match @core.decode_core_error(err_json.stringify()) {
            Ok(err) => assert_eq(err.code, "SNAPSHOT_ID_MISMATCH")
            Err(e) => fail("decode error failed: \{e.code}")
          }
        None => fail("missing error field")
      }
    }
    _ => fail("expected JSON object")
  }

  // 4. OBL-06 violation in snapshot (anchor_max <= anchor_min)
  let bad_anchor_snap = bridge_example_world_data_json.replace(
    old="\"anchor_max\": 92.0",
    new="\"anchor_max\": 10.0",
  )
  let obl06_res = @core.load_snapshot(
    bad_anchor_snap,
    bridge_valid_manifest_json,
  )
  match bridge_parse_json(obl06_res) {
    Object(obj) => {
      assert_eq(obj.get("ok"), Some(Json::boolean(false)))
      match obj.get("error") {
        Some(err_json) =>
          match @core.decode_core_error(err_json.stringify()) {
            Ok(err) => assert_eq(err.code, "INVALID_ANCHOR_RANGE")
            Err(e) => fail("decode error failed: \{e.code}")
          }
        None => fail("missing error field")
      }
    }
    _ => fail("expected JSON object")
  }
}

///|
test "compute_all_scores and compute_entity_detail across AnchoredPercent, ZScore, Arithmetic, and Geometric" {
  @core.reset_loaded_snapshot()
  let load_res = @core.load_snapshot(
    bridge_example_world_data_json,
    bridge_valid_manifest_json,
  )
  match bridge_parse_json(load_res) {
    Object(obj) => assert_eq(obj.get("ok"), Some(Json::boolean(true)))
    _ => fail("load_snapshot should succeed")
  }

  let base_weights : Map[String, Double] = Map([
    ("rsf_press_freedom", 1.0),
    ("wdi_gdp_pcap_ppp", 1.0),
  ])

  let profiles : Array[@core.WeightProfile] = [
    {
      profile_id: "anchored_arith",
      normalization: @core.NormalizationMode::AnchoredPercent,
      aggregation: @core.AggregationMode::Arithmetic,
      min_coverage_ratio: 0.60,
      min_trust_tier: @core.TrustTier::AnchoredSnapshot,
      indicator_weights: base_weights,
    },
    {
      profile_id: "anchored_geom",
      normalization: @core.NormalizationMode::AnchoredPercent,
      aggregation: @core.AggregationMode::Geometric,
      min_coverage_ratio: 0.60,
      min_trust_tier: @core.TrustTier::AnchoredSnapshot,
      indicator_weights: base_weights,
    },
    {
      profile_id: "zscore_arith",
      normalization: @core.NormalizationMode::ZScore,
      aggregation: @core.AggregationMode::Arithmetic,
      min_coverage_ratio: 0.60,
      min_trust_tier: @core.TrustTier::AnchoredSnapshot,
      indicator_weights: base_weights,
    },
  ]

  for profile in profiles {
    let profile_json = match @core.encode_weight_profile(profile) {
      Ok(s) => s
      Err(e) => fail("encode_weight_profile failed: \{e.code}")
    }

    let all_json = @core.compute_all_scores(profile_json)
    let detail_json = @core.compute_entity_detail("DEU", profile_json)

    let all_arr = match bridge_parse_json(all_json) {
      Array(a) => a
      _ => fail("expected JSON array from compute_all_scores for \{profile.profile_id}")
    }
    assert_eq(all_arr.length(), 1)

    let from_all = match @core.decode_score_outcome(all_arr[0].stringify()) {
      Ok(o) => o
      Err(e) => fail("decode outcome from compute_all_scores failed: \{e.code}")
    }
    let from_detail = match @core.decode_score_outcome(detail_json) {
      Ok(o) => o
      Err(e) => fail("decode outcome from compute_entity_detail failed: \{e.code}")
    }
    assert_eq(from_all, from_detail)

    match from_detail {
      @core.ScoreOutcome::Computed(score) => {
        assert_eq(score.entity_id, "DEU")
        assert_true(bridge_near(score.coverage_ratio, 1.0, 1.0e-12))
        assert_eq(score.breakdowns.length(), 2)
        match profile.normalization {
          @core.NormalizationMode::AnchoredPercent =>
            assert_true(score.overall_score >= 0.0 && score.overall_score <= 100.0)
          @core.NormalizationMode::ZScore =>
            assert_true(score.overall_score > 1.0)
        }
      }
      @core.ScoreOutcome::InsufficientData(_, _) =>
        fail("expected Computed outcome for DEU")
    }
  }
}

///|
test "bridge handles missing entity, blank entity_id, and invalid profile cleanly" {
  @core.reset_loaded_snapshot()
  ignore(
    @core.load_snapshot(
      bridge_example_world_data_json,
      bridge_valid_manifest_json,
    ),
  )

  let valid_profile_json = match
    @core.encode_weight_profile(@core.default_presets()[0]) {
    Ok(s) => s
    Err(e) => fail("encode preset failed: \{e.code}")
  }

  // Missing entity returns InsufficientData(entity_id, NoValidClaims)
  let missing_json = @core.compute_entity_detail("ZZZ", valid_profile_json)
  match @core.decode_score_outcome(missing_json) {
    Ok(@core.ScoreOutcome::InsufficientData(eid, reason)) => {
      assert_eq(eid, "ZZZ")
      assert_eq(reason, @core.InsufficientReason::NoValidClaims)
    }
    Ok(_) => fail("expected InsufficientData for missing entity")
    Err(e) => fail("decode_score_outcome failed: \{e.code}")
  }

  // Blank entity_id returns CoreError
  let blank_json = @core.compute_entity_detail("   ", valid_profile_json)
  match @core.decode_core_error(blank_json) {
    Ok(err) => assert_eq(err.code, "INVALID_ENTITY_ID")
    Err(e) => fail("expected CoreError for blank entity_id, got \{e.code}")
  }

  // Invalid profile (ZScore + Geometric) returns CoreError
  let invalid_profile : @core.WeightProfile = {
    profile_id: "bad_combo",
    normalization: @core.NormalizationMode::ZScore,
    aggregation: @core.AggregationMode::Geometric,
    min_coverage_ratio: 0.60,
    min_trust_tier: @core.TrustTier::AnchoredSnapshot,
    indicator_weights: Map([("wdi_gdp_pcap_ppp", 1.0)]),
  }
  let bad_profile_json = match @core.encode_weight_profile(invalid_profile) {
    Ok(s) => s
    Err(e) => fail("encode failed: \{e.code}")
  }
  match @core.decode_core_error(@core.compute_all_scores(bad_profile_json)) {
    Ok(err) => assert_eq(err.code, "INVALID_MODE_COMBINATION")
    Err(e) => fail("expected CoreError for ZScore+Geometric, got \{e.code}")
  }
  match
    @core.decode_core_error(
      @core.compute_entity_detail("DEU", bad_profile_json),
    ) {
    Ok(err) => assert_eq(err.code, "INVALID_MODE_COMBINATION")
    Err(e) => fail("expected CoreError for ZScore+Geometric, got \{e.code}")
  }

  // Malformed JSON profile returns CoreError
  match @core.decode_core_error(@core.compute_all_scores("{not-json")) {
    Ok(err) => assert_eq(err.code, "JSON_PARSE_ERROR")
    Err(e) => fail("expected JSON_PARSE_ERROR, got \{e.code}")
  }
}

///|
test "compute_map_scores matches compute_all_scores numerically with empty breakdowns" {
  @core.reset_loaded_snapshot()
  ignore(
    @core.load_snapshot(
      bridge_example_world_data_json,
      bridge_valid_manifest_json,
    ),
  )

  let base_weights : Map[String, Double] = Map([
    ("rsf_press_freedom", 1.5),
    ("wdi_gdp_pcap_ppp", 2.5),
  ])
  let profiles : Array[@core.WeightProfile] = [
    {
      profile_id: "map_anchored",
      normalization: @core.NormalizationMode::AnchoredPercent,
      aggregation: @core.AggregationMode::Arithmetic,
      min_coverage_ratio: 0.60,
      min_trust_tier: @core.TrustTier::AnchoredSnapshot,
      indicator_weights: base_weights,
    },
    {
      profile_id: "map_geom",
      normalization: @core.NormalizationMode::AnchoredPercent,
      aggregation: @core.AggregationMode::Geometric,
      min_coverage_ratio: 0.60,
      min_trust_tier: @core.TrustTier::AnchoredSnapshot,
      indicator_weights: base_weights,
    },
    {
      profile_id: "map_zscore",
      normalization: @core.NormalizationMode::ZScore,
      aggregation: @core.AggregationMode::Arithmetic,
      min_coverage_ratio: 0.60,
      min_trust_tier: @core.TrustTier::AnchoredSnapshot,
      indicator_weights: base_weights,
    },
  ]

  for profile in profiles {
    let profile_json = match @core.encode_weight_profile(profile) {
      Ok(s) => s
      Err(e) => fail("encode failed: \{e.code}")
    }
    let full_arr = match bridge_parse_json(@core.compute_all_scores(profile_json)) {
      Array(a) => a
      _ => fail("expected array from compute_all_scores")
    }
    let map_arr = match bridge_parse_json(@core.compute_map_scores(profile_json)) {
      Array(a) => a
      _ => fail("expected array from compute_map_scores")
    }
    assert_eq(map_arr.length(), full_arr.length())
    for i = 0; i < full_arr.length(); i = i + 1 {
      let full_out = match @core.decode_score_outcome(full_arr[i].stringify()) {
        Ok(o) => o
        Err(e) => fail("decode full failed: \{e.code}")
      }
      let map_out = match @core.decode_score_outcome(map_arr[i].stringify()) {
        Ok(o) => o
        Err(e) => fail("decode map failed: \{e.code}")
      }
      match (full_out, map_out) {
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
        _ => fail("outcome variant mismatch between compute_all_scores and compute_map_scores")
      }
    }
  }
}

///|
test "Time-Machine bridge computes historical years deterministically without future leakage" {
  @core.reset_loaded_snapshot()

  // Before load_snapshot, Time-Machine endpoints return SNAPSHOT_NOT_LOADED
  match @core.decode_core_error(@core.get_available_years()) {
    Ok(err) => assert_eq(err.code, "SNAPSHOT_NOT_LOADED")
    Err(e) => fail("expected SNAPSHOT_NOT_LOADED from get_available_years, got \{e.code}")
  }

  ignore(
    @core.load_snapshot(
      bridge_example_world_data_json,
      bridge_valid_manifest_json,
    ),
  )

  // Available years in bridge_example_world_data_json are 2020, 2022, 2025
  match bridge_parse_json(@core.get_available_years()) {
    Array(arr) => {
      assert_eq(arr.length(), 3)
      assert_eq(arr[0], Json::number(2020.0))
      assert_eq(arr[1], Json::number(2022.0))
      assert_eq(arr[2], Json::number(2025.0))
    }
    _ => fail("expected JSON array from get_available_years()")
  }

  let base_weights : Map[String, Double] = Map([
    ("rsf_press_freedom", 1.0),
    ("wdi_gdp_pcap_ppp", 1.0),
  ])
  let profile : @core.WeightProfile = {
    profile_id: "tm_anchored",
    normalization: @core.NormalizationMode::AnchoredPercent,
    aggregation: @core.AggregationMode::Arithmetic,
    min_coverage_ratio: 0.60,
    min_trust_tier: @core.TrustTier::AnchoredSnapshot,
    indicator_weights: base_weights,
  }
  let profile_json = match @core.encode_weight_profile(profile) {
    Ok(s) => s
    Err(e) => fail("encode failed: \{e.code}")
  }

  // Year 2020: must use 2020 values (rsf=87.84, gdp=56956), NOT 2022/2025 future values!
  let detail_2020_json = @core.compute_entity_detail_for_year("DEU", profile_json, 2020)
  let detail_2020 = match @core.decode_score_outcome(detail_2020_json) {
    Ok(o) => o
    Err(e) => fail("decode detail 2020 failed: \{e.code}")
  }
  let map_2020_arr = match bridge_parse_json(@core.compute_map_scores_for_year(profile_json, 2020)) {
    Array(a) => a
    _ => fail("expected array from compute_map_scores_for_year(2020)")
  }
  assert_eq(map_2020_arr.length(), 1)
  let map_2020 = match @core.decode_score_outcome(map_2020_arr[0].stringify()) {
    Ok(o) => o
    Err(e) => fail("decode map 2020 failed: \{e.code}")
  }

  match (detail_2020, map_2020) {
    (@core.ScoreOutcome::Computed(ds), @core.ScoreOutcome::Computed(ms)) => {
      assert_eq(ms.overall_score, ds.overall_score)
      assert_eq(ms.domain_scores, ds.domain_scores)
      assert_eq(ms.coverage_ratio, ds.coverage_ratio)
      assert_eq(ms.freshness_score, ds.freshness_score)
      assert_eq(ms.overall_trend, ds.overall_trend)
      assert_eq(ms.breakdowns.length(), 0)
      assert_eq(ds.breakdowns.length(), 2)
      let mut found_rsf_20 = false
      let mut found_gdp_20 = false
      for b in ds.breakdowns {
        if b.indicator_id == "rsf_press_freedom" {
          assert_eq(b.observed_year, Some(2020))
          assert_true(bridge_near(b.raw_value.unwrap(), 87.84, 1.0e-9))
          found_rsf_20 = true
        } else if b.indicator_id == "wdi_gdp_pcap_ppp" {
          assert_eq(b.observed_year, Some(2020))
          assert_true(bridge_near(b.raw_value.unwrap(), 56956.0, 1.0e-9))
          found_gdp_20 = true
        }
      }
      assert_true(found_rsf_20)
      assert_true(found_gdp_20)
      // Freshness at exact observed year must be 1.0
      assert_true(bridge_near(ds.freshness_score, 1.0, 1.0e-12))
    }
    _ => fail("expected Computed outcome for DEU in 2020")
  }

  // Year 2025 breakdowns & domain scores differ from 2020 (proving historical dynamics)
  let detail_2025 = match
    @core.decode_score_outcome(
      @core.compute_entity_detail_for_year("DEU", profile_json, 2025),
    ) {
    Ok(o) => o
    Err(e) => fail("decode detail 2025 failed: \{e.code}")
  }
  match (detail_2020, detail_2025) {
    (@core.ScoreOutcome::Computed(s20), @core.ScoreOutcome::Computed(s25)) => {
      let mut found_rsf_25 = false
      let mut found_gdp_25 = false
      for b in s25.breakdowns {
        if b.indicator_id == "rsf_press_freedom" {
          assert_eq(b.observed_year, Some(2025))
          assert_true(bridge_near(b.raw_value.unwrap(), 83.84, 1.0e-9))
          found_rsf_25 = true
        } else if b.indicator_id == "wdi_gdp_pcap_ppp" {
          assert_eq(b.observed_year, Some(2025))
          assert_true(bridge_near(b.raw_value.unwrap(), 72599.0, 1.0e-9))
          found_gdp_25 = true
        }
      }
      assert_true(found_rsf_25)
      assert_true(found_gdp_25)
      let econ20 = s20.domain_scores.get("Economy").unwrap()
      let econ25 = s25.domain_scores.get("Economy").unwrap()
      assert_true(econ25 > econ20 + 2.0)
      let law20 = s20.domain_scores.get("RuleOfLawAndMedia").unwrap()
      let law25 = s25.domain_scores.get("RuleOfLawAndMedia").unwrap()
      assert_true(law20 > law25 + 2.0)
    }
    _ => fail("expected Computed outcomes for 2020 and 2025")
  }

  // Year 2019 (before earliest history 2020): OBL-03 strictly returns InsufficientData (no future leak!)
  match
    @core.decode_score_outcome(
      @core.compute_entity_detail_for_year("DEU", profile_json, 2019),
    ) {
    Ok(@core.ScoreOutcome::InsufficientData(eid, reason)) => {
      assert_eq(eid, "DEU")
      assert_eq(reason, @core.InsufficientReason::NoValidClaims)
    }
    Ok(_) => fail("expected InsufficientData for 2019 before earliest observation")
    Err(e) => fail("decode 2019 failed: \{e.code}")
  }

  // Invalid out-of-range year returns CoreError INVALID_YEAR
  match
    @core.decode_core_error(@core.compute_map_scores_for_year(profile_json, 1850)) {
    Ok(err) => assert_eq(err.code, "INVALID_YEAR")
    Err(e) => fail("expected INVALID_YEAR, got \{e.code}")
  }
}

///|
test "compute_map_deltas computes deterministic score deltas and enforces OBL-03" {
  @core.reset_loaded_snapshot()

  let base_weights : Map[String, Double] = Map([
    ("rsf_press_freedom", 1.0),
    ("wdi_gdp_pcap_ppp", 1.0),
  ])
  let profile : @core.WeightProfile = {
    profile_id: "delta_test",
    normalization: @core.NormalizationMode::AnchoredPercent,
    aggregation: @core.AggregationMode::Arithmetic,
    min_coverage_ratio: 0.60,
    min_trust_tier: @core.TrustTier::AnchoredSnapshot,
    indicator_weights: base_weights,
  }
  let profile_json = match @core.encode_weight_profile(profile) {
    Ok(s) => s
    Err(e) => fail("encode failed: \{e.code}")
  }

  // Before load_snapshot, returns SNAPSHOT_NOT_LOADED
  match @core.decode_core_error(@core.compute_map_deltas(profile_json, 2020, 2025)) {
    Ok(err) => assert_eq(err.code, "SNAPSHOT_NOT_LOADED")
    Err(e) => fail("expected SNAPSHOT_NOT_LOADED, got \{e.code}")
  }

  ignore(
    @core.load_snapshot(
      bridge_example_world_data_json,
      bridge_valid_manifest_json,
    ),
  )

  // Invalid year ordering (from_year >= to_year) returns INVALID_YEAR_RANGE
  match @core.decode_core_error(@core.compute_map_deltas(profile_json, 2025, 2020)) {
    Ok(err) => assert_eq(err.code, "INVALID_YEAR_RANGE")
    Err(e) => fail("expected INVALID_YEAR_RANGE for 2025->2020, got \{e.code}")
  }
  match @core.decode_core_error(@core.compute_map_deltas(profile_json, 2022, 2022)) {
    Ok(err) => assert_eq(err.code, "INVALID_YEAR_RANGE")
    Err(e) => fail("expected INVALID_YEAR_RANGE for 2022->2022, got \{e.code}")
  }
  match @core.decode_core_error(@core.compute_map_deltas(profile_json, 1800, 2025)) {
    Ok(err) => assert_eq(err.code, "INVALID_YEAR")
    Err(e) => fail("expected INVALID_YEAR, got \{e.code}")
  }

  // Valid range 2020 -> 2025: exact match with compute_entity_detail_for_year(2025) - (2020)
  let delta_raw_1 = @core.compute_map_deltas(profile_json, 2020, 2025)
  let delta_raw_2 = @core.compute_map_deltas(profile_json, 2020, 2025)
  // Determinism (OBL-01)
  assert_eq(delta_raw_1, delta_raw_2)

  let s20 = match
    @core.decode_score_outcome(
      @core.compute_entity_detail_for_year("DEU", profile_json, 2020),
    ) {
    Ok(@core.ScoreOutcome::Computed(s)) => s
    _ => fail("expected Computed for 2020")
  }
  let s25 = match
    @core.decode_score_outcome(
      @core.compute_entity_detail_for_year("DEU", profile_json, 2025),
    ) {
    Ok(@core.ScoreOutcome::Computed(s)) => s
    _ => fail("expected Computed for 2025")
  }

  match bridge_parse_json(delta_raw_1) {
    Array(arr) => {
      assert_eq(arr.length(), 1)
      match arr[0] {
        Object(obj) => {
          assert_eq(obj.get("type"), Some(Json::string("Computed")))
          match obj.get("delta") {
            Some(Object(d)) => {
              assert_eq(d.get("entity_id"), Some(Json::string("DEU")))
              assert_eq(d.get("from_year"), Some(Json::number(2020.0)))
              assert_eq(d.get("to_year"), Some(Json::number(2025.0)))
              match (d.get("from_score"), d.get("to_score"), d.get("delta")) {
                (Some(Number(fs, ..)), Some(Number(ts, ..)), Some(Number(dv, ..))) => {
                  assert_true(bridge_near(fs, s20.overall_score, 1.0e-12))
                  assert_true(bridge_near(ts, s25.overall_score, 1.0e-12))
                  assert_true(
                    bridge_near(dv, s25.overall_score - s20.overall_score, 1.0e-12),
                  )
                }
                _ => fail("expected numeric from_score, to_score, delta")
              }
              match d.get("domain_deltas") {
                Some(Object(dd)) => {
                  match dd.get("Economy") {
                    Some(Number(ev, ..)) => assert_true(ev > 2.0)
                    _ => fail("expected positive Economy domain delta")
                  }
                  match dd.get("RuleOfLawAndMedia") {
                    Some(Number(lv, ..)) => assert_true(lv < -2.0)
                    _ => fail("expected negative RuleOfLawAndMedia domain delta")
                  }
                }
                _ => fail("expected domain_deltas object")
              }
            }
            _ => fail("expected delta object")
          }
        }
        _ => fail("expected JSON object entry")
      }
    }
    _ => fail("expected JSON array from compute_map_deltas")
  }

  // Range 2019 -> 2025: 2019 has no observations -> must return InsufficientData (no imputation!)
  match bridge_parse_json(@core.compute_map_deltas(profile_json, 2019, 2025)) {
    Array(arr) => {
      assert_eq(arr.length(), 1)
      match arr[0] {
        Object(obj) => {
          assert_eq(obj.get("type"), Some(Json::string("InsufficientData")))
          assert_eq(obj.get("entity_id"), Some(Json::string("DEU")))
        }
        _ => fail("expected InsufficientData object for 2019->2025")
      }
    }
    _ => fail("expected array for 2019->2025")
  }
}
