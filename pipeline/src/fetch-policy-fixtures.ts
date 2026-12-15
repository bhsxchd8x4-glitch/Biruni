import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  WIKIDATA_POLITICAL_CONTEXT_QUERY,
  WIKIDATA_SPARQL_ENDPOINT,
  type WikidataSparqlResponse,
} from "./policy.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const pipelineRoot = path.resolve(here, "..", "..");
const fixturesDir = path.join(pipelineRoot, "fixtures");

async function main(): Promise<void> {
  mkdirSync(fixturesDir, { recursive: true });

  const url = `${WIKIDATA_SPARQL_ENDPOINT}?format=json&query=${encodeURIComponent(
    WIKIDATA_POLITICAL_CONTEXT_QUERY,
  )}`;

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Accept: "application/sparql-results+json",
      "User-Agent": "BiruniWorldAtlas/1.0 (https://github.com/bhsxchd8x4-glitch/Biruni)",
    },
  });

  if (!response.ok) {
    throw new Error(`Wikidata SPARQL fetch failed with HTTP ${response.status} ${response.statusText}`);
  }

  const rawText = await response.text();
  const parsed = JSON.parse(rawText) as WikidataSparqlResponse;
  const bindings = parsed.results?.bindings;

  if (!Array.isArray(bindings) || bindings.length < 100) {
    throw new Error(
      `Wikidata SPARQL payload sanity check failed: expected >= 100 bindings, got ${
        Array.isArray(bindings) ? bindings.length : "none"
      }`,
    );
  }

  const fetchedAtUtc = new Date().toISOString();
  const sha256 = createHash("sha256").update(rawText, "utf8").digest("hex");

  const fixturePath = path.join(fixturesDir, "wikidata_political_context.json");
  const metaPath = path.join(fixturesDir, "policy-fixtures-meta.json");

  writeFileSync(fixturePath, rawText, "utf8");
  writeFileSync(
    metaPath,
    `${JSON.stringify(
      {
        schema_version: "1.0.0",
        fetched_at_utc: fetchedAtUtc,
        endpoint: WIKIDATA_SPARQL_ENDPOINT,
        license: "CC0 1.0 (Wikidata)",
        binding_count: bindings.length,
        raw_response_sha256: sha256,
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  console.log(
    `Fetched Wikidata political context fixture (${bindings.length} bindings, SHA-256 ${sha256.slice(0, 12)}...)`,
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
