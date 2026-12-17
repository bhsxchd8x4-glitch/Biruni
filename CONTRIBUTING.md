# Contributing to Biruni

Thank you for helping make public comparative data transparent, reproducible, and verifiable.

## Core Principles (Non-Negotiable)
1. **Glass-Box Transparency:** Every metric, policy goal, media audit, and bridging claim must link directly to a verifiable public HTTP(S) primary source.
2. **Zero Scoring Math in TypeScript/Svelte:** All normalization, aggregation, coverage, freshness, and trend calculations live strictly inside `core/` (MoonBit 1.0 RC1) and are guarded by `.agents/checks/arch_guard.mjs` and formal proofs (`moon prove`).
3. **No Silent Imputation:** Missing indicator values must never be replaced with `0`, medians, or global averages.
4. **Neutral Context Separation:** Government policy milestones (`data/policy_context.json`), media structural transparency (`data/media_context.json`), and bridging claims (`data/bridging_claims.json`) are strictly **non-scored** and must present balanced supporting and critical primary sources where applicable.

## Easiest Ways to Contribute

### 1. Add Verified Policy Milestones or Media Outlets
- **Policy Goals:** Edit `pipeline/data/policy_goals.json`, providing:
  - an official legislative or UNFCCC/agency `official_source_url`,
  - a neutral milestone status (`Declared | Legislated | InProgress | MetricMet | MetricMissed`), and
  - balanced `supporting` and `critical` primary-source citations.
  - Rebuild offline and verify: `pnpm --filter @biruni/pipeline build:policy-offline && pnpm --filter @biruni/pipeline test:offline`.
- **Media Outlet Transparency Audits:** Edit `pipeline/data/media_outlets.json`, documenting the 4 verifiable structural criteria (`ownership_disclosure`, `corrections_policy`, `editorial_charter`, `primary_source_linking`). Any `"verified"` criterion **must** link a direct primary `evidence_url`.
  - Rebuild offline and verify: `pnpm --filter @biruni/pipeline build:media-offline && pnpm --filter @biruni/pipeline test:offline`.

### 2. Improve Translations or Add a Language
- Locale files live under `web/src/lib/i18n/locales/` (`en`, `de`, `fr`, `es`, `ar`, `pt`, `tr`), strictly typed by `web/src/lib/i18n/types.ts`.
- Run `pnpm --filter @biruni/web check` and `pnpm --filter @biruni/web test` to ensure complete key coverage and RTL safety.

### 3. Code & Architecture Changes
- Follow **Svelte 5 Runes** (`$state`, `$derived`, `$effect`, `$props`) exclusively in `web/src/`.
- Never weaken or remove existing tests, Zod schema guards, or MoonBit proof predicates (`*_spec.mbtp`).
- Never commit `.env` files, private keys, or wallet seeds.

## Pre-PR Verification Checklist
Run the relevant workspace gates before opening a pull request:

```bash
node .agents/checks/arch_guard.mjs
pnpm --filter @biruni/schema test
pnpm --filter @biruni/pipeline test:offline
pnpm --filter @biruni/contracts test
pnpm --filter @biruni/web test
pnpm --filter @biruni/web check
pnpm --filter @biruni/web build
```

If you touched `core/`, also run:
```bash
cd core
moon check --frozen --deny-warn
moon test --frozen --deny-warn --target wasm
moon test --frozen --deny-warn --target js
moon prove --frozen --deny-warn --verbose
```

## Licensing of Contributions
By submitting a pull request, you agree that your contributions are licensed under the license governing the modified directory (`MIT` for `core/`, `packages/schema/`, `pipeline/`, `contracts/`, `docs/`; `AGPL-3.0-or-later` for `web/`), as documented in [LICENSE](LICENSE).
