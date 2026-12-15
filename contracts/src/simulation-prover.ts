import { createHash } from "node:crypto";
import {
  ZkAttestationRecordSchema,
  buildCanonicalNullifierDomain,
  type BridgingVoteDirection,
  type MidnightNetwork,
  type ZkAttestationRecord,
  type ZkNullifierScope,
} from "@biruni/schema";

function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

/**
 * Computes the deterministic per-claim nullifier matching the Compact contract's
 * domain separator (`biruni:midnight:nullifier:v1:<scope>:<targetId>`).
 */
export function deriveLocalNullifier(
  scope: ZkNullifierScope,
  targetId: string,
  privateSecretHex: string,
): string {
  const domain = buildCanonicalNullifierDomain(scope, targetId);
  return sha256Hex(`${domain}::${privateSecretHex}`);
}

export interface SimulatedBridgingVoteInput {
  claimId: string;
  entityId: string;
  direction: BridgingVoteDirection;
  privateVoterSecret: string;
  network?: MidnightNetwork;
  contractId?: string;
  attestedAtUtc?: string;
}

export interface SimulatedBridgingVoteOutput {
  nullifierHash: string;
  publicCommitmentSha256: string;
  /** Private secret is strictly omitted from the output payload. */
  disclosedDirection: BridgingVoteDirection;
  attestation: ZkAttestationRecord;
}

/**
 * Zero-dependency offline simulator of `bridging_vote.compact::submit_bridging_vote`.
 * Produces a schema-valid `reference_simulation` attestation without leaking private inputs.
 */
export function simulateBridgingVoteProof(
  input: SimulatedBridgingVoteInput,
): SimulatedBridgingVoteOutput {
  const network = input.network ?? "preview";
  const contractId = input.contractId ?? `midnight:${network}:biruni-bridging-vote-v1`;
  const attestedAtUtc = input.attestedAtUtc ?? new Date().toISOString();

  const nullifierHash = deriveLocalNullifier(
    "bridging_vote",
    input.claimId,
    input.privateVoterSecret,
  );
  const publicCommitmentSha256 = sha256Hex(
    `biruni:midnight:vote-commit:v1:${input.claimId}:${input.direction}:${nullifierHash}`,
  );

  const attestation = ZkAttestationRecordSchema.parse({
    attestation_id: `zk-sim-vote-${nullifierHash.slice(0, 12)}`,
    proof_class: "citizen_bridging_vote",
    verification_mode: "reference_simulation",
    network,
    contract_id: contractId,
    tx_ref: `sim-tx-${publicCommitmentSha256.slice(0, 16)}`,
    nullifier_hash: nullifierHash,
    verified_rule_id: `rule:bridging:${input.claimId}`,
    circuit_name: "submit_bridging_vote",
    public_commitment_sha256: publicCommitmentSha256,
    attested_at_utc: attestedAtUtc,
    entity_id: input.entityId,
    threshold_claim: null,
    note: `Simulated ZK bridging vote (${input.direction}) with private witness kept strictly local.`,
  });

  return {
    nullifierHash,
    publicCommitmentSha256,
    disclosedDirection: input.direction,
    attestation,
  };
}

export interface SimulatedThresholdInput {
  entityId: string;
  indicatorId: string;
  ruleId: string;
  privateMeasuredValue: number;
  publicMaxThreshold: number;
  thresholdDisplay: string;
  privateBlindingSalt: string;
  network?: MidnightNetwork;
  contractId?: string;
  attestedAtUtc?: string;
}

/**
 * Zero-dependency offline simulator of `threshold_attestation.compact::prove_threshold_lte`.
 * Proves `privateMeasuredValue <= publicMaxThreshold` while keeping the raw number private.
 */
export function simulateThresholdLteProof(
  input: SimulatedThresholdInput,
): ZkAttestationRecord {
  const network = input.network ?? "preview";
  const contractId = input.contractId ?? `midnight:${network}:biruni-threshold-attestation-v1`;
  const attestedAtUtc = input.attestedAtUtc ?? new Date().toISOString();
  const passed = input.privateMeasuredValue <= input.publicMaxThreshold;

  const nullifierHash = deriveLocalNullifier(
    "threshold_compliance",
    `${input.ruleId}:${input.entityId}`,
    input.privateBlindingSalt,
  );
  const publicCommitmentSha256 = sha256Hex(
    `biruni:midnight:threshold-commit:v1:${input.ruleId}:${input.entityId}:${passed}:${nullifierHash}`,
  );

  return ZkAttestationRecordSchema.parse({
    attestation_id: `zk-sim-thresh-${nullifierHash.slice(0, 12)}`,
    proof_class: "threshold_compliance",
    verification_mode: "reference_simulation",
    network,
    contract_id: contractId,
    tx_ref: `sim-tx-${publicCommitmentSha256.slice(0, 16)}`,
    nullifier_hash: nullifierHash,
    verified_rule_id: input.ruleId,
    circuit_name: "prove_threshold_lte",
    public_commitment_sha256: publicCommitmentSha256,
    attested_at_utc: attestedAtUtc,
    entity_id: input.entityId,
    threshold_claim: {
      entity_id: input.entityId,
      indicator_id: input.indicatorId,
      rule_id: input.ruleId,
      operator: "lte",
      threshold_display: input.thresholdDisplay,
      passed,
      private_inputs_disclosed: false,
    },
    note: `Selective-disclosure threshold proof (${input.thresholdDisplay}) evaluated locally without disclosing private measurement.`,
  });
}
