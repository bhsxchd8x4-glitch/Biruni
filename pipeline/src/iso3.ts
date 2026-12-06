import { compareAscii } from "./fixtures-meta.js";

export interface CountryMetadata {
  readonly id: string;
  readonly name: string;
  readonly region: string;
}

const ISO3_PATTERN = /^[A-Z]{3}$/;

/**
 * Explicit aggregate/non-country codes rejected even if an upstream API mislabels them.
 * Includes World Bank regional/income aggregates and uninhabited Antarctica (ATA).
 */
export const EXCLUDED_AGGREGATE_CODES: ReadonlySet<string> = new Set([
  "AFE",
  "AFW",
  "ARB",
  "ATA",
  "CEB",
  "CSS",
  "EAP",
  "EAR",
  "EAS",
  "ECA",
  "ECS",
  "EMU",
  "EUU",
  "FCS",
  "HIC",
  "HPC",
  "IBD",
  "IBT",
  "IDA",
  "IDB",
  "IDX",
  "INX",
  "LAC",
  "LCN",
  "LDC",
  "LIC",
  "LMC",
  "LMY",
  "LTE",
  "MEA",
  "MIC",
  "MNA",
  "NAC",
  "OED",
  "OSS",
  "PRE",
  "PSS",
  "PST",
  "SAS",
  "SSA",
  "SSF",
  "SST",
  "TEA",
  "TEC",
  "TLA",
  "TMN",
  "TSA",
  "TSS",
  "UMC",
  "WLD",
]);

/**
 * Explicit special entities per `docs/data-sources.md` §5.1–§5.2.
 * Ensures Taiwan (`TWN`) and Kosovo (`XKX`) are always represented cleanly even when
 * absent from a World Bank country catalog.
 */
export const SPECIAL_ENTITIES: readonly CountryMetadata[] = [
  {
    id: "TWN",
    name: "Taiwan",
    region: "East Asia & Pacific",
  },
  {
    id: "XKX",
    name: "Kosovo",
    region: "Europe & Central Asia",
  },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Validate a candidate string as a 3-letter uppercase ASCII ISO-3 code (not `-99`, not excluded). */
export function isValidIso3Code(candidate: unknown): candidate is string {
  if (typeof candidate !== "string") {
    return false;
  }
  const normalized = candidate.trim();
  if (!ISO3_PATTERN.test(normalized)) {
    return false;
  }
  return !EXCLUDED_AGGREGATE_CODES.has(normalized);
}

/**
 * Parse `wb_countries.json` (World Bank v2 `[header, countries]` tuple) into an
 * authoritative ISO-3 country table, filtering out aggregates (`region.id === "NA"`)
 * and augmenting with explicit special entities (`TWN`, `XKX`).
 */
export function buildCountryTable(
  rawWbCountriesText: string,
  options?: {
    readonly includeSpecialEntities?: boolean;
  },
): Map<string, CountryMetadata> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawWbCountriesText);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`wb_countries.json is not valid JSON: ${message}`);
  }

  if (!Array.isArray(parsed) || parsed.length < 2 || !Array.isArray(parsed[1])) {
    throw new Error("wb_countries.json must be a World Bank v2 [header, records] tuple");
  }

  const records: unknown[] = parsed[1];
  const entries = new Map<string, CountryMetadata>();

  for (const record of records) {
    if (!isRecord(record)) {
      continue;
    }

    const regionObj = record.region;
    if (!isRecord(regionObj)) {
      continue;
    }

    const regionId =
      typeof regionObj.id === "string" ? regionObj.id.trim() : "";
    const regionName =
      typeof regionObj.value === "string" ? regionObj.value.trim() : "";

    // Filter out World Bank regional/income aggregates where region.id === "NA".
    if (regionId === "" || regionId === "NA" || regionName === "Aggregates") {
      continue;
    }

    const rawId = typeof record.id === "string" ? record.id.trim().toUpperCase() : "";
    if (!isValidIso3Code(rawId)) {
      continue;
    }

    const name = typeof record.name === "string" ? record.name.trim() : "";
    if (name.length === 0) {
      continue;
    }

    entries.set(rawId, {
      id: rawId,
      name,
      region: regionName.length > 0 ? regionName : "Other",
    });
  }

  const includeSpecials = options?.includeSpecialEntities ?? true;
  if (includeSpecials) {
    for (const special of SPECIAL_ENTITIES) {
      if (!entries.has(special.id)) {
        entries.set(special.id, special);
      }
    }
  }

  if (entries.size === 0) {
    throw new Error("Authoritative country table is empty after parsing wb_countries.json");
  }

  // Return canonically sorted map by ISO-3 id.
  const sorted = new Map<string, CountryMetadata>();
  for (const id of [...entries.keys()].sort(compareAscii)) {
    const meta = entries.get(id);
    if (meta) {
      sorted.set(id, meta);
    }
  }
  return sorted;
}
