<script lang="ts">
  import type { AggregationMode, NormalizationMode, WeightProfile } from "@biruni/schema";
  import { i18n } from "../i18n/store.svelte";
  import type { ColorPaletteMode } from "../map/palette";

  interface Props {
    presets: WeightProfile[];
    basePresetId: string;
    hasCustomWeights: boolean;
    normalization: NormalizationMode;
    aggregation: AggregationMode;
    weightsOpen: boolean;
    compareCount: number;
    compareOpen: boolean;
    rankingsOpen: boolean;
    embedOpen: boolean;
    deltaAvailable?: boolean;
    deltaActive?: boolean;
    palette?: ColorPaletteMode;
    lastComputeMs: number | null;
    onSelectPreset: (presetId: string) => void;
    onChangeNormalization: (mode: NormalizationMode) => void;
    onChangeAggregation: (agg: AggregationMode) => void;
    onToggleWeights: () => void;
    onToggleDelta?: () => void;
    onTogglePalette?: () => void;
    onOpenCompare: () => void;
    onOpenRankings: () => void;
    onOpenEmbed: () => void;
    onShareLink: () => void;
    shareCopied: boolean;
  }

  let {
    presets,
    basePresetId,
    hasCustomWeights,
    normalization,
    aggregation,
    weightsOpen,
    compareCount,
    compareOpen,
    rankingsOpen,
    embedOpen,
    deltaAvailable = false,
    deltaActive = false,
    palette = "default",
    lastComputeMs,
    onSelectPreset,
    onChangeNormalization,
    onChangeAggregation,
    onToggleWeights,
    onToggleDelta,
    onTogglePalette,
    onOpenCompare,
    onOpenRankings,
    onOpenEmbed,
    onShareLink,
    shareCopied,
  }: Props = $props();

  const isZScore = $derived(normalization === "ZScore");
</script>

<nav class="control-bar glass-panel" aria-label={i18n.m.controls.barAria}>
  <div class="group presets-group" role="group" aria-label={i18n.m.controls.presetsAria}>
    {#each presets as preset (preset.profile_id)}
      <button
        type="button"
        class="preset-btn"
        class:active={basePresetId === preset.profile_id}
        aria-pressed={basePresetId === preset.profile_id}
        onclick={() => onSelectPreset(preset.profile_id)}
      >
        {i18n.presetTitle(preset.profile_id)}
        {#if basePresetId === preset.profile_id && hasCustomWeights}
          <span class="custom-dot" title={i18n.m.controls.modifiedDotTitle} aria-label={i18n.m.controls.modifiedDotTitle}></span>
        {/if}
      </button>
    {/each}
  </div>

  <div class="sep" aria-hidden="true"></div>

  <div class="group modes-group">
    <div class="segmented" role="group" aria-label={i18n.m.controls.normalizationAria}>
      <button
        type="button"
        class="seg-btn"
        class:active={normalization === "AnchoredPercent"}
        aria-pressed={normalization === "AnchoredPercent"}
        dir="ltr"
        onclick={() => onChangeNormalization("AnchoredPercent")}
      >
        0–100
      </button>
      <button
        type="button"
        class="seg-btn"
        class:active={normalization === "ZScore"}
        aria-pressed={normalization === "ZScore"}
        onclick={() => onChangeNormalization("ZScore")}
      >
        Z-Score
      </button>
    </div>

    <div class="segmented" role="group" aria-label={i18n.m.controls.aggregationAria}>
      <button
        type="button"
        class="seg-btn"
        class:active={aggregation === "Arithmetic"}
        aria-pressed={aggregation === "Arithmetic"}
        onclick={() => onChangeAggregation("Arithmetic")}
      >
        {i18n.m.controls.arith}
      </button>
      <button
        type="button"
        class="seg-btn"
        class:active={aggregation === "Geometric"}
        aria-pressed={aggregation === "Geometric"}
        disabled={isZScore}
        title={isZScore
          ? i18n.m.controls.geomDisabledTitle
          : i18n.m.controls.geomEnabledTitle}
        onclick={() => onChangeAggregation("Geometric")}
      >
        {i18n.m.controls.geom}
      </button>
    </div>

    <button
      type="button"
      class="action-btn"
      class:active={weightsOpen}
      aria-expanded={weightsOpen}
      aria-controls="weights-panel"
      onclick={onToggleWeights}
    >
      <span class="sliders-icon" aria-hidden="true">☰</span>
      <span>{i18n.m.controls.weights}</span>
      {#if hasCustomWeights}
        <span class="badge-custom">{i18n.m.controls.customBadge}</span>
      {/if}
    </button>

    {#if deltaAvailable && onToggleDelta}
      <button
        type="button"
        class="action-btn"
        class:active={deltaActive}
        aria-pressed={deltaActive}
        title={i18n.m.delta.toggleTitle}
        onclick={onToggleDelta}
      >
        <span class="delta-glyph" aria-hidden="true">Δ</span>
        <span>{i18n.m.delta.toggleLabel}</span>
      </button>
    {/if}

    {#if onTogglePalette}
      <button
        type="button"
        class="action-btn"
        class:active={palette === "cb"}
        aria-pressed={palette === "cb"}
        title={i18n.m.a11y.paletteCbTitle}
        onclick={onTogglePalette}
      >
        <span class="cb-glyph" aria-hidden="true">◐</span>
        <span>{i18n.m.a11y.paletteCbLabel}</span>
      </button>
    {/if}

    <button
      type="button"
      class="action-btn"
      class:active={compareOpen}
      title={i18n.m.controls.compareTitle}
      onclick={onOpenCompare}
    >
      <span>{i18n.m.controls.compare}</span>
      {#if compareCount > 0}
        <span class="badge-custom" dir="ltr">{compareCount}</span>
      {/if}
    </button>

    <button
      type="button"
      class="action-btn"
      class:active={rankingsOpen}
      title={i18n.m.controls.rankingsTitle}
      onclick={onOpenRankings}
    >
      <span>{i18n.m.controls.rankings}</span>
    </button>

    <button
      type="button"
      class="action-btn share-btn"
      class:copied={shareCopied}
      title={i18n.m.controls.shareTitle}
      onclick={onShareLink}
    >
      {shareCopied ? i18n.m.controls.copied : i18n.m.controls.share}
    </button>

    <button
      type="button"
      class="action-btn"
      class:active={embedOpen}
      title={i18n.m.controls.embedTitle}
      onclick={onOpenEmbed}
    >
      <span class="embed-icon" aria-hidden="true">&lt;/&gt;</span>
      <span>{i18n.m.controls.embed}</span>
    </button>

    {#if lastComputeMs !== null}
      <span
        class="perf-pill tabular desktop-only"
        dir="ltr"
        title={i18n.m.controls.perfTitle}
      >
        {lastComputeMs.toFixed(1)} ms
      </span>
    {/if}
  </div>
</nav>

<style>
  .control-bar {
    position: absolute;
    top: 72px;
    inset-inline-start: 16px;
    z-index: 20;
    width: fit-content;
    max-width: calc(100vw - 32px);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 10px;
    padding: 7px 10px;
    border-radius: var(--radius-md);
  }

  .group {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .presets-group {
    overflow-x: auto;
    scrollbar-width: none;
  }

  .presets-group::-webkit-scrollbar {
    display: none;
  }

  .sep {
    width: 1px;
    height: 22px;
    background: var(--border-subtle);
    flex-shrink: 0;
  }

  .preset-btn {
    appearance: none;
    border: 1px solid transparent;
    background: transparent;
    color: var(--text-secondary);
    font-family: var(--font-sans);
    font-size: 0.76rem;
    font-weight: 500;
    padding: 5px 10px;
    border-radius: 8px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    white-space: nowrap;
    transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
  }

  .preset-btn:hover {
    color: var(--text-primary);
    background: rgba(148, 163, 184, 0.1);
  }

  .preset-btn.active {
    color: var(--text-primary);
    background: rgba(217, 171, 86, 0.16);
    border-color: var(--border-gold);
    font-weight: 600;
  }

  .custom-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--accent-teal);
  }

  .segmented {
    display: inline-flex;
    padding: 2px;
    border-radius: 8px;
    background: rgba(7, 14, 24, 0.65);
    border: 1px solid var(--border-subtle);
  }

  .seg-btn {
    appearance: none;
    border: none;
    background: transparent;
    color: var(--text-secondary);
    font-family: var(--font-sans);
    font-size: 0.72rem;
    font-weight: 500;
    padding: 4px 8px;
    border-radius: 6px;
    cursor: pointer;
    white-space: nowrap;
    transition: background 0.14s ease, color 0.14s ease;
  }

  .seg-btn:hover:not(:disabled) {
    color: var(--text-primary);
  }

  .seg-btn.active {
    background: rgba(79, 209, 181, 0.18);
    color: var(--accent-teal);
    font-weight: 600;
  }

  .seg-btn:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }

  .action-btn {
    appearance: none;
    border: 1px solid var(--border-subtle);
    background: rgba(148, 163, 184, 0.08);
    color: var(--text-primary);
    font-family: var(--font-sans);
    font-size: 0.74rem;
    font-weight: 500;
    padding: 5px 10px;
    border-radius: 8px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
    transition: background 0.14s ease, border-color 0.14s ease;
  }

  .action-btn:hover {
    background: rgba(148, 163, 184, 0.16);
  }

  .action-btn.active {
    border-color: var(--border-gold);
    background: rgba(217, 171, 86, 0.16);
    color: var(--accent-gold);
  }

  .action-btn.copied {
    border-color: rgba(79, 209, 181, 0.5);
    color: var(--accent-teal);
  }

  .sliders-icon {
    font-size: 0.72rem;
    opacity: 0.85;
  }

  .embed-icon {
    font-family: var(--font-mono);
    font-size: 0.66rem;
    opacity: 0.85;
  }

  .delta-glyph {
    font-family: var(--font-mono);
    font-weight: 700;
    font-size: 0.78rem;
    color: var(--accent-teal);
  }

  .cb-glyph {
    font-size: 0.78rem;
    color: var(--accent-gold);
  }

  .badge-custom {
    font-size: 0.62rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    padding: 1px 5px;
    border-radius: 999px;
    background: rgba(79, 209, 181, 0.16);
    color: var(--accent-teal);
  }

  .perf-pill {
    font-family: var(--font-mono);
    font-size: 0.68rem;
    color: var(--accent-teal);
    padding: 3px 7px;
    border-radius: 6px;
    background: rgba(79, 209, 181, 0.08);
    border: 1px solid rgba(79, 209, 181, 0.22);
    white-space: nowrap;
  }

  @media (max-width: 960px) {
    .control-bar {
      flex-wrap: wrap;
      gap: 7px;
    }

    .sep {
      display: none;
    }

    .desktop-only {
      display: none;
    }
  }

  @media (max-width: 640px) {
    .control-bar {
      top: 58px;
      inset-inline: 10px;
      width: auto;
      max-width: none;
      padding: 6px 8px;
      flex-direction: column;
      align-items: stretch;
      gap: 6px;
    }

    .presets-group {
      width: 100%;
      justify-content: space-between;
      gap: 4px;
    }

    .preset-btn {
      padding: 4px 7px;
      font-size: 0.71rem;
    }

    .modes-group {
      width: 100%;
      justify-content: flex-start;
      gap: 5px;
      flex-wrap: nowrap;
      overflow-x: auto;
      scrollbar-width: none;
      padding-inline-end: 22px;
      -webkit-mask-image: linear-gradient(to right, #000 86%, transparent 100%);
      mask-image: linear-gradient(to right, #000 86%, transparent 100%);
    }

    :global([dir="rtl"]) .modes-group {
      -webkit-mask-image: linear-gradient(to left, #000 86%, transparent 100%);
      mask-image: linear-gradient(to left, #000 86%, transparent 100%);
    }

    .modes-group::-webkit-scrollbar {
      display: none;
    }

    .modes-group > * {
      flex-shrink: 0;
    }

    .seg-btn {
      padding: 4px 6px;
      font-size: 0.68rem;
    }

    .action-btn {
      padding: 4px 7px;
      font-size: 0.7rem;
    }

    .badge-custom {
      display: none;
    }
  }
</style>
