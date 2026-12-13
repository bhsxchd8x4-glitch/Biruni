<script lang="ts">
  import type { NormalizationMode } from "@biruni/schema";
  import { buildLegendGradient } from "../map/palette";

  interface Props {
    mode: NormalizationMode;
    mappedComputed: number;
    mappedInsufficient: number;
  }

  let { mode, mappedComputed, mappedInsufficient }: Props = $props();

  const gradient = $derived(buildLegendGradient(mode));
  const ticks = $derived(mode === "ZScore" ? ["-2.0σ", "0.0", "+2.0σ"] : ["0", "50", "100"]);
  const scaleTitle = $derived(
    mode === "ZScore" ? "Z-Score (σ from global mean)" : "Composite Score (0–100)",
  );
</script>

<aside class="legend glass-panel" aria-label="Map color scale legend">
  <div class="legend-header">
    <span class="title">{scaleTitle}</span>
    <span class="counts tabular">{mappedComputed} mapped · {mappedInsufficient} insufficient</span>
  </div>

  <div class="scale-row">
    <div class="gradient-wrap">
      <div class="gradient-bar" style:background={gradient}></div>
      <div class="ticks tabular">
        {#each ticks as tick}
          <span>{tick}</span>
        {/each}
      </div>
    </div>

    <div class="hatch-item" title="Coverage below threshold or no valid claims (never imputed as 0)">
      <span class="hatch-swatch" aria-hidden="true"></span>
      <span class="hatch-label">Insufficient data</span>
    </div>
  </div>
</aside>

<style>
  .legend {
    position: absolute;
    left: 16px;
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
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--text-primary);
    letter-spacing: 0.02em;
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
      left: 10px;
      right: 10px;
      bottom: 40px;
      min-width: 0;
      max-width: none;
      padding: 8px 11px;
    }

    .scale-row {
      gap: 10px;
    }
  }
</style>
