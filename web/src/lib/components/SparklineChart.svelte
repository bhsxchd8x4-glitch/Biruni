<script lang="ts">
  import type { HistoricalPoint, TrendDirection } from "@biruni/schema";
  import { i18n } from "../i18n/store.svelte";

  interface Props {
    points: readonly HistoricalPoint[];
    unit: string;
    trend: TrendDirection;
    variant?: "inline" | "expanded";
    label?: string;
  }

  let {
    points,
    unit,
    trend,
    variant = "expanded",
    label = "",
  }: Props = $props();

  let activeIndex = $state<number | null>(null);

  const sortedPoints = $derived(
    [...points].sort((a, b) => a.year - b.year),
  );

  const dims = $derived(
    variant === "inline"
      ? { width: 58, height: 22, padX: 3, padY: 3 }
      : { width: 320, height: 96, padX: 10, padY: 12 },
  );

  const strokeColor = $derived(
    trend === "Improving"
      ? "#4fd1b5"
      : trend === "Declining"
        ? "#e87a6e"
        : "#d9ab56",
  );

  const stats = $derived.by(() => {
    if (sortedPoints.length === 0) return null;
    let minVal = sortedPoints[0]!.value;
    let maxVal = sortedPoints[0]!.value;
    let minYear = sortedPoints[0]!.year;
    let maxYear = sortedPoints[sortedPoints.length - 1]!.year;
    for (const pt of sortedPoints) {
      if (pt.value < minVal) minVal = pt.value;
      if (pt.value > maxVal) maxVal = pt.value;
    }
    const valSpan = maxVal - minVal;
    const yearSpan = Math.max(1, maxYear - minYear);
    return { minVal, maxVal, minYear, maxYear, valSpan, yearSpan };
  });

  const plotted = $derived.by(() => {
    if (!stats || sortedPoints.length === 0) return [];
    const usableW = dims.width - dims.padX * 2;
    const usableH = dims.height - dims.padY * 2;
    return sortedPoints.map((pt, idx) => {
      const x =
        sortedPoints.length === 1
          ? dims.padX + usableW / 2
          : dims.padX + ((pt.year - stats.minYear) / stats.yearSpan) * usableW;
      const normY =
        stats.valSpan > 1e-12
          ? (pt.value - stats.minVal) / stats.valSpan
          : 0.5;
      const y = dims.padY + usableH * (1 - normY);
      return { ...pt, x, y, idx };
    });
  });

  const polylinePoints = $derived(
    plotted.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" "),
  );

  const areaPath = $derived.by(() => {
    if (plotted.length < 2) return "";
    const first = plotted[0]!;
    const last = plotted[plotted.length - 1]!;
    const baseY = (dims.height - dims.padY).toFixed(1);
    const segments = plotted
      .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(" ");
    return `${segments} L${last.x.toFixed(1)},${baseY} L${first.x.toFixed(1)},${baseY} Z`;
  });

  const focusedPoint = $derived(
    activeIndex !== null && plotted[activeIndex]
      ? plotted[activeIndex]!
      : plotted.length > 0
        ? plotted[plotted.length - 1]!
        : null,
  );

  function formatValue(val: number): string {
    const abs = Math.abs(val);
    if (abs >= 1000) return i18n.formatNumber(val, 0);
    if (abs >= 10) return i18n.formatNumber(val, 1);
    return i18n.formatNumber(val, 2);
  }
</script>

{#if plotted.length >= 2 && stats}
  {#if variant === "inline"}
    <svg
      class="spark-inline"
      viewBox={`0 0 ${dims.width} ${dims.height}`}
      width={dims.width}
      height={dims.height}
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke={strokeColor}
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        points={polylinePoints}
      />
      {#if plotted.length > 0}
        {@const last = plotted[plotted.length - 1]!}
        <circle cx={last.x} cy={last.y} r="2.1" fill={strokeColor} />
      {/if}
    </svg>
  {:else}
    <div class="history-box">
      <div class="history-head">
        <span class="history-title">
          {i18n.m.drawer.historyTitle(stats.minYear, stats.maxYear)}
        </span>
        {#if focusedPoint}
          <span class="history-readout tabular" dir="ltr">
            <strong>{focusedPoint.year}</strong>: {formatValue(focusedPoint.value)}
            {i18n.indicatorUnit(unit)}
          </span>
        {/if}
      </div>

      <div class="svg-wrap" dir="ltr">
        <svg
          class="spark-expanded"
          viewBox={`0 0 ${dims.width} ${dims.height}`}
          role="img"
          aria-label={label
            ? `${label} (${stats.minYear}–${stats.maxYear})`
            : `${stats.minYear}–${stats.maxYear}`}
          onmouseleave={() => {
            activeIndex = null;
          }}
        >
          <line
            x1={dims.padX}
            y1={dims.padY}
            x2={dims.width - dims.padX}
            y2={dims.padY}
            class="grid-line"
          />
          <line
            x1={dims.padX}
            y1={dims.height / 2}
            x2={dims.width - dims.padX}
            y2={dims.height / 2}
            class="grid-line"
          />
          <line
            x1={dims.padX}
            y1={dims.height - dims.padY}
            x2={dims.width - dims.padX}
            y2={dims.height - dims.padY}
            class="grid-line"
          />

          {#if areaPath}
            <path d={areaPath} fill={strokeColor} fill-opacity="0.12" />
          {/if}

          <polyline
            fill="none"
            stroke={strokeColor}
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            points={polylinePoints}
          />

          {#each plotted as pt (pt.year)}
            {@const isFocused = focusedPoint?.year === pt.year}
            <circle
              cx={pt.x}
              cy={pt.y}
              r={isFocused ? 4.2 : 2.6}
              fill={isFocused ? "#ffffff" : strokeColor}
              stroke={strokeColor}
              stroke-width={isFocused ? 2 : 1}
              class="pt-dot"
            />
            <circle
              cx={pt.x}
              cy={pt.y}
              r="11"
              fill="transparent"
              role="button"
              tabindex="0"
              aria-label={`${pt.year}: ${formatValue(pt.value)} ${i18n.indicatorUnit(unit)}`}
              onmouseenter={() => {
                activeIndex = pt.idx;
              }}
              onfocus={() => {
                activeIndex = pt.idx;
              }}
              onclick={() => {
                activeIndex = pt.idx;
              }}
              onkeydown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  activeIndex = pt.idx;
                }
              }}
            />
          {/each}
        </svg>
      </div>

      <div class="history-foot tabular" dir="ltr">
        <span>{stats.minYear}</span>
        <span class="min-max">
          {i18n.m.drawer.historyMinMax(
            formatValue(stats.minVal),
            formatValue(stats.maxVal),
            plotted.length,
          )}
        </span>
        <span>{stats.maxYear}</span>
      </div>
    </div>
  {/if}
{/if}

<style>
  .spark-inline {
    display: inline-block;
    flex-shrink: 0;
    vertical-align: middle;
    opacity: 0.92;
  }

  .history-box {
    margin-bottom: 10px;
    padding: 8px 10px;
    border-radius: 8px;
    background: rgba(8, 16, 28, 0.55);
    border: 1px solid rgba(159, 176, 199, 0.14);
  }

  .history-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 6px;
    flex-wrap: wrap;
  }

  .history-title {
    font-size: 10.5px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--text-muted);
  }

  .history-readout {
    font-size: 11.5px;
    color: var(--text-primary);
  }

  .history-readout strong {
    color: var(--accent-gold);
    font-weight: 600;
  }

  .svg-wrap {
    width: 100%;
    overflow: hidden;
  }

  .spark-expanded {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
  }

  .grid-line {
    stroke: rgba(159, 176, 199, 0.14);
    stroke-width: 1;
    stroke-dasharray: 2 3;
  }

  .pt-dot {
    pointer-events: none;
    transition: r 0.1s ease;
  }

  .history-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-top: 4px;
    font-size: 10px;
    color: var(--text-muted);
  }

  .min-max {
    text-align: center;
    color: var(--text-secondary);
  }
</style>
