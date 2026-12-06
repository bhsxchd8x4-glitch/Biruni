// Biruni — Snapshot, Manifest & Trust-Tier Validation (OBL-06)
// Pure, deterministic, I/O-free validation and canonicalization.

///|
fn make_core_error(
  code : String,
  message : String,
  path : String?,
) -> CoreError {
  { code, message, path }
}

///|
/// Checks whether `s` consists strictly of `expected_len` lowercase hex characters (`0-9`, `a-f`).
pub fn is_lowercase_hex(s : String, expected_len : Int) -> Bool {
  if s.length() != expected_len {
    return false
  }
  s.all(fn(c) { (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') })
}

///|
/// Numeric ordering rank for `TrustTier` (OBL-06).
pub fn trust_tier_rank(tier : TrustTier) -> Int {
  match tier {
    Raw => 0
    AnchoredSnapshot => 1
    SignedMultiSource => 2
    ZkAttested => 3
  }
}

///|
/// Validates that a single `VerificationRef` is non-Raw, has a matching tier/payload pair,
/// has non-blank required proof fields, and enforces a 64-char lowercase hex SHA-256 on
/// `SourceUrlHash.payload_sha256` (matching `@biruni/schema`).
pub fn is_valid_proof(proof : VerificationRef) -> Bool {
  match (proof.tier, proof.payload) {
    (AnchoredSnapshot, SourceUrlHash(p)) =>
      !p.source_url.is_blank() &&
      !p.fetched_at_utc.is_blank() &&
      is_lowercase_hex(p.payload_sha256, 64)
    (SignedMultiSource, CryptographicSignature(p)) =>
      !p.attester_id.is_blank() &&
      !p.algorithm.is_blank() &&
      !p.signature_hex.is_blank() &&
      !p.signed_at_utc.is_blank()
    (ZkAttested, MidnightZk(p)) =>
      !p.network.is_blank() &&
      !p.contract_id.is_blank() &&
      !p.tx_ref.is_blank() &&
      !p.nullifier_hash.is_blank() &&
      !p.verified_rule_id.is_blank()
    _ => false
  }
}

///|
/// Returns the highest valid non-Raw `TrustTier` across `proofs`, or `None` if no valid proof exists
/// or if any proof carries `TrustTier::Raw`.
pub fn highest_valid_trust_tier(
  proofs : Array[VerificationRef],
) -> TrustTier? {
  if proofs.is_empty() {
    return None
  }
  let mut best : TrustTier? = None
  let mut best_rank = 0
  for proof in proofs {
    if proof.tier == Raw {
      return None
    }
    if is_valid_proof(proof) {
      let rank = trust_tier_rank(proof.tier)
      if rank > best_rank {
        best_rank = rank
        best = Some(proof.tier)
      }
    }
  }
  best
}

///|
/// Filters claims according to OBL-06:
/// - Rejects any claim with empty `proofs`.
/// - Rejects any claim containing a `TrustTier::Raw` proof.
/// - Rejects any claim whose highest valid proof tier (with matching tier/payload) is below
///   `min_trust_tier` (and never below `AnchoredSnapshot`).
pub fn filter_eligible_claims(
  claims : Array[Claim],
  min_trust_tier : TrustTier,
) -> Array[Claim] {
  let raw_required = trust_tier_rank(min_trust_tier)
  let required_rank = if raw_required < 1 { 1 } else { raw_required }
  let eligible : Array[Claim] = []
  for claim in claims {
    match highest_valid_trust_tier(claim.proofs) {
      Some(best_tier) =>
        if trust_tier_rank(best_tier) >= required_rank {
          eligible.push(claim)
        }
      None => ()
    }
  }
  eligible
}

///|
/// Validates all OBL-06 snapshot invariants and returns a canonicalized `WorldSnapshot`
/// with deterministically sorted `indicators`, `entities`, `claims`, and `history` (OBL-02).
pub fn validate_snapshot(
  snapshot : WorldSnapshot,
) -> Result[WorldSnapshot, CoreError] {
  if snapshot.schema_version.is_blank() {
    return Err(
      make_core_error(
        "INVALID_SNAPSHOT_FIELD",
        "schema_version must not be empty",
        Some("$.schema_version"),
      ),
    )
  }
  if snapshot.snapshot_id.is_blank() {
    return Err(
      make_core_error(
        "INVALID_SNAPSHOT_FIELD",
        "snapshot_id must not be empty",
        Some("$.snapshot_id"),
      ),
    )
  }

  let sorted_indicators = snapshot.indicators.copy()
  sorted_indicators.sort_by(fn(a, b) { a.id.compare(b.id) })

  let indicator_ids : Map[String, Bool] = Map([])
  for spec in sorted_indicators {
    let base_path = "$.indicators[\{spec.id}]"
    if spec.id.is_blank() {
      return Err(
        make_core_error(
          "INVALID_INDICATOR_ID",
          "indicator id must not be empty",
          Some("$.indicators"),
        ),
      )
    }
    if indicator_ids.contains(spec.id) {
      return Err(
        make_core_error(
          "DUPLICATE_INDICATOR_ID",
          "duplicate indicator id: \{spec.id}",
          Some(base_path),
        ),
      )
    }
    if !spec.anchor_min.is_finite() {
      return Err(
        make_core_error(
          "NON_FINITE_NUMBER",
          "anchor_min must be finite",
          Some("\{base_path}.anchor_min"),
        ),
      )
    }
    if !spec.anchor_max.is_finite() {
      return Err(
        make_core_error(
          "NON_FINITE_NUMBER",
          "anchor_max must be finite",
          Some("\{base_path}.anchor_max"),
        ),
      )
    }
    if !spec.reference_mean.is_finite() {
      return Err(
        make_core_error(
          "NON_FINITE_NUMBER",
          "reference_mean must be finite",
          Some("\{base_path}.reference_mean"),
        ),
      )
    }
    if !spec.reference_stddev.is_finite() {
      return Err(
        make_core_error(
          "NON_FINITE_NUMBER",
          "reference_stddev must be finite",
          Some("\{base_path}.reference_stddev"),
        ),
      )
    }
    if spec.anchor_max <= spec.anchor_min {
      return Err(
        make_core_error(
          "INVALID_ANCHOR_RANGE",
          "anchor_max must be strictly greater than anchor_min",
          Some("\{base_path}.anchor_max"),
        ),
      )
    }
    if spec.reference_stddev <= 0.0 {
      return Err(
        make_core_error(
          "INVALID_REFERENCE_STDDEV",
          "reference_stddev must be strictly greater than 0.0",
          Some("\{base_path}.reference_stddev"),
        ),
      )
    }
    if spec.transform == Log10 && spec.anchor_min <= 0.0 {
      return Err(
        make_core_error(
          "INVALID_LOG10_ANCHOR",
          "Log10 indicator requires anchor_min > 0.0",
          Some("\{base_path}.anchor_min"),
        ),
      )
    }
    match spec.polarity {
      TargetBand(low, high) => {
        if !low.is_finite() || !high.is_finite() {
          return Err(
            make_core_error(
              "NON_FINITE_NUMBER",
              "TargetBand bounds must be finite",
              Some("\{base_path}.polarity"),
            ),
          )
        }
        if low > high {
          return Err(
            make_core_error(
              "INVALID_TARGET_BAND",
              "TargetBand requires low <= high",
              Some("\{base_path}.polarity"),
            ),
          )
        }
      }
      HigherIsBetter | LowerIsBetter => ()
    }
    indicator_ids.set(spec.id, true)
  }

  let sorted_entities = snapshot.entities.copy()
  sorted_entities.sort_by(fn(a, b) { a.id.compare(b.id) })

  let entity_ids : Map[String, Bool] = Map([])
  let canonical_entities : Array[EntityRecord] = []
  for entity in sorted_entities {
    let entity_path = "$.entities[\{entity.id}]"
    if entity.id.is_blank() {
      return Err(
        make_core_error(
          "INVALID_ENTITY_ID",
          "entity id must not be empty",
          Some("$.entities"),
        ),
      )
    }
    if entity_ids.contains(entity.id) {
      return Err(
        make_core_error(
          "DUPLICATE_ENTITY_ID",
          "duplicate entity id: \{entity.id}",
          Some(entity_path),
        ),
      )
    }
    entity_ids.set(entity.id, true)

    let sorted_claims = entity.claims.copy()
    sorted_claims.sort_by(fn(a, b) { a.indicator_id.compare(b.indicator_id) })

    let seen_indicators : Map[String, Bool] = Map([])
    let canonical_claims : Array[Claim] = []
    for claim in sorted_claims {
      let claim_path = "\{entity_path}.claims[\{claim.indicator_id}]"
      if claim.indicator_id.is_blank() {
        return Err(
          make_core_error(
            "INVALID_CLAIM_INDICATOR",
            "claim indicator_id must not be empty",
            Some("\{entity_path}.claims"),
          ),
        )
      }
      if seen_indicators.contains(claim.indicator_id) {
        return Err(
          make_core_error(
            "DUPLICATE_CLAIM_INDICATOR",
            "duplicate claim for indicator \{claim.indicator_id} in entity \{entity.id}",
            Some(claim_path),
          ),
        )
      }
      if !indicator_ids.contains(claim.indicator_id) {
        return Err(
          make_core_error(
            "UNKNOWN_INDICATOR_ID",
            "claim references unknown indicator_id: \{claim.indicator_id}",
            Some(claim_path),
          ),
        )
      }
      if !claim.value.is_finite() {
        return Err(
          make_core_error(
            "NON_FINITE_NUMBER",
            "claim value must be finite",
            Some("\{claim_path}.value"),
          ),
        )
      }
      seen_indicators.set(claim.indicator_id, true)

      let sorted_history = claim.history.copy()
      sorted_history.sort_by(fn(a, b) {
        let cmp = a.year.compare(b.year)
        if cmp != 0 {
          cmp
        } else {
          a.value.total_compare(b.value)
        }
      })
      for i, pt in sorted_history {
        if !pt.value.is_finite() {
          return Err(
            make_core_error(
              "NON_FINITE_NUMBER",
              "historical point value must be finite",
              Some("\{claim_path}.history[\{i}].value"),
            ),
          )
        }
      }

      canonical_claims.push({
        claim_id: claim.claim_id,
        indicator_id: claim.indicator_id,
        value: claim.value,
        observed_year: claim.observed_year,
        history: sorted_history,
        proofs: claim.proofs.copy(),
      })
    }

    canonical_entities.push({
      id: entity.id,
      kind: entity.kind,
      name: entity.name,
      region: entity.region,
      claims: canonical_claims,
    })
  }

  Ok({
    schema_version: snapshot.schema_version,
    snapshot_id: snapshot.snapshot_id,
    reference_year: snapshot.reference_year,
    indicators: sorted_indicators,
    entities: canonical_entities,
  })
}

///|
fn require_non_blank(
  value : String,
  field : String,
  path : String,
) -> Result[Unit, CoreError] {
  if value.is_blank() {
    Err(
      make_core_error(
        "INVALID_MANIFEST_FIELD",
        "\{field} must not be empty",
        Some(path),
      ),
    )
  } else {
    Ok(())
  }
}

///|
/// Validates required fields, 40-char lowercase hex commit SHA, and 64-char lowercase hex
/// SHA-256 digests on a `Manifest`.
pub fn validate_manifest(manifest : Manifest) -> Result[Manifest, CoreError] {
  match
    require_non_blank(
      manifest.schema_version,
      "schema_version",
      "$.schema_version",
    ) {
    Err(e) => return Err(e)
    Ok(_) => ()
  }
  match
    require_non_blank(manifest.snapshot_id, "snapshot_id", "$.snapshot_id") {
    Err(e) => return Err(e)
    Ok(_) => ()
  }
  if !is_lowercase_hex(manifest.pipeline_commit_sha, 40) {
    return Err(
      make_core_error(
        "INVALID_HASH_FORMAT",
        "pipeline_commit_sha must be a 40-char lowercase hex string",
        Some("$.pipeline_commit_sha"),
      ),
    )
  }

  let wd = manifest.artifacts.world_data
  match
    require_non_blank(
      wd.path,
      "artifacts.world_data.path",
      "$.artifacts.world_data.path",
    ) {
    Err(e) => return Err(e)
    Ok(_) => ()
  }
  if !is_lowercase_hex(wd.sha256, 64) {
    return Err(
      make_core_error(
        "INVALID_HASH_FORMAT",
        "artifacts.world_data.sha256 must be a 64-char lowercase hex SHA-256",
        Some("$.artifacts.world_data.sha256"),
      ),
    )
  }
  if wd.byte_size < 0 {
    return Err(
      make_core_error(
        "INVALID_MANIFEST_FIELD",
        "artifacts.world_data.byte_size must be non-negative",
        Some("$.artifacts.world_data.byte_size"),
      ),
    )
  }
  if wd.entity_count < 0 {
    return Err(
      make_core_error(
        "INVALID_MANIFEST_FIELD",
        "artifacts.world_data.entity_count must be non-negative",
        Some("$.artifacts.world_data.entity_count"),
      ),
    )
  }
  if wd.claim_count < 0 {
    return Err(
      make_core_error(
        "INVALID_MANIFEST_FIELD",
        "artifacts.world_data.claim_count must be non-negative",
        Some("$.artifacts.world_data.claim_count"),
      ),
    )
  }

  let geo = manifest.artifacts.countries_geojson
  match
    require_non_blank(
      geo.path,
      "artifacts.countries_geojson.path",
      "$.artifacts.countries_geojson.path",
    ) {
    Err(e) => return Err(e)
    Ok(_) => ()
  }
  if !is_lowercase_hex(geo.sha256, 64) {
    return Err(
      make_core_error(
        "INVALID_HASH_FORMAT",
        "artifacts.countries_geojson.sha256 must be a 64-char lowercase hex SHA-256",
        Some("$.artifacts.countries_geojson.sha256"),
      ),
    )
  }
  match
    require_non_blank(
      geo.source,
      "artifacts.countries_geojson.source",
      "$.artifacts.countries_geojson.source",
    ) {
    Err(e) => return Err(e)
    Ok(_) => ()
  }

  for i, src in manifest.upstream_sources {
    let base = "$.upstream_sources[\{i}]"
    match require_non_blank(src.id, "id", "\{base}.id") {
      Err(e) => return Err(e)
      Ok(_) => ()
    }
    match require_non_blank(src.endpoint, "endpoint", "\{base}.endpoint") {
      Err(e) => return Err(e)
      Ok(_) => ()
    }
    match
      require_non_blank(
        src.fetched_at_utc,
        "fetched_at_utc",
        "\{base}.fetched_at_utc",
      ) {
      Err(e) => return Err(e)
      Ok(_) => ()
    }
    if !is_lowercase_hex(src.raw_response_sha256, 64) {
      return Err(
        make_core_error(
          "INVALID_HASH_FORMAT",
          "raw_response_sha256 must be a 64-char lowercase hex SHA-256",
          Some("\{base}.raw_response_sha256"),
        ),
      )
    }
    match require_non_blank(src.license, "license", "\{base}.license") {
      Err(e) => return Err(e)
      Ok(_) => ()
    }
  }

  for i, anchor in manifest.anchors {
    let base = "$.anchors[\{i}]"
    match anchor.anchor_type {
      "git_commit" | "ipfs_cid" | "midnight_tx" => ()
      _ =>
        return Err(
          make_core_error(
            "INVALID_ANCHOR_TYPE",
            "anchor type must be one of 'git_commit', 'ipfs_cid', or 'midnight_tx'",
            Some("\{base}.type"),
          ),
        )
    }
    match require_non_blank(anchor.anchor_ref, "ref", "\{base}.ref") {
      Err(e) => return Err(e)
      Ok(_) => ()
    }
    match
      require_non_blank(
        anchor.anchored_at_utc,
        "anchored_at_utc",
        "\{base}.anchored_at_utc",
      ) {
      Err(e) => return Err(e)
      Ok(_) => ()
    }
  }

  Ok(manifest)
}
