import {
  BridgingClaimsBundleSchema,
  IndicatorSpecSchema,
  ManifestSchema,
  MediaContextSnapshotSchema,
  PolicyContextSnapshotSchema,
  type BridgingClaimsBundle,
  type CoreBridge,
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

export interface LoadedBiruniData {
  manifest: Manifest;
  summary: SnapshotSummary;
  integrity: IntegrityCheck;
  verification: VerificationReport;
  policyContext: PolicyContextSnapshot | null;
  mediaContext: MediaContextSnapshot | null;
  bridgingClaims: BridgingClaimsBundle | null;
  indicators: IndicatorSpec[];
  countriesGeoJson: CountriesGeoJson;
  presets: WeightProfile[];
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

function extractIndicators(snapshotText: string): IndicatorSpec[] {
  const parsed: unknown = JSON.parse(snapshotText);
  if (!parsed || typeof parsed !== "object" || !Array.isArray((parsed as { indicators?: unknown }).indicators)) {
    throw new Error("Invalid world_data.json: missing indicators array.");
  }
  return IndicatorSpecSchema.array().parse((parsed as { indicators: unknown[] }).indicators);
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
  const indicators = extractIndicators(snapshotText);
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

  return {
    manifest,
    summary: loadResult.value,
    integrity: verification.tier1,
    verification,
    policyContext,
    mediaContext,
    bridgingClaims,
    indicators,
    countriesGeoJson,
    presets,
  };
}
