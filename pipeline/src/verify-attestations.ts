import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  AttestationBundleSchema,
  AttesterRegistrySchema,
  ManifestSchema,
} from "@biruni/schema";
import { computeSpkiFingerprintSha256, verifyAttestationBundle } from "./attestations.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..", "..", "..");
const dataDir = path.join(repoRoot, "data");

function readJson(filePath: string): unknown {
  return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
}

function main(): void {
  const manifest = ManifestSchema.parse(readJson(path.join(dataDir, "manifest.json")));
  const registry = AttesterRegistrySchema.parse(readJson(path.join(dataDir, "attesters.json")));
  const bundle = AttestationBundleSchema.parse(readJson(path.join(dataDir, "attestations.json")));

  // Verify every registered attester's SPKI fingerprint independently
  for (const attester of registry.attesters) {
    const computed = computeSpkiFingerprintSha256(attester.public_key_spki_b64);
    if (computed !== attester.key_fingerprint_sha256) {
      console.error(
        `FAIL: SPKI fingerprint mismatch for attester "${attester.attester_id}" (expected ${attester.key_fingerprint_sha256}, computed ${computed})`,
      );
      process.exit(1);
    }
  }

  const report = verifyAttestationBundle(bundle, manifest, registry);

  console.log(
    `verify:attestations — tier=${report.effective_trust_tier} manifest_match=${report.manifest_matches_bundle} tier2_valid=${report.tier2_verified_count} reference_valid=${report.reference_verified_count} invalid=${report.invalid_count}`,
  );
  for (const detail of report.details) {
    console.log(
      `  - [${detail.status}] ${detail.attestation_id} by ${detail.attester_id} (${detail.algorithm}, ${detail.scope}): ${detail.reason}`,
    );
  }

  if (!report.manifest_matches_bundle || report.invalid_count > 0) {
    process.exit(1);
  }
}

main();
