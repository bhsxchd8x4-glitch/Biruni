import {
  ZkAttestationRecordSchema,
  type MidnightNetwork,
  type ZkAttestationRecord,
} from "@biruni/schema";

/** Locked Midnight Ledger 9 toolchain baseline (verified in CI against `compact 0.37.0`). */
export const MIDNIGHT_LEDGER_TARGET = 9 as const;
export const COMPACT_TOOLCHAIN_VERSION = "0.37.0" as const;
export const COMPACT_LANGUAGE_VERSION = "0.29.0" as const;
export const MIDNIGHT_JS_TARGET_VERSION = "6.0.0" as const;
export const MIDNIGHT_PROOF_SERVER_VERSION = "9.0.2" as const;

export type MidnightIndexerApiMode =
  | "ledger9_indexer_v4"
  | "biruni_attestation_gateway";

export interface ContractBalance {
  readonly tokenType: string;
  readonly amount: string;
}

export interface LedgerStateDecodeContext {
  readonly address: string;
  readonly txHash: string | null;
  readonly unshieldedBalances: readonly ContractBalance[];
}

export type CompactLedgerStateDecoder = (
  rawStateHex: string,
  context: LedgerStateDecodeContext,
) => unknown[];

export interface MidnightIndexerConfig {
  endpointUrl: string;
  network: MidnightNetwork;
  contractId: string;
  /**
   * - `"ledger9_indexer_v4"`: queries official Midnight Indexer v4 (`contractAction` raw `state` + `transaction.hash` + `unshieldedBalances`).
   * - `"biruni_attestation_gateway"`: queries a pre-decoded Biruni GraphQL relay returning structured `attestations`.
   * Defaults to `"ledger9_indexer_v4"` when `stateDecoder` is supplied, otherwise `"biruni_attestation_gateway"`.
   */
  apiMode?: MidnightIndexerApiMode;
  /** Plugs in a Midnight.js 6.0.0 / compiled Compact `ledger(rawState)` decoder without forcing native Wasm deps into offline tests. */
  stateDecoder?: CompactLedgerStateDecoder;
  /** Optional bearer/project token header for hosted providers (e.g. Demeter or private indexer). */
  headers?: Readonly<Record<string, string>>;
  fetchFn?: typeof fetch;
}

export interface IndexerQueryResult {
  reachable: boolean;
  network: MidnightNetwork;
  contractId: string;
  apiMode: MidnightIndexerApiMode;
  attestations: ZkAttestationRecord[];
  duplicateNullifiersRejected: number;
  ledgerStateHex?: string | null;
  latestTxHash?: string | null;
  unshieldedBalances?: readonly ContractBalance[];
  error?: string;
}

/**
 * Official Midnight Indexer v4 (Ledger 9) GraphQL contract action query.
 * Returns raw on-chain contract `state` (decoded via generated Compact `ledger()` bindings),
 * parent transaction hash, and unshielded balances.
 */
export const MIDNIGHT_INDEXER_V4_CONTRACT_ACTION_GRAPHQL = `
  query BiruniLedger9ContractAction($contractAddress: HexEncoded!) {
    contractAction(address: $contractAddress) {
      address
      state
      transaction {
        hash
      }
      unshieldedBalances {
        tokenType
        amount
      }
    }
  }
`.trim();

/**
 * Structured attestation gateway query (used by pre-decoded Biruni indexer relays & offline fixtures).
 */
export const MIDNIGHT_ATTESTATIONS_GRAPHQL = `
  query BiruniContractAttestations($contractId: String!) {
    contractAction(address: $contractId) {
      attestations {
        attestation_id
        proof_class
        network
        contract_id
        tx_ref
        nullifier_hash
        verified_rule_id
        circuit_name
        public_commitment_sha256
        attested_at_utc
        entity_id
        threshold_claim {
          entity_id
          indicator_id
          rule_id
          operator
          threshold_display
          passed
          private_inputs_disclosed
        }
        note
      }
    }
  }
`.trim();

/**
 * GraphQL client adapter for Midnight Indexer v4 (Ledger 9) and Biruni Attestation Gateways (`docs/architecture.md` §5.3).
 * Enforces strict Zod validation, contract address binding, and per-rule nullifier uniqueness before trusting any payload.
 */
export class MidnightIndexerClient {
  private readonly config: MidnightIndexerConfig;
  private readonly fetchImpl: typeof fetch;
  private readonly apiMode: MidnightIndexerApiMode;

  constructor(config: MidnightIndexerConfig) {
    this.config = config;
    this.fetchImpl = config.fetchFn ?? globalThis.fetch;
    this.apiMode =
      config.apiMode ??
      (config.stateDecoder ? "ledger9_indexer_v4" : "biruni_attestation_gateway");
  }

  private filterAndValidateAttestations(rawItems: unknown[]): {
    valid: ZkAttestationRecord[];
    duplicateNullifiersRejected: number;
  } {
    const seenRuleNullifiers = new Set<string>();
    const valid: ZkAttestationRecord[] = [];
    let duplicateNullifiersRejected = 0;

    for (const raw of rawItems) {
      const normalized =
        raw && typeof raw === "object"
          ? { ...(raw as Record<string, unknown>), verification_mode: "onchain_indexer" }
          : raw;
      const parsed = ZkAttestationRecordSchema.safeParse(normalized);
      if (!parsed.success) continue;
      if (parsed.data.contract_id !== this.config.contractId) continue;
      if (parsed.data.network !== this.config.network) continue;

      const key = `${parsed.data.verified_rule_id}::${parsed.data.nullifier_hash}`;
      if (seenRuleNullifiers.has(key)) {
        duplicateNullifiersRejected++;
        continue;
      }
      seenRuleNullifiers.add(key);
      valid.push(parsed.data);
    }

    return { valid, duplicateNullifiersRejected };
  }

  async fetchAttestations(): Promise<IndexerQueryResult> {
    const isLedger9V4 = this.apiMode === "ledger9_indexer_v4";
    const query = isLedger9V4
      ? MIDNIGHT_INDEXER_V4_CONTRACT_ACTION_GRAPHQL
      : MIDNIGHT_ATTESTATIONS_GRAPHQL;
    const variables = isLedger9V4
      ? { contractAddress: this.config.contractId }
      : { contractId: this.config.contractId };

    try {
      const response = await this.fetchImpl(this.config.endpointUrl, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(this.config.headers ?? {}),
        },
        body: JSON.stringify({ query, variables }),
      });

      if (!response.ok) {
        return {
          reachable: false,
          network: this.config.network,
          contractId: this.config.contractId,
          apiMode: this.apiMode,
          attestations: [],
          duplicateNullifiersRejected: 0,
          error: `Indexer HTTP ${response.status}`,
        };
      }

      const payload = (await response.json()) as {
        data?: {
          contractAction?: {
            address?: string;
            state?: string | null;
            transaction?: { hash?: string | null } | null;
            unshieldedBalances?: Array<{ tokenType?: string; amount?: string }>;
            attestations?: unknown[];
          } | null;
        };
        errors?: Array<{ message?: string }>;
      };

      if (payload.errors && payload.errors.length > 0) {
        return {
          reachable: false,
          network: this.config.network,
          contractId: this.config.contractId,
          apiMode: this.apiMode,
          attestations: [],
          duplicateNullifiersRejected: 0,
          error: payload.errors.map((e) => e.message ?? "GraphQL error").join("; "),
        };
      }

      const action = payload.data?.contractAction;

      if (isLedger9V4) {
        if (!action) {
          return {
            reachable: true,
            network: this.config.network,
            contractId: this.config.contractId,
            apiMode: this.apiMode,
            attestations: [],
            duplicateNullifiersRejected: 0,
            ledgerStateHex: null,
            latestTxHash: null,
            unshieldedBalances: [],
          };
        }

        if (action.address !== this.config.contractId) {
          return {
            reachable: false,
            network: this.config.network,
            contractId: this.config.contractId,
            apiMode: this.apiMode,
            attestations: [],
            duplicateNullifiersRejected: 0,
            error: `Indexer returned missing or mismatched contract address (${String(action.address)})`,
          };
        }

        const ledgerStateHex = typeof action.state === "string" ? action.state : null;
        const latestTxHash =
          typeof action.transaction?.hash === "string" ? action.transaction.hash : null;
        const unshieldedBalances: ContractBalance[] = Array.isArray(action.unshieldedBalances)
          ? action.unshieldedBalances
              .filter(
                (b): b is { tokenType: string; amount: string } =>
                  typeof b?.tokenType === "string" && typeof b?.amount === "string",
              )
              .map((b) => ({ tokenType: b.tokenType, amount: b.amount }))
          : [];

        const rawItems =
          ledgerStateHex && this.config.stateDecoder
            ? this.config.stateDecoder(ledgerStateHex, {
                address: action.address,
                txHash: latestTxHash,
                unshieldedBalances,
              })
            : [];

        const { valid, duplicateNullifiersRejected } =
          this.filterAndValidateAttestations(rawItems);

        return {
          reachable: true,
          network: this.config.network,
          contractId: this.config.contractId,
          apiMode: this.apiMode,
          attestations: valid,
          duplicateNullifiersRejected,
          ledgerStateHex,
          latestTxHash,
          unshieldedBalances,
        };
      }

      const rawItems = action?.attestations ?? [];
      const { valid, duplicateNullifiersRejected } =
        this.filterAndValidateAttestations(rawItems);

      return {
        reachable: true,
        network: this.config.network,
        contractId: this.config.contractId,
        apiMode: this.apiMode,
        attestations: valid,
        duplicateNullifiersRejected,
      };
    } catch (err) {
      return {
        reachable: false,
        network: this.config.network,
        contractId: this.config.contractId,
        apiMode: this.apiMode,
        attestations: [],
        duplicateNullifiersRejected: 0,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}
