import { parse as parseCsvSync } from "csv-parse/sync";
import type { Claim, HistoricalPoint } from "@biruni/schema";

/** Map<entity_id (ISO-3), Map<year, finite value>> */
export type EntitySeriesMap = Map<string, Map<number, number>>;

export interface ClaimProofSource {
  readonly source_url: string;
  readonly fetched_at_utc: string;
  readonly payload_sha256: string;
}

export interface ExtractClaimsParams {
  readonly indicatorId: string;
  readonly seriesByEntity: EntitySeriesMap;
  readonly referenceYear: number;
  readonly proofSource: ClaimProofSource;
  readonly rollingWindowYears?: number;
  readonly historyWindowYears?: number;
}

const FOUR_DIGIT_YEAR = /^\d{4}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseStrictYear(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isInteger(raw) && raw >= 1800 && raw <= 2200 ? raw : null;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!FOUR_DIGIT_YEAR.test(trimmed)) {
      return null;
    }
    const parsed = Number.parseInt(trimmed, 10);
    return parsed >= 1800 && parsed <= 2200 ? parsed : null;
  }
  return null;
}

function parseFiniteNumeric(raw: unknown): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function recordObservation(
  seriesByEntity: EntitySeriesMap,
  entityId: string,
  year: number,
  value: number,
): void {
  let byYear = seriesByEntity.get(entityId);
  if (!byYear) {
    byYear = new Map<number, number>();
    seriesByEntity.set(entityId, byYear);
  }
  byYear.set(year, Object.is(value, -0) ? 0 : value);
}

/**
 * Parse World Bank API v2 indicator JSON (`[header, records]`).
 * Extracts `countryiso3code`, `date` (4-digit year), and finite numeric `value`.
 */
export function parseWorldBankIndicator(
  sourceId: string,
  rawText: string,
  validEntityIds: ReadonlySet<string>,
): EntitySeriesMap {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Source "${sourceId}" is not valid JSON: ${message}`);
  }

  if (!Array.isArray(parsed) || parsed.length < 2 || !Array.isArray(parsed[1])) {
    throw new Error(
      `Source "${sourceId}" expected World Bank v2 [header, records] tuple`,
    );
  }

  const series: EntitySeriesMap = new Map();
  const records: unknown[] = parsed[1];

  for (const row of records) {
    if (!isRecord(row)) {
      continue;
    }
    const iso3 =
      typeof row.countryiso3code === "string"
        ? row.countryiso3code.trim().toUpperCase()
        : "";
    if (!validEntityIds.has(iso3)) {
      continue;
    }

    const year = parseStrictYear(row.date);
    if (year === null) {
      continue;
    }

    // World Bank emits `null` for missing observations -> skip (zero imputation).
    if (row.value === null || row.value === undefined) {
      continue;
    }
    const value = parseFiniteNumeric(row.value);
    if (value === null) {
      continue;
    }

    recordObservation(series, iso3, year, value);
  }

  return series;
}

/**
 * Parse World Bank Data360 v1 indicator JSON (`{ count, value: [...] }`).
 * Uses `REF_AREA`, `TIME_PERIOD`, and `OBS_VALUE`.
 * Filters out non-SCORE `UNIT_MEASURE` rows (e.g. RSF publishes both `SCORE` and `RANK`).
 */
export function parseData360Indicator(
  sourceId: string,
  rawText: string,
  validEntityIds: ReadonlySet<string>,
): EntitySeriesMap {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Source "${sourceId}" is not valid JSON: ${message}`);
  }

  if (!isRecord(parsed) || !Array.isArray(parsed.value)) {
    throw new Error(
      `Source "${sourceId}" expected Data360 object with a "value" array`,
    );
  }

  const series: EntitySeriesMap = new Map();

  for (const row of parsed.value) {
    if (!isRecord(row)) {
      continue;
    }

    // Data360 RSF includes both UNIT_MEASURE="SCORE" (0-100) and UNIT_MEASURE="RANK" (1..180).
    // Strictly select SCORE observations when UNIT_MEASURE is present.
    if (typeof row.UNIT_MEASURE === "string") {
      const unitMeasure = row.UNIT_MEASURE.trim().toUpperCase();
      if (unitMeasure.length > 0 && unitMeasure !== "SCORE") {
        continue;
      }
    }

    const iso3 =
      typeof row.REF_AREA === "string" ? row.REF_AREA.trim().toUpperCase() : "";
    if (!validEntityIds.has(iso3)) {
      continue;
    }

    const year = parseStrictYear(row.TIME_PERIOD);
    if (year === null) {
      continue;
    }

    const value = parseFiniteNumeric(row.OBS_VALUE);
    if (value === null) {
      continue;
    }

    recordObservation(series, iso3, year, value);
  }

  return series;
}

/**
 * Parse WHO Global Health Observatory OData JSON (`{ value: [...] }`).
 * Restricts strictly to `SpatialDimType === "COUNTRY"` (excluding GLOBAL, REGION,
 * WORLDBANKINCOMEGROUP) and extracts `SpatialDim`, `TimeDim`, and `NumericValue`.
 */
export function parseWhoODataIndicator(
  sourceId: string,
  rawText: string,
  validEntityIds: ReadonlySet<string>,
): EntitySeriesMap {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Source "${sourceId}" is not valid JSON: ${message}`);
  }

  if (!isRecord(parsed) || !Array.isArray(parsed.value)) {
    throw new Error(
      `Source "${sourceId}" expected WHO OData object with a "value" array`,
    );
  }

  const series: EntitySeriesMap = new Map();

  for (const row of parsed.value) {
    if (!isRecord(row)) {
      continue;
    }

    if (row.SpatialDimType !== "COUNTRY") {
      continue;
    }

    const iso3 =
      typeof row.SpatialDim === "string"
        ? row.SpatialDim.trim().toUpperCase()
        : "";
    if (!validEntityIds.has(iso3)) {
      continue;
    }

    const year = parseStrictYear(row.TimeDim);
    if (year === null) {
      continue;
    }

    const value = parseFiniteNumeric(row.NumericValue);
    if (value === null) {
      continue;
    }

    recordObservation(series, iso3, year, value);
  }

  return series;
}

/**
 * Parse Our World in Data CO2 catalog CSV using `csv-parse/sync`.
 * Extracts `iso_code` (skipping blank and `OWID_*` aggregates), `year`, and `co2_per_capita`.
 */
export function parseOwidCo2Csv(
  sourceId: string,
  rawText: string,
  validEntityIds: ReadonlySet<string>,
): EntitySeriesMap {
  let rows: Record<string, string>[];
  try {
    rows = parseCsvSync(rawText, {
      columns: true,
      bom: true,
      skip_empty_lines: true,
    }) as Record<string, string>[];
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Source "${sourceId}" CSV parse failed: ${message}`);
  }

  if (rows.length === 0) {
    throw new Error(`Source "${sourceId}" CSV contains zero data rows`);
  }

  const firstRow = rows[0]!;
  for (const requiredCol of ["iso_code", "year", "co2_per_capita"]) {
    if (!(requiredCol in firstRow)) {
      throw new Error(
        `Source "${sourceId}" CSV missing required column "${requiredCol}"`,
      );
    }
  }

  const series: EntitySeriesMap = new Map();

  for (const row of rows) {
    const rawIso = typeof row.iso_code === "string" ? row.iso_code.trim().toUpperCase() : "";
    if (rawIso.length === 0 || rawIso.startsWith("OWID_") || !validEntityIds.has(rawIso)) {
      continue;
    }

    const year = parseStrictYear(row.year);
    if (year === null) {
      continue;
    }

    const value = parseFiniteNumeric(row.co2_per_capita);
    if (value === null) {
      continue;
    }

    recordObservation(series, rawIso, year, value);
  }

  return series;
}

/**
 * Build canonical `Claim` objects for one indicator using the rolling 6-year window
 * `[referenceYear - 6, referenceYear]` and up to 10 years of ascending prior history
 * `[observed_year - 10, observed_year]`.
 *
 * Enforces zero imputation: entities without a valid observation in the rolling window
 * are omitted from the returned map.
 */
export function extractClaimsForIndicator(
  params: ExtractClaimsParams,
): Map<string, Claim> {
  const rollingWindow = params.rollingWindowYears ?? 6;
  const historyWindow = params.historyWindowYears ?? 10;
  const minAcceptedYear = params.referenceYear - rollingWindow;
  const maxAcceptedYear = params.referenceYear;

  const claimsByEntity = new Map<string, Claim>();

  for (const [entityId, yearMap] of params.seriesByEntity.entries()) {
    let latestYear = -Infinity;
    for (const year of yearMap.keys()) {
      if (year >= minAcceptedYear && year <= maxAcceptedYear && year > latestYear) {
        latestYear = year;
      }
    }

    if (!Number.isFinite(latestYear)) {
      // No observation within the rolling 6-year window -> omit claim completely.
      continue;
    }

    const latestValue = yearMap.get(latestYear);
    if (latestValue === undefined || !Number.isFinite(latestValue)) {
      continue;
    }

    const minHistoryYear = latestYear - historyWindow;
    const history: HistoricalPoint[] = [...yearMap.entries()]
      .filter(([year, val]) => year >= minHistoryYear && year <= latestYear && Number.isFinite(val))
      .sort(([yearA], [yearB]) => yearA - yearB)
      .map(([year, value]) => ({ year, value }));

    const claim: Claim = {
      claim_id: `${entityId}:${params.indicatorId}:${latestYear}`,
      indicator_id: params.indicatorId,
      value: latestValue,
      observed_year: latestYear,
      history,
      proofs: [
        {
          tier: "AnchoredSnapshot",
          payload: {
            type: "SourceUrlHash",
            source_url: params.proofSource.source_url,
            fetched_at_utc: params.proofSource.fetched_at_utc,
            payload_sha256: params.proofSource.payload_sha256,
          },
        },
      ],
    };

    claimsByEntity.set(entityId, claim);
  }

  return claimsByEntity;
}
