<script lang="ts">
  import type { NormalizationMode } from "@biruni/schema";
  import { i18n } from "../i18n/store.svelte";
  import {
    buildLegendGradient,
    type ColorPaletteMode,
    type MapVisualMode,
  } from "../map/palette";
  import type { DeltaYearRange } from "../state/url-sync";

  interface Props {
    mode: NormalizationMode;
    mappedComputed: number;
    mappedInsufficient: number;
    soloIndicatorLabel?: string | null;
    deltaRange?: DeltaYearRange | null;
    palette?: ColorPaletteMode;
  }

  let {
    mode,
    mappedComputed,
    mappedInsufficient,
    soloIndicatorLabel = null,
    deltaRange = null,
    palette = "default",
  }: Props = $props();

  const visualMode: MapVisualMode = $derived(
    deltaRange
      ? mode === "ZScore"
        ? "DeltaZScore"
        : "DeltaAnchored"
      : mode,
  );
  const gradient = $derived(buildLegendGradient(visualMode, palette));
  const cbBadgeLabel = $derived(
    visualMode === "AnchoredPercent"
      ? i18n.m.a11y.paletteCbSeqBadge
      : i18n.m.a11y.paletteCbDivBadge,
  );
  const ticks = $derived.by(() => {
    if (deltaRange) {
      return mode === "ZScore" ? ["-1.0σ", "0", "+1.0σ"] : ["-15", "0", "+15"];
    }
    return mode === "ZScore" ? ["-2.0σ", "0.0", "+2.0σ"] : ["0", "50", "100"];
  });
  const scaleTitle = $derived.by(() => {
    if (deltaRange) {
      const base = i18n.m.delta.legendTitle(deltaRange.from, deltaRange.to);
      return soloIndicatorLabel ? `${soloIndicatorLabel} · ${base}` : base;
    }
    return (
      soloIndicatorLabel ??
      (mode === "ZScore" ? i18n.m.legend.zscoreTitle : i18n.m.legend.anchoredTitle)
    );
  });
</script>

<aside class="legend glass-panel" aria-label={i18n.m.legend.ariaLabel}>
  <div class="legend-header">
    <span class="title" class:solo={Boolean(soloIndicatorLabel)} title={scaleTitle}>
      {#if soloIndicatorLabel}
        <span class="solo-pill">{i18n.m.weights.solo}</span>
      {/if}
      {#if palette === "cb"}
        <span class="cb-pill" title={i18n.m.a11y.paletteCbTitle}>◐ {cbBadgeLabel}</span>
      {/if}
      <span class="title-text">{scaleTitle}</span>
    </span>
    <span class="counts tabular">{i18n.m.legend.counts(mappedComputed, mappedInsufficient)}</span>
  </div>

  <div class="scale-row">
    <div class="gradient-wrap">
      <div class="gradient-bar" style:background={gradient}></div>
      <div class="ticks tabular">
        {#each ticks as tick}
          <span dir="ltr">{tick}</span>
        {/each}
      </div>
    </div>

    <div class="hatch-item" title={i18n.m.legend.hatchTitle}>
      <span class="hatch-swatch" aria-hidden="true"></span>
      <span class="hatch-label">{i18n.m.legend.insufficientLabel}</span>
    </div>
  </div>
</aside>

<style>
  .legend {
    position: absolute;
    inset-inline-start: 16px;
    bottom: 16px;
    z-index: 15;
    padding: 10px 14px;
    border-radius: var(--radius-md);
    min-width: 280px;
    max-width: calc(100vw - 32px);
  }

  .legend-header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 8px;
  }

  .title {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--text-primary);
    letter-spacing: 0.02em;
  }

  .title-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .title.solo .title-text {
    color: var(--accent-gold);
  }

  .solo-pill {
    flex-shrink: 0;
    font-size: 0.6rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    padding: 1px 5px;
    border-radius: 999px;
    background: rgba(217, 171, 86, 0.2);
    border: 1px solid var(--border-gold);
    color: var(--accent-gold);
  }

  .cb-pill {
    flex-shrink: 0;
    font-size: 0.6rem;
    font-weight: 700;
    letter-spacing: 0.03em;
    padding: 1px 6px;
    border-radius: 999px;
    background: rgba(92, 150, 204, 0.22);
    border: 1px solid rgba(253, 231, 55, 0.45);
    color: #fde737;
  }

  .counts {
    font-size: 0.68rem;
    color: var(--text-muted);
    white-space: nowrap;
  }

  .scale-row {
    display: flex;
    align-items: flex-start;
    gap: 14px;
  }

  .gradient-wrap {
    flex: 1 1 160px;
    min-width: 140px;
  }

  .gradient-bar {
    height: 9px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.08);
  }

  :global([dir="rtl"]) .gradient-bar {
    transform: scaleX(-1);
  }

  .ticks {
    display: flex;
    justify-content: space-between;
    margin-top: 4px;
    font-size: 0.68rem;
    color: var(--text-secondary);
  }

  .hatch-item {
    display: flex;
    align-items: center;
    gap: 7px;
    padding-top: 1px;
    flex-shrink: 0;
  }

  .hatch-swatch {
    width: 20px;
    height: 12px;
    border-radius: 3px;
    border: 1px solid rgba(148, 163, 184, 0.35);
    background-color: #162233;
    background-image: repeating-linear-gradient(
      -45deg,
      rgba(148, 168, 194, 0.55) 0px,
      rgba(148, 168, 194, 0.55) 2px,
      transparent 2px,
      transparent 6px
    );
  }

  .hatch-label {
    font-size: 0.7rem;
    color: var(--text-secondary);
    white-space: nowrap;
  }

  @media (max-width: 640px) {
    .legend {
      inset-inline: 10px;
      bottom: 58px;
      min-width: 0;
      max-width: none;
      padding: 8px 11px;
    }

    .scale-row {
      gap: 10px;
    }
  }
</style>
