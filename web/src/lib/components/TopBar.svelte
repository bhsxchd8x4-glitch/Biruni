<script lang="ts">
  import type { NormalizationMode, ScoreOutcome, SnapshotSummary } from "@biruni/schema";
  import type { IntegrityCheck, VerificationReport } from "../core/snapshot-loader";
  import { i18n, type SupportedLocale } from "../i18n/store.svelte";
  import type { SelectedCountry } from "../map/controller";
  import CountrySearch from "./CountrySearch.svelte";
  import LanguageSwitcher from "./LanguageSwitcher.svelte";

  interface Props {
    summary: SnapshotSummary;
    integrity: IntegrityCheck;
    verification: VerificationReport;
    computedCount: number;
    insufficientCount: number;
    countries: SelectedCountry[];
    outcomeById: Map<string, ScoreOutcome>;
    mode: NormalizationMode;
    isOffline?: boolean;
    onSelectCountry: (country: SelectedCountry) => void;
    onChangeLocale: (locale: SupportedLocale) => void;
    onOpenGuide: () => void;
    onOpenAttribution: () => void;
  }

  let {
    summary,
    integrity,
    verification,
    computedCount,
    insufficientCount,
    countries,
    outcomeById,
    mode,
    isOffline = false,
    onSelectCountry,
    onChangeLocale,
    onOpenGuide,
    onOpenAttribution,
  }: Props = $props();

  const hasVerificationAlert = $derived(
    integrity.status === "mismatch" ||
      verification.tier2.invalidCount > 0 ||
      verification.tier3.invalidCount > 0,
  );

  const isVerifiedClean = $derived(
    integrity.status === "verified" &&
      verification.tier2.invalidCount === 0 &&
      verification.tier3.invalidCount === 0,
  );

  const integrityLabel = $derived(
    hasVerificationAlert
      ? i18n.m.topbar.verificationAlert
      : verification.effectiveTrustTier === "ZkAttested"
        ? `${i18n.m.topbar.tier3Prefix} (${verification.tier3.onchainVerifiedCount}) · ${integrity.shortHash}`
        : verification.effectiveTrustTier === "SignedMultiSource"
          ? `${i18n.m.topbar.tier2Prefix} (${verification.tier2.tier2VerifiedCount}) · ${integrity.shortHash}`
          : integrity.status === "verified"
            ? `${i18n.m.topbar.tier1Prefix} ${integrity.shortHash}`
            : `${i18n.m.topbar.snapshotPrefix} ${integrity.shortHash}`,
  );

  const integrityTitle = $derived(
    verification.effectiveTrustTier === "SignedMultiSource"
      ? i18n.m.topbar.tooltipTier2(verification.tier2.tier2VerifiedCount, summary.snapshot_id)
      : verification.tier2.referenceVerifiedCount > 0
        ? i18n.m.topbar.tooltipTier1Ref(summary.snapshot_id)
        : i18n.m.topbar.tooltipDefault(
            summary.snapshot_id,
            summary.claim_count,
            summary.indicator_count,
          ),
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
      <span class="wordmark" dir="ltr">BIRUNI</span>
      <span class="tagline desktop-only">{i18n.m.topbar.tagline}</span>
    </div>
  </div>

  <div class="divider desktop-only" aria-hidden="true"></div>

  <CountrySearch {countries} {outcomeById} {mode} onSelect={onSelectCountry} />

  <button
    type="button"
    class="pill pill-integrity"
    class:verified={isVerifiedClean}
    class:mismatch={hasVerificationAlert}
    onclick={onOpenAttribution}
    aria-label={i18n.m.topbar.integrityAria}
    title={integrityTitle}
  >
    <span class="dot" aria-hidden="true"></span>
    <span class="mono hide-mobile">{integrityLabel}</span>
    <span class="sep desktop-only">·</span>
    <span class="desktop-only tabular">
      {computedCount} {i18n.m.topbar.scoredSuffix} / {insufficientCount} {i18n.m.topbar.insufficientSuffix}
    </span>
  </button>

  <LanguageSwitcher {onChangeLocale} />

  <button
    type="button"
    class="guide-btn"
    onclick={onOpenGuide}
    aria-label={i18n.m.topbar.guideAria}
    title={i18n.m.topbar.guideAria}
  >
    <span class="q-mark" aria-hidden="true">?</span>
    <span class="guide-label hide-mobile">{i18n.m.topbar.guideLabel}</span>
  </button>

  {#if isOffline}
    <span class="pill pill-offline" title={i18n.m.topbar.offlineTitle}>{i18n.m.topbar.offlineBadge}</span>
  {/if}
</header>

<style>
  .topbar {
    position: absolute;
    top: 14px;
    inset-inline-start: 16px;
    z-index: 30;
    width: fit-content;
    max-width: calc(100vw - 32px);
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 12px;
    border-radius: var(--radius-md);
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 8px;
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
    appearance: none;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border-radius: 999px;
    font-family: var(--font-sans);
    font-size: 0.72rem;
    color: var(--text-secondary);
    background: rgba(148, 163, 184, 0.08);
    border: 1px solid var(--border-subtle);
    white-space: nowrap;
    cursor: pointer;
    flex-shrink: 0;
  }

  .pill:hover {
    background: rgba(148, 163, 184, 0.15);
    color: var(--text-primary);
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

  .guide-btn {
    appearance: none;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 9px;
    border-radius: 999px;
    border: 1px solid var(--border-subtle);
    background: rgba(217, 171, 86, 0.08);
    color: var(--text-primary);
    font-family: var(--font-sans);
    font-size: 0.72rem;
    font-weight: 500;
    cursor: pointer;
    flex-shrink: 0;
    transition: background 0.14s ease, border-color 0.14s ease;
  }

  .guide-btn:hover {
    background: rgba(217, 171, 86, 0.18);
    border-color: var(--border-gold);
  }

  .q-mark {
    font-family: var(--font-mono);
    font-size: 0.74rem;
    font-weight: 700;
    color: var(--accent-gold);
  }

  .pill-offline {
    color: var(--accent-gold);
    border-color: var(--border-gold);
    background: rgba(217, 171, 86, 0.12);
    font-weight: 600;
    cursor: default;
  }

  @media (max-width: 960px) {
    .desktop-only {
      display: none;
    }
  }

  @media (max-width: 640px) {
    .topbar {
      top: 10px;
      inset-inline: 10px;
      width: auto;
      max-width: none;
      padding: 5px 8px;
      gap: 6px;
    }

    .hide-mobile {
      display: none;
    }

    .pill-integrity {
      padding: 6px;
    }

    .guide-btn {
      padding: 4px 8px;
    }
  }
</style>
