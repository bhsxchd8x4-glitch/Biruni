<script lang="ts">
  import type { SnapshotSummary } from "@biruni/schema";
  import type { IntegrityCheck } from "../core/snapshot-loader";

  interface Props {
    summary: SnapshotSummary;
    integrity: IntegrityCheck;
    computedCount: number;
    insufficientCount: number;
    isOffline?: boolean;
  }

  let { summary, integrity, computedCount, insufficientCount, isOffline = false }: Props = $props();

  const integrityLabel = $derived(
    integrity.status === "verified"
      ? `SHA-256 ${integrity.shortHash}`
      : integrity.status === "mismatch"
        ? "Hash mismatch"
        : `Snapshot ${integrity.shortHash}`,
  );
</script>

<header class="topbar glass-panel" aria-label="Biruni Observatory header">
  <div class="brand">
    <span class="emblem" aria-hidden="true">
      <svg viewBox="0 0 32 32" width="22" height="22" fill="none">
        <circle cx="16" cy="16" r="11.5" stroke="#d9ab56" stroke-width="1.5" />
        <ellipse cx="16" cy="16" rx="5.8" ry="11.5" stroke="#4fd1b5" stroke-width="1.2" />
        <line x1="4.5" y1="16" x2="27.5" y2="16" stroke="#9fb0c7" stroke-width="1" opacity="0.55" />
        <circle cx="16" cy="16" r="2" fill="#d9ab56" />
      </svg>
    </span>
    <div class="brand-text">
      <span class="wordmark">BIRUNI</span>
      <span class="tagline desktop-only">Verifiable World Atlas</span>
    </div>
  </div>

  <div class="divider desktop-only" aria-hidden="true"></div>

  <span
    class="pill pill-integrity"
    class:verified={integrity.status === "verified"}
    class:mismatch={integrity.status === "mismatch"}
    title={`Snapshot ${summary.snapshot_id} (${summary.claim_count} claims across ${summary.indicator_count} indicators)`}
  >
    <span class="dot" aria-hidden="true"></span>
    <span class="mono">{integrityLabel}</span>
    <span class="sep desktop-only">·</span>
    <span class="desktop-only tabular">
      {computedCount} scored / {insufficientCount} insufficient
    </span>
  </span>

  {#if isOffline}
    <span class="pill pill-offline" title="Running offline from cached snapshot">Offline</span>
  {/if}
</header>

<style>
  .topbar {
    position: absolute;
    top: 14px;
    left: 16px;
    z-index: 20;
    width: fit-content;
    max-width: calc(100vw - 32px);
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 14px;
    border-radius: var(--radius-md);
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 9px;
    flex-shrink: 0;
  }

  .emblem {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border-radius: 8px;
    background: rgba(217, 171, 86, 0.08);
    border: 1px solid var(--border-gold);
  }

  .brand-text {
    display: flex;
    flex-direction: column;
    line-height: 1.1;
  }

  .wordmark {
    font-size: 0.9rem;
    font-weight: 700;
    letter-spacing: 0.14em;
    color: var(--text-primary);
  }

  .tagline {
    font-size: 0.68rem;
    color: var(--text-secondary);
    letter-spacing: 0.02em;
    margin-top: 2px;
  }

  .divider {
    width: 1px;
    height: 22px;
    background: var(--border-subtle);
    flex-shrink: 0;
  }

  .pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border-radius: 999px;
    font-size: 0.72rem;
    color: var(--text-secondary);
    background: rgba(148, 163, 184, 0.08);
    border: 1px solid var(--border-subtle);
    white-space: nowrap;
  }

  .sep {
    color: var(--text-muted);
  }

  .mono {
    font-family: var(--font-mono);
    font-size: 0.69rem;
  }

  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--accent-gold);
    flex-shrink: 0;
  }

  .pill-integrity.verified .dot {
    background: var(--accent-teal);
    box-shadow: 0 0 8px rgba(79, 209, 181, 0.65);
  }

  .pill-integrity.mismatch {
    border-color: rgba(217, 91, 102, 0.5);
    color: #fda4af;
  }

  .pill-integrity.mismatch .dot {
    background: var(--accent-danger);
  }

  .pill-offline {
    color: var(--accent-gold);
    border-color: var(--border-gold);
    background: rgba(217, 171, 86, 0.12);
    font-weight: 600;
  }

  @media (max-width: 640px) {
    .topbar {
      top: 10px;
      left: 10px;
      right: 10px;
      width: auto;
      max-width: none;
      justify-content: space-between;
      padding: 6px 10px;
      gap: 8px;
    }

    .desktop-only {
      display: none;
    }

    .pill {
      padding: 3px 8px;
    }
  }
</style>
