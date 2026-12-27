import {
  BridgingClaimsBundleSchema,
  IndicatorSpecSchema,
  ManifestSchema,
  MediaContextSnapshotSchema,
  PolicyContextSnapshotSchema,
  type BridgingClaimsBundle,
  type CoreBridge,
  type HistoricalPoint,
  type IndicatorSpec,
  type Manifest,
  type MediaContextSnapshot,
  type PolicyContextSnapshot,
  type SnapshotSummary,
  type WeightProfile,
} from "@biruni/schema";
import type { FeatureCollection, Geometry } from "geojson";
import {
  defaultVerifierPort,
  type IntegrityCheck,
  type IntegrityStatus,
  type VerificationReport,
  type VerifierPort,
} from "./verifier-port";

export type { IntegrityCheck, IntegrityStatus, VerificationReport };

export interface CountryFeatureProperties {
  id: string;
  name: string;
  region: string;
}

export type CountriesGeoJson = FeatureCollection<Geometry, CountryFeatureProperties>;

export type EntityHistoryIndex = Map<string, Map<string, HistoricalPoint[]>>;

export interface SnapshotEntityMeta {
  id: string;
  name: string;
  region: string;
}

export interface LoadedBiruniData {
  manifest: Manifest;
  summary: SnapshotSummary;
  integrity: IntegrityCheck;
  verification: VerificationReport;
  policyContext: PolicyContextSnapshot | null;
  mediaContext: MediaContextSnapshot | null;
  bridgingClaims: BridgingClaimsBundle | null;
  indicators: IndicatorSpec[];
  entityHistories: EntityHistoryIndex;
  snapshotEntities: SnapshotEntityMeta[];
  countriesGeoJson: CountriesGeoJson;
  presets: WeightProfile[];
  availableYears: number[];
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, { cache: "no-cache" });
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url} (HTTP ${response.status})`);
  }
  return response.text();
}

async function fetchOptionalText(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, { cache: "no-cache" });
    if (!response.ok) return null;
    return response.text();
  } catch {
    return null;
  }
}

function parseCountriesGeoJson(rawText: string): CountriesGeoJson {
  const parsed: unknown = JSON.parse(rawText);
  if (
    !parsed ||
    typeof parsed !== "object" ||
    (parsed as { type?: unknown }).type !== "FeatureCollection" ||
    !Array.isArray((parsed as { features?: unknown }).features)
  ) {
    throw new Error("Invalid countries.geojson: expected GeoJSON FeatureCollection.");
  }
  return parsed as CountriesGeoJson;
}

function extractSnapshotVisualData(snapshotText: string): {
  indicators: IndicatorSpec[];
  entityHistories: EntityHistoryIndex;
  snapshotEntities: SnapshotEntityMeta[];
} {
  const parsed: unknown = JSON.parse(snapshotText);
  if (!parsed || typeof parsed !== "object" || !Array.isArray((parsed as { indicators?: unknown }).indicators)) {
    throw new Error("Invalid world_data.json: missing indicators array.");
  }
  const indicators = IndicatorSpecSchema.array().parse((parsed as { indicators: unknown[] }).indicators);
  const entityHistories: EntityHistoryIndex = new Map();
  const snapshotEntities: SnapshotEntityMeta[] = [];
  const rawEntities = (parsed as { entities?: unknown }).entities;
  if (Array.isArray(rawEntities)) {
    for (const ent of rawEntities) {
      if (!ent || typeof ent !== "object") continue;
      const entityId = (ent as { id?: unknown }).id;
      const entityName = (ent as { name?: unknown }).name;
      const entityRegion = (ent as { region?: unknown }).region;
      const claims = (ent as { claims?: unknown }).claims;
      if (typeof entityId !== "string") continue;
      snapshotEntities.push({
        id: entityId,
        name: typeof entityName === "string" && entityName.length > 0 ? entityName : entityId,
        region: typeof entityRegion === "string" ? entityRegion : "",
      });
      if (!Array.isArray(claims)) continue;
      const indMap = new Map<string, HistoricalPoint[]>();
      for (const claim of claims) {
        if (!claim || typeof claim !== "object") continue;
        const indId = (claim as { indicator_id?: unknown }).indicator_id;
        const history = (claim as { history?: unknown }).history;
        if (typeof indId !== "string" || !Array.isArray(history)) continue;
        const cleanPoints: HistoricalPoint[] = [];
        for (const pt of history) {
          if (
            pt &&
            typeof pt === "object" &&
            typeof (pt as { year?: unknown }).year === "number" &&
            typeof (pt as { value?: unknown }).value === "number" &&
            Number.isFinite((pt as { value: number }).value)
          ) {
            cleanPoints.push({
              year: (pt as { year: number }).year,
              value: (pt as { value: number }).value,
            });
          }
        }
        cleanPoints.sort((a, b) => a.year - b.year);
        if (cleanPoints.length > 0) {
          indMap.set(indId, cleanPoints);
        }
      }
      entityHistories.set(entityId, indMap);
    }
  }
  return { indicators, entityHistories, snapshotEntities };
}

function defaultDataBasePath(): string {
  const rawBase = import.meta.env?.BASE_URL ?? "/";
  const normalizedBase = rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
  return `${normalizedBase}data`;
}

/**
 * Fetches canonical static artifacts once at startup, verifies SHA-256 hashes
 * against `manifest.json`, and initializes the MoonBit core via `load_snapshot`.
 */
export async function bootBiruniSnapshot(
  bridge: CoreBridge,
  basePath = defaultDataBasePath(),
  verifier: VerifierPort = defaultVerifierPort,
): Promise<LoadedBiruniData> {
  const [
    snapshotText,
    manifestText,
    geoJsonText,
    attestersText,
    attestationsText,
    policyContextText,
    mediaContextText,
    bridgingClaimsText,
    zkAttestationsText,
  ] = await Promise.all([
    fetchText(`${basePath}/world_data.json`),
    fetchText(`${basePath}/manifest.json`),
    fetchText(`${basePath}/countries.geojson`),
    fetchOptionalText(`${basePath}/attesters.json`),
    fetchOptionalText(`${basePath}/attestations.json`),
    fetchOptionalText(`${basePath}/policy_context.json`),
    fetchOptionalText(`${basePath}/media_context.json`),
    fetchOptionalText(`${basePath}/bridging_claims.json`),
    fetchOptionalText(`${basePath}/zk_attestations.json`),
  ]);

  const manifest = ManifestSchema.parse(JSON.parse(manifestText));
  const countriesGeoJson = parseCountriesGeoJson(geoJsonText);
  const { indicators, entityHistories, snapshotEntities } = extractSnapshotVisualData(snapshotText);
  const policyContext = policyContextText
    ? PolicyContextSnapshotSchema.parse(JSON.parse(policyContextText))
    : null;
  const mediaContext = mediaContextText
    ? MediaContextSnapshotSchema.parse(JSON.parse(mediaContextText))
    : null;
  const bridgingClaims = bridgingClaimsText
    ? BridgingClaimsBundleSchema.parse(JSON.parse(bridgingClaimsText))
    : null;

  const verification = await verifier.verifySnapshot({
    manifest,
    snapshotText,
    geoJsonText,
    attestersText,
    attestationsText,
    zkAttestationsText,
  });

  const loadResult = bridge.load_snapshot(snapshotText, manifestText);
  if (!loadResult.ok) {
    throw new Error(
      `MoonBit core rejected snapshot [${loadResult.error.code}]: ${loadResult.error.message}`,
    );
  }

  const presets = bridge.get_presets();
  if (presets.length === 0) {
    throw new Error("MoonBit core returned zero presets.");
  }

  const availableYears = bridge.get_available_years();

  return {
    manifest,
    summary: loadResult.value,
    integrity: verification.tier1,
    verification,
    policyContext,
    mediaContext,
    bridgingClaims,
    indicators,
    entityHistories,
    snapshotEntities,
    countriesGeoJson,
    presets,
    availableYears,
  };
}
