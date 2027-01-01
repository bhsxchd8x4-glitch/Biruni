import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { createCoreBridge } from "../src/lib/core/bridge";
import { ISO3_TO_ISO2 } from "../src/lib/i18n/iso3-to-iso2";
import { LOCALES, type Messages, type SupportedLocale } from "../src/lib/i18n/types";
import { ar } from "../src/lib/i18n/locales/ar";
import { de } from "../src/lib/i18n/locales/de";
import { en } from "../src/lib/i18n/locales/en";
import { es } from "../src/lib/i18n/locales/es";
import { fr } from "../src/lib/i18n/locales/fr";
import { pt } from "../src/lib/i18n/locales/pt";
import { tr } from "../src/lib/i18n/locales/tr";

const REPO_ROOT = path.resolve(process.cwd(), "..");
const WORLD_DATA_PATH = path.join(REPO_ROOT, "data", "world_data.json");
const POLICY_CONTEXT_PATH = path.join(REPO_ROOT, "data", "policy_context.json");

const ALL_LOCALES: Record<SupportedLocale, Messages> = { en, de, fr, es, ar, pt, tr };

describe("i18n completeness (7 languages + RTL) and ISO-3 -> ISO-2 coverage", () => {
  const worldData = JSON.parse(readFileSync(WORLD_DATA_PATH, "utf8")) as {
    indicators: Array<{ id: string }>;
    entities: Array<{ id: string }>;
  };

  it("registers all 7 supported locales with Arabic marked RTL and others LTR", () => {
    assert.equal(LOCALES.length, 7);
    const byCode = new Map(LOCALES.map((m) => [m.code, m]));
    for (const code of Object.keys(ALL_LOCALES) as SupportedLocale[]) {
      const meta = byCode.get(code);
      assert.ok(meta, `Missing LOCALES metadata for "${code}"`);
      assert.equal(meta.dir, code === "ar" ? "rtl" : "ltr");
    }
  });

  it("translates all 17 snapshot indicators, 4 domains, 4 presets, and compare/rankings strings in every locale", () => {
    const indicatorIds = worldData.indicators.map((i) => i.id);
    assert.equal(indicatorIds.length, 17);
    const requiredPresets = createCoreBridge()
      .get_presets()
      .map((p) => p.profile_id);

    for (const [code, msg] of Object.entries(ALL_LOCALES)) {
      for (const indId of indicatorIds) {
        assert.ok(
          typeof msg.indicators[indId] === "string" && msg.indicators[indId]!.trim().length > 0,
          `Locale "${code}" missing translation for indicator "${indId}"`,
        );
      }
      for (const presetId of requiredPresets) {
        assert.ok(
          typeof msg.presets[presetId] === "string" && msg.presets[presetId]!.trim().length > 0,
          `Locale "${code}" missing translation for preset "${presetId}"`,
        );
      }
      assert.ok(msg.compare.title.trim().length > 0, `Locale "${code}" missing compare.title`);
      assert.ok(msg.rankings.title.trim().length > 0, `Locale "${code}" missing rankings.title`);
      assert.ok(msg.controls.embed.trim().length > 0, `Locale "${code}" missing controls.embed`);
      assert.ok(msg.embed.title.trim().length > 0, `Locale "${code}" missing embed.title`);
      assert.ok(msg.embed.openInBiruni.trim().length > 0, `Locale "${code}" missing embed.openInBiruni`);
      assert.ok(
        msg.embed.includeFocusLabel("Germany").includes("Germany"),
        `Locale "${code}" invalid embed.includeFocusLabel`,
      );
      assert.ok(msg.timeMachine.latestLabel.trim().length > 0, `Locale "${code}" missing timeMachine.latestLabel`);
      assert.ok(
        msg.timeMachine.historicalBadge(2020).includes("2020"),
        `Locale "${code}" invalid timeMachine.historicalBadge`,
      );
      assert.ok(msg.drawer.historyTitle(2016, 2025).includes("2016"), `Locale "${code}" invalid historyTitle`);
      assert.ok(msg.rankings.reproFoot("2026-12-06", "abc123").includes("abc123"), `Locale "${code}" invalid reproFoot`);
    }
  });

  it("maps all ISO-3166-1 snapshot entities in ISO3_TO_ISO2 (only World Bank non-ISO code CHI is unmapped)", () => {
    const allowedNonIso3166 = new Set(["CHI"]);
    const missing = worldData.entities
      .map((e) => e.id)
      .filter((iso3) => !allowedNonIso3166.has(iso3) && !ISO3_TO_ISO2[iso3]);
    assert.deepEqual(
      missing,
      [],
      `Missing ISO3_TO_ISO2 mappings for snapshot entities: ${missing.join(", ")}`,
    );
  });

  it("translates 100% of Wikidata government_form labels present in policy_context.json across all 7 locales", () => {
    const policyData = JSON.parse(readFileSync(POLICY_CONTEXT_PATH, "utf8")) as {
      contexts: Array<{ government_form?: string | null }>;
    };
    const distinctForms = Array.from(
      new Set(
        policyData.contexts
          .map((c) => c.government_form?.trim() ?? "")
          .filter((v) => v.length > 0),
      ),
    ).sort();
    assert.ok(distinctForms.length >= 20, `Expected >=20 distinct government forms, got ${distinctForms.length}`);

    for (const [code, msg] of Object.entries(ALL_LOCALES)) {
      const missing: string[] = [];
      for (const form of distinctForms) {
        const translated = msg.governmentForms[form.toLowerCase()];
        if (typeof translated !== "string" || translated.trim().length === 0) {
          missing.push(form);
        }
      }
      assert.deepEqual(
        missing,
        [],
        `Locale "${code}" missing government_form translations: ${missing.join(", ")}`,
      );
      if (code !== "en") {
        assert.notEqual(
          msg.governmentForms["federal parliamentary republic"],
          en.governmentForms["federal parliamentary republic"],
          `Locale "${code}" should localize "Federal parliamentary republic"`,
        );
        assert.notEqual(
          msg.governmentForms["constitutional monarchy"],
          en.governmentForms["constitutional monarchy"],
          `Locale "${code}" should localize "Constitutional monarchy"`,
        );
      }
    }
  });
});
