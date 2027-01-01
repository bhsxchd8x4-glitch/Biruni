import type { MidnightNetwork } from "@biruni/schema";

export type MidnightInfraProvider = "dust_pub" | "demeter" | "self_hosted" | "custom";

export interface MidnightPreprodConfig {
  readonly provider: MidnightInfraProvider;
  readonly network: MidnightNetwork;
  readonly indexerHttpUrl: string;
  readonly indexerWsUrl: string;
  readonly nodeRpcUrl: string;
  readonly proofServerUrl: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly bridgingContractAddress: string | null;
  readonly thresholdContractAddress: string | null;
}

export interface MidnightPreprodConfigError {
  readonly ok: false;
  readonly code:
    | "DECOMMISSIONED_PROVIDER"
    | "MISSING_ENDPOINT"
    | "INVALID_URL"
    | "INVALID_CONTRACT_ADDRESS";
  readonly message: string;
}

export interface MidnightPreprodConfigResult {
  readonly ok: true;
  readonly config: MidnightPreprodConfig;
}

const DECOMMISSIONED_HOST_REASONS: ReadonlyArray<{
  readonly pattern: RegExp;
  readonly reason: string;
}> = [
  {
    pattern: /(^|\.)indexer\.preprod\.midnight\.network$/i,
    reason:
      "Legacy Midnight-hosted preprod indexer was decommissioned on 2026-10-09. Configure dust.pub, Demeter (TxPipe), or a self-hosted Midnight Indexer v4 endpoint instead.",
  },
  {
    pattern: /(^|\.)blockfrost\.io$/i,
    reason:
      "Blockfrost discontinued its hosted Preprod endpoints on 2026-12-30 (and Mainnet on 2027-01-31). Configure dust.pub, Demeter (TxPipe), or a self-hosted Midnight Indexer v4 endpoint instead.",
  },
];

const HEX_CONTRACT_ADDRESS_RE = /^(?:0x)?[a-f0-9]{40,128}$/i;

function parseValidatedUrl(raw: string, label: string): { ok: true; url: URL } | MidnightPreprodConfigError {
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return {
      ok: false,
      code: "INVALID_URL",
      message: `${label} is not a valid URL: "${raw}"`,
    };
  }

  for (const rule of DECOMMISSIONED_HOST_REASONS) {
    if (rule.pattern.test(parsed.hostname)) {
      return {
        ok: false,
        code: "DECOMMISSIONED_PROVIDER",
        message: `${label} points to decommissioned host "${parsed.hostname}": ${rule.reason}`,
      };
    }
  }

  return { ok: true, url: parsed };
}

function inferProvider(hostname: string, explicit?: string): MidnightInfraProvider {
  const norm = explicit?.trim().toLowerCase();
  if (norm === "dust_pub" || norm === "dust.pub") return "dust_pub";
  if (norm === "demeter" || norm === "txpipe") return "demeter";
  if (norm === "self_hosted" || norm === "local") return "self_hosted";
  if (/(^|\.)dust\.pub$/i.test(hostname)) return "dust_pub";
  if (/(^|\.)demeter\.run$/i.test(hostname)) return "demeter";
  if (hostname === "localhost" || hostname === "127.0.0.1") return "self_hosted";
  return "custom";
}

function deriveWsUrl(httpUrl: URL): string {
  const ws = new URL(httpUrl.toString());
  ws.protocol = httpUrl.protocol === "https:" ? "wss:" : "ws:";
  if (!ws.pathname.endsWith("/ws")) {
    ws.pathname = ws.pathname.endsWith("/") ? `${ws.pathname}ws` : `${ws.pathname}/ws`;
  }
  return ws.toString();
}

function normalizeContractAddress(
  raw: string | undefined,
  label: string,
): { ok: true; value: string | null } | MidnightPreprodConfigError {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) {
    return { ok: true, value: null };
  }
  if (!HEX_CONTRACT_ADDRESS_RE.test(trimmed)) {
    return {
      ok: false,
      code: "INVALID_CONTRACT_ADDRESS",
      message: `${label} must be a 40–128 char hex Midnight contract address (received "${trimmed.slice(0, 24)}")`,
    };
  }
  return { ok: true, value: trimmed.toLowerCase() };
}

/**
 * Strips any credentials or query-string tokens before writing a public `indexer_endpoint`
 * into `data/zk_attestations.json`.
 */
export function sanitizePublicIndexerUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl);
  parsed.username = "";
  parsed.password = "";
  parsed.search = "";
  parsed.hash = "";
  return parsed.toString();
}

/**
 * Resolves a provider-agnostic Midnight Preprod configuration from environment variables.
 * Supports `dust.pub`, `Demeter` (TxPipe), and self-hosted Midnight Indexer v4 setups while
 * failing closed on decommissioned legacy/Blockfrost endpoints.
 *
 * Environment variables (never commit values to Git):
 * - `MIDNIGHT_INDEXER_HTTP_URL` (required): Indexer v4 GraphQL HTTP endpoint
 * - `MIDNIGHT_INDEXER_WS_URL` (optional): WebSocket endpoint (derived from HTTP URL if omitted)
 * - `MIDNIGHT_NODE_RPC_URL` (optional for read-only sync, required for deploy)
 * - `MIDNIGHT_PROOF_SERVER_URL` (optional, default `http://127.0.0.1:6300`)
 * - `MIDNIGHT_INDEXER_AUTH_HEADER` + `MIDNIGHT_INDEXER_API_KEY` (optional provider header, e.g. `dmtr-api-key` or `Authorization`)
 * - `MIDNIGHT_BRIDGING_CONTRACT_ADDRESS` / `MIDNIGHT_THRESHOLD_CONTRACT_ADDRESS`
 */
export function resolveMidnightPreprodConfig(
  env: Readonly<Record<string, string | undefined>>,
): MidnightPreprodConfigResult | MidnightPreprodConfigError {
  const rawIndexerHttp = env.MIDNIGHT_INDEXER_HTTP_URL?.trim();
  if (!rawIndexerHttp) {
    return {
      ok: false,
      code: "MISSING_ENDPOINT",
      message:
        "Missing MIDNIGHT_INDEXER_HTTP_URL. Configure a live Midnight Preprod Indexer v4 endpoint (e.g. dust.pub or Demeter).",
    };
  }

  const httpParsed = parseValidatedUrl(rawIndexerHttp, "MIDNIGHT_INDEXER_HTTP_URL");
  if (!httpParsed.ok) return httpParsed;
  if (httpParsed.url.protocol !== "https:" && httpParsed.url.protocol !== "http:") {
    return {
      ok: false,
      code: "INVALID_URL",
      message: `MIDNIGHT_INDEXER_HTTP_URL must use http(s) protocol (got "${httpParsed.url.protocol}")`,
    };
  }

  const rawWs = env.MIDNIGHT_INDEXER_WS_URL?.trim();
  let indexerWsUrl: string;
  if (rawWs) {
    const wsParsed = parseValidatedUrl(rawWs, "MIDNIGHT_INDEXER_WS_URL");
    if (!wsParsed.ok) return wsParsed;
    if (wsParsed.url.protocol !== "wss:" && wsParsed.url.protocol !== "ws:") {
      return {
        ok: false,
        code: "INVALID_URL",
        message: `MIDNIGHT_INDEXER_WS_URL must use ws(s) protocol (got "${wsParsed.url.protocol}")`,
      };
    }
    indexerWsUrl = wsParsed.url.toString();
  } else {
    indexerWsUrl = deriveWsUrl(httpParsed.url);
  }

  const rawRpc = env.MIDNIGHT_NODE_RPC_URL?.trim();
  let nodeRpcUrl = "";
  if (rawRpc) {
    const rpcParsed = parseValidatedUrl(rawRpc, "MIDNIGHT_NODE_RPC_URL");
    if (!rpcParsed.ok) return rpcParsed;
    nodeRpcUrl = rpcParsed.url.toString();
  }

  const rawProof = env.MIDNIGHT_PROOF_SERVER_URL?.trim() || "http://127.0.0.1:6300";
  const proofParsed = parseValidatedUrl(rawProof, "MIDNIGHT_PROOF_SERVER_URL");
  if (!proofParsed.ok) return proofParsed;

  const bridgingAddr = normalizeContractAddress(
    env.MIDNIGHT_BRIDGING_CONTRACT_ADDRESS,
    "MIDNIGHT_BRIDGING_CONTRACT_ADDRESS",
  );
  if (!bridgingAddr.ok) return bridgingAddr;

  const thresholdAddr = normalizeContractAddress(
    env.MIDNIGHT_THRESHOLD_CONTRACT_ADDRESS,
    "MIDNIGHT_THRESHOLD_CONTRACT_ADDRESS",
  );
  if (!thresholdAddr.ok) return thresholdAddr;

  const headers: Record<string, string> = {};
  const apiKey = env.MIDNIGHT_INDEXER_API_KEY?.trim();
  if (apiKey) {
    const headerName = env.MIDNIGHT_INDEXER_AUTH_HEADER?.trim() || "Authorization";
    headers[headerName] =
      headerName.toLowerCase() === "authorization" && !/^bearer\s+/i.test(apiKey)
        ? `Bearer ${apiKey}`
        : apiKey;
  }

  const rawNetwork = env.MIDNIGHT_NETWORK?.trim().toLowerCase();
  const network: MidnightNetwork =
    rawNetwork === "mainnet" || rawNetwork === "testnet" || rawNetwork === "preprod"
      ? rawNetwork
      : "preprod";

  return {
    ok: true,
    config: {
      provider: inferProvider(httpParsed.url.hostname, env.MIDNIGHT_PROVIDER),
      network,
      indexerHttpUrl: httpParsed.url.toString(),
      indexerWsUrl,
      nodeRpcUrl,
      proofServerUrl: proofParsed.url.toString(),
      headers,
      bridgingContractAddress: bridgingAddr.value,
      thresholdContractAddress: thresholdAddr.value,
    },
  };
}
