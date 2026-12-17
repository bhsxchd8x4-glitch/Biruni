<script lang="ts">
  import type {
    Domain,
    NormalizationMode,
    ScoreOutcome,
    TrendDirection,
    WeightProfile,
  } from "@biruni/schema";
  import { fade } from "svelte/transition";
  import { trapModalFocus } from "../a11y/modal-focus";
  import { i18n } from "../i18n/store.svelte";
  import type { SelectedCountry } from "../map/controller";
  import { MAX_COMPARE_COUNTRIES } from "../state/url-sync";

  interface Props {
    countries: readonly SelectedCountry[];
    outcomeById: Map<string, ScoreOutcome>;
    profile: WeightProfile;
    snapshotId: string;
    worldDataSha256: string;
    compareIds: readonly string[];
    onToggleCompare: (id: string) => void;
    onSelectCountry: (country: SelectedCountry) => void;
    onClose: () => void;
  }

  let {
    countries,
    outcomeById,
    profile,
    snapshotId,
    worldDataSha256,
    compareIds,
    onToggleCompare,
    onSelectCountry,
    onClose,
  }: Props = $props();

  type SortKey =
    | "score"
    | "QualityOfLife"
    | "Economy"
    | "Ecology"
    | "RuleOfLawAndMedia"
    | "trend"
    | "coverage"
    | "name";

  const DOMAIN_KEYS: readonly Domain[] = [
    "QualityOfLife",
    "Economy",
    "Ecology",
    "RuleOfLawAndMedia",
  ];

  let query = $state("");
  let selectedRegion = $state<string>("ALL");
  let onlyScored = $state<boolean>(true);
  let sortKey = $state<SortKey>("score");
  let sortDir = $state<"desc" | "asc">("desc");

  const compareSet = $derived(new Set(compareIds));
  const compareFull = $derived(compareIds.length >= MAX_COMPARE_COUNTRIES);
  const normalization: NormalizationMode = $derived(profile.normalization);

  const availableRegions = $derived.by(() => {
    const regions = new Set<string>();
    for (const c of countries) {
      if (c.region) regions.add(c.region);
    }
    return Array.from(regions).sort((a, b) =>
      i18n.regionName(a).localeCompare(i18n.regionName(b)),
    );
  });

  function trendRank(trend: TrendDirection | null): number {
    switch (trend) {
      case "Improving":
        return 3;
      case "Stable":
        return 2;
      case "Declining":
        return 1;
      default:
        return 0;
    }
  }

  interface RankingRow {
    country: SelectedCountry;
    displayName: string;
    displayRegion: string;
    outcome: ScoreOutcome | null;
    computed: boolean;
    overallScore: number | null;
    trend: TrendDirection | null;
    coverage: number | null;
    freshness: number | null;
    domains: Record<Domain, number | null>;
    globalRank: number | null;
  }

  const allRows = $derived.by((): RankingRow[] => {
    const raw: RankingRow[] = countries.map((country) => {
      const outcome = outcomeById.get(country.id) ?? null;
      if (outcome?.type === "Computed") {
        const s = outcome.score;
        return {
          country,
          displayName: i18n.countryName(country.id, country.name),
          displayRegion: country.region ? i18n.regionName(country.region) : "",
          outcome,
          computed: true,
          overallScore: s.overall_score,
          trend: s.overall_trend,
          coverage: s.coverage_ratio,
          freshness: s.freshness_score,
          domains: {
            QualityOfLife: s.domain_scores.QualityOfLife ?? null,
            Economy: s.domain_scores.Economy ?? null,
            Ecology: s.domain_scores.Ecology ?? null,
            RuleOfLawAndMedia: s.domain_scores.RuleOfLawAndMedia ?? null,
          },
          globalRank: null,
        };
      }
      return {
        country,
        displayName: i18n.countryName(country.id, country.name),
        displayRegion: country.region ? i18n.regionName(country.region) : "",
        outcome,
        computed: false,
        overallScore: null,
        trend: null,
        coverage: null,
        freshness: null,
        domains: {
          QualityOfLife: null,
          Economy: null,
          Ecology: null,
          RuleOfLawAndMedia: null,
        },
        globalRank: null,
      };
    });

    // Assign stable global rank by overall MoonBit score (descending)
    const scoredSorted = raw
      .filter((r) => r.computed && r.overallScore !== null)
      .sort((a, b) => (b.overallScore ?? -Infinity) - (a.overallScore ?? -Infinity));
    scoredSorted.forEach((row, index) => {
      row.globalRank = index + 1;
    });

    return raw;
  });

  const filteredSortedRows = $derived.by(() => {
    const q = query.trim().toLowerCase();
    const filtered = allRows.filter((row) => {
      if (onlyScored && !row.computed) return false;
      if (selectedRegion !== "ALL" && row.country.region !== selectedRegion) return false;
      if (!q) return true;
      return (
        row.displayName.toLowerCase().includes(q) ||
        row.country.name.toLowerCase().includes(q) ||
        row.country.id.toLowerCase().includes(q) ||
        row.displayRegion.toLowerCase().includes(q)
      );
    });

    const mult = sortDir === "desc" ? -1 : 1;
    return [...filtered].sort((a, b) => {
      if (sortKey === "name") {
        return a.displayName.localeCompare(b.displayName) * mult;
      }
      const getNumeric = (r: RankingRow): number | null => {
        switch (sortKey) {
          case "score":
            return r.overallScore;
          case "trend":
            return r.computed ? trendRank(r.trend) : null;
          case "coverage":
            return r.coverage;
          case "QualityOfLife":
          case "Economy":
          case "Ecology":
          case "RuleOfLawAndMedia":
            return r.domains[sortKey];
          default:
            return null;
        }
      };
      const av = getNumeric(a);
      const bv = getNumeric(b);
      if (av === null && bv === null) return a.displayName.localeCompare(b.displayName);
      if (av === null) return 1;
      if (bv === null) return -1;
      if (av === bv) return a.displayName.localeCompare(b.displayName);
      return (av - bv) * mult;
    });
  });

  function toggleSort(key: SortKey): void {
    if (sortKey === key) {
      sortDir = sortDir === "desc" ? "asc" : "desc";
    } else {
      sortKey = key;
      sortDir = key === "name" ? "asc" : "desc";
    }
  }

  function ariaSortFor(key: SortKey): "ascending" | "descending" | "none" {
    if (sortKey !== key) return "none";
    return sortDir === "asc" ? "ascending" : "descending";
  }

  function sortIndicator(key: SortKey): string {
    if (sortKey !== key) return "";
    return sortDir === "desc" ? " ↓" : " ↑";
  }

  function formatScore(val: number | null): string {
    if (val === null) return "—";
    if (normalization === "ZScore") {
      return `${val >= 0 ? "+" : ""}${val.toFixed(2)}σ`;
    }
    return val.toFixed(1);
  }

  function formatPct(val: number | null): string {
    if (val === null) return "—";
    return `${Math.round(val * 100)}%`;
  }

  function trendArrow(trend: TrendDirection | null): string {
    switch (trend) {
      case "Improving":
        return "↗";
      case "Declining":
        return "↘";
      case "Stable":
        return "→";
      default:
        return "·";
    }
  }

  function trendLabel(trend: TrendDirection | null): string {
    switch (trend) {
      case "Improving":
        return i18n.m.drawer.trendImproving;
      case "Declining":
        return i18n.m.drawer.trendDeclining;
      case "Stable":
        return i18n.m.drawer.trendStable;
      default:
        return i18n.m.drawer.trendUnknown;
    }
  }

  function csvEscape(value: string | number | null): string {
    if (value === null || value === undefined) return "";
    const str = String(value);
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function triggerDownload(filename: string, content: string, mime: string): void {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportCsv(): void {
    const header = [
      "global_rank",
      "iso3",
      "country",
      "region",
      "status",
      "overall_score",
      "normalization",
      "aggregation",
      "trend",
      "coverage_ratio",
      "freshness_score",
      "domain_quality_of_life",
      "domain_economy",
      "domain_ecology",
      "domain_rule_of_law_and_media",
      "profile_id",
      "snapshot_id",
      "world_data_sha256",
    ];
    const lines = [header.join(",")];
    for (const row of filteredSortedRows) {
      lines.push(
        [
          row.globalRank,
          row.country.id,
          row.displayName,
          row.country.region,
          row.computed ? "Computed" : "InsufficientData",
          row.overallScore !== null ? row.overallScore.toFixed(4) : "",
          profile.normalization,
          profile.aggregation,
          row.trend ?? "",
          row.coverage !== null ? row.coverage.toFixed(4) : "",
          row.freshness !== null ? row.freshness.toFixed(4) : "",
          row.domains.QualityOfLife !== null ? row.domains.QualityOfLife.toFixed(4) : "",
          row.domains.Economy !== null ? row.domains.Economy.toFixed(4) : "",
          row.domains.Ecology !== null ? row.domains.Ecology.toFixed(4) : "",
          row.domains.RuleOfLawAndMedia !== null ? row.domains.RuleOfLawAndMedia.toFixed(4) : "",
          profile.profile_id,
          snapshotId,
          worldDataSha256,
        ]
          .map(csvEscape)
          .join(","),
      );
    }
    const stamp = snapshotId.slice(0, 10);
    triggerDownload(
      `biruni-rankings-${profile.profile_id}-${stamp}.csv`,
      `${lines.join("\r\n")}\r\n`,
      "text/csv;charset=utf-8",
    );
  }

  function exportJson(): void {
    const payload = {
      exported_at_utc: new Date().toISOString(),
      snapshot_id: snapshotId,
      world_data_sha256: worldDataSha256,
      profile,
      filters: {
        region: selectedRegion,
        only_scored: onlyScored,
        query: query.trim() || null,
        sort_key: sortKey,
        sort_dir: sortDir,
      },
      row_count: filteredSortedRows.length,
      rows: filteredSortedRows.map((row) => ({
        global_rank: row.globalRank,
        iso3: row.country.id,
        country: row.displayName,
        region: row.country.region,
        status: row.computed ? "Computed" : "InsufficientData",
        overall_score: row.overallScore,
        trend: row.trend,
        coverage_ratio: row.coverage,
        freshness_score: row.freshness,
        domain_scores: row.domains,
      })),
    };
    const stamp = snapshotId.slice(0, 10);
    triggerDownload(
      `biruni-rankings-${profile.profile_id}-${stamp}.json`,
      `${JSON.stringify(payload, null, 2)}\n`,
      "application/json;charset=utf-8",
    );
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
    aria-label={i18n.m.rankings.dialogAria}
    tabindex="-1"
    use:trapModalFocus
  >
    <header class="modal-head">
      <div>
        <h2>{i18n.m.rankings.title}</h2>
        <p class="subtitle" aria-live="polite">
          {i18n.m.rankings.subtitle(filteredSortedRows.length, countries.length)}
        </p>
      </div>
      <div class="head-controls">
        <button type="button" class="export-btn" onclick={exportCsv}>
          ↓ {i18n.m.rankings.exportCsv}
        </button>
        <button type="button" class="export-btn" onclick={exportJson}>
          ↓ {i18n.m.rankings.exportJson}
        </button>
        <button
          type="button"
          class="close-btn"
          onclick={onClose}
          aria-label={i18n.m.rankings.closeAria}
        >
          ×
        </button>
      </div>
    </header>

    <div class="toolbar">
      <input
        type="search"
        class="filter-input"
        bind:value={query}
        placeholder={i18n.m.rankings.searchPlaceholder}
      />

      <select class="select-input" bind:value={selectedRegion} aria-label={i18n.m.rankings.colRegion}>
        <option value="ALL">{i18n.m.rankings.regionAll}</option>
        {#each availableRegions as reg (reg)}
          <option value={reg}>{i18n.regionName(reg)}</option>
        {/each}
      </select>

      <select class="select-input" bind:value={sortKey} aria-label={i18n.m.rankings.sortLabel}>
        <option value="score">{i18n.m.rankings.sortScore}</option>
        {#each DOMAIN_KEYS as dom (dom)}
          <option value={dom}>{i18n.m.domains[dom]}</option>
        {/each}
        <option value="trend">{i18n.m.rankings.sortTrend}</option>
        <option value="coverage">{i18n.m.rankings.sortCoverage}</option>
        <option value="name">{i18n.m.rankings.sortName}</option>
      </select>

      <button
        type="button"
        class="dir-btn"
        onclick={() => {
          sortDir = sortDir === "desc" ? "asc" : "desc";
        }}
        title={sortDir === "desc" ? "Descending" : "Ascending"}
      >
        {sortDir === "desc" ? "↓" : "↑"}
      </button>

      <label class="toggle-check">
        <input type="checkbox" bind:checked={onlyScored} />
        <span>{i18n.m.rankings.onlyScoredLabel}</span>
      </label>
    </div>

    <div class="table-wrap">
      {#if filteredSortedRows.length === 0}
        <p class="empty-msg">{i18n.m.rankings.emptyResult}</p>
      {:else}
        <table class="rank-table tabular">
          <thead>
            <tr>
              <th class="col-rank">{i18n.m.rankings.colRank}</th>
              <th aria-sort={ariaSortFor("name")}>
                <button type="button" class="th-btn" class:sorted={sortKey === "name"} onclick={() => toggleSort("name")}>
                  {i18n.m.rankings.colCountry}{sortIndicator("name")}
                </button>
              </th>
              <th class="hide-mobile">{i18n.m.rankings.colRegion}</th>
              <th aria-sort={ariaSortFor("score")}>
                <button type="button" class="th-btn" class:sorted={sortKey === "score"} onclick={() => toggleSort("score")}>
                  {i18n.m.rankings.colScore}{sortIndicator("score")}
                </button>
              </th>
              <th class="hide-mobile" aria-sort={ariaSortFor("QualityOfLife")}>
                <button type="button" class="th-btn" class:sorted={sortKey === "QualityOfLife"} onclick={() => toggleSort("QualityOfLife")}>
                  {i18n.m.domains.QualityOfLife}{sortIndicator("QualityOfLife")}
                </button>
              </th>
              <th class="hide-mobile" aria-sort={ariaSortFor("Economy")}>
                <button type="button" class="th-btn" class:sorted={sortKey === "Economy"} onclick={() => toggleSort("Economy")}>
                  {i18n.m.domains.Economy}{sortIndicator("Economy")}
                </button>
              </th>
              <th class="hide-mobile" aria-sort={ariaSortFor("Ecology")}>
                <button type="button" class="th-btn" class:sorted={sortKey === "Ecology"} onclick={() => toggleSort("Ecology")}>
                  {i18n.m.domains.Ecology}{sortIndicator("Ecology")}
                </button>
              </th>
              <th class="hide-mobile" aria-sort={ariaSortFor("RuleOfLawAndMedia")}>
                <button type="button" class="th-btn" class:sorted={sortKey === "RuleOfLawAndMedia"} onclick={() => toggleSort("RuleOfLawAndMedia")}>
                  {i18n.m.domains.RuleOfLawAndMedia}{sortIndicator("RuleOfLawAndMedia")}
                </button>
              </th>
              <th aria-sort={ariaSortFor("trend")}>
                <button type="button" class="th-btn" class:sorted={sortKey === "trend"} onclick={() => toggleSort("trend")}>
                  {i18n.m.rankings.colTrend}{sortIndicator("trend")}
                </button>
              </th>
              <th class="hide-mobile" aria-sort={ariaSortFor("coverage")}>
                <button type="button" class="th-btn" class:sorted={sortKey === "coverage"} onclick={() => toggleSort("coverage")}>
                  {i18n.m.rankings.colCoverage}{sortIndicator("coverage")}
                </button>
              </th>
              <th class="col-act">{i18n.m.rankings.colCompare}</th>
            </tr>
          </thead>
          <tbody>
            {#each filteredSortedRows as row (row.country.id)}
              {@const isCompared = compareSet.has(row.country.id)}
              <tr class:insuf-row={!row.computed}>
                <td class="col-rank"><span dir="ltr">{row.globalRank ?? "—"}</span></td>
                <td>
                  <button
                    type="button"
                    class="country-link"
                    onclick={() => {
                      onSelectCountry(row.country);
                      onClose();
                    }}
                  >
                    <span class="c-name">{row.displayName}</span>
                    <span class="c-iso" dir="ltr">{row.country.id}</span>
                  </button>
                </td>
                <td class="region-cell hide-mobile">{row.displayRegion}</td>
                <td class="score-cell"><span dir="ltr">{formatScore(row.overallScore)}</span></td>
                <td class="dom-cell hide-mobile"><span dir="ltr">{formatScore(row.domains.QualityOfLife)}</span></td>
                <td class="dom-cell hide-mobile"><span dir="ltr">{formatScore(row.domains.Economy)}</span></td>
                <td class="dom-cell hide-mobile"><span dir="ltr">{formatScore(row.domains.Ecology)}</span></td>
                <td class="dom-cell hide-mobile"><span dir="ltr">{formatScore(row.domains.RuleOfLawAndMedia)}</span></td>
                <td>
                  {#if row.computed}
                    <span
                      class="trend-badge"
                      class:improving={row.trend === "Improving"}
                      class:declining={row.trend === "Declining"}
                      title={trendLabel(row.trend)}
                    >
                      {trendArrow(row.trend)}
                    </span>
                  {:else}
                    —
                  {/if}
                </td>
                <td class="hide-mobile"><span dir="ltr">{formatPct(row.coverage)}</span></td>
                <td class="col-act">
                  <button
                    type="button"
                    class="cmp-mini-btn"
                    class:active={isCompared}
                    disabled={!isCompared && compareFull}
                    onclick={() => onToggleCompare(row.country.id)}
                    title={!isCompared && compareFull
                      ? i18n.m.drawer.compareFull
                      : i18n.m.controls.compareTitle}
                  >
                    {isCompared ? "✓" : "+"}
                  </button>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </div>

    <footer class="modal-foot">
      {i18n.m.rankings.reproFoot(snapshotId, worldDataSha256.slice(0, 10))}
    </footer>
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
    width: min(1240px, 96vw);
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
    flex-wrap: wrap;
  }

  .export-btn {
    appearance: none;
    border: 1px solid rgba(79, 209, 181, 0.4);
    background: rgba(79, 209, 181, 0.12);
    color: var(--accent-teal);
    font-family: var(--font-sans);
    font-size: 0.75rem;
    font-weight: 600;
    padding: 5px 11px;
    border-radius: 8px;
    cursor: pointer;
  }

  .export-btn:hover {
    background: rgba(79, 209, 181, 0.22);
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

  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    padding: 10px 20px;
    border-bottom: 1px solid var(--border-subtle);
    background: rgba(8, 16, 28, 0.45);
    flex-shrink: 0;
  }

  .filter-input,
  .select-input {
    padding: 6px 10px;
    border-radius: 8px;
    border: 1px solid var(--border-subtle);
    background: rgba(10, 20, 34, 0.85);
    color: var(--text-primary);
    font-family: var(--font-sans);
    font-size: 0.78rem;
  }

  .filter-input {
    min-width: 190px;
    flex: 1 1 190px;
  }

  .dir-btn {
    appearance: none;
    border: 1px solid var(--border-subtle);
    background: rgba(148, 163, 184, 0.1);
    color: var(--text-primary);
    width: 30px;
    height: 30px;
    border-radius: 8px;
    cursor: pointer;
    font-size: 0.88rem;
  }

  .toggle-check {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 0.77rem;
    color: var(--text-secondary);
    cursor: pointer;
    margin-inline-start: auto;
  }

  .table-wrap {
    flex: 1;
    overflow: auto;
    padding: 0 12px 12px;
  }

  .empty-msg {
    text-align: center;
    padding: 40px 16px;
    color: var(--text-muted);
    font-size: 0.84rem;
  }

  .rank-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.77rem;
  }

  .rank-table th,
  .rank-table td {
    padding: 7px 6px;
    border-bottom: 1px solid rgba(148, 163, 184, 0.11);
    text-align: start;
    white-space: nowrap;
  }

  .rank-table thead th {
    position: sticky;
    top: 0;
    z-index: 2;
    background: rgba(11, 21, 36, 0.96);
    border-bottom: 1px solid var(--border-subtle);
    font-size: 0.72rem;
    color: var(--text-muted);
    font-weight: 600;
  }

  .th-btn {
    appearance: none;
    border: none;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
    padding: 0;
  }

  .th-btn:hover {
    color: var(--text-primary);
  }

  .th-btn.sorted {
    color: var(--accent-gold);
  }

  .rank-table tbody tr:hover {
    background: rgba(148, 163, 184, 0.06);
  }

  .insuf-row {
    opacity: 0.62;
  }

  .col-rank {
    width: 44px;
    color: var(--text-muted);
    font-family: var(--font-mono);
    font-size: 0.74rem;
  }

  .country-link {
    appearance: none;
    border: none;
    background: transparent;
    color: var(--text-primary);
    font-family: var(--font-sans);
    font-size: 0.8rem;
    cursor: pointer;
    padding: 0;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    text-align: start;
  }

  .country-link:hover .c-name {
    color: var(--accent-teal);
    text-decoration: underline;
  }

  .c-name {
    font-weight: 600;
  }

  .c-iso {
    font-family: var(--font-mono);
    font-size: 0.66rem;
    color: var(--accent-gold);
    background: rgba(217, 171, 86, 0.12);
    padding: 1px 4px;
    border-radius: 4px;
  }

  .region-cell {
    color: var(--text-muted);
    font-size: 0.73rem;
    max-width: 145px;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .score-cell {
    font-weight: 700;
    color: var(--text-primary);
  }

  .dom-cell {
    color: var(--text-secondary);
  }

  .trend-badge {
    display: inline-grid;
    place-items: center;
    width: 22px;
    height: 22px;
    border-radius: 999px;
    background: rgba(148, 163, 184, 0.14);
    color: var(--text-secondary);
    font-size: 0.78rem;
  }

  .trend-badge.improving {
    background: rgba(79, 209, 181, 0.16);
    color: var(--accent-teal);
  }

  .trend-badge.declining {
    background: rgba(232, 122, 110, 0.16);
    color: #f39b92;
  }

  .col-act {
    text-align: center;
  }

  .cmp-mini-btn {
    appearance: none;
    border: 1px solid var(--border-subtle);
    background: rgba(148, 163, 184, 0.08);
    color: var(--text-secondary);
    width: 26px;
    height: 24px;
    border-radius: 6px;
    cursor: pointer;
    font-size: 0.8rem;
    font-weight: 700;
  }

  .cmp-mini-btn.active {
    background: rgba(217, 171, 86, 0.2);
    border-color: rgba(217, 171, 86, 0.5);
    color: var(--accent-gold);
  }

  .cmp-mini-btn:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }

  .modal-foot {
    padding: 9px 20px;
    border-top: 1px solid var(--border-subtle);
    font-family: var(--font-mono);
    font-size: 0.69rem;
    color: var(--text-muted);
    background: rgba(8, 16, 28, 0.5);
    flex-shrink: 0;
  }

  @media (max-width: 768px) {
    .hide-mobile {
      display: none;
    }
  }
</style>
