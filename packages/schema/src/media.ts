import { z } from "zod";
import { Iso3CodeSchema } from "./policy.js";
import {
  FiniteNumberSchema,
  HttpUrlSchema,
  IsoUtcTimestampSchema,
  NonEmptyStringSchema,
} from "./primitives.js";

/**
 * Single RSF World Press Freedom contextual sub-index score (0–100, higher = freer).
 * Extracted strictly from Data360 `UNIT_MEASURE === "SCORE"` rows.
 */
export const RsfSubIndexValueSchema = z
  .object({
    score: FiniteNumberSchema.min(0).max(100),
    observed_year: z.number().int().min(2000).max(2100),
  })
  .strict();

/**
 * Country-level RSF 5-Context breakdown (`RWB_PFI_PLC`, `ECC`, `LGC`, `SLC`, `SFTY`).
 */
export const CountryMediaContextSchema = z
  .object({
    entity_id: Iso3CodeSchema,
    rsf_year: z.number().int().min(2000).max(2100),
    political: RsfSubIndexValueSchema.nullable(),
    economic: RsfSubIndexValueSchema.nullable(),
    legislative: RsfSubIndexValueSchema.nullable(),
    social: RsfSubIndexValueSchema.nullable(),
    safety: RsfSubIndexValueSchema.nullable(),
    source_url: HttpUrlSchema,
  })
  .strict();

export const OwnershipModelSchema = z.enum([
  "public_service",
  "nonprofit_foundation",
  "cooperative_reader_funded",
  "commercial_private",
  "state_owned",
]);

export const TransparencyCheckStatusSchema = z.enum([
  "verified",
  "partial",
  "not_published",
]);

/**
 * Measurable structural transparency criterion (`docs/scoring-model.md` §7.1).
 * Any "verified" status MUST link a verifiable primary HTTP(S) evidence URL.
 */
export const TransparencyCriterionSchema = z
  .object({
    status: TransparencyCheckStatusSchema,
    evidence_url: HttpUrlSchema.nullable(),
    note: NonEmptyStringSchema,
  })
  .strict()
  .superRefine((item, ctx) => {
    if (item.status === "verified" && item.evidence_url === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["evidence_url"],
        message: 'A "verified" transparency criterion requires a non-null primary evidence_url',
      });
    }
  });

export const MediaTransparencyCriteriaSchema = z
  .object({
    ownership_disclosure: TransparencyCriterionSchema,
    corrections_policy: TransparencyCriterionSchema,
    editorial_charter: TransparencyCriterionSchema,
    primary_source_linking: TransparencyCriterionSchema,
  })
  .strict();

/**
 * Media outlet structural transparency record (`EntityKind::MediaOutlet`).
 * Measures verifiable institutional disclosure — never subjective popularity voting.
 */
export const MediaOutletRecordSchema = z
  .object({
    outlet_id: z
      .string()
      .regex(
        /^[a-z0-9][a-z0-9._-]{2,63}$/,
        "outlet_id must be 3-64 lowercase alphanumeric characters (plus '.', '_', '-')",
      ),
    entity_id: Iso3CodeSchema,
    entity_kind: z.literal("MediaOutlet"),
    name: NonEmptyStringSchema,
    ownership_model: OwnershipModelSchema,
    website_url: HttpUrlSchema,
    criteria: MediaTransparencyCriteriaSchema,
    audited_at_utc: IsoUtcTimestampSchema,
  })
  .strict();

/**
 * Canonical Phase 2 M2.3 sidecar (`data/media_context.json`).
 */
export const MediaContextSnapshotSchema = z
  .object({
    schema_version: z.literal("1.0.0"),
    generated_at_utc: IsoUtcTimestampSchema,
    source_license: NonEmptyStringSchema,
    countries: z.array(CountryMediaContextSchema),
    outlets: z.array(MediaOutletRecordSchema),
  })
  .strict()
  .superRefine((snapshot, ctx) => {
    const seenCountries = new Set<string>();
    snapshot.countries.forEach((c, idx) => {
      if (seenCountries.has(c.entity_id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["countries", idx, "entity_id"],
          message: `Duplicate media context for entity_id "${c.entity_id}"`,
        });
      }
      seenCountries.add(c.entity_id);
    });

    const seenOutlets = new Set<string>();
    snapshot.outlets.forEach((o, idx) => {
      if (seenOutlets.has(o.outlet_id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["outlets", idx, "outlet_id"],
          message: `Duplicate media outlet_id "${o.outlet_id}"`,
        });
      }
      seenOutlets.add(o.outlet_id);
    });
  });

export type RsfSubIndexValue = z.infer<typeof RsfSubIndexValueSchema>;
export type CountryMediaContext = z.infer<typeof CountryMediaContextSchema>;
export type OwnershipModel = z.infer<typeof OwnershipModelSchema>;
export type TransparencyCheckStatus = z.infer<typeof TransparencyCheckStatusSchema>;
export type TransparencyCriterion = z.infer<typeof TransparencyCriterionSchema>;
export type MediaTransparencyCriteria = z.infer<typeof MediaTransparencyCriteriaSchema>;
export type MediaOutletRecord = z.infer<typeof MediaOutletRecordSchema>;
export type MediaContextSnapshot = z.infer<typeof MediaContextSnapshotSchema>;
