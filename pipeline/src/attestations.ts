import {
  createHash,
  createPublicKey,
  sign as cryptoSign,
  verify as cryptoVerify,
  type KeyObject,
} from "node:crypto";
import {
  AttestationBundleSchema,
  AttesterRegistrySchema,
  buildCanonicalAttestationMessage,
  type AttestationBundle,
  type AttestationScope,
  type AttesterKeyClass,
  type AttesterRecord,
  type AttesterRegistry,
  type Manifest,
  type ManifestAttestation,
  type SignatureAlgorithm,
} from "@biruni/schema";

export type AttestationCheckStatus =
  | "verified_tier2"
  | "verified_reference"
  | "invalid_signature"
  | "revoked_attester"
  | "rotated_attester"
  | "unknown_attester"
  | "algorithm_mismatch"
  | "fingerprint_mismatch"
  | "manifest_mismatch";

export interface VerifiedAttestationDetail {
  attestation_id: string;
  attester_id: string;
  attester_name: string | null;
  organization: string | null;
  key_class: AttesterKeyClass | null;
  algorithm: SignatureAlgorithm;
  scope: AttestationScope;
  signed_at_utc: string;
  status: AttestationCheckStatus;
  cryptographically_valid: boolean;
  counts_for_tier2: boolean;
  reason: string;
}

export interface BundleVerificationReport {
  manifest_matches_bundle: boolean;
  tier2_verified_count: number;
  reference_verified_count: number;
  invalid_count: number;
  effective_trust_tier: "AnchoredSnapshot" | "SignedMultiSource";
  details: VerifiedAttestationDetail[];
}

/**
 * Computes the canonical lowercase SHA-256 fingerprint of raw SPKI DER bytes.
 */
export function computeSpkiFingerprintSha256(publicKeySpkiB64: string): string {
  const derBytes = Buffer.from(publicKeySpkiB64, "base64");
  return createHash("sha256").update(derBytes).digest("hex");
}

/**
 * Exports a Node KeyObject public key as base64-encoded SPKI DER.
 */
export function exportPublicKeySpkiB64(publicKey: KeyObject): string {
  const der = publicKey.export({ type: "spki", format: "der" });
  return Buffer.from(der).toString("base64");
}

export function importPublicKeyFromSpkiB64(publicKeySpkiB64: string): KeyObject {
  const der = Buffer.from(publicKeySpkiB64, "base64");
  return createPublicKey({ key: der, format: "der", type: "spki" });
}

export interface SignManifestAttestationParams {
  manifest: Manifest;
  attester_id: string;
  algorithm: SignatureAlgorithm;
  privateKey: KeyObject;
  attestation_id: string;
  signed_at_utc: string;
  scope?: AttestationScope;
  note?: string;
}

/**
 * Signs the canonical `biruni-attestation-v1` payload using Ed25519 or ECDSA P-256 (IEEE P1363).
 */
export function signManifestAttestation(
  params: SignManifestAttestationParams,
): ManifestAttestation {
  const scope: AttestationScope = params.scope ?? "full_snapshot";
  const message = buildCanonicalAttestationMessage({
    snapshot_id: params.manifest.snapshot_id,
    manifest_schema_version: params.manifest.schema_version,
    world_data_sha256: params.manifest.artifacts.world_data.sha256,
    countries_geojson_sha256: params.manifest.artifacts.countries_geojson.sha256,
    attester_id: params.attester_id,
    scope,
    signed_at_utc: params.signed_at_utc,
  });

  const payload = Buffer.from(message, "utf8");
  const signatureBuffer =
    params.algorithm === "ed25519"
      ? cryptoSign(null, payload, params.privateKey)
      : cryptoSign("sha256", payload, {
          key: params.privateKey,
          dsaEncoding: "ieee-p1363",
        });

  const attestation: ManifestAttestation = {
    attestation_id: params.attestation_id,
    attester_id: params.attester_id,
    algorithm: params.algorithm,
    signature_hex: signatureBuffer.toString("hex"),
    signed_at_utc: params.signed_at_utc,
    scope,
    ...(params.note ? { note: params.note } : {}),
  };

  return attestation;
}

export function verifyRawSignature(
  algorithm: SignatureAlgorithm,
  message: string,
  signatureHex: string,
  publicKeySpkiB64: string,
): boolean {
  try {
    const publicKey = importPublicKeyFromSpkiB64(publicKeySpkiB64);
    const payload = Buffer.from(message, "utf8");
    const sigBytes = Buffer.from(signatureHex, "hex");
    if (algorithm === "ed25519") {
      return cryptoVerify(null, payload, publicKey, sigBytes);
    }
    return cryptoVerify(
      "sha256",
      payload,
      { key: publicKey, dsaEncoding: "ieee-p1363" },
      sigBytes,
    );
  } catch {
    return false;
  }
}

export function buildEmptyAttestationBundle(manifest: Manifest): AttestationBundle {
  return AttestationBundleSchema.parse({
    schema_version: "1.0.0",
    snapshot_id: manifest.snapshot_id,
    manifest_schema_version: manifest.schema_version,
    world_data_sha256: manifest.artifacts.world_data.sha256,
    countries_geojson_sha256: manifest.artifacts.countries_geojson.sha256,
    attestations: [],
  });
}

/**
 * Verifies every attestation in `bundle` against `manifest` and `registry`.
 * Only cryptographically valid signatures from `active`, non-`reference_test`
 * attesters elevate the effective trust tier to `SignedMultiSource`.
 */
export function verifyAttestationBundle(
  rawBundle: AttestationBundle,
  manifest: Manifest,
  rawRegistry: AttesterRegistry,
): BundleVerificationReport {
  const bundle = AttestationBundleSchema.parse(rawBundle);
  const registry = AttesterRegistrySchema.parse(rawRegistry);

  const manifestMatchesBundle =
    bundle.snapshot_id === manifest.snapshot_id &&
    bundle.manifest_schema_version === manifest.schema_version &&
    bundle.world_data_sha256 === manifest.artifacts.world_data.sha256 &&
    bundle.countries_geojson_sha256 === manifest.artifacts.countries_geojson.sha256;

  const attesterById = new Map<string, AttesterRecord>(
    registry.attesters.map((rec) => [rec.attester_id, rec]),
  );

  const details: VerifiedAttestationDetail[] = [];

  for (const att of bundle.attestations) {
    const rec = attesterById.get(att.attester_id);
    if (!rec) {
      details.push({
        attestation_id: att.attestation_id,
        attester_id: att.attester_id,
        attester_name: null,
        organization: null,
        key_class: null,
        algorithm: att.algorithm,
        scope: att.scope,
        signed_at_utc: att.signed_at_utc,
        status: "unknown_attester",
        cryptographically_valid: false,
        counts_for_tier2: false,
        reason: `Attester "${att.attester_id}" is not registered in data/attesters.json.`,
      });
      continue;
    }

    if (!manifestMatchesBundle) {
      details.push({
        attestation_id: att.attestation_id,
        attester_id: att.attester_id,
        attester_name: rec.name,
        organization: rec.organization,
        key_class: rec.key_class,
        algorithm: att.algorithm,
        scope: att.scope,
        signed_at_utc: att.signed_at_utc,
        status: "manifest_mismatch",
        cryptographically_valid: false,
        counts_for_tier2: false,
        reason: "Attestation bundle digests or snapshot_id do not match manifest.json.",
      });
      continue;
    }

    const actualFingerprint = computeSpkiFingerprintSha256(rec.public_key_spki_b64);
    if (actualFingerprint !== rec.key_fingerprint_sha256) {
      details.push({
        attestation_id: att.attestation_id,
        attester_id: att.attester_id,
        attester_name: rec.name,
        organization: rec.organization,
        key_class: rec.key_class,
        algorithm: att.algorithm,
        scope: att.scope,
        signed_at_utc: att.signed_at_utc,
        status: "fingerprint_mismatch",
        cryptographically_valid: false,
        counts_for_tier2: false,
        reason: "Registered SPKI public key does not match key_fingerprint_sha256.",
      });
      continue;
    }

    if (att.algorithm !== rec.algorithm) {
      details.push({
        attestation_id: att.attestation_id,
        attester_id: att.attester_id,
        attester_name: rec.name,
        organization: rec.organization,
        key_class: rec.key_class,
        algorithm: att.algorithm,
        scope: att.scope,
        signed_at_utc: att.signed_at_utc,
        status: "algorithm_mismatch",
        cryptographically_valid: false,
        counts_for_tier2: false,
        reason: `Attestation uses "${att.algorithm}", but attester key is "${rec.algorithm}".`,
      });
      continue;
    }

    const canonicalMessage = buildCanonicalAttestationMessage({
      snapshot_id: manifest.snapshot_id,
      manifest_schema_version: manifest.schema_version,
      world_data_sha256: manifest.artifacts.world_data.sha256,
      countries_geojson_sha256: manifest.artifacts.countries_geojson.sha256,
      attester_id: att.attester_id,
      scope: att.scope,
      signed_at_utc: att.signed_at_utc,
    });

    const sigValid = verifyRawSignature(
      att.algorithm,
      canonicalMessage,
      att.signature_hex,
      rec.public_key_spki_b64,
    );

    if (!sigValid) {
      details.push({
        attestation_id: att.attestation_id,
        attester_id: att.attester_id,
        attester_name: rec.name,
        organization: rec.organization,
        key_class: rec.key_class,
        algorithm: att.algorithm,
        scope: att.scope,
        signed_at_utc: att.signed_at_utc,
        status: "invalid_signature",
        cryptographically_valid: false,
        counts_for_tier2: false,
        reason: "Cryptographic signature verification failed against canonical payload.",
      });
      continue;
    }

    if (rec.status === "revoked") {
      details.push({
        attestation_id: att.attestation_id,
        attester_id: att.attester_id,
        attester_name: rec.name,
        organization: rec.organization,
        key_class: rec.key_class,
        algorithm: att.algorithm,
        scope: att.scope,
        signed_at_utc: att.signed_at_utc,
        status: "revoked_attester",
        cryptographically_valid: true,
        counts_for_tier2: false,
        reason: rec.revocation_reason ?? "Attester key has been revoked.",
      });
      continue;
    }

    if (rec.status === "rotated") {
      details.push({
        attestation_id: att.attestation_id,
        attester_id: att.attester_id,
        attester_name: rec.name,
        organization: rec.organization,
        key_class: rec.key_class,
        algorithm: att.algorithm,
        scope: att.scope,
        signed_at_utc: att.signed_at_utc,
        status: "rotated_attester",
        cryptographically_valid: true,
        counts_for_tier2: false,
        reason: "Attester key has been rotated and is no longer active for new attestations.",
      });
      continue;
    }

    if (rec.key_class === "reference_test") {
      details.push({
        attestation_id: att.attestation_id,
        attester_id: att.attester_id,
        attester_name: rec.name,
        organization: rec.organization,
        key_class: rec.key_class,
        algorithm: att.algorithm,
        scope: att.scope,
        signed_at_utc: att.signed_at_utc,
        status: "verified_reference",
        cryptographically_valid: true,
        counts_for_tier2: false,
        reason: "Signature is cryptographically valid (reference_test key; does not grant Tier 2).",
      });
      continue;
    }

    details.push({
      attestation_id: att.attestation_id,
      attester_id: att.attester_id,
      attester_name: rec.name,
      organization: rec.organization,
      key_class: rec.key_class,
      algorithm: att.algorithm,
      scope: att.scope,
      signed_at_utc: att.signed_at_utc,
      status: "verified_tier2",
      cryptographically_valid: true,
      counts_for_tier2: true,
      reason: "Cryptographically verified Tier 2 SignedMultiSource attestation.",
    });
  }

  const tier2Count = details.filter((d) => d.counts_for_tier2).length;
  const referenceCount = details.filter((d) => d.status === "verified_reference").length;
  const invalidCount = details.filter(
    (d) =>
      d.status === "invalid_signature" ||
      d.status === "unknown_attester" ||
      d.status === "algorithm_mismatch" ||
      d.status === "fingerprint_mismatch" ||
      d.status === "manifest_mismatch",
  ).length;

  return {
    manifest_matches_bundle: manifestMatchesBundle,
    tier2_verified_count: tier2Count,
    reference_verified_count: referenceCount,
    invalid_count: invalidCount,
    effective_trust_tier:
      manifestMatchesBundle && tier2Count > 0 ? "SignedMultiSource" : "AnchoredSnapshot",
    details,
  };
}
