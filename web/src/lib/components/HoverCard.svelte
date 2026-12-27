<script lang="ts">
  import type {
    NormalizationMode,
    ScoreDeltaOutcome,
    ScoreOutcome,
    TrendDirection,
  } from "@biruni/schema";
  import { i18n } from "../i18n/store.svelte";
  import type { DeltaYearRange } from "../state/url-sync";

  interface Props {
    name: string;
    id: string;
    region: string;
    outcome: ScoreOutcome | null;
    deltaOutcome?: ScoreDeltaOutcome | null;
    deltaRange?: DeltaYearRange | null;
    mode: NormalizationMode;
    pinned?: boolean;
    x?: number;
    y?: number;
    onClose?: () => void;
  }

  let {
    name,
    id,
    region,
    outcome,
    deltaOutcome = null,
    deltaRange = null,
    mode,
    pinned = false,
    x = 0,
    y = 0,
    onClose,
  }: Props = $props();

  const displayName = $derived(i18n.countryName(id, name));
  const displayRegion = $derived(region ? i18n.regionName(region) : "");
  const deltaEps = $derived(mode === "ZScore" ? 0.005 : 0.05);

  function trendSymbol(trend: TrendDirection): string {
    switch (trend) {
      case "Improving":
        return i18n.m.drawer.trendImproving;
      case "Declining":
        return i18n.m.drawer.trendDeclining;
      case "Stable":
        return i18n.m.drawer.trendStable;
      case "Unknown":
        return i18n.m.drawer.trendUnknown;
    }
  }

  function formatScore(value: number, normMode: NormalizationMode): string {
    if (normMode === "ZScore") {
      return `${value >= 0 ? "+" : ""}${value.toFixed(2)}σ`;
    }
    return value.toFixed(1);
  }

  function formatDelta(value: number, normMode: NormalizationMode): string {
    const sign = value > 0 ? "+" : "";
    if (normMode === "ZScore") {
      return `${sign}${value.toFixed(2)}σ`;
    }
    return `${sign}${value.toFixed(1)}`;
  }

  function formatPct(ratio: number): string {
    return `${Math.round(ratio * 100)}%`;
  }

  function formatReason(outcomeVal: Extract<ScoreOutcome, { type: "InsufficientData" }>): string {
    switch (outcomeVal.reason.type) {
      case "CoverageBelowThreshold":
        return i18n.m.hover.reasonCoverage(
          formatPct(outcomeVal.reason.actual),
          formatPct(outcomeVal.reason.required),
        );
      case "NoValidClaims":
        return i18n.m.hover.reasonNoClaims;
      case "AllWeightsZero":
        return i18n.m.hover.reasonAllZero;
    }
  }

  const clampedStyle = $derived.by(() => {
    if (pinned) return "";
    const vw = typeof window !== "undefined" ? window.innerWidth : 1440;
    const vh = typeof window !== "undefined" ? window.innerHeight : 900;
    const cardW = 248;
    const cardH = 148;
    const left = Math.min(Math.max(12, x + 16), Math.max(12, vw - cardW - 12));
    const top = Math.min(Math.max(76, y + 16), Math.max(76, vh - cardH - 12));
    return `left:${left}px;top:${top}px;`;
  });
</script>

<div
  class="card glass-panel"
  class:pinned
  style={clampedStyle}
  role={pinned ? "region" : "status"}
  aria-label={displayName}
>
  <div class="card-head">
    <div class="title-block">
      <div class="country-row">
        <span class="country-name">{displayName}</span>
        <span class="iso-tag" dir="ltr">{id}</span>
      </div>
      {#if displayRegion}
        <span class="region">{displayRegion}</span>
      {/if}
    </div>
    {#if pinned && onClose}
      <button type="button" class="close-btn" onclick={onClose} aria-label={i18n.m.hover.closeAria}>
        ×
      </button>
    {/if}
  </div>

  {#if deltaRange}
    {#if deltaOutcome?.type === "Computed"}
      {@const d = deltaOutcome.delta}
      <div class="score-body">
        <div class="score-main">
          <span
            class="score-value tabular"
            class:delta-pos={d.delta > deltaEps}
            class:delta-neg={d.delta < -deltaEps}
            dir="ltr"
          >
            {formatDelta(d.delta, mode)}
          </span>
          <span class="trend-badge" dir="ltr">
            {i18n.m.delta.hoverFromTo(d.from_year, d.to_year)}
          </span>
        </div>

        <div class="metrics tabular two-col">
          <div class="metric">
            <span class="metric-label" dir="ltr">{d.from_year}</span>
            <span class="metric-val" dir="ltr">{formatScore(d.from_score, mode)}</span>
          </div>
          <div class="metric">
            <span class="metric-label" dir="ltr">{d.to_year}</span>
            <span class="metric-val" dir="ltr">{formatScore(d.to_score, mode)}</span>
          </div>
        </div>
      </div>
    {:else if deltaOutcome?.type === "InsufficientData"}
      <div class="insuf-body">
        <span class="insuf-badge">
          <span class="mini-hatch" aria-hidden="true"></span>
          {i18n.m.hover.insufficient}
        </span>
        <p class="insuf-reason">
          {formatReason({
            type: "InsufficientData",
            entity_id: deltaOutcome.entity_id,
            reason: deltaOutcome.reason,
          })}
        </p>
      </div>
    {:else}
      <div class="insuf-body">
        <span class="insuf-badge">{i18n.m.hover.noEntry}</span>
      </div>
    {/if}
  {:else if outcome?.type === "Computed"}
    <div class="score-body">
      <div class="score-main">
        <span class="score-value tabular" dir="ltr">{formatScore(outcome.score.overall_score, mode)}</span>
        <span
          class="trend-badge"
          class:improving={outcome.score.overall_trend === "Improving"}
          class:declining={outcome.score.overall_trend === "Declining"}
        >
          {trendSymbol(outcome.score.overall_trend)}
        </span>
      </div>

      <div class="metrics tabular" class:two-col={outcome.score.breakdowns.length === 0}>
        <div class="metric">
          <span class="metric-label">{i18n.m.hover.coverage}</span>
          <span class="metric-val">{formatPct(outcome.score.coverage_ratio)}</span>
        </div>
        <div class="metric">
          <span class="metric-label">{i18n.m.hover.freshness}</span>
          <span class="metric-val">{formatPct(outcome.score.freshness_score)}</span>
        </div>
        {#if outcome.score.breakdowns.length > 0}
          <div class="metric">
            <span class="metric-label">{i18n.m.hover.indicators}</span>
            <span class="metric-val">
              {outcome.score.breakdowns.filter((b) => b.raw_value !== null).length}/{outcome.score
                .breakdowns.length}
            </span>
          </div>
        {/if}
      </div>
    </div>
  {:else if outcome?.type === "InsufficientData"}
    <div class="insuf-body">
      <span class="insuf-badge">
        <span class="mini-hatch" aria-hidden="true"></span>
        {i18n.m.hover.insufficient}
      </span>
      <p class="insuf-reason">{formatReason(outcome)}</p>
    </div>
  {:else}
    <div class="insuf-body">
      <span class="insuf-badge">{i18n.m.hover.noEntry}</span>
    </div>
  {/if}
</div>

<style>
  .card {
    position: absolute;
    z-index: 25;
    width: 248px;
    padding: 12px 14px;
    border-radius: var(--radius-md);
    pointer-events: none;
  }

  .card.pinned {
    pointer-events: auto;
    top: 16px;
    inset-inline-end: 16px;
    width: 272px;
    border-color: var(--border-gold);
  }

  .card-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 8px;
    margin-bottom: 10px;
  }

  .title-block {
    min-width: 0;
  }

  .country-row {
    display: flex;
    align-items: baseline;
    gap: 6px;
  }

  .country-name {
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .iso-tag {
    font-family: var(--font-mono);
    font-size: 0.68rem;
    color: var(--accent-gold);
    background: rgba(217, 171, 86, 0.12);
    padding: 1px 5px;
    border-radius: 4px;
    flex-shrink: 0;
  }

  .region {
    display: block;
    font-size: 0.69rem;
    color: var(--text-muted);
    margin-top: 2px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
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
    font-size: 1rem;
    line-height: 1;
    display: grid;
    place-items: center;
    flex-shrink: 0;
  }

  .close-btn:hover {
    color: var(--text-primary);
    background: rgba(148, 163, 184, 0.18);
  }

  .score-main {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;
  }

  .score-value {
    font-size: 1.55rem;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: var(--text-primary);
  }

  .score-value.delta-pos {
    color: var(--accent-teal);
  }

  .score-value.delta-neg {
    color: #f39b92;
  }

  .trend-badge {
    font-size: 0.72rem;
    font-weight: 500;
    color: var(--text-secondary);
    padding: 2px 7px;
    border-radius: 999px;
    background: rgba(148, 163, 184, 0.1);
  }

  .trend-badge.improving {
    color: var(--accent-teal);
    background: rgba(79, 209, 181, 0.12);
  }

  .trend-badge.declining {
    color: var(--accent-warn);
    background: rgba(217, 130, 86, 0.14);
  }

  .metrics {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
    padding-top: 8px;
    border-top: 1px solid var(--border-subtle);
  }

  .metrics.two-col {
    grid-template-columns: repeat(2, 1fr);
  }

  .metric {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .metric-label {
    font-size: 0.64rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--text-muted);
  }

  .metric-val {
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--text-primary);
  }

  .insuf-body {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .insuf-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 0.76rem;
    font-weight: 600;
    color: var(--text-secondary);
  }

  .mini-hatch {
    width: 14px;
    height: 10px;
    border-radius: 2px;
    border: 1px solid rgba(148, 163, 184, 0.4);
    background-color: #162233;
    background-image: repeating-linear-gradient(
      -45deg,
      rgba(148, 168, 194, 0.55) 0px,
      rgba(148, 168, 194, 0.55) 2px,
      transparent 2px,
      transparent 5px
    );
  }

  .insuf-reason {
    margin: 0;
    font-size: 0.72rem;
    line-height: 1.35;
    color: var(--text-muted);
  }

  @media (max-width: 1160px) {
    .card.pinned {
      top: 132px;
      inset-inline-end: 16px;
    }
  }

  @media (max-width: 640px) {
    .card.pinned {
      top: auto;
      inset-inline: 10px;
      bottom: 116px;
      width: auto;
    }
  }
</style>
