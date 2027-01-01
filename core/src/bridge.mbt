// Biruni — Wasm/JS Bridge Contract (MoonBit 1.0 RC1)
// Implements the JSON-encoded FFI surface defined in docs/architecture.md §4
// and packages/schema/src/bridge.ts (`RawCoreBridge`).

///|
priv struct CachedClaimMetrics {
  indicator_idx : Int
  domain : Domain
  anchored_score : Double
  ln_anchored_score : Double
  zscore_value : Double
  freshness : Double
  norm_delta : Double?
  highest_tier : TrustTier
}

///|
priv struct CachedEntityMetrics {
  id : String
  claims : Array[CachedClaimMetrics]
}

///|
priv struct CachedSnapshotIndex {
  indicator_ids : Array[String]
  entities : Array[CachedEntityMetrics]
}

///|
/// Module-level immutable snapshot cache populated by `load_snapshot`.
let loaded_snapshot : Ref[WorldSnapshot?] = Ref(None)

///|
/// Precomputed profile-independent per-claim metrics for `< 16 ms` live map scoring.
let loaded_snapshot_index : Ref[CachedSnapshotIndex?] = Ref(None)

///|
/// Lazily cached per-year precomputed indexes for `< 16 ms` Time-Machine scrubbing.
let loaded_year_indexes : Ref[Map[Int, CachedSnapshotIndex]] = Ref(Map([]))

///|
/// Clears the cached snapshot in module memory (primarily for isolated unit tests).
pub fn reset_loaded_snapshot() -> Unit {
  loaded_snapshot.val = None
  loaded_snapshot_index.val = None
  loaded_year_indexes.val = Map([])
}

///|
fn build_snapshot_index(snapshot : WorldSnapshot) -> CachedSnapshotIndex {
  let sorted_indicators = snapshot.indicators.copy()
  sorted_indicators.sort_by(fn(a, b) { a.id.compare(b.id) })

  let indicator_ids : Array[String] = []
  let indicator_idx_map : Map[String, Int] = Map([])
  for i, spec in sorted_indicators {
    indicator_ids.push(spec.id)
    indicator_idx_map.set(spec.id, i)
  }

  let sorted_entities = snapshot.entities.copy()
  sorted_entities.sort_by(fn(a, b) { a.id.compare(b.id) })

  let entities : Array[CachedEntityMetrics] = []
  for entity in sorted_entities {
    let sorted_claims = entity.claims.copy()
    sorted_claims.sort_by(fn(a, b) {
      let cmp = a.indicator_id.compare(b.indicator_id)
      if cmp != 0 {
        cmp
      } else {
        a.claim_id.compare(b.claim_id)
      }
    })
    let seen_indicators : Map[String, Bool] = Map([])
    let cached_claims : Array[CachedClaimMetrics] = []
    for claim in sorted_claims {
      if !claim.value.is_finite() {
        continue
      }
      if seen_indicators.contains(claim.indicator_id) {
        continue
      }
      match indicator_idx_map.get(claim.indicator_id) {
        None => continue
        Some(idx) =>
          match highest_valid_trust_tier(claim.proofs) {
            None => continue
            Some(tier) => {
              let spec = sorted_indicators[idx]
              let anchored_score = normalize_indicator(
                spec,
                claim.value,
                AnchoredPercent,
              )
              let floored = if anchored_score < 1.0 {
                1.0
              } else {
                anchored_score
              }
              let ln_anchored_score = @math.ln(floored)
              let zscore_value = normalize_indicator(spec, claim.value, ZScore)
              let freshness = compute_freshness_factor(
                snapshot.reference_year,
                claim.observed_year,
              )
              let (_, _, _, norm_delta) = compute_claim_trend(spec, claim)
              seen_indicators.set(claim.indicator_id, true)
              cached_claims.push({
                indicator_idx: idx,
                domain: spec.domain,
                anchored_score,
                ln_anchored_score,
                zscore_value,
                freshness,
                norm_delta,
                highest_tier: tier,
              })
            }
          }
      }
    }
    entities.push({ id: entity.id, claims: cached_claims })
  }
  { indicator_ids, entities }
}

///|
fn finalize_fast_aggregate(
  weighted_sum : Double,
  total_weight : Double,
  mode : AggregationMode,
  normalization : NormalizationMode,
) -> Double {
  if total_weight <= 0.0 || !total_weight.is_finite() {
    return 0.0
  }
  match mode {
    Arithmetic => {
      let result = weighted_sum / total_weight
      if !result.is_finite() {
        0.0
      } else {
        match normalization {
          AnchoredPercent => clamp_double(result, 0.0, 100.0)
          ZScore => normalize_zero(result)
        }
      }
    }
    Geometric => {
      let result = @math.exp(weighted_sum / total_weight)
      if !result.is_finite() {
        0.0
      } else {
        clamp_double(result, 0.0, 100.0)
      }
    }
  }
}

///|
priv enum FastEntityEval {
  FastComputed(
    Double, // overall_score
    Double?, // Ecology
    Double?, // Economy
    Double?, // QualityOfLife
    Double?, // RuleOfLawAndMedia
    Double, // coverage_ratio
    Double, // freshness_score
    TrendDirection // overall_trend
  )
  FastInsufficient(InsufficientReason)
}

///|
fn eval_indexed_entity_fast(
  entity : CachedEntityMetrics,
  active_weights : Array[Double],
  total_active_weight : Double,
  min_tier_rank : Int,
  min_required_coverage : Double,
  is_geometric : Bool,
  is_zscore : Bool,
  aggregation : AggregationMode,
  normalization : NormalizationMode,
) -> FastEntityEval {
  let mut covered_weight = 0.0
  let mut active_eligible_count = 0
  let mut freshness_weighted_sum = 0.0
  let mut trend_weighted_sum = 0.0
  let mut trend_weight_sum = 0.0
  let mut overall_w = 0.0
  let mut overall_sum = 0.0
  let mut qol_w = 0.0
  let mut qol_sum = 0.0
  let mut econ_w = 0.0
  let mut econ_sum = 0.0
  let mut eco_w = 0.0
  let mut eco_sum = 0.0
  let mut law_w = 0.0
  let mut law_sum = 0.0

  for claim in entity.claims {
    if trust_tier_rank(claim.highest_tier) < min_tier_rank {
      continue
    }
    let w = active_weights[claim.indicator_idx]
    if w <= 0.0 {
      continue
    }
    covered_weight = covered_weight + w
    active_eligible_count = active_eligible_count + 1
    let term = if is_geometric {
      claim.ln_anchored_score
    } else if is_zscore {
      claim.zscore_value
    } else {
      claim.anchored_score
    }
    if term.is_finite() {
      let wt = w * term
      overall_w = overall_w + w
      overall_sum = overall_sum + wt
      match claim.domain {
        QualityOfLife => {
          qol_w = qol_w + w
          qol_sum = qol_sum + wt
        }
        Economy => {
          econ_w = econ_w + w
          econ_sum = econ_sum + wt
        }
        Ecology => {
          eco_w = eco_w + w
          eco_sum = eco_sum + wt
        }
        RuleOfLawAndMedia => {
          law_w = law_w + w
          law_sum = law_sum + wt
        }
      }
    }
    freshness_weighted_sum = freshness_weighted_sum + w * claim.freshness
    match claim.norm_delta {
      Some(nd) => {
        trend_weighted_sum = trend_weighted_sum + w * nd
        trend_weight_sum = trend_weight_sum + w
      }
      None => ()
    }
  }

  if active_eligible_count == 0 || covered_weight <= 0.0 {
    return FastInsufficient(NoValidClaims)
  }

  let raw_cov = covered_weight / total_active_weight
  let coverage_ratio = if raw_cov < 0.0 {
    0.0
  } else if raw_cov > 1.0 {
    1.0
  } else {
    raw_cov
  }
  if coverage_ratio < min_required_coverage {
    return FastInsufficient(
      CoverageBelowThreshold(coverage_ratio, min_required_coverage),
    )
  }

  let overall_score = finalize_fast_aggregate(
    overall_sum,
    overall_w,
    aggregation,
    normalization,
  )
  let eco_score = if eco_w > 0.0 {
    Some(
      finalize_fast_aggregate(eco_sum, eco_w, aggregation, normalization),
    )
  } else {
    None
  }
  let econ_score = if econ_w > 0.0 {
    Some(
      finalize_fast_aggregate(econ_sum, econ_w, aggregation, normalization),
    )
  } else {
    None
  }
  let qol_score = if qol_w > 0.0 {
    Some(
      finalize_fast_aggregate(qol_sum, qol_w, aggregation, normalization),
    )
  } else {
    None
  }
  let law_score = if law_w > 0.0 {
    Some(
      finalize_fast_aggregate(law_sum, law_w, aggregation, normalization),
    )
  } else {
    None
  }
  let raw_fresh = freshness_weighted_sum / covered_weight
  let freshness_score = if raw_fresh < 0.0 {
    0.0
  } else if raw_fresh > 1.0 {
    1.0
  } else {
    raw_fresh
  }
  let overall_trend = if trend_weight_sum > 0.0 {
    classify_trend_delta(trend_weighted_sum / trend_weight_sum)
  } else {
    Unknown
  }

  FastComputed(
    overall_score,
    eco_score,
    econ_score,
    qol_score,
    law_score,
    coverage_ratio,
    freshness_score,
    overall_trend,
  )
}

///|
fn score_indexed_entities_for_map(
  index : CachedSnapshotIndex,
  profile : WeightProfile,
) -> Array[ScoreOutcome] {
  let n_ind = index.indicator_ids.length()
  let active_weights : Array[Double] = []
  let mut total_active_weight = 0.0
  for i = 0; i < n_ind; i = i + 1 {
    let id = index.indicator_ids[i]
    let w = match profile.indicator_weights.get(id) {
      Some(v) => if v.is_finite() && v > 0.0 { v } else { 0.0 }
      None => 0.0
    }
    active_weights.push(w)
    total_active_weight = total_active_weight + w
  }

  let outcomes : Array[ScoreOutcome] = []
  if total_active_weight <= 0.0 || !total_active_weight.is_finite() {
    for entity in index.entities {
      outcomes.push(InsufficientData(entity.id, AllWeightsZero))
    }
    return outcomes
  }

  let min_tier_rank = trust_tier_rank(profile.min_trust_tier)
  let min_required_coverage = if profile.min_coverage_ratio < 0.0 {
    0.0
  } else if profile.min_coverage_ratio > 1.0 {
    1.0
  } else {
    profile.min_coverage_ratio
  }
  let is_geometric = match profile.aggregation {
    Geometric => true
    Arithmetic => false
  }
  let is_zscore = match profile.normalization {
    ZScore => true
    AnchoredPercent => false
  }
  let key_eco = domain_key(Ecology)
  let key_econ = domain_key(Economy)
  let key_qol = domain_key(QualityOfLife)
  let key_law = domain_key(RuleOfLawAndMedia)

  for entity in index.entities {
    match
      eval_indexed_entity_fast(
        entity,
        active_weights,
        total_active_weight,
        min_tier_rank,
        min_required_coverage,
        is_geometric,
        is_zscore,
        profile.aggregation,
        profile.normalization,
      ) {
      FastInsufficient(reason) =>
        outcomes.push(InsufficientData(entity.id, reason))
      FastComputed(
        overall_score,
        eco_score,
        econ_score,
        qol_score,
        law_score,
        coverage_ratio,
        freshness_score,
        overall_trend
      ) => {
        let domain_scores : Map[String, Double] = Map([])
        match eco_score {
          Some(v) => domain_scores.set(key_eco, v)
          None => ()
        }
        match econ_score {
          Some(v) => domain_scores.set(key_econ, v)
          None => ()
        }
        match qol_score {
          Some(v) => domain_scores.set(key_qol, v)
          None => ()
        }
        match law_score {
          Some(v) => domain_scores.set(key_law, v)
          None => ()
        }
        outcomes.push(
          Computed({
            entity_id: entity.id,
            overall_score,
            domain_scores,
            coverage_ratio,
            freshness_score,
            overall_trend,
            breakdowns: [],
          }),
        )
      }
    }
  }
  outcomes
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
  loaded_snapshot_index.val = Some(build_snapshot_index(canonical_snapshot))
  loaded_year_indexes.val = Map([])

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
/// Fast batch map-coloring variant of `compute_all_scores`: produces bit-identical
/// `overall_score`, `domain_scores`, `coverage_ratio`, `freshness_score`, and `overall_trend`
/// for every entity while omitting heavy per-indicator `breakdowns`/`proofs` payloads so live
/// slider recomputation stays well below 16 ms.
#export_name("compute_map_scores")
pub fn compute_map_scores(profile_json : String) -> String {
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
  let outcomes = match loaded_snapshot_index.val {
    Some(idx) => score_indexed_entities_for_map(idx, valid_profile)
    None => score_all_entities_for_map(snapshot, valid_profile)
  }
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

///|
fn validate_as_of_year(as_of_year : Int) -> Result[Int, CoreError] {
  if as_of_year < 1900 || as_of_year > 2200 {
    return Err(
      make_core_error(
        "INVALID_YEAR",
        "as_of_year (\{as_of_year}) must lie within [1900, 2200]",
        Some("$.as_of_year"),
      ),
    )
  }
  Ok(as_of_year)
}

///|
fn get_or_build_year_index(
  snapshot : WorldSnapshot,
  as_of_year : Int,
) -> CachedSnapshotIndex {
  match loaded_year_indexes.val.get(as_of_year) {
    Some(idx) => idx
    None => {
      let projected = project_snapshot_as_of(snapshot, as_of_year)
      let idx = build_snapshot_index(projected)
      loaded_year_indexes.val.set(as_of_year, idx)
      idx
    }
  }
}

///|
/// Returns the sorted list of available Time-Machine historical years in the loaded snapshot
/// as canonical JSON `Array[Int]` (or `CoreError` if no snapshot is loaded).
#export_name("get_available_years")
pub fn get_available_years() -> String {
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
  let years = extract_available_years(snapshot)
  let arr : Array[Json] = []
  for y in years {
    arr.push(Json::number(y.to_double()))
  }
  Json::array(arr).stringify()
}

///|
/// Fast batch map-coloring variant for a specific historical year (`as_of_year`):
/// uses lazily cached per-year claim indexes so Play/Pause scrubbing and slider drags
/// remain strictly deterministic and well below the 16 ms frame budget.
#export_name("compute_map_scores_for_year")
pub fn compute_map_scores_for_year(
  profile_json : String,
  as_of_year : Int,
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
  let valid_year = match validate_as_of_year(as_of_year) {
    Ok(y) => y
    Err(e) => return format_core_error_json(e)
  }
  let raw_profile = match decode_weight_profile(profile_json) {
    Ok(p) => p
    Err(e) => return format_core_error_json(e)
  }
  let valid_profile = match validate_weight_profile(raw_profile) {
    Ok(p) => p
    Err(e) => return format_core_error_json(e)
  }
  let idx = get_or_build_year_index(snapshot, valid_year)
  let outcomes = score_indexed_entities_for_map(idx, valid_profile)
  match encode_score_outcomes(outcomes) {
    Ok(encoded) => encoded
    Err(e) => format_core_error_json(e)
  }
}

///|
/// Computes the full Glass-Box `ScoreOutcome` (with breakdowns, trends, freshness, and proofs)
/// for a single entity evaluated deterministically as of `as_of_year` (no future leakage).
#export_name("compute_entity_detail_for_year")
pub fn compute_entity_detail_for_year(
  entity_id : String,
  profile_json : String,
  as_of_year : Int,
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
  let valid_year = match validate_as_of_year(as_of_year) {
    Ok(y) => y
    Err(e) => return format_core_error_json(e)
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
    Some(entity) => score_entity_as_of(snapshot, entity, valid_profile, valid_year)
    None => InsufficientData(entity_id, NoValidClaims)
  }
  match encode_score_outcome(outcome) {
    Ok(encoded) => encoded
    Err(e) => format_core_error_json(e)
  }
}

///|
/// Fused delta evaluation directly across `(idx_from, idx_to)` without intermediate
/// `ScoreOutcome` arrays or per-year `domain_scores` maps (halves GC pressure).
fn compute_indexed_deltas_fused(
  idx_from : CachedSnapshotIndex,
  idx_to : CachedSnapshotIndex,
  profile : WeightProfile,
  from_year : Int,
  to_year : Int,
) -> Array[ScoreDeltaOutcome] {
  let n_ind = idx_from.indicator_ids.length()
  let active_weights : Array[Double] = []
  let mut total_active_weight = 0.0
  for i = 0; i < n_ind; i = i + 1 {
    let id = idx_from.indicator_ids[i]
    let w = match profile.indicator_weights.get(id) {
      Some(v) => if v.is_finite() && v > 0.0 { v } else { 0.0 }
      None => 0.0
    }
    active_weights.push(w)
    total_active_weight = total_active_weight + w
  }

  let len = if idx_from.entities.length() < idx_to.entities.length() {
    idx_from.entities.length()
  } else {
    idx_to.entities.length()
  }
  let deltas : Array[ScoreDeltaOutcome] = []
  if total_active_weight <= 0.0 || !total_active_weight.is_finite() {
    for i = 0; i < len; i = i + 1 {
      deltas.push(
        InsufficientData(idx_from.entities[i].id, from_year, to_year, AllWeightsZero),
      )
    }
    return deltas
  }

  let min_tier_rank = trust_tier_rank(profile.min_trust_tier)
  let min_required_coverage = if profile.min_coverage_ratio < 0.0 {
    0.0
  } else if profile.min_coverage_ratio > 1.0 {
    1.0
  } else {
    profile.min_coverage_ratio
  }
  let is_geometric = match profile.aggregation {
    Geometric => true
    Arithmetic => false
  }
  let is_zscore = match profile.normalization {
    ZScore => true
    AnchoredPercent => false
  }
  let key_eco = domain_key(Ecology)
  let key_econ = domain_key(Economy)
  let key_qol = domain_key(QualityOfLife)
  let key_law = domain_key(RuleOfLawAndMedia)

  for i = 0; i < len; i = i + 1 {
    let ent_from = idx_from.entities[i]
    let ent_to = idx_to.entities[i]
    match
      eval_indexed_entity_fast(
        ent_from,
        active_weights,
        total_active_weight,
        min_tier_rank,
        min_required_coverage,
        is_geometric,
        is_zscore,
        profile.aggregation,
        profile.normalization,
      ) {
      FastInsufficient(reason) =>
        deltas.push(InsufficientData(ent_from.id, from_year, to_year, reason))
      FastComputed(f_all, f_eco, f_econ, f_qol, f_law, f_cov, _, _) =>
        match
          eval_indexed_entity_fast(
            ent_to,
            active_weights,
            total_active_weight,
            min_tier_rank,
            min_required_coverage,
            is_geometric,
            is_zscore,
            profile.aggregation,
            profile.normalization,
          ) {
          FastInsufficient(reason) =>
            deltas.push(InsufficientData(ent_to.id, from_year, to_year, reason))
          FastComputed(t_all, t_eco, t_econ, t_qol, t_law, t_cov, _, _) => {
            let domain_deltas : Map[String, Double] = Map([])
            match (f_eco, t_eco) {
              (Some(vf), Some(vt)) => domain_deltas.set(key_eco, vt - vf)
              _ => ()
            }
            match (f_econ, t_econ) {
              (Some(vf), Some(vt)) => domain_deltas.set(key_econ, vt - vf)
              _ => ()
            }
            match (f_qol, t_qol) {
              (Some(vf), Some(vt)) => domain_deltas.set(key_qol, vt - vf)
              _ => ()
            }
            match (f_law, t_law) {
              (Some(vf), Some(vt)) => domain_deltas.set(key_law, vt - vf)
              _ => ()
            }
            deltas.push(
              Computed({
                entity_id: ent_to.id,
                from_year,
                to_year,
                from_score: f_all,
                to_score: t_all,
                delta: t_all - f_all,
                from_coverage: f_cov,
                to_coverage: t_cov,
                domain_deltas,
              }),
            )
          }
        }
    }
  }
  deltas
}

///|
/// Computes deterministic score deltas between two historical years (`from_year < to_year`)
/// strictly inside the MoonBit core by reusing the cached per-year fast-path indexes.
/// Countries lacking sufficient coverage in EITHER year return `ScoreDeltaOutcome::InsufficientData`
/// (OBL-03: never imputed).
#export_name("compute_map_deltas")
pub fn compute_map_deltas(
  profile_json : String,
  from_year : Int,
  to_year : Int,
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
  let valid_from = match validate_as_of_year(from_year) {
    Ok(y) => y
    Err(e) => return format_core_error_json(e)
  }
  let valid_to = match validate_as_of_year(to_year) {
    Ok(y) => y
    Err(e) => return format_core_error_json(e)
  }
  if valid_from >= valid_to {
    return format_core_error_json(
      make_core_error(
        "INVALID_YEAR_RANGE",
        "from_year (\{valid_from}) must be strictly less than to_year (\{valid_to})",
        Some("$.from_year"),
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
  let idx_from = get_or_build_year_index(snapshot, valid_from)
  let idx_to = get_or_build_year_index(snapshot, valid_to)
  let deltas = compute_indexed_deltas_fused(
    idx_from,
    idx_to,
    valid_profile,
    valid_from,
    valid_to,
  )
  match encode_score_delta_outcomes(deltas) {
    Ok(encoded) => encoded
    Err(e) => format_core_error_json(e)
  }
}
