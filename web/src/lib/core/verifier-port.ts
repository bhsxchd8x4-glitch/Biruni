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
  type SignatureAlgorithm,
} from "@biruni/schema";

export type IntegrityStatus = "verified" | "mismatch" | "unavailable";

export interface IntegrityCheck {
  status: IntegrityStatus;
  worldDataMatch: boolean | null;
  geoJsonMatch: boolean | null;
  shortHash: string;
}

export type BrowserAttestationStatus =
  | "verified_tier2"
  | "verified_reference"
  | "invalid_signature"
  | "revoked_attester"
  | "rotated_attester"
  | "unknown_attester"
  | "algorithm_mismatch"
  | "fingerprint_mismatch"
  | "manifest_mismatch"
  | "crypto_unavailable";

export interface BrowserVerifiedAttestation {
  attestationId: string;
  attesterId: string;
  attesterName: string | null;
  organization: string | null;
  keyClass: AttesterKeyClass | null;
  algorithm: SignatureAlgorithm;
  scope: AttestationScope;
  signedAtUtc: string;
  status: BrowserAttestationStatus;
  cryptographicallyValid: boolean;
  countsForTier2: boolean;
  reason: string;
}

export interface VerificationReport {
  effectiveTrustTier: "AnchoredSnapshot" | "SignedMultiSource";
  tier1: IntegrityCheck;
  tier2: {
    sidecarsLoaded: boolean;
    cryptoSupported: boolean;
    manifestMatchesBundle: boolean;
    tier2VerifiedCount: number;
    referenceVerifiedCount: number;
    invalidCount: number;
    details: BrowserVerifiedAttestation[];
    registry: AttesterRegistry | null;
    bundle: AttestationBundle | null;
  };
  /** Phase 3 extension boundary for MidnightIndexerVerifier (`ZkAttested`). */
  tier3: {
    status: "planned_phase3";
  };
}

export interface VerifySnapshotInput {
  manifest: Manifest;
  snapshotText: string;
  geoJsonText: string;
  attestersText: string | null;
  attestationsText: string | null;
}

/**
 * Verification Adapter Port (`docs/architecture.md` §5.3).
 * Composes Tier 1 (GitManifestVerifier SHA-256), Tier 2 (SignedMultiSourceVerifier Web Crypto),
 * and leaves a typed extension hook for Phase 3 (`MidnightIndexerVerifier`).
 */
export interface VerifierPort {
  verifySnapshot(input: VerifySnapshotInput): Promise<VerificationReport>;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const len = hex.length / 2;
  const out = new Uint8Array(new ArrayBuffer(len));
  for (let i = 0; i < len; i++) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function utf8ToBytes(text: string): Uint8Array<ArrayBuffer> {
  const encoded = new TextEncoder().encode(text);
  const out = new Uint8Array(new ArrayBuffer(encoded.byteLength));
  out.set(encoded);
  return out;
}

async function sha256Bytes(bytes: Uint8Array<ArrayBuffer>): Promise<string | null> {
  if (typeof globalThis.crypto === "undefined" || !globalThis.crypto.subtle) {
    return null;
  }
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return bytesToHex(new Uint8Array(digest));
}

async function verifyWebCryptoSignature(
  algorithm: SignatureAlgorithm,
  message: string,
  signatureHex: string,
  spkiBytes: Uint8Array<ArrayBuffer>,
): Promise<{ supported: boolean; valid: boolean }> {
  if (typeof globalThis.crypto === "undefined" || !globalThis.crypto.subtle) {
    return { supported: false, valid: false };
  }
  const subtle = globalThis.crypto.subtle;
  const msgBytes = utf8ToBytes(message);
  const sigBytes = hexToBytes(signatureHex);

  try {
    if (algorithm === "ed25519") {
      const key = await subtle.importKey("spki", spkiBytes, { name: "Ed25519" }, false, [
        "verify",
      ]);
      const valid = await subtle.verify({ name: "Ed25519" }, key, sigBytes, msgBytes);
      return { supported: true, valid };
    }
    const key = await subtle.importKey(
      "spki",
      spkiBytes,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    const valid = await subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      sigBytes,
      msgBytes,
    );
    return { supported: true, valid };
  } catch (err) {
    if (err instanceof DOMException && err.name === "NotSupportedError") {
      return { supported: false, valid: false };
    }
    return { supported: true, valid: false };
  }
}

export class BrowserVerifierPort implements VerifierPort {
  async verifySnapshot(input: VerifySnapshotInput): Promise<VerificationReport> {
    const { manifest, snapshotText, geoJsonText, attestersText, attestationsText } = input;
    const shortHash = manifest.artifacts.world_data.sha256.slice(0, 10);

    // Tier 1: GitManifestVerifier (SHA-256 digest verification)
    const [actualWorldHash, actualGeoHash] = await Promise.all([
      sha256Bytes(utf8ToBytes(snapshotText)),
      sha256Bytes(utf8ToBytes(geoJsonText)),
    ]);

    let tier1: IntegrityCheck;
    if (actualWorldHash === null || actualGeoHash === null) {
      tier1 = {
        status: "unavailable",
        worldDataMatch: null,
        geoJsonMatch: null,
        shortHash,
      };
    } else {
      const worldDataMatch = actualWorldHash === manifest.artifacts.world_data.sha256;
      const geoJsonMatch = actualGeoHash === manifest.artifacts.countries_geojson.sha256;
      tier1 = {
        status: worldDataMatch && geoJsonMatch ? "verified" : "mismatch",
        worldDataMatch,
        geoJsonMatch,
        shortHash,
      };
    }

    // Tier 2: SignedMultiSourceVerifier (Web Crypto Ed25519 / ECDSA P-256)
    const cryptoSupported =
      typeof globalThis.crypto !== "undefined" && Boolean(globalThis.crypto.subtle);

    if (!attestersText || !attestationsText) {
      return {
        effectiveTrustTier: "AnchoredSnapshot",
        tier1,
        tier2: {
          sidecarsLoaded: false,
          cryptoSupported,
          manifestMatchesBundle: false,
          tier2VerifiedCount: 0,
          referenceVerifiedCount: 0,
          invalidCount: 0,
          details: [],
          registry: null,
          bundle: null,
        },
        tier3: { status: "planned_phase3" },
      };
    }

    const registry = AttesterRegistrySchema.parse(JSON.parse(attestersText));
    const bundle = AttestationBundleSchema.parse(JSON.parse(attestationsText));

    const manifestMatchesBundle =
      bundle.snapshot_id === manifest.snapshot_id &&
      bundle.manifest_schema_version === manifest.schema_version &&
      bundle.world_data_sha256 === manifest.artifacts.world_data.sha256 &&
      bundle.countries_geojson_sha256 === manifest.artifacts.countries_geojson.sha256;

    const attesterById = new Map<string, AttesterRecord>(
      registry.attesters.map((rec) => [rec.attester_id, rec]),
    );

    const details: BrowserVerifiedAttestation[] = [];
    let anyCryptoUnsupported = !cryptoSupported;

    for (const att of bundle.attestations) {
      const rec = attesterById.get(att.attester_id);
      if (!rec) {
        details.push({
          attestationId: att.attestation_id,
          attesterId: att.attester_id,
          attesterName: null,
          organization: null,
          keyClass: null,
          algorithm: att.algorithm,
          scope: att.scope,
          signedAtUtc: att.signed_at_utc,
          status: "unknown_attester",
          cryptographicallyValid: false,
          countsForTier2: false,
          reason: `Attester "${att.attester_id}" is not registered in attesters.json.`,
        });
        continue;
      }

      if (!manifestMatchesBundle) {
        details.push({
          attestationId: att.attestation_id,
          attesterId: att.attester_id,
          attesterName: rec.name,
          organization: rec.organization,
          keyClass: rec.key_class,
          algorithm: att.algorithm,
          scope: att.scope,
          signedAtUtc: att.signed_at_utc,
          status: "manifest_mismatch",
          cryptographicallyValid: false,
          countsForTier2: false,
          reason: "Attestation bundle digests do not match the loaded manifest.json.",
        });
        continue;
      }

      if (att.algorithm !== rec.algorithm) {
        details.push({
          attestationId: att.attestation_id,
          attesterId: att.attester_id,
          attesterName: rec.name,
          organization: rec.organization,
          keyClass: rec.key_class,
          algorithm: att.algorithm,
          scope: att.scope,
          signedAtUtc: att.signed_at_utc,
          status: "algorithm_mismatch",
          cryptographicallyValid: false,
          countsForTier2: false,
          reason: `Algorithm "${att.algorithm}" does not match attester key "${rec.algorithm}".`,
        });
        continue;
      }

      const spkiBytes = base64ToBytes(rec.public_key_spki_b64);
      const computedFp = await sha256Bytes(spkiBytes);
      if (computedFp === null) {
        anyCryptoUnsupported = true;
        details.push({
          attestationId: att.attestation_id,
          attesterId: att.attester_id,
          attesterName: rec.name,
          organization: rec.organization,
          keyClass: rec.key_class,
          algorithm: att.algorithm,
          scope: att.scope,
          signedAtUtc: att.signed_at_utc,
          status: "crypto_unavailable",
          cryptographicallyValid: false,
          countsForTier2: false,
          reason: "Web Crypto API unavailable in this browser context.",
        });
        continue;
      }

      if (computedFp !== rec.key_fingerprint_sha256) {
        details.push({
          attestationId: att.attestation_id,
          attesterId: att.attester_id,
          attesterName: rec.name,
          organization: rec.organization,
          keyClass: rec.key_class,
          algorithm: att.algorithm,
          scope: att.scope,
          signedAtUtc: att.signed_at_utc,
          status: "fingerprint_mismatch",
          cryptographicallyValid: false,
          countsForTier2: false,
          reason: "SPKI public key bytes do not match key_fingerprint_sha256.",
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

      const sigResult = await verifyWebCryptoSignature(
        att.algorithm,
        canonicalMessage,
        att.signature_hex,
        spkiBytes,
      );

      if (!sigResult.supported) {
        anyCryptoUnsupported = true;
        details.push({
          attestationId: att.attestation_id,
          attesterId: att.attester_id,
          attesterName: rec.name,
          organization: rec.organization,
          keyClass: rec.key_class,
          algorithm: att.algorithm,
          scope: att.scope,
          signedAtUtc: att.signed_at_utc,
          status: "crypto_unavailable",
          cryptographicallyValid: false,
          countsForTier2: false,
          reason: `Browser Web Crypto does not support ${att.algorithm} verification.`,
        });
        continue;
      }

      if (!sigResult.valid) {
        details.push({
          attestationId: att.attestation_id,
          attesterId: att.attester_id,
          attesterName: rec.name,
          organization: rec.organization,
          keyClass: rec.key_class,
          algorithm: att.algorithm,
          scope: att.scope,
          signedAtUtc: att.signed_at_utc,
          status: "invalid_signature",
          cryptographicallyValid: false,
          countsForTier2: false,
          reason: "Cryptographic signature verification failed in Web Crypto.",
        });
        continue;
      }

      if (rec.status === "revoked") {
        details.push({
          attestationId: att.attestation_id,
          attesterId: att.attester_id,
          attesterName: rec.name,
          organization: rec.organization,
          keyClass: rec.key_class,
          algorithm: att.algorithm,
          scope: att.scope,
          signedAtUtc: att.signed_at_utc,
          status: "revoked_attester",
          cryptographicallyValid: true,
          countsForTier2: false,
          reason: rec.revocation_reason ?? "Attester key has been revoked.",
        });
        continue;
      }

      if (rec.status === "rotated") {
        details.push({
          attestationId: att.attestation_id,
          attesterId: att.attester_id,
          attesterName: rec.name,
          organization: rec.organization,
          keyClass: rec.key_class,
          algorithm: att.algorithm,
          scope: att.scope,
          signedAtUtc: att.signed_at_utc,
          status: "rotated_attester",
          cryptographicallyValid: true,
          countsForTier2: false,
          reason: "Attester key has been rotated and no longer grants active Tier 2.",
        });
        continue;
      }

      if (rec.key_class === "reference_test") {
        details.push({
          attestationId: att.attestation_id,
          attesterId: att.attester_id,
          attesterName: rec.name,
          organization: rec.organization,
          keyClass: rec.key_class,
          algorithm: att.algorithm,
          scope: att.scope,
          signedAtUtc: att.signed_at_utc,
          status: "verified_reference",
          cryptographicallyValid: true,
          countsForTier2: false,
          reason:
            "Ed25519/ECDSA signature verified live in browser (reference_test key; does not claim production Tier 2).",
        });
        continue;
      }

      details.push({
        attestationId: att.attestation_id,
        attesterId: att.attester_id,
        attesterName: rec.name,
        organization: rec.organization,
        keyClass: rec.key_class,
        algorithm: att.algorithm,
        scope: att.scope,
        signedAtUtc: att.signed_at_utc,
        status: "verified_tier2",
        cryptographicallyValid: true,
        countsForTier2: true,
        reason: "Cryptographically verified live in browser (Tier 2 SignedMultiSource).",
      });
    }

    const tier2VerifiedCount = details.filter((d) => d.countsForTier2).length;
    const referenceVerifiedCount = details.filter(
      (d) => d.status === "verified_reference",
    ).length;
    const invalidCount = details.filter(
      (d) =>
        d.status === "invalid_signature" ||
        d.status === "unknown_attester" ||
        d.status === "algorithm_mismatch" ||
        d.status === "fingerprint_mismatch" ||
        d.status === "manifest_mismatch",
    ).length;

    const effectiveTrustTier =
      tier1.status === "verified" && manifestMatchesBundle && tier2VerifiedCount > 0
        ? "SignedMultiSource"
        : "AnchoredSnapshot";

    return {
      effectiveTrustTier,
      tier1,
      tier2: {
        sidecarsLoaded: true,
        cryptoSupported: !anyCryptoUnsupported,
        manifestMatchesBundle,
        tier2VerifiedCount,
        referenceVerifiedCount,
        invalidCount,
        details,
        registry,
        bundle,
      },
      tier3: { status: "planned_phase3" },
    };
  }
}

export const defaultVerifierPort: VerifierPort = new BrowserVerifierPort();
