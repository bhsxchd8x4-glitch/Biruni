import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  AttestationBundleSchema,
  AttesterRegistrySchema,
  ManifestSchema,
  buildCanonicalAttestationMessage,
  type AttesterRecord,
  type AttesterRegistry,
  type Manifest,
} from "@biruni/schema";
import {
  buildEmptyAttestationBundle,
  computeSpkiFingerprintSha256,
  exportPublicKeySpkiB64,
  signManifestAttestation,
  verifyAttestationBundle,
} from "../src/attestations.js";

// Compiled test lives at pipeline/dist/test/attestations.test.js -> 3 levels up is repo root.
const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..", "..");
const DATA_DIR = path.join(REPO_ROOT, "data");

function readJson(filePath: string): unknown {
  return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
}

function makeFixtureManifest(): Manifest {
  return ManifestSchema.parse({
    schema_version: "1.0.0",
    snapshot_id: "2026-12-15T00:00:00Z",
    pipeline_commit_sha: "a".repeat(40),
    artifacts: {
      world_data: {
        path: "data/world_data.json",
        sha256: "1".repeat(64),
        byte_size: 1024,
        entity_count: 10,
        claim_count: 80,
      },
      countries_geojson: {
        path: "data/countries.geojson",
        sha256: "2".repeat(64),
        source: "Natural Earth 1:110m (Public Domain)",
      },
    },
    upstream_sources: [],
    anchors: [],
  });
}

function makeAttesterRecord(
  attesterId: string,
  algorithm: "ed25519" | "ecdsa-p256",
  spkiB64: string,
  overrides: Partial<AttesterRecord> = {},
): AttesterRecord {
  return {
    attester_id: attesterId,
    name: `Attester ${attesterId}`,
    organization: "Test Organization",
    role: "ngo_auditor",
    key_class: "accredited_auditor",
    status: "active",
    algorithm,
    public_key_spki_b64: spkiB64,
    key_fingerprint_sha256: computeSpkiFingerprintSha256(spkiB64),
    valid_from_utc: "2026-12-01T00:00:00Z",
    revoked_at_utc: null,
    revocation_reason: null,
    website_url: "https://example.org",
    accuracy_stats: {
      total_attestations: 1,
      verified_clean: 1,
      upheld_corrections: 0,
      open_challenges: 0,
    },
    ...overrides,
  };
}

describe("Phase 2 Cryptographic Attestations (WP-2.1b)", () => {
  it("signs and verifies Ed25519 attestations with Node crypto AND Web Crypto API interoperability", async () => {
    const manifest = makeFixtureManifest();
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const spkiB64 = exportPublicKeySpkiB64(publicKey);

    const registry: AttesterRegistry = AttesterRegistrySchema.parse({
      schema_version: "1.0.0",
      updated_at_utc: "2026-12-15T12:00:00Z",
      attesters: [makeAttesterRecord("auditor.ed25519", "ed25519", spkiB64)],
      corrections: [],
    });

    const att = signManifestAttestation({
      manifest,
      attester_id: "auditor.ed25519",
      algorithm: "ed25519",
      privateKey,
      attestation_id: "att-ed25519-01",
      signed_at_utc: "2026-12-15T12:05:00Z",
      scope: "full_snapshot",
    });

    const bundle = {
      ...buildEmptyAttestationBundle(manifest),
      attestations: [att],
    };

    const report = verifyAttestationBundle(bundle, manifest, registry);
    assert.equal(report.manifest_matches_bundle, true);
    assert.equal(report.tier2_verified_count, 1);
    assert.equal(report.invalid_count, 0);
    assert.equal(report.effective_trust_tier, "SignedMultiSource");
    assert.equal(report.details[0]?.status, "verified_tier2");

    // Cross-check with browser-identical Web Crypto API (`crypto.subtle`)
    const spkiBytes = Buffer.from(spkiB64, "base64");
    const webKey = await globalThis.crypto.subtle.importKey(
      "spki",
      spkiBytes,
      { name: "Ed25519" },
      false,
      ["verify"],
    );
    const canonicalMsg = buildCanonicalAttestationMessage({
      snapshot_id: manifest.snapshot_id,
      manifest_schema_version: manifest.schema_version,
      world_data_sha256: manifest.artifacts.world_data.sha256,
      countries_geojson_sha256: manifest.artifacts.countries_geojson.sha256,
      attester_id: att.attester_id,
      scope: att.scope,
      signed_at_utc: att.signed_at_utc,
    });
    const webVerified = await globalThis.crypto.subtle.verify(
      { name: "Ed25519" },
      webKey,
      Buffer.from(att.signature_hex, "hex"),
      new TextEncoder().encode(canonicalMsg),
    );
    assert.equal(webVerified, true);
  });

  it("signs and verifies ECDSA P-256 (IEEE P1363) with Node crypto AND Web Crypto API interoperability", async () => {
    const manifest = makeFixtureManifest();
    const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
    const spkiB64 = exportPublicKeySpkiB64(publicKey);

    const registry: AttesterRegistry = AttesterRegistrySchema.parse({
      schema_version: "1.0.0",
      updated_at_utc: "2026-12-15T12:00:00Z",
      attesters: [makeAttesterRecord("auditor.p256", "ecdsa-p256", spkiB64)],
      corrections: [],
    });

    const att = signManifestAttestation({
      manifest,
      attester_id: "auditor.p256",
      algorithm: "ecdsa-p256",
      privateKey,
      attestation_id: "att-p256-01",
      signed_at_utc: "2026-12-15T12:05:00Z",
      scope: "full_snapshot",
    });

    const bundle = {
      ...buildEmptyAttestationBundle(manifest),
      attestations: [att],
    };

    const report = verifyAttestationBundle(bundle, manifest, registry);
    assert.equal(report.effective_trust_tier, "SignedMultiSource");
    assert.equal(report.tier2_verified_count, 1);

    // Cross-check with Web Crypto ECDSA P-256 + SHA-256 (expects IEEE P1363 r||s)
    const spkiBytes = Buffer.from(spkiB64, "base64");
    const webKey = await globalThis.crypto.subtle.importKey(
      "spki",
      spkiBytes,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    const canonicalMsg = buildCanonicalAttestationMessage({
      snapshot_id: manifest.snapshot_id,
      manifest_schema_version: manifest.schema_version,
      world_data_sha256: manifest.artifacts.world_data.sha256,
      countries_geojson_sha256: manifest.artifacts.countries_geojson.sha256,
      attester_id: att.attester_id,
      scope: att.scope,
      signed_at_utc: att.signed_at_utc,
    });
    const webVerified = await globalThis.crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      webKey,
      Buffer.from(att.signature_hex, "hex"),
      new TextEncoder().encode(canonicalMsg),
    );
    assert.equal(webVerified, true);
  });

  it("rejects tampered signatures, revoked keys, manifest mismatches, and never promotes reference_test to Tier 2", () => {
    const manifest = makeFixtureManifest();
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const spkiB64 = exportPublicKeySpkiB64(publicKey);

    const att = signManifestAttestation({
      manifest,
      attester_id: "ref.tester",
      algorithm: "ed25519",
      privateKey,
      attestation_id: "att-ref-01",
      signed_at_utc: "2026-12-15T12:05:00Z",
    });

    // 1. reference_test key verifies cryptographically but stays Tier 1
    const refRegistry = AttesterRegistrySchema.parse({
      schema_version: "1.0.0",
      updated_at_utc: "2026-12-15T12:00:00Z",
      attesters: [
        makeAttesterRecord("ref.tester", "ed25519", spkiB64, { key_class: "reference_test" }),
      ],
      corrections: [],
    });
    const refBundle = { ...buildEmptyAttestationBundle(manifest), attestations: [att] };
    const refReport = verifyAttestationBundle(refBundle, manifest, refRegistry);
    assert.equal(refReport.reference_verified_count, 1);
    assert.equal(refReport.tier2_verified_count, 0);
    assert.equal(refReport.effective_trust_tier, "AnchoredSnapshot");

    // 2. Revoked attester cannot elevate to Tier 2
    const revokedRegistry = AttesterRegistrySchema.parse({
      schema_version: "1.0.0",
      updated_at_utc: "2026-12-15T12:00:00Z",
      attesters: [
        makeAttesterRecord("ref.tester", "ed25519", spkiB64, {
          status: "revoked",
          revoked_at_utc: "2026-12-15T13:00:00Z",
          revocation_reason: "Key rotated after audit.",
        }),
      ],
      corrections: [],
    });
    const revokedReport = verifyAttestationBundle(refBundle, manifest, revokedRegistry);
    assert.equal(revokedReport.details[0]?.status, "revoked_attester");
    assert.equal(revokedReport.effective_trust_tier, "AnchoredSnapshot");

    // 3. Tampered signature byte fails verification
    const flippedLastChar = att.signature_hex.endsWith("0") ? "1" : "0";
    const tamperedSig = `${att.signature_hex.slice(0, -1)}${flippedLastChar}`;
    const tamperedBundle = {
      ...buildEmptyAttestationBundle(manifest),
      attestations: [{ ...att, signature_hex: tamperedSig }],
    };
    const tamperedReport = verifyAttestationBundle(tamperedBundle, manifest, refRegistry);
    assert.equal(tamperedReport.invalid_count, 1);
    assert.equal(tamperedReport.details[0]?.status, "invalid_signature");

    // 4. Tampered manifest world_data hash fails manifest binding
    const alteredManifest: Manifest = {
      ...manifest,
      artifacts: {
        ...manifest.artifacts,
        world_data: { ...manifest.artifacts.world_data, sha256: "f".repeat(64) },
      },
    };
    const mismatchReport = verifyAttestationBundle(refBundle, alteredManifest, refRegistry);
    assert.equal(mismatchReport.manifest_matches_bundle, false);
    assert.equal(mismatchReport.details[0]?.status, "manifest_mismatch");
  });

  it("verifies repository data/attesters.json and data/attestations.json against data/manifest.json", () => {
    const manifest = ManifestSchema.parse(readJson(path.join(DATA_DIR, "manifest.json")));
    const registry = AttesterRegistrySchema.parse(readJson(path.join(DATA_DIR, "attesters.json")));
    const bundle = AttestationBundleSchema.parse(readJson(path.join(DATA_DIR, "attestations.json")));

    const report = verifyAttestationBundle(bundle, manifest, registry);
    assert.equal(report.manifest_matches_bundle, true);
    assert.equal(report.invalid_count, 0);
    if (bundle.attestations.length > 0) {
      assert.ok(
        report.tier2_verified_count + report.reference_verified_count >= 1,
        "Expected all non-empty attestations in data/attestations.json to verify cleanly",
      );
    }
  });
});
