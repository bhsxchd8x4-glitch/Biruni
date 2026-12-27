import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RSF_SUBINDEX_SOURCES, type RsfSubIndexKey } from "./media.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const pipelineRoot = path.resolve(here, "..", "..");
const fixturesDir = path.join(pipelineRoot, "fixtures");

interface Data360Page {
  count?: number;
  value?: unknown[];
}

const TIMEOUT_MS = 60_000;
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 3_000;

async function fetchJsonWithRetry(url: string, label: string): Promise<Data360Page> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": "BiruniWorldAtlas/1.0 (https://github.com/bhsxchd8x4-glitch/Biruni)",
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) {
        const err = new Error(`Data360 fetch failed for ${label}: HTTP ${response.status}`);
        if (attempt < MAX_ATTEMPTS && (response.status === 429 || response.status >= 500)) {
          lastError = err;
          await new Promise((r) => setTimeout(r, RETRY_DELAY_MS * 2 ** (attempt - 1)));
          continue;
        }
        throw err;
      }
      return (await response.json()) as Data360Page;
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

async function fetchData360AllPages(indicatorCode: string): Promise<string> {
  const baseUrl = `https://data360api.worldbank.org/data360/data?DATABASE_ID=RWB_PFI&INDICATOR=${encodeURIComponent(
    indicatorCode,
  )}&timePeriodFrom=2022`;

  const allRows: unknown[] = [];
  let skip = 0;
  let totalCount = Number.POSITIVE_INFINITY;

  for (let page = 0; page < 30; page++) {
    const url = skip === 0 ? baseUrl : `${baseUrl}&skip=${skip}`;
    const parsed = await fetchJsonWithRetry(url, `${indicatorCode} (skip=${skip})`);
    if (!Array.isArray(parsed.value)) {
      throw new Error(`Data360 payload for ${indicatorCode} missing "value" array`);
    }
    if (typeof parsed.count === "number" && Number.isFinite(parsed.count)) {
      totalCount = parsed.count;
    }
    allRows.push(...parsed.value);
    if (parsed.value.length === 0 || allRows.length >= totalCount) {
      break;
    }
    skip += parsed.value.length;
  }

  if (allRows.length < 100) {
    throw new Error(
      `Data360 sanity check failed for ${indicatorCode}: expected >= 100 rows, got ${allRows.length}`,
    );
  }

  return JSON.stringify({ count: allRows.length, value: allRows });
}

async function main(): Promise<void> {
  mkdirSync(fixturesDir, { recursive: true });

  const bundle = {} as Record<RsfSubIndexKey, string>;
  const metaSources: Array<{
    key: RsfSubIndexKey;
    indicator_code: string;
    row_count: number;
    sha256: string;
  }> = [];

  for (const src of RSF_SUBINDEX_SOURCES) {
    const rawText = await fetchData360AllPages(src.indicatorCode);
    const parsed = JSON.parse(rawText) as { count: number };
    const sha256 = createHash("sha256").update(rawText, "utf8").digest("hex");
    bundle[src.key] = rawText;
    metaSources.push({
      key: src.key,
      indicator_code: src.indicatorCode,
      row_count: parsed.count,
      sha256,
    });
    console.log(
      `Fetched RSF ${src.key} (${src.indicatorCode}): ${parsed.count} rows (SHA-256 ${sha256.slice(0, 12)}...)`,
    );
  }

  const fetchedAtUtc = new Date().toISOString();
  writeFileSync(
    path.join(fixturesDir, "rsf_subindices.json"),
    `${JSON.stringify(bundle, null, 2)}\n`,
    "utf8",
  );
  writeFileSync(
    path.join(fixturesDir, "media-fixtures-meta.json"),
    `${JSON.stringify(
      {
        schema_version: "1.0.0",
        fetched_at_utc: fetchedAtUtc,
        sources: metaSources,
      },
      null,
      2,
    )}\n`,
    "utf8",
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
