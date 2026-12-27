import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { WeightProfile } from "@biruni/schema";
import {
  buildEmbedIframeSnippet,
  buildEmbedUrl,
  buildOpenInBiruniUrl,
  clampEmbedHeight,
  MAX_COMPARE_COUNTRIES,
  parsePerspectiveFromUrl,
  serializePerspectiveToSearch,
} from "../src/lib/state/url-sync";
import { buildLegendGradient, stopsForMode } from "../src/lib/map/palette";
import {
  hasPendingServiceWorkerUpdate,
  shouldReloadOnControllerChange,
} from "../src/lib/pwa/sw-updates";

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

  it("parses and preserves ?embed=1 alongside solo weights, focus, mode, and locale", () => {
    const soloWeights = INDICATOR_IDS.map((id) =>
      `${id}:${id === "rsf_press_freedom" ? 1 : 0}`,
    ).join(",");
    const rawSearch = `?preset=balanced&mode=zscore&w=${soloWeights}&focus=DEU&lang=ar&embed=1`;
    const parsed = parsePerspectiveFromUrl(rawSearch, PRESETS, INDICATOR_IDS);

    assert.equal(parsed.embed, true);
    assert.equal(parsed.focusId, "DEU");
    assert.equal(parsed.profile.normalization, "ZScore");
    assert.equal(parsed.profile.indicator_weights.rsf_press_freedom, 1);
    assert.equal(parsed.profile.indicator_weights.who_life_expectancy, 0);

    const reserialized = serializePerspectiveToSearch(
      parsed.basePresetId,
      parsed.profile,
      PRESETS,
      parsed.focusId,
      "ar",
      [],
      true,
    );
    assert.ok(reserialized.includes("embed=1"));
    assert.ok(reserialized.includes("lang=ar"));
    assert.ok(reserialized.includes("focus=DEU"));
    assert.ok(reserialized.includes("mode=zscore"));

    const embedUrl = buildEmbedUrl("https://biruni.example/atlas/", reserialized);
    assert.ok(embedUrl.startsWith("https://biruni.example/atlas/?"));
    assert.ok(embedUrl.includes("embed=1"));
    assert.ok(embedUrl.includes("lang=ar"));

    const fullUrl = buildOpenInBiruniUrl("https://biruni.example/atlas/?old=1#hash", reserialized);
    assert.equal(fullUrl.includes("embed="), false);
    assert.ok(fullUrl.includes("focus=DEU"));
    assert.ok(fullUrl.includes("lang=ar"));

    const iframe = buildEmbedIframeSnippet(embedUrl, {
      height: 640,
      title: 'Biruni "Press" & <Atlas>',
    });
    assert.ok(iframe.startsWith("<iframe "));
    assert.ok(iframe.includes('height="640"'));
    assert.ok(iframe.includes("Biruni &quot;Press&quot; &amp; &lt;Atlas&gt;"));
    assert.ok(iframe.includes('referrerpolicy="no-referrer"'));
    assert.equal(clampEmbedHeight(100), 320);
    assert.equal(clampEmbedHeight(9999), 1200);
  });

  it("roundtrips ?year= for Historical Map Time-Machine and rejects malformed years", () => {
    const parsed = parsePerspectiveFromUrl(
      "?preset=ecology&year=2019&focus=DEU&lang=de",
      PRESETS,
      INDICATOR_IDS,
    );
    assert.equal(parsed.year, 2019);

    const reserialized = serializePerspectiveToSearch(
      parsed.basePresetId,
      parsed.profile,
      PRESETS,
      parsed.focusId,
      "de",
      [],
      false,
      parsed.year,
    );
    assert.ok(reserialized.includes("year=2019"));
    assert.equal(parsePerspectiveFromUrl(reserialized, PRESETS, INDICATOR_IDS).year, 2019);

    // Embed URL & Open-in-Biruni URL both preserve ?year=
    const embedUrl = buildEmbedUrl("https://biruni.example/", reserialized);
    assert.ok(embedUrl.includes("year=2019"));
    assert.ok(embedUrl.includes("embed=1"));
    const openUrl = buildOpenInBiruniUrl("https://biruni.example/", new URL(embedUrl).search);
    assert.ok(openUrl.includes("year=2019"));
    assert.equal(openUrl.includes("embed="), false);

    // Malformed / out-of-range year parameters are safely ignored
    assert.equal(parsePerspectiveFromUrl("?year=abc", PRESETS, INDICATOR_IDS).year, null);
    assert.equal(parsePerspectiveFromUrl("?year=999", PRESETS, INDICATOR_IDS).year, null);
    assert.equal(parsePerspectiveFromUrl("?year=2500", PRESETS, INDICATOR_IDS).year, null);
  });

  it("roundtrips ?delta=YYYY-YYYY for Delta Map Mode and rejects invalid ranges", () => {
    const parsed = parsePerspectiveFromUrl(
      "?preset=ecology&delta=2019-2024&focus=DEU&lang=ar",
      PRESETS,
      INDICATOR_IDS,
    );
    assert.deepEqual(parsed.deltaRange, { from: 2019, to: 2024 });
    assert.equal(parsed.year, null);

    const reserialized = serializePerspectiveToSearch(
      parsed.basePresetId,
      parsed.profile,
      PRESETS,
      parsed.focusId,
      "ar",
      [],
      false,
      null,
      parsed.deltaRange,
    );
    assert.ok(reserialized.includes("delta=2019-2024"));
    assert.deepEqual(
      parsePerspectiveFromUrl(reserialized, PRESETS, INDICATOR_IDS).deltaRange,
      { from: 2019, to: 2024 },
    );

    // Invalid delta ranges (from >= to or malformed) are ignored
    assert.equal(parsePerspectiveFromUrl("?delta=2024-2019", PRESETS, INDICATOR_IDS).deltaRange, null);
    assert.equal(parsePerspectiveFromUrl("?delta=2022-2022", PRESETS, INDICATOR_IDS).deltaRange, null);
    assert.equal(parsePerspectiveFromUrl("?delta=abc", PRESETS, INDICATOR_IDS).deltaRange, null);
  });

  it("roundtrips ?palette=cb, produces Cividis/Blue-Gold gradients, and detects waiting SW updates", () => {
    const parsed = parsePerspectiveFromUrl(
      "?preset=balanced&palette=cb&delta=2019-2024&lang=de",
      PRESETS,
      INDICATOR_IDS,
    );
    assert.equal(parsed.palette, "cb");

    const reserialized = serializePerspectiveToSearch(
      parsed.basePresetId,
      parsed.profile,
      PRESETS,
      parsed.focusId,
      "de",
      [],
      false,
      null,
      parsed.deltaRange,
      parsed.palette,
    );
    assert.ok(reserialized.includes("palette=cb"));
    assert.equal(parsePerspectiveFromUrl(reserialized, PRESETS, INDICATOR_IDS).palette, "cb");

    // Default palette omits ?palette=
    const defaultSearch = serializePerspectiveToSearch(
      "balanced",
      PRESETS[0]!,
      PRESETS,
      null,
      "en",
      [],
      false,
      null,
      null,
      "default",
    );
    assert.equal(defaultSearch, "");

    // Colorblind palette stops & gradients differ cleanly from default Observatory stops
    assert.notDeepEqual(
      stopsForMode("AnchoredPercent", "cb"),
      stopsForMode("AnchoredPercent", "default"),
    );
    assert.ok(buildLegendGradient("AnchoredPercent", "cb").includes("#00204d"));
    assert.ok(buildLegendGradient("AnchoredPercent", "cb").includes("#fde737"));
    assert.ok(buildLegendGradient("DeltaAnchored", "cb").includes("#1d5fa7"));

    // SW update banner detection only triggers when both a waiting worker and existing controller exist
    const fakeWorker = { state: "installed", postMessage: () => {} };
    assert.equal(hasPendingServiceWorkerUpdate({ waiting: fakeWorker }, true), true);
    assert.equal(hasPendingServiceWorkerUpdate({ waiting: fakeWorker }, false), false);
    assert.equal(hasPendingServiceWorkerUpdate({ waiting: null }, true), false);

    // First-visit controller attachment via clients.claim() must NOT trigger an unsolicited reload
    assert.equal(shouldReloadOnControllerChange(false, false), false);
    assert.equal(shouldReloadOnControllerChange(true, false), true);
    assert.equal(shouldReloadOnControllerChange(true, true), false);
  });
});
