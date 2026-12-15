import {
  MediaContextSnapshotSchema,
  MediaOutletRecordSchema,
  type CountryMediaContext,
  type MediaContextSnapshot,
  type MediaOutletRecord,
  type RsfSubIndexValue,
} from "@biruni/schema";
import { parseData360Indicator } from "./parsers.js";

export type RsfSubIndexKey =
  | "political"
  | "economic"
  | "legislative"
  | "social"
  | "safety";

export interface RsfSubIndexSource {
  readonly key: RsfSubIndexKey;
  readonly indicatorCode: string;
  readonly label: string;
}

export const RSF_SUBINDEX_SOURCES: readonly RsfSubIndexSource[] = [
  { key: "political", indicatorCode: "RWB_PFI_PLC", label: "Political Context" },
  { key: "economic", indicatorCode: "RWB_PFI_ECC", label: "Economic Context" },
  { key: "legislative", indicatorCode: "RWB_PFI_LGC", label: "Legislative Framework" },
  { key: "social", indicatorCode: "RWB_PFI_SLC", label: "Sociocultural Context" },
  { key: "safety", indicatorCode: "RWB_PFI_SFTY", label: "Safety of Journalists" },
];

export const RSF_METHODOLOGY_URL = "https://rsf.org/en/index";

export type RsfSubIndexRawBundle = Record<RsfSubIndexKey, string>;

function pickLatestObservation(
  points: Map<number, number> | undefined,
): RsfSubIndexValue | null {
  if (!points || points.size === 0) return null;
  let bestYear = -1;
  let bestScore = 0;
  for (const [year, val] of points.entries()) {
    if (!Number.isFinite(val) || val < 0 || val > 100) continue;
    if (year > bestYear) {
      bestYear = year;
      bestScore = Math.round(val * 100) / 100;
    }
  }
  if (bestYear < 2000) return null;
  return { score: bestScore, observed_year: bestYear };
}

/**
 * Deterministically parses frozen Data360 JSON payloads for all 5 RSF contextual sub-indices.
 * Reuses `parseData360Indicator`, which strictly filters `UNIT_MEASURE === "SCORE"` (drops `RANK`).
 */
export function parseRsfSubIndices(
  rawBundle: RsfSubIndexRawBundle,
  allowedEntityIds: ReadonlySet<string>,
): CountryMediaContext[] {
  const seriesByKey: Record<RsfSubIndexKey, Map<string, Map<number, number>>> = {
    political: parseData360Indicator("rsf_political", rawBundle.political, allowedEntityIds),
    economic: parseData360Indicator("rsf_economic", rawBundle.economic, allowedEntityIds),
    legislative: parseData360Indicator("rsf_legislative", rawBundle.legislative, allowedEntityIds),
    social: parseData360Indicator("rsf_social", rawBundle.social, allowedEntityIds),
    safety: parseData360Indicator("rsf_safety", rawBundle.safety, allowedEntityIds),
  };

  const allEntityIds = new Set<string>();
  for (const key of Object.keys(seriesByKey) as RsfSubIndexKey[]) {
    for (const entityId of seriesByKey[key].keys()) {
      allEntityIds.add(entityId);
    }
  }

  const results: CountryMediaContext[] = [];
  for (const entityId of Array.from(allEntityIds).sort((a, b) => a.localeCompare(b))) {
    const political = pickLatestObservation(seriesByKey.political.get(entityId));
    const economic = pickLatestObservation(seriesByKey.economic.get(entityId));
    const legislative = pickLatestObservation(seriesByKey.legislative.get(entityId));
    const social = pickLatestObservation(seriesByKey.social.get(entityId));
    const safety = pickLatestObservation(seriesByKey.safety.get(entityId));

    const years = [political, economic, legislative, social, safety]
      .filter((v): v is RsfSubIndexValue => v !== null)
      .map((v) => v.observed_year);

    if (years.length === 0) continue;

    results.push({
      entity_id: entityId,
      rsf_year: Math.max(...years),
      political,
      economic,
      legislative,
      social,
      safety,
      source_url: RSF_METHODOLOGY_URL,
    });
  }

  return results;
}

export interface BuildMediaContextParams {
  rawSubIndices: RsfSubIndexRawBundle;
  allowedEntityIds: ReadonlySet<string>;
  curatedOutlets: unknown[];
  generatedAtUtc: string;
}

/**
 * Builds and Zod-validates `data/media_context.json` offline.
 */
export function buildMediaContextSnapshot(
  params: BuildMediaContextParams,
): MediaContextSnapshot {
  const countries = parseRsfSubIndices(params.rawSubIndices, params.allowedEntityIds);
  const outlets: MediaOutletRecord[] = MediaOutletRecordSchema.array()
    .parse(params.curatedOutlets)
    .filter((o) => params.allowedEntityIds.has(o.entity_id))
    .sort((a, b) => {
      const byEntity = a.entity_id.localeCompare(b.entity_id);
      if (byEntity !== 0) return byEntity;
      return a.outlet_id.localeCompare(b.outlet_id);
    });

  return MediaContextSnapshotSchema.parse({
    schema_version: "1.0.0",
    generated_at_utc: params.generatedAtUtc,
    source_license:
      "RSF World Press Freedom Index via World Bank Data360 (CC-BY 4.0 wrapper) & primary outlet disclosures",
    countries,
    outlets,
  });
}
