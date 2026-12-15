import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  DustSponsorRelay,
  MidnightIndexerClient,
  deriveLocalNullifier,
  simulateBridgingVoteProof,
  simulateThresholdLteProof,
} from "../src/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const contractsRoot = resolve(here, "..", "..");

test("Compact contracts declare valid Midnight pragma, witnesses, disclose(), and nullifier guards", () => {
  const bridgingSrc = readFileSync(
    resolve(contractsRoot, "src/compact/bridging_vote.compact"),
    "utf8",
  );
  const thresholdSrc = readFileSync(
    resolve(contractsRoot, "src/compact/threshold_attestation.compact"),
    "utf8",
  );

  assert.match(bridgingSrc, /pragma language_version/);
  assert.match(bridgingSrc, /import CompactStandardLibrary;/);
  assert.match(bridgingSrc, /witness local_voter_secret\(\): Bytes<32>;/);
  assert.match(bridgingSrc, /spentNullifiers\.member\(/);
  assert.match(bridgingSrc, /disclose\(/);

  assert.match(thresholdSrc, /pragma language_version/);
  assert.match(thresholdSrc, /witness local_audited_metric_scaled\(\): Uint<64>;/);
  assert.match(thresholdSrc, /private_metric <= public_max_threshold_scaled/);
  assert.match(thresholdSrc, /disclose\(/);
});

test("simulateBridgingVoteProof keeps private secret out of attestation and derives stable nullifiers", () => {
  const secret = "super-private-citizen-seed-9999";
  const res = simulateBridgingVoteProof({
    claimId: "claim-deu-renewables-2024",
    entityId: "DEU",
    direction: "helpful",
    privateVoterSecret: secret,
    attestedAtUtc: "2026-12-15T21:00:00.000Z",
  });

  assert.equal(res.attestation.verification_mode, "reference_simulation");
  assert.equal(
    res.nullifierHash,
    deriveLocalNullifier("bridging_vote", "claim-deu-renewables-2024", secret),
  );
  assert.equal(JSON.stringify(res).includes(secret), false);
});

test("simulateThresholdLteProof evaluates <= threshold without disclosing raw private value", () => {
  const passRec = simulateThresholdLteProof({
    entityId: "DEU",
    indicatorId: "owid_co2_per_capita",
    ruleId: "rule:esg:co2-lte-7.5",
    privateMeasuredValue: 6.82,
    publicMaxThreshold: 7.5,
    thresholdDisplay: "<= 7.5 t CO2/capita",
    privateBlindingSalt: "private-salt-abc",
    attestedAtUtc: "2026-12-15T21:00:00.000Z",
  });

  assert.equal(passRec.threshold_claim?.passed, true);
  assert.equal(passRec.threshold_claim?.private_inputs_disclosed, false);
  assert.equal(JSON.stringify(passRec).includes("6.82"), false);

  const failRec = simulateThresholdLteProof({
    entityId: "USA",
    indicatorId: "owid_co2_per_capita",
    ruleId: "rule:esg:co2-lte-7.5",
    privateMeasuredValue: 14.3,
    publicMaxThreshold: 7.5,
    thresholdDisplay: "<= 7.5 t CO2/capita",
    privateBlindingSalt: "private-salt-xyz",
    attestedAtUtc: "2026-12-15T21:00:00.000Z",
  });
  assert.equal(failRec.threshold_claim?.passed, false);
  assert.equal(JSON.stringify(failRec).includes("14.3"), false);
});

test("DustSponsorRelay enforces payer!=authorizer, duplicate nullifier lock, and epoch quota", () => {
  const relay = new DustSponsorRelay({
    sponsorship_enabled: true,
    mode: "night_backed_dust_relay",
    max_proofs_per_nullifier_per_claim: 1,
    max_sponsored_tx_per_epoch: 2,
    epoch_duration_seconds: 86400,
    payer_is_not_authorizer: true,
  });

  const n1 = "a".repeat(64);
  const n2 = "b".repeat(64);
  const n3 = "c".repeat(64);

  // Reject missing citizen authorization
  assert.deepEqual(
    relay.evaluateAndSponsor({
      claimOrRuleId: "claim-1",
      nullifierHash: n1,
      unboundProofPayloadHex: "deadbeef",
      citizenAuthorized: false,
      epochIndex: 10,
    }),
    { accepted: false, reason: "missing_citizen_authorization" },
  );

  // Accept first valid citizen proof
  const first = relay.evaluateAndSponsor({
    claimOrRuleId: "claim-1",
    nullifierHash: n1,
    unboundProofPayloadHex: "deadbeef",
    citizenAuthorized: true,
    epochIndex: 10,
  });
  assert.equal(first.accepted, true);
  if (first.accepted) {
    assert.equal(first.payerRole, "dust_sponsor_only");
    assert.equal(first.authorizerRole, "citizen_zk_proof");
    assert.equal(first.remainingEpochQuota, 1);
  }

  // Reject replay of same nullifier for same claim
  assert.deepEqual(
    relay.evaluateAndSponsor({
      claimOrRuleId: "claim-1",
      nullifierHash: n1,
      unboundProofPayloadHex: "deadbeef",
      citizenAuthorized: true,
      epochIndex: 10,
    }),
    { accepted: false, reason: "duplicate_nullifier" },
  );

  // Accept 2nd distinct nullifier in epoch 10, then reject 3rd due to epoch quota
  const second = relay.evaluateAndSponsor({
    claimOrRuleId: "claim-1",
    nullifierHash: n2,
    unboundProofPayloadHex: "cafebabe",
    citizenAuthorized: true,
    epochIndex: 10,
  });
  assert.equal(second.accepted, true);

  assert.deepEqual(
    relay.evaluateAndSponsor({
      claimOrRuleId: "claim-1",
      nullifierHash: n3,
      unboundProofPayloadHex: "01020304",
      citizenAuthorized: true,
      epochIndex: 10,
    }),
    { accepted: false, reason: "epoch_quota_exceeded" },
  );
});

test("MidnightIndexerClient parses GraphQL attestations and deduplicates nullifiers offline", async () => {
  const hash1 = "1".repeat(64);
  const hash2 = "2".repeat(64);
  const mockFetch = (async () =>
    new Response(
      JSON.stringify({
        data: {
          contractAction: {
            attestations: [
              {
                attestation_id: "zk-live-01",
                proof_class: "citizen_bridging_vote",
                network: "preprod",
                contract_id: "midnight:preprod:biruni-v1",
                tx_ref: "0xabc123",
                nullifier_hash: hash1,
                verified_rule_id: "rule:bridging:claim-1",
                circuit_name: "submit_bridging_vote",
                public_commitment_sha256: hash2,
                attested_at_utc: "2026-12-15T21:00:00.000Z",
                entity_id: "DEU",
                threshold_claim: null,
                note: "Verified on-chain vote",
              },
              {
                attestation_id: "zk-live-02-dup",
                proof_class: "citizen_bridging_vote",
                network: "preprod",
                contract_id: "midnight:preprod:biruni-v1",
                tx_ref: "0xabc124",
                nullifier_hash: hash1,
                verified_rule_id: "rule:bridging:claim-1",
                circuit_name: "submit_bridging_vote",
                public_commitment_sha256: hash2,
                attested_at_utc: "2026-12-15T21:00:00.000Z",
                entity_id: "DEU",
                threshold_claim: null,
                note: "Duplicate nullifier from misbehaving indexer",
              },
            ],
          },
        },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    )) as unknown as typeof fetch;

  const client = new MidnightIndexerClient({
    endpointUrl: "https://indexer.example.invalid/api/v1/graphql",
    network: "preprod",
    contractId: "midnight:preprod:biruni-v1",
    fetchFn: mockFetch,
  });

  const res = await client.fetchAttestations();
  assert.equal(res.reachable, true);
  assert.equal(res.attestations.length, 1);
  assert.equal(res.attestations[0]?.verification_mode, "onchain_indexer");
  assert.equal(res.duplicateNullifiersRejected, 1);
});
