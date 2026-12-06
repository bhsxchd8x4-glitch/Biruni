import { compareAscii } from "./fixtures-meta.js";
import { isValidIso3Code, type CountryMetadata } from "./iso3.js";

export interface GeoJsonGeometry {
  readonly type: "Polygon" | "MultiPolygon";
  readonly coordinates: unknown[];
}

export interface CleanCountryFeature {
  readonly type: "Feature";
  readonly id: string;
  readonly properties: {
    readonly id: string;
    readonly name: string;
    readonly region: string;
  };
  readonly geometry: GeoJsonGeometry;
}

export interface CleanFeatureCollection {
  readonly type: "FeatureCollection";
  readonly features: readonly CleanCountryFeature[];
}

export interface GeoJsonCleaningReport {
  readonly featureCollection: CleanFeatureCollection;
  readonly input_feature_count: number;
  readonly output_feature_count: number;
  readonly dropped_unresolved: readonly string[];
  readonly dropped_non_country: readonly string[];
  readonly merged_duplicate_ids: readonly string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanStringProp(props: Record<string, unknown>, key: string): string {
  const val = props[key];
  return typeof val === "string" ? val.trim() : "";
}

/**
 * Resolve a Natural Earth Admin 0 feature's canonical ISO-3 code while avoiding the
 * notorious Natural Earth `-99` bug (`ISO_A3 === "-99"` for France, Norway, Kosovo, etc.).
 *
 * Resolution order (`docs/data-sources.md` §5.1):
 * 1. Explicit special map: `ADM0_A3 === "KOS"` or `NAME === "Kosovo"` -> `"XKX"`;
 *    `ISO_A3_EH === "TWN"` or `ADM0_A3 === "TWN"` -> `"TWN"`.
 * 2. `ISO_A3_EH` if valid 3-letter uppercase ISO-3 code (not `"-99"`).
 * 3. `ISO_A3` if valid 3-letter uppercase ISO-3 code (not `"-99"`).
 */
export function resolveNaturalEarthIso3(
  properties: Record<string, unknown>,
): string | null {
  const adm0 = cleanStringProp(properties, "ADM0_A3").toUpperCase();
  const name = cleanStringProp(properties, "NAME");
  const isoEh = cleanStringProp(properties, "ISO_A3_EH").toUpperCase();
  const iso = cleanStringProp(properties, "ISO_A3").toUpperCase();

  // 1. Explicit special map
  if (adm0 === "KOS" || name === "Kosovo") {
    return "XKX";
  }
  if (isoEh === "TWN" || adm0 === "TWN") {
    return "TWN";
  }

  // 2. ISO_A3_EH fallback (fixes FRA, NOR, etc.)
  if (isoEh !== "-99" && isValidIso3Code(isoEh)) {
    return isoEh;
  }

  // 3. Standard ISO_A3
  if (iso !== "-99" && isValidIso3Code(iso)) {
    return iso;
  }

  return null;
}

function toPolygons(geometry: GeoJsonGeometry): unknown[] {
  if (geometry.type === "Polygon") {
    return [geometry.coordinates];
  }
  return geometry.coordinates;
}

function mergeGeometries(
  first: GeoJsonGeometry,
  second: GeoJsonGeometry,
): GeoJsonGeometry {
  return {
    type: "MultiPolygon",
    coordinates: [...toPolygons(first), ...toPolygons(second)],
  };
}

function parsePolygonalGeometry(
  rawGeometry: unknown,
  label: string,
): GeoJsonGeometry {
  if (!isRecord(rawGeometry)) {
    throw new Error(`GeoJSON feature "${label}" has invalid geometry`);
  }
  const type = rawGeometry.type;
  const coordinates = rawGeometry.coordinates;
  if (
    (type !== "Polygon" && type !== "MultiPolygon") ||
    !Array.isArray(coordinates)
  ) {
    throw new Error(
      `GeoJSON feature "${label}" geometry must be Polygon or MultiPolygon (got ${String(type)})`,
    );
  }
  return { type, coordinates };
}

/**
 * Clean Natural Earth Admin 0 Countries GeoJSON:
 * - Resolves ISO-3 with `-99` fix (`FRA`, `NOR`, `XKX`, `TWN`).
 * - Drops unresolved territories (e.g. Somaliland, N. Cyprus) and non-country features (e.g. Antarctica `ATA`).
 * - Merges any duplicate ISO-3 features into a single MultiPolygon feature.
 * - Strips unused Natural Earth attributes to emit compact features keyed by ISO-3.
 * - Sorts output features canonically ascending by `id`.
 */
export function cleanNaturalEarthGeoJson(
  rawGeoJsonText: string,
  countryTable: ReadonlyMap<string, CountryMetadata>,
): GeoJsonCleaningReport {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawGeoJsonText);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`natural_earth_countries.geojson is not valid JSON: ${message}`);
  }

  if (
    !isRecord(parsed) ||
    parsed.type !== "FeatureCollection" ||
    !Array.isArray(parsed.features)
  ) {
    throw new Error("natural_earth_countries.geojson must be a GeoJSON FeatureCollection");
  }

  const byIso3 = new Map<string, CleanCountryFeature>();
  const droppedUnresolved: string[] = [];
  const droppedNonCountry: string[] = [];
  const mergedDuplicates = new Set<string>();

  for (let i = 0; i < parsed.features.length; i += 1) {
    const rawFeature = parsed.features[i];
    if (
      !isRecord(rawFeature) ||
      rawFeature.type !== "Feature" ||
      !isRecord(rawFeature.properties)
    ) {
      throw new Error(`Invalid GeoJSON feature at index ${i}`);
    }

    const props = rawFeature.properties;
    const rawName = cleanStringProp(props, "NAME") || `feature#${i}`;
    const iso3 = resolveNaturalEarthIso3(props);

    if (!iso3) {
      droppedUnresolved.push(rawName);
      continue;
    }

    const countryMeta = countryTable.get(iso3);
    if (!countryMeta) {
      droppedNonCountry.push(`${iso3} (${rawName})`);
      continue;
    }

    const geometry = parsePolygonalGeometry(rawFeature.geometry, `${iso3}/${rawName}`);
    const existing = byIso3.get(iso3);

    if (existing) {
      mergedDuplicates.add(iso3);
      byIso3.set(iso3, {
        type: "Feature",
        id: iso3,
        properties: existing.properties,
        geometry: mergeGeometries(existing.geometry, geometry),
      });
    } else {
      byIso3.set(iso3, {
        type: "Feature",
        id: iso3,
        properties: {
          id: countryMeta.id,
          name: countryMeta.name,
          region: countryMeta.region,
        },
        geometry,
      });
    }
  }

  const sortedIds = [...byIso3.keys()].sort(compareAscii);
  if (sortedIds.length === 0) {
    throw new Error("Cleaned GeoJSON FeatureCollection contains zero valid country features");
  }

  const features: CleanCountryFeature[] = sortedIds.map((id) => byIso3.get(id)!);

  return {
    featureCollection: {
      type: "FeatureCollection",
      features,
    },
    input_feature_count: parsed.features.length,
    output_feature_count: features.length,
    dropped_unresolved: droppedUnresolved.sort(compareAscii),
    dropped_non_country: droppedNonCountry.sort(compareAscii),
    merged_duplicate_ids: [...mergedDuplicates].sort(compareAscii),
  };
}
