import type { NormalizationMode } from "@biruni/schema";
import type { ExpressionSpecification } from "maplibre-gl";

export type MapVisualMode =
  | NormalizationMode
  | "DeltaAnchored"
  | "DeltaZScore";

export type ColorPaletteMode = "default" | "cb";

export interface ColorStop {
  value: number;
  color: string;
}

/**
 * Dark Observatory sequential palette for AnchoredPercent (0–100).
 * Perceptually ordered from muted terracotta (low) through warm astrolabe ochre (mid)
 * to luminous observatory teal-emerald (high).
 */
export const ANCHORED_COLOR_STOPS: readonly ColorStop[] = [
  { value: 0, color: "#6d2932" },
  { value: 25, color: "#9c4338" },
  { value: 45, color: "#c97d3b" },
  { value: 60, color: "#b6a64c" },
  { value: 75, color: "#3d9b85" },
  { value: 90, color: "#2ab7b0" },
  { value: 100, color: "#5ce1e6" },
];

/**
 * Cividis-inspired colorblind-safe sequential palette (0–100) for deuteranopia,
 * protanopia, and tritanopia accessibility on dark observatory backgrounds.
 */
export const CB_ANCHORED_COLOR_STOPS: readonly ColorStop[] = [
  { value: 0, color: "#00204d" },
  { value: 20, color: "#1f3c6d" },
  { value: 40, color: "#545b6c" },
  { value: 60, color: "#7e7c75" },
  { value: 80, color: "#b8a858" },
  { value: 100, color: "#fde737" },
];

/**
 * Dark Observatory diverging palette for Z-Score mode centered cleanly at 0.0.
 */
export const ZSCORE_COLOR_STOPS: readonly ColorStop[] = [
  { value: -2.0, color: "#a63a42" },
  { value: -1.0, color: "#c96d49" },
  { value: 0.0, color: "#33465e" },
  { value: 1.0, color: "#2f9c95" },
  { value: 2.0, color: "#5ce1e6" },
];

/**
 * Colorblind-safe Blue–Neutral–Gold diverging palette for Z-Score mode (-2σ..+2σ).
 */
export const CB_ZSCORE_COLOR_STOPS: readonly ColorStop[] = [
  { value: -2.0, color: "#1d5fa7" },
  { value: -1.0, color: "#5c96cc" },
  { value: 0.0, color: "#3b4758" },
  { value: 1.0, color: "#d6a438" },
  { value: 2.0, color: "#fde737" },
];

/**
 * Diverging palette for AnchoredPercent score deltas (e.g. -15 to +15 points) centered at 0.
 */
export const DELTA_ANCHORED_COLOR_STOPS: readonly ColorStop[] = [
  { value: -15, color: "#a63a42" },
  { value: -6, color: "#c96d49" },
  { value: 0, color: "#33465e" },
  { value: 6, color: "#2f9c95" },
  { value: 15, color: "#5ce1e6" },
];

/**
 * Colorblind-safe Blue–Neutral–Gold diverging palette for AnchoredPercent score deltas.
 */
export const CB_DELTA_ANCHORED_COLOR_STOPS: readonly ColorStop[] = [
  { value: -15, color: "#1d5fa7" },
  { value: -6, color: "#5c96cc" },
  { value: 0, color: "#3b4758" },
  { value: 6, color: "#d6a438" },
  { value: 15, color: "#fde737" },
];

/**
 * Diverging palette for Z-Score deltas (e.g. -1.0σ to +1.0σ) centered at 0.
 */
export const DELTA_ZSCORE_COLOR_STOPS: readonly ColorStop[] = [
  { value: -1.0, color: "#a63a42" },
  { value: -0.4, color: "#c96d49" },
  { value: 0.0, color: "#33465e" },
  { value: 0.4, color: "#2f9c95" },
  { value: 1.0, color: "#5ce1e6" },
];

/**
 * Colorblind-safe Blue–Neutral–Gold diverging palette for Z-Score deltas.
 */
export const CB_DELTA_ZSCORE_COLOR_STOPS: readonly ColorStop[] = [
  { value: -1.0, color: "#1d5fa7" },
  { value: -0.4, color: "#5c96cc" },
  { value: 0.0, color: "#3b4758" },
  { value: 0.4, color: "#d6a438" },
  { value: 1.0, color: "#fde737" },
];

export function stopsForMode(
  mode: MapVisualMode,
  palette: ColorPaletteMode = "default",
): readonly ColorStop[] {
  if (palette === "cb") {
    switch (mode) {
      case "ZScore":
        return CB_ZSCORE_COLOR_STOPS;
      case "DeltaAnchored":
        return CB_DELTA_ANCHORED_COLOR_STOPS;
      case "DeltaZScore":
        return CB_DELTA_ZSCORE_COLOR_STOPS;
      default:
        return CB_ANCHORED_COLOR_STOPS;
    }
  }
  switch (mode) {
    case "ZScore":
      return ZSCORE_COLOR_STOPS;
    case "DeltaAnchored":
      return DELTA_ANCHORED_COLOR_STOPS;
    case "DeltaZScore":
      return DELTA_ZSCORE_COLOR_STOPS;
    default:
      return ANCHORED_COLOR_STOPS;
  }
}

export const OBSERVATORY_COLORS = {
  ocean: "#070e18",
  graticule: "rgba(148, 163, 184, 0.08)",
  equator: "rgba(217, 171, 86, 0.16)",
  insufficientBase: "#162233",
  unmappedBase: "#101a28",
  border: "#0a1320",
  hoverBorder: "#e2e8f0",
  selectedBorder: "#e6b863",
} as const;

export function buildFillColorExpression(
  mode: MapVisualMode,
  palette: ColorPaletteMode = "default",
): ExpressionSpecification {
  const stops = stopsForMode(mode, palette);
  const fallbackVal = mode === "AnchoredPercent" ? 50 : 0;
  const interpolateArgs: unknown[] = [
    "interpolate",
    ["linear"],
    ["coalesce", ["feature-state", "score"], fallbackVal],
  ];
  for (const stop of stops) {
    interpolateArgs.push(stop.value, stop.color);
  }

  return [
    "case",
    ["==", ["feature-state", "status"], "computed"],
    interpolateArgs as ExpressionSpecification,
    ["==", ["feature-state", "status"], "insufficient"],
    OBSERVATORY_COLORS.insufficientBase,
    OBSERVATORY_COLORS.unmappedBase,
  ];
}

export function buildLegendGradient(
  mode: MapVisualMode,
  palette: ColorPaletteMode = "default",
): string {
  const stops = stopsForMode(mode, palette);
  const min = stops[0]?.value ?? 0;
  const max = stops[stops.length - 1]?.value ?? 100;
  const span = max - min || 1;
  const parts = stops.map((s) => `${s.color} ${Math.round(((s.value - min) / span) * 100)}%`);
  return `linear-gradient(90deg, ${parts.join(", ")})`;
}

/**
 * Generates a crisp diagonal hatch ImageData tile used by MapLibre as a `fill-pattern`
 * for `ScoreOutcome::InsufficientData` so missing/low-coverage countries are never
 * visually confused with a low score (`0`).
 */
export function createInsufficientHatchImage(size = 16): {
  width: number;
  height: number;
  data: Uint8Array;
} {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const diag = (x + y) % 8;
      const idx = (y * size + x) * 4;
      if (diag === 0 || diag === 1) {
        // Subtle cool slate-silver diagonal stripe
        data[idx] = 148;
        data[idx + 1] = 168;
        data[idx + 2] = 194;
        data[idx + 3] = 135;
      } else {
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
      }
    }
  }
  return { width: size, height: size, data };
}
