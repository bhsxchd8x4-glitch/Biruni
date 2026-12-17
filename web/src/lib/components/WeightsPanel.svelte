<script lang="ts">
  import type { Domain, IndicatorSpec } from "@biruni/schema";
  import { fly } from "svelte/transition";
  import { i18n } from "../i18n/store.svelte";

  interface Props {
    indicators: IndicatorSpec[];
    weights: Record<string, number>;
    hasCustomWeights: boolean;
    soloIndicatorId?: string | null;
    lastComputeMs: number | null;
    onWeightChange: (indicatorId: string, value: number) => void;
    onSoloIndicator?: (indicatorId: string) => void;
    onResetPreset: () => void;
    onEqualWeights: () => void;
    onClose: () => void;
  }

  let {
    indicators,
    weights,
    hasCustomWeights,
    soloIndicatorId = null,
    lastComputeMs,
    onWeightChange,
    onSoloIndicator,
    onResetPreset,
    onEqualWeights,
    onClose,
  }: Props = $props();

  const DOMAIN_ORDER: readonly Domain[] = [
    "QualityOfLife",
    "Economy",
    "Ecology",
    "RuleOfLawAndMedia",
  ];

  const groupedIndicators = $derived.by(() => {
    return DOMAIN_ORDER.map((domain) => ({
      domain,
      label: i18n.m.domains[domain],
      items: indicators.filter((ind) => ind.domain === domain),
    })).filter((group) => group.items.length > 0);
  });

  const allZero = $derived(
    indicators.every((ind) => (weights[ind.id] ?? 0) <= 0),
  );

  function polarityTag(spec: IndicatorSpec): string {
    switch (spec.polarity.type) {
      case "HigherIsBetter":
        return i18n.m.weights.higher;
      case "LowerIsBetter":
        return i18n.m.weights.lower;
      case "TargetBand":
        return `◎ ${spec.polarity.low}–${spec.polarity.high}`;
    }
  }

  function handleSliderInput(indicatorId: string, event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    const numeric = Number(input.value);
    if (Number.isFinite(numeric)) {
      onWeightChange(indicatorId, numeric);
    }
  }
</script>

<aside
  id="weights-panel"
  class="weights-panel glass-panel"
  aria-label={i18n.m.weights.panelAria}
  transition:fly={{ y: -8, duration: 160 }}
>
  <header class="panel-head">
    <div class="head-left">
      <h2>{i18n.m.weights.title}</h2>
      {#if lastComputeMs !== null}
        <span class="compute-tag tabular" dir="ltr">MoonBit {lastComputeMs.toFixed(1)} ms</span>
      {/if}
    </div>
    <div class="head-actions">
      <button type="button" class="mini-btn" onclick={onEqualWeights} title={i18n.m.weights.equalTitle}>
        {i18n.m.weights.equal}
      </button>
      <button
        type="button"
        class="mini-btn"
        disabled={!hasCustomWeights}
        onclick={onResetPreset}
        title={i18n.m.weights.resetTitle}
      >
        {i18n.m.weights.reset}
      </button>
      <button type="button" class="close-btn" onclick={onClose} aria-label={i18n.m.weights.closeAria}>
        ×
      </button>
    </div>
  </header>

  {#if allZero}
    <p class="zero-warning" role="status">
      {i18n.m.weights.allZeroWarning}
    </p>
  {/if}

  <div class="groups">
    {#each groupedIndicators as group (group.domain)}
      <section class="domain-group">
        <h3>{group.label}</h3>
        {#each group.items as spec (spec.id)}
          {@const currentWeight = weights[spec.id] ?? 0}
          {@const label = i18n.indicatorLabel(spec.id, spec.label)}
          {@const isSolo = soloIndicatorId === spec.id}
          <div class="slider-row">
            <div class="row-top">
              <label class="ind-label" for={`weight-${spec.id}`} title={`${label} (${spec.publisher})`}>
                {label}
              </label>
              <div class="row-controls">
                {#if onSoloIndicator}
                  <button
                    type="button"
                    class="solo-btn"
                    class:active={isSolo}
                    aria-pressed={isSolo}
                    title={i18n.m.weights.soloTitle}
                    onclick={() => onSoloIndicator(spec.id)}
                  >
                    {isSolo ? i18n.m.weights.soloActive : i18n.m.weights.solo}
                  </button>
                {/if}
                <span class="ind-value tabular" class:muted={currentWeight === 0} dir="ltr">
                  {currentWeight.toFixed(1)}×
                </span>
              </div>
            </div>
            <div class="row-meta">
              <span class="meta-unit">{i18n.indicatorUnit(spec.unit)}</span>
              <span class="meta-pol">{polarityTag(spec)}</span>
            </div>
            <input
              id={`weight-${spec.id}`}
              data-indicator-id={spec.id}
              type="range"
              min="0"
              max="5"
              step="0.5"
              value={currentWeight}
              oninput={(e) => handleSliderInput(spec.id, e)}
            />
          </div>
        {/each}
      </section>
    {/each}
  </div>
</aside>

<style>
  .weights-panel {
    position: absolute;
    top: 126px;
    inset-inline-start: 16px;
    z-index: 22;
    width: 344px;
    max-height: calc(100vh - 230px);
    display: flex;
    flex-direction: column;
    border-radius: var(--radius-md);
    overflow: hidden;
  }

  .panel-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
    padding: 11px 13px;
    border-bottom: 1px solid var(--border-subtle);
    flex-shrink: 0;
  }

  .head-left {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    min-width: 0;
  }

  .panel-head h2 {
    margin: 0;
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--text-primary);
    letter-spacing: 0.02em;
    line-height: 1.25;
  }

  .compute-tag {
    font-family: var(--font-mono);
    font-size: 0.65rem;
    color: var(--accent-teal);
    background: rgba(79, 209, 181, 0.1);
    border: 1px solid rgba(79, 209, 181, 0.25);
    padding: 1px 6px;
    border-radius: 999px;
    white-space: nowrap;
  }

  .head-actions {
    display: flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
  }

  .mini-btn {
    appearance: none;
    border: 1px solid var(--border-subtle);
    background: rgba(148, 163, 184, 0.08);
    color: var(--text-secondary);
    font-family: var(--font-sans);
    font-size: 0.68rem;
    padding: 3px 7px;
    border-radius: 6px;
    cursor: pointer;
  }

  .mini-btn:hover:not(:disabled) {
    color: var(--text-primary);
    background: rgba(148, 163, 184, 0.18);
  }

  .mini-btn:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }

  .row-controls {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  .solo-btn {
    appearance: none;
    border: 1px solid rgba(148, 163, 184, 0.25);
    background: rgba(148, 163, 184, 0.08);
    color: var(--text-muted);
    font-family: var(--font-sans);
    font-size: 0.64rem;
    font-weight: 600;
    padding: 1px 6px;
    border-radius: 5px;
    cursor: pointer;
    white-space: nowrap;
  }

  .solo-btn:hover {
    color: var(--text-primary);
    border-color: rgba(79, 209, 181, 0.45);
  }

  .solo-btn.active {
    color: var(--accent-teal);
    background: rgba(79, 209, 181, 0.16);
    border-color: rgba(79, 209, 181, 0.55);
  }

  .close-btn {
    appearance: none;
    border: 1px solid var(--border-subtle);
    background: rgba(148, 163, 184, 0.08);
    color: var(--text-secondary);
    width: 24px;
    height: 24px;
    border-radius: 6px;
    cursor: pointer;
    font-size: 0.95rem;
    line-height: 1;
    display: grid;
    place-items: center;
  }

  .close-btn:hover {
    color: var(--text-primary);
    background: rgba(148, 163, 184, 0.18);
  }

  .zero-warning {
    margin: 0;
    padding: 8px 13px;
    font-size: 0.72rem;
    color: #fcd34d;
    background: rgba(217, 171, 86, 0.12);
    border-bottom: 1px solid var(--border-gold);
  }

  .groups {
    overflow-y: auto;
    padding: 10px 13px 13px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .domain-group {
    display: flex;
    flex-direction: column;
    gap: 9px;
  }

  .domain-group h3 {
    margin: 0;
    font-size: 0.66rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--accent-gold);
    padding-bottom: 3px;
    border-bottom: 1px solid rgba(217, 171, 86, 0.16);
  }

  .slider-row {
    display: flex;
    flex-direction: column;
    gap: 3px;
    cursor: pointer;
  }

  .row-top {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
  }

  .ind-label {
    font-size: 0.75rem;
    font-weight: 500;
    color: var(--text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ind-value {
    font-family: var(--font-mono);
    font-size: 0.73rem;
    font-weight: 600;
    color: var(--accent-teal);
    flex-shrink: 0;
  }

  .ind-value.muted {
    color: var(--text-muted);
  }

  .row-meta {
    display: flex;
    justify-content: space-between;
    font-size: 0.64rem;
    color: var(--text-muted);
  }

  input[type="range"] {
    width: 100%;
    margin: 2px 0 0;
    accent-color: var(--accent-gold);
    cursor: pointer;
    height: 16px;
  }

  @media (max-width: 960px) {
    .weights-panel {
      top: 158px;
      max-height: calc(100vh - 260px);
    }
  }

  @media (max-width: 640px) {
    .weights-panel {
      top: 142px;
      inset-inline: 10px;
      bottom: 112px;
      width: auto;
      max-height: none;
      z-index: 28;
    }
  }
</style>
