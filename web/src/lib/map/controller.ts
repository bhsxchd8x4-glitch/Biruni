import type { NormalizationMode, ScoreDeltaOutcome, ScoreOutcome } from "@biruni/schema";
import type { FeatureCollection, Geometry, LineString } from "geojson";
import maplibregl, {
  type LngLatBoundsLike,
  type Map as MapLibreMap,
  type StyleSpecification,
} from "maplibre-gl";
import type { CountriesGeoJson, CountryFeatureProperties } from "../core/snapshot-loader";
import {
  buildFillColorExpression,
  createInsufficientHatchImage,
  OBSERVATORY_COLORS,
  type ColorPaletteMode,
  type MapVisualMode,
} from "./palette";

const COUNTRIES_SOURCE_ID = "biruni-countries";
const GRATICULE_SOURCE_ID = "biruni-graticule";
const HATCH_IMAGE_ID = "insufficient-data-hatch";

export interface HoveredCountry {
  id: string;
  name: string;
  region: string;
  x: number;
  y: number;
}

export interface SelectedCountry {
  id: string;
  name: string;
  region: string;
}

export interface MapControllerCallbacks {
  onHover?: (country: HoveredCountry | null) => void;
  onSelect?: (country: SelectedCountry | null) => void;
}

/**
 * Generates a lightweight 30-degree celestial/cartographic graticule for the
 * Dark Observatory aesthetic with zero external tile dependencies.
 */
function buildGraticuleGeoJson(): FeatureCollection<LineString, { kind: "equator" | "grid" }> {
  const features: FeatureCollection<LineString, { kind: "equator" | "grid" }>["features"] = [];

  for (let lon = -180; lon <= 180; lon += 30) {
    const coords: [number, number][] = [];
    for (let lat = -84; lat <= 84; lat += 6) {
      coords.push([lon, lat]);
    }
    features.push({
      type: "Feature",
      properties: { kind: "grid" },
      geometry: { type: "LineString", coordinates: coords },
    });
  }

  for (let lat = -60; lat <= 60; lat += 30) {
    const coords: [number, number][] = [];
    for (let lon = -180; lon <= 180; lon += 6) {
      coords.push([lon, lat]);
    }
    features.push({
      type: "Feature",
      properties: { kind: lat === 0 ? "equator" : "grid" },
      geometry: { type: "LineString", coordinates: coords },
    });
  }

  return { type: "FeatureCollection", features };
}

function buildObservatoryStyle(
  countriesGeoJson: CountriesGeoJson,
  initialMode: MapVisualMode,
  initialPalette: ColorPaletteMode = "default",
): StyleSpecification {
  return {
    version: 8,
    name: "Biruni Dark Observatory",
    sources: {
      [GRATICULE_SOURCE_ID]: {
        type: "geojson",
        data: buildGraticuleGeoJson(),
      },
      [COUNTRIES_SOURCE_ID]: {
        type: "geojson",
        data: countriesGeoJson,
        promoteId: "id",
      },
    },
    layers: [
      {
        id: "observatory-ocean",
        type: "background",
        paint: {
          "background-color": OBSERVATORY_COLORS.ocean,
        },
      },
      {
        id: "observatory-graticule",
        type: "line",
        source: GRATICULE_SOURCE_ID,
        paint: {
          "line-color": [
            "case",
            ["==", ["get", "kind"], "equator"],
            OBSERVATORY_COLORS.equator,
            OBSERVATORY_COLORS.graticule,
          ],
          "line-width": ["case", ["==", ["get", "kind"], "equator"], 1.0, 0.6],
          "line-dasharray": [4, 4],
        },
      },
      {
        id: "countries-fill",
        type: "fill",
        source: COUNTRIES_SOURCE_ID,
        paint: {
          "fill-color": buildFillColorExpression(initialMode, initialPalette),
          "fill-opacity": 0.94,
        },
      },
      {
        id: "countries-insufficient-hatch",
        type: "fill",
        source: COUNTRIES_SOURCE_ID,
        paint: {
          "fill-pattern": HATCH_IMAGE_ID,
          "fill-opacity": [
            "case",
            ["==", ["feature-state", "status"], "insufficient"],
            0.9,
            0,
          ],
        },
      },
      {
        id: "countries-border",
        type: "line",
        source: COUNTRIES_SOURCE_ID,
        paint: {
          "line-color": OBSERVATORY_COLORS.border,
          "line-width": ["interpolate", ["linear"], ["zoom"], 1, 0.55, 4, 1.0, 7, 1.4],
          "line-opacity": 0.9,
        },
      },
      {
        id: "countries-hover-outline",
        type: "line",
        source: COUNTRIES_SOURCE_ID,
        paint: {
          "line-color": [
            "case",
            ["boolean", ["feature-state", "selected"], false],
            OBSERVATORY_COLORS.selectedBorder,
            ["boolean", ["feature-state", "hover"], false],
            OBSERVATORY_COLORS.hoverBorder,
            "rgba(0,0,0,0)",
          ],
          "line-width": [
            "case",
            ["boolean", ["feature-state", "selected"], false],
            2.1,
            ["boolean", ["feature-state", "hover"], false],
            1.4,
            0,
          ],
        },
      },
    ],
  };
}

function extendBoundsFromCoords(
  coords: unknown,
  acc: { minLon: number; minLat: number; maxLon: number; maxLat: number },
): void {
  if (!Array.isArray(coords) || coords.length === 0) return;
  if (typeof coords[0] === "number" && typeof coords[1] === "number") {
    const lon = coords[0];
    const lat = coords[1];
    if (lon < acc.minLon) acc.minLon = lon;
    if (lon > acc.maxLon) acc.maxLon = lon;
    if (lat < acc.minLat) acc.minLat = lat;
    if (lat > acc.maxLat) acc.maxLat = lat;
    return;
  }
  for (const child of coords) {
    extendBoundsFromCoords(child, acc);
  }
}

function geometryBounds(geometry: Geometry): LngLatBoundsLike | null {
  const acc = { minLon: Infinity, minLat: Infinity, maxLon: -Infinity, maxLat: -Infinity };
  if (geometry.type === "GeometryCollection") {
    for (const g of geometry.geometries) {
      if ("coordinates" in g) extendBoundsFromCoords(g.coordinates, acc);
    }
  } else {
    extendBoundsFromCoords(geometry.coordinates, acc);
  }
  if (!Number.isFinite(acc.minLon) || !Number.isFinite(acc.maxLon)) return null;
  // Countries spanning the antimeridian (e.g. Russia, Fiji, USA) produce >220° raw lon span;
  // skip extreme antimeridian zoom jumps so the camera stays centered cleanly.
  if (acc.maxLon - acc.minLon > 220) return null;
  return [
    [acc.minLon, acc.minLat],
    [acc.maxLon, acc.maxLat],
  ];
}

/**
 * Isolated imperative MapLibre GL JS controller.
 * All score/mode updates mutate MapLibre feature-states directly without
 * re-rendering Svelte component trees or rebuilding GeoJSON sources.
 */
export class BiruniMapController {
  private readonly map: MapLibreMap;
  private readonly knownFeatureIds: Set<string>;
  private readonly featureBoundsById: Map<string, LngLatBoundsLike>;
  private readonly callbacks: MapControllerCallbacks;
  private isLoaded = false;
  private pendingScores: { outcomes: ScoreOutcome[]; mode: NormalizationMode } | null = null;
  private pendingDeltas: { deltas: ScoreDeltaOutcome[]; mode: NormalizationMode } | null = null;
  private currentMode: MapVisualMode;
  private currentPalette: ColorPaletteMode;
  private hoveredId: string | null = null;
  private selectedId: string | null = null;
  private destroyed = false;

  constructor(
    container: HTMLElement,
    countriesGeoJson: CountriesGeoJson,
    initialMode: MapVisualMode,
    callbacks: MapControllerCallbacks = {},
    initialPalette: ColorPaletteMode = "default",
  ) {
    this.callbacks = callbacks;
    this.currentMode = initialMode;
    this.currentPalette = initialPalette;
    this.knownFeatureIds = new Set(
      countriesGeoJson.features
        .map((f) => f.properties?.id)
        .filter((id): id is string => typeof id === "string" && id.length > 0),
    );
    this.featureBoundsById = new Map();
    for (const f of countriesGeoJson.features) {
      const id = f.properties?.id;
      if (typeof id === "string" && id.length > 0 && f.geometry) {
        const bounds = geometryBounds(f.geometry);
        if (bounds) this.featureBoundsById.set(id, bounds);
      }
    }

    const compactViewport = container.clientWidth < 640;

    this.map = new maplibregl.Map({
      container,
      style: buildObservatoryStyle(countriesGeoJson, initialMode, initialPalette),
      center: compactViewport ? [15, 16] : [12, 18],
      zoom: compactViewport ? 0.65 : 1.45,
      minZoom: 0.4,
      maxZoom: 7.5,
      renderWorldCopies: false,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      attributionControl: false,
    });

    this.map.addControl(
      new maplibregl.NavigationControl({ showCompass: false, visualizePitch: false }),
      "bottom-right",
    );

    this.map.on("styleimagemissing", (e) => {
      if (this.destroyed || e.id !== HATCH_IMAGE_ID) return;
      if (!this.map.hasImage(HATCH_IMAGE_ID)) {
        this.map.addImage(HATCH_IMAGE_ID, createInsufficientHatchImage(16), { pixelRatio: 1 });
      }
    });

    this.map.on("load", () => {
      if (this.destroyed) return;
      if (!this.map.hasImage(HATCH_IMAGE_ID)) {
        this.map.addImage(HATCH_IMAGE_ID, createInsufficientHatchImage(16), { pixelRatio: 1 });
      }
      this.isLoaded = true;
      this.map.setPaintProperty(
        "countries-fill",
        "fill-color",
        buildFillColorExpression(this.currentMode, this.currentPalette),
      );
      if (this.pendingDeltas) {
        const pending = this.pendingDeltas;
        this.pendingDeltas = null;
        this.pendingScores = null;
        this.applyDeltas(pending.deltas, pending.mode);
      } else if (this.pendingScores) {
        const pending = this.pendingScores;
        this.pendingScores = null;
        this.applyScores(pending.outcomes, pending.mode);
      }
      if (this.selectedId !== null && this.knownFeatureIds.has(this.selectedId)) {
        this.map.setFeatureState(
          { source: COUNTRIES_SOURCE_ID, id: this.selectedId },
          { selected: true },
        );
      }
    });

    this.bindInteractions();
  }

  private bindInteractions(): void {
    this.map.on("mousemove", "countries-fill", (e) => {
      const feature = e.features?.[0];
      const props = feature?.properties as Partial<CountryFeatureProperties> | undefined;
      const id = typeof props?.id === "string" ? props.id : null;
      if (!id) return;

      this.map.getCanvas().style.cursor = "pointer";
      if (this.hoveredId !== id) {
        if (this.hoveredId !== null) {
          this.map.setFeatureState(
            { source: COUNTRIES_SOURCE_ID, id: this.hoveredId },
            { hover: false },
          );
        }
        this.hoveredId = id;
        this.map.setFeatureState({ source: COUNTRIES_SOURCE_ID, id }, { hover: true });
      }

      this.callbacks.onHover?.({
        id,
        name: props?.name ?? id,
        region: props?.region ?? "",
        x: e.point.x,
        y: e.point.y,
      });
    });

    this.map.on("mouseleave", "countries-fill", () => {
      this.map.getCanvas().style.cursor = "";
      if (this.hoveredId !== null) {
        this.map.setFeatureState(
          { source: COUNTRIES_SOURCE_ID, id: this.hoveredId },
          { hover: false },
        );
        this.hoveredId = null;
      }
      this.callbacks.onHover?.(null);
    });

    this.map.on("click", "countries-fill", (e) => {
      const feature = e.features?.[0];
      const props = feature?.properties as Partial<CountryFeatureProperties> | undefined;
      const id = typeof props?.id === "string" ? props.id : null;
      if (!id) return;

      this.setSelectedCountry(id);
      this.callbacks.onSelect?.({
        id,
        name: props?.name ?? id,
        region: props?.region ?? "",
      });
    });

    this.map.on("click", (e) => {
      const hits = this.map.queryRenderedFeatures(e.point, { layers: ["countries-fill"] });
      if (hits.length === 0 && this.selectedId !== null) {
        this.setSelectedCountry(null);
        this.callbacks.onSelect?.(null);
      }
    });
  }

  public setSelectedCountry(id: string | null): void {
    if (!this.isLoaded) {
      this.selectedId = id;
      return;
    }
    if (this.selectedId !== null && this.knownFeatureIds.has(this.selectedId)) {
      this.map.setFeatureState(
        { source: COUNTRIES_SOURCE_ID, id: this.selectedId },
        { selected: false },
      );
    }
    this.selectedId = id;
    if (id !== null && this.knownFeatureIds.has(id)) {
      this.map.setFeatureState({ source: COUNTRIES_SOURCE_ID, id }, { selected: true });
    }
  }

  public focusCountry(id: string): void {
    if (!this.isLoaded) return;
    const bounds = this.featureBoundsById.get(id);
    if (!bounds) return;
    const container = this.map.getContainer();
    const wideViewport = container.clientWidth > 768;
    const isRtl =
      typeof document !== "undefined" && document.documentElement.dir === "rtl";
    const mobileBottom = Math.max(
      0,
      Math.min(Math.round(container.clientHeight * 0.62), container.clientHeight - 190),
    );
    const reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.map.fitBounds(bounds, {
      padding: wideViewport
        ? {
            top: 140,
            bottom: 80,
            left: isRtl ? 440 : 60,
            right: isRtl ? 60 : 440,
          }
        : { top: 120, bottom: mobileBottom, left: 24, right: 24 },
      maxZoom: 4.2,
      duration: reducedMotion ? 0 : 650,
    });
  }

  public setPalette(palette: ColorPaletteMode): void {
    if (palette === this.currentPalette) return;
    this.currentPalette = palette;
    if (this.isLoaded) {
      this.map.setPaintProperty(
        "countries-fill",
        "fill-color",
        buildFillColorExpression(this.currentMode, this.currentPalette),
      );
    }
  }

  public applyScores(outcomes: ScoreOutcome[], mode: NormalizationMode): void {
    if (!this.isLoaded) {
      this.pendingScores = { outcomes, mode };
      this.pendingDeltas = null;
      return;
    }

    if (mode !== this.currentMode) {
      this.currentMode = mode;
      this.map.setPaintProperty(
        "countries-fill",
        "fill-color",
        buildFillColorExpression(mode, this.currentPalette),
      );
    }

    for (const outcome of outcomes) {
      if (outcome.type === "Computed") {
        const id = outcome.score.entity_id;
        if (!this.knownFeatureIds.has(id)) continue;
        this.map.setFeatureState(
          { source: COUNTRIES_SOURCE_ID, id },
          {
            status: "computed",
            score: outcome.score.overall_score,
          },
        );
      } else {
        const id = outcome.entity_id;
        if (!this.knownFeatureIds.has(id)) continue;
        this.map.setFeatureState(
          { source: COUNTRIES_SOURCE_ID, id },
          {
            status: "insufficient",
            score: null,
          },
        );
      }
    }
  }

  public applyDeltas(deltas: ScoreDeltaOutcome[], mode: NormalizationMode): void {
    if (!this.isLoaded) {
      this.pendingDeltas = { deltas, mode };
      this.pendingScores = null;
      return;
    }

    const visualMode: MapVisualMode = mode === "ZScore" ? "DeltaZScore" : "DeltaAnchored";
    if (visualMode !== this.currentMode) {
      this.currentMode = visualMode;
      this.map.setPaintProperty(
        "countries-fill",
        "fill-color",
        buildFillColorExpression(visualMode, this.currentPalette),
      );
    }

    for (const outcome of deltas) {
      if (outcome.type === "Computed") {
        const id = outcome.delta.entity_id;
        if (!this.knownFeatureIds.has(id)) continue;
        this.map.setFeatureState(
          { source: COUNTRIES_SOURCE_ID, id },
          {
            status: "computed",
            score: outcome.delta.delta,
          },
        );
      } else {
        const id = outcome.entity_id;
        if (!this.knownFeatureIds.has(id)) continue;
        this.map.setFeatureState(
          { source: COUNTRIES_SOURCE_ID, id },
          {
            status: "insufficient",
            score: null,
          },
        );
      }
    }
  }

  public destroy(): void {
    this.destroyed = true;
    this.map.remove();
  }
}
