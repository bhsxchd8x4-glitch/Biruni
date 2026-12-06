// Biruni — Wasm/JS Bridge Contract (MoonBit 1.0 RC1)
// Implements the JSON-encoded FFI surface defined in docs/architecture.md §4
// and packages/schema/src/bridge.ts (`RawCoreBridge`).

///|
/// Module-level immutable snapshot cache populated by `load_snapshot`.
let loaded_snapshot : Ref[WorldSnapshot?] = Ref(None)

///|
/// Clears the cached snapshot in module memory (primarily for isolated unit tests).
pub fn reset_loaded_snapshot() -> Unit {
  loaded_snapshot.val = None
}

///|
fn snapshot_summary_to_json(summary : SnapshotSummary) -> Json {
  let obj : Map[String, Json] = Map([])
  obj.set("schema_version", Json::string(summary.schema_version))
  obj.set("snapshot_id", Json::string(summary.snapshot_id))
  obj.set("reference_year", Json::number(summary.reference_year.to_double()))
  obj.set("indicator_count", Json::number(summary.indicator_count.to_double()))
  obj.set("entity_count", Json::number(summary.entity_count.to_double()))
  obj.set("claim_count", Json::number(summary.claim_count.to_double()))
  obj.set("world_data_sha256", Json::string(summary.world_data_sha256))
  Json::object(obj)
}

///|
fn core_error_to_json(err : CoreError) -> Json {
  let obj : Map[String, Json] = Map([])
  obj.set("code", Json::string(err.code))
  obj.set("message", Json::string(err.message))
  obj.set("path", optional_string_to_json(err.path))
  Json::object(obj)
}

///|
fn format_load_snapshot_ok(summary : SnapshotSummary) -> String {
  let obj : Map[String, Json] = Map([])
  obj.set("ok", Json::boolean(true))
  obj.set("value", snapshot_summary_to_json(summary))
  Json::object(obj).stringify()
}

///|
fn format_load_snapshot_err(err : CoreError) -> String {
  let obj : Map[String, Json] = Map([])
  obj.set("ok", Json::boolean(false))
  obj.set("error", core_error_to_json(err))
  Json::object(obj).stringify()
}

///|
/// Binary search over canonically sorted `snapshot.entities` (sorted ascending by `id`).
fn find_entity_by_id(
  entities : Array[EntityRecord],
  entity_id : String,
) -> EntityRecord? {
  let mut lo = 0
  let mut hi = entities.length()
  while lo < hi {
    let mid = lo + (hi - lo) / 2
    let cmp = entities[mid].id.compare(entity_id)
    if cmp == 0 {
      return Some(entities[mid])
    } else if cmp < 0 {
      lo = mid + 1
    } else {
      hi = mid
    }
  }
  None
}

///|
/// Decodes and validates a `WorldSnapshot` and its `Manifest`, verifies cross-document
/// consistency (`schema_version` and `snapshot_id`), caches the canonical snapshot in
/// module memory, and returns a canonical JSON `LoadSnapshotResult`:
/// - Success: `{"ok":true,"value":{...SnapshotSummary...}}`
/// - Failure: `{"ok":false,"error":{...CoreError...}}`
#export_name("load_snapshot")
pub fn load_snapshot(
  snapshot_json : String,
  manifest_json : String,
) -> String {
  let raw_snapshot = match decode_world_snapshot(snapshot_json) {
    Ok(s) => s
    Err(e) => return format_load_snapshot_err(e)
  }
  let canonical_snapshot = match validate_snapshot(raw_snapshot) {
    Ok(s) => s
    Err(e) => return format_load_snapshot_err(e)
  }
  let raw_manifest = match decode_manifest(manifest_json) {
    Ok(m) => m
    Err(e) => return format_load_snapshot_err(e)
  }
  let valid_manifest = match validate_manifest(raw_manifest) {
    Ok(m) => m
    Err(e) => return format_load_snapshot_err(e)
  }

  if canonical_snapshot.schema_version != valid_manifest.schema_version {
    return format_load_snapshot_err(
      make_core_error(
        "SCHEMA_VERSION_MISMATCH",
        "snapshot schema_version (\{canonical_snapshot.schema_version}) does not match manifest schema_version (\{valid_manifest.schema_version})",
        Some("$.schema_version"),
      ),
    )
  }
  if canonical_snapshot.snapshot_id != valid_manifest.snapshot_id {
    return format_load_snapshot_err(
      make_core_error(
        "SNAPSHOT_ID_MISMATCH",
        "snapshot snapshot_id (\{canonical_snapshot.snapshot_id}) does not match manifest snapshot_id (\{valid_manifest.snapshot_id})",
        Some("$.snapshot_id"),
      ),
    )
  }

  let mut claim_count = 0
  for entity in canonical_snapshot.entities {
    claim_count = claim_count + entity.claims.length()
  }

  loaded_snapshot.val = Some(canonical_snapshot)

  let summary : SnapshotSummary = {
    schema_version: canonical_snapshot.schema_version,
    snapshot_id: canonical_snapshot.snapshot_id,
    reference_year: canonical_snapshot.reference_year,
    indicator_count: canonical_snapshot.indicators.length(),
    entity_count: canonical_snapshot.entities.length(),
    claim_count,
    world_data_sha256: valid_manifest.artifacts.world_data.sha256,
  }
  format_load_snapshot_ok(summary)
}

///|
/// Computes deterministic `ScoreOutcome`s for every entity in the cached snapshot using
/// the provided JSON-encoded `WeightProfile`.
/// - On valid calls: returns canonical JSON `Array[ScoreOutcome]` matching `ScoreOutcomesSchema`.
/// - If no snapshot is loaded or `profile_json` fails decoding/validation: returns a
///   canonical JSON-encoded `CoreError` object (`CoreErrorSchema`) so the TypeScript
///   wrapper can detect and surface structured errors cleanly before Zod array parsing.
#export_name("compute_all_scores")
pub fn compute_all_scores(profile_json : String) -> String {
  let snapshot = match loaded_snapshot.val {
    Some(s) => s
    None =>
      return format_core_error_json(
        make_core_error(
          "SNAPSHOT_NOT_LOADED",
          "no snapshot has been loaded; call load_snapshot first",
          None,
        ),
      )
  }
  let raw_profile = match decode_weight_profile(profile_json) {
    Ok(p) => p
    Err(e) => return format_core_error_json(e)
  }
  let valid_profile = match validate_weight_profile(raw_profile) {
    Ok(p) => p
    Err(e) => return format_core_error_json(e)
  }
  let outcomes = score_all_entities(snapshot, valid_profile)
  match encode_score_outcomes(outcomes) {
    Ok(encoded) => encoded
    Err(e) => format_core_error_json(e)
  }
}

///|
/// Computes the deterministic Glass-Box `ScoreOutcome` (including full `IndicatorBreakdown`
/// traces, trends, and `VerificationRef` proofs) for a single entity in the cached snapshot.
/// - On valid calls with an existing entity: returns canonical JSON `ScoreOutcome` (`ScoreOutcomeSchema`).
/// - If `entity_id` is non-blank but not present in the snapshot: returns canonical JSON
///   `ScoreOutcome::InsufficientData(entity_id, InsufficientReason::NoValidClaims)`.
/// - If no snapshot is loaded, `entity_id` is blank, or `profile_json` fails decoding/validation:
///   returns a canonical JSON-encoded `CoreError` object (`CoreErrorSchema`).
#export_name("compute_entity_detail")
pub fn compute_entity_detail(
  entity_id : String,
  profile_json : String,
) -> String {
  let snapshot = match loaded_snapshot.val {
    Some(s) => s
    None =>
      return format_core_error_json(
        make_core_error(
          "SNAPSHOT_NOT_LOADED",
          "no snapshot has been loaded; call load_snapshot first",
          None,
        ),
      )
  }
  if entity_id.is_blank() {
    return format_core_error_json(
      make_core_error(
        "INVALID_ENTITY_ID",
        "entity_id must not be empty",
        Some("$.entity_id"),
      ),
    )
  }
  let raw_profile = match decode_weight_profile(profile_json) {
    Ok(p) => p
    Err(e) => return format_core_error_json(e)
  }
  let valid_profile = match validate_weight_profile(raw_profile) {
    Ok(p) => p
    Err(e) => return format_core_error_json(e)
  }
  let outcome : ScoreOutcome = match
    find_entity_by_id(snapshot.entities, entity_id) {
    Some(entity) => score_entity(snapshot, entity, valid_profile)
    None => InsufficientData(entity_id, NoValidClaims)
  }
  match encode_score_outcome(outcome) {
    Ok(encoded) => encoded
    Err(e) => format_core_error_json(e)
  }
}

///|
/// Returns the 4 documented v1 perspective presets as canonical JSON `Array[WeightProfile]`
/// matching `WeightProfilesSchema`.
#export_name("get_presets")
pub fn get_presets() -> String {
  match encode_weight_profiles(default_presets()) {
    Ok(encoded) => encoded
    Err(e) => format_core_error_json(e)
  }
}
