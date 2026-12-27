import { createHash, createPublicKey, verify as cryptoVerify } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  AttestationBundleSchema,
  AttesterRegistrySchema,
  ManifestSchema,
  ZkAttestationBundleSchema,
  buildCanonicalAttestationMessage,
  type AttestationScope,
  type AttesterKeyClass,
  type AttesterRecord,
  type Manifest,
  type MidnightNetwork,
  type SignatureAlgorithm,
  type ThresholdComplianceClaim,
  type ZkProofClass,
  type ZkVerificationMode,
} from "@biruni/schema";

export type CliTier2Status =
  | "verified_tier2"
  | "verified_reference"
  | "invalid_signature"
  | "revoked_attester"
  | "rotated_attester"
  | "unknown_attester"
  | "algorithm_mismatch"
  | "fingerprint_mismatch"
  | "manifest_mismatch";

export interface CliTier2Detail {
  attestation_id: string;
  attester_id: string;
  attester_name: string | null;
  organization: string | null;
  key_class: AttesterKeyClass | null;
  algorithm: SignatureAlgorithm;
  scope: AttestationScope;
  signed_at_utc: string;
  status: CliTier2Status;
  cryptographically_valid: boolean;
  counts_for_tier2: boolean;
  reason: string;
}

export type CliTier3Status =
  | "verified_tier3_onchain"
  | "verified_tier3_simulation"
  | "manifest_mismatch"
  | "duplicate_nullifier"
  | "invalid_onchain_claim";

export interface CliTier3Detail {
  attestation_id: string;
  proof_class: ZkProofClass;
  verification_mode: ZkVerificationMode;
  network: MidnightNetwork;
  contract_id: string;
  tx_ref: string;
  nullifier_hash: string;
  verified_rule_id: string;
  circuit_name: string;
  entity_id: string | null;
  threshold_claim: ThresholdComplianceClaim | null;
  attested_at_utc: string;
  status: CliTier3Status;
  counts_for_tier3: boolean;
  note: string;
}

export interface VerifyReport {
  ok: boolean;
  data_dir: string;
  snapshot_id: string | null;
  effective_trust_tier: "AnchoredSnapshot" | "SignedMultiSource" | "ZkAttested" | "Unverified";
  errors: string[];
  tier1: {
    status: "verified" | "mismatch" | "error";
    world_data_sha256_expected: string | null;
    world_data_sha256_actual: string | null;
    world_data_match: boolean;
    world_data_byte_size_expected: number | null;
    world_data_byte_size_actual: number | null;
    world_data_byte_size_match: boolean;
    countries_geojson_sha256_expected: string | null;
    countries_geojson_sha256_actual: string | null;
    countries_geojson_match: boolean;
  };
  tier2: {
    sidecars_present: boolean;
    registry_fingerprints_valid: boolean;
    manifest_matches_bundle: boolean;
    tier2_verified_count: number;
    reference_verified_count: number;
    invalid_count: number;
    details: CliTier2Detail[];
  };
  tier3: {
    sidecar_present: boolean;
    manifest_matches_bundle: boolean;
    onchain_verified_count: number;
    simulation_verified_count: number;
    invalid_count: number;
    indexer_endpoint: string | null;
    details: CliTier3Detail[];
  };
}

export interface VerifyOptions {
  dataDir: string;
}

function sha256Buffer(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}

function computeSpkiFingerprintSha256(publicKeySpkiB64: string): string {
  const derBytes = Buffer.from(publicKeySpkiB64, "base64");
  return createHash("sha256").update(derBytes).digest("hex");
}

function verifyRawSignature(
  algorithm: SignatureAlgorithm,
  message: string,
  signatureHex: string,
  publicKeySpkiB64: string,
): boolean {
  try {
    const der = Buffer.from(publicKeySpkiB64, "base64");
    const publicKey = createPublicKey({ key: der, format: "der", type: "spki" });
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

function readJsonFile(filePath: string): unknown {
  return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
}

/**
 * Offline verification of Biruni data artifacts:
 * - Tier 1: SHA-256 & byte-size check of world_data.json + countries.geojson against manifest.json
 * - Tier 2: SPKI fingerprint & Ed25519 / ECDSA P-256 signature verification against attesters.json + attestations.json
 * - Tier 3: ZK attestation bundle schema, snapshot binding, nullifier uniqueness, and honest on-chain vs simulation split
 */
export function verifyDataDir(options: VerifyOptions): VerifyReport {
  const dataDir = path.resolve(options.dataDir);
  const errors: string[] = [];

  const manifestPath = path.join(dataDir, "manifest.json");
  const worldDataPath = path.join(dataDir, "world_data.json");
  const geoJsonPath = path.join(dataDir, "countries.geojson");
  const attestersPath = path.join(dataDir, "attesters.json");
  const attestationsPath = path.join(dataDir, "attestations.json");
  const zkPath = path.join(dataDir, "zk_attestations.json");

  const emptyReport: VerifyReport = {
    ok: false,
    data_dir: dataDir,
    snapshot_id: null,
    effective_trust_tier: "Unverified",
    errors,
    tier1: {
      status: "error",
      world_data_sha256_expected: null,
      world_data_sha256_actual: null,
      world_data_match: false,
      world_data_byte_size_expected: null,
      world_data_byte_size_actual: null,
      world_data_byte_size_match: false,
      countries_geojson_sha256_expected: null,
      countries_geojson_sha256_actual: null,
      countries_geojson_match: false,
    },
    tier2: {
      sidecars_present: false,
      registry_fingerprints_valid: true,
      manifest_matches_bundle: false,
      tier2_verified_count: 0,
      reference_verified_count: 0,
      invalid_count: 0,
      details: [],
    },
    tier3: {
      sidecar_present: false,
      manifest_matches_bundle: false,
      onchain_verified_count: 0,
      simulation_verified_count: 0,
      invalid_count: 0,
      indexer_endpoint: null,
      details: [],
    },
  };

  if (!existsSync(manifestPath)) {
    errors.push(`Missing required manifest file: ${manifestPath}`);
    return emptyReport;
  }

  let manifest: Manifest;
  try {
    manifest = ManifestSchema.parse(readJsonFile(manifestPath));
  } catch (err) {
    errors.push(`Invalid manifest.json: ${err instanceof Error ? err.message : String(err)}`);
    return emptyReport;
  }

  emptyReport.snapshot_id = manifest.snapshot_id;
  emptyReport.tier1.world_data_sha256_expected = manifest.artifacts.world_data.sha256;
  emptyReport.tier1.world_data_byte_size_expected = manifest.artifacts.world_data.byte_size;
  emptyReport.tier1.countries_geojson_sha256_expected =
    manifest.artifacts.countries_geojson.sha256;

  // Tier 1: SHA-256 verification of world_data.json and countries.geojson
  if (!existsSync(worldDataPath)) {
    errors.push(`Missing required snapshot file: ${worldDataPath}`);
  } else {
    const worldBytes = readFileSync(worldDataPath);
    const actualSha = sha256Buffer(worldBytes);
    emptyReport.tier1.world_data_sha256_actual = actualSha;
    emptyReport.tier1.world_data_byte_size_actual = worldBytes.byteLength;
    emptyReport.tier1.world_data_match =
      actualSha === manifest.artifacts.world_data.sha256;
    emptyReport.tier1.world_data_byte_size_match =
      worldBytes.byteLength === manifest.artifacts.world_data.byte_size;
    if (!emptyReport.tier1.world_data_match) {
      errors.push(
        `Tier 1 SHA-256 mismatch for world_data.json (expected ${manifest.artifacts.world_data.sha256}, actual ${actualSha})`,
      );
    }
    if (!emptyReport.tier1.world_data_byte_size_match) {
      errors.push(
        `Tier 1 byte_size mismatch for world_data.json (expected ${manifest.artifacts.world_data.byte_size}, actual ${worldBytes.byteLength})`,
      );
    }
  }

  if (!existsSync(geoJsonPath)) {
    errors.push(`Missing required geometry file: ${geoJsonPath}`);
  } else {
    const geoBytes = readFileSync(geoJsonPath);
    const actualGeoSha = sha256Buffer(geoBytes);
    emptyReport.tier1.countries_geojson_sha256_actual = actualGeoSha;
    emptyReport.tier1.countries_geojson_match =
      actualGeoSha === manifest.artifacts.countries_geojson.sha256;
    if (!emptyReport.tier1.countries_geojson_match) {
      errors.push(
        `Tier 1 SHA-256 mismatch for countries.geojson (expected ${manifest.artifacts.countries_geojson.sha256}, actual ${actualGeoSha})`,
      );
    }
  }

  const tier1Verified =
    emptyReport.tier1.world_data_match &&
    emptyReport.tier1.world_data_byte_size_match &&
    emptyReport.tier1.countries_geojson_match;
  emptyReport.tier1.status = tier1Verified ? "verified" : "mismatch";

  // Tier 2: SignedMultiSource (Ed25519 / ECDSA P-256)
  const hasAttesters = existsSync(attestersPath);
  const hasAttestations = existsSync(attestationsPath);
  if (hasAttesters !== hasAttestations) {
    errors.push(
      "Incomplete Tier 2 sidecars: both attesters.json and attestations.json must exist together.",
    );
    emptyReport.tier2.invalid_count += 1;
  } else if (hasAttesters && hasAttestations) {
    emptyReport.tier2.sidecars_present = true;
    try {
      const registry = AttesterRegistrySchema.parse(readJsonFile(attestersPath));
      const bundle = AttestationBundleSchema.parse(readJsonFile(attestationsPath));

      for (const attester of registry.attesters) {
        const computed = computeSpkiFingerprintSha256(attester.public_key_spki_b64);
        if (computed !== attester.key_fingerprint_sha256) {
          emptyReport.tier2.registry_fingerprints_valid = false;
          errors.push(
            `Tier 2 SPKI fingerprint mismatch for attester "${attester.attester_id}" (expected ${attester.key_fingerprint_sha256}, actual ${computed})`,
          );
        }
      }

      const manifestMatchesBundle =
        bundle.snapshot_id === manifest.snapshot_id &&
        bundle.manifest_schema_version === manifest.schema_version &&
        bundle.world_data_sha256 === manifest.artifacts.world_data.sha256 &&
        bundle.countries_geojson_sha256 === manifest.artifacts.countries_geojson.sha256;
      emptyReport.tier2.manifest_matches_bundle = manifestMatchesBundle;
      if (!manifestMatchesBundle) {
        errors.push(
          "Tier 2 attestations.json does not match manifest.json snapshot_id or artifact digests.",
        );
      }

      const attesterById = new Map<string, AttesterRecord>(
        registry.attesters.map((rec) => [rec.attester_id, rec]),
      );

      for (const att of bundle.attestations) {
        const rec = attesterById.get(att.attester_id);
        if (!rec) {
          emptyReport.tier2.details.push({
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
            reason: `Attester "${att.attester_id}" is not registered in attesters.json.`,
          });
          continue;
        }

        if (!manifestMatchesBundle) {
          emptyReport.tier2.details.push({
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
          emptyReport.tier2.details.push({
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
          emptyReport.tier2.details.push({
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
          emptyReport.tier2.details.push({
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
          emptyReport.tier2.details.push({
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
          emptyReport.tier2.details.push({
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
            reason: "Attester key has been rotated and no longer grants active Tier 2.",
          });
          continue;
        }

        if (rec.key_class === "reference_test") {
          emptyReport.tier2.details.push({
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
            reason:
              "Cryptographically valid signature (reference_test key; does not grant production Tier 2).",
          });
          continue;
        }

        emptyReport.tier2.details.push({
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

      emptyReport.tier2.tier2_verified_count = emptyReport.tier2.details.filter(
        (d) => d.counts_for_tier2,
      ).length;
      emptyReport.tier2.reference_verified_count = emptyReport.tier2.details.filter(
        (d) => d.status === "verified_reference",
      ).length;
      emptyReport.tier2.invalid_count = emptyReport.tier2.details.filter(
        (d) =>
          d.status === "invalid_signature" ||
          d.status === "unknown_attester" ||
          d.status === "algorithm_mismatch" ||
          d.status === "fingerprint_mismatch" ||
          d.status === "manifest_mismatch",
      ).length;

      if (emptyReport.tier2.invalid_count > 0) {
        errors.push(
          `Tier 2 verification found ${emptyReport.tier2.invalid_count} invalid attestation(s).`,
        );
      }
    } catch (err) {
      emptyReport.tier2.invalid_count += 1;
      errors.push(
        `Invalid Tier 2 sidecar JSON/schema: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  // Tier 3: Midnight ZK attestation bundle
  if (existsSync(zkPath)) {
    emptyReport.tier3.sidecar_present = true;
    try {
      const zkBundle = ZkAttestationBundleSchema.parse(readJsonFile(zkPath));
      emptyReport.tier3.indexer_endpoint = zkBundle.indexer_endpoint;
      const manifestMatchesZk =
        zkBundle.snapshot_id === manifest.snapshot_id &&
        zkBundle.world_data_sha256 === manifest.artifacts.world_data.sha256;
      emptyReport.tier3.manifest_matches_bundle = manifestMatchesZk;
      if (!manifestMatchesZk) {
        errors.push(
          "Tier 3 zk_attestations.json does not match manifest.json snapshot_id or world_data SHA-256.",
        );
      }

      const seenRuleNullifiers = new Set<string>();
      for (const att of zkBundle.attestations) {
        const key = `${att.verified_rule_id}::${att.nullifier_hash}`;
        let status: CliTier3Status;
        let countsForTier3 = false;

        if (!manifestMatchesZk) {
          status = "manifest_mismatch";
        } else if (seenRuleNullifiers.has(key)) {
          status = "duplicate_nullifier";
        } else {
          seenRuleNullifiers.add(key);
          if (att.verification_mode === "onchain_indexer") {
            if (!zkBundle.indexer_endpoint) {
              status = "invalid_onchain_claim";
            } else {
              status = "verified_tier3_onchain";
              countsForTier3 = true;
            }
          } else {
            status = "verified_tier3_simulation";
          }
        }

        emptyReport.tier3.details.push({
          attestation_id: att.attestation_id,
          proof_class: att.proof_class,
          verification_mode: att.verification_mode,
          network: att.network,
          contract_id: att.contract_id,
          tx_ref: att.tx_ref,
          nullifier_hash: att.nullifier_hash,
          verified_rule_id: att.verified_rule_id,
          circuit_name: att.circuit_name,
          entity_id: att.entity_id,
          threshold_claim: att.threshold_claim,
          attested_at_utc: att.attested_at_utc,
          status,
          counts_for_tier3: countsForTier3,
          note: att.note,
        });
      }

      emptyReport.tier3.onchain_verified_count = emptyReport.tier3.details.filter(
        (d) => d.counts_for_tier3,
      ).length;
      emptyReport.tier3.simulation_verified_count = emptyReport.tier3.details.filter(
        (d) => d.status === "verified_tier3_simulation",
      ).length;
      emptyReport.tier3.invalid_count = emptyReport.tier3.details.filter(
        (d) =>
          d.status === "manifest_mismatch" ||
          d.status === "duplicate_nullifier" ||
          d.status === "invalid_onchain_claim",
      ).length;

      if (emptyReport.tier3.invalid_count > 0) {
        errors.push(
          `Tier 3 verification found ${emptyReport.tier3.invalid_count} invalid ZK attestation(s).`,
        );
      }
    } catch (err) {
      emptyReport.tier3.invalid_count += 1;
      errors.push(
        `Invalid Tier 3 zk_attestations.json: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  const tier2Clean =
    !emptyReport.tier2.sidecars_present ||
    (emptyReport.tier2.registry_fingerprints_valid &&
      emptyReport.tier2.manifest_matches_bundle &&
      emptyReport.tier2.invalid_count === 0);

  const tier3Clean =
    !emptyReport.tier3.sidecar_present ||
    (emptyReport.tier3.manifest_matches_bundle && emptyReport.tier3.invalid_count === 0);

  if (tier1Verified) {
    if (
      tier2Clean &&
      tier3Clean &&
      emptyReport.tier3.sidecar_present &&
      emptyReport.tier3.manifest_matches_bundle &&
      emptyReport.tier3.onchain_verified_count > 0
    ) {
      emptyReport.effective_trust_tier = "ZkAttested";
    } else if (
      tier2Clean &&
      emptyReport.tier2.sidecars_present &&
      emptyReport.tier2.manifest_matches_bundle &&
      emptyReport.tier2.tier2_verified_count > 0
    ) {
      emptyReport.effective_trust_tier = "SignedMultiSource";
    } else {
      emptyReport.effective_trust_tier = "AnchoredSnapshot";
    }
  } else {
    emptyReport.effective_trust_tier = "Unverified";
  }

  emptyReport.ok = tier1Verified && tier2Clean && tier3Clean && errors.length === 0;
  return emptyReport;
}

export function formatVerifyHuman(report: VerifyReport): string {
  const lines: string[] = [];
  lines.push(
    `Biruni Offline Verification: ${report.ok ? "PASS" : "FAIL"} (trust tier: ${report.effective_trust_tier})`,
  );
  lines.push(`Data directory: ${report.data_dir}`);
  lines.push(`Snapshot ID:    ${report.snapshot_id ?? "n/a"}`);
  lines.push("");

  lines.push("Tier 1 — SHA-256 Manifest Anchor:");
  lines.push(
    `  world_data.json:   ${report.tier1.world_data_match && report.tier1.world_data_byte_size_match ? "OK" : "FAIL"} (${report.tier1.world_data_sha256_actual?.slice(0, 16) ?? "missing"}..., ${report.tier1.world_data_byte_size_actual ?? 0} bytes)`,
  );
  lines.push(
    `  countries.geojson: ${report.tier1.countries_geojson_match ? "OK" : "FAIL"} (${report.tier1.countries_geojson_sha256_actual?.slice(0, 16) ?? "missing"}...)`,
  );

  lines.push("");
  lines.push("Tier 2 — Signed Multi-Source Attestations:");
  if (!report.tier2.sidecars_present) {
    lines.push("  No Tier 2 sidecars present.");
  } else {
    lines.push(
      `  manifest_match=${report.tier2.manifest_matches_bundle} fingerprints_valid=${report.tier2.registry_fingerprints_valid} tier2_valid=${report.tier2.tier2_verified_count} reference_valid=${report.tier2.reference_verified_count} invalid=${report.tier2.invalid_count}`,
    );
    for (const d of report.tier2.details) {
      lines.push(
        `  - [${d.status}] ${d.attestation_id} by ${d.attester_id} (${d.algorithm}, ${d.scope}): ${d.reason}`,
      );
    }
  }

  lines.push("");
  lines.push("Tier 3 — Midnight ZK Attestations:");
  if (!report.tier3.sidecar_present) {
    lines.push("  No Tier 3 sidecar present.");
  } else {
    lines.push(
      `  manifest_match=${report.tier3.manifest_matches_bundle} onchain_valid=${report.tier3.onchain_verified_count} simulation_valid=${report.tier3.simulation_verified_count} invalid=${report.tier3.invalid_count}`,
    );
    for (const d of report.tier3.details) {
      lines.push(
        `  - [${d.status}] ${d.attestation_id} (${d.proof_class}, ${d.verification_mode}, ${d.network}) rule=${d.verified_rule_id}`,
      );
    }
  }

  if (report.errors.length > 0) {
    lines.push("");
    lines.push("Errors:");
    for (const err of report.errors) {
      lines.push(`  ! ${err}`);
    }
  }

  return lines.join("\n");
}
