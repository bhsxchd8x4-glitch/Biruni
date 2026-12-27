// Biruni — Core Domain Model (MoonBit 1.0 RC1)
// Authoritative schema aligned with docs/architecture.md & docs/scoring-model.md.
// Designed for v1 Country Snapshots and forward-compatible with Phase 2 signatures
// and Phase 3 Midnight ZK attestations.

// ============================================================================
// 1. Verification & Trust Model (Midnight-ready)
// ============================================================================

/// Trust level of a claim proof.
/// Claims with `Raw` MUST NEVER enter productive score calculations (OBL-06).
#derive(Eq, Debug)
pub(all) enum TrustTier {
  Raw
  AnchoredSnapshot   // MVP (v1): Primary source URL + SHA-256 in Git manifest
  SignedMultiSource  // Phase 2: Cryptographic signature (ed25519 / ECDSA P-256)
  ZkAttested         // Phase 3: Midnight Compact contract + zk-SNARK
}

#derive(Eq, Debug)
pub(all) struct SourceUrlHashProof {
  source_url : String
  fetched_at_utc : String   // ISO-8601 UTC
  payload_sha256 : String   // 64-char lowercase hex
}

#derive(Eq, Debug)
pub(all) struct SignatureProof {
  attester_id : String      // Canonical attester / agent key identifier
  algorithm : String        // "ed25519" | "ecdsa-p256"
  signature_hex : String
  signed_at_utc : String
}

#derive(Eq, Debug)
pub(all) struct MidnightZkProof {
  network : String          // "mainnet" | "testnet"
  contract_id : String
  tx_ref : String
  nullifier_hash : String   // Prevents Sybil / double-voting while preserving privacy
  verified_rule_id : String // e.g. "co2_threshold_v1" | "unique_human_bridging"
}

#derive(Eq, Debug)
pub(all) enum VerificationPayload {
  SourceUrlHash(SourceUrlHashProof)
  CryptographicSignature(SignatureProof)
  MidnightZk(MidnightZkProof)
}

#derive(Eq, Debug)
pub(all) struct VerificationRef {
  tier : TrustTier
  payload : VerificationPayload
}

// ============================================================================
// 2. Indicator Specifications (incl. Dalio-inspired analytical dimensions)
// ============================================================================

#derive(Eq, Debug)
pub(all) enum Domain {
  QualityOfLife
  Economy
  Ecology
  RuleOfLawAndMedia
}

#derive(Eq, Debug)
pub(all) enum Polarity {
  HigherIsBetter
  LowerIsBetter
  /// Optimal range (e.g., CPI inflation between 1.0% and 3.0%)
  TargetBand(Double, Double)
}

#derive(Eq, Debug)
pub(all) enum ScaleTransform {
  Linear
  Log10
}

/// Separates per-capita performance from aggregate national scale.
#derive(Eq, Debug)
pub(all) enum UnitScope {
  PerCapita
  Aggregate
  Ratio
  Index
}

/// Methodological confidence of the upstream measurement.
#derive(Eq, Debug)
pub(all) enum MethodReliability {
  High
  Medium
  Experimental
}

#derive(Eq, Debug)
pub(all) struct IndicatorSpec {
  id : String
  domain : Domain
  label : String
  unit : String
  unit_scope : UnitScope
  polarity : Polarity
  transform : ScaleTransform
  reliability : MethodReliability
  anchor_min : Double        // Documented lower winsorizing anchor (must be < anchor_max)
  anchor_max : Double        // Documented upper winsorizing anchor
  reference_mean : Double    // Reference mean for ZScore normalization
  reference_stddev : Double  // Reference stddev for ZScore normalization (must be > 0.0)
  publisher : String
  license : String
  methodology_url : String
}

// ============================================================================
// 3. Entities, Claims & Snapshot Container
// ============================================================================

#derive(Eq, Debug)
pub(all) enum EntityKind {
  Country
  Organization
  MediaOutlet
  Event
}

#derive(Eq, Debug)
pub(all) struct HistoricalPoint {
  year : Int
  value : Double
}

#derive(Eq, Debug)
pub(all) struct Claim {
  claim_id : String                 // Canonical: "{entity_id}:{indicator_id}:{observed_year}"
  indicator_id : String
  value : Double
  observed_year : Int
  history : Array[HistoricalPoint]  // Sorted ascending by year
  proofs : Array[VerificationRef]   // Must be non-empty for productive scores
}

#derive(Eq, Debug)
pub(all) struct EntityRecord {
  id : String                       // Validated ISO-3166-1 Alpha-3 (for Country)
  kind : EntityKind
  name : String
  region : String
  claims : Array[Claim]             // Sorted by indicator_id
}

#derive(Eq, Debug)
pub(all) struct WorldSnapshot {
  schema_version : String           // "1.0.0"
  snapshot_id : String              // ISO-8601 UTC timestamp
  reference_year : Int
  indicators : Array[IndicatorSpec] // Sorted by id
  entities : Array[EntityRecord]    // Sorted by id
}

// ============================================================================
// 4. Weight Profiles & Glass-Box Score Output
// ============================================================================

#derive(Eq, Debug)
pub(all) enum NormalizationMode {
  AnchoredPercent // Default: Winsorized [0.0, 100.0]
  ZScore          // Analytical mode: Standard deviations from reference mean
}

#derive(Eq, Debug)
pub(all) enum AggregationMode {
  Arithmetic      // Default: Weighted mean over available claims
  Geometric       // Non-compensatory damped geometric mean (floor = 1.0)
}

#derive(Eq, Debug)
pub(all) struct WeightProfile {
  profile_id : String
  normalization : NormalizationMode
  aggregation : AggregationMode
  min_coverage_ratio : Double       // Default: 0.60
  min_trust_tier : TrustTier        // Default: AnchoredSnapshot
  indicator_weights : Map[String, Double]
}

#derive(Eq, Debug)
pub(all) enum TrendDirection {
  Improving
  Stable
  Declining
  Unknown
}

#derive(Eq, Debug)
pub(all) struct IndicatorBreakdown {
  indicator_id : String
  raw_value : Double?
  observed_year : Int?
  normalized_score : Double?
  effective_weight : Double
  freshness_factor : Double         // [0.0, 1.0]
  delta_3y : Double?
  delta_5y : Double?
  trend : TrendDirection
  highest_trust_tier : TrustTier?
  proofs : Array[VerificationRef]
}

#derive(Eq, Debug)
pub(all) struct EntityScore {
  entity_id : String
  overall_score : Double
  domain_scores : Map[String, Double]
  coverage_ratio : Double           // [0.0, 1.0]
  freshness_score : Double          // [0.0, 1.0]
  overall_trend : TrendDirection
  breakdowns : Array[IndicatorBreakdown]
}

#derive(Eq, Debug)
pub(all) enum InsufficientReason {
  CoverageBelowThreshold(Double, Double) // (actual, required)
  NoValidClaims
  AllWeightsZero
}

#derive(Eq, Debug)
pub(all) enum ScoreOutcome {
  Computed(EntityScore)
  InsufficientData(String, InsufficientReason)
}

///|
/// Deterministic score trajectory delta between two historical years (`from_year < to_year`).
/// Computed strictly inside the MoonBit core; never imputed when either endpoint lacks coverage.
#derive(Eq, Debug)
pub(all) struct EntityScoreDelta {
  entity_id : String
  from_year : Int
  to_year : Int
  from_score : Double
  to_score : Double
  delta : Double
  from_coverage : Double
  to_coverage : Double
  domain_deltas : Map[String, Double]
}

///|
#derive(Eq, Debug)
pub(all) enum ScoreDeltaOutcome {
  Computed(EntityScoreDelta)
  InsufficientData(String, Int, Int, InsufficientReason)
}
