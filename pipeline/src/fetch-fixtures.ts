import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  FIXTURES_META_SCHEMA_VERSION,
  sha256Hex,
  sortFixtureMetaEntries,
  validateRawPayload,
  verifyFixturesMeta,
  type FixtureMetaEntry,
  type FixturesMeta,
} from "./fixtures-meta.js";
import { SOURCES, type UpstreamSource } from "./sources.js";

const DEFAULT_TIMEOUT_MS = 90_000;
const DEFAULT_MAX_ATTEMPTS = 4;
const DEFAULT_RETRY_DELAY_MS = 3_000;
const MAX_PAGINATION_PAGES = 200;
const USER_AGENT = "Biruni-ETL/0.1 (+https://github.com/strataNEX/Biruni)";

export type FetchFn = (
  input: string,
  init?: RequestInit,
) => Promise<Response>;

export interface FetchSourceResult {
  readonly bytes: Uint8Array;
  readonly record_count: number;
  readonly pages_fetched: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function acceptHeaderForFormat(format: UpstreamSource["format"]): string {
  switch (format) {
    case "csv":
      return "text/csv, text/plain;q=0.9, */*;q=0.5";
    case "geojson":
      return "application/geo+json, application/json;q=0.9, */*;q=0.5";
    case "json":
      return "application/json, */*;q=0.5";
  }
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || (status >= 500 && status <= 599);
}

function isRetryableError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  return (
    error.name === "TimeoutError" ||
    error.name === "AbortError" ||
    error.name === "TypeError"
  );
}

async function sleep(ms: number): Promise<void> {
  if (ms <= 0) return;
  await new Promise((resolvePromise) => {
    setTimeout(resolvePromise, ms);
  });
}

async function httpGetBytes(
  url: string,
  format: UpstreamSource["format"],
  fetchImpl: FetchFn,
  timeoutMs: number,
  maxAttempts: number,
  retryDelayMs: number,
): Promise<Uint8Array> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await fetchImpl(url, {
        method: "GET",
        headers: {
          "User-Agent": USER_AGENT,
          Accept: acceptHeaderForFormat(format),
        },
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!response.ok) {
        let preview = "";
        try {
          preview = (await response.text()).slice(0, 300).replace(/\s+/g, " ");
        } catch {
          preview = "";
        }
        const httpError = new Error(
          `HTTP ${response.status} ${response.statusText} for ${url}${preview ? ` — body: ${preview}` : ""}`,
        );
        if (attempt < maxAttempts && isRetryableStatus(response.status)) {
          lastError = httpError;
          await sleep(retryDelayMs * 2 ** (attempt - 1));
          continue;
        }
        throw httpError;
      }

      const arrayBuffer = await response.arrayBuffer();
      return new Uint8Array(arrayBuffer);
    } catch (error) {
      lastError = error;
      if (attempt < maxAttempts && isRetryableError(error)) {
        await sleep(retryDelayMs * 2 ** (attempt - 1));
        continue;
      }
      throw error;
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

function appendQueryParam(url: string, key: string, value: string): string {
  const parsed = new URL(url);
  parsed.searchParams.set(key, value);
  return parsed.toString();
}

function encodeCanonicalJson(payload: unknown): Uint8Array {
  return new TextEncoder().encode(`${JSON.stringify(payload)}\n`);
}

interface HttpContext {
  readonly fetchImpl: FetchFn;
  readonly timeoutMs: number;
  readonly maxAttempts: number;
  readonly retryDelayMs: number;
  readonly log: (line: string) => void;
}

async function fetchWorldBankV2(
  source: UpstreamSource,
  ctx: HttpContext,
): Promise<{ bytes: Uint8Array; pages_fetched: number }> {
  const firstBytes = await httpGetBytes(
    source.url,
    source.format,
    ctx.fetchImpl,
    ctx.timeoutMs,
    ctx.maxAttempts,
    ctx.retryDelayMs,
  );
  const firstParsed: unknown = JSON.parse(
    new TextDecoder("utf-8").decode(firstBytes),
  );

  if (!Array.isArray(firstParsed) || firstParsed.length < 2) {
    return { bytes: firstBytes, pages_fetched: 1 };
  }

  const header = firstParsed[0];
  const firstRecords = firstParsed[1];
  if (!isRecord(header) || !Array.isArray(firstRecords)) {
    return { bytes: firstBytes, pages_fetched: 1 };
  }

  const totalPages = typeof header.pages === "number" ? header.pages : 1;
  if (totalPages <= 1) {
    return { bytes: firstBytes, pages_fetched: 1 };
  }

  if (totalPages > MAX_PAGINATION_PAGES) {
    throw new Error(
      `Source "${source.id}" reported ${totalPages} pages (exceeds safety cap ${MAX_PAGINATION_PAGES})`,
    );
  }

  const allRecords: unknown[] = [...firstRecords];
  for (let page = 2; page <= totalPages; page += 1) {
    const pageUrl = appendQueryParam(source.url, "page", String(page));
    const pageBytes = await httpGetBytes(
      pageUrl,
      source.format,
      ctx.fetchImpl,
      ctx.timeoutMs,
      ctx.maxAttempts,
      ctx.retryDelayMs,
    );
    const pageParsed: unknown = JSON.parse(
      new TextDecoder("utf-8").decode(pageBytes),
    );
    if (!Array.isArray(pageParsed) || !Array.isArray(pageParsed[1])) {
      throw new Error(
        `Source "${source.id}" page ${page}/${totalPages} did not return a valid World Bank v2 tuple`,
      );
    }
    allRecords.push(...pageParsed[1]);
  }

  const mergedHeader = {
    ...header,
    page: 1,
    pages: 1,
    per_page: String(allRecords.length),
    total: allRecords.length,
  };
  return {
    bytes: encodeCanonicalJson([mergedHeader, allRecords]),
    pages_fetched: totalPages,
  };
}

async function fetchData360Paginated(
  source: UpstreamSource,
  ctx: HttpContext,
): Promise<{ bytes: Uint8Array; pages_fetched: number }> {
  const allValues: unknown[] = [];
  let expectedCount: number | null = null;
  let pagesFetched = 0;

  while (pagesFetched < MAX_PAGINATION_PAGES) {
    const pageUrl =
      pagesFetched === 0
        ? source.url
        : appendQueryParam(source.url, "skip", String(allValues.length));

    const pageBytes = await httpGetBytes(
      pageUrl,
      source.format,
      ctx.fetchImpl,
      ctx.timeoutMs,
      ctx.maxAttempts,
      ctx.retryDelayMs,
    );
    const pageText = new TextDecoder("utf-8").decode(pageBytes);
    let parsed: unknown;
    try {
      parsed = JSON.parse(pageText);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      throw new Error(
        `Source "${source.id}" Data360 page ${pagesFetched + 1} invalid JSON: ${msg} — preview: ${pageText.slice(0, 200)}`,
      );
    }

    if (!isRecord(parsed) || !Array.isArray(parsed.value)) {
      throw new Error(
        `Source "${source.id}" Data360 page ${pagesFetched + 1} missing "value" array — preview: ${pageText.slice(0, 250)}`,
      );
    }

    pagesFetched += 1;

    if (expectedCount === null) {
      if (typeof parsed.count !== "number" || !Number.isInteger(parsed.count)) {
        throw new Error(
          `Source "${source.id}" Data360 response missing integer "count" field — keys: ${Object.keys(parsed).join(", ")}`,
        );
      }
      expectedCount = parsed.count;
      if (expectedCount <= 0) {
        throw new Error(
          `Source "${source.id}" Data360 returned count=${expectedCount} (no observations found for ${source.url})`,
        );
      }
    }

    if (parsed.value.length === 0) {
      if (allValues.length < expectedCount) {
        throw new Error(
          `Source "${source.id}" Data360 pagination stopped early at ${allValues.length}/${expectedCount} rows (page ${pagesFetched} returned 0 items)`,
        );
      }
      break;
    }

    allValues.push(...parsed.value);

    if (allValues.length < expectedCount && (pagesFetched === 1 || pagesFetched % 5 === 0)) {
      ctx.log(
        `[fetch:fixtures]   ${source.id}: collected ${allValues.length}/${expectedCount} rows (${pagesFetched} page(s))...`,
      );
    }

    if (allValues.length >= expectedCount) {
      break;
    }
  }

  if (expectedCount === null || allValues.length < expectedCount) {
    throw new Error(
      `Source "${source.id}" Data360 pagination incomplete after ${pagesFetched} pages: collected ${allValues.length}/${String(expectedCount)} rows`,
    );
  }

  const canonical = {
    count: allValues.length,
    value: allValues,
  };
  return {
    bytes: encodeCanonicalJson(canonical),
    pages_fetched: pagesFetched,
  };
}

async function fetchWhoOData(
  source: UpstreamSource,
  ctx: HttpContext,
): Promise<{ bytes: Uint8Array; pages_fetched: number }> {
  const firstBytes = await httpGetBytes(
    source.url,
    source.format,
    ctx.fetchImpl,
    ctx.timeoutMs,
    ctx.maxAttempts,
    ctx.retryDelayMs,
  );
  const firstParsed: unknown = JSON.parse(
    new TextDecoder("utf-8").decode(firstBytes),
  );

  if (!isRecord(firstParsed) || !Array.isArray(firstParsed.value)) {
    return { bytes: firstBytes, pages_fetched: 1 };
  }

  let nextLink =
    typeof firstParsed["@odata.nextLink"] === "string"
      ? firstParsed["@odata.nextLink"]
      : null;

  if (!nextLink) {
    return { bytes: firstBytes, pages_fetched: 1 };
  }

  const allValues: unknown[] = [...firstParsed.value];
  let pagesFetched = 1;

  while (nextLink && pagesFetched < MAX_PAGINATION_PAGES) {
    const pageBytes = await httpGetBytes(
      nextLink,
      source.format,
      ctx.fetchImpl,
      ctx.timeoutMs,
      ctx.maxAttempts,
      ctx.retryDelayMs,
    );
    const pageParsed: unknown = JSON.parse(
      new TextDecoder("utf-8").decode(pageBytes),
    );
    if (!isRecord(pageParsed) || !Array.isArray(pageParsed.value)) {
      throw new Error(
        `Source "${source.id}" WHO OData page ${pagesFetched + 1} missing "value" array`,
      );
    }
    allValues.push(...pageParsed.value);
    pagesFetched += 1;
    nextLink =
      typeof pageParsed["@odata.nextLink"] === "string"
        ? pageParsed["@odata.nextLink"]
        : null;
  }

  if (nextLink) {
    throw new Error(
      `Source "${source.id}" WHO OData exceeded safety cap (${MAX_PAGINATION_PAGES} pages)`,
    );
  }

  const canonical: Record<string, unknown> = {
    value: allValues,
  };
  if (typeof firstParsed["@odata.context"] === "string") {
    canonical["@odata.context"] = firstParsed["@odata.context"];
  }

  return {
    bytes: encodeCanonicalJson(canonical),
    pages_fetched: pagesFetched,
  };
}

/**
 * Fetch and sanity-validate a single upstream source payload.
 */
export async function fetchSourcePayload(
  source: UpstreamSource,
  options?: {
    fetchImpl?: FetchFn;
    timeoutMs?: number;
    maxAttempts?: number;
    retryDelayMs?: number;
    logger?: (line: string) => void;
  },
): Promise<FetchSourceResult> {
  const ctx: HttpContext = {
    fetchImpl: options?.fetchImpl ?? fetch,
    timeoutMs: options?.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    maxAttempts: options?.maxAttempts ?? DEFAULT_MAX_ATTEMPTS,
    retryDelayMs: options?.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS,
    log: options?.logger ?? (() => {}),
  };

  let rawResult: { bytes: Uint8Array; pages_fetched: number };
  switch (source.fetch_strategy) {
    case "worldbank_v2":
      rawResult = await fetchWorldBankV2(source, ctx);
      break;
    case "data360_paginated":
      rawResult = await fetchData360Paginated(source, ctx);
      break;
    case "who_odata":
      rawResult = await fetchWhoOData(source, ctx);
      break;
    case "single": {
      const bytes = await httpGetBytes(
        source.url,
        source.format,
        ctx.fetchImpl,
        ctx.timeoutMs,
        ctx.maxAttempts,
        ctx.retryDelayMs,
      );
      rawResult = { bytes, pages_fetched: 1 };
      break;
    }
  }

  const validation = validateRawPayload(source, rawResult.bytes);
  return {
    bytes: rawResult.bytes,
    record_count: validation.record_count,
    pages_fetched: rawResult.pages_fetched,
  };
}

export interface FetchAllFixturesOptions {
  readonly sources?: readonly UpstreamSource[];
  readonly fixturesDir?: string;
  readonly fetchImpl?: FetchFn;
  readonly timeoutMs?: number;
  readonly maxAttempts?: number;
  readonly retryDelayMs?: number;
  readonly skipExisting?: boolean;
  readonly now?: () => Date;
  readonly logger?: (line: string) => void;
}

export function defaultFixturesDir(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  // Compiled path: pipeline/dist/src/fetch-fixtures.js -> pipeline/fixtures
  return resolve(here, "..", "..", "fixtures");
}

async function tryReuseExistingFixture(
  source: UpstreamSource,
  outPath: string,
): Promise<{
  bytes: Uint8Array;
  record_count: number;
  fetched_at_utc: string;
} | null> {
  try {
    const fileStat = await stat(outPath);
    if (!fileStat.isFile() || fileStat.size === 0) {
      return null;
    }
    const bytes = new Uint8Array(await readFile(outPath));
    const validation = validateRawPayload(source, bytes);
    return {
      bytes,
      record_count: validation.record_count,
      fetched_at_utc: fileStat.mtime.toISOString(),
    };
  } catch {
    return null;
  }
}

/**
 * Fetch all approved sources, sanity-validate each payload, write raw files into
 * `pipeline/fixtures/`, and emit canonical `pipeline/fixtures/fixtures-meta.json`.
 */
export async function fetchAllFixtures(
  options?: FetchAllFixturesOptions,
): Promise<FixturesMeta> {
  const sources = options?.sources ?? SOURCES;
  const fixturesDir = options?.fixturesDir ?? defaultFixturesDir();
  const now = options?.now ?? (() => new Date());
  const log = options?.logger ?? ((line: string) => console.log(line));
  const skipExisting = options?.skipExisting ?? false;

  await mkdir(fixturesDir, { recursive: true });

  const runTimestamp = now().toISOString();
  const entries: FixtureMetaEntry[] = [];

  for (const source of sources) {
    const outPath = join(fixturesDir, source.filename);

    if (skipExisting) {
      const existing = await tryReuseExistingFixture(source, outPath);
      if (existing) {
        const hash = sha256Hex(existing.bytes);
        entries.push({
          id: source.id,
          indicator_id: source.indicator_id,
          filename: source.filename,
          url: source.url,
          fetched_at_utc: existing.fetched_at_utc,
          sha256: hash,
          byte_size: existing.bytes.byteLength,
          format: source.format,
          publisher: source.publisher,
          license: source.license,
          methodology_url: source.methodology_url,
          record_count: existing.record_count,
        });
        log(
          `[fetch:fixtures] Reused valid ${source.filename}: ${existing.bytes.byteLength} bytes, ${existing.record_count} records, sha256=${hash.slice(0, 12)}...`,
        );
        continue;
      }
    }

    log(`[fetch:fixtures] Fetching ${source.id} (${source.format})...`);
    const result = await fetchSourcePayload(source, {
      fetchImpl: options?.fetchImpl,
      timeoutMs: options?.timeoutMs,
      maxAttempts: options?.maxAttempts,
      retryDelayMs: options?.retryDelayMs,
      logger: log,
    });
    const fetchedAtUtc = now().toISOString();
    const hash = sha256Hex(result.bytes);

    await writeFile(outPath, result.bytes);

    entries.push({
      id: source.id,
      indicator_id: source.indicator_id,
      filename: source.filename,
      url: source.url,
      fetched_at_utc: fetchedAtUtc,
      sha256: hash,
      byte_size: result.bytes.byteLength,
      format: source.format,
      publisher: source.publisher,
      license: source.license,
      methodology_url: source.methodology_url,
      record_count: result.record_count,
    });

    log(
      `[fetch:fixtures] Saved ${source.filename}: ${result.bytes.byteLength} bytes, ${result.record_count} records, ${result.pages_fetched} page(s), sha256=${hash.slice(0, 12)}...`,
    );
  }

  const meta: FixturesMeta = verifyFixturesMeta(
    {
      schema_version: FIXTURES_META_SCHEMA_VERSION,
      fetched_at_utc: runTimestamp,
      entries: sortFixtureMetaEntries(entries),
    },
    { expectedSourceIds: sources.map((s) => s.id) },
  );

  const metaPath = join(fixturesDir, "fixtures-meta.json");
  await writeFile(metaPath, `${JSON.stringify(meta, null, 2)}\n`, "utf8");
  log(
    `[fetch:fixtures] Wrote ${metaPath} (${meta.entries.length} entries validated).`,
  );

  return meta;
}

async function main(): Promise<void> {
  const skipExisting = process.argv.includes("--resume");
  await fetchAllFixtures({ skipExisting });
}

const isDirectEntry =
  typeof process.argv[1] === "string" &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectEntry) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.stack ?? error.message : String(error);
    console.error(`[fetch:fixtures] FAILED:\n${message}`);
    process.exitCode = 1;
  });
}
