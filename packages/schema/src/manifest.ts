import { z } from "zod";
import {
  GitSha40Schema,
  IsoUtcTimestampSchema,
  NonEmptyStringSchema,
  Sha256HexSchema,
} from "./primitives.js";

export const ManifestWorldDataArtifactSchema = z
  .object({
    path: NonEmptyStringSchema,
    sha256: Sha256HexSchema,
    byte_size: z.number().int().min(0),
    entity_count: z.number().int().min(0),
    claim_count: z.number().int().min(0),
  })
  .strict();

export const ManifestCountriesGeojsonArtifactSchema = z
  .object({
    path: NonEmptyStringSchema,
    sha256: Sha256HexSchema,
    source: NonEmptyStringSchema,
  })
  .strict();

export const ManifestArtifactsSchema = z
  .object({
    world_data: ManifestWorldDataArtifactSchema,
    countries_geojson: ManifestCountriesGeojsonArtifactSchema,
  })
  .strict();

export const ManifestUpstreamSourceSchema = z
  .object({
    id: NonEmptyStringSchema,
    endpoint: z.string().url(),
    fetched_at_utc: IsoUtcTimestampSchema,
    raw_response_sha256: Sha256HexSchema,
    license: NonEmptyStringSchema,
  })
  .strict();

export const ManifestAnchorTypeSchema = z.enum([
  "git_commit",
  "ipfs_cid",
  "midnight_tx",
]);

export const ManifestAnchorSchema = z
  .object({
    type: ManifestAnchorTypeSchema,
    ref: NonEmptyStringSchema,
    anchored_at_utc: IsoUtcTimestampSchema,
  })
  .strict();

/**
 * Integrity manifest schema aligned with `data/manifest.example.json`.
 */
export const ManifestSchema = z
  .object({
    schema_version: NonEmptyStringSchema,
    snapshot_id: IsoUtcTimestampSchema,
    pipeline_commit_sha: GitSha40Schema,
    artifacts: ManifestArtifactsSchema,
    upstream_sources: z.array(ManifestUpstreamSourceSchema),
    anchors: z.array(ManifestAnchorSchema),
  })
  .strict();

export type ManifestWorldDataArtifact = z.infer<typeof ManifestWorldDataArtifactSchema>;
export type ManifestCountriesGeojsonArtifact = z.infer<
  typeof ManifestCountriesGeojsonArtifactSchema
>;
export type ManifestArtifacts = z.infer<typeof ManifestArtifactsSchema>;
export type ManifestUpstreamSource = z.infer<typeof ManifestUpstreamSourceSchema>;
export type ManifestAnchorType = z.infer<typeof ManifestAnchorTypeSchema>;
export type ManifestAnchor = z.infer<typeof ManifestAnchorSchema>;
export type Manifest = z.infer<typeof ManifestSchema>;
