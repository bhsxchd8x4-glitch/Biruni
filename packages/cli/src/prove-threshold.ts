import { randomBytes } from "node:crypto";
import { simulateThresholdLteProof } from "@biruni/contracts";
import {
  Iso3CodeSchema,
  MidnightNetworkSchema,
  type MidnightNetwork,
  type ZkAttestationRecord,
} from "@biruni/schema";

export interface ProveThresholdOptions {
  entityId: string;
  indicatorId: string;
  ruleId: string;
  privateMeasuredValue: number;
  publicMaxThreshold: number;
  thresholdDisplay?: string;
  privateBlindingSalt?: string;
  network?: MidnightNetwork;
  contractId?: string;
  attestedAtUtc?: string;
}

export interface ThresholdProofReport {
  verification_mode: "reference_simulation";
  private_inputs_disclosed: false;
  passed: boolean;
  attestation: ZkAttestationRecord;
}

/**
 * Generates a local offline `reference_simulation` selective-disclosure threshold proof
 * (`privateMeasuredValue <= publicMaxThreshold`) via `@biruni/contracts`.
 * Strictly omits both `privateMeasuredValue` and `privateBlindingSalt` from the returned report.
 */
export function proveThreshold(options: ProveThresholdOptions): ThresholdProofReport {
  const entityId = Iso3CodeSchema.parse(options.entityId.trim().toUpperCase());
  const indicatorId = options.indicatorId.trim();
  const ruleId = options.ruleId.trim();

  if (!indicatorId) {
    throw new Error("Missing required --indicator value.");
  }
  if (!ruleId) {
    throw new Error("Missing required --rule value.");
  }
  if (!Number.isFinite(options.privateMeasuredValue)) {
    throw new Error("Invalid --value: must be a finite number.");
  }
  if (!Number.isFinite(options.publicMaxThreshold)) {
    throw new Error("Invalid --max: must be a finite number.");
  }

  const network = MidnightNetworkSchema.parse(options.network ?? "preview");
  const thresholdDisplay =
    options.thresholdDisplay?.trim() || `${indicatorId} <= ${options.publicMaxThreshold}`;
  const salt =
    options.privateBlindingSalt?.trim() || randomBytes(32).toString("hex");

  const attestation = simulateThresholdLteProof({
    entityId,
    indicatorId,
    ruleId,
    privateMeasuredValue: options.privateMeasuredValue,
    publicMaxThreshold: options.publicMaxThreshold,
    thresholdDisplay,
    privateBlindingSalt: salt,
    network,
    ...(options.contractId ? { contractId: options.contractId } : {}),
    ...(options.attestedAtUtc ? { attestedAtUtc: options.attestedAtUtc } : {}),
  });

  return {
    verification_mode: "reference_simulation",
    private_inputs_disclosed: false,
    passed: attestation.threshold_claim?.passed ?? false,
    attestation,
  };
}

export function formatProveThresholdHuman(report: ThresholdProofReport): string {
  const att = report.attestation;
  const lines: string[] = [
    `Biruni Selective-Disclosure Threshold Proof (${report.verification_mode})`,
    `Result:           ${report.passed ? "COMPLIANT (passed)" : "NON-COMPLIANT (failed)"}`,
    `Private inputs:   NOT DISCLOSED (private_inputs_disclosed=false)`,
    `Attestation ID:   ${att.attestation_id}`,
    `Entity / Rule:    ${att.entity_id ?? "n/a"} | ${att.verified_rule_id}`,
    `Threshold:        ${att.threshold_claim?.threshold_display ?? "n/a"}`,
    `Network/Contract: ${att.network} | ${att.contract_id}`,
    `Nullifier SHA256: ${att.nullifier_hash}`,
    `Commitment:       ${att.public_commitment_sha256}`,
    `Note:             Local reference_simulation only — not an on-chain Midnight settlement.`,
  ];
  return lines.join("\n");
}
