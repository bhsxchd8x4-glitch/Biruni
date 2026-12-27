<script lang="ts">
  import { untrack } from "svelte";
  import type {
    AggregationMode,
    NormalizationMode,
    ScoreOutcome,
    WeightProfile,
  } from "@biruni/schema";
  import { createCoreBridge } from "./lib/core/bridge";
  import { bootBiruniSnapshot, type LoadedBiruniData } from "./lib/core/snapshot-loader";
  import { i18n, type SupportedLocale } from "./lib/i18n/store.svelte";
  import {
    BiruniMapController,
    type HoveredCountry,
    type SelectedCountry,
  } from "./lib/map/controller";
  import {
    MAX_COMPARE_COUNTRIES,
    parsePerspectiveFromUrl,
    serializePerspectiveToSearch,
  } from "./lib/state/url-sync";
  import AttributionModal from "./lib/components/AttributionModal.svelte";
  import CompareModal from "./lib/components/CompareModal.svelte";
  import ControlBar from "./lib/components/ControlBar.svelte";
  import CountryDrawer from "./lib/components/CountryDrawer.svelte";
  import HoverCard from "./lib/components/HoverCard.svelte";
  import HowItWorksModal from "./lib/components/HowItWorksModal.svelte";
  import MapLegend from "./lib/components/MapLegend.svelte";
  import RankingsModal from "./lib/components/RankingsModal.svelte";
  import TopBar from "./lib/components/TopBar.svelte";
  import WeightsPanel from "./lib/components/WeightsPanel.svelte";

  interface BiruniPerfWindow extends Window {
    __biruniPerf?: {
      lastMs: number;
      samples: number[];
      count: number;
    };
  }

  const bridge = createCoreBridge();

  let mapContainer = $state<HTMLDivElement | null>(null);
  let loadedData = $state<LoadedBiruniData | null>(null);
  let bootError = $state<string | null>(null);

  let basePresetId = $state<string>("balanced");
  let activeProfile = $state<WeightProfile | null>(null);
  let hasCustomWeights = $state<boolean>(false);
  let mapOutcomes = $state<ScoreOutcome[]>([]);
  let lastComputeMs = $state<number | null>(null);

  let weightsOpen = $state<boolean>(false);
  let attributionOpen = $state<boolean>(false);
  let guideOpen = $state<boolean>(false);
  let compareOpen = $state<boolean>(false);
  let rankingsOpen = $state<boolean>(false);
  let compareIds = $state<string[]>([]);
  let shareCopied = $state<boolean>(false);
  let isOffline = $state<boolean>(
    typeof navigator !== "undefined" ? !navigator.onLine : false,
  );

  let hovered = $state<HoveredCountry | null>(null);
  let selected = $state<SelectedCountry | null>(null);
  let selectedDetail = $state<ScoreOutcome | null>(null);

  const outcomeById = $derived.by(() => {
    const map = new Map<string, ScoreOutcome>();
    for (const outcome of mapOutcomes) {
      const id = outcome.type === "Computed" ? outcome.score.entity_id : outcome.entity_id;
      map.set(id, outcome);
    }
    return map;
  });

  const snapshotCounts = $derived.by(() => {
    if (!loadedData) {
      return { computed: 0, insufficient: 0, mappedComputed: 0, mappedInsufficient: 0 };
    }
    let computed = 0;
    let insufficient = 0;
    for (const outcome of mapOutcomes) {
      if (outcome.type === "Computed") computed++;
      else insufficient++;
    }

    let mappedComputed = 0;
    let mappedInsufficient = 0;
    for (const feature of loadedData.countriesGeoJson.features) {
      const o = outcomeById.get(feature.properties.id);
      if (o?.type === "Computed") mappedComputed++;
      else mappedInsufficient++;
    }

    return { computed, insufficient, mappedComputed, mappedInsufficient };
  });

  const hoveredOutcome = $derived(hovered ? (outcomeById.get(hovered.id) ?? null) : null);

  const selectedPoliticalContext = $derived.by(() => {
    if (!selected || !loadedData?.policyContext) return null;
    return (
      loadedData.policyContext.contexts.find((c) => c.entity_id === selected?.id) ?? null
    );
  });

  const selectedPolicyGoals = $derived.by(() => {
    if (!selected || !loadedData?.policyContext) return [];
    return loadedData.policyContext.goals.filter((g) => g.entity_id === selected?.id);
  });

  const selectedMediaContext = $derived.by(() => {
    if (!selected || !loadedData?.mediaContext) return null;
    return (
      loadedData.mediaContext.countries.find((c) => c.entity_id === selected?.id) ?? null
    );
  });

  const selectedMediaOutlets = $derived.by(() => {
    if (!selected || !loadedData?.mediaContext) return [];
    return loadedData.mediaContext.outlets.filter((o) => o.entity_id === selected?.id);
  });

  const selectedBridgingClaims = $derived.by(() => {
    if (!selected || !loadedData?.bridgingClaims) return [];
    return loadedData.bridgingClaims.claims.filter((c) => c.entity_id === selected?.id);
  });

  const selectedHistory = $derived.by(() => {
    if (!selected || !loadedData) return null;
    return loadedData.entityHistories.get(selected.id) ?? null;
  });

  const compareDetailsById = $derived.by(() => {
    const map = new Map<string, ScoreOutcome>();
    if (!compareOpen || !activeProfile || compareIds.length === 0) return map;
    const profileJson = JSON.stringify(activeProfile);
    for (const id of compareIds) {
      map.set(id, bridge.compute_entity_detail(id, profileJson));
    }
    return map;
  });

  const soloIndicatorId = $derived.by(() => {
    if (!activeProfile) return null;
    const positive = Object.entries(activeProfile.indicator_weights).filter(
      ([, w]) => w > 1e-6,
    );
    return positive.length === 1 ? positive[0]![0] : null;
  });

  const searchableCountries = $derived.by(() => {
    if (!loadedData) return [] as SelectedCountry[];
    const byId = new Map<string, SelectedCountry>();
    for (const f of loadedData.countriesGeoJson.features) {
      byId.set(f.properties.id, {
        id: f.properties.id,
        name: f.properties.name,
        region: f.properties.region,
      });
    }
    for (const ent of loadedData.snapshotEntities) {
      if (!byId.has(ent.id)) {
        byId.set(ent.id, {
          id: ent.id,
          name: ent.name,
          region: ent.region,
        });
      }
    }
    return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name));
  });

  let controllerRef: BiruniMapController | null = null;
  let urlTimer: ReturnType<typeof setTimeout> | null = null;
  let copyTimer: ReturnType<typeof setTimeout> | null = null;

  function recordTiming(ms: number): void {
    lastComputeMs = ms;
    if (typeof window === "undefined") return;
    const w = window as BiruniPerfWindow;
    const prev = w.__biruniPerf ?? { lastMs: ms, samples: [], count: 0 };
    const samples = [...prev.samples.slice(-29), ms];
    w.__biruniPerf = { lastMs: ms, samples, count: prev.count + 1 };
  }

  function findCountryById(data: LoadedBiruniData, id: string): SelectedCountry | null {
    const match = data.countriesGeoJson.features.find((f) => f.properties.id === id);
    if (match) {
      return {
        id: match.properties.id,
        name: match.properties.name,
        region: match.properties.region,
      };
    }
    const snap = data.snapshotEntities.find((e) => e.id === id);
    if (!snap) return null;
    return {
      id: snap.id,
      name: snap.name,
      region: snap.region,
    };
  }

  function syncUrl(immediate: boolean): void {
    if (!loadedData || !activeProfile || typeof window === "undefined") return;
    const targetSearch = serializePerspectiveToSearch(
      basePresetId,
      activeProfile,
      loadedData.presets,
      selected?.id ?? null,
      i18n.locale,
      compareIds,
    );
    const apply = () => {
      if (window.location.search === targetSearch) return;
      const nextUrl = `${window.location.pathname}${targetSearch}${window.location.hash}`;
      window.history.replaceState(null, "", nextUrl);
    };
    if (urlTimer !== null) {
      clearTimeout(urlTimer);
      urlTimer = null;
    }
    if (immediate) {
      apply();
    } else {
      urlTimer = setTimeout(() => {
        urlTimer = null;
        apply();
      }, 120);
    }
  }

  function applyProfileUpdate(nextProfile: WeightProfile, immediateUrl: boolean): void {
    activeProfile = nextProfile;
    const profileJson = JSON.stringify(nextProfile);

    const t0 = performance.now();
    const outcomes = bridge.compute_map_scores(profileJson);
    controllerRef?.applyScores(outcomes, nextProfile.normalization);
    const elapsed = performance.now() - t0;

    mapOutcomes = outcomes;
    recordTiming(elapsed);

    if (selected) {
      selectedDetail = bridge.compute_entity_detail(selected.id, profileJson);
    }
    syncUrl(immediateUrl);
  }

  function applyStateFromUrl(data: LoadedBiruniData, search: string): void {
    const parsed = parsePerspectiveFromUrl(
      search,
      data.presets,
      data.indicators.map((i) => i.id),
    );
    basePresetId = parsed.basePresetId;
    hasCustomWeights = parsed.hasCustomWeights;

    const focusCountry = parsed.focusId ? findCountryById(data, parsed.focusId) : null;
    selected = focusCountry;
    controllerRef?.setSelectedCountry(focusCountry?.id ?? null);

    const validCompareIds = parsed.compareIds.filter((id) => findCountryById(data, id) !== null);
    compareIds = validCompareIds;
    if (validCompareIds.length > 0) {
      compareOpen = true;
    }

    const profileJson = JSON.stringify(parsed.profile);
    const t0 = performance.now();
    const outcomes = bridge.compute_map_scores(profileJson);
    controllerRef?.applyScores(outcomes, parsed.profile.normalization);
    const elapsed = performance.now() - t0;

    activeProfile = parsed.profile;
    mapOutcomes = outcomes;
    recordTiming(elapsed);

    selectedDetail = focusCountry
      ? bridge.compute_entity_detail(focusCountry.id, profileJson)
      : null;
  }

  function handleSelectPreset(presetId: string): void {
    if (!loadedData || !activeProfile) return;
    const preset = loadedData.presets.find((p) => p.profile_id === presetId);
    if (!preset) return;
    basePresetId = preset.profile_id;
    hasCustomWeights = false;

    const nextProfile: WeightProfile = {
      ...preset,
      normalization: activeProfile.normalization,
      aggregation:
        activeProfile.normalization === "ZScore" ? "Arithmetic" : activeProfile.aggregation,
      indicator_weights: { ...preset.indicator_weights },
    };
    applyProfileUpdate(nextProfile, true);
  }

  function handleChangeNormalization(mode: NormalizationMode): void {
    if (!activeProfile || activeProfile.normalization === mode) return;
    const nextAgg: AggregationMode =
      mode === "ZScore" ? "Arithmetic" : activeProfile.aggregation;
    applyProfileUpdate(
      {
        ...activeProfile,
        normalization: mode,
        aggregation: nextAgg,
      },
      true,
    );
  }

  function handleChangeAggregation(agg: AggregationMode): void {
    if (!activeProfile || activeProfile.aggregation === agg) return;
    if (activeProfile.normalization === "ZScore" && agg === "Geometric") return;
    applyProfileUpdate(
      {
        ...activeProfile,
        aggregation: agg,
      },
      true,
    );
  }

  function handleWeightChange(indicatorId: string, value: number): void {
    if (!loadedData || !activeProfile) return;
    const nextWeights = { ...activeProfile.indicator_weights, [indicatorId]: value };
    const baseline = loadedData.presets.find((p) => p.profile_id === basePresetId);
    let custom = false;
    if (baseline) {
      for (const [k, v] of Object.entries(nextWeights)) {
        if (Math.abs(v - (baseline.indicator_weights[k] ?? 0)) > 1e-6) {
          custom = true;
          break;
        }
      }
    }
    hasCustomWeights = custom;
    applyProfileUpdate(
      {
        ...activeProfile,
        profile_id: custom ? `${basePresetId}_custom` : basePresetId,
        indicator_weights: nextWeights,
      },
      false,
    );
  }

  function handleResetPreset(): void {
    if (!loadedData || !activeProfile) return;
    const baseline = loadedData.presets.find((p) => p.profile_id === basePresetId);
    if (!baseline) return;
    hasCustomWeights = false;
    applyProfileUpdate(
      {
        ...activeProfile,
        profile_id: baseline.profile_id,
        indicator_weights: { ...baseline.indicator_weights },
      },
      true,
    );
  }

  function handleEqualWeights(): void {
    if (!loadedData || !activeProfile) return;
    const equalWeights: Record<string, number> = {};
    for (const ind of loadedData.indicators) {
      equalWeights[ind.id] = 1.0;
    }
    hasCustomWeights = true;
    applyProfileUpdate(
      {
        ...activeProfile,
        profile_id: `${basePresetId}_custom`,
        indicator_weights: equalWeights,
      },
      true,
    );
  }

  function handleSoloIndicator(indicatorId: string): void {
    if (!loadedData || !activeProfile) return;
    if (soloIndicatorId === indicatorId) {
      handleResetPreset();
      return;
    }
    const soloWeights: Record<string, number> = {};
    for (const ind of loadedData.indicators) {
      soloWeights[ind.id] = ind.id === indicatorId ? 1.0 : 0.0;
    }
    hasCustomWeights = true;
    applyProfileUpdate(
      {
        ...activeProfile,
        profile_id: `${basePresetId}_custom`,
        indicator_weights: soloWeights,
      },
      true,
    );
  }

  function handleShareLink(): void {
    syncUrl(true);
    if (typeof window === "undefined") return;
    const url = window.location.href;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).catch(() => {});
    }
    shareCopied = true;
    if (copyTimer !== null) clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      shareCopied = false;
      copyTimer = null;
    }, 1800);
  }

  // Boot snapshot + MoonBit core once on mount
  $effect(() => {
    let cancelled = false;
    bootBiruniSnapshot(bridge)
      .then((data) => {
        if (cancelled) return;
        loadedData = data;
        const initialSearch = typeof window !== "undefined" ? window.location.search : "";
        applyStateFromUrl(data, initialSearch);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          bootError = err instanceof Error ? err.message : String(err);
        }
      });
    return () => {
      cancelled = true;
    };
  });

  // Mount isolated imperative MapLibre controller ONCE when data + container are ready.
  // Use `untrack` for mutable perspective state so slider/preset updates never remount MapLibre.
  $effect(() => {
    const container = mapContainer;
    const data = loadedData;
    if (!container || !data) return;

    const initialNorm = untrack(() => activeProfile?.normalization ?? "AnchoredPercent");
    const controller = new BiruniMapController(container, data.countriesGeoJson, initialNorm, {
      onHover: (country) => {
        hovered = country;
      },
      onSelect: (country) => {
        selected = country;
        const currentProfile = activeProfile;
        if (country && currentProfile) {
          selectedDetail = bridge.compute_entity_detail(
            country.id,
            JSON.stringify(currentProfile),
          );
          if (typeof window !== "undefined" && window.innerWidth <= 768) {
            weightsOpen = false;
          }
        } else {
          selectedDetail = null;
        }
        syncUrl(true);
      },
    });
    controllerRef = controller;
    untrack(() => {
      if (mapOutcomes.length > 0 && activeProfile) {
        controller.applyScores(mapOutcomes, activeProfile.normalization);
      }
      if (selected) {
        controller.setSelectedCountry(selected.id);
      }
    });

    return () => {
      controllerRef = null;
      controller.destroy();
    };
  });

  function handleSelectFromSearch(country: SelectedCountry): void {
    selected = country;
    controllerRef?.setSelectedCountry(country.id);
    controllerRef?.focusCountry(country.id);
    if (activeProfile) {
      selectedDetail = bridge.compute_entity_detail(
        country.id,
        JSON.stringify(activeProfile),
      );
    }
    if (typeof window !== "undefined" && window.innerWidth <= 768) {
      weightsOpen = false;
    }
    syncUrl(true);
  }

  function handleToggleCompare(id: string): void {
    if (compareIds.includes(id)) {
      compareIds = compareIds.filter((x) => x !== id);
    } else if (compareIds.length < MAX_COMPARE_COUNTRIES) {
      compareIds = [...compareIds, id];
    }
    syncUrl(true);
  }

  function handleAddCompare(id: string): void {
    if (compareIds.includes(id) || compareIds.length >= MAX_COMPARE_COUNTRIES) return;
    compareIds = [...compareIds, id];
    syncUrl(true);
  }

  function handleRemoveCompare(id: string): void {
    compareIds = compareIds.filter((x) => x !== id);
    syncUrl(true);
  }

  function handleClearCompare(): void {
    compareIds = [];
    syncUrl(true);
  }

  function handleApplyQuickCompare(ids: readonly string[]): void {
    if (!loadedData) return;
    compareIds = ids
      .filter((id) => findCountryById(loadedData!, id) !== null)
      .slice(0, MAX_COMPARE_COUNTRIES);
    syncUrl(true);
  }

  function clearSelection(): void {
    selected = null;
    selectedDetail = null;
    controllerRef?.setSelectedCountry(null);
    syncUrl(true);
  }

  function handleWindowKeydown(e: KeyboardEvent): void {
    if (e.key === "Escape") {
      if (compareOpen) {
        compareOpen = false;
      } else if (rankingsOpen) {
        rankingsOpen = false;
      } else if (guideOpen) {
        guideOpen = false;
      } else if (attributionOpen) {
        attributionOpen = false;
      } else if (weightsOpen) {
        weightsOpen = false;
      } else if (selected) {
        clearSelection();
      }
      return;
    }

    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable)
    ) {
      return;
    }
    if (guideOpen || attributionOpen) return;

    const key = e.key.toLowerCase();
    if (key === "r") {
      e.preventDefault();
      compareOpen = false;
      rankingsOpen = !rankingsOpen;
    } else if (key === "c") {
      e.preventDefault();
      rankingsOpen = false;
      compareOpen = !compareOpen;
    } else if (key === "w" && !compareOpen && !rankingsOpen) {
      e.preventDefault();
      weightsOpen = !weightsOpen;
    }
  }

  function handleWindowPopstate(): void {
    if (!loadedData || typeof window === "undefined") return;
    i18n.syncFromSearch(window.location.search);
    applyStateFromUrl(loadedData, window.location.search);
  }

  function handleChangeLocale(_locale: SupportedLocale): void {
    syncUrl(true);
  }
</script>

<svelte:window
  onkeydown={handleWindowKeydown}
  onpopstate={handleWindowPopstate}
  ononline={() => {
    isOffline = false;
  }}
  onoffline={() => {
    isOffline = true;
  }}
/>

<main class="viewport" class:drawer-open={selected !== null}>
  <div
    class="map-canvas"
    bind:this={mapContainer}
    aria-label={i18n.m.app.mapAria}
  ></div>

  <div class="observatory-vignette" aria-hidden="true"></div>

  {#if loadedData && activeProfile}
    <TopBar
      summary={loadedData.summary}
      integrity={loadedData.integrity}
      verification={loadedData.verification}
      computedCount={snapshotCounts.computed}
      insufficientCount={snapshotCounts.insufficient}
      countries={searchableCountries}
      {outcomeById}
      mode={activeProfile.normalization}
      {isOffline}
      onSelectCountry={handleSelectFromSearch}
      onChangeLocale={handleChangeLocale}
      onOpenGuide={() => {
        guideOpen = true;
      }}
      onOpenAttribution={() => {
        attributionOpen = true;
      }}
    />

    <ControlBar
      presets={loadedData.presets}
      {basePresetId}
      {hasCustomWeights}
      normalization={activeProfile.normalization}
      aggregation={activeProfile.aggregation}
      {weightsOpen}
      compareCount={compareIds.length}
      {compareOpen}
      {rankingsOpen}
      {lastComputeMs}
      onSelectPreset={handleSelectPreset}
      onChangeNormalization={handleChangeNormalization}
      onChangeAggregation={handleChangeAggregation}
      onToggleWeights={() => {
        weightsOpen = !weightsOpen;
      }}
      onOpenCompare={() => {
        rankingsOpen = false;
        compareOpen = true;
      }}
      onOpenRankings={() => {
        compareOpen = false;
        rankingsOpen = true;
      }}
      onShareLink={handleShareLink}
      {shareCopied}
    />

    {#if weightsOpen}
      <WeightsPanel
        indicators={loadedData.indicators}
        weights={activeProfile.indicator_weights}
        {hasCustomWeights}
        {soloIndicatorId}
        {lastComputeMs}
        onWeightChange={handleWeightChange}
        onSoloIndicator={handleSoloIndicator}
        onResetPreset={handleResetPreset}
        onEqualWeights={handleEqualWeights}
        onClose={() => {
          weightsOpen = false;
        }}
      />
    {/if}

    <MapLegend
      mode={activeProfile.normalization}
      mappedComputed={snapshotCounts.mappedComputed}
      mappedInsufficient={snapshotCounts.mappedInsufficient}
      soloIndicatorLabel={soloIndicatorId
        ? i18n.indicatorLabel(
            soloIndicatorId,
            loadedData.indicators.find((ind) => ind.id === soloIndicatorId)?.label ?? soloIndicatorId,
          )
        : null}
    />

    {#if hovered && hovered.id !== selected?.id && !weightsOpen}
      <HoverCard
        name={hovered.name}
        id={hovered.id}
        region={hovered.region}
        outcome={hoveredOutcome}
        mode={activeProfile.normalization}
        x={hovered.x}
        y={hovered.y}
      />
    {/if}

    {#if selected}
      <CountryDrawer
        name={selected.name}
        id={selected.id}
        region={selected.region}
        outcome={selectedDetail}
        indicators={loadedData.indicators}
        entityHistory={selectedHistory}
        politicalContext={selectedPoliticalContext}
        policyGoals={selectedPolicyGoals}
        mediaContext={selectedMediaContext}
        mediaOutlets={selectedMediaOutlets}
        bridgingClaims={selectedBridgingClaims}
        normalization={activeProfile.normalization}
        aggregation={activeProfile.aggregation}
        isCompared={compareIds.includes(selected.id)}
        compareFull={compareIds.length >= MAX_COMPARE_COUNTRIES}
        {soloIndicatorId}
        onToggleCompare={() => {
          if (selected) handleToggleCompare(selected.id);
        }}
        onSoloIndicator={handleSoloIndicator}
        onClose={clearSelection}
        onShareFocus={handleShareLink}
        {shareCopied}
      />
    {/if}

    <footer class="attribution" aria-label={i18n.m.app.footerSourcesBtn}>
      <span>
        {i18n.m.app.footerBoundariesPrefix}<em>{i18n.m.app.footerDeFacto}</em>{i18n.m.app.footerDataPrefix}
      </span>
      <button
        type="button"
        class="sources-btn"
        onclick={() => {
          attributionOpen = true;
        }}
      >
        {i18n.m.app.footerSourcesBtn}
      </button>
    </footer>

    {#if attributionOpen}
      <AttributionModal
        manifest={loadedData.manifest}
        verification={loadedData.verification}
        onClose={() => {
          attributionOpen = false;
        }}
      />
    {/if}

    {#if guideOpen}
      <HowItWorksModal
        onClose={() => {
          guideOpen = false;
        }}
      />
    {/if}

    {#if compareOpen}
      <CompareModal
        {compareIds}
        countries={searchableCountries}
        detailsById={compareDetailsById}
        indicators={loadedData.indicators}
        entityHistories={loadedData.entityHistories}
        mediaCountries={loadedData.mediaContext?.countries ?? []}
        mediaOutlets={loadedData.mediaContext?.outlets ?? []}
        policyGoals={loadedData.policyContext?.goals ?? []}
        normalization={activeProfile.normalization}
        {shareCopied}
        onAddCountry={handleAddCompare}
        onRemoveCountry={handleRemoveCompare}
        onClearAll={handleClearCompare}
        onApplyQuickSet={handleApplyQuickCompare}
        onFocusCountry={handleSelectFromSearch}
        onShareLink={handleShareLink}
        onClose={() => {
          compareOpen = false;
        }}
      />
    {/if}

    {#if rankingsOpen}
      <RankingsModal
        countries={searchableCountries}
        {outcomeById}
        profile={activeProfile}
        snapshotId={loadedData.manifest.snapshot_id}
        worldDataSha256={loadedData.manifest.artifacts.world_data.sha256}
        {compareIds}
        onToggleCompare={handleToggleCompare}
        onSelectCountry={handleSelectFromSearch}
        onClose={() => {
          rankingsOpen = false;
        }}
      />
    {/if}
  {:else if bootError}
    <section class="status-overlay" role="alert">
      <div class="status-card glass-panel">
        <h1>{i18n.m.app.errorTitle}</h1>
        <p>{bootError}</p>
      </div>
    </section>
  {:else}
    <section class="status-overlay" aria-live="polite">
      <div class="status-card glass-panel">
        <div class="spinner" aria-hidden="true"></div>
        <p>{i18n.m.app.loadingText}</p>
      </div>
    </section>
  {/if}
</main>

<style>
  .viewport {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: var(--bg-observatory);
  }

  .map-canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .observatory-vignette {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 5;
    background: radial-gradient(
      ellipse at center,
      transparent 58%,
      rgba(3, 7, 14, 0.48) 100%
    );
  }

  .attribution {
    position: absolute;
    inset-inline-end: 14px;
    bottom: 8px;
    z-index: 15;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 0.66rem;
    color: var(--text-muted);
    background: rgba(7, 14, 24, 0.8);
    padding: 3px 9px;
    border-radius: 6px;
    border: 1px solid rgba(148, 163, 184, 0.14);
    max-width: calc(100vw - 32px);
  }

  .sources-btn {
    appearance: none;
    border: none;
    border-inline-start: 1px solid rgba(148, 163, 184, 0.22);
    background: transparent;
    color: var(--accent-teal);
    font-family: var(--font-sans);
    font-size: 0.66rem;
    font-weight: 600;
    padding: 0;
    padding-inline-start: 8px;
    cursor: pointer;
    white-space: nowrap;
  }

  .sources-btn:hover {
    text-decoration: underline;
  }

  .status-overlay {
    position: absolute;
    inset: 0;
    z-index: 40;
    display: grid;
    place-items: center;
    padding: 20px;
    background: rgba(7, 14, 24, 0.72);
  }

  .status-card {
    padding: 20px 24px;
    border-radius: var(--radius-lg);
    max-width: 440px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    text-align: center;
  }

  .status-card h1 {
    margin: 0;
    font-size: 1rem;
    color: #fda4af;
  }

  .status-card p {
    margin: 0;
    font-size: 0.84rem;
    color: var(--text-secondary);
    line-height: 1.45;
  }

  .spinner {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    border: 2px solid rgba(217, 171, 86, 0.22);
    border-top-color: var(--accent-gold);
    animation: spin 0.9s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  @media (max-width: 640px) {
    .attribution {
      inset-inline: 10px;
      bottom: 4px;
      max-width: none;
      justify-content: center;
      flex-wrap: wrap;
      gap: 4px 8px;
      line-height: 1.25;
      text-align: center;
      font-size: 0.58rem;
      padding: 3px 6px;
    }

    .sources-btn {
      font-size: 0.6rem;
      border-inline-start: none;
      padding-inline-start: 0;
    }
  }
</style>
