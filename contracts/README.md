# Biruni Midnight Contracts & Adapters (`@biruni/contracts`)

Phase 3 Midnight Compact smart contracts, GraphQL indexer client, gasless DUST sponsor relay guard, and zero-dependency offline simulation prover.

## Contents

- `src/compact/bridging_vote.compact` — Privacy-preserving citizen bridging vote contract (`submit_bridging_vote`, per-claim `persistentHash` nullifier, duplicate-vote rejection in public `ledger`).
- `src/compact/threshold_attestation.compact` — Selective-disclosure compliance threshold contract (`prove_threshold_lte`, private metric remains strictly in off-chain `witness`).
- `src/dust-sponsor.ts` — Gasless `DUST` sponsor relay guard (`payer !== authorizer`, 1 proof per nullifier per claim, per-epoch anti-drain quota).
- `src/indexer-client.ts` — Typed GraphQL adapter (`MidnightIndexerClient`) for connecting a live Midnight Standalone or Cluster Indexer.
- `src/simulation-prover.ts` — Offline reference simulation prover for CI, local development, and static PWA previews.

## Compiling & Deploying to Midnight Preview / Preprod

1. Install the official Midnight Compact compiler (`compactc`) and start a local Midnight Proof Server.
2. Compile both contracts:
   ```bash
   compactc src/compact/bridging_vote.compact dist/managed/bridging_vote
   compactc src/compact/threshold_attestation.compact dist/managed/threshold_attestation
   ```
3. **Never test directly with Mainnet `NIGHT`:** Deploy first to **Midnight Preview / Preprod** using testnet `tNIGHT`/`tDUST` via `@midnight-ntwrk/midnight-js-contracts`.
4. Point `data/zk_attestations.json` (`indexer_endpoint`) or the runtime indexer config to your Standalone Midnight Indexer GraphQL endpoint.
5. Keep production `NIGHT` in cold/hardware custody; delegate only bounded `DUST` capacity to the sponsor relay wallet.
