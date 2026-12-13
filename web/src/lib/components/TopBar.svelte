<script lang="ts">
  import type { SnapshotSummary, WeightProfile } from "@biruni/schema";
  import type { IntegrityCheck } from "../core/snapshot-loader";

  interface Props {
    summary: SnapshotSummary;
    integrity: IntegrityCheck;
    activeProfile: WeightProfile;
    computedCount: number;
    insufficientCount: number;
  }

  let { summary, integrity, activeProfile, computedCount, insufficientCount }: Props = $props();

  const presetLabel = $derived(
    activeProfile.profile_id
      .split("_")
      .map((part) => (part.length > 0 ? part.charAt(0).toUpperCase() + part.slice(1) : part))
      .join(" "),
  );

  const modeLabel = $derived(
    activeProfile.normalization === "ZScore" ? "Z-Score" : "0–100 Anchored",
  );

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
      <svg viewBox="0 0 32 32" width="24" height="24" fill="none">
        <circle cx="16" cy="16" r="11.5" stroke="#d9ab56" stroke-width="1.5" />
        <ellipse cx="16" cy="16" rx="5.8" ry="11.5" stroke="#4fd1b5" stroke-width="1.2" />
        <line x1="4.5" y1="16" x2="27.5" y2="16" stroke="#9fb0c7" stroke-width="1" opacity="0.55" />
        <circle cx="16" cy="16" r="2" fill="#d9ab56" />
      </svg>
    </span>
    <div class="brand-text">
      <span class="wordmark">BIRUNI</span>
      <span class="tagline">Verifiable World Atlas</span>
    </div>
  </div>

  <div class="divider" aria-hidden="true"></div>

  <div class="meta-pills">
    <span class="pill pill-preset" title="Active perspective computed by MoonBit core">
      <span class="pill-label">Preset</span>
      <strong>{presetLabel}</strong>
      <span class="sep">·</span>
      <span>{modeLabel}</span>
    </span>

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
  </div>
</header>

<style>
  .topbar {
    position: absolute;
    top: 16px;
    left: 16px;
    z-index: 20;
    width: fit-content;
    max-width: calc(100vw - 32px);
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 10px 16px;
    border-radius: var(--radius-lg);
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-shrink: 0;
  }

  .emblem {
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border-radius: 9px;
    background: rgba(217, 171, 86, 0.08);
    border: 1px solid var(--border-gold);
  }

  .brand-text {
    display: flex;
    flex-direction: column;
    line-height: 1.1;
  }

  .wordmark {
    font-size: 0.92rem;
    font-weight: 700;
    letter-spacing: 0.14em;
    color: var(--text-primary);
  }

  .tagline {
    font-size: 0.7rem;
    color: var(--text-secondary);
    letter-spacing: 0.02em;
    margin-top: 2px;
  }

  .divider {
    width: 1px;
    height: 24px;
    background: var(--border-subtle);
    flex-shrink: 0;
  }

  .meta-pills {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    min-width: 0;
  }

  .pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border-radius: 999px;
    font-size: 0.74rem;
    color: var(--text-secondary);
    background: rgba(148, 163, 184, 0.08);
    border: 1px solid var(--border-subtle);
    white-space: nowrap;
  }

  .pill strong {
    color: var(--text-primary);
    font-weight: 600;
  }

  .pill-label {
    color: var(--text-muted);
    text-transform: uppercase;
    font-size: 0.65rem;
    letter-spacing: 0.06em;
  }

  .sep {
    color: var(--text-muted);
  }

  .mono {
    font-family: var(--font-mono);
    font-size: 0.7rem;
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

  @media (max-width: 760px) {
    .topbar {
      top: 10px;
      left: 10px;
      right: 10px;
      width: auto;
      padding: 8px 12px;
      gap: 10px;
      flex-wrap: wrap;
    }

    .divider {
      display: none;
    }

    .desktop-only {
      display: none;
    }
  }
</style>
