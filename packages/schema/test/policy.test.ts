import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  PolicyContextSnapshotSchema,
  type PolicyGoal,
  type PoliticalContext,
} from "../src/index.js";

function makeContext(overrides: Partial<PoliticalContext> = {}): PoliticalContext {
  return {
    entity_id: "DEU",
    wikidata_qid: "Q183",
    wikidata_url: "https://www.wikidata.org/wiki/Q183",
    government_form: "Federal parliamentary republic",
    head_of_state: "Frank-Walter Steinmeier",
    head_of_government: "Friedrich Merz",
    memberships: ["EU", "G7", "G20", "NATO", "OECD", "UN"],
    last_election_year: 2025,
    next_election_year: 2029,
    fetched_at_utc: "2026-12-15T19:00:00Z",
    ...overrides,
  };
}

function makeGoal(overrides: Partial<PolicyGoal> = {}): PolicyGoal {
  return {
    goal_id: "deu.eeg.renewables-2030",
    entity_id: "DEU",
    entity_kind: "Event",
    title: "80% Renewable Electricity Share by 2030 (EEG 2023)",
    domain: "Ecology",
    status: "Legislated",
    declared_year: 2022,
    target_year: 2030,
    target_metric_label: "Gross electricity consumption from renewables",
    target_value_display: "80% by 2030",
    measured_value_display: "54.4% (2024)",
    linked_indicator_id: "wdi_renewable_energy_share",
    official_source_url: "https://www.gesetze-im-internet.de/eeg_2014/",
    evidence: [
      {
        stance: "supporting",
        publisher: "Umweltbundesamt (UBA)",
        published_year: 2025,
        summary: "Rapid utility-scale solar deployment kept annual capacity additions ahead of interim path.",
        source_url: "https://www.umweltbundesamt.de/themen/klima-energie/erneuerbare-energien",
      },
      {
        stance: "critical",
        publisher: "Bundesrechnungshof",
        published_year: 2024,
        summary: "Grid transmission expansion and backup capacity lag behind 2030 demand projections.",
        source_url: "https://www.bundesrechnungshof.de/",
      },
    ],
    ...overrides,
  };
}

describe("Phase 2 Policy Context & Milestone Tracker schemas (WP-2.2a)", () => {
  it("validates a complete PolicyContextSnapshot with contexts and milestone goals", () => {
    const parsed = PolicyContextSnapshotSchema.parse({
      schema_version: "1.0.0",
      generated_at_utc: "2026-12-15T19:30:00Z",
      source_license: "CC0 1.0 (Wikidata) & official primary government/UN registries",
      contexts: [makeContext()],
      goals: [makeGoal()],
    });

    assert.equal(parsed.contexts.length, 1);
    assert.equal(parsed.goals.length, 1);
    assert.equal(parsed.goals[0]?.evidence.length, 2);
  });

  it("rejects target_year < declared_year, duplicate entity_id/goal_id, and javascript: URLs", () => {
    const badYear = PolicyContextSnapshotSchema.safeParse({
      schema_version: "1.0.0",
      generated_at_utc: "2026-12-15T19:30:00Z",
      source_license: "CC0",
      contexts: [makeContext()],
      goals: [makeGoal({ declared_year: 2025, target_year: 2020 })],
    });
    assert.equal(badYear.success, false);

    const dupEntity = PolicyContextSnapshotSchema.safeParse({
      schema_version: "1.0.0",
      generated_at_utc: "2026-12-15T19:30:00Z",
      source_license: "CC0",
      contexts: [makeContext(), makeContext()],
      goals: [],
    });
    assert.equal(dupEntity.success, false);

    const badUrl = PolicyContextSnapshotSchema.safeParse({
      schema_version: "1.0.0",
      generated_at_utc: "2026-12-15T19:30:00Z",
      source_license: "CC0",
      contexts: [makeContext({ wikidata_url: "javascript:alert(1)" })],
      goals: [],
    });
    assert.equal(badUrl.success, false);
  });
});
