import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  CoreErrorSchema,
  IndicatorSpecSchema,
  LoadSnapshotResultSchema,
  ManifestSchema,
  PolaritySchema,
  ScoreOutcomeSchema,
  Sha256HexSchema,
  GitSha40Schema,
  SnapshotSummarySchema,
  VerificationRefSchema,
  WeightProfileSchema,
  WorldSnapshotSchema,
  type CoreBridge,
  type IndicatorSpec,
  type LoadSnapshotResult,
  type RawCoreBridge,
  type ScoreOutcome,
  type WeightProfile,
  type WorldSnapshot,
} from "../src/index.js";

// Compiled test lives at packages/schema/dist/test/schema.test.js -> 4 levels up is repo root.
const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..", "..", "..");
const DATA_DIR = path.join(REPO_ROOT, "data");

const VALID_SHA256_A = "a".repeat(64);
const VALID_SHA256_B = "0123456789abcdef".repeat(4);

function readJson(filePath: string): unknown {
  return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
}

function makeValidIndicatorSpec(overrides: Partial<IndicatorSpec> = {}): IndicatorSpec {
  return {
    id: "test_indicator",
    domain: "Economy",
    label: "Test Indicator",
    unit: "Score",
    unit_scope: "Index",
    polarity: { type: "HigherIsBetter" },
    transform: "Linear",
    reliability: "High",
    anchor_min: 0,
    anchor_max: 100,
    reference_mean: 50,
    reference_stddev: 15,
    publisher: "Test Publisher",
    license: "CC-BY-4.0",
    methodology_url: "https://example.org/methodology",
    ...overrides,
  };
}

describe("Example data fixtures", () => {
  it("validates data/world_data.example.json directly", () => {
    const raw = readJson(path.join(DATA_DIR, "world_data.example.json"));
    const parsed: WorldSnapshot = WorldSnapshotSchema.parse(raw);

    assert.equal(parsed.schema_version, "1.0.0");
    assert.equal(parsed.reference_year, 2026);
    assert.equal(parsed.indicators.length, 2);
    assert.equal(parsed.entities.length, 1);
    assert.equal(parsed.entities[0]?.id, "DEU");
    assert.equal(parsed.entities[0]?.claims.length, 2);
  });

  it("rejects raw data/manifest.example.json due to SHA-256 placeholders", () => {
    const raw = readJson(path.join(DATA_DIR, "manifest.example.json"));
    const result = ManifestSchema.safeParse(raw);

    assert.equal(result.success, false);
    if (!result.success) {
      const paths = result.error.issues.map((issue) => issue.path.join("."));
      assert.ok(paths.includes("artifacts.world_data.sha256"), `Expected world_data.sha256 error, got: ${paths.join(", ")}`);
      assert.ok(
        paths.includes("artifacts.countries_geojson.sha256"),
        `Expected countries_geojson.sha256 error, got: ${paths.join(", ")}`,
      );
    }
  });

  it("accepts cloned data/manifest.example.json once valid 64-char SHA-256 hashes replace placeholders", () => {
    const raw = readJson(path.join(DATA_DIR, "manifest.example.json")) as {
      artifacts: {
        world_data: { sha256: string };
        countries_geojson: { sha256: string };
      };
    };
    const cloned = structuredClone(raw);
    cloned.artifacts.world_data.sha256 = VALID_SHA256_A;
    cloned.artifacts.countries_geojson.sha256 = VALID_SHA256_B;

    const parsed = ManifestSchema.parse(cloned);
    assert.equal(parsed.artifacts.world_data.sha256, VALID_SHA256_A);
    assert.equal(parsed.artifacts.countries_geojson.sha256, VALID_SHA256_B);
    assert.equal(parsed.upstream_sources.length, 1);
    assert.equal(parsed.anchors.length, 1);
  });
});

describe("Positive schema validation", () => {
  it("validates WeightProfile variants", () => {
    const balanced: WeightProfile = WeightProfileSchema.parse({
      profile_id: "balanced_v1",
      normalization: "AnchoredPercent",
      aggregation: "Arithmetic",
      min_coverage_ratio: 0.6,
      min_trust_tier: "AnchoredSnapshot",
      indicator_weights: {
        rsf_press_freedom: 0.5,
        wdi_gdp_pcap_ppp: 0.5,
      },
    });
    assert.equal(balanced.profile_id, "balanced_v1");

    const analytical = WeightProfileSchema.parse({
      profile_id: "zscore_geom",
      normalization: "ZScore",
      aggregation: "Geometric",
      min_coverage_ratio: 0.75,
      min_trust_tier: "SignedMultiSource",
      indicator_weights: {
        wdi_gdp_pcap_ppp: 1.0,
      },
    });
    assert.equal(analytical.normalization, "ZScore");
    assert.equal(analytical.aggregation, "Geometric");
  });

  it("validates ScoreOutcome (Computed and all InsufficientData reasons)", () => {
    const computed: ScoreOutcome = ScoreOutcomeSchema.parse({
      type: "Computed",
      score: {
        entity_id: "DEU",
        overall_score: 82.4,
        domain_scores: {
          Economy: 88.1,
          RuleOfLawAndMedia: 76.7,
        },
        coverage_ratio: 1.0,
        freshness_score: 0.95,
        overall_trend: "Improving",
        breakdowns: [
          {
            indicator_id: "wdi_gdp_pcap_ppp",
            raw_value: 72599.0,
            observed_year: 2025,
            normalized_score: 91.2,
            effective_weight: 0.5,
            freshness_factor: 1.0,
            delta_3y: 6467.0,
            delta_5y: 15643.0,
            trend: "Improving",
            highest_trust_tier: "AnchoredSnapshot",
            proofs: [
              {
                tier: "AnchoredSnapshot",
                payload: {
                  type: "SourceUrlHash",
                  source_url: "https://api.worldbank.org/v2/country/all/indicator/NY.GDP.PCAP.PP.CD",
                  fetched_at_utc: "2026-12-06T00:04:50Z",
                  payload_sha256: VALID_SHA256_A,
                },
              },
            ],
          },
          {
            indicator_id: "missing_indicator",
            raw_value: null,
            observed_year: null,
            normalized_score: null,
            effective_weight: 0,
            freshness_factor: 0,
            delta_3y: null,
            delta_5y: null,
            trend: "Unknown",
            highest_trust_tier: null,
            proofs: [],
          },
        ],
      },
    });
    assert.equal(computed.type, "Computed");

    const coverageLow = ScoreOutcomeSchema.parse({
      type: "InsufficientData",
      entity_id: "ATA",
      reason: { type: "CoverageBelowThreshold", actual: 0.2, required: 0.6 },
    });
    assert.equal(coverageLow.type, "InsufficientData");

    const noClaims = ScoreOutcomeSchema.parse({
      type: "InsufficientData",
      entity_id: "ATA",
      reason: { type: "NoValidClaims" },
    });
    assert.equal(noClaims.type, "InsufficientData");

    const zeroWeights = ScoreOutcomeSchema.parse({
      type: "InsufficientData",
      entity_id: "DEU",
      reason: { type: "AllWeightsZero" },
    });
    assert.equal(zeroWeights.type, "InsufficientData");
  });

  it("validates SnapshotSummary, CoreError, and LoadSnapshotResult", () => {
    const summary = SnapshotSummarySchema.parse({
      schema_version: "1.0.0",
      snapshot_id: "2026-12-06T00:00:00Z",
      reference_year: 2026,
      indicator_count: 10,
      entity_count: 195,
      claim_count: 1720,
      world_data_sha256: VALID_SHA256_A,
    });
    assert.equal(summary.entity_count, 195);

    const coreErr = CoreErrorSchema.parse({
      code: "ValidationFailed",
      message: "anchor_max must exceed anchor_min",
      path: "indicators[0].anchor_max",
    });
    assert.equal(coreErr.code, "ValidationFailed");

    const coreErrNoPath = CoreErrorSchema.parse({
      code: "InvalidJson",
      message: "Unexpected token at position 0",
    });
    assert.equal(coreErrNoPath.path, undefined);

    const coreErrNullPath = CoreErrorSchema.parse({
      code: "OBL_06_INVALID_ANCHOR",
      message: "anchor_max must be > anchor_min",
      path: null,
    });
    assert.equal(coreErrNullPath.path, null);

    const okResult: LoadSnapshotResult = LoadSnapshotResultSchema.parse({
      ok: true,
      value: summary,
    });
    assert.equal(okResult.ok, true);

    const errResult: LoadSnapshotResult = LoadSnapshotResultSchema.parse({
      ok: false,
      error: coreErr,
    });
    assert.equal(errResult.ok, false);
  });

  it("validates TargetBand polarity and Phase 2/3 VerificationRefs", () => {
    assert.deepEqual(PolaritySchema.parse({ type: "TargetBand", low: 1.0, high: 3.0 }), {
      type: "TargetBand",
      low: 1.0,
      high: 3.0,
    });
    assert.deepEqual(PolaritySchema.parse({ type: "TargetBand", low: 2.0, high: 2.0 }), {
      type: "TargetBand",
      low: 2.0,
      high: 2.0,
    });

    const sigRef = VerificationRefSchema.parse({
      tier: "SignedMultiSource",
      payload: {
        type: "CryptographicSignature",
        attester_id: "attester:transparency-intl:v1",
        algorithm: "ed25519",
        signature_hex: "deadbeef0123456789abcdef",
        signed_at_utc: "2026-12-06T01:00:00Z",
      },
    });
    assert.equal(sigRef.tier, "SignedMultiSource");

    const sigP256 = VerificationRefSchema.parse({
      tier: "SignedMultiSource",
      payload: {
        type: "CryptographicSignature",
        attester_id: "attester:ngo-p256:v1",
        algorithm: "ecdsa-p256",
        signature_hex: "ABCDEF0123456789",
        signed_at_utc: "2026-12-06T01:00:00Z",
      },
    });
    assert.equal(sigP256.payload.type, "CryptographicSignature");

    const zkRef = VerificationRefSchema.parse({
      tier: "ZkAttested",
      payload: {
        type: "MidnightZk",
        network: "testnet",
        contract_id: "midnight_contract_01",
        tx_ref: "tx_abc123",
        nullifier_hash: VALID_SHA256_B,
        verified_rule_id: "co2_threshold_v1",
      },
    });
    assert.equal(zkRef.tier, "ZkAttested");

    const rawRef = VerificationRefSchema.parse({
      tier: "Raw",
      payload: {
        type: "SourceUrlHash",
        source_url: "https://example.org/raw.json",
        fetched_at_utc: "2026-12-06T01:00:00Z",
        payload_sha256: VALID_SHA256_A,
      },
    });
    assert.equal(rawRef.tier, "Raw");
  });

  it("exposes CoreBridge and RawCoreBridge TypeScript contracts", () => {
    const mockRawBridge: RawCoreBridge = {
      load_snapshot: (_s, _m) => "{}",
      compute_all_scores: (_p) => "[]",
      compute_map_scores: (_p) => "[]",
      compute_entity_detail: (_id, _p) => "{}",
      get_presets: () => "[]",
      get_available_years: () => "[]",
      compute_map_scores_for_year: (_p, _y) => "[]",
      compute_entity_detail_for_year: (_id, _p, _y) => "{}",
      compute_map_deltas: (_p, _from, _to) => "[]",
    };

    const mockTypedBridge: CoreBridge = {
      load_snapshot: () => ({
        ok: false,
        error: { code: "SnapshotNotLoaded", message: "mock" },
      }),
      compute_all_scores: () => [],
      compute_map_scores: () => [],
      compute_entity_detail: (entityId) => ({
        type: "InsufficientData",
        entity_id: entityId,
        reason: { type: "NoValidClaims" },
      }),
      get_presets: () => [],
      get_available_years: () => [],
      compute_map_scores_for_year: () => [],
      compute_entity_detail_for_year: (entityId) => ({
        type: "InsufficientData",
        entity_id: entityId,
        reason: { type: "NoValidClaims" },
      }),
      compute_map_deltas: () => [],
    };

    assert.equal(mockRawBridge.get_presets(), "[]");
    assert.equal(mockTypedBridge.get_presets().length, 0);
  });
});

describe("Negative validation (OBL-06 & structural invariants)", () => {
  it("rejects IndicatorSpec when anchor_max <= anchor_min", () => {
    assert.equal(
      IndicatorSpecSchema.safeParse(makeValidIndicatorSpec({ anchor_min: 50, anchor_max: 50 })).success,
      false,
    );
    assert.equal(
      IndicatorSpecSchema.safeParse(makeValidIndicatorSpec({ anchor_min: 80, anchor_max: 20 })).success,
      false,
    );
  });

  it("rejects IndicatorSpec when reference_stddev <= 0", () => {
    assert.equal(
      IndicatorSpecSchema.safeParse(makeValidIndicatorSpec({ reference_stddev: 0 })).success,
      false,
    );
    assert.equal(
      IndicatorSpecSchema.safeParse(makeValidIndicatorSpec({ reference_stddev: -5.5 })).success,
      false,
    );
  });

  it("rejects Log10 IndicatorSpec when anchor_min <= 0", () => {
    assert.equal(
      IndicatorSpecSchema.safeParse(
        makeValidIndicatorSpec({ transform: "Log10", anchor_min: 0, anchor_max: 100 }),
      ).success,
      false,
    );
    assert.equal(
      IndicatorSpecSchema.safeParse(
        makeValidIndicatorSpec({ transform: "Log10", anchor_min: -10, anchor_max: 100 }),
      ).success,
      false,
    );
  });

  it("rejects TargetBand when low > high", () => {
    const res = PolaritySchema.safeParse({ type: "TargetBand", low: 5.0, high: 2.0 });
    assert.equal(res.success, false);
  });

  it("rejects NaN and Infinity in finite numeric fields", () => {
    assert.equal(
      IndicatorSpecSchema.safeParse(makeValidIndicatorSpec({ reference_mean: Number.NaN })).success,
      false,
    );
    assert.equal(
      IndicatorSpecSchema.safeParse(
        makeValidIndicatorSpec({ anchor_max: Number.POSITIVE_INFINITY }),
      ).success,
      false,
    );
    assert.equal(
      IndicatorSpecSchema.safeParse(
        makeValidIndicatorSpec({ anchor_min: Number.NEGATIVE_INFINITY }),
      ).success,
      false,
    );
    assert.equal(
      WeightProfileSchema.safeParse({
        profile_id: "bad",
        normalization: "AnchoredPercent",
        aggregation: "Arithmetic",
        min_coverage_ratio: Number.NaN,
        min_trust_tier: "AnchoredSnapshot",
        indicator_weights: { a: Number.POSITIVE_INFINITY },
      }).success,
      false,
    );
  });

  it("rejects duplicate indicator IDs, duplicate entity IDs, and unknown claim indicator_id", () => {
    const baseSnapshot = readJson(path.join(DATA_DIR, "world_data.example.json")) as WorldSnapshot;

    const dupIndicators = structuredClone(baseSnapshot);
    dupIndicators.indicators.push(structuredClone(dupIndicators.indicators[0]!));
    assert.equal(WorldSnapshotSchema.safeParse(dupIndicators).success, false);

    const dupEntities = structuredClone(baseSnapshot);
    dupEntities.entities.push(structuredClone(dupEntities.entities[0]!));
    assert.equal(WorldSnapshotSchema.safeParse(dupEntities).success, false);

    const unknownClaimIndicator = structuredClone(baseSnapshot);
    unknownClaimIndicator.entities[0]!.claims[0]!.indicator_id = "nonexistent_indicator";
    assert.equal(WorldSnapshotSchema.safeParse(unknownClaimIndicator).success, false);
  });

  it("rejects malformed SHA-256 and Git commit SHA strings", () => {
    assert.equal(Sha256HexSchema.safeParse("REPLACE_WITH_ACTUAL_SHA256").success, false);
    assert.equal(Sha256HexSchema.safeParse("A".repeat(64)).success, false); // uppercase rejected
    assert.equal(Sha256HexSchema.safeParse("a".repeat(63)).success, false); // too short
    assert.equal(Sha256HexSchema.safeParse("g".repeat(64)).success, false); // non-hex

    assert.equal(GitSha40Schema.safeParse("0".repeat(39)).success, false);
    assert.equal(GitSha40Schema.safeParse("F".repeat(40)).success, false);
    assert.equal(GitSha40Schema.safeParse("0".repeat(40)).success, true);
  });

  it("rejects VerificationRef tier/payload mismatches", () => {
    const mismatch1 = VerificationRefSchema.safeParse({
      tier: "AnchoredSnapshot",
      payload: {
        type: "MidnightZk",
        network: "mainnet",
        contract_id: "c1",
        tx_ref: "t1",
        nullifier_hash: VALID_SHA256_A,
        verified_rule_id: "rule1",
      },
    });
    assert.equal(mismatch1.success, false);

    const mismatch2 = VerificationRefSchema.safeParse({
      tier: "SignedMultiSource",
      payload: {
        type: "SourceUrlHash",
        source_url: "https://example.org/data.json",
        fetched_at_utc: "2026-12-06T00:00:00Z",
        payload_sha256: VALID_SHA256_A,
      },
    });
    assert.equal(mismatch2.success, false);

    const mismatch3 = VerificationRefSchema.safeParse({
      tier: "ZkAttested",
      payload: {
        type: "CryptographicSignature",
        attester_id: "attester:1",
        algorithm: "ed25519",
        signature_hex: "deadbeef",
        signed_at_utc: "2026-12-06T00:00:00Z",
      },
    });
    assert.equal(mismatch3.success, false);
  });
});
