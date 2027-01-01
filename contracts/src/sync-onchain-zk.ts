import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ManifestSchema,
  ZkAttestationBundleSchema,
  type Manifest,
  type ZkAttestationBundle,
  type ZkAttestationRecord,
} from "@biruni/schema";
import { MidnightIndexerClient } from "./indexer-client.js";
import {
  createBridgingVoteLedgerDecoder,
  type CompactRawLedgerFn,
  type DecodedBridgingVoteLedger,
} from "./ledger9-decoder.js";
import {
  resolveMidnightPreprodConfig,
  sanitizePublicIndexerUrl,
  type MidnightPreprodConfig,
} from "./preprod-config.js";

export interface SyncOnchainZkOptions {
  readonly config: MidnightPreprodConfig;
  readonly manifest: Manifest;
  readonly existingBundle: ZkAttestationBundle;
  readonly decodeBridgingLedger: CompactRawLedgerFn<DecodedBridgingVoteLedger>;
  readonly nowUtc?: string;
  readonly fetchFn?: typeof fetch;
}

export interface SyncOnchainZkResult {
  readonly synced: boolean;
  readonly updatedBundle: ZkAttestationBundle;
  readonly onchainCount: number;
  readonly latestTxHash: string | null;
  readonly reason: string;
}

/**
 * Queries the configured Ledger 9 Indexer v4 (`dust.pub`, `Demeter`, or self-hosted) for the
 * deployed `bridging_vote.compact` contract, decodes its on-chain `snapshotRoot`, and merges
 * verified `onchain_indexer` attestations into `ZkAttestationBundle` while failing closed if
 * the indexer is unreachable or the on-chain root does not match `manifest.artifacts.world_data.sha256`.
 */
export async function syncOnchainZkBundle(
  options: SyncOnchainZkOptions,
): Promise<SyncOnchainZkResult> {
  const contractAddress = options.config.bridgingContractAddress;
  if (!contractAddress) {
    return {
      synced: false,
      updatedBundle: options.existingBundle,
      onchainCount: 0,
      latestTxHash: null,
      reason: "MIDNIGHT_BRIDGING_CONTRACT_ADDRESS is not configured.",
    };
  }

  const nowUtc = options.nowUtc ?? new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const decoder = createBridgingVoteLedgerDecoder(options.decodeBridgingLedger, {
    network: options.config.network,
    expectedWorldDataSha256: options.manifest.artifacts.world_data.sha256,
    snapshotId: options.manifest.snapshot_id,
    attestedAtUtc: nowUtc,
  });

  const client = new MidnightIndexerClient({
    endpointUrl: options.config.indexerHttpUrl,
    network: options.config.network,
    contractId: contractAddress,
    apiMode: "ledger9_indexer_v4",
    headers: options.config.headers,
    stateDecoder: decoder,
    fetchFn: options.fetchFn,
  });

  const query = await client.fetchAttestations();
  if (!query.reachable) {
    return {
      synced: false,
      updatedBundle: options.existingBundle,
      onchainCount: 0,
      latestTxHash: null,
      reason: `Indexer v4 unreachable or rejected response: ${query.error ?? "unknown error"}`,
    };
  }

  if (query.attestations.length === 0) {
    return {
      synced: false,
      updatedBundle: options.existingBundle,
      onchainCount: 0,
      latestTxHash: query.latestTxHash ?? null,
      reason:
        "No matching on-chain snapshotRoot attestation decoded for the current manifest world_data_sha256.",
    };
  }

  // Keep non-conflicting reference simulations (e.g. demo threshold/bridging claims) alongside live on-chain anchors
  const onchainRuleNullifiers = new Set(
    query.attestations.map((a) => `${a.verified_rule_id}::${a.nullifier_hash}`),
  );
  const onchainIds = new Set(query.attestations.map((a) => a.attestation_id));
  const preservedSimulations: ZkAttestationRecord[] =
    options.existingBundle.attestations.filter(
      (att) =>
        att.verification_mode === "reference_simulation" &&
        att.proof_class !== "snapshot_anchor" &&
        !onchainIds.has(att.attestation_id) &&
        !onchainRuleNullifiers.has(`${att.verified_rule_id}::${att.nullifier_hash}`),
    );

  const updatedBundle = ZkAttestationBundleSchema.parse({
    schema_version: "1.0.0",
    generated_at_utc: nowUtc,
    snapshot_id: options.manifest.snapshot_id,
    world_data_sha256: options.manifest.artifacts.world_data.sha256,
    indexer_endpoint: sanitizePublicIndexerUrl(options.config.indexerHttpUrl),
    sponsor_policy: options.existingBundle.sponsor_policy,
    attestations: [...query.attestations, ...preservedSimulations],
  });

  return {
    synced: true,
    updatedBundle,
    onchainCount: query.attestations.length,
    latestTxHash: query.latestTxHash ?? null,
    reason: `Verified ${query.attestations.length} on-chain Ledger 9 attestation(s) from ${options.config.provider}.`,
  };
}

async function loadCompiledLedgerDecoder(
  modulePath: string,
): Promise<CompactRawLedgerFn<DecodedBridgingVoteLedger>> {
  const resolved = path.resolve(modulePath);
  const mod = (await import(resolved)) as {
    ledger?: (state: unknown) => DecodedBridgingVoteLedger;
  };
  if (typeof mod.ledger !== "function") {
    throw new Error(`Compiled Compact contract module at "${resolved}" does not export ledger()`);
  }
  const ledgerFn = mod.ledger;
  return (rawStateHex: string) => ledgerFn(rawStateHex);
}

async function main(): Promise<void> {
  const syncIfConfigured = process.argv.includes("--sync-if-configured");
  const configRes = resolveMidnightPreprodConfig(process.env);
  if (!configRes.ok) {
    if (syncIfConfigured && configRes.code === "MISSING_ENDPOINT") {
      console.log(`[sync:preprod] Skipped (${configRes.message})`);
      return;
    }
    console.error(`[sync:preprod] Configuration error [${configRes.code}]: ${configRes.message}`);
    process.exit(1);
  }

  if (!configRes.config.bridgingContractAddress) {
    if (syncIfConfigured) {
      console.log(
        "[sync:preprod] Skipped (MIDNIGHT_BRIDGING_CONTRACT_ADDRESS is not set yet).",
      );
      return;
    }
    console.error("[sync:preprod] Missing MIDNIGHT_BRIDGING_CONTRACT_ADDRESS.");
    process.exit(1);
  }

  const compiledModulePath = process.env.MIDNIGHT_BRIDGING_COMPILED_JS?.trim();
  if (!compiledModulePath) {
    console.error(
      "[sync:preprod] Missing MIDNIGHT_BRIDGING_COMPILED_JS pointing to compact-compiled contract/index.cjs or index.js.",
    );
    process.exit(1);
  }

  const here = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(here, "..", "..", "..");
  const dataDir = path.join(repoRoot, "data");
  const manifest = ManifestSchema.parse(
    JSON.parse(readFileSync(path.join(dataDir, "manifest.json"), "utf8")),
  );
  const zkPath = path.join(dataDir, "zk_attestations.json");
  const existingBundle = ZkAttestationBundleSchema.parse(
    JSON.parse(readFileSync(zkPath, "utf8")),
  );

  const decodeBridgingLedger = await loadCompiledLedgerDecoder(compiledModulePath);
  const result = await syncOnchainZkBundle({
    config: configRes.config,
    manifest,
    existingBundle,
    decodeBridgingLedger,
  });

  if (!result.synced) {
    console.error(`[sync:preprod] Failed closed: ${result.reason}`);
    process.exit(1);
  }

  writeFileSync(zkPath, `${JSON.stringify(result.updatedBundle, null, 2)}\n`, "utf8");
  console.log(
    `[sync:preprod] SUCCESS: ${result.reason} (tx=${result.latestTxHash ?? "n/a"}, wrote ${zkPath})`,
  );
}

const isDirectEntry =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectEntry) {
  main().catch((err: unknown) => {
    console.error("[sync:preprod] FAILED:", err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
