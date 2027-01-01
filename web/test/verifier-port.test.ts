import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  AttestationBundleSchema,
  ManifestSchema,
  buildCanonicalAttestationMessage,
} from "@biruni/schema";
import { defaultVerifierPort } from "../src/lib/core/verifier-port";

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DATA_DIR = path.join(REPO_ROOT, "data");

function readDataFile(name: string): string {
  return readFileSync(path.join(DATA_DIR, name), "utf8");
}

describe("Browser VerifierPort (Tier 1 SHA-256, Tier 2 Web Crypto, Tier 3 Midnight ZK)", () => {
  const manifestText = readDataFile("manifest.json");
  const manifest = ManifestSchema.parse(JSON.parse(manifestText));
  const snapshotText = readDataFile("world_data.json");
  const geoJsonText = readDataFile("countries.geojson");
  const attestersText = readDataFile("attesters.json");
  const attestationsText = readDataFile("attestations.json");
  const zkAttestationsText = readDataFile("zk_attestations.json");

  it("verifies repository snapshot and live Tier 2 CI signature cleanly while keeping Tier 3 simulations honestly non-production", async () => {
    const parsedBundle = AttestationBundleSchema.parse(JSON.parse(attestationsText));
    const report = await defaultVerifierPort.verifySnapshot({
      manifest,
      snapshotText,
      geoJsonText,
      attestersText,
      attestationsText,
      zkAttestationsText,
    });

    assert.equal(report.tier1.status, "verified");
    assert.equal(report.tier1.worldDataMatch, true);
    assert.equal(report.tier1.geoJsonMatch, true);

    // Canonical repository snapshot carries a live Web-Crypto-verified Tier 2 Ed25519 CI signature
    assert.equal(report.tier2.sidecarsLoaded, true);
    assert.equal(report.tier2.manifestMatchesBundle, true);
    assert.equal(report.tier2.invalidCount, 0);
    assert.equal(
      report.tier2.referenceVerifiedCount + report.tier2.tier2VerifiedCount,
      parsedBundle.attestations.length,
    );
    assert.ok(
      report.tier2.tier2VerifiedCount >= 1,
      `Expected >= 1 live Tier 2 signature, got ${report.tier2.tier2VerifiedCount}`,
    );

    // Offline ZK reference simulations verify cleanly, but never claim live Tier 3 on-chain status
    assert.equal(report.tier3.sidecarLoaded, true);
    assert.equal(report.tier3.manifestMatchesBundle, true);
    assert.equal(report.tier3.invalidCount, 0);
    assert.equal(report.tier3.onchainVerifiedCount, 0);
    assert.ok(report.tier3.simulationVerifiedCount >= 3);
    assert.equal(report.effectiveTrustTier, "SignedMultiSource");
  });

  it("cryptographically verifies Ed25519 attestations via Web Crypto and separates reference_test from Tier 2", async () => {
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const spkiDer = publicKey.export({ type: "spki", format: "der" });
    const spkiB64 = spkiDer.toString("base64");
    const fingerprint = createHash("sha256").update(spkiDer).digest("hex");

    const message = buildCanonicalAttestationMessage({
      manifest_schema_version: manifest.schema_version,
      snapshot_id: manifest.snapshot_id,
      world_data_sha256: manifest.artifacts.world_data.sha256,
      countries_geojson_sha256: manifest.artifacts.countries_geojson.sha256,
      attester_id: "test.ed25519.attester",
      scope: "full_snapshot",
      signed_at_utc: "2026-12-27T18:00:00Z",
    });
    const sigHex = sign(null, Buffer.from(message, "utf8"), privateKey).toString("hex");

    const makeRegistry = (keyClass: "reference_test" | "accredited_auditor") =>
      JSON.stringify({
        schema_version: "1.0.0",
        updated_at_utc: "2026-12-27T18:00:00Z",
        attesters: [
          {
            attester_id: "test.ed25519.attester",
            name: "Test Ed25519 Attester",
            organization: "Biruni Test",
            role: "ngo_auditor",
            key_class: keyClass,
            status: "active",
            algorithm: "ed25519",
            public_key_spki_b64: spkiB64,
            key_fingerprint_sha256: fingerprint,
            valid_from_utc: "2026-12-27T00:00:00Z",
            revoked_at_utc: null,
            revocation_reason: null,
            website_url: "https://example.org/biruni-test",
            accuracy_stats: {
              total_attestations: 1,
              verified_clean: 1,
              upheld_corrections: 0,
              open_challenges: 0,
            },
          },
        ],
        corrections: [],
      });

    const signedBundle = JSON.stringify({
      schema_version: "1.0.0",
      snapshot_id: manifest.snapshot_id,
      manifest_schema_version: manifest.schema_version,
      world_data_sha256: manifest.artifacts.world_data.sha256,
      countries_geojson_sha256: manifest.artifacts.countries_geojson.sha256,
      attestations: [
        {
          attestation_id: "att-test-ed25519",
          attester_id: "test.ed25519.attester",
          algorithm: "ed25519",
          signature_hex: sigHex,
          signed_at_utc: "2026-12-27T18:00:00Z",
          scope: "full_snapshot",
        },
      ],
    });

    const refReport = await defaultVerifierPort.verifySnapshot({
      manifest,
      snapshotText,
      geoJsonText,
      attestersText: makeRegistry("reference_test"),
      attestationsText: signedBundle,
      zkAttestationsText: null,
    });
    assert.equal(refReport.tier2.referenceVerifiedCount, 1);
    assert.equal(refReport.tier2.tier2VerifiedCount, 0);
    assert.equal(refReport.tier2.invalidCount, 0);
    assert.equal(refReport.effectiveTrustTier, "AnchoredSnapshot");

    const prodReport = await defaultVerifierPort.verifySnapshot({
      manifest,
      snapshotText,
      geoJsonText,
      attestersText: makeRegistry("accredited_auditor"),
      attestationsText: signedBundle,
      zkAttestationsText: null,
    });
    assert.equal(prodReport.tier2.tier2VerifiedCount, 1);
    assert.equal(prodReport.tier2.invalidCount, 0);
    assert.equal(prodReport.effectiveTrustTier, "SignedMultiSource");
  });

  it("detects 1-byte tampering of world_data.json in Tier 1 SHA-256 verification", async () => {
    const report = await defaultVerifierPort.verifySnapshot({
      manifest,
      snapshotText: `${snapshotText} `,
      geoJsonText,
      attestersText: null,
      attestationsText: null,
      zkAttestationsText: null,
    });

    assert.equal(report.tier1.status, "mismatch");
    assert.equal(report.tier1.worldDataMatch, false);
    assert.equal(report.tier1.geoJsonMatch, true);
  });

  it("flags manifest digest mismatch when ZK bundle world_data_sha256 does not match manifest", async () => {
    const parsedZk = JSON.parse(zkAttestationsText) as { world_data_sha256: string };
    const tamperedZk = JSON.stringify({
      ...parsedZk,
      world_data_sha256: "0".repeat(64),
    });

    const report = await defaultVerifierPort.verifySnapshot({
      manifest,
      snapshotText,
      geoJsonText,
      attestersText: null,
      attestationsText: null,
      zkAttestationsText: tamperedZk,
    });

    assert.equal(report.tier3.sidecarLoaded, true);
    assert.equal(report.tier3.manifestMatchesBundle, false);
    assert.ok(report.tier3.invalidCount >= 1);
    assert.ok(report.tier3.details.every((d) => d.status === "manifest_mismatch"));
  });

  it("fails closed when onchain_indexer lacks indexer_endpoint and elevates to ZkAttested only with valid endpoint", async () => {
    const parsedZk = JSON.parse(zkAttestationsText) as {
      indexer_endpoint: string | null;
      attestations: Array<Record<string, unknown>>;
    };

    // Claiming onchain_indexer with indexer_endpoint: null must be rejected fail-closed
    const forgedNoEndpoint = JSON.stringify({
      ...parsedZk,
      indexer_endpoint: null,
      attestations: parsedZk.attestations.map((att, idx) =>
        idx === 0 ? { ...att, verification_mode: "onchain_indexer" } : att,
      ),
    });

    const rejected = await defaultVerifierPort.verifySnapshot({
      manifest,
      snapshotText,
      geoJsonText,
      attestersText,
      attestationsText,
      zkAttestationsText: forgedNoEndpoint,
    });
    assert.equal(rejected.tier3.onchainVerifiedCount, 0);
    assert.equal(rejected.tier3.invalidCount, 1);
    assert.equal(rejected.tier3.details[0]?.status, "invalid_onchain_claim");
    assert.notEqual(rejected.effectiveTrustTier, "ZkAttested");

    // With a valid public indexer endpoint and matching snapshot digest, Tier 3 activates cleanly
    const validOnchain = JSON.stringify({
      ...parsedZk,
      indexer_endpoint: "https://preprod.dust.pub/api/v4/graphql",
      attestations: parsedZk.attestations.map((att, idx) =>
        idx === 0 ? { ...att, verification_mode: "onchain_indexer" } : att,
      ),
    });

    const promoted = await defaultVerifierPort.verifySnapshot({
      manifest,
      snapshotText,
      geoJsonText,
      attestersText,
      attestationsText,
      zkAttestationsText: validOnchain,
    });
    assert.equal(promoted.tier3.invalidCount, 0);
    assert.equal(promoted.tier3.onchainVerifiedCount, 1);
    assert.equal(promoted.effectiveTrustTier, "ZkAttested");
  });
});
