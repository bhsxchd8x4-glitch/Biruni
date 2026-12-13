import { z } from "zod";
import {
  IsoUtcTimestampSchema,
  NonEmptyStringSchema,
  Sha256HexSchema,
} from "./primitives.js";
import type { ScoreOutcome, WeightProfile } from "./scoring.js";

/**
 * Summary metadata returned by `load_snapshot` on success.
 * Aligned with `docs/architecture.md` section 4.
 */
export const SnapshotSummarySchema = z
  .object({
    schema_version: NonEmptyStringSchema,
    snapshot_id: IsoUtcTimestampSchema,
    reference_year: z.number().int(),
    indicator_count: z.number().int().min(0),
    entity_count: z.number().int().min(0),
    claim_count: z.number().int().min(0),
    world_data_sha256: Sha256HexSchema,
  })
  .strict();

/** Structured error returned by the MoonBit Wasm/JS core bridge (`core/src/bridge_types.mbt`). */
export const CoreErrorSchema = z
  .object({
    code: NonEmptyStringSchema,
    message: NonEmptyStringSchema,
    path: NonEmptyStringSchema.nullable().optional(),
  })
  .strict();

export const LoadSnapshotOkSchema = z
  .object({
    ok: z.literal(true),
    value: SnapshotSummarySchema,
  })
  .strict();

export const LoadSnapshotErrSchema = z
  .object({
    ok: z.literal(false),
    error: CoreErrorSchema,
  })
  .strict();

/** Discriminated union mirroring `Result[SnapshotSummary, CoreError]`. */
export const LoadSnapshotResultSchema = z.discriminatedUnion("ok", [
  LoadSnapshotOkSchema,
  LoadSnapshotErrSchema,
]);

export type SnapshotSummary = z.infer<typeof SnapshotSummarySchema>;
export type CoreError = z.infer<typeof CoreErrorSchema>;
export type LoadSnapshotResult = z.infer<typeof LoadSnapshotResultSchema>;

/**
 * Raw JSON-encoded FFI surface exported directly by the MoonBit Wasm/JS module.
 */
export interface RawCoreBridge {
  load_snapshot(snapshot_json: string, manifest_json: string): string;
  compute_all_scores(profile_json: string): string;
  compute_map_scores(profile_json: string): string;
  compute_entity_detail(entity_id: string, profile_json: string): string;
  get_presets(): string;
}

/**
 * Typed TypeScript Wasm bridge contract (`core` <-> `web`)
 * aligned with `docs/architecture.md` section 4.
 */
export interface CoreBridge {
  load_snapshot(snapshot_json: string, manifest_json: string): LoadSnapshotResult;
  compute_all_scores(profile_json: string): ScoreOutcome[];
  compute_map_scores(profile_json: string): ScoreOutcome[];
  compute_entity_detail(entity_id: string, profile_json: string): ScoreOutcome;
  get_presets(): WeightProfile[];
}
