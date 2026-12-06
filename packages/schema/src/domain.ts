import { z } from "zod";
import {
  FiniteNumberSchema,
  IsoUtcTimestampSchema,
  NonEmptyStringSchema,
} from "./primitives.js";
import { VerificationRefSchema } from "./verification.js";

/** Mirrors `Domain` in `core/src/model.mbt`. */
export const DomainSchema = z.enum([
  "QualityOfLife",
  "Economy",
  "Ecology",
  "RuleOfLawAndMedia",
]);

const HigherIsBetterPolaritySchema = z
  .object({
    type: z.literal("HigherIsBetter"),
  })
  .strict();

const LowerIsBetterPolaritySchema = z
  .object({
    type: z.literal("LowerIsBetter"),
  })
  .strict();

const TargetBandPolarityObjectSchema = z
  .object({
    type: z.literal("TargetBand"),
    low: FiniteNumberSchema,
    high: FiniteNumberSchema,
  })
  .strict();

/**
 * Mirrors `Polarity` in `core/src/model.mbt`.
 * Enforces `low <= high` for `TargetBand`.
 */
export const PolaritySchema = z
  .discriminatedUnion("type", [
    HigherIsBetterPolaritySchema,
    LowerIsBetterPolaritySchema,
    TargetBandPolarityObjectSchema,
  ])
  .superRefine((polarity, ctx) => {
    if (polarity.type === "TargetBand" && polarity.low > polarity.high) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["high"],
        message: `TargetBand requires low <= high, received low=${polarity.low} > high=${polarity.high}`,
      });
    }
  });

/** Mirrors `ScaleTransform` in `core/src/model.mbt`. */
export const ScaleTransformSchema = z.enum(["Linear", "Log10"]);

/** Mirrors `UnitScope` in `core/src/model.mbt`. */
export const UnitScopeSchema = z.enum([
  "PerCapita",
  "Aggregate",
  "Ratio",
  "Index",
]);

/** Mirrors `MethodReliability` in `core/src/model.mbt`. */
export const MethodReliabilitySchema = z.enum([
  "High",
  "Medium",
  "Experimental",
]);

/**
 * Mirrors `IndicatorSpec` in `core/src/model.mbt`.
 * Enforces OBL-06 structural bounds:
 * - `anchor_max > anchor_min`
 * - `reference_stddev > 0`
 * - if `transform === "Log10"`, `anchor_min > 0`
 */
export const IndicatorSpecSchema = z
  .object({
    id: NonEmptyStringSchema,
    domain: DomainSchema,
    label: NonEmptyStringSchema,
    unit: NonEmptyStringSchema,
    unit_scope: UnitScopeSchema,
    polarity: PolaritySchema,
    transform: ScaleTransformSchema,
    reliability: MethodReliabilitySchema,
    anchor_min: FiniteNumberSchema,
    anchor_max: FiniteNumberSchema,
    reference_mean: FiniteNumberSchema,
    reference_stddev: FiniteNumberSchema,
    publisher: NonEmptyStringSchema,
    license: NonEmptyStringSchema,
    methodology_url: z.string().url(),
  })
  .strict()
  .superRefine((spec, ctx) => {
    if (spec.anchor_max <= spec.anchor_min) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["anchor_max"],
        message: `OBL-06: anchor_max (${spec.anchor_max}) must be strictly greater than anchor_min (${spec.anchor_min})`,
      });
    }
    if (spec.reference_stddev <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reference_stddev"],
        message: `OBL-06: reference_stddev (${spec.reference_stddev}) must be strictly greater than 0`,
      });
    }
    if (spec.transform === "Log10" && spec.anchor_min <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["anchor_min"],
        message: `OBL-06: Log10 transform requires anchor_min (${spec.anchor_min}) > 0`,
      });
    }
  });

/** Mirrors `EntityKind` in `core/src/model.mbt`. */
export const EntityKindSchema = z.enum([
  "Country",
  "Organization",
  "MediaOutlet",
  "Event",
]);

/** Mirrors `HistoricalPoint` in `core/src/model.mbt`. */
export const HistoricalPointSchema = z
  .object({
    year: z.number().int(),
    value: FiniteNumberSchema,
  })
  .strict();

/** Mirrors `Claim` in `core/src/model.mbt`. */
export const ClaimSchema = z
  .object({
    claim_id: NonEmptyStringSchema,
    indicator_id: NonEmptyStringSchema,
    value: FiniteNumberSchema,
    observed_year: z.number().int(),
    history: z.array(HistoricalPointSchema),
    proofs: z.array(VerificationRefSchema),
  })
  .strict();

/** Mirrors `EntityRecord` in `core/src/model.mbt`. */
export const EntityRecordSchema = z
  .object({
    id: NonEmptyStringSchema,
    kind: EntityKindSchema,
    name: NonEmptyStringSchema,
    region: NonEmptyStringSchema,
    claims: z.array(ClaimSchema),
  })
  .strict();

/**
 * Mirrors `WorldSnapshot` in `core/src/model.mbt`.
 * Enforces unique indicator IDs, unique entity IDs, and valid claim indicator references.
 */
export const WorldSnapshotSchema = z
  .object({
    schema_version: NonEmptyStringSchema,
    snapshot_id: IsoUtcTimestampSchema,
    reference_year: z.number().int(),
    indicators: z.array(IndicatorSpecSchema),
    entities: z.array(EntityRecordSchema),
  })
  .strict()
  .superRefine((snapshot, ctx) => {
    const indicatorIds = new Set<string>();
    for (let i = 0; i < snapshot.indicators.length; i += 1) {
      const indicator = snapshot.indicators[i];
      if (!indicator) {
        continue;
      }
      if (indicatorIds.has(indicator.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["indicators", i, "id"],
          message: `Duplicate indicator id "${indicator.id}"`,
        });
      } else {
        indicatorIds.add(indicator.id);
      }
    }

    const entityIds = new Set<string>();
    for (let eIdx = 0; eIdx < snapshot.entities.length; eIdx += 1) {
      const entity = snapshot.entities[eIdx];
      if (!entity) {
        continue;
      }
      if (entityIds.has(entity.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["entities", eIdx, "id"],
          message: `Duplicate entity id "${entity.id}"`,
        });
      } else {
        entityIds.add(entity.id);
      }

      for (let cIdx = 0; cIdx < entity.claims.length; cIdx += 1) {
        const claim = entity.claims[cIdx];
        if (!claim) {
          continue;
        }
        if (!indicatorIds.has(claim.indicator_id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["entities", eIdx, "claims", cIdx, "indicator_id"],
            message: `Claim "${claim.claim_id}" references unknown indicator_id "${claim.indicator_id}"`,
          });
        }
      }
    }
  });

export type Domain = z.infer<typeof DomainSchema>;
export type Polarity = z.infer<typeof PolaritySchema>;
export type ScaleTransform = z.infer<typeof ScaleTransformSchema>;
export type UnitScope = z.infer<typeof UnitScopeSchema>;
export type MethodReliability = z.infer<typeof MethodReliabilitySchema>;
export type IndicatorSpec = z.infer<typeof IndicatorSpecSchema>;
export type EntityKind = z.infer<typeof EntityKindSchema>;
export type HistoricalPoint = z.infer<typeof HistoricalPointSchema>;
export type Claim = z.infer<typeof ClaimSchema>;
export type EntityRecord = z.infer<typeof EntityRecordSchema>;
export type WorldSnapshot = z.infer<typeof WorldSnapshotSchema>;
