import { createPrivateKey, createPublicKey } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  AttestationBundleSchema,
  AttesterRegistrySchema,
  ManifestSchema,
  type AttestationScope,
} from "@biruni/schema";
import {
  buildEmptyAttestationBundle,
  exportPublicKeySpkiB64,
  signManifestAttestation,
  verifyAttestationBundle,
} from "./attestations.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..", "..", "..");
const dataDir = path.join(repoRoot, "data");

function readJson(filePath: string): unknown {
  return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
}

/**
 * Signs `data/manifest.json` using an ephemeral runtime signing key supplied via
 * `BIRUNI_ATTESTER_PRIVATE_KEY_PEM` + `BIRUNI_ATTESTER_ID` (never committed to Git).
 */
function main(): void {
  const manifest = ManifestSchema.parse(readJson(path.join(dataDir, "manifest.json")));
  const registry = AttesterRegistrySchema.parse(readJson(path.join(dataDir, "attesters.json")));

  const syncIfUnsigned = process.argv.includes("--sync-if-unsigned");
  const privateKeyPem = process.env.BIRUNI_ATTESTER_PRIVATE_KEY_PEM?.trim();
  const attesterId = process.env.BIRUNI_ATTESTER_ID?.trim();
  const scope = (process.env.BIRUNI_ATTESTATION_SCOPE?.trim() || "full_snapshot") as AttestationScope;
  const note = process.env.BIRUNI_ATTESTATION_NOTE?.trim();

  const existingPath = path.join(dataDir, "attestations.json");

  if (!privateKeyPem || !attesterId) {
    if (syncIfUnsigned) {
      let alreadyMatches = false;
      try {
        const existing = AttestationBundleSchema.parse(readJson(existingPath));
        alreadyMatches =
          existing.snapshot_id === manifest.snapshot_id &&
          existing.manifest_schema_version === manifest.schema_version &&
          existing.world_data_sha256 === manifest.artifacts.world_data.sha256 &&
          existing.countries_geojson_sha256 === manifest.artifacts.countries_geojson.sha256;
      } catch {
        alreadyMatches = false;
      }
      if (!alreadyMatches) {
        const emptyBundle = buildEmptyAttestationBundle(manifest);
        writeFileSync(existingPath, `${JSON.stringify(emptyBundle, null, 2)}\n`, "utf8");
        console.log(
          `Synced unsigned empty attestation bundle for snapshot ${manifest.snapshot_id} (no CI signing key configured).`,
        );
      } else {
        console.log("Attestation bundle already matches current manifest (no signing key configured).");
      }
      return;
    }
    console.error(
      "Missing runtime signing env vars: set BIRUNI_ATTESTER_PRIVATE_KEY_PEM and BIRUNI_ATTESTER_ID.",
    );
    process.exit(1);
  }

  const attester = registry.attesters.find((a) => a.attester_id === attesterId);
  if (!attester) {
    console.error(`Attester "${attesterId}" not found in data/attesters.json.`);
    process.exit(1);
  }
  if (attester.status !== "active") {
    console.error(`Attester "${attesterId}" has status "${attester.status}" and cannot sign.`);
    process.exit(1);
  }

  const privateKey = createPrivateKey(privateKeyPem);
  const derivedSpkiB64 = exportPublicKeySpkiB64(createPublicKey(privateKey));
  if (derivedSpkiB64 !== attester.public_key_spki_b64) {
    console.error(
      `Provided private key does not match the registered SPKI public key for "${attesterId}".`,
    );
    process.exit(1);
  }

  const signedAtUtc = new Date().toISOString();
  const attestationId = `att-${attesterId}-${signedAtUtc.slice(0, 10)}`;
  const attestation = signManifestAttestation({
    manifest,
    attester_id: attesterId,
    algorithm: attester.algorithm,
    privateKey,
    attestation_id: attestationId,
    signed_at_utc: signedAtUtc,
    scope,
    note,
  });

  const baseBundle = buildEmptyAttestationBundle(manifest);
  let existingAttestations = baseBundle.attestations;
  try {
    const existing = AttestationBundleSchema.parse(readJson(existingPath));
    if (
      existing.snapshot_id === manifest.snapshot_id &&
      existing.world_data_sha256 === manifest.artifacts.world_data.sha256 &&
      existing.countries_geojson_sha256 === manifest.artifacts.countries_geojson.sha256
    ) {
      existingAttestations = existing.attestations.filter(
        (item) => item.attester_id !== attesterId || item.scope !== scope,
      );
    }
  } catch {
    // Start fresh bundle for the current manifest
  }

  const nextBundle = AttestationBundleSchema.parse({
    ...baseBundle,
    attestations: [...existingAttestations, attestation],
  });

  const report = verifyAttestationBundle(nextBundle, manifest, registry);
  if (!report.manifest_matches_bundle || report.invalid_count > 0) {
    console.error("Self-verification of newly signed attestation failed.");
    process.exit(1);
  }

  writeFileSync(existingPath, `${JSON.stringify(nextBundle, null, 2)}\n`, "utf8");
  console.log(
    `Signed ${existingPath} with ${attesterId} (${attester.algorithm}) -> effective_tier=${report.effective_trust_tier}`,
  );
}

main();
