## Summary
<!-- Concise explanation of what changed and why. -->

## Verification Checklist
- [ ] **No scoring/normalization/trend math in TypeScript or Svelte** (`core/` owns all scoring logic)
- [ ] **Svelte 5 Runes only** in `web/src/` (no legacy `export let` or `$:`)
- [ ] **No `.env*` secrets, private keys, or wallet seeds** tracked in Git
- [ ] **Primary-source URLs verified** for any new policy goals, media outlets, or bridging claims
- [ ] **7-language & RTL check** (`en`, `de`, `fr`, `es`, `ar` RTL, `pt`, `tr`) for UI text changes

## Commands Run
- [ ] `node .agents/checks/arch_guard.mjs`
- [ ] `pnpm --filter @biruni/schema test`
- [ ] `pnpm --filter @biruni/pipeline test:offline`
- [ ] `pnpm --filter @biruni/contracts test`
- [ ] `pnpm --filter @biruni/web test`
- [ ] `pnpm --filter @biruni/web check && pnpm --filter @biruni/web build`
- [ ] `moon check --frozen --deny-warn && moon test --frozen --deny-warn --target wasm && moon test --frozen --deny-warn --target js` (if `core/` changed)
