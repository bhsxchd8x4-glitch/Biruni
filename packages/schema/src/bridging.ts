import { z } from "zod";
import { Iso3CodeSchema } from "./policy.js";
import {
  FiniteNumberSchema,
  HttpUrlSchema,
  IsoUtcTimestampSchema,
  NonEmptyStringSchema,
  Sha256HexSchema,
} from "./primitives.js";
import { ZkVerificationModeSchema } from "./zk.js";

export const BridgingConsensusStatusSchema = z.enum([
  "bridging_consensus_helpful",
  "bridging_consensus_disputed",
  "polarized_no_consensus",
  "insufficient_votes",
]);

export const BridgingVoteDirectionSchema = z.enum(["helpful", "disputed"]);

/**
 * Anonymous per-claim vote input fed into the bridging matrix-factorization engine.
 * `voter_handle` is a pseudonymous epoch/cohort identifier — never a real identity.
 */
export const BridgingVoteInputSchema = z
  .object({
    voter_handle: NonEmptyStringSchema,
    claim_id: z
      .string()
      .regex(/^[a-z0-9][a-z0-9._-]{2,63}$/, "claim_id must be 3-64 lowercase alphanumeric characters"),
    nullifier_hash: Sha256HexSchema,
    direction: BridgingVoteDirectionSchema,
  })
  .strict();

export const BridgingFactorBreakdownSchema = z
  .object({
    common_ground_intercept: FiniteNumberSchema,
    polarization_factor: FiniteNumberSchema,
    global_intercept: FiniteNumberSchema,
    camp_a_helpful: z.number().int().min(0),
    camp_a_disputed: z.number().int().min(0),
    camp_b_helpful: z.number().int().min(0),
    camp_b_disputed: z.number().int().min(0),
    unique_nullifier_count: z.number().int().min(0),
  })
  .strict();

/**
 * Media-claim bridging record (`docs/scoring-model.md` §7.2).
 * Explicitly separated from country scores (`non_scored_guardrail: true`) and from
 * structural outlet transparency (`data/media_context.json`).
 */
export const BridgingClaimRecordSchema = z
  .object({
    claim_id: z
      .string()
      .regex(/^[a-z0-9][a-z0-9._-]{2,63}$/, "claim_id must be 3-64 lowercase alphanumeric characters"),
    entity_id: Iso3CodeSchema,
    outlet_id: z
      .string()
      .regex(/^[a-z0-9][a-z0-9._-]{2,63}$/, "outlet_id must be 3-64 lowercase alphanumeric characters"),
    article_title: NonEmptyStringSchema,
    claim_summary: NonEmptyStringSchema,
    article_url: HttpUrlSchema,
    primary_evidence_url: HttpUrlSchema,
    published_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "published_date must be YYYY-MM-DD"),
    verification_mode: ZkVerificationModeSchema,
    consensus_status: BridgingConsensusStatusSchema,
    factors: BridgingFactorBreakdownSchema,
    nullifier_merkle_root: Sha256HexSchema,
    non_scored_guardrail: z.literal(true),
  })
  .strict();

/**
 * Canonical Phase 3 Bridging Media Trust sidecar (`data/bridging_claims.json`).
 */
export const BridgingClaimsBundleSchema = z
  .object({
    schema_version: z.literal("1.0.0"),
    generated_at_utc: IsoUtcTimestampSchema,
    snapshot_id: NonEmptyStringSchema,
    algorithm_id: z.literal("biruni-bridging-mf-v1"),
    claims: z.array(BridgingClaimRecordSchema),
  })
  .strict()
  .superRefine((bundle, ctx) => {
    const seen = new Set<string>();
    bundle.claims.forEach((claim, idx) => {
      if (seen.has(claim.claim_id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["claims", idx, "claim_id"],
          message: `Duplicate bridging claim_id "${claim.claim_id}"`,
        });
      }
      seen.add(claim.claim_id);
    });
  });

export type BridgingConsensusStatus = z.infer<typeof BridgingConsensusStatusSchema>;
export type BridgingVoteDirection = z.infer<typeof BridgingVoteDirectionSchema>;
export type BridgingVoteInput = z.infer<typeof BridgingVoteInputSchema>;
export type BridgingFactorBreakdown = z.infer<typeof BridgingFactorBreakdownSchema>;
export type BridgingClaimRecord = z.infer<typeof BridgingClaimRecordSchema>;
export type BridgingClaimsBundle = z.infer<typeof BridgingClaimsBundleSchema>;
