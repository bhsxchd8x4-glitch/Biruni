import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  COMPACT_LANGUAGE_VERSION,
  COMPACT_TOOLCHAIN_VERSION,
  DustSponsorRelay,
  MIDNIGHT_INDEXER_V4_CONTRACT_ACTION_GRAPHQL,
  MIDNIGHT_JS_TARGET_VERSION,
  MIDNIGHT_LEDGER_TARGET,
  MidnightIndexerClient,
  createBridgingVoteLedgerDecoder,
  deriveLocalNullifier,
  resolveMidnightPreprodConfig,
  sanitizePublicIndexerUrl,
  simulateBridgingVoteProof,
  simulateThresholdLteProof,
  syncOnchainZkBundle,
} from "../src/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const contractsRoot = resolve(here, "..", "..");

test("Compact contracts declare Ledger 9 / 0.29.0 pragma, witnesses, disclose(), and nullifier guards", () => {
  const bridgingSrc = readFileSync(
    resolve(contractsRoot, "src/compact/bridging_vote.compact"),
    "utf8",
  );
  const thresholdSrc = readFileSync(
    resolve(contractsRoot, "src/compact/threshold_attestation.compact"),
    "utf8",
  );

  assert.equal(MIDNIGHT_LEDGER_TARGET, 9);
  assert.equal(COMPACT_TOOLCHAIN_VERSION, "0.37.0");
  assert.equal(COMPACT_LANGUAGE_VERSION, "0.29.0");
  assert.equal(MIDNIGHT_JS_TARGET_VERSION, "6.0.0");

  assert.match(bridgingSrc, /pragma language_version >= 0\.29\.0;/);
  assert.match(bridgingSrc, /import CompactStandardLibrary;/);
  assert.match(bridgingSrc, /witness local_voter_secret\(\): Bytes<32>;/);
  assert.match(bridgingSrc, /spentNullifiers\.member\(/);
  assert.match(bridgingSrc, /disclose\(/);

  assert.match(thresholdSrc, /pragma language_version >= 0\.29\.0;/);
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
  assert.equal(res.apiMode, "biruni_attestation_gateway");
  assert.equal(res.attestations.length, 1);
  assert.equal(res.attestations[0]?.verification_mode, "onchain_indexer");
  assert.equal(res.duplicateNullifiersRejected, 1);
});

test("MidnightIndexerClient queries Ledger 9 Indexer v4 contractAction state and validates address binding", async () => {
  const contractAddr = "0200a1b2c3d4e5f60708090a0b0c0d0e0f101112131415161718191a1b1c1d1e";
  const hash1 = "a".repeat(64);
  const hash2 = "b".repeat(64);
  let capturedBody = "";

  const mockFetch = (async (_url: string, init?: RequestInit) => {
    capturedBody = String(init?.body ?? "");
    return new Response(
      JSON.stringify({
        data: {
          contractAction: {
            address: contractAddr,
            state: "deadbeef01020304",
            transaction: { hash: "0xledger9txhash" },
            unshieldedBalances: [{ tokenType: "NIGHT", amount: "1000000" }],
          },
        },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as unknown as typeof fetch;

  const client = new MidnightIndexerClient({
    endpointUrl: "https://indexer.preprod.example.invalid/api/v4/graphql",
    network: "preprod",
    contractId: contractAddr,
    apiMode: "ledger9_indexer_v4",
    stateDecoder: (rawStateHex, ctx) => {
      assert.equal(rawStateHex, "deadbeef01020304");
      assert.equal(ctx.txHash, "0xledger9txhash");
      return [
        {
          attestation_id: "zk-l9-01",
          proof_class: "snapshot_anchor",
          network: "preprod",
          contract_id: ctx.address,
          tx_ref: ctx.txHash ?? "unknown",
          nullifier_hash: hash1,
          verified_rule_id: "rule:snapshot:manifest-root-v1",
          circuit_name: "anchor_snapshot_root",
          public_commitment_sha256: hash2,
          attested_at_utc: "2026-12-27T18:00:00.000Z",
          entity_id: null,
          threshold_claim: null,
          note: "Decoded from Ledger 9 Indexer v4 contract state",
        },
      ];
    },
    fetchFn: mockFetch,
  });

  const res = await client.fetchAttestations();
  assert.ok(capturedBody.includes("BiruniLedger9ContractAction"));
  assert.ok(MIDNIGHT_INDEXER_V4_CONTRACT_ACTION_GRAPHQL.includes("unshieldedBalances"));
  assert.equal(res.reachable, true);
  assert.equal(res.apiMode, "ledger9_indexer_v4");
  assert.equal(res.ledgerStateHex, "deadbeef01020304");
  assert.equal(res.latestTxHash, "0xledger9txhash");
  assert.deepEqual(res.unshieldedBalances, [{ tokenType: "NIGHT", amount: "1000000" }]);
  assert.equal(res.attestations.length, 1);
  assert.equal(res.attestations[0]?.verification_mode, "onchain_indexer");

  // Reject mismatched contract address from untrusted indexer response
  const mismatchClient = new MidnightIndexerClient({
    endpointUrl: "https://indexer.preprod.example.invalid/api/v4/graphql",
    network: "preprod",
    contractId: "0200ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff",
    apiMode: "ledger9_indexer_v4",
    fetchFn: mockFetch,
  });
  const mismatchRes = await mismatchClient.fetchAttestations();
  assert.equal(mismatchRes.reachable, false);
  assert.match(mismatchRes.error ?? "", /missing or mismatched contract address/i);

  // Fail closed when indexer omits address field completely
  const missingAddrFetch = (async () =>
    new Response(
      JSON.stringify({
        data: {
          contractAction: {
            state: "deadbeef01020304",
            transaction: { hash: "0xledger9txhash" },
            unshieldedBalances: [],
          },
        },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    )) as unknown as typeof fetch;

  const missingAddrClient = new MidnightIndexerClient({
    endpointUrl: "https://indexer.preprod.example.invalid/api/v4/graphql",
    network: "preprod",
    contractId: contractAddr,
    apiMode: "ledger9_indexer_v4",
    fetchFn: missingAddrFetch,
  });
  const missingAddrRes = await missingAddrClient.fetchAttestations();
  assert.equal(missingAddrRes.reachable, false);
  assert.match(missingAddrRes.error ?? "", /missing or mismatched contract address/i);
});

test("resolveMidnightPreprodConfig supports dust.pub & Demeter and rejects decommissioned Blockfrost/legacy hosts", () => {
  // dust.pub with Bearer token
  const dust = resolveMidnightPreprodConfig({
    MIDNIGHT_INDEXER_HTTP_URL: "https://preprod.dust.pub/api/v4/graphql",
    MIDNIGHT_NODE_RPC_URL: "https://rpc.preprod.dust.pub",
    MIDNIGHT_INDEXER_API_KEY: "test-token-123",
    MIDNIGHT_BRIDGING_CONTRACT_ADDRESS:
      "0200a1b2c3d4e5f60708090a0b0c0d0e0f101112131415161718191a1b1c1d1e",
  });
  assert.equal(dust.ok, true);
  if (dust.ok) {
    assert.equal(dust.config.provider, "dust_pub");
    assert.equal(dust.config.network, "preprod");
    assert.equal(dust.config.indexerWsUrl, "wss://preprod.dust.pub/api/v4/graphql/ws");
    assert.equal(dust.config.headers.Authorization, "Bearer test-token-123");
  }

  // Demeter with custom dmtr-api-key header
  const demeter = resolveMidnightPreprodConfig({
    MIDNIGHT_INDEXER_HTTP_URL: "https://midnight-preprod.demeter.run/api/v4/graphql",
    MIDNIGHT_INDEXER_AUTH_HEADER: "dmtr-api-key",
    MIDNIGHT_INDEXER_API_KEY: "dmtr_midnight_preprod_test",
  });
  assert.equal(demeter.ok, true);
  if (demeter.ok) {
    assert.equal(demeter.config.provider, "demeter");
    assert.equal(demeter.config.headers["dmtr-api-key"], "dmtr_midnight_preprod_test");
  }

  // Rejects decommissioned Blockfrost and legacy Midnight-hosted endpoints
  const blockfrost = resolveMidnightPreprodConfig({
    MIDNIGHT_INDEXER_HTTP_URL: "https://midnight-preprod.blockfrost.io/api/v0",
  });
  assert.equal(blockfrost.ok, false);
  if (!blockfrost.ok) {
    assert.equal(blockfrost.code, "DECOMMISSIONED_PROVIDER");
  }

  const legacy = resolveMidnightPreprodConfig({
    MIDNIGHT_INDEXER_HTTP_URL: "https://indexer.preprod.midnight.network/api/v4/graphql",
  });
  assert.equal(legacy.ok, false);
  if (!legacy.ok) {
    assert.equal(legacy.code, "DECOMMISSIONED_PROVIDER");
  }

  // Sanitizer strips credentials and query parameters
  assert.equal(
    sanitizePublicIndexerUrl("https://user:secret@preprod.dust.pub/api/v4/graphql?api_key=leak#frag"),
    "https://preprod.dust.pub/api/v4/graphql",
  );
});

test("createBridgingVoteLedgerDecoder & syncOnchainZkBundle verify snapshotRoot match and fail closed on root mismatch", async () => {
  const worldSha = "5f1fd4ca51e3e6e5908df60c45a16169c809e5f4a3d931b8257f77702b1a664f";
  const geoSha = "07a5cb0d4da3074898044fc908b33b4f97c7d74910c24199cb5e5b7b2fef2590";
  const contractAddr = "0200a1b2c3d4e5f60708090a0b0c0d0e0f101112131415161718191a1b1c1d1e";

  const cfgRes = resolveMidnightPreprodConfig({
    MIDNIGHT_INDEXER_HTTP_URL: "https://preprod.dust.pub/api/v4/graphql?token=should-be-stripped",
    MIDNIGHT_BRIDGING_CONTRACT_ADDRESS: contractAddr,
  });
  assert.equal(cfgRes.ok, true);
  if (!cfgRes.ok) return;

  const mockManifest = {
    schema_version: "1.0.0" as const,
    snapshot_id: "2027-01-01T18:49:50.182Z",
    pipeline_commit_sha: "0".repeat(40),
    artifacts: {
      world_data: {
        path: "data/world_data.json",
        sha256: worldSha,
        byte_size: 1000,
        entity_count: 218,
        claim_count: 3192,
      },
      countries_geojson: {
        path: "data/countries.geojson",
        sha256: geoSha,
        source: "Natural Earth",
      },
    },
    upstream_sources: [],
    anchors: [],
  };

  const existingBundle = {
    schema_version: "1.0.0" as const,
    generated_at_utc: "2027-01-01T18:49:50.182Z",
    snapshot_id: mockManifest.snapshot_id,
    world_data_sha256: worldSha,
    indexer_endpoint: null,
    sponsor_policy: {
      sponsorship_enabled: false,
      mode: "simulation_only" as const,
      max_proofs_per_nullifier_per_claim: 1 as const,
      max_sponsored_tx_per_epoch: 500,
      epoch_duration_seconds: 86400,
      payer_is_not_authorizer: true as const,
    },
    attestations: [],
  };

  const mockFetch = (async () =>
    new Response(
      JSON.stringify({
        data: {
          contractAction: {
            address: contractAddr,
            state: "aabbccdd",
            transaction: { hash: "0xpreprodtx0123456789" },
            unshieldedBalances: [],
          },
        },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    )) as unknown as typeof fetch;

  // Matching snapshotRoot -> succeeds and strips query token from saved indexer_endpoint
  const okSync = await syncOnchainZkBundle({
    config: cfgRes.config,
    manifest: mockManifest,
    existingBundle,
    decodeBridgingLedger: () => ({
      snapshotRoot: Uint8Array.from(Buffer.from(worldSha, "hex")),
      spentNullifiers: [],
      totalHelpfulVotes: 3n,
      totalDisputedVotes: 1n,
    }),
    nowUtc: "2027-01-01T19:45:00Z",
    fetchFn: mockFetch,
  });

  assert.equal(okSync.synced, true);
  assert.equal(okSync.onchainCount, 1);
  assert.equal(okSync.latestTxHash, "0xpreprodtx0123456789");
  assert.equal(
    okSync.updatedBundle.indexer_endpoint,
    "https://preprod.dust.pub/api/v4/graphql",
  );
  assert.equal(okSync.updatedBundle.attestations[0]?.verification_mode, "onchain_indexer");
  assert.equal(okSync.updatedBundle.attestations[0]?.public_commitment_sha256, worldSha);

  // Mismatched on-chain snapshotRoot -> fails closed
  const badDecoder = createBridgingVoteLedgerDecoder(
    () => ({
      snapshotRoot: "f".repeat(64),
      totalHelpfulVotes: 0n,
      totalDisputedVotes: 0n,
    }),
    {
      network: "preprod",
      expectedWorldDataSha256: worldSha,
      snapshotId: mockManifest.snapshot_id,
      attestedAtUtc: "2027-01-01T19:45:00Z",
    },
  );
  assert.deepEqual(
    badDecoder("aabbccdd", {
      address: contractAddr,
      txHash: "0xpreprodtx0123456789",
      unshieldedBalances: [],
    }),
    [],
  );
});
