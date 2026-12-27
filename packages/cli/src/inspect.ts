import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  AvailableYearsSchema,
  CoreErrorSchema,
  LoadSnapshotResultSchema,
  ScoreOutcomeSchema,
  WeightProfilesSchema,
  WorldSnapshotSchema,
  type AggregationMode,
  type IndicatorSpec,
  type NormalizationMode,
  type RawCoreBridge,
  type ScoreOutcome,
  type WeightProfile,
} from "@biruni/schema";

export interface InspectOptions {
  iso3: string;
  dataDir: string;
  coreModulePath?: string;
  presetId?: string;
  year?: number;
  normalization?: NormalizationMode;
  aggregation?: AggregationMode;
}

export interface InspectIndicatorMeta {
  id: string;
  label: string;
  domain: string;
  unit: string;
  publisher: string;
  reliability: string;
}

export interface InspectReport {
  snapshot_id: string;
  reference_year: number;
  evaluated_year: number;
  available_years: number[];
  entity_id: string;
  entity_name: string;
  entity_region: string;
  preset_id: string;
  profile: WeightProfile;
  outcome: ScoreOutcome;
  indicators: Record<string, InspectIndicatorMeta>;
}

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * Resolves the default compiled MoonBit ESM module (`web/vendor/biruni-core/core.js`).
 */
export function resolveDefaultCoreModulePath(): string {
  // Works from both `packages/cli/src` and `packages/cli/dist/src`
  const candidates = [
    path.resolve(here, "..", "..", "..", "web", "vendor", "biruni-core", "core.js"),
    path.resolve(here, "..", "..", "..", "..", "web", "vendor", "biruni-core", "core.js"),
    path.resolve(process.cwd(), "web", "vendor", "biruni-core", "core.js"),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return candidates[0]!;
}

/**
 * Resolves the default Biruni `data/` directory relative to the repo root or CWD.
 */
export function resolveDefaultDataDir(): string {
  const candidates = [
    path.resolve(process.cwd(), "data"),
    path.resolve(here, "..", "..", "..", "data"),
    path.resolve(here, "..", "..", "..", "..", "data"),
  ];
  for (const candidate of candidates) {
    if (existsSync(path.join(candidate, "manifest.json"))) {
      return candidate;
    }
  }
  return candidates[0]!;
}

function parseCoreJson(raw: string, operation: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch (err) {
    throw new Error(
      `MoonBit core returned malformed JSON from ${operation}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

function assertNoCoreError(parsed: unknown): void {
  const maybeErr = CoreErrorSchema.safeParse(parsed);
  if (maybeErr.success) {
    const suffix = maybeErr.data.path ? ` (${maybeErr.data.path})` : "";
    throw new Error(`[${maybeErr.data.code}] ${maybeErr.data.message}${suffix}`);
  }
}

async function loadMoonBitCore(coreModulePath: string): Promise<RawCoreBridge> {
  if (!existsSync(coreModulePath)) {
    throw new Error(`MoonBit core ESM module not found at ${coreModulePath}`);
  }
  const mod = (await import(pathToFileURL(coreModulePath).href)) as Partial<RawCoreBridge>;
  if (
    typeof mod.load_snapshot !== "function" ||
    typeof mod.compute_entity_detail !== "function" ||
    typeof mod.compute_entity_detail_for_year !== "function" ||
    typeof mod.get_presets !== "function" ||
    typeof mod.get_available_years !== "function"
  ) {
    throw new Error(
      `Module at ${coreModulePath} does not export the required Biruni MoonBit core bridge functions.`,
    );
  }
  return mod as RawCoreBridge;
}

/**
 * Inspects a single country using the deterministic MoonBit core.
 * Zero scoring math is executed in TypeScript — all calculations come straight from `core/`.
 */
export async function inspectEntity(options: InspectOptions): Promise<InspectReport> {
  const iso3 = options.iso3.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(iso3)) {
    throw new Error(`Invalid ISO-3 country code "${options.iso3}". Expected 3 letters (e.g. DEU).`);
  }

  const dataDir = path.resolve(options.dataDir);
  const snapshotPath = path.join(dataDir, "world_data.json");
  const manifestPath = path.join(dataDir, "manifest.json");
  if (!existsSync(snapshotPath)) {
    throw new Error(`Snapshot file not found: ${snapshotPath}`);
  }
  if (!existsSync(manifestPath)) {
    throw new Error(`Manifest file not found: ${manifestPath}`);
  }

  const snapshotText = readFileSync(snapshotPath, "utf8");
  const manifestText = readFileSync(manifestPath, "utf8");
  const snapshot = WorldSnapshotSchema.parse(JSON.parse(snapshotText) as unknown);

  const entity = snapshot.entities.find((e) => e.id === iso3);
  if (!entity) {
    throw new Error(`Entity "${iso3}" not found in ${snapshotPath}.`);
  }

  const corePath = path.resolve(options.coreModulePath ?? resolveDefaultCoreModulePath());
  const core = await loadMoonBitCore(corePath);

  const loadParsed = parseCoreJson(core.load_snapshot(snapshotText, manifestText), "load_snapshot");
  const loadResult = LoadSnapshotResultSchema.parse(loadParsed);
  if (!loadResult.ok) {
    throw new Error(
      `MoonBit core rejected snapshot [${loadResult.error.code}]: ${loadResult.error.message}`,
    );
  }

  const presetsRaw = parseCoreJson(core.get_presets(), "get_presets");
  assertNoCoreError(presetsRaw);
  const presets = WeightProfilesSchema.parse(presetsRaw);

  const presetId = options.presetId ?? "balanced";
  const baseProfile = presets.find((p) => p.profile_id === presetId);
  if (!baseProfile) {
    const validIds = presets.map((p) => p.profile_id).join(", ");
    throw new Error(`Unknown preset "${presetId}". Available presets: ${validIds}`);
  }

  const profile: WeightProfile = {
    ...baseProfile,
    ...(options.normalization ? { normalization: options.normalization } : {}),
    ...(options.aggregation ? { aggregation: options.aggregation } : {}),
  };

  const yearsRaw = parseCoreJson(core.get_available_years(), "get_available_years");
  assertNoCoreError(yearsRaw);
  const availableYears = AvailableYearsSchema.parse(yearsRaw);

  let evaluatedYear = snapshot.reference_year;
  let outcomeRaw: unknown;

  if (options.year !== undefined) {
    if (!Number.isInteger(options.year)) {
      throw new Error(`Invalid --year value "${options.year}". Expected an integer year.`);
    }
    if (availableYears.length > 0 && !availableYears.includes(options.year)) {
      throw new Error(
        `Year ${options.year} is outside available snapshot years (${availableYears.join(", ")}).`,
      );
    }
    evaluatedYear = options.year;
    outcomeRaw = parseCoreJson(
      core.compute_entity_detail_for_year(iso3, JSON.stringify(profile), options.year),
      "compute_entity_detail_for_year",
    );
  } else {
    outcomeRaw = parseCoreJson(
      core.compute_entity_detail(iso3, JSON.stringify(profile)),
      "compute_entity_detail",
    );
  }

  assertNoCoreError(outcomeRaw);
  const outcome = ScoreOutcomeSchema.parse(outcomeRaw);

  const indicators: Record<string, InspectIndicatorMeta> = {};
  for (const ind of snapshot.indicators as IndicatorSpec[]) {
    indicators[ind.id] = {
      id: ind.id,
      label: ind.label,
      domain: ind.domain,
      unit: ind.unit,
      publisher: ind.publisher,
      reliability: ind.reliability,
    };
  }

  return {
    snapshot_id: snapshot.snapshot_id,
    reference_year: snapshot.reference_year,
    evaluated_year: evaluatedYear,
    available_years: availableYears,
    entity_id: entity.id,
    entity_name: entity.name,
    entity_region: entity.region,
    preset_id: profile.profile_id,
    profile,
    outcome,
    indicators,
  };
}

function fmtNum(val: number | null, digits = 2): string {
  return val === null ? "n/a" : val.toFixed(digits);
}

export function formatInspectHuman(report: InspectReport): string {
  const lines: string[] = [];
  lines.push(
    `Biruni Glass-Box Inspection — ${report.entity_name} (${report.entity_id}) [${report.entity_region}]`,
  );
  lines.push(
    `Snapshot: ${report.snapshot_id} | Year: ${report.evaluated_year} (ref ${report.reference_year}) | Preset: ${report.preset_id} (${report.profile.normalization} / ${report.profile.aggregation})`,
  );
  lines.push("");

  if (report.outcome.type === "InsufficientData") {
    const r = report.outcome.reason;
    const reasonText =
      r.type === "CoverageBelowThreshold"
        ? `CoverageBelowThreshold (actual ${(r.actual * 100).toFixed(1)}% < required ${(r.required * 100).toFixed(1)}%)`
        : r.type;
    lines.push(`Outcome: INSUFFICIENT DATA — ${reasonText}`);
    return lines.join("\n");
  }

  const s = report.outcome.score;
  lines.push(
    `Overall Score: ${s.overall_score.toFixed(2)} | Trend: ${s.overall_trend} | Coverage: ${(s.coverage_ratio * 100).toFixed(1)}% | Freshness: ${(s.freshness_score * 100).toFixed(1)}%`,
  );

  const domainEntries = Object.entries(s.domain_scores).map(
    ([k, v]) => `${k}=${v.toFixed(2)}`,
  );
  if (domainEntries.length > 0) {
    lines.push(`Domains:       ${domainEntries.join(" | ")}`);
  }

  lines.push("");
  lines.push("Glass-Box Indicator Trace (computed deterministically by MoonBit core):");
  lines.push(
    "  Indicator                      | Raw Value        | Year | Norm   | Eff.W  | Fresh | 3y/5y Delta  | Trend     | Source",
  );
  lines.push("  " + "-".repeat(122));

  for (const b of s.breakdowns) {
    const meta = report.indicators[b.indicator_id];
    const name = (meta?.label ?? b.indicator_id).slice(0, 30).padEnd(30);
    const rawStr =
      b.raw_value === null
        ? "missing".padEnd(16)
        : `${b.raw_value.toFixed(2)} ${meta?.unit ?? ""}`.slice(0, 16).padEnd(16);
    const yrStr = (b.observed_year === null ? "n/a" : String(b.observed_year)).padEnd(4);
    const normStr = fmtNum(b.normalized_score, 2).padStart(6);
    const effWStr = `${(b.effective_weight * 100).toFixed(1)}%`.padStart(6);
    const freshStr = `${(b.freshness_factor * 100).toFixed(0)}%`.padStart(5);
    const deltaStr = `${fmtNum(b.delta_3y, 2)}/${fmtNum(b.delta_5y, 2)}`.padEnd(12);
    const trendStr = b.trend.padEnd(9);
    const src = meta?.publisher ?? "n/a";
    lines.push(
      `  ${name} | ${rawStr} | ${yrStr} | ${normStr} | ${effWStr} | ${freshStr} | ${deltaStr} | ${trendStr} | ${src}`,
    );
  }

  return lines.join("\n");
}
