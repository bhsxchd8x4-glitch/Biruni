<script lang="ts">
  import { i18n } from "../i18n/store.svelte";
  import type { DeltaYearRange } from "../state/url-sync";

  interface Props {
    years: number[];
    activeYear: number | null;
    playing: boolean;
    reducedMotion?: boolean;
    deltaRange?: DeltaYearRange | null;
    onSelectYear: (year: number | null) => void;
    onTogglePlay: () => void;
    onChangeDeltaRange?: (range: DeltaYearRange) => void;
    onExitDelta?: () => void;
  }

  let {
    years,
    activeYear,
    playing,
    reducedMotion = false,
    deltaRange = null,
    onSelectYear,
    onTogglePlay,
    onChangeDeltaRange,
    onExitDelta,
  }: Props = $props();

  const minYear = $derived(years[0] ?? 2016);
  const maxYear = $derived(years[years.length - 1] ?? 2025);
  const displayYear = $derived(activeYear ?? maxYear);
  const isHistorical = $derived(activeYear !== null);

  const validFromYears = $derived(
    deltaRange ? years.filter((y) => y < deltaRange.to) : [],
  );
  const validToYears = $derived(
    deltaRange ? years.filter((y) => y > deltaRange.from) : [],
  );

  const sliderIndex = $derived.by(() => {
    if (years.length === 0) return 0;
    if (activeYear === null) return years.length - 1;
    const idx = years.indexOf(activeYear);
    return idx >= 0 ? idx : years.length - 1;
  });

  function handleInput(e: Event): void {
    const idx = Number((e.currentTarget as HTMLInputElement).value);
    const chosen = years[idx];
    if (typeof chosen === "number") {
      onSelectYear(chosen);
    }
  }

  function handleFromChange(e: Event): void {
    if (!deltaRange || !onChangeDeltaRange) return;
    const nextFrom = Number((e.currentTarget as HTMLSelectElement).value);
    if (Number.isInteger(nextFrom) && nextFrom < deltaRange.to) {
      onChangeDeltaRange({ from: nextFrom, to: deltaRange.to });
    }
  }

  function handleToChange(e: Event): void {
    if (!deltaRange || !onChangeDeltaRange) return;
    const nextTo = Number((e.currentTarget as HTMLSelectElement).value);
    if (Number.isInteger(nextTo) && nextTo > deltaRange.from) {
      onChangeDeltaRange({ from: deltaRange.from, to: nextTo });
    }
  }
</script>

{#if years.length >= 2}
  {#if deltaRange}
    <section class="time-machine delta-bar glass-panel" aria-label={i18n.m.delta.barAria}>
      <span class="delta-badge" aria-hidden="true">Δ</span>

      <div class="delta-selects" dir="ltr">
        <select
          class="year-select tabular"
          aria-label={i18n.m.delta.fromYearAria}
          value={deltaRange.from}
          onchange={handleFromChange}
        >
          {#each validFromYears as y (y)}
            <option value={y}>{y}</option>
          {/each}
        </select>

        <span class="arrow" aria-hidden="true">→</span>

        <select
          class="year-select tabular"
          aria-label={i18n.m.delta.toYearAria}
          value={deltaRange.to}
          onchange={handleToChange}
        >
          {#each validToYears as y (y)}
            <option value={y}>{y}</option>
          {/each}
        </select>
      </div>

      {#if onExitDelta}
        <button
          type="button"
          class="latest-btn exit-delta-btn"
          title={i18n.m.delta.exitTitle}
          onclick={onExitDelta}
        >
          {i18n.m.delta.exitLabel}
        </button>
      {/if}
    </section>
  {:else}
    <section class="time-machine glass-panel" aria-label={i18n.m.timeMachine.barAria}>
    <button
      type="button"
      class="play-btn"
      class:playing
      aria-label={playing ? i18n.m.timeMachine.pauseAria : i18n.m.timeMachine.playAria}
      aria-pressed={playing}
      title={reducedMotion
        ? `${playing ? i18n.m.timeMachine.pauseAria : i18n.m.timeMachine.playAria} — ${i18n.m.a11y.reducedMotionHint}`
        : playing
          ? i18n.m.timeMachine.pauseAria
          : i18n.m.timeMachine.playAria}
      onclick={onTogglePlay}
    >
      {#if playing}
        <span aria-hidden="true">⏸</span>
      {:else}
        <span aria-hidden="true">▶</span>
      {/if}
    </button>

    <div class="track-wrap">
      <div class="track-top">
        <span class="year-readout tabular" class:historical={isHistorical} dir="ltr">
          {displayYear}
        </span>
        <span class="range-hint tabular" dir="ltr">
          {isHistorical ? i18n.m.timeMachine.windowHint(displayYear) : `${minYear}–${maxYear}`}
        </span>
      </div>

      <input
        type="range"
        class="year-slider"
        dir="ltr"
        min={0}
        max={years.length - 1}
        step="1"
        value={sliderIndex}
        aria-label={i18n.m.timeMachine.sliderAria}
        aria-valuetext={String(displayYear)}
        oninput={handleInput}
      />
    </div>

    <button
      type="button"
      class="latest-btn"
      class:active={!isHistorical}
      disabled={!isHistorical}
      title={i18n.m.timeMachine.latestTitle}
      onclick={() => onSelectYear(null)}
    >
      {i18n.m.timeMachine.latestLabel}
    </button>
  </section>
  {/if}
{/if}

<style>
  .time-machine {
    position: absolute;
    bottom: 42px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 16;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 12px;
    border-radius: var(--radius-md);
    width: min(390px, calc(100vw - 32px));
    border-color: rgba(217, 171, 86, 0.28);
  }

  .play-btn {
    appearance: none;
    border: 1px solid var(--border-gold);
    background: rgba(217, 171, 86, 0.14);
    color: var(--accent-gold);
    width: 30px;
    height: 30px;
    border-radius: 50%;
    cursor: pointer;
    display: grid;
    place-items: center;
    font-size: 0.72rem;
    flex-shrink: 0;
    transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
  }

  .play-btn:hover {
    background: rgba(217, 171, 86, 0.25);
  }

  .play-btn.playing {
    border-color: rgba(79, 209, 181, 0.6);
    background: rgba(79, 209, 181, 0.2);
    color: var(--accent-teal);
  }

  .track-wrap {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .track-top {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }

  .year-readout {
    font-family: var(--font-mono);
    font-size: 0.82rem;
    font-weight: 700;
    color: var(--text-primary);
    letter-spacing: 0.02em;
  }

  .year-readout.historical {
    color: var(--accent-gold);
  }

  .range-hint {
    font-size: 0.64rem;
    color: var(--text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .year-slider {
    width: 100%;
    height: 5px;
    margin: 2px 0 0;
    accent-color: var(--accent-gold);
    cursor: pointer;
  }

  .latest-btn {
    appearance: none;
    border: 1px solid var(--border-subtle);
    background: rgba(148, 163, 184, 0.08);
    color: var(--text-secondary);
    font-family: var(--font-sans);
    font-size: 0.69rem;
    font-weight: 600;
    padding: 4px 8px;
    border-radius: 7px;
    cursor: pointer;
    white-space: nowrap;
    flex-shrink: 0;
    transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
  }

  .latest-btn:hover:not(:disabled) {
    color: var(--text-primary);
    background: rgba(148, 163, 184, 0.18);
    border-color: var(--border-gold);
  }

  .latest-btn.active {
    border-color: rgba(79, 209, 181, 0.38);
    background: rgba(79, 209, 181, 0.12);
    color: var(--accent-teal);
    cursor: default;
  }

  .delta-bar {
    width: fit-content;
    min-width: 240px;
    max-width: calc(100vw - 32px);
    justify-content: center;
    border-color: rgba(79, 209, 181, 0.42);
  }

  .delta-badge {
    display: inline-grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    font-family: var(--font-mono);
    font-weight: 700;
    font-size: 0.8rem;
    color: var(--accent-teal);
    background: rgba(79, 209, 181, 0.16);
    border: 1px solid rgba(79, 209, 181, 0.42);
    flex-shrink: 0;
  }

  .delta-selects {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .year-select {
    appearance: auto;
    padding: 4px 8px;
    border-radius: 7px;
    border: 1px solid var(--border-subtle);
    background: rgba(10, 20, 34, 0.9);
    color: var(--text-primary);
    font-family: var(--font-mono);
    font-size: 0.78rem;
    font-weight: 600;
    cursor: pointer;
  }

  .arrow {
    color: var(--accent-gold);
    font-weight: 700;
    font-size: 0.82rem;
  }

  .exit-delta-btn {
    border-color: rgba(217, 171, 86, 0.45);
    color: var(--accent-gold);
  }

  @media (max-width: 1120px) {
    .time-machine {
      bottom: 84px;
      left: 16px;
      transform: none;
      width: min(360px, calc(100vw - 32px));
    }

    :global([dir="rtl"]) .time-machine {
      left: auto;
      right: 16px;
    }
  }

  @media (max-width: 640px) {
    .time-machine {
      bottom: 130px;
      left: 10px;
      right: 10px;
      width: auto;
      transform: none;
      padding: 6px 9px;
      gap: 8px;
    }

    :global([dir="rtl"]) .time-machine {
      left: 10px;
      right: 10px;
    }
  }
</style>
