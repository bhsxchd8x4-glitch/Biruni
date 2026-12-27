// Biruni — Deterministic Normalization, Aggregation & Trend Engine (MoonBit 1.0 RC1)
// Pure, I/O-free scoring core enforcing OBL-01 through OBL-06.

///|
/// Eliminates IEEE-754 negative zero (`-0.0`) to guarantee bit-identical determinism (OBL-02).
fn normalize_zero(x : Double) -> Double {
  if x == 0.0 {
    0.0
  } else {
    x
  }
}

///|
/// Clamps `x` into `[lo, hi]`, defensively mapping `NaN` to `lo` so outputs stay finite (OBL-01).
fn clamp_double(x : Double, lo : Double, hi : Double) -> Double {
  if x.is_nan() {
    normalize_zero(lo)
  } else if x < lo {
    normalize_zero(lo)
  } else if x > hi {
    normalize_zero(hi)
  } else {
    normalize_zero(x)
  }
}

///|
/// Applies the indicator's documented scale transform.
fn scale_value(x : Double, transform : ScaleTransform) -> Double {
  match transform {
    Linear => x
    Log10 => @math.log10(x)
  }
}

///|
/// Canonical JSON/map string key for a `Domain`.
pub fn domain_key(domain : Domain) -> String {
  match domain {
    QualityOfLife => "QualityOfLife"
    Economy => "Economy"
    Ecology => "Ecology"
    RuleOfLawAndMedia => "RuleOfLawAndMedia"
  }
}

///|
/// Classifies a polarity-aware normalized score delta into a `TrendDirection`.
pub fn classify_trend_delta(norm_delta : Double) -> TrendDirection {
  if !norm_delta.is_finite() {
    Unknown
  } else if norm_delta > 1.0 {
    Improving
  } else if norm_delta < -1.0 {
    Declining
  } else {
    Stable
  }
}

///|
/// Validates a `WeightProfile` and returns a canonically keyed copy:
/// - Rejects non-finite or out-of-range `min_coverage_ratio` outside `[0.0, 1.0]`.
/// - Rejects non-finite or negative indicator weights.
/// - Rejects `ZScore` combined with `Geometric` aggregation.
/// - Rejects `TrustTier::Raw` as `min_trust_tier` (OBL-06).
pub fn validate_weight_profile(
  profile : WeightProfile,
) -> Result[WeightProfile, CoreError] {
  if !profile.min_coverage_ratio.is_finite() {
    return Err(
      make_core_error(
        "NON_FINITE_NUMBER",
        "min_coverage_ratio must be finite",
        Some("$.min_coverage_ratio"),
      ),
    )
  }
  if profile.min_coverage_ratio < 0.0 || profile.min_coverage_ratio > 1.0 {
    return Err(
      make_core_error(
        "INVALID_COVERAGE_RATIO",
        "min_coverage_ratio must lie within [0.0, 1.0]",
        Some("$.min_coverage_ratio"),
      ),
    )
  }
  match (profile.normalization, profile.aggregation) {
    (ZScore, Geometric) =>
      return Err(
        make_core_error(
          "INVALID_MODE_COMBINATION",
          "Geometric aggregation is only supported with AnchoredPercent normalization",
          Some("$.aggregation"),
        ),
      )
    _ => ()
  }
  if profile.min_trust_tier == Raw {
    return Err(
      make_core_error(
        "INVALID_TRUST_TIER",
        "min_trust_tier must be at least AnchoredSnapshot (OBL-06)",
        Some("$.min_trust_tier"),
      ),
    )
  }

  let keys : Array[String] = []
  for k in profile.indicator_weights.keys() {
    keys.push(k)
  }
  keys.sort()

  let canonical_weights : Map[String, Double] = Map([])
  for k in keys {
    match profile.indicator_weights.get(k) {
      Some(w) => {
        if !w.is_finite() {
          return Err(
            make_core_error(
              "NON_FINITE_NUMBER",
              "indicator weight must be finite",
              Some("$.indicator_weights.\{k}"),
            ),
          )
        }
        if w < 0.0 {
          return Err(
            make_core_error(
              "INVALID_WEIGHT",
              "indicator weight must be non-negative",
              Some("$.indicator_weights.\{k}"),
            ),
          )
        }
        canonical_weights.set(k, normalize_zero(w))
      }
      None => ()
    }
  }

  Ok({
    profile_id: profile.profile_id,
    normalization: profile.normalization,
    aggregation: profile.aggregation,
    min_coverage_ratio: normalize_zero(profile.min_coverage_ratio),
    min_trust_tier: profile.min_trust_tier,
    indicator_weights: canonical_weights,
  })
}

///|
/// Normalizes a single raw indicator value according to `spec` and `mode`.
/// - `AnchoredPercent`: Winsorizes into `[anchor_min, anchor_max]`, applies `Linear` or `Log10`,
///   aligns by polarity (`HigherIsBetter`, `LowerIsBetter`, `TargetBand`), and guarantees a finite
///   result strictly within `[0.0, 100.0]` (OBL-01).
/// - `ZScore`: Expresses polarity-aligned standard deviations from `reference_mean`.
pub fn normalize_indicator(
  spec : IndicatorSpec,
  raw_value : Double,
  mode : NormalizationMode,
) -> Double {
  match mode {
    AnchoredPercent => {
      if raw_value.is_nan() ||
        !spec.anchor_min.is_finite() ||
        !spec.anchor_max.is_finite() ||
        spec.anchor_max <= spec.anchor_min {
        return 0.0
      }
      if spec.transform == Log10 && spec.anchor_min <= 0.0 {
        return 0.0
      }
      let clamped = clamp_double(raw_value, spec.anchor_min, spec.anchor_max)
      let f_clamped = scale_value(clamped, spec.transform)
      let f_min = scale_value(spec.anchor_min, spec.transform)
      let f_max = scale_value(spec.anchor_max, spec.transform)
      let raw_score = match spec.polarity {
        HigherIsBetter => {
          let denom = f_max - f_min
          if denom <= 0.0 || !denom.is_finite() {
            0.0
          } else {
            let ratio = clamp_double((f_clamped - f_min) / denom, 0.0, 1.0)
            100.0 * ratio
          }
        }
        LowerIsBetter => {
          let denom = f_max - f_min
          if denom <= 0.0 || !denom.is_finite() {
            0.0
          } else {
            let ratio = clamp_double((f_clamped - f_min) / denom, 0.0, 1.0)
            100.0 * (1.0 - ratio)
          }
        }
        TargetBand(low, high) =>
          if !low.is_finite() || !high.is_finite() || low > high {
            0.0
          } else if raw_value >= low && raw_value <= high {
            100.0
          } else if raw_value < low {
            if low <= spec.anchor_min {
              0.0
            } else {
              let f_low = scale_value(low, spec.transform)
              let denom = f_low - f_min
              if denom <= 0.0 || !denom.is_finite() {
                0.0
              } else {
                let ratio = clamp_double((f_clamped - f_min) / denom, 0.0, 1.0)
                100.0 * ratio
              }
            }
          } else if high >= spec.anchor_max {
            0.0
          } else if spec.transform == Log10 && high <= 0.0 {
            0.0
          } else {
            let f_high = scale_value(high, spec.transform)
            let denom = f_max - f_high
            if denom <= 0.0 || !denom.is_finite() {
              0.0
            } else {
              let ratio = clamp_double((f_max - f_clamped) / denom, 0.0, 1.0)
              100.0 * ratio
            }
          }
      }
      clamp_double(raw_score, 0.0, 100.0)
    }
    ZScore => {
      if !raw_value.is_finite() ||
        !spec.reference_mean.is_finite() ||
        !spec.reference_stddev.is_finite() ||
        spec.reference_stddev <= 0.0 {
        return 0.0
      }
      let score = match spec.polarity {
        HigherIsBetter => (raw_value - spec.reference_mean) / spec.reference_stddev
        LowerIsBetter =>
          -((raw_value - spec.reference_mean) / spec.reference_stddev)
        TargetBand(low, high) =>
          if !low.is_finite() || !high.is_finite() || low > high {
            0.0
          } else if raw_value >= low && raw_value <= high {
            0.0
          } else if raw_value < low {
            -((low - raw_value) / spec.reference_stddev)
          } else {
            -((raw_value - high) / spec.reference_stddev)
          }
      }
      if !score.is_finite() {
        0.0
      } else {
        normalize_zero(score)
      }
    }
  }
}

///|
/// Computes the freshness decay factor in `[0.2, 1.0]` based on `reference_year - observed_year`.
/// - `age <= 2` -> `1.0`
/// - `age >= 6` -> `0.2`
/// - `2 < age < 6` -> linear decay `1.0 - 0.2 * (age - 2)`
pub fn compute_freshness_factor(
  reference_year : Int,
  observed_year : Int,
) -> Double {
  let age = reference_year - observed_year
  if age <= 2 {
    1.0
  } else if age >= 6 {
    0.2
  } else {
    clamp_double(1.0 - 0.2 * (age - 2).to_double(), 0.2, 1.0)
  }
}

///|
/// Deterministically selects the best historical baseline point for a given horizon (`3` or `5` years).
/// Exact match `observed_year - horizon` is preferred; otherwise the closest point strictly before
/// `observed_year` within `[target - 1, target + 1]`.
fn find_trend_baseline(
  sorted_history : Array[HistoricalPoint],
  observed_year : Int,
  horizon : Int,
) -> HistoricalPoint? {
  let target = observed_year - horizon
  let lo_year = target - 1
  let hi_year = target + 1
  let mut best : HistoricalPoint? = None
  let mut best_dist = 0
  for pt in sorted_history {
    if !pt.value.is_finite() {
      continue
    }
    if pt.year >= observed_year || pt.year < lo_year || pt.year > hi_year {
      continue
    }
    let dist = (pt.year - target).abs()
    match best {
      None => {
        best = Some(pt)
        best_dist = dist
      }
      Some(prev) =>
        if dist < best_dist || (dist == best_dist && pt.year >= prev.year) {
          best = Some(pt)
          best_dist = dist
        }
    }
  }
  best
}

///|
/// Computes deterministic 3-year and 5-year raw deltas, polarity-aware `TrendDirection`,
/// and the underlying normalized score delta (using 3y baseline if present, else 5y baseline).
pub fn compute_claim_trend(
  spec : IndicatorSpec,
  claim : Claim,
) -> (Double?, Double?, TrendDirection, Double?) {
  if !claim.value.is_finite() {
    return (None, None, Unknown, None)
  }
  let sorted_history = claim.history.copy()
  sorted_history.sort_by(fn(a, b) {
    let cmp = a.year.compare(b.year)
    if cmp != 0 {
      cmp
    } else {
      a.value.total_compare(b.value)
    }
  })

  let base_3y = find_trend_baseline(sorted_history, claim.observed_year, 3)
  let base_5y = find_trend_baseline(sorted_history, claim.observed_year, 5)

  let delta_3y : Double? = match base_3y {
    Some(pt) => Some(normalize_zero(claim.value - pt.value))
    None => None
  }
  let delta_5y : Double? = match base_5y {
    Some(pt) => Some(normalize_zero(claim.value - pt.value))
    None => None
  }

  let primary_base : HistoricalPoint? = match base_3y {
    Some(pt) => Some(pt)
    None => base_5y
  }
  match primary_base {
    Some(base_pt) => {
      let current_norm = normalize_indicator(spec, claim.value, AnchoredPercent)
      let base_norm = normalize_indicator(spec, base_pt.value, AnchoredPercent)
      let norm_delta = normalize_zero(current_norm - base_norm)
      (delta_3y, delta_5y, classify_trend_delta(norm_delta), Some(norm_delta))
    }
    None => (delta_3y, delta_5y, Unknown, None)
  }
}

///|
/// Aggregates `(weight, score)` pairs using either `Arithmetic` weighted mean or
/// non-compensatory damped `Geometric` mean (floor `1.0`).
/// Guarantees finite results and strict `[0.0, 100.0]` bounds in `AnchoredPercent` mode (OBL-01).
pub fn aggregate_scores(
  weighted_scores : Array[(Double, Double)],
  mode : AggregationMode,
  normalization : NormalizationMode,
) -> Double {
  let mut total_weight = 0.0
  for pair in weighted_scores {
    let (w, s) = pair
    if w.is_finite() && w > 0.0 && s.is_finite() {
      total_weight = total_weight + w
    }
  }
  if total_weight <= 0.0 || !total_weight.is_finite() {
    return 0.0
  }

  match mode {
    Arithmetic => {
      let mut weighted_sum = 0.0
      for pair in weighted_scores {
        let (w, s) = pair
        if w.is_finite() && w > 0.0 && s.is_finite() {
          weighted_sum = weighted_sum + w * s
        }
      }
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
      let mut weighted_ln_sum = 0.0
      for pair in weighted_scores {
        let (w, s) = pair
        if w.is_finite() && w > 0.0 && s.is_finite() {
          let floored = if s < 1.0 { 1.0 } else { s }
          weighted_ln_sum = weighted_ln_sum + w * @math.ln(floored)
        }
      }
      let result = @math.exp(weighted_ln_sum / total_weight)
      if !result.is_finite() {
        0.0
      } else {
        clamp_double(result, 0.0, 100.0)
      }
    }
  }
}

///|
/// Internal scoring routine taking pre-sorted canonical `indicators` for reuse across entities.
/// When `include_breakdowns` is `false`, returns an identical `ScoreOutcome` with empty
/// `breakdowns` for fast `< 16 ms` interactive map coloring without serializing proof traces.
fn score_entity_with_sorted_indicators(
  reference_year : Int,
  sorted_indicators : Array[IndicatorSpec],
  entity : EntityRecord,
  profile : WeightProfile,
  include_breakdowns : Bool,
) -> ScoreOutcome {
  // 1. Compute total active weight across snapshot indicators in canonical id order (OBL-02)
  let active_weights : Map[String, Double] = Map([])
  let mut total_active_weight = 0.0
  for spec in sorted_indicators {
    match profile.indicator_weights.get(spec.id) {
      Some(w) =>
        if w.is_finite() && w > 0.0 {
          active_weights.set(spec.id, w)
          total_active_weight = total_active_weight + w
        }
      None => ()
    }
  }
  if total_active_weight <= 0.0 || !total_active_weight.is_finite() {
    return InsufficientData(entity.id, AllWeightsZero)
  }

  // 2. Canonicalize claims and apply OBL-06 trust-tier gate (never allows Raw or empty proofs)
  let sorted_claims = entity.claims.copy()
  sorted_claims.sort_by(fn(a, b) {
    let cmp = a.indicator_id.compare(b.indicator_id)
    if cmp != 0 {
      cmp
    } else {
      a.claim_id.compare(b.claim_id)
    }
  })
  let eligible_claims = filter_eligible_claims(
    sorted_claims,
    profile.min_trust_tier,
  )
  let eligible_map : Map[String, Claim] = Map([])
  for claim in eligible_claims {
    if claim.value.is_finite() && !eligible_map.contains(claim.indicator_id) {
      eligible_map.set(claim.indicator_id, claim)
    }
  }

  // 3. Measure covered active weight (OBL-03: never impute missing claims)
  let mut covered_weight = 0.0
  let mut active_eligible_count = 0
  for spec in sorted_indicators {
    match active_weights.get(spec.id) {
      Some(w) =>
        if eligible_map.contains(spec.id) {
          covered_weight = covered_weight + w
          active_eligible_count = active_eligible_count + 1
        }
      None => ()
    }
  }
  if active_eligible_count == 0 || covered_weight <= 0.0 {
    return InsufficientData(entity.id, NoValidClaims)
  }

  let coverage_ratio = clamp_double(
    covered_weight / total_active_weight,
    0.0,
    1.0,
  )
  let min_required_coverage = clamp_double(profile.min_coverage_ratio, 0.0, 1.0)
  if coverage_ratio < min_required_coverage {
    return InsufficientData(
      entity.id,
      CoverageBelowThreshold(coverage_ratio, min_required_coverage),
    )
  }

  // 4. Compute normalized scores, domain buckets, freshness, trend, and breakdowns
  let overall_pairs : Array[(Double, Double)] = []
  let qol_pairs : Array[(Double, Double)] = []
  let econ_pairs : Array[(Double, Double)] = []
  let eco_pairs : Array[(Double, Double)] = []
  let law_pairs : Array[(Double, Double)] = []

  let mut freshness_weighted_sum = 0.0
  let mut trend_weighted_sum = 0.0
  let mut trend_weight_sum = 0.0

  let breakdowns : Array[IndicatorBreakdown] = []

  for spec in sorted_indicators {
    let active_w_opt = active_weights.get(spec.id)
    match eligible_map.get(spec.id) {
      Some(claim) => {
        let norm_score = normalize_indicator(
          spec,
          claim.value,
          profile.normalization,
        )
        let freshness = compute_freshness_factor(
          reference_year,
          claim.observed_year,
        )
        let (delta_3y, delta_5y, trend, norm_delta_opt) = compute_claim_trend(
          spec, claim,
        )
        let highest_tier = if include_breakdowns {
          highest_valid_trust_tier(claim.proofs)
        } else {
          None
        }

        let effective_weight = match active_w_opt {
          Some(w) => {
            overall_pairs.push((w, norm_score))
            match spec.domain {
              QualityOfLife => qol_pairs.push((w, norm_score))
              Economy => econ_pairs.push((w, norm_score))
              Ecology => eco_pairs.push((w, norm_score))
              RuleOfLawAndMedia => law_pairs.push((w, norm_score))
            }
            freshness_weighted_sum = freshness_weighted_sum + w * freshness
            match norm_delta_opt {
              Some(nd) => {
                trend_weighted_sum = trend_weighted_sum + w * nd
                trend_weight_sum = trend_weight_sum + w
              }
              None => ()
            }
            normalize_zero(w / covered_weight)
          }
          None => 0.0
        }

        if include_breakdowns {
          breakdowns.push({
            indicator_id: spec.id,
            raw_value: Some(normalize_zero(claim.value)),
            observed_year: Some(claim.observed_year),
            normalized_score: Some(norm_score),
            effective_weight,
            freshness_factor: freshness,
            delta_3y,
            delta_5y,
            trend,
            highest_trust_tier: highest_tier,
            proofs: claim.proofs.copy(),
          })
        }
      }
      None =>
        if include_breakdowns {
          breakdowns.push({
            indicator_id: spec.id,
            raw_value: None,
            observed_year: None,
            normalized_score: None,
            effective_weight: 0.0,
            freshness_factor: 0.0,
            delta_3y: None,
            delta_5y: None,
            trend: Unknown,
            highest_trust_tier: None,
            proofs: [],
          })
        }
    }
  }

  let overall_score = aggregate_scores(
    overall_pairs,
    profile.aggregation,
    profile.normalization,
  )

  // Insert domain scores in canonical alphabetical key order (OBL-02)
  let domain_scores : Map[String, Double] = Map([])
  if !eco_pairs.is_empty() {
    domain_scores.set(
      domain_key(Ecology),
      aggregate_scores(eco_pairs, profile.aggregation, profile.normalization),
    )
  }
  if !econ_pairs.is_empty() {
    domain_scores.set(
      domain_key(Economy),
      aggregate_scores(econ_pairs, profile.aggregation, profile.normalization),
    )
  }
  if !qol_pairs.is_empty() {
    domain_scores.set(
      domain_key(QualityOfLife),
      aggregate_scores(qol_pairs, profile.aggregation, profile.normalization),
    )
  }
  if !law_pairs.is_empty() {
    domain_scores.set(
      domain_key(RuleOfLawAndMedia),
      aggregate_scores(law_pairs, profile.aggregation, profile.normalization),
    )
  }

  let freshness_score = clamp_double(
    freshness_weighted_sum / covered_weight,
    0.0,
    1.0,
  )
  let overall_trend = if trend_weight_sum > 0.0 {
    classify_trend_delta(normalize_zero(trend_weighted_sum / trend_weight_sum))
  } else {
    Unknown
  }

  Computed({
    entity_id: entity.id,
    overall_score,
    domain_scores,
    coverage_ratio,
    freshness_score,
    overall_trend,
    breakdowns,
  })
}

///|
/// Computes the deterministic Glass-Box `ScoreOutcome` for a single entity against `snapshot`
/// and `profile`, canonicalizing indicator and claim ordering internally (OBL-02).
pub fn score_entity(
  snapshot : WorldSnapshot,
  entity : EntityRecord,
  profile : WeightProfile,
) -> ScoreOutcome {
  let sorted_indicators = snapshot.indicators.copy()
  sorted_indicators.sort_by(fn(a, b) { a.id.compare(b.id) })
  score_entity_with_sorted_indicators(
    snapshot.reference_year,
    sorted_indicators,
    entity,
    profile,
    true,
  )
}

///|
/// Computes deterministic `ScoreOutcome`s for all entities in `snapshot`, sorted canonically
/// by `entity.id` regardless of input order (OBL-02).
pub fn score_all_entities(
  snapshot : WorldSnapshot,
  profile : WeightProfile,
) -> Array[ScoreOutcome] {
  let sorted_indicators = snapshot.indicators.copy()
  sorted_indicators.sort_by(fn(a, b) { a.id.compare(b.id) })

  let sorted_entities = snapshot.entities.copy()
  sorted_entities.sort_by(fn(a, b) { a.id.compare(b.id) })

  let outcomes : Array[ScoreOutcome] = []
  for entity in sorted_entities {
    outcomes.push(
      score_entity_with_sorted_indicators(
        snapshot.reference_year,
        sorted_indicators,
        entity,
        profile,
        true,
      ),
    )
  }
  outcomes
}

///|
/// Fast batch map-scoring routine: identical math and determinism to `score_all_entities`,
/// omitting per-indicator `breakdowns`/`proofs` (which `compute_entity_detail` supplies on demand).
pub fn score_all_entities_for_map(
  snapshot : WorldSnapshot,
  profile : WeightProfile,
) -> Array[ScoreOutcome] {
  let sorted_indicators = snapshot.indicators.copy()
  sorted_indicators.sort_by(fn(a, b) { a.id.compare(b.id) })

  let sorted_entities = snapshot.entities.copy()
  sorted_entities.sort_by(fn(a, b) { a.id.compare(b.id) })

  let outcomes : Array[ScoreOutcome] = []
  for entity in sorted_entities {
    outcomes.push(
      score_entity_with_sorted_indicators(
        snapshot.reference_year,
        sorted_indicators,
        entity,
        profile,
        false,
      ),
    )
  }
  outcomes
}

// ============================================================================
// Historical Map Time-Machine (`as_of_year`) — Deterministic Projection
// ============================================================================

///|
/// Rolling observation window span (years inclusive) matching the ETL pipeline spec:
/// a point `obs_year` is valid for `as_of_year` iff `as_of_year - 5 <= obs_year <= as_of_year`.
pub let historical_window_max_age : Int = 5

///|
/// Deterministically projects a `Claim` to a historical cutoff `as_of_year` using strictly
/// past-or-present observations (`year <= as_of_year`) within the 6-year rolling window
/// `[as_of_year - 5, as_of_year]`.
/// - Zero future leakage: points with `year > as_of_year` are excluded from both value and history.
/// - OBL-03 compliance: returns `None` if no finite observation exists in the window (never imputes).
pub fn project_claim_as_of(claim : Claim, as_of_year : Int) -> Claim? {
  let candidates : Array[HistoricalPoint] = []
  let mut has_observed_year_in_history = false
  for pt in claim.history {
    if !pt.value.is_finite() {
      continue
    }
    if pt.year == claim.observed_year {
      has_observed_year_in_history = true
    }
    if pt.year <= as_of_year {
      candidates.push({ year: pt.year, value: normalize_zero(pt.value) })
    }
  }
  if !has_observed_year_in_history &&
    claim.observed_year <= as_of_year &&
    claim.value.is_finite() {
    candidates.push({
      year: claim.observed_year,
      value: normalize_zero(claim.value),
    })
  }
  if candidates.is_empty() {
    return None
  }

  // Canonical sort + per-year deduplication for order-independent determinism (OBL-02)
  candidates.sort_by(fn(a, b) {
    let cmp = a.year.compare(b.year)
    if cmp != 0 {
      cmp
    } else {
      a.value.total_compare(b.value)
    }
  })
  let deduped : Array[HistoricalPoint] = []
  for pt in candidates {
    let n = deduped.length()
    if n == 0 || deduped[n - 1].year != pt.year {
      deduped.push(pt)
    } else {
      deduped[n - 1] = pt
    }
  }

  let latest = deduped[deduped.length() - 1]
  let min_valid_year = as_of_year - historical_window_max_age
  if latest.year < min_valid_year || latest.year > as_of_year {
    return None
  }

  Some({
    claim_id: "\{claim.claim_id}@\{as_of_year}",
    indicator_id: claim.indicator_id,
    value: latest.value,
    observed_year: latest.year,
    history: deduped,
    proofs: claim.proofs.copy(),
  })
}

///|
/// Deterministically projects an `EntityRecord` to `as_of_year`, omitting any claims
/// without a valid observation in `[as_of_year - 5, as_of_year]` (OBL-03).
fn project_entity_as_of(entity : EntityRecord, as_of_year : Int) -> EntityRecord {
  let projected_claims : Array[Claim] = []
  for claim in entity.claims {
    match project_claim_as_of(claim, as_of_year) {
      Some(pc) => projected_claims.push(pc)
      None => ()
    }
  }
  {
    id: entity.id,
    kind: entity.kind,
    name: entity.name,
    region: entity.region,
    claims: projected_claims,
  }
}

///|
/// Deterministically projects an entire `WorldSnapshot` to `as_of_year`, setting
/// `reference_year = as_of_year` so freshness decay and trends evaluate relative to `as_of_year`.
pub fn project_snapshot_as_of(
  snapshot : WorldSnapshot,
  as_of_year : Int,
) -> WorldSnapshot {
  let projected_entities : Array[EntityRecord] = []
  for entity in snapshot.entities {
    projected_entities.push(project_entity_as_of(entity, as_of_year))
  }
  {
    schema_version: snapshot.schema_version,
    snapshot_id: snapshot.snapshot_id,
    reference_year: as_of_year,
    indicators: snapshot.indicators.copy(),
    entities: projected_entities,
  }
}

///|
/// Extracts the sorted list of available historical snapshot years within the 10-year
/// Time-Machine window `[reference_year - 10, reference_year]` that have at least one
/// eligible (OBL-06 valid-proof) finite observation.
pub fn extract_available_years(snapshot : WorldSnapshot) -> Array[Int] {
  let min_year = snapshot.reference_year - 10
  let max_year = snapshot.reference_year
  let seen : Map[Int, Bool] = Map([])
  for entity in snapshot.entities {
    for claim in entity.claims {
      match highest_valid_trust_tier(claim.proofs) {
        None => continue
        Some(_) => ()
      }
      if claim.value.is_finite() &&
        claim.observed_year >= min_year &&
        claim.observed_year <= max_year {
        seen.set(claim.observed_year, true)
      }
      for pt in claim.history {
        if pt.value.is_finite() && pt.year >= min_year && pt.year <= max_year {
          seen.set(pt.year, true)
        }
      }
    }
  }
  let years : Array[Int] = []
  for y in seen.keys() {
    years.push(y)
  }
  years.sort()
  years
}

///|
/// Computes the deterministic Glass-Box `ScoreOutcome` for a single entity as of `as_of_year`.
pub fn score_entity_as_of(
  snapshot : WorldSnapshot,
  entity : EntityRecord,
  profile : WeightProfile,
  as_of_year : Int,
) -> ScoreOutcome {
  let sorted_indicators = snapshot.indicators.copy()
  sorted_indicators.sort_by(fn(a, b) { a.id.compare(b.id) })
  let projected_entity = project_entity_as_of(entity, as_of_year)
  score_entity_with_sorted_indicators(
    as_of_year,
    sorted_indicators,
    projected_entity,
    profile,
    true,
  )
}

///|
/// Computes deterministic `ScoreOutcome`s for all entities as of `as_of_year` (full breakdowns).
pub fn score_all_entities_as_of(
  snapshot : WorldSnapshot,
  profile : WeightProfile,
  as_of_year : Int,
) -> Array[ScoreOutcome] {
  let projected = project_snapshot_as_of(snapshot, as_of_year)
  score_all_entities(projected, profile)
}

///|
/// Fast batch map-scoring routine for historical year `as_of_year` (empty breakdowns).
pub fn score_all_entities_for_map_as_of(
  snapshot : WorldSnapshot,
  profile : WeightProfile,
  as_of_year : Int,
) -> Array[ScoreOutcome] {
  let projected = project_snapshot_as_of(snapshot, as_of_year)
  score_all_entities_for_map(projected, profile)
}
