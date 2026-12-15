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

async function fetchData360AllPages(indicatorCode: string): Promise<string> {
  const baseUrl = `https://data360api.worldbank.org/data360/data?DATABASE_ID=RWB_PFI&INDICATOR=${encodeURIComponent(
    indicatorCode,
  )}&timePeriodFrom=2022`;

  const allRows: unknown[] = [];
  let skip = 0;
  let totalCount = Number.POSITIVE_INFINITY;

  for (let page = 0; page < 30; page++) {
    const url = skip === 0 ? baseUrl : `${baseUrl}&skip=${skip}`;
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "BiruniWorldAtlas/1.0 (https://github.com/bhsxchd8x4-glitch/Biruni)",
      },
    });
    if (!response.ok) {
      throw new Error(
        `Data360 fetch failed for ${indicatorCode} (skip=${skip}): HTTP ${response.status}`,
      );
    }
    const parsed = (await response.json()) as Data360Page;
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
