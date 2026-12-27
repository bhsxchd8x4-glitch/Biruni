import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isStrictHttpsUrl,
  validateCommunityDataFiles,
  validateMediaOutlets,
  validatePolicyGoals,
} from "../src/validate-community-data.js";

const KNOWN_ISO3 = new Set(["DEU", "FRA", "USA", "SGP"]);
const KNOWN_INDICATORS = new Set(["wdi_renewable_energy_share", "owid_co2_per_capita"]);

function makeValidGoal(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    goal_id: "deu.example.goal-2030",
    entity_id: "DEU",
    entity_kind: "Event",
    title: "Example Renewable Goal by 2030",
    domain: "Ecology",
    status: "Legislated",
    declared_year: 2022,
    target_year: 2030,
    target_metric_label: "Renewable share",
    target_value_display: "80% by 2030",
    measured_value_display: "54% (2024)",
    linked_indicator_id: "wdi_renewable_energy_share",
    official_source_url: "https://www.gesetze-im-internet.de/eeg_2014/__1.html",
    evidence: [
      {
        stance: "supporting",
        publisher: "Federal Environment Agency",
        published_year: 2025,
        summary: "Official statistics show steady solar and wind expansion.",
        source_url: "https://www.umweltbundesamt.de/en/data",
      },
      {
        stance: "critical",
        publisher: "Federal Audit Office",
        published_year: 2024,
        summary: "Audit notes transmission grid bottlenecks and storage delays.",
        source_url: "https://www.bundesrechnungshof.de/en/audit-2024",
      },
    ],
    ...overrides,
  };
}

function makeValidOutlet(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    outlet_id: "deu.example-news",
    entity_id: "DEU",
    entity_kind: "MediaOutlet",
    name: "Example Public News",
    ownership_model: "public_service",
    website_url: "https://www.example-news.de/",
    criteria: {
      ownership_disclosure: {
        status: "verified",
        evidence_url: "https://www.example-news.de/finances",
        note: "Published annual financial report.",
      },
      corrections_policy: {
        status: "verified",
        evidence_url: "https://www.example-news.de/corrections",
        note: "Public timestamped corrections log.",
      },
      editorial_charter: {
        status: "verified",
        evidence_url: "https://www.example-news.de/charter",
        note: "Published editorial guidelines.",
      },
      primary_source_linking: {
        status: "partial",
        evidence_url: null,
        note: "Long-form investigations cite primary reports.",
      },
    },
    audited_at_utc: "2026-12-15T19:50:00Z",
    ...overrides,
  };
}

describe("Community Data PR Validator (WP-4.3b)", () => {
  it("validates the committed repository policy_goals.json and media_outlets.json cleanly offline", async () => {
    const result = await validateCommunityDataFiles();
    assert.equal(
      result.ok,
      true,
      `Expected repository community data to pass with 0 issues, got: ${JSON.stringify(result.issues, null, 2)}`,
    );
    assert.ok(result.goalCount >= 36, `Expected >= 36 policy goals, got ${result.goalCount}`);
    assert.ok(result.outletCount >= 35, `Expected >= 35 media outlets, got ${result.outletCount}`);
  });

  it("enforces strict public HTTPS URLs", () => {
    assert.equal(isStrictHttpsUrl("https://www.un.org/en/climatechange"), true);
    assert.equal(isStrictHttpsUrl("http://www.un.org/en/climatechange"), false);
    assert.equal(isStrictHttpsUrl("https://localhost/report"), false);
    assert.equal(isStrictHttpsUrl("https://user:pass@example.org/doc"), false);
    assert.equal(isStrictHttpsUrl("javascript:alert(1)"), false);
  });

  it("rejects duplicate IDs, invalid ISO-3 codes, non-HTTPS sources, unbalanced evidence, and unknown indicators in policy_goals", () => {
    const g1 = makeValidGoal();
    const gDup = makeValidGoal();
    const gBadIso = makeValidGoal({ goal_id: "wld.bad.iso", entity_id: "WLD" });
    const gUnknownIso = makeValidGoal({ goal_id: "zzz.unknown.iso", entity_id: "ZZZ" });
    const gHttp = makeValidGoal({
      goal_id: "deu.http.source",
      official_source_url: "http://example.org/law",
    });
    const gUnbalanced = makeValidGoal({
      goal_id: "deu.only.pro",
      evidence: [
        {
          stance: "supporting",
          publisher: "Ministry",
          published_year: 2025,
          summary: "Only praising evidence without critical audit.",
          source_url: "https://example.org/pro",
        },
      ],
    });
    const gBadIndicator = makeValidGoal({
      goal_id: "deu.bad.ind",
      linked_indicator_id: "nonexistent_indicator_xyz",
    });
    const gSchemaBad = makeValidGoal({
      goal_id: "deu.bad.years",
      declared_year: 2026,
      target_year: 2020,
    });

    const issues = validatePolicyGoals(
      [g1, gDup, gBadIso, gUnknownIso, gHttp, gUnbalanced, gBadIndicator, gSchemaBad],
      {
        knownIso3Codes: KNOWN_ISO3,
        knownIndicatorIds: KNOWN_INDICATORS,
      },
    );

    const rules = new Set(issues.map((i) => i.rule));
    assert.ok(rules.has("unique-id"), "expected unique-id violation");
    assert.ok(rules.has("valid-iso3"), "expected valid-iso3 violation");
    assert.ok(rules.has("https-url"), "expected https-url violation");
    assert.ok(rules.has("balanced-evidence"), "expected balanced-evidence violation");
    assert.ok(rules.has("known-indicator"), "expected known-indicator violation");
    assert.ok(rules.has("zod-schema"), "expected zod-schema violation");
  });

  it("rejects duplicate outlet_ids, invalid ISO-3 codes, HTTP evidence URLs, and schema errors in media_outlets", () => {
    const o1 = makeValidOutlet();
    const oDup = makeValidOutlet();
    const oBadIso = makeValidOutlet({ outlet_id: "euu.bad-iso", entity_id: "EUU" });
    const oHttpWebsite = makeValidOutlet({
      outlet_id: "fra.http-site",
      entity_id: "FRA",
      website_url: "http://example.fr/",
    });
    const oHttpCriterion = makeValidOutlet({
      outlet_id: "usa.http-crit",
      entity_id: "USA",
      criteria: {
        ...(makeValidOutlet().criteria as Record<string, unknown>),
        corrections_policy: {
          status: "verified",
          evidence_url: "http://example.us/corrections",
          note: "Plain HTTP link should be rejected.",
        },
      },
    });
    const oVerifiedNull = makeValidOutlet({
      outlet_id: "sgp.null-verified",
      entity_id: "SGP",
      criteria: {
        ...(makeValidOutlet().criteria as Record<string, unknown>),
        editorial_charter: {
          status: "verified",
          evidence_url: null,
          note: "Missing URL on verified criterion.",
        },
      },
    });

    const issues = validateMediaOutlets(
      [o1, oDup, oBadIso, oHttpWebsite, oHttpCriterion, oVerifiedNull],
      { knownIso3Codes: KNOWN_ISO3 },
    );

    const rules = new Set(issues.map((i) => i.rule));
    assert.ok(rules.has("unique-id"), "expected unique-id violation");
    assert.ok(rules.has("valid-iso3"), "expected valid-iso3 violation");
    assert.ok(rules.has("https-url"), "expected https-url violation");
    assert.ok(rules.has("zod-schema"), "expected zod-schema violation");
    assert.equal(
      issues.filter((i) => i.rule === "https-url").length,
      2,
      "expected both website_url and criterion evidence_url HTTPS failures",
    );
  });
});
