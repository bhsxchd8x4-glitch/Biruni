import type {
  Domain,
  IndicatorSpec,
  MethodReliability,
  Polarity,
  ScaleTransform,
  UnitScope,
} from "@biruni/schema";
import { compareAscii } from "./fixtures-meta.js";
import { SOURCES_BY_ID } from "./sources.js";

export interface IndicatorDefinition {
  readonly id: string;
  readonly domain: Domain;
  readonly label: string;
  readonly unit: string;
  readonly unit_scope: UnitScope;
  readonly polarity: Polarity;
  readonly transform: ScaleTransform;
  readonly reliability: MethodReliability;
  readonly publisher: string;
  readonly license: string;
  readonly methodology_url: string;
}

export interface ComputedAnchors {
  readonly anchor_min: number;
  readonly anchor_max: number;
  readonly reference_mean: number;
  readonly reference_stddev: number;
  readonly sample_count: number;
}

function sourceMetadata(sourceId: string): {
  publisher: string;
  license: string;
  methodology_url: string;
} {
  const source = SOURCES_BY_ID.get(sourceId);
  if (!source) {
    throw new Error(`Missing upstream source definition for "${sourceId}"`);
  }
  return {
    publisher: source.publisher,
    license: source.license,
    methodology_url: source.methodology_url,
  };
}

/**
 * Authoritative v1 indicator matrix matching `docs/data-sources.md` §2.
 * Sorted canonically by `id` (ASCII ascending).
 */
const RAW_INDICATOR_DEFINITIONS: readonly IndicatorDefinition[] = [
  {
    id: "who_life_expectancy",
    domain: "QualityOfLife",
    label: "Life Expectancy at Birth (years)",
    unit: "years",
    unit_scope: "PerCapita",
    polarity: { type: "HigherIsBetter" },
    transform: "Linear",
    reliability: "High",
    ...sourceMetadata("who_life_expectancy"),
  },
  {
    id: "wdi_pm25_air_pollution",
    domain: "QualityOfLife",
    label: "PM2.5 Air Pollution (µg/m³)",
    unit: "µg/m³",
    unit_scope: "Ratio",
    polarity: { type: "LowerIsBetter" },
    transform: "Log10",
    reliability: "Medium",
    ...sourceMetadata("wdi_pm25_air_pollution"),
  },
  {
    id: "wdi_gdp_pcap_ppp",
    domain: "Economy",
    label: "GDP per Capita, PPP (Intl. $)",
    unit: "Intl. $",
    unit_scope: "PerCapita",
    polarity: { type: "HigherIsBetter" },
    transform: "Log10",
    reliability: "High",
    ...sourceMetadata("wdi_gdp_pcap_ppp"),
  },
  {
    id: "wdi_gini_index",
    domain: "Economy",
    label: "Income Inequality (Gini Index)",
    unit: "Index (0-100)",
    unit_scope: "Index",
    polarity: { type: "LowerIsBetter" },
    transform: "Linear",
    reliability: "Medium",
    ...sourceMetadata("wdi_gini_index"),
  },
  {
    id: "wdi_cpi_inflation",
    domain: "Economy",
    label: "Consumer Price Inflation (% p.a.)",
    unit: "% p.a.",
    unit_scope: "Ratio",
    polarity: { type: "TargetBand", low: 1.0, high: 3.0 },
    transform: "Linear",
    reliability: "High",
    ...sourceMetadata("wdi_cpi_inflation"),
  },
  {
    id: "owid_co2_per_capita",
    domain: "Ecology",
    label: "CO₂ Emissions per Capita (t/yr)",
    unit: "t/yr",
    unit_scope: "PerCapita",
    polarity: { type: "LowerIsBetter" },
    transform: "Log10",
    reliability: "High",
    ...sourceMetadata("owid_co2_per_capita"),
  },
  {
    id: "wdi_renewable_energy_share",
    domain: "Ecology",
    label: "Renewable Energy Share (% final)",
    unit: "% final energy",
    unit_scope: "Ratio",
    polarity: { type: "HigherIsBetter" },
    transform: "Linear",
    reliability: "High",
    ...sourceMetadata("wdi_renewable_energy_share"),
  },
  {
    id: "rsf_press_freedom",
    domain: "RuleOfLawAndMedia",
    label: "World Press Freedom Index (0–100)",
    unit: "Score (0-100)",
    unit_scope: "Index",
    polarity: { type: "HigherIsBetter" },
    transform: "Linear",
    reliability: "Medium",
    ...sourceMetadata("rsf_press_freedom"),
  },
  {
    id: "vdem_accountability",
    domain: "RuleOfLawAndMedia",
    label: "Political Accountability Index",
    unit: "Index",
    unit_scope: "Index",
    polarity: { type: "HigherIsBetter" },
    transform: "Linear",
    reliability: "Medium",
    ...sourceMetadata("vdem_accountability"),
  },
  {
    id: "vdem_access_to_justice",
    domain: "RuleOfLawAndMedia",
    label: "Access to Justice & Rule of Law",
    unit: "Index",
    unit_scope: "Index",
    polarity: { type: "HigherIsBetter" },
    transform: "Linear",
    reliability: "Medium",
    ...sourceMetadata("vdem_access_to_justice"),
  },
];

export const INDICATOR_DEFINITIONS: readonly IndicatorDefinition[] = [
  ...RAW_INDICATOR_DEFINITIONS,
].sort((a, b) => compareAscii(a.id, b.id));

export const INDICATOR_DEFINITIONS_BY_ID: ReadonlyMap<string, IndicatorDefinition> =
  new Map(INDICATOR_DEFINITIONS.map((def) => [def.id, def]));

/**
 * Deterministic linear-interpolated percentile (NIST / Type 7) on an already-sorted ascending array.
 */
export function percentileSorted(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) {
    throw new Error("Cannot compute percentile of an empty array");
  }
  if (p < 0 || p > 1 || !Number.isFinite(p)) {
    throw new Error(`Percentile must be in [0, 1], received ${p}`);
  }
  if (sorted.length === 1) {
    return sorted[0]!;
  }
  const index = p * (sorted.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) {
    return sorted[lower]!;
  }
  const weight = index - lower;
  return sorted[lower]! + weight * (sorted[upper]! - sorted[lower]!);
}

function canonicalFloat(value: number, keepStrictlyPositive: boolean): number {
  const rounded = Number(value.toFixed(6));
  if (keepStrictlyPositive && value > 0 && rounded <= 0) {
    return Number(value.toPrecision(8));
  }
  // Avoid negative zero (-0) in canonical JSON output.
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Compute deterministic reference distribution anchors (`anchor_min`, `anchor_max`,
 * `reference_mean`, `reference_stddev`) per `docs/data-sources.md` §5.5.
 *
 * NOTE: Computes descriptive reference statistics ONLY — zero country scoring,
 * normalization, or Z-score evaluation is performed here (all scoring lives in `core/`).
 */
export function computeIndicatorAnchors(
  definition: IndicatorDefinition,
  rawLatestValues: readonly number[],
): ComputedAnchors {
  const finiteValues = rawLatestValues.filter((v) => Number.isFinite(v));
  if (finiteValues.length < 2) {
    throw new Error(
      `Indicator "${definition.id}" requires at least 2 finite observations to compute anchors (got ${finiteValues.length})`,
    );
  }

  const sortedAll = [...finiteValues].sort((a, b) => a - b);

  // For Log10 indicators, OBL-06 requires anchor_min > 0.
  // Compute percentile anchors over strictly positive observations while preserving
  // raw finite values in Claims (core/ clamps raw values to [anchor_min, anchor_max]).
  const anchorPool =
    definition.transform === "Log10"
      ? sortedAll.filter((v) => v > 0)
      : sortedAll;

  if (anchorPool.length < 2) {
    throw new Error(
      `Indicator "${definition.id}" (${definition.transform}) requires at least 2 positive observations for anchors (got ${anchorPool.length})`,
    );
  }

  const rawMin = percentileSorted(anchorPool, 0.02);
  const rawMax = percentileSorted(anchorPool, 0.98);

  const sum = sortedAll.reduce((acc, v) => acc + v, 0);
  const rawMean = sum / sortedAll.length;
  const variance =
    sortedAll.reduce((acc, v) => {
      const diff = v - rawMean;
      return acc + diff * diff;
    }, 0) / sortedAll.length;
  const rawStddev = Math.sqrt(variance);

  const anchor_min = canonicalFloat(rawMin, definition.transform === "Log10");
  const anchor_max = canonicalFloat(rawMax, definition.transform === "Log10");
  const reference_mean = canonicalFloat(rawMean, false);
  const reference_stddev = canonicalFloat(rawStddev, true);

  if (definition.transform === "Log10" && anchor_min <= 0) {
    throw new Error(
      `OBL-06 violation for Log10 indicator "${definition.id}": anchor_min (${anchor_min}) must be > 0`,
    );
  }
  if (anchor_max <= anchor_min) {
    throw new Error(
      `OBL-06 violation for indicator "${definition.id}": anchor_max (${anchor_max}) must be > anchor_min (${anchor_min})`,
    );
  }
  if (reference_stddev <= 0) {
    throw new Error(
      `OBL-06 violation for indicator "${definition.id}": reference_stddev (${reference_stddev}) must be > 0`,
    );
  }

  return {
    anchor_min,
    anchor_max,
    reference_mean,
    reference_stddev,
    sample_count: sortedAll.length,
  };
}

export function buildIndicatorSpec(
  definition: IndicatorDefinition,
  anchors: ComputedAnchors,
): IndicatorSpec {
  return {
    id: definition.id,
    domain: definition.domain,
    label: definition.label,
    unit: definition.unit,
    unit_scope: definition.unit_scope,
    polarity: definition.polarity,
    transform: definition.transform,
    reliability: definition.reliability,
    anchor_min: anchors.anchor_min,
    anchor_max: anchors.anchor_max,
    reference_mean: anchors.reference_mean,
    reference_stddev: anchors.reference_stddev,
    publisher: definition.publisher,
    license: definition.license,
    methodology_url: definition.methodology_url,
  };
}
