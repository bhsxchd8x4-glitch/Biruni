import type { AggregationMode, NormalizationMode, WeightProfile } from "@biruni/schema";
import type { ColorPaletteMode } from "../map/palette";

export interface DeltaYearRange {
  from: number;
  to: number;
}

export interface PerspectiveUrlState {
  basePresetId: string;
  profile: WeightProfile;
  focusId: string | null;
  compareIds: string[];
  hasCustomWeights: boolean;
  embed: boolean;
  year: number | null;
  deltaRange: DeltaYearRange | null;
  palette: ColorPaletteMode;
}

export function resolveDefaultDeltaRange(
  availableYears: readonly number[],
): DeltaYearRange | null {
  if (availableYears.length < 2) return null;
  if (availableYears.includes(2019) && availableYears.includes(2024)) {
    return { from: 2019, to: 2024 };
  }
  const to = availableYears[availableYears.length - 1]!;
  const from = availableYears[Math.max(0, availableYears.length - 6)]!;
  return from < to ? { from, to } : { from: availableYears[0]!, to };
}

const DEFAULT_PRESET_ID = "balanced";
const MAX_WEIGHT = 5;
export const MAX_COMPARE_COUNTRIES = 3;
export const DEFAULT_EMBED_HEIGHT = 560;
export const MIN_EMBED_HEIGHT = 320;
export const MAX_EMBED_HEIGHT = 1200;

function roundWeight(value: number): number {
  const clamped = Math.min(MAX_WEIGHT, Math.max(0, value));
  return Math.round(clamped * 100) / 100;
}

function weightsMatchPreset(
  weights: Record<string, number>,
  presetWeights: Record<string, number>,
): boolean {
  const keys = new Set([...Object.keys(weights), ...Object.keys(presetWeights)]);
  for (const key of keys) {
    const a = weights[key] ?? 0;
    const b = presetWeights[key] ?? 0;
    if (Math.abs(a - b) > 1e-6) return false;
  }
  return true;
}

/**
 * Parses URL query parameters (`preset`, `mode`, `agg`, `focus`, `w`) into a valid
 * MoonBit `WeightProfile` + optional focused ISO-3 country code.
 */
export function parsePerspectiveFromUrl(
  search: string,
  presets: WeightProfile[],
  validIndicatorIds: readonly string[],
): PerspectiveUrlState {
  const params = new URLSearchParams(search);
  const requestedPreset = params.get("preset")?.trim().toLowerCase() ?? DEFAULT_PRESET_ID;
  const basePreset =
    presets.find((p) => p.profile_id === requestedPreset) ??
    presets.find((p) => p.profile_id === DEFAULT_PRESET_ID) ??
    presets[0];

  if (!basePreset) {
    throw new Error("Cannot parse URL state without at least one preset.");
  }

  const modeParam = params.get("mode")?.trim().toLowerCase();
  const normalization: NormalizationMode =
    modeParam === "zscore" ? "ZScore" : modeParam === "anchored" ? "AnchoredPercent" : basePreset.normalization;

  const aggParam = params.get("agg")?.trim().toLowerCase();
  let aggregation: AggregationMode =
    aggParam === "geom" ? "Geometric" : aggParam === "arith" ? "Arithmetic" : basePreset.aggregation;

  // Enforce core rule: ZScore + Geometric is invalid (`INVALID_MODE_COMBINATION`).
  if (normalization === "ZScore" && aggregation === "Geometric") {
    aggregation = "Arithmetic";
  }

  const weights: Record<string, number> = { ...basePreset.indicator_weights };
  const validSet = new Set(validIndicatorIds);
  const rawWeights = params.get("w");
  if (rawWeights) {
    for (const pair of rawWeights.split(",")) {
      const sepIdx = pair.indexOf(":");
      if (sepIdx <= 0) continue;
      const id = pair.slice(0, sepIdx).trim();
      const val = Number(pair.slice(sepIdx + 1).trim());
      if (!validSet.has(id) || !Number.isFinite(val)) continue;
      weights[id] = roundWeight(val);
    }
  }

  const hasCustomWeights = !weightsMatchPreset(weights, basePreset.indicator_weights);

  const rawFocus = params.get("focus")?.trim().toUpperCase() ?? "";
  const focusId = /^[A-Z]{3}$/.test(rawFocus) ? rawFocus : null;

  const rawCompare = params.get("compare") ?? "";
  const compareIds: string[] = [];
  if (rawCompare) {
    for (const part of rawCompare.split(",")) {
      const code = part.trim().toUpperCase();
      if (/^[A-Z]{3}$/.test(code) && !compareIds.includes(code)) {
        compareIds.push(code);
        if (compareIds.length >= MAX_COMPARE_COUNTRIES) break;
      }
    }
  }

  const embedParam = params.get("embed")?.trim().toLowerCase();
  const embed = embedParam === "1" || embedParam === "true";

  const rawYear = params.get("year")?.trim() ?? "";
  let year: number | null = null;
  if (/^\d{4}$/.test(rawYear)) {
    const parsedYear = Number(rawYear);
    if (parsedYear >= 1900 && parsedYear <= 2200) {
      year = parsedYear;
    }
  }

  const rawDelta = params.get("delta")?.trim() ?? "";
  let deltaRange: DeltaYearRange | null = null;
  const deltaMatch = /^(\d{4})-(\d{4})$/.exec(rawDelta);
  if (deltaMatch) {
    const from = Number(deltaMatch[1]);
    const to = Number(deltaMatch[2]);
    if (from >= 1900 && to <= 2200 && from < to) {
      deltaRange = { from, to };
    }
  }

  const paletteParam = params.get("palette")?.trim().toLowerCase();
  const palette: ColorPaletteMode =
    paletteParam === "cb" || paletteParam === "colorblind" ? "cb" : "default";

  return {
    basePresetId: basePreset.profile_id,
    profile: {
      profile_id: hasCustomWeights ? `${basePreset.profile_id}_custom` : basePreset.profile_id,
      normalization,
      aggregation,
      min_coverage_ratio: basePreset.min_coverage_ratio,
      min_trust_tier: basePreset.min_trust_tier,
      indicator_weights: weights,
    },
    focusId,
    compareIds,
    hasCustomWeights,
    embed,
    year: deltaRange ? null : year,
    deltaRange,
    palette,
  };
}

/**
 * Serializes the active perspective into a compact, shareable query string.
 * Pure default (`balanced`, `AnchoredPercent`, `Arithmetic`, no custom weights, no focus)
 * produces an empty string so the root URL stays clean.
 */
export function serializePerspectiveToSearch(
  basePresetId: string,
  profile: WeightProfile,
  presets: WeightProfile[],
  focusId: string | null,
  lang?: string,
  compareIds: readonly string[] = [],
  embed = false,
  year: number | null = null,
  deltaRange: DeltaYearRange | null = null,
  palette: ColorPaletteMode = "default",
): string {
  const params = new URLSearchParams();
  const basePreset =
    presets.find((p) => p.profile_id === basePresetId) ??
    presets.find((p) => p.profile_id === DEFAULT_PRESET_ID) ??
    presets[0];

  if (basePresetId !== DEFAULT_PRESET_ID) {
    params.set("preset", basePresetId);
  }

  if (profile.normalization === "ZScore") {
    params.set("mode", "zscore");
  }

  if (profile.aggregation === "Geometric" && profile.normalization !== "ZScore") {
    params.set("agg", "geom");
  }

  if (basePreset) {
    const diffs: string[] = [];
    const sortedIds = Object.keys(profile.indicator_weights).sort();
    for (const id of sortedIds) {
      const current = profile.indicator_weights[id] ?? 0;
      const baseline = basePreset.indicator_weights[id] ?? 0;
      if (Math.abs(current - baseline) > 1e-6) {
        const formatted = Number.isInteger(current) ? String(current) : String(roundWeight(current));
        diffs.push(`${id}:${formatted}`);
      }
    }
    if (diffs.length > 0) {
      params.set("w", diffs.join(","));
    }
  }

  if (focusId) {
    params.set("focus", focusId);
  }

  if (compareIds.length > 0) {
    params.set("compare", compareIds.slice(0, MAX_COMPARE_COUNTRIES).join(","));
  }

  if (lang && lang !== "en") {
    params.set("lang", lang);
  }

  if (
    deltaRange !== null &&
    Number.isInteger(deltaRange.from) &&
    Number.isInteger(deltaRange.to) &&
    deltaRange.from >= 1900 &&
    deltaRange.to <= 2200 &&
    deltaRange.from < deltaRange.to
  ) {
    params.set("delta", `${deltaRange.from}-${deltaRange.to}`);
  } else if (year !== null && Number.isInteger(year) && year >= 1900 && year <= 2200) {
    params.set("year", String(year));
  }

  if (palette === "cb") {
    params.set("palette", "cb");
  }

  if (embed) {
    params.set("embed", "1");
  }

  const query = params.toString();
  return query ? `?${query}` : "";
}

export function clampEmbedHeight(height: number): number {
  if (!Number.isFinite(height)) return DEFAULT_EMBED_HEIGHT;
  return Math.round(Math.min(MAX_EMBED_HEIGHT, Math.max(MIN_EMBED_HEIGHT, height)));
}

function escapeHtmlAttr(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function stripBaseUrl(baseHref: string): string {
  const hashIdx = baseHref.indexOf("#");
  const withoutHash = hashIdx >= 0 ? baseHref.slice(0, hashIdx) : baseHref;
  const queryIdx = withoutHash.indexOf("?");
  return queryIdx >= 0 ? withoutHash.slice(0, queryIdx) : withoutHash;
}

/**
 * Builds an embeddable Biruni URL (`embed=1`) preserving all perspective query parameters.
 */
export function buildEmbedUrl(baseHref: string, search: string): string {
  const cleanBase = stripBaseUrl(baseHref);
  const params = new URLSearchParams(search);
  params.set("embed", "1");
  return `${cleanBase}?${params.toString()}`;
}

/**
 * Builds the full-atlas Biruni URL from an embedded perspective by stripping `embed`.
 */
export function buildOpenInBiruniUrl(baseHref: string, search: string): string {
  const cleanBase = stripBaseUrl(baseHref);
  const params = new URLSearchParams(search);
  params.delete("embed");
  const query = params.toString();
  return query ? `${cleanBase}?${query}` : cleanBase;
}

/**
 * Builds a clean, responsive, newsroom-safe HTML `<iframe>` snippet for an embed URL.
 */
export function buildEmbedIframeSnippet(
  embedUrl: string,
  options: { height?: number; title?: string } = {},
): string {
  const height = clampEmbedHeight(options.height ?? DEFAULT_EMBED_HEIGHT);
  const title = (options.title ?? "Biruni — Verifiable World Atlas").trim() || "Biruni — Verifiable World Atlas";
  return `<iframe src="${escapeHtmlAttr(embedUrl)}" title="${escapeHtmlAttr(title)}" width="100%" height="${height}" style="border:0;border-radius:12px;overflow:hidden;" loading="lazy" referrerpolicy="no-referrer" allowfullscreen></iframe>`;
}
