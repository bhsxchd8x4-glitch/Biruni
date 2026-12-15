import { z } from "zod";
import {
  IsoUtcTimestampSchema,
  NonEmptyHexStringSchema,
  NonEmptyStringSchema,
  Sha256HexSchema,
} from "./primitives.js";

/**
 * Trust level of a claim proof.
 * Mirrors `TrustTier` in `core/src/model.mbt`.
 */
export const TrustTierSchema = z.enum([
  "Raw",
  "AnchoredSnapshot",
  "SignedMultiSource",
  "ZkAttested",
]);

export const SourceUrlHashProofSchema = z
  .object({
    type: z.literal("SourceUrlHash"),
    source_url: z.string().url(),
    fetched_at_utc: IsoUtcTimestampSchema,
    payload_sha256: Sha256HexSchema,
  })
  .strict();

export const SignatureAlgorithmSchema = z.enum(["ed25519", "ecdsa-p256"]);

export const SignatureProofSchema = z
  .object({
    type: z.literal("CryptographicSignature"),
    attester_id: NonEmptyStringSchema,
    algorithm: SignatureAlgorithmSchema,
    signature_hex: NonEmptyHexStringSchema,
    signed_at_utc: IsoUtcTimestampSchema,
  })
  .strict();

export const MidnightNetworkSchema = z.enum(["mainnet", "preprod", "preview", "testnet"]);

export const MidnightZkProofSchema = z
  .object({
    type: z.literal("MidnightZk"),
    network: MidnightNetworkSchema,
    contract_id: NonEmptyStringSchema,
    tx_ref: NonEmptyStringSchema,
    nullifier_hash: NonEmptyHexStringSchema,
    verified_rule_id: NonEmptyStringSchema,
  })
  .strict();

/**
 * Tagged union mirroring `VerificationPayload` in `core/src/model.mbt`.
 */
export const VerificationPayloadSchema = z.discriminatedUnion("type", [
  SourceUrlHashProofSchema,
  SignatureProofSchema,
  MidnightZkProofSchema,
]);

const EXPECTED_PAYLOAD_BY_TIER: Readonly<
  Record<Exclude<z.infer<typeof TrustTierSchema>, "Raw">, z.infer<typeof VerificationPayloadSchema>["type"]>
> = {
  AnchoredSnapshot: "SourceUrlHash",
  SignedMultiSource: "CryptographicSignature",
  ZkAttested: "MidnightZk",
};

/**
 * Claim provenance reference mirroring `VerificationRef` in `core/src/model.mbt`.
 * Enforces tier/payload alignment for all non-Raw trust tiers.
 */
export const VerificationRefSchema = z
  .object({
    tier: TrustTierSchema,
    payload: VerificationPayloadSchema,
  })
  .strict()
  .superRefine((ref, ctx) => {
    if (ref.tier === "Raw") {
      return;
    }
    const expectedType = EXPECTED_PAYLOAD_BY_TIER[ref.tier];
    if (ref.payload.type !== expectedType) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["payload", "type"],
        message: `VerificationRef with tier "${ref.tier}" requires payload type "${expectedType}", received "${ref.payload.type}"`,
      });
    }
  });

export type TrustTier = z.infer<typeof TrustTierSchema>;
export type SourceUrlHashProof = z.infer<typeof SourceUrlHashProofSchema>;
export type SignatureAlgorithm = z.infer<typeof SignatureAlgorithmSchema>;
export type SignatureProof = z.infer<typeof SignatureProofSchema>;
export type MidnightNetwork = z.infer<typeof MidnightNetworkSchema>;
export type MidnightZkProof = z.infer<typeof MidnightZkProofSchema>;
export type VerificationPayload = z.infer<typeof VerificationPayloadSchema>;
export type VerificationRef = z.infer<typeof VerificationRefSchema>;
