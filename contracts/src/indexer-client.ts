import {
  ZkAttestationRecordSchema,
  type MidnightNetwork,
  type ZkAttestationRecord,
} from "@biruni/schema";

export interface MidnightIndexerConfig {
  endpointUrl: string;
  network: MidnightNetwork;
  contractId: string;
  fetchFn?: typeof fetch;
}

export interface IndexerQueryResult {
  reachable: boolean;
  network: MidnightNetwork;
  contractId: string;
  attestations: ZkAttestationRecord[];
  duplicateNullifiersRejected: number;
  error?: string;
}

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
 * GraphQL client adapter for a Midnight Standalone or Cluster Indexer (`docs/architecture.md` §5.3).
 * Enforces strict Zod validation and nullifier uniqueness before trusting any indexer payload.
 */
export class MidnightIndexerClient {
  private readonly config: MidnightIndexerConfig;
  private readonly fetchImpl: typeof fetch;

  constructor(config: MidnightIndexerConfig) {
    this.config = config;
    this.fetchImpl = config.fetchFn ?? globalThis.fetch;
  }

  async fetchAttestations(): Promise<IndexerQueryResult> {
    try {
      const response = await this.fetchImpl(this.config.endpointUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          query: MIDNIGHT_ATTESTATIONS_GRAPHQL,
          variables: { contractId: this.config.contractId },
        }),
      });

      if (!response.ok) {
        return {
          reachable: false,
          network: this.config.network,
          contractId: this.config.contractId,
          attestations: [],
          duplicateNullifiersRejected: 0,
          error: `Indexer HTTP ${response.status}`,
        };
      }

      const payload = (await response.json()) as {
        data?: { contractAction?: { attestations?: unknown[] } };
        errors?: Array<{ message?: string }>;
      };

      if (payload.errors && payload.errors.length > 0) {
        return {
          reachable: false,
          network: this.config.network,
          contractId: this.config.contractId,
          attestations: [],
          duplicateNullifiersRejected: 0,
          error: payload.errors.map((e) => e.message ?? "GraphQL error").join("; "),
        };
      }

      const rawItems = payload.data?.contractAction?.attestations ?? [];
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

        const key = `${parsed.data.verified_rule_id}::${parsed.data.nullifier_hash}`;
        if (seenRuleNullifiers.has(key)) {
          duplicateNullifiersRejected++;
          continue;
        }
        seenRuleNullifiers.add(key);
        valid.push(parsed.data);
      }

      return {
        reachable: true,
        network: this.config.network,
        contractId: this.config.contractId,
        attestations: valid,
        duplicateNullifiersRejected,
      };
    } catch (err) {
      return {
        reachable: false,
        network: this.config.network,
        contractId: this.config.contractId,
        attestations: [],
        duplicateNullifiersRejected: 0,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}
