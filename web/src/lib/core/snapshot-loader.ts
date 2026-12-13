import {
  ManifestSchema,
  type CoreBridge,
  type Manifest,
  type ScoreOutcome,
  type SnapshotSummary,
  type WeightProfile,
} from "@biruni/schema";
import type { FeatureCollection, Geometry } from "geojson";

export interface CountryFeatureProperties {
  id: string;
  name: string;
  region: string;
}

export type CountriesGeoJson = FeatureCollection<Geometry, CountryFeatureProperties>;

export type IntegrityStatus = "verified" | "mismatch" | "unavailable";

export interface IntegrityCheck {
  status: IntegrityStatus;
  worldDataMatch: boolean | null;
  geoJsonMatch: boolean | null;
  shortHash: string;
}

export interface LoadedBiruniData {
  manifest: Manifest;
  summary: SnapshotSummary;
  integrity: IntegrityCheck;
  countriesGeoJson: CountriesGeoJson;
  presets: WeightProfile[];
  initialProfile: WeightProfile;
  initialOutcomes: ScoreOutcome[];
  initialComputeMs: number;
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, { cache: "no-cache" });
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url} (HTTP ${response.status})`);
  }
  return response.text();
}

async function sha256Hex(text: string): Promise<string | null> {
  if (typeof globalThis.crypto === "undefined" || !globalThis.crypto.subtle) {
    return null;
  }
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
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

/**
 * Fetches canonical static artifacts once at startup, verifies SHA-256 hashes
 * against `manifest.json`, initializes the MoonBit core via `load_snapshot`,
 * and runs the initial preset evaluation.
 */
export async function bootBiruniSnapshot(
  bridge: CoreBridge,
  basePath = "/data",
): Promise<LoadedBiruniData> {
  const [snapshotText, manifestText, geoJsonText] = await Promise.all([
    fetchText(`${basePath}/world_data.json`),
    fetchText(`${basePath}/manifest.json`),
    fetchText(`${basePath}/countries.geojson`),
  ]);

  const manifest = ManifestSchema.parse(JSON.parse(manifestText));
  const countriesGeoJson = parseCountriesGeoJson(geoJsonText);

  const [actualWorldHash, actualGeoHash] = await Promise.all([
    sha256Hex(snapshotText),
    sha256Hex(geoJsonText),
  ]);

  let integrity: IntegrityCheck;
  if (actualWorldHash === null || actualGeoHash === null) {
    integrity = {
      status: "unavailable",
      worldDataMatch: null,
      geoJsonMatch: null,
      shortHash: manifest.artifacts.world_data.sha256.slice(0, 10),
    };
  } else {
    const worldDataMatch = actualWorldHash === manifest.artifacts.world_data.sha256;
    const geoJsonMatch = actualGeoHash === manifest.artifacts.countries_geojson.sha256;
    integrity = {
      status: worldDataMatch && geoJsonMatch ? "verified" : "mismatch",
      worldDataMatch,
      geoJsonMatch,
      shortHash: manifest.artifacts.world_data.sha256.slice(0, 10),
    };
  }

  const loadResult = bridge.load_snapshot(snapshotText, manifestText);
  if (!loadResult.ok) {
    throw new Error(
      `MoonBit core rejected snapshot [${loadResult.error.code}]: ${loadResult.error.message}`,
    );
  }

  const presets = bridge.get_presets();
  const initialProfile = presets.find((p) => p.profile_id === "balanced") ?? presets[0];
  if (!initialProfile) {
    throw new Error("MoonBit core returned zero presets.");
  }

  const t0 = performance.now();
  const initialOutcomes = bridge.compute_all_scores(JSON.stringify(initialProfile));
  const initialComputeMs = performance.now() - t0;

  return {
    manifest,
    summary: loadResult.value,
    integrity,
    countriesGeoJson,
    presets,
    initialProfile,
    initialOutcomes,
    initialComputeMs,
  };
}
