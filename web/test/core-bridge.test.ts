import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { createCoreBridge } from "../src/lib/core/bridge";

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DATA_DIR = path.join(REPO_ROOT, "data");

describe("MoonBit Core ESM Bridge integration", () => {
  // Load canonical snapshot once per suite (mirroring browser runtime lifecycle)
  const bridge = createCoreBridge();
  const snapshotText = readFileSync(path.join(DATA_DIR, "world_data.json"), "utf8");
  const manifestText = readFileSync(path.join(DATA_DIR, "manifest.json"), "utf8");
  const loadRes = bridge.load_snapshot(snapshotText, manifestText);

  it("loads canonical world_data.json + manifest.json and computes map scores & small-state details (AUT, SGP)", () => {
    assert.equal(loadRes.ok, true);
    if (!loadRes.ok) return;

    assert.equal(loadRes.value.entity_count, 218);
    assert.equal(loadRes.value.indicator_count, 17);

    const presets = bridge.get_presets();
    assert.equal(presets.length, 4);
    const balanced = presets.find((p) => p.profile_id === "balanced");
    assert.ok(balanced);

    const profileJson = JSON.stringify(balanced);
    const mapScores = bridge.compute_map_scores(profileJson);
    assert.equal(mapScores.length, 218);

    const computedCount = mapScores.filter((o) => o.type === "Computed").length;
    assert.ok(computedCount >= 180, `Expected >= 180 computed entities, got ${computedCount}`);

    // Verify full Glass-Box breakdown for both mapped (AUT) and unmapped small-state (SGP)
    for (const iso3 of ["AUT", "SGP"]) {
      const detail = bridge.compute_entity_detail(iso3, profileJson);
      assert.equal(detail.type, "Computed");
      if (detail.type === "Computed") {
        assert.equal(detail.score.entity_id, iso3);
        assert.ok(detail.score.overall_score >= 0 && detail.score.overall_score <= 100);
        assert.equal(detail.score.breakdowns.length, 17);
      }
    }

    // Verify solo-indicator isolation (only 1 weight = 1.0, others = 0.0)
    const soloWeights: Record<string, number> = {};
    for (const key of Object.keys(balanced.indicator_weights)) {
      soloWeights[key] = key === "owid_co2_per_capita" ? 1.0 : 0.0;
    }
    const soloProfileJson = JSON.stringify({
      ...balanced,
      profile_id: "balanced_custom",
      indicator_weights: soloWeights,
    });
    const soloDeu = bridge.compute_entity_detail("DEU", soloProfileJson);
    assert.equal(soloDeu.type, "Computed");
    if (soloDeu.type === "Computed") {
      assert.equal(soloDeu.score.coverage_ratio, 1);
      const co2Breakdown = soloDeu.score.breakdowns.find(
        (b) => b.indicator_id === "owid_co2_per_capita",
      );
      assert.ok(co2Breakdown && co2Breakdown.normalized_score !== null);
      assert.ok(
        Math.abs(soloDeu.score.overall_score - co2Breakdown.normalized_score) < 1e-6,
      );
    }
  });

  it("evaluates Historical Map Time-Machine deterministically with < 16 ms warm recomputation", () => {
    assert.equal(loadRes.ok, true);
    if (!loadRes.ok) return;

    const refYear = loadRes.value.reference_year;
    const years = bridge.get_available_years();
    assert.ok(years.length >= 9, `Expected >= 9 historical years, got ${years.length}`);
    for (let i = 0; i < years.length; i++) {
      const y = years[i]!;
      assert.ok(
        y >= refYear - 10 && y <= refYear,
        `Year ${y} outside rolling 10y window [${refYear - 10}, ${refYear}]`,
      );
      if (i > 0) {
        assert.ok(y > years[i - 1]!, "Available years must be strictly ascending");
      }
    }
    for (const requiredYear of [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025]) {
      assert.ok(years.includes(requiredYear), `Missing expected year ${requiredYear}`);
    }

    const balanced = bridge.get_presets().find((p) => p.profile_id === "balanced")!;
    const profileJson = JSON.stringify(balanced);

    // Warm up per-year indexes + verify coverage and anti-future-leakage across the window
    const deuScoresByYear = new Map<number, number>();
    for (const year of years) {
      const outcomes = bridge.compute_map_scores_for_year(profileJson, year);
      assert.equal(outcomes.length, 218);
      const computed = outcomes.filter((o) => o.type === "Computed").length;
      assert.ok(computed >= 180, `Expected >= 180 computed entities in ${year}, got ${computed}`);

      const deuDetail = bridge.compute_entity_detail_for_year("DEU", profileJson, year);
      assert.equal(deuDetail.type, "Computed");
      if (deuDetail.type === "Computed") {
        for (const bd of deuDetail.score.breakdowns) {
          if (bd.observed_year !== null) {
            assert.ok(
              bd.observed_year <= year,
              `Future leak detected for DEU ${bd.indicator_id} in ${year}: observed_year=${bd.observed_year}`,
            );
          }
        }
        deuScoresByYear.set(year, deuDetail.score.overall_score);
      }
    }

    // Scores must genuinely evolve across the decade
    assert.notEqual(deuScoresByYear.get(years[0]!), deuScoresByYear.get(years[years.length - 1]!));

    // Measure warm recomputation latency across all 10 years (must stay strictly < 16 ms avg/max)
    const timings: number[] = [];
    for (const year of years) {
      const t0 = performance.now();
      const outcomes = bridge.compute_map_scores_for_year(profileJson, year);
      const elapsed = performance.now() - t0;
      assert.equal(outcomes.length, 218);
      timings.push(elapsed);
    }
    const maxMs = Math.max(...timings);
    const avgMs = timings.reduce((a, b) => a + b, 0) / timings.length;
    console.log(
      `[Time-Machine benchmark] 2016-2025 warm compute_map_scores_for_year: avg=${avgMs.toFixed(2)}ms, max=${maxMs.toFixed(2)}ms`,
    );
    assert.ok(avgMs < 16, `Expected avg Time-Machine recompute < 16 ms, got ${avgMs.toFixed(2)} ms`);
    assert.ok(maxMs < 16, `Expected max Time-Machine recompute < 16 ms, got ${maxMs.toFixed(2)} ms`);
  });

  it("computes deterministic 2019→2024 score deltas in MoonBit core with < 16 ms warm recomputation", () => {
    assert.equal(loadRes.ok, true);

    const balanced = bridge.get_presets().find((p) => p.profile_id === "balanced")!;
    const profileJson = JSON.stringify(balanced);

    // Warm up 2019 and 2024 indexes
    const deltas = bridge.compute_map_deltas(profileJson, 2019, 2024);
    assert.equal(deltas.length, 218);

    const computed = deltas.filter((d) => d.type === "Computed");
    assert.ok(computed.length >= 175, `Expected >= 175 computed deltas, got ${computed.length}`);

    // Verify exact consistency with individual year scores for DEU
    const deu2019 = bridge.compute_entity_detail_for_year("DEU", profileJson, 2019);
    const deu2024 = bridge.compute_entity_detail_for_year("DEU", profileJson, 2024);
    const deuDelta = deltas.find(
      (d) => d.type === "Computed" && d.delta.entity_id === "DEU",
    );
    assert.ok(deu2019.type === "Computed" && deu2024.type === "Computed");
    assert.ok(deuDelta && deuDelta.type === "Computed");
    assert.ok(
      Math.abs(
        deuDelta.delta.delta - (deu2024.score.overall_score - deu2019.score.overall_score),
      ) < 1e-9,
    );

    // Warm up JIT/Zod path before measuring steady-state latency (analogous to the 9-year Time-Machine warmup)
    for (let i = 0; i < 3; i++) {
      bridge.compute_map_deltas(profileJson, 2019, 2024);
    }

    // Warm latency benchmark across 10 runs (must stay strictly < 16 ms avg & max)
    const timings: number[] = [];
    for (let i = 0; i < 10; i++) {
      const t0 = performance.now();
      const run = bridge.compute_map_deltas(profileJson, 2019, 2024);
      const elapsed = performance.now() - t0;
      assert.equal(run.length, 218);
      timings.push(elapsed);
    }
    const avgMs = timings.reduce((a, b) => a + b, 0) / timings.length;
    const maxMs = Math.max(...timings);
    console.log(
      `[Delta benchmark] 2019->2024 warm compute_map_deltas: avg=${avgMs.toFixed(2)}ms, max=${maxMs.toFixed(2)}ms`,
    );
    assert.ok(avgMs < 16, `Expected avg Delta recompute < 16 ms, got ${avgMs.toFixed(2)} ms`);
    assert.ok(maxMs < 16, `Expected max Delta recompute < 16 ms, got ${maxMs.toFixed(2)} ms`);
  });
});
