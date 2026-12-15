# Phase 2 Specification — Policy Tracking, Media Transparency & Signed Multi-Source Feeds

> **Parent Plan:** [docs/mvp-roadmap.md](mvp-roadmap.md) (Phase 2). Keep both documents synchronized before closing any Phase 2 milestone.

## 1. Phase 2 Goals & Non-Negotiable Constraints
Phase 2 extends Biruni beyond v1 country indicators while keeping the formally verified v1 core (`core/`, `data/world_data.json`, `data/manifest.json`) **100% backward-compatible**:
1. **Zero Breaking Changes to v1:** Existing `world_data.json`, `countries.geojson`, and `manifest.json` retain schema `1.0.0` so all `moon prove` proofs (`OBL-01`–`OBL-06`) stay green without churn.
2. **Canonical Sidecar Artifacts (`data/`):** Phase 2 introduces strictly typed, Zod-validated JSON sidecars under `data/`, served via `biruniDataPlugin()` and cached network-first by `sw.js`.
3. **No Secrets in Git:** Only public keys (`spki` base64 + SHA-256 fingerprint) live in `data/attesters.json`. Private signing keys are injected exclusively via ephemeral runtime environment variables (e.g., GitHub Actions Secrets) or generated in memory during offline tests.
4. **Honest Glass-Box Separation:**
   - **Trust Tier 2 (`SignedMultiSource`)** is only granted in the UI when a signature cryptographically verifies via Web Crypto (`Ed25519` / `ECDSA P-256`) against an `active`, non-test attester in `data/attesters.json`.
   - **Policy Tracking** strictly separates verifiable milestone status (`Declared | Legislated | InProgress | MetricMet | MetricMissed`) from linked pro/contra causal citations — causal claims are never scored.
   - **Media Transparency** reports measurable structural attributes (RSF sub-indices, primary-source policy, correction policy, ownership disclosure) without subjective popularity voting (bridging consensus belongs to Phase 3 + Midnight).

---

## 2. Canonical Sidecar Artifacts & Contracts

| Milestone | Sidecar File | Schema Module (`@biruni/schema`) | Producer (`pipeline/`) | Consumer (`web/`) |
| :--- | :--- | :--- | :--- | :--- |
| **M2.1** | `data/attesters.json` & `data/attestations.json` | `packages/schema/src/attestation.ts` | `sign:attestations` + `verify:attestations` | `VerifierPort` (Web Crypto Ed25519 / ECDSA P-256) + Trust & Attester Modal |
| **M2.2** | `data/policy_context.json` | `packages/schema/src/policy.ts` | Fixture-first Wikidata SPARQL + curated milestone compiler | Country Drawer `Policy & Context` tab |
| **M2.3** | `data/media_context.json` | `packages/schema/src/media.ts` | Fixture-first Data360 RSF 5 sub-indices + `MediaOutlet` registry | Country Drawer `Media & Press` tab |

---

## 3. Milestone 2.1 — Trust Tier 2 (`SignedMultiSource`), Attester Registry & Correction Log

### Canonical Signing Payload (`biruni-attestation-v1`)
Defined once in `packages/schema/src/attestation.ts` (`buildCanonicalAttestationMessage`) so Node `node:crypto` and browser `crypto.subtle` verify byte-identical UTF-8 bytes without JSON key-order ambiguity:

```text
biruni-attestation-v1
snapshot_id:<manifest.snapshot_id>
schema_version:<manifest.schema_version>
world_data_sha256:<manifest.artifacts.world_data.sha256>
countries_geojson_sha256:<manifest.artifacts.countries_geojson.sha256>
attester_id:<attester_id>
scope:<scope>
signed_at_utc:<signed_at_utc>
```

### Work Packages (`M2.1`)
- **WP-2.1a — Shared Attester, Correction Log & Attestation Schemas (`packages/schema/`):**
  - `AttesterRegistrySchema` (`attesters.json`): `attester_id`, `name`, `organization`, `role`, `key_class` (`ci_pipeline | accredited_auditor | community_mirror | reference_test`), `status` (`active | rotated | revoked`), `algorithm` (`ed25519 | ecdsa-p256`), `public_key_spki_b64`, `key_fingerprint_sha256`, `accuracy_stats`, `corrections` (public accuracy & correction ledger).
  - `AttestationBundleSchema` (`attestations.json`): `schema_version`, `snapshot_id`, `world_data_sha256`, `countries_geojson_sha256`, `attestations: ManifestAttestation[]`.
  - `buildCanonicalAttestationMessage()` shared helper + unit tests.
- **WP-2.1b — Deterministic Signing, Verification & Registry Artifacts (`pipeline/`, `data/`):**
  - Pure crypto module (`pipeline/src/attestations.ts`) using `node:crypto` for `ed25519` and `ecdsa-p256` signing, SPKI public-key fingerprint derivation, and offline verification (including Web Crypto `crypto.subtle` interoperability test).
  - Seed canonical `data/attesters.json` (public registry structure + initial Biruni CI & Governance policy entries, zero private keys) and `data/attestations.json` (valid empty/signed bundle bound to current `data/manifest.json`).
  - CLI commands `verify:attestations` (offline) and `sign:attestations` (reads key strictly from runtime env `BIRUNI_ATTESTER_PRIVATE_KEY_PEM`).
- **WP-2.1c — Browser `VerifierPort` & Trust / Attester Ledger UI (`web/`):**
  - Implement `VerifierPort` (`web/src/lib/core/verifier-port.ts`) combining Tier 1 (`GitManifestVerifier` SHA-256), Tier 2 (`SignedMultiSourceVerifier` Web Crypto Ed25519 / ECDSA P-256), and a typed Phase 3 extension hook (`ZkAttested` / Midnight).
  - Serve `attesters.json` & `attestations.json` through `biruniDataPlugin()` and `sw.js` (`biruni-pwa-v4`).
  - Upgrade TopBar verification pill and `AttributionModal` to display verified Tier 1/Tier 2 status, individual cryptographic signature checks, the public Attester Registry, and the Accuracy & Correction Ledger.

---

## 4. Milestone 2.2 — Structured Political Context & Milestone Policy Tracker
- **WP-2.2a — Policy & Context Schema (`packages/schema/src/policy.ts`):**
  - `PoliticalContext` per ISO-3 country (head of state, head of government, government form, international memberships, election cycle, Wikidata QID & revision timestamp).
  - `PolicyGoal` (`EntityKind::Event`) with `status: Declared | Legislated | InProgress | MetricMet | MetricMissed`, linked metric ID/target, and strictly separated `supporting_evidence` / `critical_evidence` primary-source citations.
- **WP-2.2b — Fixture-First Wikidata SPARQL & Policy Builder (`pipeline/`, `data/policy_context.json`):**
  - Offline-testable Wikidata SPARQL fetcher + fixture cache + deterministic `data/policy_context.json`.
- **WP-2.2c — Country Drawer `Policy & Context` Tab (`web/`):**
  - Clean tabbed section in `CountryDrawer.svelte` displaying verified political metadata and non-scored milestone tracker with side-by-side pro/contra citations.

---

## 5. Milestone 2.3 — Media Transparency & RSF 5-Context Depth
- **WP-2.3a — Media Context & `MediaOutlet` Transparency Schema (`packages/schema/src/media.ts`):**
  - 5 RSF sub-indices per country (`political`, `economic`, `legislative`, `social`, `safety`) + `MediaOutlet` structural transparency checklist (primary-source linking, public corrections policy, ownership/funding disclosure, editorial charter).
- **WP-2.3b — Fixture-First RSF Sub-Index Fetcher & Media Registry Builder (`pipeline/`, `data/media_context.json`):**
  - Pull Data360 `RWB_PFI_PLC`, `RWB_PFI_ECC`, `RWB_PFI_LGC`, `RWB_PFI_SLC`, `RWB_PFI_SFTY` (`UNIT_MEASURE === "SCORE"` strictly!) into local fixtures and emit `data/media_context.json`.
- **WP-2.3c — Country Drawer `Media & Press` Tab (`web/`):**
  - Render RSF 5-context breakdown bars + inspectable `MediaOutlet` structural transparency cards.

---

## 6. Milestone 2.4 — Phase 2 Integration, Automated Pipeline & Live Hardening
- Extend `.github/workflows/update-data.yml` and `.github/workflows/ci.yml` to verify all Phase 2 sidecars (`attesters.json`, `attestations.json`, `policy_context.json`, `media_context.json`) and optionally sign snapshots in CI when `BIRUNI_ATTESTER_PRIVATE_KEY_PEM` is configured.
- Run full `@verifier` review, update `HANDOFF.md`, and verify live GitHub Pages deployment in browser.
