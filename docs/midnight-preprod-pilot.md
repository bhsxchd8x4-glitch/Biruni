# Midnight Preprod Live Pilot Guide (Zero-VPS Setup)

This guide covers deploying and syncing Biruni's Ledger 9 Compact contracts (`bridging_vote.compact` and `threshold_attestation.compact`) on **Midnight Preprod** without renting a VPS and without installing Docker locally on Windows.

> **Important Infrastructure Note (January 2027):**
> - Legacy `indexer.preprod.midnight.network` was decommissioned on **2026-10-09** (`HTTP 410`).
> - **Blockfrost** discontinued Preprod hosting on **2026-12-30** and Mainnet on **2027-01-31**.
> - `resolveMidnightPreprodConfig()` in `contracts/src/preprod-config.ts` fails closed on both decommissioned hosts and supports active free-tier Midnight Indexer v4 / RPC providers: **[dust.pub](https://dust.pub)** and **[Demeter by TxPipe](https://demeter.run)**.

---

## Step 1: Get a Free Midnight Preprod Indexer v4 Endpoint (2 minutes)

Choose either active free-tier provider:
- **Option A — `dust.pub`:** Create a free account at <https://dust.pub>, select **Midnight Preprod**, and copy the GraphQL Indexer v4 URL, Archive Node RPC URL, and API key.
- **Option B — `Demeter` (TxPipe):** Create a free project at <https://demeter.run>, enable the **Midnight Preprod** Indexer + Archive Node port, and copy the GraphQL URL and `dmtr-api-key`.

---

## Step 2: Fund a Throwaway Preprod Testnet Wallet (2 minutes)

1. Create a fresh **Preprod testnet-only** Midnight wallet (e.g., Lace Midnight Preview/Preprod — never reuse a mainnet seed).
2. Request free test tokens (`tNIGHT`) from the Preprod Faucet (`https://faucet.preprod.midnight.network`) to your `mn_addr_preprod1...` address.
3. Register the `tNIGHT` in your wallet so it accrues `tDUST` for Preprod transaction fees.

---

## Step 3: Configure GitHub Repository Secrets & Variables (1 minute)

In GitHub (**Settings → Secrets and variables → Actions**):

**Secrets (encrypted, never committed to Git):**
- `MIDNIGHT_INDEXER_HTTP_URL` — your `dust.pub` or `Demeter` Preprod GraphQL Indexer v4 URL
- `MIDNIGHT_NODE_RPC_URL` — your Preprod Archive Node RPC URL
- `MIDNIGHT_INDEXER_API_KEY` — provider API key (if required by your provider)
- `MIDNIGHT_PREPROD_WALLET_SEED` — throwaway Preprod testnet seed (only needed when deploying/anchoring)

**Variables (non-secret public config):**
- `MIDNIGHT_PROVIDER` — `dust_pub` or `demeter`
- `MIDNIGHT_INDEXER_AUTH_HEADER` — e.g. `Authorization` (for `dust.pub`) or `dmtr-api-key` (for `Demeter`)
- `MIDNIGHT_BRIDGING_CONTRACT_ADDRESS` — deployed 64-hex `bridging_vote.compact` contract address
- `MIDNIGHT_THRESHOLD_CONTRACT_ADDRESS` — deployed 64-hex `threshold_attestation.compact` contract address

---

## Step 4: Run the Free GitHub Actions Pilot Workflow

Open **Actions → Midnight Preprod Pilot (Compile, Sync & Proof-Server) → Run workflow**:
1. **`compile_and_verify`** *(works immediately with zero secrets)*: Compiles both `.compact` contracts with `compact 0.37.0` and runs all `@biruni/contracts` tests.
2. **`smoke_proof_server`** *(works immediately with zero secrets)*: Compiles full ZK prover keys and boots `midnightntwrk/proof-server:9.0.2` ephemerally inside the free `ubuntu-latest` runner.
3. **`sync_onchain_attestations`**: Queries your live `dust.pub` / `Demeter` Preprod Indexer v4, decodes `bridging_vote.compact`'s `snapshotRoot`, verifies `snapshotRoot === manifest.artifacts.world_data.sha256` fail-closed, updates `data/zk_attestations.json` with a real `onchain_indexer` record (stripped of any credentials), and opens a PR so the static PWA displays its first live **Tier 3 (`ZkAttested`)** badge.
