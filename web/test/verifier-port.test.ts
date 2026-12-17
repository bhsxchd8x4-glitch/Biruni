import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { ManifestSchema } from "@biruni/schema";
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

  it("verifies repository snapshot and sidecars cleanly while keeping simulation/reference bundles honestly non-production", async () => {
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

    // Reference test attestations verify cryptographically, but never promote to production Tier 2
    assert.equal(report.tier2.sidecarsLoaded, true);
    assert.equal(report.tier2.manifestMatchesBundle, true);
    assert.equal(report.tier2.invalidCount, 0);
    assert.ok(report.tier2.referenceVerifiedCount >= 1);
    assert.equal(report.tier2.tier2VerifiedCount, 0);

    // Offline ZK reference simulations verify cleanly, but never claim live Tier 3 on-chain status
    assert.equal(report.tier3.sidecarLoaded, true);
    assert.equal(report.tier3.manifestMatchesBundle, true);
    assert.equal(report.tier3.invalidCount, 0);
    assert.equal(report.tier3.onchainVerifiedCount, 0);
    assert.ok(report.tier3.simulationVerifiedCount >= 3);
    assert.equal(report.effectiveTrustTier, "AnchoredSnapshot");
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
});
