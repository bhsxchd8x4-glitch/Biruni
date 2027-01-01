import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { Sha256HexSchema } from "@biruni/schema";
import {
  FIXTURES_META_SCHEMA_VERSION,
  FixturesMetaSchema,
  sha256Hex,
  sortFixtureMetaEntries,
  validateRawPayload,
  verifyFixturesDirectory,
  verifyFixturesMeta,
  type FixtureMetaEntry,
} from "../src/fixtures-meta.js";
import {
  fetchAllFixtures,
  fetchSourcePayload,
  type FetchFn,
} from "../src/fetch-fixtures.js";
import { SOURCES, SOURCES_BY_ID, type UpstreamSource } from "../src/sources.js";

const enc = (text: string): Uint8Array => new TextEncoder().encode(text);

describe("SOURCES registry", () => {
  it("contains all 20 approved v2 sources with 17 indicators across 4 domains", () => {
    assert.equal(SOURCES.length, 20);
    assert.equal(SOURCES_BY_ID.size, 20);

    const ids = new Set(SOURCES.map((s) => s.id));
    const filenames = new Set(SOURCES.map((s) => s.filename));
    assert.equal(ids.size, 20, "Source IDs must be unique");
    assert.equal(filenames.size, 20, "Fixture filenames must be unique");

    const indicatorSources = SOURCES.filter((s) => s.indicator_id !== null);
    assert.equal(indicatorSources.length, 17);

    const expectedIndicatorIds = [
      "owid_co2_per_capita",
      "rsf_press_freedom",
      "vdem_access_to_justice",
      "vdem_accountability",
      "vdem_political_corruption",
      "wdi_basic_water",
      "wdi_cpi_inflation",
      "wdi_forest_area",
      "wdi_gdp_pcap_ppp",
      "wdi_gini_index",
      "wdi_internet_users",
      "wdi_pm25_air_pollution",
      "wdi_protected_areas",
      "wdi_renewable_energy_share",
      "wdi_under5_mortality",
      "wdi_unemployment_ilo",
      "who_life_expectancy",
    ];
    const actualIndicatorIds = indicatorSources
      .map((s) => s.indicator_id as string)
      .sort();
    assert.deepEqual(actualIndicatorIds, expectedIndicatorIds);

    const nonIndicatorIds = SOURCES.filter((s) => s.indicator_id === null)
      .map((s) => s.id)
      .sort();
    assert.deepEqual(nonIndicatorIds, [
      "natural_earth_countries",
      "wb_countries",
      "who_countries",
    ]);

    const domainCounts = new Map<string, number>();
    for (const source of indicatorSources) {
      assert.ok(source.domain, `Indicator "${source.id}" must have a domain`);
      domainCounts.set(
        source.domain,
        (domainCounts.get(source.domain) ?? 0) + 1,
      );
    }
    assert.deepEqual(Object.fromEntries(domainCounts), {
      QualityOfLife: 5,
      Economy: 4,
      Ecology: 4,
      RuleOfLawAndMedia: 4,
    });

    for (const source of SOURCES) {
      assert.doesNotThrow(() => new URL(source.url));
      assert.doesNotThrow(() => new URL(source.methodology_url));
      assert.ok(source.publisher.length > 0);
      assert.ok(source.license.length > 0);
      assert.ok(source.attribution.length > 0);
    }
  });
});

describe("sha256Hex", () => {
  it("computes standard lowercase 64-char SHA-256 digests", () => {
    const emptyHash = sha256Hex(new Uint8Array(0));
    assert.equal(
      emptyHash,
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
    assert.ok(Sha256HexSchema.safeParse(emptyHash).success);

    const abcHash = sha256Hex(enc("abc"));
    assert.equal(
      abcHash,
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
    assert.ok(Sha256HexSchema.safeParse(abcHash).success);
  });
});

describe("validateRawPayload", () => {
  it("accepts valid World Bank v2, Data360, WHO OData, CSV, and GeoJSON payloads", () => {
    const wb = validateRawPayload(
      { id: "wb_test", format: "json", fetch_strategy: "worldbank_v2" },
      enc(JSON.stringify([{ page: 1, pages: 1, total: 2 }, [{ id: "DEU" }, { id: "FRA" }]])),
    );
    assert.equal(wb.record_count, 2);

    const d360 = validateRawPayload(
      { id: "d360_test", format: "json", fetch_strategy: "data360_paginated" },
      enc(JSON.stringify({ count: 2, value: [{ REF_AREA: "DEU" }, { REF_AREA: "NOR" }] })),
    );
    assert.equal(d360.record_count, 2);

    const who = validateRawPayload(
      { id: "who_test", format: "json", fetch_strategy: "who_odata" },
      enc(JSON.stringify({ value: [{ SpatialDim: "DEU", NumericValue: 81.2 }] })),
    );
    assert.equal(who.record_count, 1);

    const csv = validateRawPayload(
      {
        id: "csv_test",
        format: "csv",
        required_csv_columns: ["country", "year", "co2_per_capita"],
      },
      enc("country,year,iso_code,co2_per_capita\nGermany,2023,DEU,7.1\nFrance,2023,FRA,4.3\n"),
    );
    assert.equal(csv.record_count, 2);

    const geo = validateRawPayload(
      { id: "geo_test", format: "geojson" },
      enc(
        JSON.stringify({
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              properties: { ISO_A3: "DEU" },
              geometry: { type: "Polygon", coordinates: [] },
            },
          ],
        }),
      ),
    );
    assert.equal(geo.record_count, 1);
  });

  it("rejects empty, HTML, malformed JSON, missing CSV columns, and invalid GeoJSON", () => {
    assert.throws(
      () => validateRawPayload({ id: "empty", format: "json" }, new Uint8Array(0)),
      /empty payload/i,
    );

    assert.throws(
      () =>
        validateRawPayload(
          { id: "html_err", format: "json" },
          enc("<!DOCTYPE html><html><body>502 Bad Gateway</body></html>"),
        ),
      /HTML\/XML/i,
    );

    assert.throws(
      () =>
        validateRawPayload(
          { id: "html_csv", format: "csv" },
          enc("<html><head><title>404</title></head></html>"),
        ),
      /HTML\/XML/i,
    );

    assert.throws(
      () => validateRawPayload({ id: "bad_json", format: "json" }, enc("{broken")),
      /not valid JSON/i,
    );

    assert.throws(
      () =>
        validateRawPayload(
          { id: "wb_err", format: "json", fetch_strategy: "worldbank_v2" },
          enc(JSON.stringify([{ message: [{ id: "120", value: "Invalid value" }] }])),
        ),
      /World Bank API error/i,
    );

    assert.throws(
      () =>
        validateRawPayload(
          { id: "d360_mismatch", format: "json", fetch_strategy: "data360_paginated" },
          enc(JSON.stringify({ count: 5, value: [{ REF_AREA: "DEU" }] })),
        ),
      /count mismatch/i,
    );

    assert.throws(
      () =>
        validateRawPayload(
          {
            id: "csv_missing_col",
            format: "csv",
            required_csv_columns: ["country", "year", "co2_per_capita"],
          },
          enc("country,year,other\nGermany,2023,1.0\n"),
        ),
      /missing required column "co2_per_capita"/i,
    );

    assert.throws(
      () =>
        validateRawPayload(
          { id: "csv_header_only", format: "csv" },
          enc("country,year,co2_per_capita\n"),
        ),
      /at least one data row/i,
    );

    assert.throws(
      () =>
        validateRawPayload(
          { id: "geo_bad", format: "geojson" },
          enc(JSON.stringify({ type: "Point", coordinates: [0, 0] })),
        ),
      /FeatureCollection/i,
    );
  });
});

describe("FixturesMetaSchema and verifyFixturesMeta", () => {
  const sampleEntry = (overrides?: Partial<FixtureMetaEntry>): FixtureMetaEntry => ({
    id: "alpha_source",
    indicator_id: null,
    filename: "alpha_source.json",
    url: "https://example.org/alpha.json",
    fetched_at_utc: "2026-12-06T16:00:00.000Z",
    sha256: "a".repeat(64),
    byte_size: 128,
    format: "json",
    publisher: "Example Publisher",
    license: "CC-BY 4.0",
    methodology_url: "https://example.org/methodology",
    record_count: 10,
    ...overrides,
  });

  it("accepts canonically sorted metadata and rejects invalid hashes, zero counts, or unsorted entries", () => {
    const valid = verifyFixturesMeta(
      {
        schema_version: FIXTURES_META_SCHEMA_VERSION,
        fetched_at_utc: "2026-12-06T16:00:00.000Z",
        entries: sortFixtureMetaEntries([
          sampleEntry({ id: "beta_source", filename: "beta.json" }),
          sampleEntry({ id: "alpha_source", filename: "alpha.json" }),
        ]),
      },
      { expectedSourceIds: ["alpha_source", "beta_source"] },
    );
    assert.equal(valid.entries[0]?.id, "alpha_source");
    assert.equal(valid.entries[1]?.id, "beta_source");

    // Rejects unsorted entries
    assert.equal(
      FixturesMetaSchema.safeParse({
        schema_version: FIXTURES_META_SCHEMA_VERSION,
        fetched_at_utc: "2026-12-06T16:00:00.000Z",
        entries: [
          sampleEntry({ id: "zeta", filename: "zeta.json" }),
          sampleEntry({ id: "alpha", filename: "alpha.json" }),
        ],
      }).success,
      false,
    );

    // Rejects uppercase or short SHA-256
    assert.equal(
      FixturesMetaSchema.safeParse({
        schema_version: FIXTURES_META_SCHEMA_VERSION,
        fetched_at_utc: "2026-12-06T16:00:00.000Z",
        entries: [sampleEntry({ sha256: "A".repeat(64) })],
      }).success,
      false,
    );

    // Rejects byte_size <= 0
    assert.equal(
      FixturesMetaSchema.safeParse({
        schema_version: FIXTURES_META_SCHEMA_VERSION,
        fetched_at_utc: "2026-12-06T16:00:00.000Z",
        entries: [sampleEntry({ byte_size: 0 })],
      }).success,
      false,
    );

    // Rejects missing expected source
    assert.throws(
      () =>
        verifyFixturesMeta(
          {
            schema_version: FIXTURES_META_SCHEMA_VERSION,
            fetched_at_utc: "2026-12-06T16:00:00.000Z",
            entries: [sampleEntry()],
          },
          { expectedSourceIds: ["alpha_source", "missing_source"] },
        ),
      /missing required sources: missing_source/i,
    );
  });
});

describe("Offline pagination and directory verification (mock fetch)", () => {
  it("paginates Data360 skip offsets deterministically into a single canonical JSON fixture", async () => {
    const requestedUrls: string[] = [];
    const mockFetch: FetchFn = async (url) => {
      requestedUrls.push(url);
      const parsed = new URL(url);
      const skip = Number(parsed.searchParams.get("skip") ?? "0");
      if (skip === 0) {
        return new Response(
          JSON.stringify({
            count: 3,
            value: [
              { REF_AREA: "DEU", TIME_PERIOD: "2024", OBS_VALUE: "83.8" },
              { REF_AREA: "NOR", TIME_PERIOD: "2024", OBS_VALUE: "91.9" },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (skip === 2) {
        return new Response(
          JSON.stringify({
            count: 3,
            value: [{ REF_AREA: "JPN", TIME_PERIOD: "2024", OBS_VALUE: "62.1" }],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response("unexpected skip", { status: 400 });
    };

    const rsfSource = SOURCES_BY_ID.get("rsf_press_freedom");
    assert.ok(rsfSource);

    const res = await fetchSourcePayload(rsfSource, { fetchImpl: mockFetch });
    assert.equal(res.pages_fetched, 2);
    assert.equal(res.record_count, 3);
    assert.equal(requestedUrls.length, 2);
    assert.match(requestedUrls[1] ?? "", /skip=2/);

    const payload = JSON.parse(new TextDecoder().decode(res.bytes)) as {
      count: number;
      value: unknown[];
    };
    assert.equal(payload.count, 3);
    assert.equal(payload.value.length, 3);
  });

  it("writes fixtures + fixtures-meta.json and detects SHA-256 tampering offline", async () => {
    const tempDir = await mkdtemp(join(tmpdir(), "biruni-pipeline-test-"));
    try {
      const miniSources: readonly UpstreamSource[] = [
        {
          id: "mock_csv",
          indicator_id: "owid_co2_per_capita",
          domain: "Ecology",
          filename: "mock.csv",
          url: "https://mock.local/co2.csv",
          format: "csv",
          fetch_strategy: "single",
          publisher: "Mock Publisher",
          attribution: "Mock Attribution",
          license: "CC-BY 4.0",
          methodology_url: "https://mock.local/method",
          required_csv_columns: ["country", "year", "co2_per_capita"],
        },
        {
          id: "mock_wb",
          indicator_id: null,
          domain: null,
          filename: "mock_wb.json",
          url: "https://mock.local/wb.json",
          format: "json",
          fetch_strategy: "worldbank_v2",
          publisher: "Mock WB",
          attribution: "Mock WB",
          license: "CC-BY 4.0",
          methodology_url: "https://mock.local/wb-method",
        },
      ];

      const mockFetch: FetchFn = async (url) => {
        if (url === "https://mock.local/co2.csv") {
          return new Response(
            "country,year,co2_per_capita\nGermany,2023,7.1\n",
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify([
            { page: 1, pages: 1, per_page: "1", total: 1 },
            [{ id: "DEU", name: "Germany" }],
          ]),
          { status: 200 },
        );
      };

      const meta = await fetchAllFixtures({
        sources: miniSources,
        fixturesDir: tempDir,
        fetchImpl: mockFetch,
        now: () => new Date("2026-12-06T16:30:00.000Z"),
        logger: () => {},
      });

      assert.equal(meta.entries.length, 2);
      assert.equal(meta.entries[0]?.id, "mock_csv");
      assert.equal(meta.entries[1]?.id, "mock_wb");

      const verified = await verifyFixturesDirectory(tempDir, miniSources);
      assert.equal(verified.entries.length, 2);

      // Tamper with one byte of mock.csv -> verifyFixturesDirectory must fail loudly
      await writeFile(
        join(tempDir, "mock.csv"),
        "country,year,co2_per_capita\nGermany,2023,7.2\n",
        "utf8",
      );
      await assert.rejects(
        () => verifyFixturesDirectory(tempDir, miniSources),
        /SHA-256 mismatch/i,
      );
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  it("retries once on transient HTTP 503 and supports skipExisting reuse offline", async () => {
    const tempDir = await mkdtemp(join(tmpdir(), "biruni-pipeline-retry-"));
    try {
      const oneSource: readonly UpstreamSource[] = [
        {
          id: "mock_retry",
          indicator_id: null,
          domain: null,
          filename: "mock_retry.json",
          url: "https://mock.local/retry.json",
          format: "json",
          fetch_strategy: "who_odata",
          publisher: "Mock WHO",
          attribution: "Mock WHO",
          license: "WHO Open Public Data",
          methodology_url: "https://mock.local/method",
        },
      ];

      let attempts = 0;
      const flakyFetch: FetchFn = async () => {
        attempts += 1;
        if (attempts === 1) {
          return new Response("Service Unavailable", { status: 503 });
        }
        return new Response(
          JSON.stringify({ value: [{ SpatialDim: "DEU", NumericValue: 81.2 }] }),
          { status: 200 },
        );
      };

      const firstMeta = await fetchAllFixtures({
        sources: oneSource,
        fixturesDir: tempDir,
        fetchImpl: flakyFetch,
        maxAttempts: 2,
        retryDelayMs: 1,
        logger: () => {},
      });
      assert.equal(attempts, 2);
      assert.equal(firstMeta.entries[0]?.record_count, 1);

      let resumedFetches = 0;
      const neverFetch: FetchFn = async () => {
        resumedFetches += 1;
        throw new Error("Should not call network when skipExisting reuses valid fixture");
      };

      const resumedMeta = await fetchAllFixtures({
        sources: oneSource,
        fixturesDir: tempDir,
        fetchImpl: neverFetch,
        skipExisting: true,
        logger: () => {},
      });
      assert.equal(resumedFetches, 0);
      assert.equal(resumedMeta.entries[0]?.sha256, firstMeta.entries[0]?.sha256);
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });
});
