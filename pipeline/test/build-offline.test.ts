import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { ManifestSchema, WorldSnapshotSchema } from "@biruni/schema";
import { buildOffline } from "../src/build-offline.js";
import { sha256Hex } from "../src/fixtures-meta.js";
import { cleanNaturalEarthGeoJson, resolveNaturalEarthIso3 } from "../src/geojson.js";
import {
  computeIndicatorAnchors,
  INDICATOR_DEFINITIONS,
  INDICATOR_DEFINITIONS_BY_ID,
} from "../src/indicators.js";
import { buildCountryTable, isValidIso3Code } from "../src/iso3.js";
import {
  extractClaimsForIndicator,
  parseData360Indicator,
  parseOwidCo2Csv,
  parseWhoODataIndicator,
  parseWorldBankIndicator,
} from "../src/parsers.js";

function miniFixturesDir(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  // Compiled path: pipeline/dist/test/build-offline.test.js -> pipeline/test/fixtures
  return resolve(here, "..", "..", "test", "fixtures");
}

describe("ISO-3 normalization & country table", () => {
  it("filters World Bank regional aggregates and augments TWN + XKX", async () => {
    const rawWb = await readFile(join(miniFixturesDir(), "wb_countries.json"), "utf8");
    const table = buildCountryTable(rawWb);

    assert.equal(table.has("WLD"), false, "WLD aggregate must be filtered out");
    assert.equal(table.has("EUU"), false, "EUU aggregate must be filtered out");
    assert.equal(isValidIso3Code("-99"), false);
    assert.equal(isValidIso3Code("ATA"), false);
    assert.equal(isValidIso3Code("WLD"), false);

    assert.equal(table.has("DEU"), true);
    assert.equal(table.has("FRA"), true);
    assert.equal(table.has("NOR"), true);
    assert.equal(table.has("USA"), true);
    assert.equal(table.has("SLB"), true);
    assert.equal(table.has("TWN"), true, "TWN special entity must be augmented");
    assert.equal(table.has("XKX"), true, "XKX special entity must be augmented");
    assert.equal(table.get("FRA")?.region, "Europe & Central Asia", "Trailing whitespace must be trimmed");
  });
});

describe("Natural Earth -99 fix & GeoJSON cleaning", () => {
  it("resolves FRA, NOR via ISO_A3_EH, Kosovo via ADM0_A3=KOS, Taiwan via TWN, and drops unmapped -99", () => {
    assert.equal(
      resolveNaturalEarthIso3({ NAME: "France", ISO_A3: "-99", ISO_A3_EH: "FRA", ADM0_A3: "FRA" }),
      "FRA",
    );
    assert.equal(
      resolveNaturalEarthIso3({ NAME: "Norway", ISO_A3: "-99", ISO_A3_EH: "NOR", ADM0_A3: "NOR" }),
      "NOR",
    );
    assert.equal(
      resolveNaturalEarthIso3({ NAME: "Kosovo", ISO_A3: "-99", ISO_A3_EH: "-99", ADM0_A3: "KOS" }),
      "XKX",
    );
    assert.equal(
      resolveNaturalEarthIso3({ NAME: "Taiwan", ISO_A3: "TWN", ISO_A3_EH: "TWN", ADM0_A3: "TWN" }),
      "TWN",
    );
    assert.equal(
      resolveNaturalEarthIso3({ NAME: "Somaliland", ISO_A3: "-99", ISO_A3_EH: "-99", ADM0_A3: "SOL" }),
      null,
    );
    assert.equal(
      resolveNaturalEarthIso3({ NAME: "Antarctica", ISO_A3: "ATA", ISO_A3_EH: "ATA", ADM0_A3: "ATA" }),
      null,
    );
  });

  it("strips bloated properties, merges duplicate ISO-3 geometries, and produces unique sorted ISO-3 features", async () => {
    const rawWb = await readFile(join(miniFixturesDir(), "wb_countries.json"), "utf8");
    const countryTable = buildCountryTable(rawWb);
    const rawGeo = await readFile(
      join(miniFixturesDir(), "natural_earth_countries.geojson"),
      "utf8",
    );

    const report = cleanNaturalEarthGeoJson(rawGeo, countryTable);
    const ids = report.featureCollection.features.map((f) => f.id);

    assert.deepEqual(ids, ["DEU", "FRA", "NOR", "TWN", "USA", "XKX"]);
    assert.equal(new Set(ids).size, ids.length, "Zero duplicate feature IDs");
    assert.equal(ids.includes("-99"), false, "Never emit -99 feature ID");
    assert.deepEqual(report.merged_duplicate_ids, ["DEU"]);
    assert.deepEqual(report.dropped_unresolved, ["Antarctica", "Somaliland"]);

    const deu = report.featureCollection.features.find((f) => f.id === "DEU");
    assert.equal(deu?.geometry.type, "MultiPolygon", "Duplicate DEU Polygons must merge into MultiPolygon");

    const fra = report.featureCollection.features.find((f) => f.id === "FRA");
    assert.deepEqual(fra?.properties, {
      id: "FRA",
      name: "France",
      region: "Europe & Central Asia",
    });
  });
});

describe("Parsers, rolling window & anchor validation", () => {
  it("filters RSF RANK rows, WHO non-COUNTRY rows, OWID_ aggregates, and stale/null observations", async () => {
    const dir = miniFixturesDir();
    const rawWb = await readFile(join(dir, "wb_countries.json"), "utf8");
    const validIds = new Set(buildCountryTable(rawWb).keys());

    // RSF Data360: ignores RANK row (2025=1) and selects SCORE row (2024=91.89)
    const rsfText = await readFile(join(dir, "rsf_press_freedom.json"), "utf8");
    const rsfSeries = parseData360Indicator("rsf_press_freedom", rsfText, validIds);
    assert.equal(rsfSeries.get("NOR")?.get(2025), undefined, "RANK row must be ignored");
    assert.equal(rsfSeries.get("NOR")?.get(2024), 91.89);

    // WHO OData: excludes GLOBAL and REGION rows
    const whoText = await readFile(join(dir, "who_life_expectancy.json"), "utf8");
    const whoSeries = parseWhoODataIndicator("who_life_expectancy", whoText, validIds);
    assert.equal(whoSeries.has("GLOBAL"), false);
    assert.equal(whoSeries.has("EUR"), false);
    assert.equal(whoSeries.get("DEU")?.get(2023), 81.4);

    // OWID CSV: skips OWID_WRL and blank iso_code, keeps 0.0 raw value for SLB
    const owidText = await readFile(join(dir, "owid_co2_per_capita.csv"), "utf8");
    const owidSeries = parseOwidCo2Csv("owid_co2_per_capita", owidText, validIds);
    assert.equal(owidSeries.has("OWID_WRL"), false);
    assert.equal(owidSeries.get("SLB")?.get(2024), 0);
    assert.equal(owidSeries.get("TWN")?.get(2024), 11.6);

    // WDI GDP: rolling 6y window excludes SLB (only 2018 + null 2024), 10y history trims 2012 for DEU
    const gdpText = await readFile(join(dir, "wdi_gdp_pcap_ppp.json"), "utf8");
    const gdpSeries = parseWorldBankIndicator("wdi_gdp_pcap_ppp", gdpText, validIds);
    assert.equal(gdpSeries.has("WLD"), false);

    const claims = extractClaimsForIndicator({
      indicatorId: "wdi_gdp_pcap_ppp",
      seriesByEntity: gdpSeries,
      referenceYear: 2026,
      proofSource: {
        source_url: "https://example.org/wdi_gdp",
        fetched_at_utc: "2026-12-06T12:00:00.000Z",
        payload_sha256: "a".repeat(64),
      },
    });

    assert.equal(claims.has("SLB"), false, "Stale (2018) + null observation must omit claim completely");
    const deuClaim = claims.get("DEU");
    assert.ok(deuClaim);
    assert.equal(deuClaim.claim_id, "DEU:wdi_gdp_pcap_ppp:2025");
    assert.equal(deuClaim.observed_year, 2025);
    assert.equal(deuClaim.value, 72600);
    assert.deepEqual(
      deuClaim.history.map((h) => h.year),
      [2018, 2022, 2025],
      "10-year history must be sorted ascending and exclude 2012 (>10y before 2025)",
    );
  });

  it("enforces OBL-06 anchor invariants including Log10 positive anchor_min guard", () => {
    assert.equal(INDICATOR_DEFINITIONS.length, 10);

    const co2Def = INDICATOR_DEFINITIONS_BY_ID.get("owid_co2_per_capita");
    assert.ok(co2Def);
    // Even if raw claims include 0.0, Log10 anchor_min must be strictly > 0.
    const co2Anchors = computeIndicatorAnchors(co2Def, [0.0, 4.2, 7.1, 14.2]);
    assert.ok(co2Anchors.anchor_min > 0, "Log10 anchor_min must be > 0");
    assert.ok(co2Anchors.anchor_max > co2Anchors.anchor_min);
    assert.ok(co2Anchors.reference_stddev > 0);

    // Constant values -> anchor_max === anchor_min -> must fail loudly
    assert.throws(
      () => computeIndicatorAnchors(co2Def, [5.0, 5.0, 5.0]),
      /OBL-06 violation/i,
    );
  });
});

describe("buildOffline end-to-end determinism & schema validation", () => {
  it("produces byte-identical world_data.json, countries.geojson, and manifest.json across two runs", async () => {
    const outDir1 = await mkdtemp(join(tmpdir(), "biruni-offline-run1-"));
    const outDir2 = await mkdtemp(join(tmpdir(), "biruni-offline-run2-"));
    const fixedCommit = "1234567890abcdef1234567890abcdef12345678";

    try {
      const res1 = await buildOffline({
        fixturesDir: miniFixturesDir(),
        outputDir: outDir1,
        pipelineCommitSha: fixedCommit,
        logger: () => {},
      });
      const res2 = await buildOffline({
        fixturesDir: miniFixturesDir(),
        outputDir: outDir2,
        pipelineCommitSha: fixedCommit,
        logger: () => {},
      });

      const [wd1, wd2, geo1, geo2, mf1, mf2] = await Promise.all([
        readFile(res1.outputPaths.worldData),
        readFile(res2.outputPaths.worldData),
        readFile(res1.outputPaths.countriesGeojson),
        readFile(res2.outputPaths.countriesGeojson),
        readFile(res1.outputPaths.manifest),
        readFile(res2.outputPaths.manifest),
      ]);

      assert.ok(wd1.equals(wd2), "world_data.json must be byte-identical across runs");
      assert.ok(geo1.equals(geo2), "countries.geojson must be byte-identical across runs");
      assert.ok(mf1.equals(mf2), "manifest.json must be byte-identical across runs");

      // Re-validate parsed JSON files with @biruni/schema
      const parsedSnapshot = WorldSnapshotSchema.parse(JSON.parse(wd1.toString("utf8")));
      const parsedManifest = ManifestSchema.parse(JSON.parse(mf1.toString("utf8")));

      // Verify manifest hashes & byte sizes match exact written bytes
      assert.equal(parsedManifest.artifacts.world_data.sha256, sha256Hex(wd1));
      assert.equal(parsedManifest.artifacts.world_data.byte_size, wd1.byteLength);
      assert.equal(parsedManifest.artifacts.world_data.entity_count, parsedSnapshot.entities.length);
      assert.equal(parsedManifest.artifacts.countries_geojson.sha256, sha256Hex(geo1));
      assert.equal(parsedManifest.upstream_sources.length, 13);
      assert.equal(parsedManifest.pipeline_commit_sha, fixedCommit);

      // Verify canonical entity sorting & critical edge cases in output snapshot
      const entityIds = parsedSnapshot.entities.map((e) => e.id);
      assert.deepEqual(entityIds, ["DEU", "FRA", "NOR", "SLB", "TWN", "USA", "XKX"]);
      assert.equal(entityIds.includes("WLD"), false);
      assert.equal(entityIds.includes("EUU"), false);

      // SLB has zero imputation: GDP claim omitted, CO2 raw 0.0 kept, Log10 anchor_min > 0
      const slb = parsedSnapshot.entities.find((e) => e.id === "SLB");
      assert.ok(slb);
      assert.equal(
        slb.claims.some((c) => c.indicator_id === "wdi_gdp_pcap_ppp"),
        false,
        "SLB stale/null GDP claim must be omitted",
      );
      const slbCo2 = slb.claims.find((c) => c.indicator_id === "owid_co2_per_capita");
      assert.equal(slbCo2?.value, 0);

      // NOR press freedom must be 91.89 (SCORE, 2024), NOT 1 (RANK, 2025)
      const nor = parsedSnapshot.entities.find((e) => e.id === "NOR");
      const norRsf = nor?.claims.find((c) => c.indicator_id === "rsf_press_freedom");
      assert.equal(norRsf?.value, 91.89);
      assert.equal(norRsf?.observed_year, 2024);

      // TWN & XKX both present with valid AnchoredSnapshot proofs
      const twn = parsedSnapshot.entities.find((e) => e.id === "TWN");
      const xkx = parsedSnapshot.entities.find((e) => e.id === "XKX");
      assert.ok(twn && twn.claims.length >= 4);
      assert.ok(xkx && xkx.claims.length >= 6);
      assert.equal(twn.claims[0]?.proofs[0]?.tier, "AnchoredSnapshot");
      assert.equal(twn.claims[0]?.proofs[0]?.payload.type, "SourceUrlHash");
    } finally {
      await rm(outDir1, { recursive: true, force: true });
      await rm(outDir2, { recursive: true, force: true });
    }
  });
});
