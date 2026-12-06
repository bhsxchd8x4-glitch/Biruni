// Biruni — Whitebox Validation & OBL-06 Invariant Tests

///|
fn sample_sha256_a() -> String {
  "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
}

///|
fn sample_sha256_b() -> String {
  "7d865e959b2466918c9863afca942d0fb89d7c9ac0c99bafc3749504ded97730"
}

///|
fn sample_commit_sha() -> String {
  "0123456789abcdef0123456789abcdef01234567"
}

///|
fn valid_source_proof() -> VerificationRef {
  {
    tier: AnchoredSnapshot,
    payload: SourceUrlHash({
      source_url: "https://api.worldbank.org/v2/country/all/indicator/NY.GDP.PCAP.PP.CD",
      fetched_at_utc: "2026-12-06T00:04:50Z",
      payload_sha256: sample_sha256_b(),
    }),
  }
}

///|
fn valid_sig_proof() -> VerificationRef {
  {
    tier: SignedMultiSource,
    payload: CryptographicSignature({
      attester_id: "attester:stratanex-v1",
      algorithm: "ed25519",
      signature_hex: "deadbeef0123456789",
      signed_at_utc: "2026-12-06T00:10:00Z",
    }),
  }
}

///|
fn valid_zk_proof() -> VerificationRef {
  {
    tier: ZkAttested,
    payload: MidnightZk({
      network: "testnet",
      contract_id: "0xmidnight_contract_01",
      tx_ref: "0xtx_abc123",
      nullifier_hash: sample_sha256_a(),
      verified_rule_id: "co2_threshold_v1",
    }),
  }
}

///|
fn make_valid_indicator(id : String) -> IndicatorSpec {
  {
    id,
    domain: Economy,
    label: "Test Indicator",
    unit: "Unit",
    unit_scope: PerCapita,
    polarity: HigherIsBetter,
    transform: Linear,
    reliability: High,
    anchor_min: 10.0,
    anchor_max: 100.0,
    reference_mean: 50.0,
    reference_stddev: 15.0,
    publisher: "World Bank",
    license: "CC-BY-4.0",
    methodology_url: "https://example.org/method",
  }
}

///|
fn make_valid_claim(indicator_id : String, value : Double) -> Claim {
  {
    claim_id: "DEU:\{indicator_id}:2025",
    indicator_id,
    value,
    observed_year: 2025,
    history: [{ year: 2025, value }, { year: 2020, value: value - 5.0 }],
    proofs: [valid_source_proof()],
  }
}

///|
fn make_valid_snapshot() -> WorldSnapshot {
  {
    schema_version: "1.0.0",
    snapshot_id: "2026-12-06T00:00:00Z",
    reference_year: 2026,
    indicators: [make_valid_indicator("ind_b"), make_valid_indicator("ind_a")],
    entities: [
      {
        id: "USA",
        kind: Country,
        name: "United States",
        region: "North America",
        claims: [make_valid_claim("ind_b", 60.0)],
      },
      {
        id: "DEU",
        kind: Country,
        name: "Germany",
        region: "Europe & Central Asia",
        claims: [
          make_valid_claim("ind_b", 75.0),
          make_valid_claim("ind_a", 42.0),
        ],
      },
    ],
  }
}

///|
fn make_valid_manifest() -> Manifest {
  {
    schema_version: "1.0.0",
    snapshot_id: "2026-12-06T00:00:00Z",
    pipeline_commit_sha: sample_commit_sha(),
    artifacts: {
      world_data: {
        path: "data/world_data.json",
        sha256: sample_sha256_a(),
        byte_size: 4096,
        entity_count: 195,
        claim_count: 1720,
      },
      countries_geojson: {
        path: "data/countries.geojson",
        sha256: sample_sha256_b(),
        source: "Natural Earth 1:110m Admin 0 Countries (Public Domain)",
      },
    },
    upstream_sources: [
      {
        id: "worldbank_wdi",
        endpoint: "https://api.worldbank.org/v2/country/all/indicator/NY.GDP.PCAP.PP.CD",
        fetched_at_utc: "2026-12-06T00:04:50Z",
        raw_response_sha256: sample_sha256_b(),
        license: "CC-BY-4.0",
      },
    ],
    anchors: [
      {
        anchor_type: "git_commit",
        anchor_ref: "main@\{sample_commit_sha()}",
        anchored_at_utc: "2026-12-06T00:06:00Z",
      },
    ],
  }
}

///|
test "validate_snapshot canonicalizes sorted arrays" {
  let snap = make_valid_snapshot()
  match validate_snapshot(snap) {
    Ok(canon) => {
      assert_eq(canon.indicators[0].id, "ind_a")
      assert_eq(canon.indicators[1].id, "ind_b")
      assert_eq(canon.entities[0].id, "DEU")
      assert_eq(canon.entities[1].id, "USA")
      assert_eq(canon.entities[0].claims[0].indicator_id, "ind_a")
      assert_eq(canon.entities[0].claims[1].indicator_id, "ind_b")
      assert_eq(canon.entities[0].claims[0].history[0].year, 2020)
      assert_eq(canon.entities[0].claims[0].history[1].year, 2025)
    }
    Err(e) => fail("expected Ok, got Err: \{e.code} \{e.message}")
  }
}

///|
test "OBL-06 reject anchor_max <= anchor_min" {
  let base = make_valid_indicator("ind_bad")
  let eq_spec : IndicatorSpec = { ..base, anchor_min: 50.0, anchor_max: 50.0 }
  let snap_eq : WorldSnapshot = {
    schema_version: "1.0.0",
    snapshot_id: "2026-12-06T00:00:00Z",
    reference_year: 2026,
    indicators: [eq_spec],
    entities: [],
  }
  match validate_snapshot(snap_eq) {
    Err(e) => assert_eq(e.code, "INVALID_ANCHOR_RANGE")
    Ok(_) => fail("expected anchor_max == anchor_min to be rejected")
  }

  let lt_spec : IndicatorSpec = { ..base, anchor_min: 80.0, anchor_max: 20.0 }
  let snap_lt : WorldSnapshot = { ..snap_eq, indicators: [lt_spec] }
  match validate_snapshot(snap_lt) {
    Err(e) => assert_eq(e.code, "INVALID_ANCHOR_RANGE")
    Ok(_) => fail("expected anchor_max < anchor_min to be rejected")
  }
}

///|
test "OBL-06 reject reference_stddev <= 0.0" {
  let base = make_valid_indicator("ind_std")
  let zero_spec : IndicatorSpec = { ..base, reference_stddev: 0.0 }
  let snap_zero : WorldSnapshot = {
    schema_version: "1.0.0",
    snapshot_id: "2026-12-06T00:00:00Z",
    reference_year: 2026,
    indicators: [zero_spec],
    entities: [],
  }
  match validate_snapshot(snap_zero) {
    Err(e) => assert_eq(e.code, "INVALID_REFERENCE_STDDEV")
    Ok(_) => fail("expected reference_stddev == 0.0 to be rejected")
  }

  let neg_spec : IndicatorSpec = { ..base, reference_stddev: -2.5 }
  let snap_neg : WorldSnapshot = { ..snap_zero, indicators: [neg_spec] }
  match validate_snapshot(snap_neg) {
    Err(e) => assert_eq(e.code, "INVALID_REFERENCE_STDDEV")
    Ok(_) => fail("expected reference_stddev < 0.0 to be rejected")
  }
}

///|
test "OBL-06 reject Log10 with anchor_min <= 0.0" {
  let base = make_valid_indicator("ind_log")
  let log_zero : IndicatorSpec = {
    ..base,
    transform: Log10,
    anchor_min: 0.0,
    anchor_max: 100.0,
  }
  let snap : WorldSnapshot = {
    schema_version: "1.0.0",
    snapshot_id: "2026-12-06T00:00:00Z",
    reference_year: 2026,
    indicators: [log_zero],
    entities: [],
  }
  match validate_snapshot(snap) {
    Err(e) => assert_eq(e.code, "INVALID_LOG10_ANCHOR")
    Ok(_) => fail("expected Log10 with anchor_min == 0.0 to be rejected")
  }

  let log_neg : IndicatorSpec = { ..log_zero, anchor_min: -10.0 }
  match validate_snapshot({ ..snap, indicators: [log_neg] }) {
    Err(e) => assert_eq(e.code, "INVALID_LOG10_ANCHOR")
    Ok(_) => fail("expected Log10 with anchor_min < 0.0 to be rejected")
  }
}

///|
test "OBL-06 reject invalid TargetBand bounds" {
  let base = make_valid_indicator("ind_band")
  let inverted : IndicatorSpec = { ..base, polarity: TargetBand(5.0, 1.0) }
  let snap : WorldSnapshot = {
    schema_version: "1.0.0",
    snapshot_id: "2026-12-06T00:00:00Z",
    reference_year: 2026,
    indicators: [inverted],
    entities: [],
  }
  match validate_snapshot(snap) {
    Err(e) => assert_eq(e.code, "INVALID_TARGET_BAND")
    Ok(_) => fail("expected TargetBand(5.0, 1.0) to be rejected")
  }

  let nan_band : IndicatorSpec = {
    ..base,
    polarity: TargetBand(@double.not_a_number, 3.0),
  }
  match validate_snapshot({ ..snap, indicators: [nan_band] }) {
    Err(e) => assert_eq(e.code, "NON_FINITE_NUMBER")
    Ok(_) => fail("expected TargetBand with NaN to be rejected")
  }

  let inf_band : IndicatorSpec = {
    ..base,
    polarity: TargetBand(1.0, @double.infinity),
  }
  match validate_snapshot({ ..snap, indicators: [inf_band] }) {
    Err(e) => assert_eq(e.code, "NON_FINITE_NUMBER")
    Ok(_) => fail("expected TargetBand with Infinity to be rejected")
  }
}

///|
test "OBL-06 reject non-finite floats in indicators, claims, and history" {
  let base = make_valid_indicator("ind_nan")
  let snap_base : WorldSnapshot = {
    schema_version: "1.0.0",
    snapshot_id: "2026-12-06T00:00:00Z",
    reference_year: 2026,
    indicators: [base],
    entities: [],
  }

  match
    validate_snapshot({
      ..snap_base,
      indicators: [{ ..base, anchor_min: @double.not_a_number }],
    }) {
    Err(e) => assert_eq(e.code, "NON_FINITE_NUMBER")
    Ok(_) => fail("expected NaN anchor_min to be rejected")
  }

  match
    validate_snapshot({
      ..snap_base,
      indicators: [{ ..base, anchor_max: @double.infinity }],
    }) {
    Err(e) => assert_eq(e.code, "NON_FINITE_NUMBER")
    Ok(_) => fail("expected Infinity anchor_max to be rejected")
  }

  match
    validate_snapshot({
      ..snap_base,
      indicators: [{ ..base, reference_mean: @double.neg_infinity }],
    }) {
    Err(e) => assert_eq(e.code, "NON_FINITE_NUMBER")
    Ok(_) => fail("expected -Infinity reference_mean to be rejected")
  }

  let bad_claim_snap : WorldSnapshot = {
    ..snap_base,
    entities: [
      {
        id: "DEU",
        kind: Country,
        name: "Germany",
        region: "Europe",
        claims: [make_valid_claim("ind_nan", @double.not_a_number)],
      },
    ],
  }
  match validate_snapshot(bad_claim_snap) {
    Err(e) => assert_eq(e.code, "NON_FINITE_NUMBER")
    Ok(_) => fail("expected NaN claim value to be rejected")
  }

  let bad_hist_claim : Claim = {
    claim_id: "DEU:ind_nan:2025",
    indicator_id: "ind_nan",
    value: 50.0,
    observed_year: 2025,
    history: [{ year: 2022, value: @double.infinity }],
    proofs: [valid_source_proof()],
  }
  let bad_hist_snap : WorldSnapshot = {
    ..snap_base,
    entities: [
      {
        id: "DEU",
        kind: Country,
        name: "Germany",
        region: "Europe",
        claims: [bad_hist_claim],
      },
    ],
  }
  match validate_snapshot(bad_hist_snap) {
    Err(e) => assert_eq(e.code, "NON_FINITE_NUMBER")
    Ok(_) => fail("expected Infinity history value to be rejected")
  }
}

///|
test "OBL-06 reject duplicate ids and unknown claim indicator_id" {
  let ind = make_valid_indicator("ind_1")
  let dup_ind_snap : WorldSnapshot = {
    schema_version: "1.0.0",
    snapshot_id: "2026-12-06T00:00:00Z",
    reference_year: 2026,
    indicators: [ind, ind],
    entities: [],
  }
  match validate_snapshot(dup_ind_snap) {
    Err(e) => assert_eq(e.code, "DUPLICATE_INDICATOR_ID")
    Ok(_) => fail("expected duplicate indicator id to be rejected")
  }

  let ent : EntityRecord = {
    id: "DEU",
    kind: Country,
    name: "Germany",
    region: "Europe",
    claims: [make_valid_claim("ind_1", 40.0)],
  }
  let dup_ent_snap : WorldSnapshot = {
    ..dup_ind_snap,
    indicators: [ind],
    entities: [ent, ent],
  }
  match validate_snapshot(dup_ent_snap) {
    Err(e) => assert_eq(e.code, "DUPLICATE_ENTITY_ID")
    Ok(_) => fail("expected duplicate entity id to be rejected")
  }

  let dup_claim_ent : EntityRecord = {
    ..ent,
    claims: [
      make_valid_claim("ind_1", 40.0),
      make_valid_claim("ind_1", 45.0),
    ],
  }
  match validate_snapshot({ ..dup_ent_snap, entities: [dup_claim_ent] }) {
    Err(e) => assert_eq(e.code, "DUPLICATE_CLAIM_INDICATOR")
    Ok(_) => fail("expected duplicate claim indicator_id to be rejected")
  }

  let unknown_claim_ent : EntityRecord = {
    ..ent,
    claims: [make_valid_claim("does_not_exist", 40.0)],
  }
  match validate_snapshot({ ..dup_ent_snap, entities: [unknown_claim_ent] }) {
    Err(e) => assert_eq(e.code, "UNKNOWN_INDICATOR_ID")
    Ok(_) => fail("expected unknown indicator_id to be rejected")
  }
}

///|
test "validate_manifest enforces commit SHA and lowercase SHA-256" {
  let good = make_valid_manifest()
  match validate_manifest(good) {
    Ok(m) => assert_eq(m, good)
    Err(e) => fail("expected valid manifest to pass, got \{e.code}")
  }

  // Uppercase commit SHA must fail
  let upper_commit : Manifest = {
    ..good,
    pipeline_commit_sha: "0123456789ABCDEF0123456789abcdef01234567",
  }
  match validate_manifest(upper_commit) {
    Err(e) => assert_eq(e.code, "INVALID_HASH_FORMAT")
    Ok(_) => fail("expected uppercase commit SHA to be rejected")
  }

  // Short commit SHA must fail
  let short_commit : Manifest = { ..good, pipeline_commit_sha: "01234567" }
  match validate_manifest(short_commit) {
    Err(e) => assert_eq(e.code, "INVALID_HASH_FORMAT")
    Ok(_) => fail("expected short commit SHA to be rejected")
  }

  // Invalid world_data sha256 must fail
  let bad_wd : Manifest = {
    ..good,
    artifacts: {
      ..good.artifacts,
      world_data: {
        ..good.artifacts.world_data,
        sha256: "REPLACE_WITH_ACTUAL_SHA256",
      },
    },
  }
  match validate_manifest(bad_wd) {
    Err(e) => assert_eq(e.code, "INVALID_HASH_FORMAT")
    Ok(_) => fail("expected placeholder world_data sha256 to be rejected")
  }

  // Invalid countries_geojson sha256 must fail
  let bad_geo : Manifest = {
    ..good,
    artifacts: {
      ..good.artifacts,
      countries_geojson: {
        ..good.artifacts.countries_geojson,
        sha256: "not-a-sha",
      },
    },
  }
  match validate_manifest(bad_geo) {
    Err(e) => assert_eq(e.code, "INVALID_HASH_FORMAT")
    Ok(_) => fail("expected invalid countries_geojson sha256 to be rejected")
  }

  // Invalid upstream source sha256 must fail
  let bad_src : Manifest = {
    ..good,
    upstream_sources: [
      { ..good.upstream_sources[0], raw_response_sha256: "ZZZZ" },
    ],
  }
  match validate_manifest(bad_src) {
    Err(e) => assert_eq(e.code, "INVALID_HASH_FORMAT")
    Ok(_) => fail("expected invalid upstream raw_response_sha256 to be rejected")
  }
}

///|
test "OBL-06 trust_tier_rank and filter_eligible_claims" {
  assert_eq(trust_tier_rank(Raw), 0)
  assert_eq(trust_tier_rank(AnchoredSnapshot), 1)
  assert_eq(trust_tier_rank(SignedMultiSource), 2)
  assert_eq(trust_tier_rank(ZkAttested), 3)

  let claim_empty : Claim = {
    ..make_valid_claim("ind_empty", 10.0),
    proofs: [],
  }
  let claim_raw : Claim = {
    ..make_valid_claim("ind_raw", 20.0),
    proofs: [
      {
        tier: Raw,
        payload: SourceUrlHash({
          source_url: "https://example.org",
          fetched_at_utc: "2026-12-06T00:00:00Z",
          payload_sha256: sample_sha256_a(),
        }),
      },
    ],
  }
  let claim_raw_tainted : Claim = {
    ..make_valid_claim("ind_tainted", 25.0),
    proofs: [
      valid_source_proof(),
      {
        tier: Raw,
        payload: SourceUrlHash({
          source_url: "https://example.org",
          fetched_at_utc: "2026-12-06T00:00:00Z",
          payload_sha256: sample_sha256_a(),
        }),
      },
    ],
  }
  let claim_mismatch_1 : Claim = {
    ..make_valid_claim("ind_mis1", 30.0),
    proofs: [
      {
        tier: AnchoredSnapshot,
        payload: valid_sig_proof().payload,
      },
    ],
  }
  let claim_mismatch_2 : Claim = {
    ..make_valid_claim("ind_mis2", 31.0),
    proofs: [
      {
        tier: SignedMultiSource,
        payload: valid_source_proof().payload,
      },
    ],
  }
  let claim_mismatch_3 : Claim = {
    ..make_valid_claim("ind_mis3", 32.0),
    proofs: [
      {
        tier: ZkAttested,
        payload: valid_sig_proof().payload,
      },
    ],
  }
  let claim_t1 : Claim = {
    ..make_valid_claim("ind_t1", 40.0),
    proofs: [valid_source_proof()],
  }
  let claim_t2 : Claim = {
    ..make_valid_claim("ind_t2", 50.0),
    proofs: [valid_source_proof(), valid_sig_proof()],
  }
  let claim_t3 : Claim = {
    ..make_valid_claim("ind_t3", 60.0),
    proofs: [valid_source_proof(), valid_sig_proof(), valid_zk_proof()],
  }

  let all_claims = [
    claim_empty, claim_raw, claim_raw_tainted, claim_mismatch_1,
    claim_mismatch_2, claim_mismatch_3, claim_t1, claim_t2, claim_t3,
  ]

  // Even if caller asks for Raw, Raw/empty/mismatched claims are strictly excluded
  let at_raw = filter_eligible_claims(all_claims, Raw)
  assert_eq(at_raw.length(), 3)
  assert_eq(at_raw[0].indicator_id, "ind_t1")
  assert_eq(at_raw[1].indicator_id, "ind_t2")
  assert_eq(at_raw[2].indicator_id, "ind_t3")

  let at_t1 = filter_eligible_claims(all_claims, AnchoredSnapshot)
  assert_eq(at_t1.length(), 3)

  let at_t2 = filter_eligible_claims(all_claims, SignedMultiSource)
  assert_eq(at_t2.length(), 2)
  assert_eq(at_t2[0].indicator_id, "ind_t2")
  assert_eq(at_t2[1].indicator_id, "ind_t3")

  let at_t3 = filter_eligible_claims(all_claims, ZkAttested)
  assert_eq(at_t3.length(), 1)
  assert_eq(at_t3[0].indicator_id, "ind_t3")
}

///|
test "is_valid_proof enforces 64-char lowercase hex payload_sha256 on SourceUrlHash" {
  assert_true(is_valid_proof(valid_source_proof()))

  let placeholder_proof : VerificationRef = {
    tier: AnchoredSnapshot,
    payload: SourceUrlHash({
      source_url: "https://example.org/data.json",
      fetched_at_utc: "2026-12-06T00:00:00Z",
      payload_sha256: "REPLACE_WITH_ACTUAL_SHA256",
    }),
  }
  assert_false(is_valid_proof(placeholder_proof))

  let uppercase_proof : VerificationRef = {
    tier: AnchoredSnapshot,
    payload: SourceUrlHash({
      source_url: "https://example.org/data.json",
      fetched_at_utc: "2026-12-06T00:00:00Z",
      payload_sha256: "E3B0C44298FC1C149AFBF4C8996FB92427AE41E4649B934CA495991B7852B855",
    }),
  }
  assert_false(is_valid_proof(uppercase_proof))

  let short_proof : VerificationRef = {
    tier: AnchoredSnapshot,
    payload: SourceUrlHash({
      source_url: "https://example.org/data.json",
      fetched_at_utc: "2026-12-06T00:00:00Z",
      payload_sha256: "deadbeef",
    }),
  }
  assert_false(is_valid_proof(short_proof))

  let claim_bad_hash : Claim = {
    ..make_valid_claim("ind_bad_hash", 50.0),
    proofs: [placeholder_proof],
  }
  assert_eq(filter_eligible_claims([claim_bad_hash], AnchoredSnapshot).length(), 0)
}

///|
test "validate_manifest enforces allowed anchor_type values" {
  let good = make_valid_manifest()

  // All three documented anchor types must pass
  let multi_anchors : Manifest = {
    ..good,
    anchors: [
      {
        anchor_type: "git_commit",
        anchor_ref: "main@\{sample_commit_sha()}",
        anchored_at_utc: "2026-12-06T00:06:00Z",
      },
      {
        anchor_type: "ipfs_cid",
        anchor_ref: "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi",
        anchored_at_utc: "2026-12-06T00:06:10Z",
      },
      {
        anchor_type: "midnight_tx",
        anchor_ref: "0xmidnight_tx_001",
        anchored_at_utc: "2026-12-06T00:06:20Z",
      },
    ],
  }
  match validate_manifest(multi_anchors) {
    Ok(m) => assert_eq(m.anchors.length(), 3)
    Err(e) => fail("expected all valid anchor types to pass, got \{e.code}")
  }

  // Unknown anchor type must be rejected
  let bad_anchor_type : Manifest = {
    ..good,
    anchors: [
      {
        anchor_type: "unknown_anchor",
        anchor_ref: "ref-1",
        anchored_at_utc: "2026-12-06T00:06:00Z",
      },
    ],
  }
  match validate_manifest(bad_anchor_type) {
    Err(e) => {
      assert_eq(e.code, "INVALID_ANCHOR_TYPE")
      assert_eq(e.path, Some("$.anchors[0].type"))
    }
    Ok(_) => fail("expected unknown anchor_type to be rejected")
  }

  // Blank anchor type must be rejected
  let blank_anchor_type : Manifest = {
    ..good,
    anchors: [
      {
        anchor_type: "   ",
        anchor_ref: "ref-1",
        anchored_at_utc: "2026-12-06T00:06:00Z",
      },
    ],
  }
  match validate_manifest(blank_anchor_type) {
    Err(e) => assert_eq(e.code, "INVALID_ANCHOR_TYPE")
    Ok(_) => fail("expected blank anchor_type to be rejected")
  }
}
