import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { WeightProfile } from "@biruni/schema";
import {
  MAX_COMPARE_COUNTRIES,
  parsePerspectiveFromUrl,
  serializePerspectiveToSearch,
} from "../src/lib/state/url-sync";

const INDICATOR_IDS = [
  "who_life_expectancy",
  "wdi_pm25_air_pollution",
  "wdi_gdp_pcap_ppp",
  "wdi_gini_index",
  "wdi_cpi_inflation",
  "owid_co2_per_capita",
  "wdi_renewable_energy_share",
  "rsf_press_freedom",
  "vdem_access_to_justice",
  "vdem_accountability",
] as const;

function makeWeights(overrides: Record<string, number> = {}): Record<string, number> {
  const base: Record<string, number> = {};
  for (const id of INDICATOR_IDS) base[id] = 1;
  return { ...base, ...overrides };
}

const PRESETS: WeightProfile[] = [
  {
    profile_id: "balanced",
    normalization: "AnchoredPercent",
    aggregation: "Arithmetic",
    min_coverage_ratio: 0.6,
    min_trust_tier: "AnchoredSnapshot",
    indicator_weights: makeWeights(),
  },
  {
    profile_id: "ecology",
    normalization: "AnchoredPercent",
    aggregation: "Arithmetic",
    min_coverage_ratio: 0.6,
    min_trust_tier: "AnchoredSnapshot",
    indicator_weights: makeWeights({
      owid_co2_per_capita: 3,
      wdi_renewable_energy_share: 3,
    }),
  },
];

describe("Frontend URL perspective & compare sync", () => {
  it("serializes pure default state to an empty query string", () => {
    const search = serializePerspectiveToSearch(
      "balanced",
      PRESETS[0]!,
      PRESETS,
      null,
      "en",
      [],
    );
    assert.equal(search, "");
  });

  it("roundtrips preset, ZScore mode, custom weights, focus, compare list, and language", () => {
    const rawSearch =
      "?preset=ecology&mode=zscore&w=who_life_expectancy:2.5,wdi_gini_index:0&focus=sgp&compare=deu,aut,sgp&lang=ar";
    const parsed = parsePerspectiveFromUrl(rawSearch, PRESETS, INDICATOR_IDS);

    assert.equal(parsed.basePresetId, "ecology");
    assert.equal(parsed.profile.normalization, "ZScore");
    assert.equal(parsed.profile.aggregation, "Arithmetic");
    assert.equal(parsed.hasCustomWeights, true);
    assert.equal(parsed.profile.indicator_weights.who_life_expectancy, 2.5);
    assert.equal(parsed.profile.indicator_weights.wdi_gini_index, 0);
    assert.equal(parsed.focusId, "SGP");
    assert.deepEqual(parsed.compareIds, ["DEU", "AUT", "SGP"]);

    const reserialized = serializePerspectiveToSearch(
      parsed.basePresetId,
      parsed.profile,
      PRESETS,
      parsed.focusId,
      "ar",
      parsed.compareIds,
    );
    const reparsed = parsePerspectiveFromUrl(reserialized, PRESETS, INDICATOR_IDS);
    assert.deepEqual(reparsed, parsed);
    assert.ok(reserialized.includes("lang=ar"));
    assert.ok(reserialized.includes("compare=DEU%2CAUT%2CSGP"));
  });

  it("enforces core rule by forcing Arithmetic when ZScore and Geometric are combined", () => {
    const parsed = parsePerspectiveFromUrl(
      "?mode=zscore&agg=geom",
      PRESETS,
      INDICATOR_IDS,
    );
    assert.equal(parsed.profile.normalization, "ZScore");
    assert.equal(parsed.profile.aggregation, "Arithmetic");
  });

  it("deduplicates, filters invalid ISO-3 codes, caps compare list to MAX_COMPARE_COUNTRIES, and clamps weights", () => {
    const parsed = parsePerspectiveFromUrl(
      "?compare=deu,xx,toolong,123,DEU,aut,sgp,fra&w=who_life_expectancy:99,wdi_gini_index:-4,unknown_ind:2",
      PRESETS,
      INDICATOR_IDS,
    );
    assert.equal(parsed.compareIds.length, MAX_COMPARE_COUNTRIES);
    assert.deepEqual(parsed.compareIds, ["DEU", "AUT", "SGP"]);
    assert.equal(parsed.profile.indicator_weights.who_life_expectancy, 5);
    assert.equal(parsed.profile.indicator_weights.wdi_gini_index, 0);
    assert.equal("unknown_ind" in parsed.profile.indicator_weights, false);
  });
});
