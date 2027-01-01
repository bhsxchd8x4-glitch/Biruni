import { createHash } from "node:crypto";
import {
  buildCanonicalNullifierDomain,
  type MidnightNetwork,
  type ZkAttestationRecord,
} from "@biruni/schema";
import type { CompactLedgerStateDecoder, LedgerStateDecodeContext } from "./indexer-client.js";

/**
 * Decoded ledger view matching `contracts/src/compact/bridging_vote.compact`:
 *   export ledger snapshotRoot: Bytes<32>;
 *   export ledger spentNullifiers: Set<Bytes<32>>;
 *   export ledger totalHelpfulVotes: Counter;
 *   export ledger totalDisputedVotes: Counter;
 */
export interface DecodedBridgingVoteLedger {
  readonly snapshotRoot: Uint8Array | string;
  readonly spentNullifiers?:
    | Iterable<Uint8Array | string>
    | { readonly [Symbol.iterator]?: () => Iterator<Uint8Array | string>; readonly size?: () => bigint };
  readonly totalHelpfulVotes: bigint | number;
  readonly totalDisputedVotes: bigint | number;
}

/**
 * Decoded ledger view matching `contracts/src/compact/threshold_attestation.compact`:
 *   export ledger attestedRules: Map<Bytes<32>, Boolean>;
 *   export ledger attestedCommitments: Map<Bytes<32>, Bytes<32>>;
 *   export ledger usedAuditNullifiers: Set<Bytes<32>>;
 */
export interface DecodedThresholdAttestationLedger {
  readonly attestedRules: Iterable<readonly [Uint8Array | string, boolean]>;
  readonly attestedCommitments:
    | ReadonlyMap<string, Uint8Array | string>
    | { readonly lookup: (key: Uint8Array) => Uint8Array | string; readonly member?: (key: Uint8Array) => boolean };
}

export type CompactRawLedgerFn<TLedger> = (rawStateHex: string) => TLedger;

export interface BridgingLedgerDecoderOptions {
  readonly network: MidnightNetwork;
  readonly expectedWorldDataSha256: string;
  readonly snapshotId: string;
  readonly attestedAtUtc: string;
}

function toLowerHex32(value: Uint8Array | string): string | null {
  if (value instanceof Uint8Array) {
    if (value.byteLength !== 32) return null;
    return Buffer.from(value).toString("hex");
  }
  const clean = value.trim().toLowerCase().replace(/^0x/, "");
  return /^[a-f0-9]{64}$/.test(clean) ? clean : null;
}

function sha256Utf8(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function countIterable(
  collection: DecodedBridgingVoteLedger["spentNullifiers"],
): number {
  if (!collection) return 0;
  if (
    typeof collection === "object" &&
    "size" in collection &&
    typeof collection.size === "function"
  ) {
    return Number(collection.size());
  }
  let count = 0;
  if (Symbol.iterator in Object(collection)) {
    for (const _item of collection as Iterable<unknown>) {
      count += 1;
    }
  }
  return count;
}

/**
 * Wraps a compiled Compact `ledger(rawState)` binding for `bridging_vote.compact` into a
 * strict `CompactLedgerStateDecoder` plugged directly into `MidnightIndexerClient`.
 *
 * Fail-closed guarantee: emits an `onchain_indexer` `snapshot_anchor` attestation ONLY when
 * the decoded on-chain `snapshotRoot` (Bytes<32>) matches `expectedWorldDataSha256` byte-for-byte
 * and a valid `txHash` is present in the Ledger 9 Indexer v4 response.
 */
export function createBridgingVoteLedgerDecoder(
  decodeLedger: CompactRawLedgerFn<DecodedBridgingVoteLedger>,
  options: BridgingLedgerDecoderOptions,
): CompactLedgerStateDecoder {
  const expectedRoot = options.expectedWorldDataSha256.trim().toLowerCase();

  return (rawStateHex: string, ctx: LedgerStateDecodeContext): ZkAttestationRecord[] => {
    if (!ctx.txHash || !ctx.address) {
      return [];
    }

    let state: DecodedBridgingVoteLedger;
    try {
      state = decodeLedger(rawStateHex);
    } catch {
      return [];
    }

    const decodedRoot = toLowerHex32(state.snapshotRoot);
    if (!decodedRoot || decodedRoot !== expectedRoot) {
      // Fail closed: on-chain snapshotRoot does not match the current manifest world_data_sha256
      return [];
    }

    const helpful = Number(state.totalHelpfulVotes);
    const disputed = Number(state.totalDisputedVotes);
    const spentCount = countIterable(state.spentNullifiers);
    const domain = buildCanonicalNullifierDomain("snapshot_anchor", options.snapshotId);
    const nullifierHash = sha256Utf8(`${domain}::${ctx.address}::${decodedRoot}`);
    const shortRoot = decodedRoot.slice(0, 10);

    return [
      {
        attestation_id: `zk-preprod-anchor-${shortRoot}`,
        proof_class: "snapshot_anchor",
        verification_mode: "onchain_indexer",
        network: options.network,
        contract_id: ctx.address,
        tx_ref: ctx.txHash,
        nullifier_hash: nullifierHash,
        verified_rule_id: "rule:snapshot:manifest-root-v1",
        circuit_name: "anchor_snapshot_root",
        public_commitment_sha256: decodedRoot,
        attested_at_utc: options.attestedAtUtc,
        entity_id: null,
        threshold_claim: null,
        note: `Verified on-chain Ledger 9 snapshotRoot (${shortRoot}...) on Midnight ${options.network}; spentNullifiers=${spentCount}, helpful=${helpful}, disputed=${disputed}.`,
      },
    ];
  };
}
