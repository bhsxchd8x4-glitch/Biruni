import assert from "node:assert/strict";
import test from "node:test";
import {
  BridgingClaimsBundleSchema,
  ZkAttestationBundleSchema,
  buildCanonicalNullifierDomain,
} from "../src/index.js";

const HASH_A = "a".repeat(64);
const HASH_B = "b".repeat(64);
const HASH_C = "c".repeat(64);

test("ZkAttestationBundleSchema validates reference simulation and threshold compliance claims", () => {
  const bundle = ZkAttestationBundleSchema.parse({
    schema_version: "1.0.0",
    generated_at_utc: "2026-12-15T21:00:00.000Z",
    snapshot_id: "2026-12-06T16:43:48.320Z",
    world_data_sha256: HASH_A,
    indexer_endpoint: null,
    sponsor_policy: {
      sponsorship_enabled: true,
      mode: "simulation_only",
      max_proofs_per_nullifier_per_claim: 1,
      max_sponsored_tx_per_epoch: 500,
      epoch_duration_seconds: 86400,
      payer_is_not_authorizer: true,
    },
    attestations: [
      {
        attestation_id: "zk-deu-co2-threshold-01",
        proof_class: "threshold_compliance",
        verification_mode: "reference_simulation",
        network: "preview",
        contract_id: "midnight:preview:biruni-threshold-v1",
        tx_ref: "sim-tx-001",
        nullifier_hash: HASH_B,
        verified_rule_id: "rule:esg:co2-intensity-lte-7t",
        circuit_name: "prove_threshold_compliance",
        public_commitment_sha256: HASH_C,
        attested_at_utc: "2026-12-15T21:00:00.000Z",
        entity_id: "DEU",
        threshold_claim: {
          entity_id: "DEU",
          indicator_id: "owid_co2_per_capita",
          rule_id: "rule:esg:co2-intensity-lte-7t",
          operator: "lte",
          threshold_display: "<= 7.0 t CO2/capita",
          passed: true,
          private_inputs_disclosed: false,
        },
        note: "Simulated selective-disclosure threshold proof.",
      },
    ],
  });

  assert.equal(bundle.attestations.length, 1);
  assert.equal(
    buildCanonicalNullifierDomain("bridging_vote", "claim-deu-01"),
    "biruni:midnight:nullifier:v1:bridging_vote:claim-deu-01",
  );
});

test("ZkAttestationBundleSchema rejects duplicate nullifiers for the same rule", () => {
  const res = ZkAttestationBundleSchema.safeParse({
    schema_version: "1.0.0",
    generated_at_utc: "2026-12-15T21:00:00.000Z",
    snapshot_id: "2026-12-06T16:43:48.320Z",
    world_data_sha256: HASH_A,
    indexer_endpoint: null,
    sponsor_policy: {
      sponsorship_enabled: true,
      mode: "simulation_only",
      max_proofs_per_nullifier_per_claim: 1,
      max_sponsored_tx_per_epoch: 500,
      epoch_duration_seconds: 86400,
      payer_is_not_authorizer: true,
    },
    attestations: [
      {
        attestation_id: "zk-att-01",
        proof_class: "citizen_bridging_vote",
        verification_mode: "reference_simulation",
        network: "preprod",
        contract_id: "midnight:preprod:biruni-bridging-v1",
        tx_ref: "sim-tx-1",
        nullifier_hash: HASH_B,
        verified_rule_id: "rule:bridging:claim-1",
        circuit_name: "submit_bridging_vote",
        public_commitment_sha256: HASH_C,
        attested_at_utc: "2026-12-15T21:00:00.000Z",
        entity_id: "DEU",
        threshold_claim: null,
        note: "First vote",
      },
      {
        attestation_id: "zk-att-02",
        proof_class: "citizen_bridging_vote",
        verification_mode: "reference_simulation",
        network: "preprod",
        contract_id: "midnight:preprod:biruni-bridging-v1",
        tx_ref: "sim-tx-2",
        nullifier_hash: HASH_B,
        verified_rule_id: "rule:bridging:claim-1",
        circuit_name: "submit_bridging_vote",
        public_commitment_sha256: HASH_C,
        attested_at_utc: "2026-12-15T21:00:00.000Z",
        entity_id: "DEU",
        threshold_claim: null,
        note: "Duplicate nullifier attempt",
      },
    ],
  });

  assert.equal(res.success, false);
});

test("BridgingClaimsBundleSchema enforces unique claim_id and non_scored_guardrail", () => {
  const ok = BridgingClaimsBundleSchema.safeParse({
    schema_version: "1.0.0",
    generated_at_utc: "2026-12-15T21:00:00.000Z",
    snapshot_id: "2026-12-06T16:43:48.320Z",
    algorithm_id: "biruni-bridging-mf-v1",
    claims: [
      {
        claim_id: "claim-deu-grid-2025",
        entity_id: "DEU",
        outlet_id: "deu.tagesschau",
        article_title: "Renewable electricity share reaches record high",
        claim_summary: "Primary Bundesnetzagentur data confirms >55% renewable electricity share in 2024.",
        article_url: "https://www.tagesschau.de/wirtschaft/energie",
        primary_evidence_url: "https://www.smard.de/en",
        published_date: "2025-01-05",
        verification_mode: "reference_simulation",
        consensus_status: "bridging_consensus_helpful",
        factors: {
          common_ground_intercept: 0.62,
          polarization_factor: 0.14,
          global_intercept: 0.04,
          camp_a_helpful: 7,
          camp_a_disputed: 1,
          camp_b_helpful: 6,
          camp_b_disputed: 1,
          unique_nullifier_count: 15,
        },
        nullifier_merkle_root: HASH_A,
        non_scored_guardrail: true,
      },
    ],
  });
  assert.equal(ok.success, true);

  const badGuardrail = BridgingClaimsBundleSchema.safeParse({
    schema_version: "1.0.0",
    generated_at_utc: "2026-12-15T21:00:00.000Z",
    snapshot_id: "2026-12-06T16:43:48.320Z",
    algorithm_id: "biruni-bridging-mf-v1",
    claims: [
      {
        claim_id: "claim-bad-1",
        entity_id: "DEU",
        outlet_id: "deu.tagesschau",
        article_title: "Bad guardrail test",
        claim_summary: "Should fail when non_scored_guardrail is false",
        article_url: "https://www.tagesschau.de/",
        primary_evidence_url: "https://www.smard.de/en",
        published_date: "2025-01-05",
        verification_mode: "reference_simulation",
        consensus_status: "insufficient_votes",
        factors: {
          common_ground_intercept: 0,
          polarization_factor: 0,
          global_intercept: 0,
          camp_a_helpful: 1,
          camp_a_disputed: 0,
          camp_b_helpful: 0,
          camp_b_disputed: 0,
          unique_nullifier_count: 1,
        },
        nullifier_merkle_root: HASH_A,
        non_scored_guardrail: false,
      },
    ],
  });
  assert.equal(badGuardrail.success, false);
});
