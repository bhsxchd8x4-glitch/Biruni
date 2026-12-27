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

const TIMEOUT_MS = 60_000;
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 3_000;

async function fetchWithRetry(url: string): Promise<string> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(url, {
        method: "GET",
        headers: {
          Accept: "application/sparql-results+json",
          "User-Agent": "BiruniWorldAtlas/1.0 (https://github.com/bhsxchd8x4-glitch/Biruni)",
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) {
        const err = new Error(
          `Wikidata SPARQL fetch failed with HTTP ${response.status} ${response.statusText}`,
        );
        if (attempt < MAX_ATTEMPTS && (response.status === 429 || response.status >= 500)) {
          lastError = err;
          await new Promise((r) => setTimeout(r, RETRY_DELAY_MS * 2 ** (attempt - 1)));
          continue;
        }
        throw err;
      }
      return await response.text();
    } catch (err) {
      lastError = err;
      const retryable =
        err instanceof Error &&
        (err.name === "TimeoutError" || err.name === "AbortError" || err.name === "TypeError");
      if (attempt < MAX_ATTEMPTS && retryable) {
        await new Promise((r) => setTimeout(r, RETRY_DELAY_MS * 2 ** (attempt - 1)));
        continue;
      }
      throw err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

async function main(): Promise<void> {
  mkdirSync(fixturesDir, { recursive: true });

  const url = `${WIKIDATA_SPARQL_ENDPOINT}?format=json&query=${encodeURIComponent(
    WIKIDATA_POLITICAL_CONTEXT_QUERY,
  )}`;

  const rawText = await fetchWithRetry(url);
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
