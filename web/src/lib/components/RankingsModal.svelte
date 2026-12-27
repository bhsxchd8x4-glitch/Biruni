<script lang="ts">
  import type {
    Domain,
    NormalizationMode,
    ScoreDeltaOutcome,
    ScoreOutcome,
    TrendDirection,
    WeightProfile,
  } from "@biruni/schema";
  import { fade } from "svelte/transition";
  import { trapModalFocus } from "../a11y/modal-focus";
  import { i18n } from "../i18n/store.svelte";
  import type { SelectedCountry } from "../map/controller";
  import {
    MAX_COMPARE_COUNTRIES,
    resolveDefaultDeltaRange,
    type DeltaYearRange,
  } from "../state/url-sync";

  interface Props {
    countries: readonly SelectedCountry[];
    outcomeById: Map<string, ScoreOutcome>;
    profile: WeightProfile;
    snapshotId: string;
    worldDataSha256: string;
    compareIds: readonly string[];
    availableYears?: readonly number[];
    activeDeltaRange?: DeltaYearRange | null;
    onComputeDeltas?: (fromYear: number, toYear: number) => ScoreDeltaOutcome[];
    onShowDeltaOnMap?: (range: DeltaYearRange) => void;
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
    availableYears = [],
    activeDeltaRange = null,
    onComputeDeltas,
    onShowDeltaOnMap,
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

  const defaultMoversRange = $derived(
    activeDeltaRange ?? resolveDefaultDeltaRange(availableYears),
  );
  const canShowMovers = $derived(
    Boolean(onComputeDeltas && availableYears.length >= 2 && defaultMoversRange),
  );

  let tabOverride = $state<"rankings" | "movers" | null>(null);
  let fromYearOverride = $state<number | null>(null);
  let toYearOverride = $state<number | null>(null);
  let moversSortDir = $state<"desc" | "asc">("desc");

  const activeTab = $derived<"rankings" | "movers">(
    tabOverride ?? (activeDeltaRange ? "movers" : "rankings"),
  );
  const moversFromYear = $derived<number>(
    fromYearOverride ?? defaultMoversRange?.from ?? 2019,
  );
  const moversToYear = $derived<number>(
    toYearOverride ?? defaultMoversRange?.to ?? 2024,
  );

  const validMoversFromYears = $derived(
    availableYears.filter((y) => y < moversToYear),
  );
  const validMoversToYears = $derived(
    availableYears.filter((y) => y > moversFromYear),
  );

  let query = $state("");
  let selectedRegion = $state<string>("ALL");
  let onlyScored = $state<boolean>(true);
  let sortKey = $state<SortKey>("score");
  let sortDir = $state<"desc" | "asc">("desc");

  const compareSet = $derived(new Set(compareIds));
  const compareFull = $derived(compareIds.length >= MAX_COMPARE_COUNTRIES);
  const normalization: NormalizationMode = $derived(profile.normalization);
  const deltaEps = $derived(normalization === "ZScore" ? 0.005 : 0.05);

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

  function formatDelta(val: number): string {
    const sign = val > 0 ? "+" : "";
    if (normalization === "ZScore") {
      return `${sign}${val.toFixed(2)}σ`;
    }
    return `${sign}${val.toFixed(1)}`;
  }

  interface MoverRow {
    country: SelectedCountry;
    displayName: string;
    displayRegion: string;
    fromYear: number;
    toYear: number;
    fromScore: number;
    toScore: number;
    delta: number;
    fromCoverage: number;
    toCoverage: number;
    domainDeltas: Record<string, number>;
  }

  const moverOutcomes = $derived.by((): ScoreDeltaOutcome[] => {
    if (!canShowMovers || !onComputeDeltas || activeTab !== "movers") return [];
    if (moversFromYear >= moversToYear) return [];
    return onComputeDeltas(moversFromYear, moversToYear);
  });

  const filteredMovers = $derived.by((): MoverRow[] => {
    const byId = new Map<string, SelectedCountry>();
    for (const c of countries) byId.set(c.id, c);
    const q = query.trim().toLowerCase();

    const rows: MoverRow[] = [];
    for (const o of moverOutcomes) {
      if (o.type !== "Computed") continue;
      const country = byId.get(o.delta.entity_id);
      if (!country) continue;
      if (selectedRegion !== "ALL" && country.region !== selectedRegion) continue;
      const displayName = i18n.countryName(country.id, country.name);
      const displayRegion = country.region ? i18n.regionName(country.region) : "";
      if (q) {
        const hit =
          displayName.toLowerCase().includes(q) ||
          country.name.toLowerCase().includes(q) ||
          country.id.toLowerCase().includes(q) ||
          displayRegion.toLowerCase().includes(q);
        if (!hit) continue;
      }
      rows.push({
        country,
        displayName,
        displayRegion,
        fromYear: o.delta.from_year,
        toYear: o.delta.to_year,
        fromScore: o.delta.from_score,
        toScore: o.delta.to_score,
        delta: o.delta.delta,
        fromCoverage: o.delta.from_coverage,
        toCoverage: o.delta.to_coverage,
        domainDeltas: o.delta.domain_deltas,
      });
    }
    return rows;
  });

  const topRisers = $derived.by(() =>
    [...filteredMovers]
      .filter((r) => r.delta > 0)
      .sort((a, b) => b.delta - a.delta || a.displayName.localeCompare(b.displayName))
      .slice(0, 5),
  );

  const topDecliners = $derived.by(() =>
    [...filteredMovers]
      .filter((r) => r.delta < 0)
      .sort((a, b) => a.delta - b.delta || a.displayName.localeCompare(b.displayName))
      .slice(0, 5),
  );

  const sortedMovers = $derived.by(() => {
    const mult = moversSortDir === "desc" ? -1 : 1;
    return [...filteredMovers].sort((a, b) => {
      if (a.delta === b.delta) return a.displayName.localeCompare(b.displayName);
      return (a.delta - b.delta) * mult;
    });
  });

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
    const stamp = snapshotId.slice(0, 10);
    if (activeTab === "movers") {
      const header = [
        "rank",
        "iso3",
        "country",
        "region",
        "from_year",
        "to_year",
        "from_score",
        "to_score",
        "delta",
        "from_coverage",
        "to_coverage",
        "normalization",
        "aggregation",
        "profile_id",
        "snapshot_id",
        "world_data_sha256",
      ];
      const lines = [header.join(",")];
      sortedMovers.forEach((row, idx) => {
        lines.push(
          [
            idx + 1,
            row.country.id,
            row.displayName,
            row.country.region,
            row.fromYear,
            row.toYear,
            row.fromScore.toFixed(4),
            row.toScore.toFixed(4),
            row.delta.toFixed(4),
            row.fromCoverage.toFixed(4),
            row.toCoverage.toFixed(4),
            profile.normalization,
            profile.aggregation,
            profile.profile_id,
            snapshotId,
            worldDataSha256,
          ]
            .map(csvEscape)
            .join(","),
        );
      });
      triggerDownload(
        `biruni-movers-${moversFromYear}-${moversToYear}-${profile.profile_id}-${stamp}.csv`,
        `${lines.join("\r\n")}\r\n`,
        "text/csv;charset=utf-8",
      );
      return;
    }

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
    triggerDownload(
      `biruni-rankings-${profile.profile_id}-${stamp}.csv`,
      `${lines.join("\r\n")}\r\n`,
      "text/csv;charset=utf-8",
    );
  }

  function exportJson(): void {
    const stamp = snapshotId.slice(0, 10);
    if (activeTab === "movers") {
      const payload = {
        exported_at_utc: new Date().toISOString(),
        snapshot_id: snapshotId,
        world_data_sha256: worldDataSha256,
        profile,
        from_year: moversFromYear,
        to_year: moversToYear,
        row_count: sortedMovers.length,
        rows: sortedMovers.map((row, idx) => ({
          rank: idx + 1,
          iso3: row.country.id,
          country: row.displayName,
          region: row.country.region,
          from_score: row.fromScore,
          to_score: row.toScore,
          delta: row.delta,
          from_coverage: row.fromCoverage,
          to_coverage: row.toCoverage,
          domain_deltas: row.domainDeltas,
        })),
      };
      triggerDownload(
        `biruni-movers-${moversFromYear}-${moversToYear}-${profile.profile_id}-${stamp}.json`,
        `${JSON.stringify(payload, null, 2)}\n`,
        "application/json;charset=utf-8",
      );
      return;
    }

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
          {#if activeTab === "movers"}
            {i18n.m.delta.moversSubtitle(sortedMovers.length, moversFromYear, moversToYear)}
          {:else}
            {i18n.m.rankings.subtitle(filteredSortedRows.length, countries.length)}
          {/if}
        </p>
      </div>
      <div class="head-controls">
        {#if canShowMovers}
          <div class="tab-bar" role="tablist" aria-label={i18n.m.rankings.title}>
            <button
              type="button"
              role="tab"
              class="tab-btn"
              class:active={activeTab === "rankings"}
              aria-selected={activeTab === "rankings"}
              onclick={() => {
                tabOverride = "rankings";
              }}
            >
              {i18n.m.delta.tabRankings}
            </button>
            <button
              type="button"
              role="tab"
              class="tab-btn"
              class:active={activeTab === "movers"}
              aria-selected={activeTab === "movers"}
              onclick={() => {
                tabOverride = "movers";
              }}
            >
              Δ {i18n.m.delta.tabMovers}
            </button>
          </div>
        {/if}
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

      {#if activeTab === "movers"}
        <div class="movers-range" dir="ltr">
          <select
            class="select-input tabular"
            aria-label={i18n.m.delta.fromYearAria}
            value={moversFromYear}
            onchange={(e) => {
              const v = Number((e.currentTarget as HTMLSelectElement).value);
              if (Number.isInteger(v) && v < moversToYear) fromYearOverride = v;
            }}
          >
            {#each validMoversFromYears as y (y)}
              <option value={y}>{y}</option>
            {/each}
          </select>
          <span class="movers-arrow" aria-hidden="true">→</span>
          <select
            class="select-input tabular"
            aria-label={i18n.m.delta.toYearAria}
            value={moversToYear}
            onchange={(e) => {
              const v = Number((e.currentTarget as HTMLSelectElement).value);
              if (Number.isInteger(v) && v > moversFromYear) toYearOverride = v;
            }}
          >
            {#each validMoversToYears as y (y)}
              <option value={y}>{y}</option>
            {/each}
          </select>
        </div>

        <button
          type="button"
          class="dir-btn"
          onclick={() => {
            moversSortDir = moversSortDir === "desc" ? "asc" : "desc";
          }}
          title={moversSortDir === "desc" ? "Descending" : "Ascending"}
        >
          {moversSortDir === "desc" ? "↓" : "↑"}
        </button>

        {#if onShowDeltaOnMap}
          <button
            type="button"
            class="map-delta-btn"
            onclick={() => {
              onShowDeltaOnMap({ from: moversFromYear, to: moversToYear });
              onClose();
            }}
          >
            Δ {i18n.m.delta.showOnMapBtn}
          </button>
        {/if}
      {:else}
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
      {/if}
    </div>

    <div class="table-wrap">
      {#if activeTab === "movers"}
        {#if sortedMovers.length === 0}
          <p class="empty-msg">{i18n.m.delta.noMovers}</p>
        {:else}
          <div class="movers-highlights">
            <section class="mover-card risers">
              <h3>↑ {i18n.m.delta.topRisers}</h3>
              <ul>
                {#each topRisers as row (row.country.id)}
                  <li>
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
                    <span class="delta-pill pos tabular" dir="ltr">
                      {formatDelta(row.delta)}
                    </span>
                  </li>
                {/each}
              </ul>
            </section>

            <section class="mover-card decliners">
              <h3>↓ {i18n.m.delta.topDecliners}</h3>
              <ul>
                {#each topDecliners as row (row.country.id)}
                  <li>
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
                    <span class="delta-pill neg tabular" dir="ltr">
                      {formatDelta(row.delta)}
                    </span>
                  </li>
                {/each}
              </ul>
            </section>
          </div>

          <table class="rank-table tabular">
            <thead>
              <tr>
                <th class="col-rank">{i18n.m.rankings.colRank}</th>
                <th>{i18n.m.rankings.colCountry}</th>
                <th class="hide-mobile">{i18n.m.rankings.colRegion}</th>
                <th><span dir="ltr">{i18n.m.delta.colFromScore(moversFromYear)}</span></th>
                <th><span dir="ltr">{i18n.m.delta.colToScore(moversToYear)}</span></th>
                <th aria-sort={moversSortDir === "asc" ? "ascending" : "descending"}>
                  <button
                    type="button"
                    class="th-btn sorted"
                    onclick={() => {
                      moversSortDir = moversSortDir === "desc" ? "asc" : "desc";
                    }}
                  >
                    {i18n.m.delta.colDelta} {moversSortDir === "desc" ? "↓" : "↑"}
                  </button>
                </th>
                <th class="hide-mobile">{i18n.m.rankings.colCoverage}</th>
                <th class="col-act">{i18n.m.rankings.colCompare}</th>
              </tr>
            </thead>
            <tbody>
              {#each sortedMovers as row, idx (row.country.id)}
                {@const isCompared = compareSet.has(row.country.id)}
                <tr>
                  <td class="col-rank"><span dir="ltr">{idx + 1}</span></td>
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
                  <td class="dom-cell"><span dir="ltr">{formatScore(row.fromScore)}</span></td>
                  <td class="dom-cell"><span dir="ltr">{formatScore(row.toScore)}</span></td>
                  <td>
                    <span
                      class="delta-pill tabular"
                      class:pos={row.delta > deltaEps}
                      class:neg={row.delta < -deltaEps}
                      dir="ltr"
                    >
                      {formatDelta(row.delta)}
                    </span>
                  </td>
                  <td class="hide-mobile"><span dir="ltr">{formatPct(row.toCoverage)}</span></td>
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
      {:else if filteredSortedRows.length === 0}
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

    .movers-highlights {
      grid-template-columns: 1fr;
    }
  }

  .tab-bar {
    display: inline-flex;
    padding: 2px;
    border-radius: 8px;
    background: rgba(7, 14, 24, 0.72);
    border: 1px solid var(--border-subtle);
  }

  .tab-btn {
    appearance: none;
    border: none;
    background: transparent;
    color: var(--text-secondary);
    font-family: var(--font-sans);
    font-size: 0.75rem;
    font-weight: 500;
    padding: 4px 10px;
    border-radius: 6px;
    cursor: pointer;
    white-space: nowrap;
  }

  .tab-btn.active {
    background: rgba(217, 171, 86, 0.2);
    color: var(--accent-gold);
    font-weight: 600;
  }

  .movers-range {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .movers-arrow {
    color: var(--accent-gold);
    font-weight: 700;
  }

  .map-delta-btn {
    appearance: none;
    border: 1px solid rgba(79, 209, 181, 0.45);
    background: rgba(79, 209, 181, 0.14);
    color: var(--accent-teal);
    font-family: var(--font-sans);
    font-size: 0.75rem;
    font-weight: 600;
    padding: 5px 11px;
    border-radius: 8px;
    cursor: pointer;
    margin-inline-start: auto;
    white-space: nowrap;
  }

  .map-delta-btn:hover {
    background: rgba(79, 209, 181, 0.24);
  }

  .movers-highlights {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    padding: 12px 4px;
  }

  .mover-card {
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-md);
    background: rgba(8, 16, 28, 0.6);
    padding: 10px 12px;
  }

  .mover-card.risers {
    border-color: rgba(79, 209, 181, 0.28);
  }

  .mover-card.decliners {
    border-color: rgba(232, 122, 110, 0.28);
  }

  .mover-card h3 {
    margin: 0 0 8px;
    font-size: 0.78rem;
    font-weight: 700;
    color: var(--text-primary);
  }

  .mover-card.risers h3 {
    color: var(--accent-teal);
  }

  .mover-card.decliners h3 {
    color: #f39b92;
  }

  .mover-card ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .mover-card li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: 0.77rem;
  }

  .delta-pill {
    display: inline-block;
    font-family: var(--font-mono);
    font-size: 0.74rem;
    font-weight: 700;
    padding: 2px 7px;
    border-radius: 999px;
    background: rgba(148, 163, 184, 0.14);
    color: var(--text-secondary);
  }

  .delta-pill.pos {
    background: rgba(79, 209, 181, 0.16);
    color: var(--accent-teal);
  }

  .delta-pill.neg {
    background: rgba(232, 122, 110, 0.18);
    color: #f39b92;
  }
</style>
