import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ATTESTATION_MESSAGE_DOMAIN,
  AttestationBundleSchema,
  AttesterRegistrySchema,
  buildCanonicalAttestationMessage,
  type AttesterRecord,
} from "../src/index.js";

const SHA_A = "a".repeat(64);
const SHA_B = "b".repeat(64);
const SIG_HEX = "0123456789abcdef".repeat(8);
const SAMPLE_SPKI_B64 = "MCowBQYDK2VwAyEAuV7n2q0d7lC0z2N1k7mY8s6v3w9x1y2z3a4b5c6d7e8=";

function makeAttester(overrides: Partial<AttesterRecord> = {}): AttesterRecord {
  return {
    attester_id: "biruni.ci.primary",
    name: "Biruni Automated Snapshot Builder",
    organization: "Biruni Open Data Initiative",
    role: "pipeline_builder",
    key_class: "ci_pipeline",
    status: "active",
    algorithm: "ed25519",
    public_key_spki_b64: SAMPLE_SPKI_B64,
    key_fingerprint_sha256: SHA_A,
    valid_from_utc: "2026-12-15T00:00:00Z",
    revoked_at_utc: null,
    revocation_reason: null,
    website_url: "https://github.com/bhsxchd8x4-glitch/Biruni",
    accuracy_stats: {
      total_attestations: 5,
      verified_clean: 4,
      upheld_corrections: 1,
      open_challenges: 0,
    },
    ...overrides,
  };
}

describe("Phase 2 Attestation & Attester Registry schemas (WP-2.1a)", () => {
  it("validates a complete AttesterRegistry with correction ledger entries", () => {
    const parsed = AttesterRegistrySchema.parse({
      schema_version: "1.0.0",
      updated_at_utc: "2026-12-15T19:00:00Z",
      attesters: [makeAttester()],
      corrections: [
        {
          correction_id: "corr-2026-001",
          attester_id: "biruni.ci.primary",
          target_claim_or_snapshot: "WHO WHOSIS_000001 Dim1 migration",
          reported_at_utc: "2026-12-12T10:00:00Z",
          resolved_at_utc: "2026-12-12T12:00:00Z",
          outcome: "upheld_corrected",
          summary: "Updated WHO GHO filter from BTSX to SEX_BTSX after upstream schema migration.",
          evidence_url: "https://ghoapi.azureedge.net/api/WHOSIS_000001",
        },
      ],
    });

    assert.equal(parsed.attesters.length, 1);
    assert.equal(parsed.corrections.length, 1);
  });

  it("rejects revoked attester without revoked_at_utc and rejects dangling correction attester_id", () => {
    const missingRevokedTs = AttesterRegistrySchema.safeParse({
      schema_version: "1.0.0",
      updated_at_utc: "2026-12-15T19:00:00Z",
      attesters: [makeAttester({ status: "revoked", revoked_at_utc: null })],
      corrections: [],
    });
    assert.equal(missingRevokedTs.success, false);

    const danglingCorrection = AttesterRegistrySchema.safeParse({
      schema_version: "1.0.0",
      updated_at_utc: "2026-12-15T19:00:00Z",
      attesters: [makeAttester()],
      corrections: [
        {
          correction_id: "corr-dangling",
          attester_id: "unknown.attester",
          target_claim_or_snapshot: "snapshot",
          reported_at_utc: "2026-12-15T00:00:00Z",
          resolved_at_utc: null,
          outcome: "open_challenge",
          summary: "Pending review",
          evidence_url: "https://example.org/evidence",
        },
      ],
    });
    assert.equal(danglingCorrection.success, false);

    const jsUrl = AttesterRegistrySchema.safeParse({
      schema_version: "1.0.0",
      updated_at_utc: "2026-12-15T19:00:00Z",
      attesters: [makeAttester({ website_url: "javascript:alert(1)" })],
      corrections: [],
    });
    assert.equal(jsUrl.success, false);
  });

  it("rejects impossible accuracy_stats where breakdown exceeds total_attestations", () => {
    const badStats = AttesterRegistrySchema.safeParse({
      schema_version: "1.0.0",
      updated_at_utc: "2026-12-15T19:00:00Z",
      attesters: [
        makeAttester({
          accuracy_stats: {
            total_attestations: 2,
            verified_clean: 2,
            upheld_corrections: 1,
            open_challenges: 0,
          },
        }),
      ],
      corrections: [],
    });
    assert.equal(badStats.success, false);
  });

  it("validates AttestationBundle and enforces 128-char lowercase hex signature", () => {
    const valid = AttestationBundleSchema.parse({
      schema_version: "1.0.0",
      snapshot_id: "2026-12-13T00:00:00Z",
      manifest_schema_version: "1.0.0",
      world_data_sha256: SHA_A,
      countries_geojson_sha256: SHA_B,
      attestations: [
        {
          attestation_id: "att-2026-12-15-01",
          attester_id: "biruni.ci.primary",
          algorithm: "ed25519",
          signature_hex: SIG_HEX,
          signed_at_utc: "2026-12-15T19:00:00Z",
          scope: "full_snapshot",
          note: "Deterministic offline snapshot verification",
        },
      ],
    });
    assert.equal(valid.attestations.length, 1);

    const badSig = AttestationBundleSchema.safeParse({
      ...valid,
      attestations: [{ ...valid.attestations[0], signature_hex: "deadbeef" }],
    });
    assert.equal(badSig.success, false);
  });

  it("builds a deterministic domain-separated canonical attestation message", () => {
    const msg = buildCanonicalAttestationMessage({
      snapshot_id: "2026-12-13T00:00:00Z",
      manifest_schema_version: "1.0.0",
      world_data_sha256: SHA_A,
      countries_geojson_sha256: SHA_B,
      attester_id: "biruni.ci.primary",
      scope: "full_snapshot",
      signed_at_utc: "2026-12-15T19:00:00Z",
    });

    assert.equal(
      msg,
      [
        ATTESTATION_MESSAGE_DOMAIN,
        "snapshot_id:2026-12-13T00:00:00Z",
        "schema_version:1.0.0",
        `world_data_sha256:${SHA_A}`,
        `countries_geojson_sha256:${SHA_B}`,
        "attester_id:biruni.ci.primary",
        "scope:full_snapshot",
        "signed_at_utc:2026-12-15T19:00:00Z",
      ].join("\n"),
    );
  });
});
