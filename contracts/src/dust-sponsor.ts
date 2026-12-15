import { DustSponsorPolicySchema, type DustSponsorPolicy } from "@biruni/schema";

export interface SponsoredProofRequest {
  claimOrRuleId: string;
  nullifierHash: string;
  /** Unbound citizen-authorized proof envelope (sponsor never sees private witnesses). */
  unboundProofPayloadHex: string;
  /** Caller-declared authorization separation flag (must stay true). */
  citizenAuthorized: boolean;
  /** Epoch index derived from wall-clock / block height. */
  epochIndex: number;
}

export type SponsorshipDecision =
  | {
      accepted: true;
      sponsoredTxRef: string;
      payerRole: "dust_sponsor_only";
      authorizerRole: "citizen_zk_proof";
      remainingEpochQuota: number;
    }
  | {
      accepted: false;
      reason:
        | "sponsorship_disabled"
        | "missing_citizen_authorization"
        | "duplicate_nullifier"
        | "epoch_quota_exceeded"
        | "invalid_nullifier_format";
    };

const HEX64_RE = /^[a-f0-9]{64}$/;

/**
 * Gasless DUST Sponsor Relay guard (`docs/product-and-economics.md` §4).
 *
 * Enforces the Midnight sponsorship invariant:
 *   - Who pays (`NIGHT`-backed `DUST` capacity) !== who authorizes (citizen ZK proof).
 *   - At most 1 sponsored proof per `(claimOrRuleId, nullifierHash)`.
 *   - Bounded per-epoch quota so spam cannot drain renewable DUST capacity.
 */
export class DustSponsorRelay {
  readonly policy: DustSponsorPolicy;
  private readonly spentNullifiers = new Set<string>();
  private readonly epochCounts = new Map<number, number>();
  private sequence = 0;

  constructor(policy: DustSponsorPolicy) {
    this.policy = DustSponsorPolicySchema.parse(policy);
  }

  evaluateAndSponsor(request: SponsoredProofRequest): SponsorshipDecision {
    if (!this.policy.sponsorship_enabled) {
      return { accepted: false, reason: "sponsorship_disabled" };
    }
    if (!request.citizenAuthorized) {
      return { accepted: false, reason: "missing_citizen_authorization" };
    }
    if (!HEX64_RE.test(request.nullifierHash)) {
      return { accepted: false, reason: "invalid_nullifier_format" };
    }

    const nullifierKey = `${request.claimOrRuleId}::${request.nullifierHash}`;
    if (this.spentNullifiers.has(nullifierKey)) {
      return { accepted: false, reason: "duplicate_nullifier" };
    }

    const usedInEpoch = this.epochCounts.get(request.epochIndex) ?? 0;
    if (usedInEpoch >= this.policy.max_sponsored_tx_per_epoch) {
      return { accepted: false, reason: "epoch_quota_exceeded" };
    }

    this.spentNullifiers.add(nullifierKey);
    const nextCount = usedInEpoch + 1;
    this.epochCounts.set(request.epochIndex, nextCount);
    this.sequence += 1;

    return {
      accepted: true,
      sponsoredTxRef: `dust-sponsor-ep${request.epochIndex}-${String(this.sequence).padStart(6, "0")}`,
      payerRole: "dust_sponsor_only",
      authorizerRole: "citizen_zk_proof",
      remainingEpochQuota: this.policy.max_sponsored_tx_per_epoch - nextCount,
    };
  }

  getEpochUsage(epochIndex: number): number {
    return this.epochCounts.get(epochIndex) ?? 0;
  }
}
