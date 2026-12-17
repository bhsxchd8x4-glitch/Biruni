<script lang="ts">
  import type {
    CountryMediaContext,
    Domain,
    HistoricalPoint,
    IndicatorBreakdown,
    IndicatorSpec,
    MediaOutletRecord,
    NormalizationMode,
    PolicyGoal,
    ScoreOutcome,
    TrendDirection,
  } from "@biruni/schema";
  import { fade } from "svelte/transition";
  import { trapModalFocus } from "../a11y/modal-focus";
  import type { EntityHistoryIndex } from "../core/snapshot-loader";
  import { i18n } from "../i18n/store.svelte";
  import type { SelectedCountry } from "../map/controller";
  import { MAX_COMPARE_COUNTRIES } from "../state/url-sync";
  import SparklineChart from "./SparklineChart.svelte";

  interface Props {
    compareIds: readonly string[];
    countries: readonly SelectedCountry[];
    detailsById: Map<string, ScoreOutcome>;
    indicators: readonly IndicatorSpec[];
    entityHistories: EntityHistoryIndex;
    mediaCountries: readonly CountryMediaContext[];
    mediaOutlets: readonly MediaOutletRecord[];
    policyGoals: readonly PolicyGoal[];
    normalization: NormalizationMode;
    shareCopied: boolean;
    onAddCountry: (id: string) => void;
    onRemoveCountry: (id: string) => void;
    onClearAll: () => void;
    onApplyQuickSet: (ids: readonly string[]) => void;
    onFocusCountry: (country: SelectedCountry) => void;
    onShareLink: () => void;
    onClose: () => void;
  }

  let {
    compareIds,
    countries,
    detailsById,
    indicators,
    entityHistories,
    mediaCountries,
    mediaOutlets,
    policyGoals,
    normalization,
    shareCopied,
    onAddCountry,
    onRemoveCountry,
    onClearAll,
    onApplyQuickSet,
    onFocusCountry,
    onShareLink,
    onClose,
  }: Props = $props();

  let searchQuery = $state("");
  let dropdownOpen = $state(false);

  const DOMAIN_ORDER: readonly Domain[] = [
    "QualityOfLife",
    "Economy",
    "Ecology",
    "RuleOfLawAndMedia",
  ];

  const QUICK_SETS: readonly { label: string; ids: readonly string[] }[] = [
    { label: "DEU · FRA · USA", ids: ["DEU", "FRA", "USA"] },
    { label: "CHE · NOR · JPN", ids: ["CHE", "NOR", "JPN"] },
    { label: "BRA · IND · ZAF", ids: ["BRA", "IND", "ZAF"] },
  ];

  const countryById = $derived.by(() => {
    const map = new Map<string, SelectedCountry>();
    for (const c of countries) map.set(c.id, c);
    return map;
  });

  const mediaByCountry = $derived.by(() => {
    const map = new Map<string, CountryMediaContext>();
    for (const m of mediaCountries) map.set(m.entity_id, m);
    return map;
  });

  const outletCountByCountry = $derived.by(() => {
    const map = new Map<string, number>();
    for (const o of mediaOutlets) {
      map.set(o.entity_id, (map.get(o.entity_id) ?? 0) + 1);
    }
    return map;
  });

  const goalCountByCountry = $derived.by(() => {
    const map = new Map<string, number>();
    for (const g of policyGoals) {
      map.set(g.entity_id, (map.get(g.entity_id) ?? 0) + 1);
    }
    return map;
  });

  const selectedEntries = $derived(
    compareIds.map((id) => {
      const country = countryById.get(id) ?? { id, name: id, region: "" };
      const outcome = detailsById.get(id) ?? null;
      const breakdowns = new Map<string, IndicatorBreakdown>();
      if (outcome?.type === "Computed") {
        for (const b of outcome.score.breakdowns) {
          breakdowns.set(b.indicator_id, b);
        }
      }
      return {
        id,
        country,
        displayName: i18n.countryName(id, country.name),
        outcome,
        breakdowns,
        history: entityHistories.get(id) ?? null,
        media: mediaByCountry.get(id) ?? null,
        outletCount: outletCountByCountry.get(id) ?? 0,
        goalCount: goalCountByCountry.get(id) ?? 0,
      };
    }),
  );

  const searchMatches = $derived.by(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const chosen = new Set(compareIds);
    return countries
      .filter((c) => {
        if (chosen.has(c.id)) return false;
        const localized = i18n.countryName(c.id, c.name).toLowerCase();
        return (
          localized.includes(q) ||
          c.name.toLowerCase().includes(q) ||
          c.id.toLowerCase().includes(q)
        );
      })
      .slice(0, 8);
  });

  function formatScore(val: number | null | undefined): string {
    if (typeof val !== "number") return "—";
    if (normalization === "ZScore") {
      return `${val >= 0 ? "+" : ""}${val.toFixed(2)}σ`;
    }
    return val.toFixed(1);
  }

  function formatRaw(val: number | null | undefined, unit: string): string {
    if (typeof val !== "number") return "—";
    const abs = Math.abs(val);
    const num =
      abs >= 1000
        ? i18n.formatNumber(val, 0)
        : abs >= 10
          ? i18n.formatNumber(val, 1)
          : i18n.formatNumber(val, 2);
    return `${num} ${i18n.indicatorUnit(unit)}`;
  }

  function formatPct(ratio: number | null | undefined): string {
    if (typeof ratio !== "number") return "—";
    return `${Math.round(ratio * 100)}%`;
  }

  function trendLabel(trend: TrendDirection): string {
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

  function trendArrow(trend: TrendDirection): string {
    switch (trend) {
      case "Improving":
        return "↗";
      case "Declining":
        return "↘";
      case "Stable":
        return "→";
      case "Unknown":
        return "·";
    }
  }

  function isHighest(values: Array<number | null>, idx: number): boolean {
    const mine = values[idx];
    if (mine === null || mine === undefined) return false;
    const valid = values.filter((v): v is number => typeof v === "number");
    if (valid.length < 2) return false;
    const max = Math.max(...valid);
    return Math.abs(mine - max) < 1e-9;
  }

  function pickCountry(id: string): void {
    onAddCountry(id);
    searchQuery = "";
    dropdownOpen = false;
  }

  function handleWindowKeydown(e: KeyboardEvent): void {
    if (e.key === "Escape") onClose();
  }
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<div
  class="backdrop"
  role="presentation"
  transition:fade={{ duration: 150 }}
  onclick={(e) => {
    if (e.target === e.currentTarget) onClose();
  }}
>
  <div
    class="modal glass-panel"
    role="dialog"
    aria-modal="true"
    aria-label={i18n.m.compare.dialogAria}
    tabindex="-1"
    use:trapModalFocus
  >
    <header class="modal-head">
      <div>
        <h2>{i18n.m.compare.title}</h2>
        <p class="subtitle">{i18n.m.compare.subtitle}</p>
      </div>
      <div class="head-controls">
        {#if compareIds.length > 0}
          <button
            type="button"
            class="pill-btn"
            class:copied={shareCopied}
            onclick={onShareLink}
          >
            {shareCopied ? i18n.m.compare.copiedBtn : i18n.m.compare.shareBtn}
          </button>
          <button type="button" class="pill-btn ghost" onclick={onClearAll}>
            {i18n.m.compare.clearAll}
          </button>
        {/if}
        <button
          type="button"
          class="close-btn"
          onclick={onClose}
          aria-label={i18n.m.compare.closeAria}
        >
          ×
        </button>
      </div>
    </header>

    <div class="picker-bar">
      <div class="selected-chips">
        {#each selectedEntries as entry (entry.id)}
          <span class="chip">
            <span class="chip-iso" dir="ltr">{entry.id}</span>
            <span>{entry.displayName}</span>
            <button
              type="button"
              class="chip-remove"
              aria-label={i18n.m.compare.removeAria(entry.displayName)}
              onclick={() => onRemoveCountry(entry.id)}
            >
              ×
            </button>
          </span>
        {/each}
      </div>

      {#if compareIds.length < MAX_COMPARE_COUNTRIES}
        <div class="search-wrap">
          <input
            type="search"
            class="search-input"
            bind:value={searchQuery}
            placeholder={i18n.m.compare.addPlaceholder}
            onfocus={() => {
              dropdownOpen = true;
            }}
            oninput={() => {
              dropdownOpen = true;
            }}
          />
          {#if dropdownOpen && searchMatches.length > 0}
            <ul class="dropdown" role="listbox">
              {#each searchMatches as match (match.id)}
                <li>
                  <button
                    type="button"
                    class="drop-item"
                    onclick={() => pickCountry(match.id)}
                  >
                    <span>{i18n.countryName(match.id, match.name)}</span>
                    <span class="drop-iso" dir="ltr">{match.id}</span>
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      {/if}

      <div class="quick-sets">
        <span class="quick-label">{i18n.m.compare.quickAddLabel}</span>
        {#each QUICK_SETS as preset (preset.label)}
          <button
            type="button"
            class="quick-btn"
            dir="ltr"
            onclick={() => onApplyQuickSet(preset.ids)}
          >
            {preset.label}
          </button>
        {/each}
      </div>
    </div>

    <div class="modal-body">
      {#if selectedEntries.length === 0}
        <div class="empty-state">
          <h3>{i18n.m.compare.emptyTitle}</h3>
          <p>{i18n.m.compare.emptyBody}</p>
        </div>
      {:else}
        {@const overallValues = selectedEntries.map((e) =>
          e.outcome?.type === "Computed" ? e.outcome.score.overall_score : null,
        )}

        <div class="table-scroll">
          <table class="compare-table">
            <thead>
              <tr>
                <th class="metric-col">{i18n.m.compare.addSlotHint(MAX_COMPARE_COUNTRIES)}</th>
                {#each selectedEntries as entry (entry.id)}
                  <th class="country-col">
                    <div class="col-head">
                      <div class="col-title">
                        <span class="col-name">{entry.displayName}</span>
                        <span class="col-iso" dir="ltr">{entry.id}</span>
                      </div>
                      <button
                        type="button"
                        class="link-btn"
                        onclick={() => {
                          onFocusCountry(entry.country);
                          onClose();
                        }}
                      >
                        {i18n.m.compare.focusCountryBtn}
                      </button>
                    </div>
                  </th>
                {/each}
              </tr>
            </thead>

            <tbody>
              <tr class="section-row">
                <td colspan={selectedEntries.length + 1}>{i18n.m.compare.sectionOverview}</td>
              </tr>

              <tr>
                <th scope="row">{i18n.m.compare.rowScore}</th>
                {#each selectedEntries as entry, idx (entry.id)}
                  <td
                    class="val-cell hero-cell tabular"
                    class:best={isHighest(overallValues, idx)}
                  >
                    {#if entry.outcome?.type === "Computed"}
                      <span dir="ltr">{formatScore(entry.outcome.score.overall_score)}</span>
                    {:else}
                      <span class="insuf-badge">{i18n.m.compare.insufficientShort}</span>
                    {/if}
                  </td>
                {/each}
              </tr>

              <tr>
                <th scope="row">{i18n.m.compare.rowTrend}</th>
                {#each selectedEntries as entry (entry.id)}
                  <td class="val-cell">
                    {#if entry.outcome?.type === "Computed"}
                      <span
                        class="trend-tag"
                        class:improving={entry.outcome.score.overall_trend === "Improving"}
                        class:declining={entry.outcome.score.overall_trend === "Declining"}
                      >
                        {trendLabel(entry.outcome.score.overall_trend)}
                      </span>
                    {:else}
                      —
                    {/if}
                  </td>
                {/each}
              </tr>

              <tr>
                <th scope="row">{i18n.m.compare.rowCoverage}</th>
                {#each selectedEntries as entry (entry.id)}
                  <td class="val-cell tabular">
                    <span dir="ltr">
                      {entry.outcome?.type === "Computed"
                        ? formatPct(entry.outcome.score.coverage_ratio)
                        : "—"}
                    </span>
                  </td>
                {/each}
              </tr>

              <tr>
                <th scope="row">{i18n.m.compare.rowFreshness}</th>
                {#each selectedEntries as entry (entry.id)}
                  <td class="val-cell tabular">
                    <span dir="ltr">
                      {entry.outcome?.type === "Computed"
                        ? formatPct(entry.outcome.score.freshness_score)
                        : "—"}
                    </span>
                  </td>
                {/each}
              </tr>

              <tr class="section-row">
                <td colspan={selectedEntries.length + 1}>{i18n.m.compare.sectionDomains}</td>
              </tr>

              {#each DOMAIN_ORDER as domain (domain)}
                {@const domValues = selectedEntries.map((e) =>
                  e.outcome?.type === "Computed"
                    ? (e.outcome.score.domain_scores[domain] ?? null)
                    : null,
                )}
                <tr>
                  <th scope="row">{i18n.m.domains[domain]}</th>
                  {#each selectedEntries as entry, idx (entry.id)}
                    <td
                      class="val-cell tabular"
                      class:best={isHighest(domValues, idx)}
                    >
                      <span dir="ltr">{formatScore(domValues[idx])}</span>
                    </td>
                  {/each}
                </tr>
              {/each}

              <tr class="section-row">
                <td colspan={selectedEntries.length + 1}>{i18n.m.compare.sectionIndicators}</td>
              </tr>

              {#each indicators as spec (spec.id)}
                {@const normValues = selectedEntries.map(
                  (e) => e.breakdowns.get(spec.id)?.normalized_score ?? null,
                )}
                <tr>
                  <th scope="row">
                    <div class="ind-th">
                      <span>{i18n.indicatorLabel(spec.id, spec.label)}</span>
                      <span class="ind-dom">{i18n.m.domains[spec.domain]}</span>
                    </div>
                  </th>
                  {#each selectedEntries as entry, idx (entry.id)}
                    {@const bd = entry.breakdowns.get(spec.id) ?? null}
                    {@const hist: HistoricalPoint[] = entry.history?.get(spec.id) ?? []}
                    <td
                      class="val-cell ind-cell tabular"
                      class:best={isHighest(normValues, idx)}
                    >
                      {#if bd && bd.raw_value !== null && bd.normalized_score !== null}
                        <div class="ind-top">
                          <span class="ind-score" dir="ltr">
                            {formatScore(bd.normalized_score)}
                          </span>
                          <span
                            class="mini-trend"
                            class:improving={bd.trend === "Improving"}
                            class:declining={bd.trend === "Declining"}
                            title={trendLabel(bd.trend)}
                          >
                            {trendArrow(bd.trend)}
                          </span>
                        </div>
                        <div class="ind-raw">
                          <span>{formatRaw(bd.raw_value, spec.unit)}</span>
                          {#if bd.observed_year !== null}
                            <span class="yr" dir="ltr">({bd.observed_year})</span>
                          {/if}
                        </div>
                        {#if hist.length >= 2}
                          <div class="ind-spark">
                            <SparklineChart
                              points={hist}
                              unit={spec.unit}
                              trend={bd.trend}
                              variant="inline"
                            />
                          </div>
                        {/if}
                      {:else}
                        <span class="muted-dash">—</span>
                      {/if}
                    </td>
                  {/each}
                </tr>
              {/each}

              <tr class="section-row">
                <td colspan={selectedEntries.length + 1}>{i18n.m.compare.sectionMedia}</td>
              </tr>

              <tr>
                <th scope="row">{i18n.m.compare.rowRsfPolitical}</th>
                {#each selectedEntries as entry (entry.id)}
                  <td class="val-cell tabular">
                    <span dir="ltr">
                      {entry.media?.political ? `${entry.media.political.score.toFixed(1)} / 100` : "—"}
                    </span>
                  </td>
                {/each}
              </tr>

              <tr>
                <th scope="row">{i18n.m.compare.rowRsfSafety}</th>
                {#each selectedEntries as entry (entry.id)}
                  <td class="val-cell tabular">
                    <span dir="ltr">
                      {entry.media?.safety ? `${entry.media.safety.score.toFixed(1)} / 100` : "—"}
                    </span>
                  </td>
                {/each}
              </tr>

              <tr>
                <th scope="row">{i18n.m.compare.rowPolicyGoals}</th>
                {#each selectedEntries as entry (entry.id)}
                  <td class="val-cell tabular"><span dir="ltr">{entry.goalCount}</span></td>
                {/each}
              </tr>

              <tr>
                <th scope="row">{i18n.m.compare.rowMediaOutlets}</th>
                {#each selectedEntries as entry (entry.id)}
                  <td class="val-cell tabular"><span dir="ltr">{entry.outletCount}</span></td>
                {/each}
              </tr>
            </tbody>
          </table>
        </div>
      {/if}
    </div>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 60;
    background: rgba(4, 10, 20, 0.72);
    backdrop-filter: blur(6px);
    display: grid;
    place-items: center;
    padding: 18px;
  }

  .modal {
    width: min(980px, 96vw);
    max-height: 90vh;
    display: flex;
    flex-direction: column;
    border-radius: var(--radius-lg);
    overflow: hidden;
  }

  .modal-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    padding: 16px 20px 12px;
    border-bottom: 1px solid var(--border-subtle);
    flex-shrink: 0;
  }

  .modal-head h2 {
    margin: 0;
    font-size: 1.08rem;
    color: var(--text-primary);
  }

  .subtitle {
    margin: 4px 0 0;
    font-size: 0.78rem;
    color: var(--text-muted);
  }

  .head-controls {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  .pill-btn {
    appearance: none;
    border: 1px solid var(--border-subtle);
    background: rgba(217, 171, 86, 0.14);
    color: var(--accent-gold);
    font-family: var(--font-sans);
    font-size: 0.75rem;
    font-weight: 600;
    padding: 5px 11px;
    border-radius: 8px;
    cursor: pointer;
  }

  .pill-btn.ghost {
    background: rgba(148, 163, 184, 0.08);
    color: var(--text-secondary);
  }

  .pill-btn.copied {
    color: var(--accent-teal);
    border-color: rgba(79, 209, 181, 0.45);
    background: rgba(79, 209, 181, 0.12);
  }

  .close-btn {
    appearance: none;
    border: 1px solid var(--border-subtle);
    background: rgba(148, 163, 184, 0.08);
    color: var(--text-secondary);
    width: 30px;
    height: 30px;
    border-radius: 8px;
    font-size: 1.15rem;
    cursor: pointer;
  }

  .picker-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    padding: 10px 20px;
    border-bottom: 1px solid var(--border-subtle);
    background: rgba(8, 16, 28, 0.45);
    flex-shrink: 0;
  }

  .selected-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 8px;
    border-radius: 999px;
    background: rgba(79, 209, 181, 0.12);
    border: 1px solid rgba(79, 209, 181, 0.35);
    color: var(--text-primary);
    font-size: 0.76rem;
  }

  .chip-iso {
    font-family: var(--font-mono);
    font-size: 0.68rem;
    color: var(--accent-gold);
  }

  .chip-remove {
    appearance: none;
    border: none;
    background: transparent;
    color: var(--text-secondary);
    cursor: pointer;
    font-size: 0.9rem;
    line-height: 1;
    padding: 0 2px;
  }

  .search-wrap {
    position: relative;
    min-width: 210px;
  }

  .search-input {
    width: 100%;
    padding: 6px 10px;
    border-radius: 8px;
    border: 1px solid var(--border-subtle);
    background: rgba(10, 20, 34, 0.85);
    color: var(--text-primary);
    font-family: var(--font-sans);
    font-size: 0.78rem;
  }

  .dropdown {
    position: absolute;
    top: calc(100% + 4px);
    inset-inline-start: 0;
    inset-inline-end: 0;
    z-index: 20;
    list-style: none;
    margin: 0;
    padding: 4px;
    border-radius: 10px;
    background: #0d1a2d;
    border: 1px solid var(--border-subtle);
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.5);
  }

  .drop-item {
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 6px 8px;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--text-primary);
    font-family: var(--font-sans);
    font-size: 0.78rem;
    cursor: pointer;
    text-align: start;
  }

  .drop-item:hover {
    background: rgba(79, 209, 181, 0.14);
  }

  .drop-iso {
    font-family: var(--font-mono);
    font-size: 0.68rem;
    color: var(--accent-gold);
  }

  .quick-sets {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    margin-inline-start: auto;
  }

  .quick-label {
    font-size: 0.72rem;
    color: var(--text-muted);
  }

  .quick-btn {
    appearance: none;
    border: 1px solid var(--border-subtle);
    background: rgba(148, 163, 184, 0.08);
    color: var(--text-secondary);
    font-family: var(--font-mono);
    font-size: 0.69rem;
    padding: 3px 8px;
    border-radius: 6px;
    cursor: pointer;
  }

  .quick-btn:hover {
    color: var(--text-primary);
    border-color: rgba(217, 171, 86, 0.45);
  }

  .modal-body {
    flex: 1;
    overflow: auto;
    padding: 0 20px 20px;
  }

  .empty-state {
    padding: 44px 16px;
    text-align: center;
    max-width: 520px;
    margin: 0 auto;
  }

  .empty-state h3 {
    margin: 0 0 8px;
    font-size: 0.98rem;
    color: var(--text-primary);
  }

  .empty-state p {
    margin: 0;
    font-size: 0.82rem;
    color: var(--text-secondary);
    line-height: 1.5;
  }

  .table-scroll {
    overflow-x: auto;
    margin-top: 12px;
  }

  .compare-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.8rem;
  }

  .compare-table th,
  .compare-table td {
    padding: 9px 10px;
    border-bottom: 1px solid rgba(148, 163, 184, 0.12);
    vertical-align: middle;
    text-align: start;
  }

  .compare-table thead th {
    position: sticky;
    top: 0;
    z-index: 2;
    background: rgba(11, 21, 36, 0.96);
    border-bottom: 1px solid var(--border-subtle);
  }

  .metric-col {
    min-width: 195px;
    font-size: 0.72rem;
    font-weight: 500;
    color: var(--text-muted);
  }

  .country-col {
    min-width: 170px;
  }

  .col-head {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .col-title {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .col-name {
    font-weight: 700;
    color: var(--text-primary);
    font-size: 0.86rem;
  }

  .col-iso {
    font-family: var(--font-mono);
    font-size: 0.66rem;
    color: var(--accent-gold);
    background: rgba(217, 171, 86, 0.14);
    padding: 1px 5px;
    border-radius: 4px;
  }

  .link-btn {
    align-self: flex-start;
    appearance: none;
    border: none;
    background: transparent;
    padding: 0;
    color: var(--accent-teal);
    font-family: var(--font-sans);
    font-size: 0.71rem;
    cursor: pointer;
    text-decoration: underline;
  }

  .section-row td {
    padding-top: 14px;
    padding-bottom: 6px;
    font-size: 0.7rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--accent-gold);
    background: rgba(217, 171, 86, 0.06);
  }

  tbody th[scope="row"] {
    font-weight: 500;
    color: var(--text-secondary);
  }

  .val-cell {
    color: var(--text-primary);
  }

  .val-cell.best {
    background: rgba(79, 209, 181, 0.09);
  }

  .hero-cell {
    font-size: 1.05rem;
    font-weight: 700;
  }

  .insuf-badge {
    font-size: 0.72rem;
    font-weight: 500;
    color: var(--text-muted);
  }

  .trend-tag {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 7px;
    border-radius: 999px;
    font-size: 0.72rem;
    background: rgba(148, 163, 184, 0.14);
    color: var(--text-secondary);
  }

  .trend-tag.improving {
    background: rgba(79, 209, 181, 0.16);
    color: var(--accent-teal);
  }

  .trend-tag.declining {
    background: rgba(232, 122, 110, 0.16);
    color: #f39b92;
  }

  .ind-th {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .ind-dom {
    font-size: 0.67rem;
    color: var(--text-muted);
  }

  .ind-cell {
    vertical-align: top;
  }

  .ind-top {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .ind-score {
    font-weight: 700;
    color: var(--text-primary);
  }

  .mini-trend {
    font-size: 0.75rem;
    color: var(--text-muted);
  }

  .mini-trend.improving {
    color: var(--accent-teal);
  }

  .mini-trend.declining {
    color: #f39b92;
  }

  .ind-raw {
    margin-top: 2px;
    font-size: 0.72rem;
    color: var(--text-secondary);
  }

  .yr {
    color: var(--text-muted);
    margin-inline-start: 3px;
  }

  .ind-spark {
    margin-top: 4px;
  }

  .muted-dash {
    color: var(--text-muted);
  }
</style>
