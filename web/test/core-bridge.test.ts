import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { createCoreBridge } from "../src/lib/core/bridge";

const REPO_ROOT = path.resolve(process.cwd(), "..");
const DATA_DIR = path.join(REPO_ROOT, "data");

describe("MoonBit Core ESM Bridge integration", () => {
  it("loads canonical world_data.json + manifest.json and computes map scores & small-state details (AUT, SGP)", () => {
    const bridge = createCoreBridge();
    const snapshotText = readFileSync(path.join(DATA_DIR, "world_data.json"), "utf8");
    const manifestText = readFileSync(path.join(DATA_DIR, "manifest.json"), "utf8");

    const loadRes = bridge.load_snapshot(snapshotText, manifestText);
    assert.equal(loadRes.ok, true);
    if (!loadRes.ok) return;

    assert.equal(loadRes.value.entity_count, 218);
    assert.equal(loadRes.value.indicator_count, 10);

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
        assert.equal(detail.score.breakdowns.length, 10);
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
});
