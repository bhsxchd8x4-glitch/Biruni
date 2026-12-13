<script lang="ts">
  import type { ScoreOutcome } from "@biruni/schema";
  import { createCoreBridge } from "./lib/core/bridge";
  import { bootBiruniSnapshot, type LoadedBiruniData } from "./lib/core/snapshot-loader";
  import {
    BiruniMapController,
    type HoveredCountry,
    type SelectedCountry,
  } from "./lib/map/controller";
  import HoverCard from "./lib/components/HoverCard.svelte";
  import MapLegend from "./lib/components/MapLegend.svelte";
  import TopBar from "./lib/components/TopBar.svelte";

  const bridge = createCoreBridge();

  let mapContainer = $state<HTMLDivElement | null>(null);
  let loadedData = $state<LoadedBiruniData | null>(null);
  let bootError = $state<string | null>(null);
  let hovered = $state<HoveredCountry | null>(null);
  let selected = $state<SelectedCountry | null>(null);
  let selectedDetail = $state<ScoreOutcome | null>(null);

  const outcomeById = $derived.by(() => {
    const map = new Map<string, ScoreOutcome>();
    if (!loadedData) return map;
    for (const outcome of loadedData.initialOutcomes) {
      const id = outcome.type === "Computed" ? outcome.score.entity_id : outcome.entity_id;
      map.set(id, outcome);
    }
    return map;
  });

  const snapshotCounts = $derived.by(() => {
    if (!loadedData) return { computed: 0, insufficient: 0, mappedComputed: 0, mappedInsufficient: 0 };
    let computed = 0;
    let insufficient = 0;
    for (const outcome of loadedData.initialOutcomes) {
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

  let controllerRef: BiruniMapController | null = null;

  // Boot snapshot + MoonBit core once on mount
  $effect(() => {
    let cancelled = false;
    bootBiruniSnapshot(bridge)
      .then((data) => {
        if (!cancelled) {
          loadedData = data;
        }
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

  // Mount isolated imperative MapLibre controller once data + container are ready
  $effect(() => {
    const container = mapContainer;
    const data = loadedData;
    if (!container || !data) return;

    const controller = new BiruniMapController(
      container,
      data.countriesGeoJson,
      data.initialProfile.normalization,
      {
        onHover: (country) => {
          hovered = country;
        },
        onSelect: (country) => {
          selected = country;
          if (country) {
            selectedDetail = bridge.compute_entity_detail(
              country.id,
              JSON.stringify(data.initialProfile),
            );
          } else {
            selectedDetail = null;
          }
        },
      },
    );
    controllerRef = controller;
    controller.applyScores(data.initialOutcomes, data.initialProfile.normalization);

    return () => {
      controllerRef = null;
      controller.destroy();
    };
  });

  function clearSelection(): void {
    selected = null;
    selectedDetail = null;
    controllerRef?.setSelectedCountry(null);
  }

  function handleWindowKeydown(e: KeyboardEvent): void {
    if (e.key === "Escape" && selected) {
      clearSelection();
    }
  }
</script>

<svelte:window onkeydown={handleWindowKeydown} />

<main class="viewport">
  <div
    class="map-canvas"
    bind:this={mapContainer}
    aria-label="Interactive Biruni world map"
  ></div>

  <div class="observatory-vignette" aria-hidden="true"></div>

  {#if loadedData}
    <TopBar
      summary={loadedData.summary}
      integrity={loadedData.integrity}
      activeProfile={loadedData.initialProfile}
      computedCount={snapshotCounts.computed}
      insufficientCount={snapshotCounts.insufficient}
    />

    <MapLegend
      mode={loadedData.initialProfile.normalization}
      mappedComputed={snapshotCounts.mappedComputed}
      mappedInsufficient={snapshotCounts.mappedInsufficient}
    />

    {#if hovered && hovered.id !== selected?.id}
      <HoverCard
        name={hovered.name}
        id={hovered.id}
        region={hovered.region}
        outcome={hoveredOutcome}
        mode={loadedData.initialProfile.normalization}
        x={hovered.x}
        y={hovered.y}
      />
    {/if}

    {#if selected}
      <HoverCard
        name={selected.name}
        id={selected.id}
        region={selected.region}
        outcome={selectedDetail}
        mode={loadedData.initialProfile.normalization}
        pinned={true}
        onClose={clearSelection}
      />
    {/if}

    <footer class="attribution" aria-label="Cartographic attribution">
      Boundaries: Natural Earth (de facto, Public Domain) · Data: World Bank, WHO, V-Dem, RSF, OWID
    </footer>
  {:else if bootError}
    <section class="status-overlay" role="alert">
      <div class="status-card glass-panel">
        <h1>Snapshot Verification Failed</h1>
        <p>{bootError}</p>
      </div>
    </section>
  {:else}
    <section class="status-overlay" aria-live="polite">
      <div class="status-card glass-panel">
        <div class="spinner" aria-hidden="true"></div>
        <p>Initializing MoonBit core &amp; verifying snapshot…</p>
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
    right: 16px;
    bottom: 8px;
    z-index: 15;
    font-size: 0.66rem;
    color: var(--text-muted);
    background: rgba(7, 14, 24, 0.72);
    padding: 3px 8px;
    border-radius: 6px;
    border: 1px solid rgba(148, 163, 184, 0.1);
    max-width: calc(100vw - 32px);
    overflow: hidden;
    text-overflow: ellipsis;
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

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  @media (max-width: 640px) {
    .attribution {
      left: 10px;
      right: 10px;
      bottom: 4px;
      max-width: none;
      white-space: normal;
      line-height: 1.25;
      text-align: center;
      font-size: 0.58rem;
      padding: 3px 6px;
    }
  }
</style>
