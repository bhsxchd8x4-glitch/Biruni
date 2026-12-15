import { z } from "zod";
import {
  HttpUrlSchema,
  IsoUtcTimestampSchema,
  NonEmptyHexStringSchema,
  NonEmptyStringSchema,
  Sha256HexSchema,
} from "./primitives.js";
import { SignatureAlgorithmSchema } from "./verification.js";

/** Domain separation tag for canonical Phase 2 snapshot attestations. */
export const ATTESTATION_MESSAGE_DOMAIN = "biruni-attestation-v1" as const;

export const AttesterStatusSchema = z.enum(["active", "rotated", "revoked"]);

export const AttesterKeyClassSchema = z.enum([
  "ci_pipeline",
  "accredited_auditor",
  "community_mirror",
  "reference_test",
]);

export const AttesterRoleSchema = z.enum([
  "pipeline_builder",
  "ngo_auditor",
  "academic_verifier",
  "media_monitor",
  "community_mirror",
]);

export const AttestationScopeSchema = z.enum([
  "full_snapshot",
  "indicators_only",
  "policy_context",
  "media_context",
]);

export const CorrectionOutcomeSchema = z.enum([
  "open_challenge",
  "upheld_corrected",
  "dismissed",
  "retracted",
]);

/** Base64-encoded SubjectPublicKeyInfo (SPKI DER) public key. */
export const Base64SpkiKeySchema = z
  .string()
  .min(32)
  .regex(/^[A-Za-z0-9+/]+=*$/, "Expected base64-encoded SPKI DER public key");

/** Canonical lowercase hex signature (Ed25519 = 64 B / 128 hex; ECDSA P-256 IEEE P1363 = 64 B / 128 hex). */
export const CanonicalSignatureHexSchema = NonEmptyHexStringSchema.regex(
  /^[a-f0-9]{128}$/,
  "Expected 128-character lowercase hexadecimal signature (64-byte Ed25519 or ECDSA P-256 IEEE P1363)",
);

export const AttesterAccuracyStatsSchema = z
  .object({
    total_attestations: z.number().int().min(0),
    verified_clean: z.number().int().min(0),
    upheld_corrections: z.number().int().min(0),
    open_challenges: z.number().int().min(0),
  })
  .strict()
  .superRefine((stats, ctx) => {
    const accounted =
      stats.verified_clean + stats.upheld_corrections + stats.open_challenges;
    if (accounted > stats.total_attestations) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["total_attestations"],
        message: `total_attestations (${stats.total_attestations}) must be >= verified_clean + upheld_corrections + open_challenges (${accounted})`,
      });
    }
  });

export const AttesterRecordSchema = z
  .object({
    attester_id: z
      .string()
      .regex(
        /^[a-z0-9][a-z0-9._-]{2,63}$/,
        "attester_id must be 3-64 lowercase alphanumeric characters (plus '.', '_', '-')",
      ),
    name: NonEmptyStringSchema,
    organization: NonEmptyStringSchema,
    role: AttesterRoleSchema,
    key_class: AttesterKeyClassSchema,
    status: AttesterStatusSchema,
    algorithm: SignatureAlgorithmSchema,
    public_key_spki_b64: Base64SpkiKeySchema,
    key_fingerprint_sha256: Sha256HexSchema,
    valid_from_utc: IsoUtcTimestampSchema,
    revoked_at_utc: IsoUtcTimestampSchema.nullable(),
    revocation_reason: NonEmptyStringSchema.nullable(),
    website_url: HttpUrlSchema,
    accuracy_stats: AttesterAccuracyStatsSchema,
  })
  .strict()
  .superRefine((rec, ctx) => {
    if (rec.status === "revoked" && rec.revoked_at_utc === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["revoked_at_utc"],
        message: 'Revoked attester must specify a non-null "revoked_at_utc" timestamp',
      });
    }
    if (rec.status !== "revoked" && rec.revoked_at_utc !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["revoked_at_utc"],
        message: 'Non-revoked attester must have "revoked_at_utc" set to null',
      });
    }
  });

export const CorrectionLedgerEntrySchema = z
  .object({
    correction_id: NonEmptyStringSchema,
    attester_id: NonEmptyStringSchema,
    target_claim_or_snapshot: NonEmptyStringSchema,
    reported_at_utc: IsoUtcTimestampSchema,
    resolved_at_utc: IsoUtcTimestampSchema.nullable(),
    outcome: CorrectionOutcomeSchema,
    summary: NonEmptyStringSchema,
    evidence_url: HttpUrlSchema,
  })
  .strict()
  .superRefine((entry, ctx) => {
    if (entry.outcome !== "open_challenge" && entry.resolved_at_utc === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["resolved_at_utc"],
        message: `Resolved correction outcome "${entry.outcome}" requires a non-null resolved_at_utc`,
      });
    }
  });

/**
 * Public Attester Registry & Accuracy/Correction Ledger (`data/attesters.json`).
 * Contains strictly public keys (never private key material).
 */
export const AttesterRegistrySchema = z
  .object({
    schema_version: z.literal("1.0.0"),
    updated_at_utc: IsoUtcTimestampSchema,
    attesters: z.array(AttesterRecordSchema),
    corrections: z.array(CorrectionLedgerEntrySchema),
  })
  .strict()
  .superRefine((registry, ctx) => {
    const knownAttesters = new Set<string>();
    registry.attesters.forEach((att, idx) => {
      if (knownAttesters.has(att.attester_id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["attesters", idx, "attester_id"],
          message: `Duplicate attester_id "${att.attester_id}"`,
        });
      }
      knownAttesters.add(att.attester_id);
    });

    const seenCorrections = new Set<string>();
    registry.corrections.forEach((entry, idx) => {
      if (seenCorrections.has(entry.correction_id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["corrections", idx, "correction_id"],
          message: `Duplicate correction_id "${entry.correction_id}"`,
        });
      }
      seenCorrections.add(entry.correction_id);

      if (!knownAttesters.has(entry.attester_id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["corrections", idx, "attester_id"],
          message: `Correction references unknown attester_id "${entry.attester_id}"`,
        });
      }
    });
  });

export const ManifestAttestationSchema = z
  .object({
    attestation_id: NonEmptyStringSchema,
    attester_id: NonEmptyStringSchema,
    algorithm: SignatureAlgorithmSchema,
    signature_hex: CanonicalSignatureHexSchema,
    signed_at_utc: IsoUtcTimestampSchema,
    scope: AttestationScopeSchema,
    note: NonEmptyStringSchema.optional(),
  })
  .strict();

/**
 * Signed snapshot attestation sidecar (`data/attestations.json`).
 * Cryptographically binds `data/manifest.json` artifact SHA-256 digests to registered attesters.
 */
export const AttestationBundleSchema = z
  .object({
    schema_version: z.literal("1.0.0"),
    snapshot_id: IsoUtcTimestampSchema,
    manifest_schema_version: NonEmptyStringSchema,
    world_data_sha256: Sha256HexSchema,
    countries_geojson_sha256: Sha256HexSchema,
    attestations: z.array(ManifestAttestationSchema),
  })
  .strict()
  .superRefine((bundle, ctx) => {
    const seen = new Set<string>();
    bundle.attestations.forEach((item, idx) => {
      if (seen.has(item.attestation_id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["attestations", idx, "attestation_id"],
          message: `Duplicate attestation_id "${item.attestation_id}"`,
        });
      }
      seen.add(item.attestation_id);
    });
  });

export interface CanonicalAttestationInput {
  snapshot_id: string;
  manifest_schema_version: string;
  world_data_sha256: string;
  countries_geojson_sha256: string;
  attester_id: string;
  scope: z.infer<typeof AttestationScopeSchema>;
  signed_at_utc: string;
}

/**
 * Builds the deterministic UTF-8 message signed by `pipeline/` (`node:crypto`)
 * and verified in the browser by `VerifierPort` (`crypto.subtle`).
 */
export function buildCanonicalAttestationMessage(input: CanonicalAttestationInput): string {
  return [
    ATTESTATION_MESSAGE_DOMAIN,
    `snapshot_id:${input.snapshot_id}`,
    `schema_version:${input.manifest_schema_version}`,
    `world_data_sha256:${input.world_data_sha256}`,
    `countries_geojson_sha256:${input.countries_geojson_sha256}`,
    `attester_id:${input.attester_id}`,
    `scope:${input.scope}`,
    `signed_at_utc:${input.signed_at_utc}`,
  ].join("\n");
}

export type AttesterStatus = z.infer<typeof AttesterStatusSchema>;
export type AttesterKeyClass = z.infer<typeof AttesterKeyClassSchema>;
export type AttesterRole = z.infer<typeof AttesterRoleSchema>;
export type AttestationScope = z.infer<typeof AttestationScopeSchema>;
export type CorrectionOutcome = z.infer<typeof CorrectionOutcomeSchema>;
export type AttesterAccuracyStats = z.infer<typeof AttesterAccuracyStatsSchema>;
export type AttesterRecord = z.infer<typeof AttesterRecordSchema>;
export type CorrectionLedgerEntry = z.infer<typeof CorrectionLedgerEntrySchema>;
export type AttesterRegistry = z.infer<typeof AttesterRegistrySchema>;
export type ManifestAttestation = z.infer<typeof ManifestAttestationSchema>;
export type AttestationBundle = z.infer<typeof AttestationBundleSchema>;
