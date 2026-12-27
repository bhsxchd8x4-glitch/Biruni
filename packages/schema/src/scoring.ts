import { z } from "zod";
import { FiniteNumberSchema, NonEmptyStringSchema } from "./primitives.js";
import { TrustTierSchema, VerificationRefSchema } from "./verification.js";

/** Mirrors `NormalizationMode` in `core/src/model.mbt`. */
export const NormalizationModeSchema = z.enum(["AnchoredPercent", "ZScore"]);

/** Mirrors `AggregationMode` in `core/src/model.mbt`. */
export const AggregationModeSchema = z.enum(["Arithmetic", "Geometric"]);

/** Mirrors `WeightProfile` in `core/src/model.mbt`. */
export const WeightProfileSchema = z
  .object({
    profile_id: NonEmptyStringSchema,
    normalization: NormalizationModeSchema,
    aggregation: AggregationModeSchema,
    min_coverage_ratio: FiniteNumberSchema.min(0).max(1),
    min_trust_tier: TrustTierSchema,
    indicator_weights: z.record(NonEmptyStringSchema, FiniteNumberSchema.min(0)),
  })
  .strict();

/** Mirrors `TrendDirection` in `core/src/model.mbt`. */
export const TrendDirectionSchema = z.enum([
  "Improving",
  "Stable",
  "Declining",
  "Unknown",
]);

/** Mirrors `IndicatorBreakdown` in `core/src/model.mbt`. */
export const IndicatorBreakdownSchema = z
  .object({
    indicator_id: NonEmptyStringSchema,
    raw_value: FiniteNumberSchema.nullable(),
    observed_year: z.number().int().nullable(),
    normalized_score: FiniteNumberSchema.nullable(),
    effective_weight: FiniteNumberSchema.min(0),
    freshness_factor: FiniteNumberSchema.min(0).max(1),
    delta_3y: FiniteNumberSchema.nullable(),
    delta_5y: FiniteNumberSchema.nullable(),
    trend: TrendDirectionSchema,
    highest_trust_tier: TrustTierSchema.nullable(),
    proofs: z.array(VerificationRefSchema),
  })
  .strict();

/** Mirrors `EntityScore` in `core/src/model.mbt`. */
export const EntityScoreSchema = z
  .object({
    entity_id: NonEmptyStringSchema,
    overall_score: FiniteNumberSchema,
    domain_scores: z.record(NonEmptyStringSchema, FiniteNumberSchema),
    coverage_ratio: FiniteNumberSchema.min(0).max(1),
    freshness_score: FiniteNumberSchema.min(0).max(1),
    overall_trend: TrendDirectionSchema,
    breakdowns: z.array(IndicatorBreakdownSchema),
  })
  .strict();

const CoverageBelowThresholdReasonSchema = z
  .object({
    type: z.literal("CoverageBelowThreshold"),
    actual: FiniteNumberSchema,
    required: FiniteNumberSchema,
  })
  .strict();

const NoValidClaimsReasonSchema = z
  .object({
    type: z.literal("NoValidClaims"),
  })
  .strict();

const AllWeightsZeroReasonSchema = z
  .object({
    type: z.literal("AllWeightsZero"),
  })
  .strict();

/** Mirrors `InsufficientReason` in `core/src/model.mbt`. */
export const InsufficientReasonSchema = z.discriminatedUnion("type", [
  CoverageBelowThresholdReasonSchema,
  NoValidClaimsReasonSchema,
  AllWeightsZeroReasonSchema,
]);

const ComputedScoreOutcomeSchema = z
  .object({
    type: z.literal("Computed"),
    score: EntityScoreSchema,
  })
  .strict();

const InsufficientDataOutcomeSchema = z
  .object({
    type: z.literal("InsufficientData"),
    entity_id: NonEmptyStringSchema,
    reason: InsufficientReasonSchema,
  })
  .strict();

/** Mirrors `ScoreOutcome` in `core/src/model.mbt`. */
export const ScoreOutcomeSchema = z.discriminatedUnion("type", [
  ComputedScoreOutcomeSchema,
  InsufficientDataOutcomeSchema,
]);

export const ScoreOutcomesSchema = z.array(ScoreOutcomeSchema);
export const WeightProfilesSchema = z.array(WeightProfileSchema);

/** Mirrors `EntityScoreDelta` in `core/src/model.mbt`. */
export const EntityScoreDeltaSchema = z
  .object({
    entity_id: NonEmptyStringSchema,
    from_year: z.number().int(),
    to_year: z.number().int(),
    from_score: FiniteNumberSchema,
    to_score: FiniteNumberSchema,
    delta: FiniteNumberSchema,
    from_coverage: FiniteNumberSchema.min(0).max(1),
    to_coverage: FiniteNumberSchema.min(0).max(1),
    domain_deltas: z.record(NonEmptyStringSchema, FiniteNumberSchema),
  })
  .strict();

const ComputedScoreDeltaOutcomeSchema = z
  .object({
    type: z.literal("Computed"),
    delta: EntityScoreDeltaSchema,
  })
  .strict();

const InsufficientScoreDeltaOutcomeSchema = z
  .object({
    type: z.literal("InsufficientData"),
    entity_id: NonEmptyStringSchema,
    from_year: z.number().int(),
    to_year: z.number().int(),
    reason: InsufficientReasonSchema,
  })
  .strict();

/** Mirrors `ScoreDeltaOutcome` in `core/src/model.mbt`. */
export const ScoreDeltaOutcomeSchema = z.discriminatedUnion("type", [
  ComputedScoreDeltaOutcomeSchema,
  InsufficientScoreDeltaOutcomeSchema,
]);

export const ScoreDeltaOutcomesSchema = z.array(ScoreDeltaOutcomeSchema);

export type NormalizationMode = z.infer<typeof NormalizationModeSchema>;
export type AggregationMode = z.infer<typeof AggregationModeSchema>;
export type WeightProfile = z.infer<typeof WeightProfileSchema>;
export type TrendDirection = z.infer<typeof TrendDirectionSchema>;
export type IndicatorBreakdown = z.infer<typeof IndicatorBreakdownSchema>;
export type EntityScore = z.infer<typeof EntityScoreSchema>;
export type InsufficientReason = z.infer<typeof InsufficientReasonSchema>;
export type ScoreOutcome = z.infer<typeof ScoreOutcomeSchema>;
export type EntityScoreDelta = z.infer<typeof EntityScoreDeltaSchema>;
export type ScoreDeltaOutcome = z.infer<typeof ScoreDeltaOutcomeSchema>;
