import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ManifestSchema,
  WorldSnapshotSchema,
  type Claim,
  type EntityRecord,
  type IndicatorSpec,
  type Manifest,
  type WorldSnapshot,
} from "@biruni/schema";
import {
  compareAscii,
  sha256Hex,
  verifyFixturesDirectory,
  type FixtureMetaEntry,
} from "./fixtures-meta.js";
import { cleanNaturalEarthGeoJson, type GeoJsonCleaningReport } from "./geojson.js";
import {
  buildIndicatorSpec,
  computeIndicatorAnchors,
  INDICATOR_DEFINITIONS,
  type ComputedAnchors,
} from "./indicators.js";
import { buildCountryTable } from "./iso3.js";
import {
  extractClaimsForIndicator,
  parseData360Indicator,
  parseOwidCo2Csv,
  parseWhoODataIndicator,
  parseWorldBankIndicator,
  type EntitySeriesMap,
} from "./parsers.js";
import { SOURCES, SOURCES_BY_ID, type UpstreamSource } from "./sources.js";

export const SNAPSHOT_SCHEMA_VERSION = "1.0.0";
export const MANIFEST_SCHEMA_VERSION = "1.0.0";

const GIT_SHA40_REGEX = /^[a-f0-9]{40}$/;
const ZERO_GIT_SHA = "0".repeat(40);
const GEOJSON_SOURCE_ATTRIBUTION =
  "Natural Earth 1:110m Admin 0 Countries (Public Domain)";

export interface BuildOfflineOptions {
  readonly fixturesDir?: string;
  readonly outputDir?: string;
  readonly pipelineCommitSha?: string;
  readonly logger?: (line: string) => void;
}

export interface BuildOfflineResult {
  readonly snapshot: WorldSnapshot;
  readonly manifest: Manifest;
  readonly geoReport: GeoJsonCleaningReport;
  readonly anchorsByIndicator: ReadonlyMap<string, ComputedAnchors>;
  readonly outputPaths: {
    readonly worldData: string;
    readonly countriesGeojson: string;
    readonly manifest: string;
  };
}

export function defaultFixturesDir(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  // Compiled path: pipeline/dist/src/build-offline.js -> pipeline/fixtures
  return resolve(here, "..", "..", "fixtures");
}

export function defaultOutputDataDir(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  // Compiled path: pipeline/dist/src/build-offline.js -> <repo>/data
  return resolve(here, "..", "..", "..", "data");
}

function defaultRepoRoot(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  return resolve(here, "..", "..", "..");
}

function resolvePipelineCommitSha(explicitSha?: string): string {
  if (explicitSha !== undefined) {
    const normalized = explicitSha.trim().toLowerCase();
    if (!GIT_SHA40_REGEX.test(normalized)) {
      throw new Error(
        `Explicit pipelineCommitSha must be a 40-char hex SHA (received "${explicitSha}")`,
      );
    }
    return normalized;
  }

  const envSha = process.env.GITHUB_SHA?.trim().toLowerCase();
  if (envSha && GIT_SHA40_REGEX.test(envSha)) {
    return envSha;
  }

  try {
    const gitHead = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: defaultRepoRoot(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
      .trim()
      .toLowerCase();
    if (GIT_SHA40_REGEX.test(gitHead)) {
      return gitHead;
    }
  } catch {
    // Fall back deterministically when git is unavailable or repo has no commits.
  }

  return ZERO_GIT_SHA;
}

function parseFixtureForSource(
  source: UpstreamSource,
  rawText: string,
  validEntityIds: ReadonlySet<string>,
): EntitySeriesMap {
  if (source.format === "csv") {
    return parseOwidCo2Csv(source.id, rawText, validEntityIds);
  }
  switch (source.fetch_strategy) {
    case "worldbank_v2":
      return parseWorldBankIndicator(source.id, rawText, validEntityIds);
    case "data360_paginated":
      return parseData360Indicator(source.id, rawText, validEntityIds);
    case "who_odata":
      return parseWhoODataIndicator(source.id, rawText, validEntityIds);
    case "single":
      throw new Error(
        `Unsupported single JSON indicator source "${source.id}" in offline parser`,
      );
  }
}

function deriveReferenceYear(fetchedAtUtc: string): number {
  const timestamp = new Date(fetchedAtUtc);
  const year = timestamp.getUTCFullYear();
  if (!Number.isInteger(year) || year < 2020 || year > 2100) {
    throw new Error(
      `Invalid reference_year derived from fixtures-meta.json fetched_at_utc "${fetchedAtUtc}"`,
    );
  }
  return year;
}

/**
 * Strictly offline ETL pipeline (`build:offline`):
 * 1. Verifies `fixtures-meta.json` and SHA-256 of every frozen fixture on disk.
 * 2. Builds authoritative ISO-3 country universe (`wb_countries` + `TWN`/`XKX`).
 * 3. Cleans Natural Earth Admin 0 GeoJSON (fixing `-99` for `FRA`, `NOR`, `XKX`).
 * 4. Parses all 10 indicators, applies rolling 6-year window & 10-year history (zero imputation).
 * 5. Computes deterministic reference anchors (`anchor_min`, `anchor_max`, `reference_mean`, `reference_stddev`).
 * 6. Validates canonical `WorldSnapshot` and `Manifest` with `@biruni/schema` before writing `data/`.
 *
 * ZERO network calls. ZERO country scoring math.
 */
export async function buildOffline(
  options?: BuildOfflineOptions,
): Promise<BuildOfflineResult> {
  const fixturesDir = options?.fixturesDir ?? defaultFixturesDir();
  const outputDir = options?.outputDir ?? defaultOutputDataDir();
  const log = options?.logger ?? ((line: string) => console.log(line));

  log(`[build:offline] Verifying frozen fixtures in ${fixturesDir}...`);
  const fixturesMeta = await verifyFixturesDirectory(fixturesDir, SOURCES);
  const metaById = new Map<string, FixtureMetaEntry>(
    fixturesMeta.entries.map((entry) => [entry.id, entry]),
  );

  const referenceYear = deriveReferenceYear(fixturesMeta.fetched_at_utc);
  const snapshotId = fixturesMeta.fetched_at_utc;

  // 1. Authoritative ISO-3 country table
  const wbCountriesEntry = metaById.get("wb_countries");
  if (!wbCountriesEntry) {
    throw new Error('Missing "wb_countries" entry in fixtures-meta.json');
  }
  const wbCountriesText = await readFile(
    join(fixturesDir, wbCountriesEntry.filename),
    "utf8",
  );
  const countryTable = buildCountryTable(wbCountriesText);
  const validEntityIds = new Set<string>(countryTable.keys());
  log(
    `[build:offline] Authoritative ISO-3 country table: ${countryTable.size} entities (incl. TWN, XKX).`,
  );

  // 2. Clean Natural Earth GeoJSON (fixing -99 bug)
  const geoEntry = metaById.get("natural_earth_countries");
  if (!geoEntry) {
    throw new Error(
      'Missing "natural_earth_countries" entry in fixtures-meta.json',
    );
  }
  const rawGeoText = await readFile(join(fixturesDir, geoEntry.filename), "utf8");
  const geoReport = cleanNaturalEarthGeoJson(rawGeoText, countryTable);
  log(
    `[build:offline] GeoJSON cleaned: ${geoReport.output_feature_count}/${geoReport.input_feature_count} features (dropped unresolved: ${geoReport.dropped_unresolved.length}, dropped non-country: ${geoReport.dropped_non_country.length}, merged duplicates: ${geoReport.merged_duplicate_ids.length}).`,
  );

  // 3. Parse all 10 indicators & extract Claims + deterministic reference anchors
  const claimsByEntity = new Map<string, Claim[]>();
  for (const entityId of countryTable.keys()) {
    claimsByEntity.set(entityId, []);
  }

  const indicatorSpecs: IndicatorSpec[] = [];
  const anchorsByIndicator = new Map<string, ComputedAnchors>();

  for (const definition of INDICATOR_DEFINITIONS) {
    const source = SOURCES_BY_ID.get(definition.id);
    const metaEntry = metaById.get(definition.id);
    if (!source || !metaEntry) {
      throw new Error(
        `Missing source or fixture metadata for indicator "${definition.id}"`,
      );
    }

    const rawText = await readFile(join(fixturesDir, metaEntry.filename), "utf8");
    const seriesByEntity = parseFixtureForSource(source, rawText, validEntityIds);

    const extractedClaims = extractClaimsForIndicator({
      indicatorId: definition.id,
      seriesByEntity,
      referenceYear,
      proofSource: {
        source_url: metaEntry.url,
        fetched_at_utc: metaEntry.fetched_at_utc,
        payload_sha256: metaEntry.sha256,
      },
    });

    const latestValues: number[] = [];
    for (const [entityId, claim] of extractedClaims.entries()) {
      latestValues.push(claim.value);
      const bucket = claimsByEntity.get(entityId);
      if (bucket) {
        bucket.push(claim);
      }
    }

    const anchors = computeIndicatorAnchors(definition, latestValues);
    anchorsByIndicator.set(definition.id, anchors);
    indicatorSpecs.push(buildIndicatorSpec(definition, anchors));

    log(
      `[build:offline]   ${definition.id}: ${extractedClaims.size} claims | p02=${anchors.anchor_min}, p98=${anchors.anchor_max}, mean=${anchors.reference_mean}, sd=${anchors.reference_stddev}`,
    );
  }

  // 4. Assemble canonical WorldSnapshot (sorted indicators, entities, claims, history)
  const entities: EntityRecord[] = [];
  let totalClaimCount = 0;

  for (const entityId of [...countryTable.keys()].sort(compareAscii)) {
    const country = countryTable.get(entityId)!;
    const entityClaims = [...(claimsByEntity.get(entityId) ?? [])].sort((a, b) =>
      compareAscii(a.indicator_id, b.indicator_id),
    );
    totalClaimCount += entityClaims.length;
    entities.push({
      id: country.id,
      kind: "Country",
      name: country.name,
      region: country.region,
      claims: entityClaims,
    });
  }

  const rawSnapshot: WorldSnapshot = {
    schema_version: SNAPSHOT_SCHEMA_VERSION,
    snapshot_id: snapshotId,
    reference_year: referenceYear,
    indicators: indicatorSpecs,
    entities,
  };

  // Fail loudly if WorldSnapshot violates @biruni/schema or OBL-06 anchor invariants.
  const validatedSnapshot = WorldSnapshotSchema.parse(rawSnapshot);

  // 5. Serialize canonical artifacts & compute exact SHA-256 + byte sizes
  const worldDataJson = `${JSON.stringify(validatedSnapshot, null, 2)}\n`;
  const worldDataBytes = new TextEncoder().encode(worldDataJson);
  const worldDataSha256 = sha256Hex(worldDataBytes);

  const geoJsonString = `${JSON.stringify(geoReport.featureCollection)}\n`;
  const geoJsonBytes = new TextEncoder().encode(geoJsonString);
  const geoJsonSha256 = sha256Hex(geoJsonBytes);

  const commitSha = resolvePipelineCommitSha(options?.pipelineCommitSha);

  const rawManifest: Manifest = {
    schema_version: MANIFEST_SCHEMA_VERSION,
    snapshot_id: snapshotId,
    pipeline_commit_sha: commitSha,
    artifacts: {
      world_data: {
        path: "data/world_data.json",
        sha256: worldDataSha256,
        byte_size: worldDataBytes.byteLength,
        entity_count: validatedSnapshot.entities.length,
        claim_count: totalClaimCount,
      },
      countries_geojson: {
        path: "data/countries.geojson",
        sha256: geoJsonSha256,
        source: GEOJSON_SOURCE_ATTRIBUTION,
      },
    },
    upstream_sources: fixturesMeta.entries.map((entry) => ({
      id: entry.id,
      endpoint: entry.url,
      fetched_at_utc: entry.fetched_at_utc,
      raw_response_sha256: entry.sha256,
      license: entry.license,
    })),
    anchors: [
      {
        type: "git_commit",
        ref: `main@${commitSha}`,
        anchored_at_utc: snapshotId,
      },
    ],
  };

  // Fail loudly if Manifest violates @biruni/schema.
  const validatedManifest = ManifestSchema.parse(rawManifest);
  const manifestJson = `${JSON.stringify(validatedManifest, null, 2)}\n`;

  // 6. Write outputs ONLY after all Zod validations pass
  await mkdir(outputDir, { recursive: true });
  const worldDataPath = join(outputDir, "world_data.json");
  const countriesGeojsonPath = join(outputDir, "countries.geojson");
  const manifestPath = join(outputDir, "manifest.json");

  await writeFile(worldDataPath, worldDataBytes);
  await writeFile(countriesGeojsonPath, geoJsonBytes);
  await writeFile(manifestPath, manifestJson, "utf8");

  log(
    `[build:offline] Wrote ${worldDataPath} (${worldDataBytes.byteLength} bytes, ${validatedSnapshot.entities.length} entities, ${totalClaimCount} claims, sha256=${worldDataSha256.slice(0, 12)}...)`,
  );
  log(
    `[build:offline] Wrote ${countriesGeojsonPath} (${geoJsonBytes.byteLength} bytes, ${geoReport.output_feature_count} features, sha256=${geoJsonSha256.slice(0, 12)}...)`,
  );
  log(
    `[build:offline] Wrote ${manifestPath} (${validatedManifest.upstream_sources.length} upstream sources verified).`,
  );

  return {
    snapshot: validatedSnapshot,
    manifest: validatedManifest,
    geoReport,
    anchorsByIndicator,
    outputPaths: {
      worldData: worldDataPath,
      countriesGeojson: countriesGeojsonPath,
      manifest: manifestPath,
    },
  };
}

async function main(): Promise<void> {
  await buildOffline();
}

const isDirectEntry =
  typeof process.argv[1] === "string" &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectEntry) {
  main().catch((error: unknown) => {
    const message =
      error instanceof Error ? error.stack ?? error.message : String(error);
    console.error(`[build:offline] FAILED:\n${message}`);
    process.exitCode = 1;
  });
}
