import {
  AvailableYearsSchema,
  CoreErrorSchema,
  LoadSnapshotResultSchema,
  ScoreDeltaOutcomesSchema,
  ScoreOutcomeSchema,
  ScoreOutcomesSchema,
  WeightProfilesSchema,
  type CoreBridge,
  type LoadSnapshotResult,
  type RawCoreBridge,
  type ScoreDeltaOutcome,
  type ScoreOutcome,
  type WeightProfile,
} from "@biruni/schema";
import * as rawMoonBitCore from "../../../vendor/biruni-core/core.js";

export class CoreBridgeError extends Error {
  readonly code: string;
  readonly path: string | null;

  constructor(code: string, message: string, path: string | null = null) {
    super(path ? `[${code}] ${message} (${path})` : `[${code}] ${message}`);
    this.name = "CoreBridgeError";
    this.code = code;
    this.path = path;
  }
}

function parseJsonOrThrow(raw: string, operation: string): unknown {
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new CoreBridgeError(
      "INVALID_BRIDGE_JSON",
      `MoonBit core returned malformed JSON from ${operation}: ${String(err)}`,
    );
  }
}

function throwIfCoreError(parsed: unknown): void {
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return;
  }
  const maybeErr = CoreErrorSchema.safeParse(parsed);
  if (maybeErr.success) {
    throw new CoreBridgeError(
      maybeErr.data.code,
      maybeErr.data.message,
      maybeErr.data.path ?? null,
    );
  }
}

/**
 * Wraps the compiled MoonBit 1.0 RC1 ESM module (`web/vendor/biruni-core/core.js`)
 * with strict `@biruni/schema` Zod validation on every boundary call.
 */
export function createCoreBridge(raw: RawCoreBridge = rawMoonBitCore): CoreBridge {
  return {
    load_snapshot(snapshot_json: string, manifest_json: string): LoadSnapshotResult {
      const parsed = parseJsonOrThrow(
        raw.load_snapshot(snapshot_json, manifest_json),
        "load_snapshot",
      );
      return LoadSnapshotResultSchema.parse(parsed);
    },

    compute_all_scores(profile_json: string): ScoreOutcome[] {
      const parsed = parseJsonOrThrow(
        raw.compute_all_scores(profile_json),
        "compute_all_scores",
      );
      throwIfCoreError(parsed);
      return ScoreOutcomesSchema.parse(parsed);
    },

    compute_map_scores(profile_json: string): ScoreOutcome[] {
      const parsed = parseJsonOrThrow(
        raw.compute_map_scores(profile_json),
        "compute_map_scores",
      );
      throwIfCoreError(parsed);
      return ScoreOutcomesSchema.parse(parsed);
    },

    compute_entity_detail(entity_id: string, profile_json: string): ScoreOutcome {
      const parsed = parseJsonOrThrow(
        raw.compute_entity_detail(entity_id, profile_json),
        "compute_entity_detail",
      );
      throwIfCoreError(parsed);
      return ScoreOutcomeSchema.parse(parsed);
    },

    get_presets(): WeightProfile[] {
      const parsed = parseJsonOrThrow(raw.get_presets(), "get_presets");
      throwIfCoreError(parsed);
      return WeightProfilesSchema.parse(parsed);
    },

    get_available_years(): number[] {
      const parsed = parseJsonOrThrow(
        raw.get_available_years(),
        "get_available_years",
      );
      throwIfCoreError(parsed);
      return AvailableYearsSchema.parse(parsed);
    },

    compute_map_scores_for_year(
      profile_json: string,
      as_of_year: number,
    ): ScoreOutcome[] {
      const parsed = parseJsonOrThrow(
        raw.compute_map_scores_for_year(profile_json, as_of_year),
        "compute_map_scores_for_year",
      );
      throwIfCoreError(parsed);
      return ScoreOutcomesSchema.parse(parsed);
    },

    compute_entity_detail_for_year(
      entity_id: string,
      profile_json: string,
      as_of_year: number,
    ): ScoreOutcome {
      const parsed = parseJsonOrThrow(
        raw.compute_entity_detail_for_year(entity_id, profile_json, as_of_year),
        "compute_entity_detail_for_year",
      );
      throwIfCoreError(parsed);
      return ScoreOutcomeSchema.parse(parsed);
    },

    compute_map_deltas(
      profile_json: string,
      from_year: number,
      to_year: number,
    ): ScoreDeltaOutcome[] {
      const parsed = parseJsonOrThrow(
        raw.compute_map_deltas(profile_json, from_year, to_year),
        "compute_map_deltas",
      );
      throwIfCoreError(parsed);
      return ScoreDeltaOutcomesSchema.parse(parsed);
    },
  };
}
