# Security & Verification Policy

## Reporting a Vulnerability
If you discover a security issue, cryptographic verification bypass, XSS vector, or data-integrity flaw in Biruni:

1. **Do not open a public GitHub issue** for exploitable vulnerabilities.
2. Report privately via **GitHub Security Advisories** ("Security" → "Report a vulnerability" on this repository).
3. Include reproduction steps, affected file paths, and expected vs. observed behavior.

We aim to acknowledge reports within **72 hours** and publish transparent fix notes once verified.

## Cryptographic & Integrity Guarantees
- **Trust Tier 1 (`AnchoredSnapshot`):** Every browser session verifies SHA-256 digests of `world_data.json` and `countries.geojson` against `data/manifest.json` using the Web Crypto API.
- **Trust Tier 2 (`SignedMultiSource`):** Signatures (`Ed25519` / `ECDSA P-256`) are verified client-side against public keys in `data/attesters.json`. Revoked keys, manifest mismatches, and `reference_test` fixtures are never promoted to production Tier 2 status.
- **Trust Tier 3 (`ZkAttested`):** Offline `reference_simulation` bundles are explicitly tagged and never displayed as live on-chain proofs until verified against a configured Midnight indexer (`onchain_indexer`).

## Secret Hygiene
- This repository contains **zero private keys, API secrets, or wallet seeds**.
- Tracked `.env*` files (except `.env.example`) are blocked automatically by `.agents/checks/arch_guard.mjs` in CI.
- Production signing keys (Tier 2) and Midnight `NIGHT` reserves (Phase 3) must remain strictly in hardware/cold custody or protected CI secret stores—never in Git history.
