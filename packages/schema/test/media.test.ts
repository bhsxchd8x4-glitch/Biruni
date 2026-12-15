import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MediaContextSnapshotSchema,
  type CountryMediaContext,
  type MediaOutletRecord,
} from "../src/index.js";

function makeCountryMedia(overrides: Partial<CountryMediaContext> = {}): CountryMediaContext {
  return {
    entity_id: "DEU",
    rsf_year: 2025,
    political: { score: 85.2, observed_year: 2025 },
    economic: { score: 78.4, observed_year: 2025 },
    legislative: { score: 91.0, observed_year: 2025 },
    social: { score: 84.7, observed_year: 2025 },
    safety: { score: 81.9, observed_year: 2025 },
    source_url: "https://rsf.org/en/index",
    ...overrides,
  };
}

function makeOutlet(overrides: Partial<MediaOutletRecord> = {}): MediaOutletRecord {
  return {
    outlet_id: "deu.tagesschau",
    entity_id: "DEU",
    entity_kind: "MediaOutlet",
    name: "ARD / tagesschau",
    ownership_model: "public_service",
    website_url: "https://www.tagesschau.de/",
    criteria: {
      ownership_disclosure: {
        status: "verified",
        evidence_url: "https://www.ard.de/die-ard/organisation-der-ard/Finanzen-der-ARD-100/",
        note: "Publicly funded via Rundfunkbeitrag with annual financial reports.",
      },
      corrections_policy: {
        status: "verified",
        evidence_url: "https://www.tagesschau.de/korrekturen",
        note: "Dedicated public corrections log published online.",
      },
      editorial_charter: {
        status: "verified",
        evidence_url: "https://www.ard.de/die-ard/wie-wir-funktionieren/Publizistische-Leitlinien-100/",
        note: "Published ARD editorial guidelines and Medienstaatsvertrag remit.",
      },
      primary_source_linking: {
        status: "partial",
        evidence_url: "https://www.tagesschau.de/faktenfinder",
        note: "Fact-checks cite primary sources; brief wire articles link selectively.",
      },
    },
    audited_at_utc: "2026-12-15T19:00:00Z",
    ...overrides,
  };
}

describe("Phase 2 Media Transparency & RSF 5-Context schemas (WP-2.3a)", () => {
  it("validates a complete MediaContextSnapshot with RSF sub-indices and MediaOutlet records", () => {
    const parsed = MediaContextSnapshotSchema.parse({
      schema_version: "1.0.0",
      generated_at_utc: "2026-12-15T19:50:00Z",
      source_license: "RSF World Press Freedom Index via World Bank Data360 & primary outlet disclosures",
      countries: [makeCountryMedia()],
      outlets: [makeOutlet()],
    });

    assert.equal(parsed.countries.length, 1);
    assert.equal(parsed.outlets.length, 1);
  });

  it("rejects verified criterion without evidence_url, out-of-range RSF score, and javascript: URLs", () => {
    const missingEvidence = MediaContextSnapshotSchema.safeParse({
      schema_version: "1.0.0",
      generated_at_utc: "2026-12-15T19:50:00Z",
      source_license: "RSF",
      countries: [],
      outlets: [
        makeOutlet({
          criteria: {
            ...makeOutlet().criteria,
            corrections_policy: {
              status: "verified",
              evidence_url: null,
              note: "Claimed verified without URL",
            },
          },
        }),
      ],
    });
    assert.equal(missingEvidence.success, false);

    const badScore = MediaContextSnapshotSchema.safeParse({
      schema_version: "1.0.0",
      generated_at_utc: "2026-12-15T19:50:00Z",
      source_license: "RSF",
      countries: [makeCountryMedia({ political: { score: 120, observed_year: 2025 } })],
      outlets: [],
    });
    assert.equal(badScore.success, false);

    const jsUrl = MediaContextSnapshotSchema.safeParse({
      schema_version: "1.0.0",
      generated_at_utc: "2026-12-15T19:50:00Z",
      source_license: "RSF",
      countries: [],
      outlets: [makeOutlet({ website_url: "javascript:alert(1)" })],
    });
    assert.equal(jsUrl.success, false);
  });
});
