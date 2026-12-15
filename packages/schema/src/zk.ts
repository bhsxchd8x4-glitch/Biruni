import { z } from "zod";
import { Iso3CodeSchema } from "./policy.js";
import {
  HttpUrlSchema,
  IsoUtcTimestampSchema,
  NonEmptyStringSchema,
  Sha256HexSchema,
} from "./primitives.js";
import { MidnightNetworkSchema } from "./verification.js";

export const ZkProofClassSchema = z.enum([
  "citizen_bridging_vote",
  "threshold_compliance",
  "snapshot_anchor",
]);

/**
 * Honest separation between live Midnight on-chain indexer proofs and local offline
 * reference simulations (`docs/phase3-spec.md` §1.2).
 */
export const ZkVerificationModeSchema = z.enum([
  "onchain_indexer",
  "reference_simulation",
]);

export const ThresholdOperatorSchema = z.enum(["lte", "gte", "within_band"]);

/**
 * Selective-disclosure threshold compliance claim (e.g., audited ESG/CO2 compliance
 * proved via Midnight Compact circuit without exposing private raw ledgers).
 */
export const ThresholdComplianceClaimSchema = z
  .object({
    entity_id: Iso3CodeSchema,
    indicator_id: NonEmptyStringSchema,
    rule_id: NonEmptyStringSchema,
    operator: ThresholdOperatorSchema,
    threshold_display: NonEmptyStringSchema,
    passed: z.boolean(),
    private_inputs_disclosed: z.literal(false),
  })
  .strict();

export const ZkAttestationRecordSchema = z
  .object({
    attestation_id: z
      .string()
      .regex(
        /^[a-z0-9][a-z0-9._-]{2,63}$/,
        "attestation_id must be 3-64 lowercase alphanumeric characters (plus '.', '_', '-')",
      ),
    proof_class: ZkProofClassSchema,
    verification_mode: ZkVerificationModeSchema,
    network: MidnightNetworkSchema,
    contract_id: NonEmptyStringSchema,
    tx_ref: NonEmptyStringSchema,
    nullifier_hash: Sha256HexSchema,
    verified_rule_id: NonEmptyStringSchema,
    circuit_name: NonEmptyStringSchema,
    public_commitment_sha256: Sha256HexSchema,
    attested_at_utc: IsoUtcTimestampSchema,
    entity_id: Iso3CodeSchema.nullable(),
    threshold_claim: ThresholdComplianceClaimSchema.nullable(),
    note: NonEmptyStringSchema,
  })
  .strict()
  .superRefine((rec, ctx) => {
    if (rec.proof_class === "threshold_compliance" && rec.threshold_claim === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["threshold_claim"],
        message: 'A "threshold_compliance" ZK attestation requires a non-null threshold_claim',
      });
    }
    if (
      rec.threshold_claim !== null &&
      rec.entity_id !== null &&
      rec.threshold_claim.entity_id !== rec.entity_id
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["threshold_claim", "entity_id"],
        message: "threshold_claim.entity_id must match attestation entity_id",
      });
    }
  });

/**
 * Gasless citizen DUST sponsorship policy (`docs/product-and-economics.md` §4).
 * Enforces structural invariants: 1 vote per nullifier per claim, payer !== authorizer.
 */
export const DustSponsorPolicySchema = z
  .object({
    sponsorship_enabled: z.boolean(),
    mode: z.enum(["night_backed_dust_relay", "simulation_only"]),
    max_proofs_per_nullifier_per_claim: z.literal(1),
    max_sponsored_tx_per_epoch: z.number().int().positive(),
    epoch_duration_seconds: z.number().int().positive(),
    payer_is_not_authorizer: z.literal(true),
  })
  .strict();

/**
 * Canonical Phase 3 Trust Tier 3 sidecar (`data/zk_attestations.json`).
 */
export const ZkAttestationBundleSchema = z
  .object({
    schema_version: z.literal("1.0.0"),
    generated_at_utc: IsoUtcTimestampSchema,
    snapshot_id: NonEmptyStringSchema,
    world_data_sha256: Sha256HexSchema,
    indexer_endpoint: HttpUrlSchema.nullable(),
    sponsor_policy: DustSponsorPolicySchema,
    attestations: z.array(ZkAttestationRecordSchema),
  })
  .strict()
  .superRefine((bundle, ctx) => {
    const seenIds = new Set<string>();
    const seenRuleNullifiers = new Set<string>();

    bundle.attestations.forEach((att, idx) => {
      if (seenIds.has(att.attestation_id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["attestations", idx, "attestation_id"],
          message: `Duplicate ZK attestation_id "${att.attestation_id}"`,
        });
      }
      seenIds.add(att.attestation_id);

      const key = `${att.verified_rule_id}::${att.nullifier_hash}`;
      if (seenRuleNullifiers.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["attestations", idx, "nullifier_hash"],
          message: `Duplicate nullifier_hash "${att.nullifier_hash}" for rule "${att.verified_rule_id}"`,
        });
      }
      seenRuleNullifiers.add(key);
    });
  });

export type ZkNullifierScope = "bridging_vote" | "threshold_compliance" | "snapshot_anchor";

/**
 * Canonical domain separator shared across pipeline, contracts, and browser preview
 * so deterministic nullifiers match across all runtimes.
 */
export function buildCanonicalNullifierDomain(scope: ZkNullifierScope, targetId: string): string {
  return `biruni:midnight:nullifier:v1:${scope}:${targetId}`;
}

export type ZkProofClass = z.infer<typeof ZkProofClassSchema>;
export type ZkVerificationMode = z.infer<typeof ZkVerificationModeSchema>;
export type ThresholdOperator = z.infer<typeof ThresholdOperatorSchema>;
export type ThresholdComplianceClaim = z.infer<typeof ThresholdComplianceClaimSchema>;
export type ZkAttestationRecord = z.infer<typeof ZkAttestationRecordSchema>;
export type DustSponsorPolicy = z.infer<typeof DustSponsorPolicySchema>;
export type ZkAttestationBundle = z.infer<typeof ZkAttestationBundleSchema>;
