<script lang="ts">
  import { untrack } from "svelte";
  import type {
    AggregationMode,
    NormalizationMode,
    ScoreDeltaOutcome,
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
  import type { ColorPaletteMode } from "./lib/map/palette";
  import {
    registerBiruniServiceWorker,
    type SwUpdateHandle,
  } from "./lib/pwa/sw-updates";
  import {
    buildOpenInBiruniUrl,
    MAX_COMPARE_COUNTRIES,
    parsePerspectiveFromUrl,
    resolveDefaultDeltaRange,
    serializePerspectiveToSearch,
    type DeltaYearRange,
  } from "./lib/state/url-sync";
  import AttributionModal from "./lib/components/AttributionModal.svelte";
  import CompareModal from "./lib/components/CompareModal.svelte";
  import ControlBar from "./lib/components/ControlBar.svelte";
  import CountryDrawer from "./lib/components/CountryDrawer.svelte";
  import EmbedModal from "./lib/components/EmbedModal.svelte";
  import HoverCard from "./lib/components/HoverCard.svelte";
  import HowItWorksModal from "./lib/components/HowItWorksModal.svelte";
  import MapLegend from "./lib/components/MapLegend.svelte";
  import RankingsModal from "./lib/components/RankingsModal.svelte";
  import TimeMachineBar from "./lib/components/TimeMachineBar.svelte";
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
  let mapDeltas = $state<ScoreDeltaOutcome[]>([]);
  let lastComputeMs = $state<number | null>(null);

  let weightsOpen = $state<boolean>(false);
  let attributionOpen = $state<boolean>(false);
  let guideOpen = $state<boolean>(false);
  let compareOpen = $state<boolean>(false);
  let rankingsOpen = $state<boolean>(false);
  let embedModalOpen = $state<boolean>(false);
  let embedMode = $state<boolean>(false);
  let activeYear = $state<number | null>(null);
  let deltaRange = $state<DeltaYearRange | null>(null);
  let palette = $state<ColorPaletteMode>("default");
  let reducedMotion = $state<boolean>(
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  let swUpdateHandle = $state<SwUpdateHandle | null>(null);
  let swBannerDismissed = $state<boolean>(false);
  let timeMachinePlaying = $state<boolean>(false);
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

  const deltaById = $derived.by(() => {
    const map = new Map<string, ScoreDeltaOutcome>();
    for (const outcome of mapDeltas) {
      const id = outcome.type === "Computed" ? outcome.delta.entity_id : outcome.entity_id;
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
    if (deltaRange) {
      for (const d of mapDeltas) {
        if (d.type === "Computed") computed++;
        else insufficient++;
      }
      let mappedComputed = 0;
      let mappedInsufficient = 0;
      for (const feature of loadedData.countriesGeoJson.features) {
        const d = deltaById.get(feature.properties.id);
        if (d?.type === "Computed") mappedComputed++;
        else mappedInsufficient++;
      }
      return { computed, insufficient, mappedComputed, mappedInsufficient };
    }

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
  const hoveredDelta = $derived(hovered ? (deltaById.get(hovered.id) ?? null) : null);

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

  const detailYear = $derived(deltaRange ? deltaRange.to : activeYear);

  const compareDetailsById = $derived.by(() => {
    const map = new Map<string, ScoreOutcome>();
    if (!compareOpen || !activeProfile || compareIds.length === 0) return map;
    const profileJson = JSON.stringify(activeProfile);
    for (const id of compareIds) {
      map.set(
        id,
        detailYear !== null
          ? bridge.compute_entity_detail_for_year(id, profileJson, detailYear)
          : bridge.compute_entity_detail(id, profileJson),
      );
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

  const soloIndicatorLabel = $derived.by(() => {
    if (!soloIndicatorId || !loadedData) return null;
    return i18n.indicatorLabel(
      soloIndicatorId,
      loadedData.indicators.find((ind) => ind.id === soloIndicatorId)?.label ?? soloIndicatorId,
    );
  });

  const activePerspectiveLabel = $derived.by(() => {
    if (!activeProfile) return i18n.presetTitle(basePresetId);
    const lens = soloIndicatorLabel
      ? `${i18n.m.weights.solo}: ${soloIndicatorLabel}`
      : hasCustomWeights
        ? `${i18n.presetTitle(basePresetId)} (${i18n.m.controls.customBadge})`
        : i18n.presetTitle(basePresetId);
    const scale = activeProfile.normalization === "ZScore" ? "Z-Score" : "0–100";
    if (deltaRange) {
      return `${lens} · ${scale} · Δ ${deltaRange.from}→${deltaRange.to}`;
    }
    return activeYear !== null ? `${lens} · ${scale} · ${activeYear}` : `${lens} · ${scale}`;
  });

  const currentBaseHref = $derived(
    typeof window !== "undefined"
      ? `${window.location.origin}${window.location.pathname}`
      : "https://biruni.app/",
  );

  const searchWithFocus = $derived.by(() => {
    if (!loadedData || !activeProfile) return "";
    return serializePerspectiveToSearch(
      basePresetId,
      activeProfile,
      loadedData.presets,
      selected?.id ?? null,
      i18n.locale,
      [],
      false,
      activeYear,
      deltaRange,
      palette,
    );
  });

  const searchWithoutFocus = $derived.by(() => {
    if (!loadedData || !activeProfile) return "";
    return serializePerspectiveToSearch(
      basePresetId,
      activeProfile,
      loadedData.presets,
      null,
      i18n.locale,
      [],
      false,
      activeYear,
      deltaRange,
      palette,
    );
  });

  const openInBiruniUrl = $derived(buildOpenInBiruniUrl(currentBaseHref, searchWithFocus));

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
      embedMode ? [] : compareIds,
      embedMode,
      activeYear,
      deltaRange,
      palette,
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

  function computeMapForActiveYear(profileJson: string, year: number | null): ScoreOutcome[] {
    return year !== null
      ? bridge.compute_map_scores_for_year(profileJson, year)
      : bridge.compute_map_scores(profileJson);
  }

  function computeDetailForActiveYear(
    entityId: string,
    profileJson: string,
    year: number | null,
  ): ScoreOutcome {
    return year !== null
      ? bridge.compute_entity_detail_for_year(entityId, profileJson, year)
      : bridge.compute_entity_detail(entityId, profileJson);
  }

  function applyProfileUpdate(
    nextProfile: WeightProfile,
    immediateUrl: boolean,
    yearOverride: number | null | undefined = undefined,
    deltaOverride: DeltaYearRange | null | undefined = undefined,
  ): void {
    const nextDelta = deltaOverride === undefined ? deltaRange : deltaOverride;
    const nextYear = nextDelta ? null : yearOverride === undefined ? activeYear : yearOverride;
    activeProfile = nextProfile;
    activeYear = nextYear;
    deltaRange = nextDelta;
    const profileJson = JSON.stringify(nextProfile);

    const t0 = performance.now();
    if (nextDelta) {
      const deltas = bridge.compute_map_deltas(profileJson, nextDelta.from, nextDelta.to);
      controllerRef?.applyDeltas(deltas, nextProfile.normalization);
      const elapsed = performance.now() - t0;
      mapDeltas = deltas;
      mapOutcomes = computeMapForActiveYear(profileJson, nextDelta.to);
      recordTiming(elapsed);
    } else {
      const outcomes = computeMapForActiveYear(profileJson, nextYear);
      controllerRef?.applyScores(outcomes, nextProfile.normalization);
      const elapsed = performance.now() - t0;
      mapOutcomes = outcomes;
      mapDeltas = [];
      recordTiming(elapsed);
    }

    if (selected) {
      const targetYear = nextDelta ? nextDelta.to : nextYear;
      selectedDetail = computeDetailForActiveYear(selected.id, profileJson, targetYear);
    }
    syncUrl(immediateUrl);
  }

  function handleToggleDelta(): void {
    if (!loadedData || !activeProfile) return;
    if (deltaRange) {
      applyProfileUpdate(activeProfile, true, activeYear, null);
      return;
    }
    const defaultRange = resolveDefaultDeltaRange(loadedData.availableYears);
    if (!defaultRange) return;
    timeMachinePlaying = false;
    applyProfileUpdate(activeProfile, true, null, defaultRange);
  }

  function handleChangeDeltaRange(range: DeltaYearRange): void {
    if (!loadedData || !activeProfile) return;
    if (
      range.from >= range.to ||
      !loadedData.availableYears.includes(range.from) ||
      !loadedData.availableYears.includes(range.to)
    ) {
      return;
    }
    timeMachinePlaying = false;
    applyProfileUpdate(activeProfile, true, null, range);
  }

  function handleComputeMoversDeltas(fromYear: number, toYear: number): ScoreDeltaOutcome[] {
    if (!activeProfile) return [];
    return bridge.compute_map_deltas(JSON.stringify(activeProfile), fromYear, toYear);
  }

  function handleSelectYear(year: number | null, stopPlayback = true): void {
    if (!loadedData || !activeProfile) return;
    if (stopPlayback && timeMachinePlaying) {
      timeMachinePlaying = false;
    }
    if (year !== null && !loadedData.availableYears.includes(year)) {
      return;
    }
    applyProfileUpdate(activeProfile, false, year);
  }

  function handleToggleTimeMachinePlay(): void {
    if (!loadedData || !activeProfile || loadedData.availableYears.length < 2) return;
    if (timeMachinePlaying) {
      timeMachinePlaying = false;
      return;
    }
    const years = loadedData.availableYears;
    const lastYear = years[years.length - 1]!;
    if (activeYear === null || activeYear >= lastYear) {
      applyProfileUpdate(activeProfile, false, years[0]!);
    }
    timeMachinePlaying = true;
  }

  function handleTogglePalette(): void {
    const next: ColorPaletteMode = palette === "cb" ? "default" : "cb";
    palette = next;
    controllerRef?.setPalette(next);
    syncUrl(true);
  }

  function handleApplySwUpdate(): void {
    swUpdateHandle?.applyUpdate();
  }

  $effect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotion = mq.matches;
    const onChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      if (e.matches && timeMachinePlaying) {
        timeMachinePlaying = false;
      }
    };
    mq.addEventListener("change", onChange);
    return () => {
      mq.removeEventListener("change", onChange);
    };
  });

  $effect(() => {
    if (!import.meta.env.PROD) return;
    return registerBiruniServiceWorker(import.meta.env.BASE_URL, (handle) => {
      swUpdateHandle = handle;
      swBannerDismissed = false;
    });
  });

  $effect(() => {
    if (!timeMachinePlaying) return;
    const stepMs = reducedMotion ? 1800 : 900;
    const id = setInterval(() => {
      if (!loadedData || !activeProfile || loadedData.availableYears.length < 2) {
        timeMachinePlaying = false;
        return;
      }
      const years = loadedData.availableYears;
      const curIdx = activeYear === null ? years.length - 1 : years.indexOf(activeYear);
      const nextIdx = curIdx + 1;
      if (nextIdx >= years.length) {
        timeMachinePlaying = false;
        return;
      }
      applyProfileUpdate(activeProfile, false, years[nextIdx]!);
    }, stepMs);
    return () => {
      clearInterval(id);
    };
  });

  function applyStateFromUrl(data: LoadedBiruniData, search: string): void {
    const parsed = parsePerspectiveFromUrl(
      search,
      data.presets,
      data.indicators.map((i) => i.id),
    );
    basePresetId = parsed.basePresetId;
    hasCustomWeights = parsed.hasCustomWeights;
    embedMode = parsed.embed;
    palette = parsed.palette;
    controllerRef?.setPalette(parsed.palette);
    timeMachinePlaying = false;

    const validDelta =
      parsed.deltaRange !== null &&
      data.availableYears.includes(parsed.deltaRange.from) &&
      data.availableYears.includes(parsed.deltaRange.to) &&
      parsed.deltaRange.from < parsed.deltaRange.to
        ? parsed.deltaRange
        : null;
    deltaRange = validDelta;

    const validYear =
      validDelta === null &&
      parsed.year !== null &&
      data.availableYears.includes(parsed.year)
        ? parsed.year
        : null;
    activeYear = validYear;

    const focusCountry = parsed.focusId ? findCountryById(data, parsed.focusId) : null;
    selected = focusCountry;
    controllerRef?.setSelectedCountry(focusCountry?.id ?? null);

    const validCompareIds = parsed.compareIds.filter((id) => findCountryById(data, id) !== null);
    compareIds = validCompareIds;
    if (validCompareIds.length > 0 && !parsed.embed) {
      compareOpen = true;
    }

    const profileJson = JSON.stringify(parsed.profile);
    const t0 = performance.now();
    if (validDelta) {
      const deltas = bridge.compute_map_deltas(profileJson, validDelta.from, validDelta.to);
      controllerRef?.applyDeltas(deltas, parsed.profile.normalization);
      const elapsed = performance.now() - t0;
      activeProfile = parsed.profile;
      mapDeltas = deltas;
      mapOutcomes = computeMapForActiveYear(profileJson, validDelta.to);
      recordTiming(elapsed);
    } else {
      const outcomes = computeMapForActiveYear(profileJson, validYear);
      controllerRef?.applyScores(outcomes, parsed.profile.normalization);
      const elapsed = performance.now() - t0;
      activeProfile = parsed.profile;
      mapOutcomes = outcomes;
      mapDeltas = [];
      recordTiming(elapsed);
    }

    selectedDetail = focusCountry
      ? computeDetailForActiveYear(
          focusCountry.id,
          profileJson,
          validDelta ? validDelta.to : validYear,
        )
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
    const initialPalette = untrack(() => palette);
    const controller = new BiruniMapController(
      container,
      data.countriesGeoJson,
      initialNorm,
      {
        onHover: (country) => {
          hovered = country;
        },
        onSelect: (country) => {
          selected = country;
          const currentProfile = activeProfile;
          if (country && currentProfile) {
            selectedDetail = computeDetailForActiveYear(
              country.id,
              JSON.stringify(currentProfile),
              detailYear,
            );
            if (typeof window !== "undefined" && window.innerWidth <= 768) {
              weightsOpen = false;
            }
          } else {
            selectedDetail = null;
          }
          syncUrl(true);
        },
      },
      initialPalette,
    );
    controllerRef = controller;
    untrack(() => {
      if (deltaRange && mapDeltas.length > 0 && activeProfile) {
        controller.applyDeltas(mapDeltas, activeProfile.normalization);
      } else if (mapOutcomes.length > 0 && activeProfile) {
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
      selectedDetail = computeDetailForActiveYear(
        country.id,
        JSON.stringify(activeProfile),
        detailYear,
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
      if (embedModalOpen) {
        embedModalOpen = false;
      } else if (compareOpen) {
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

    if (embedMode) return;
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
    if (guideOpen || attributionOpen || embedModalOpen) return;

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

<main class="viewport" class:drawer-open={selected !== null} class:embed-mode={embedMode}>
  <div
    class="map-canvas"
    bind:this={mapContainer}
    aria-label={i18n.m.app.mapAria}
  ></div>

  <div class="observatory-vignette" aria-hidden="true"></div>

  {#if loadedData && activeProfile}
    {#if !embedMode}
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
        embedOpen={embedModalOpen}
        deltaAvailable={loadedData.availableYears.length >= 2}
        deltaActive={deltaRange !== null}
        {palette}
        {lastComputeMs}
        onSelectPreset={handleSelectPreset}
        onChangeNormalization={handleChangeNormalization}
        onChangeAggregation={handleChangeAggregation}
        onToggleWeights={() => {
          weightsOpen = !weightsOpen;
        }}
        onToggleDelta={handleToggleDelta}
        onTogglePalette={handleTogglePalette}
        onOpenCompare={() => {
          rankingsOpen = false;
          embedModalOpen = false;
          compareOpen = true;
        }}
        onOpenRankings={() => {
          compareOpen = false;
          embedModalOpen = false;
          rankingsOpen = true;
        }}
        onOpenEmbed={() => {
          compareOpen = false;
          rankingsOpen = false;
          embedModalOpen = true;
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
    {:else}
      <header class="embed-badge glass-panel" aria-label={i18n.m.embed.badgeAria}>
        <span class="embed-brand">
          <span class="embed-dot" aria-hidden="true"></span>
          <strong>Biruni</strong>
        </span>
        <span class="embed-sep" aria-hidden="true">·</span>
        <span class="embed-lens">{activePerspectiveLabel}</span>
        <a
          class="embed-open-link"
          href={openInBiruniUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          {i18n.m.embed.openInBiruni} ↗
        </a>
      </header>
    {/if}

    <MapLegend
      mode={activeProfile.normalization}
      mappedComputed={snapshotCounts.mappedComputed}
      mappedInsufficient={snapshotCounts.mappedInsufficient}
      {soloIndicatorLabel}
      {deltaRange}
      {palette}
    />

    {#if !embedMode && loadedData.availableYears.length >= 2}
      <TimeMachineBar
        years={loadedData.availableYears}
        {activeYear}
        playing={timeMachinePlaying}
        {reducedMotion}
        {deltaRange}
        onSelectYear={(y) => handleSelectYear(y, true)}
        onTogglePlay={handleToggleTimeMachinePlay}
        onChangeDeltaRange={handleChangeDeltaRange}
        onExitDelta={() => {
          if (activeProfile) applyProfileUpdate(activeProfile, true, activeYear, null);
        }}
      />
    {/if}

    {#if !embedMode && swUpdateHandle && !swBannerDismissed}
      <aside class="sw-update-banner glass-panel" role="status" aria-live="polite">
        <span class="sw-dot" aria-hidden="true"></span>
        <span class="sw-text">{i18n.m.a11y.pwaUpdateText}</span>
        <button type="button" class="sw-reload-btn" onclick={handleApplySwUpdate}>
          {i18n.m.a11y.pwaReloadBtn}
        </button>
        <button
          type="button"
          class="sw-dismiss-btn"
          aria-label={i18n.m.a11y.pwaDismissAria}
          onclick={() => {
            swBannerDismissed = true;
          }}
        >
          ×
        </button>
      </aside>
    {/if}

    {#if hovered && hovered.id !== selected?.id && !weightsOpen}
      <HoverCard
        name={hovered.name}
        id={hovered.id}
        region={hovered.region}
        outcome={hoveredOutcome}
        deltaOutcome={hoveredDelta}
        {deltaRange}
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
        activeYear={detailYear}
        isCompared={compareIds.includes(selected.id)}
        compareFull={compareIds.length >= MAX_COMPARE_COUNTRIES}
        {soloIndicatorId}
        onToggleCompare={embedMode
          ? undefined
          : () => {
              if (selected) handleToggleCompare(selected.id);
            }}
        onSoloIndicator={embedMode ? undefined : handleSoloIndicator}
        onClose={clearSelection}
        onShareFocus={handleShareLink}
        {shareCopied}
      />
    {/if}

    {#if !embedMode}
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
    {:else}
      <footer class="embed-attribution" aria-label={i18n.m.app.footerSourcesBtn}>
        <span>{i18n.m.embed.attributionShort}</span>
        <span class="embed-snap tabular" dir="ltr">{loadedData.manifest.snapshot_id}</span>
      </footer>
    {/if}

    {#if !embedMode && attributionOpen}
      <AttributionModal
        manifest={loadedData.manifest}
        verification={loadedData.verification}
        onClose={() => {
          attributionOpen = false;
        }}
      />
    {/if}

    {#if !embedMode && guideOpen}
      <HowItWorksModal
        onClose={() => {
          guideOpen = false;
        }}
      />
    {/if}

    {#if !embedMode && embedModalOpen}
      <EmbedModal
        baseHref={currentBaseHref}
        {searchWithFocus}
        {searchWithoutFocus}
        focusedCountryName={selected ? i18n.countryName(selected.id, selected.name) : null}
        perspectiveLabel={activePerspectiveLabel}
        onClose={() => {
          embedModalOpen = false;
        }}
      />
    {/if}

    {#if !embedMode && compareOpen}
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

    {#if !embedMode && rankingsOpen}
      <RankingsModal
        countries={searchableCountries}
        {outcomeById}
        profile={activeProfile}
        snapshotId={loadedData.manifest.snapshot_id}
        worldDataSha256={loadedData.manifest.artifacts.world_data.sha256}
        {compareIds}
        availableYears={loadedData.availableYears}
        activeDeltaRange={deltaRange}
        onComputeDeltas={handleComputeMoversDeltas}
        onShowDeltaOnMap={handleChangeDeltaRange}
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

  .embed-badge {
    position: absolute;
    top: 12px;
    inset-inline-start: 12px;
    z-index: 20;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 6px 11px;
    border-radius: 999px;
    font-size: 0.74rem;
    max-width: calc(100vw - 24px);
    border-color: var(--border-gold);
  }

  .embed-brand {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--text-primary);
    letter-spacing: 0.01em;
    flex-shrink: 0;
  }

  .embed-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--accent-gold);
    box-shadow: 0 0 8px rgba(217, 171, 86, 0.55);
  }

  .embed-sep {
    color: var(--text-muted);
    flex-shrink: 0;
  }

  .embed-lens {
    color: var(--text-secondary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .embed-open-link {
    flex-shrink: 0;
    padding: 3px 9px;
    border-radius: 999px;
    background: rgba(79, 209, 181, 0.14);
    border: 1px solid rgba(79, 209, 181, 0.38);
    color: var(--accent-teal);
    font-size: 0.7rem;
    font-weight: 600;
    text-decoration: none;
    white-space: nowrap;
    transition: background 0.14s ease;
  }

  .embed-open-link:hover {
    background: rgba(79, 209, 181, 0.24);
  }

  .embed-attribution {
    position: absolute;
    inset-inline-end: 12px;
    bottom: 10px;
    z-index: 15;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 0.63rem;
    color: var(--text-muted);
    background: rgba(7, 14, 24, 0.8);
    padding: 3px 8px;
    border-radius: 6px;
    border: 1px solid rgba(148, 163, 184, 0.14);
    max-width: calc(100vw - 24px);
  }

  .embed-snap {
    font-family: var(--font-mono);
    color: var(--accent-gold);
    padding-inline-start: 6px;
    border-inline-start: 1px solid rgba(148, 163, 184, 0.22);
    white-space: nowrap;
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

  .sw-update-banner {
    position: absolute;
    bottom: 116px;
    inset-inline-end: 16px;
    z-index: 35;
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 8px 12px;
    border-radius: var(--radius-md);
    border-color: rgba(79, 209, 181, 0.45);
    max-width: calc(100vw - 32px);
    font-size: 0.76rem;
    color: var(--text-primary);
    transition: inset-inline-end 0.18s ease;
  }

  .viewport.drawer-open .sw-update-banner {
    inset-inline-end: 432px;
  }

  @media (max-width: 1180px) {
    .viewport.drawer-open .sw-update-banner {
      inset-inline-end: 396px;
    }
  }

  @media (max-width: 768px) {
    .viewport.drawer-open .sw-update-banner {
      inset-inline-end: 10px;
    }
  }

  .sw-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--accent-teal);
    box-shadow: 0 0 8px rgba(79, 209, 181, 0.65);
    flex-shrink: 0;
  }

  .sw-text {
    line-height: 1.3;
  }

  .sw-reload-btn {
    appearance: none;
    border: 1px solid rgba(79, 209, 181, 0.55);
    background: rgba(79, 209, 181, 0.16);
    color: var(--accent-teal);
    font-family: var(--font-sans);
    font-size: 0.74rem;
    font-weight: 600;
    padding: 4px 10px;
    border-radius: 7px;
    cursor: pointer;
    white-space: nowrap;
  }

  .sw-reload-btn:hover {
    background: rgba(79, 209, 181, 0.28);
  }

  .sw-dismiss-btn {
    appearance: none;
    border: none;
    background: transparent;
    color: var(--text-muted);
    font-size: 1rem;
    line-height: 1;
    cursor: pointer;
    padding: 2px 4px;
  }

  .sw-dismiss-btn:hover {
    color: var(--text-primary);
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  @media (max-width: 640px) {
    .sw-update-banner {
      bottom: 188px;
      inset-inline: 10px;
      width: auto;
      max-width: none;
      justify-content: space-between;
    }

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

    .embed-badge {
      top: 8px;
      inset-inline-start: 8px;
      max-width: calc(100vw - 16px);
      padding: 5px 9px;
      gap: 6px;
      font-size: 0.69rem;
    }

    .embed-attribution {
      inset-inline: 10px;
      bottom: 4px;
      max-width: none;
      justify-content: center;
      flex-wrap: wrap;
      font-size: 0.57rem;
      gap: 4px 6px;
    }
  }
</style>
