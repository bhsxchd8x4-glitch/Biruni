import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import {
  IsoUtcTimestampSchema,
  NonEmptyStringSchema,
  Sha256HexSchema,
} from "@biruni/schema";
import type { FetchStrategy, FixtureFormat, UpstreamSource } from "./sources.js";

export const FIXTURES_META_SCHEMA_VERSION = "1.0.0";

export const FixtureFormatSchema = z.enum(["json", "csv", "geojson"]);

export const FixtureMetaEntrySchema = z
  .object({
    id: NonEmptyStringSchema,
    indicator_id: NonEmptyStringSchema.nullable(),
    filename: NonEmptyStringSchema,
    url: z.string().url(),
    fetched_at_utc: IsoUtcTimestampSchema,
    sha256: Sha256HexSchema,
    byte_size: z.number().int().positive(),
    format: FixtureFormatSchema,
    publisher: NonEmptyStringSchema,
    license: NonEmptyStringSchema,
    methodology_url: z.string().url(),
    record_count: z.number().int().positive(),
  })
  .strict();

export const FixturesMetaSchema = z
  .object({
    schema_version: NonEmptyStringSchema,
    fetched_at_utc: IsoUtcTimestampSchema,
    entries: z.array(FixtureMetaEntrySchema).min(1),
  })
  .strict()
  .superRefine((meta, ctx) => {
    const seenIds = new Set<string>();
    const seenFilenames = new Set<string>();

    for (let i = 0; i < meta.entries.length; i += 1) {
      const entry = meta.entries[i];
      if (!entry) {
        continue;
      }

      if (seenIds.has(entry.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["entries", i, "id"],
          message: `Duplicate fixture entry id "${entry.id}"`,
        });
      } else {
        seenIds.add(entry.id);
      }

      if (seenFilenames.has(entry.filename)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["entries", i, "filename"],
          message: `Duplicate fixture filename "${entry.filename}"`,
        });
      } else {
        seenFilenames.add(entry.filename);
      }

      if (i > 0) {
        const prev = meta.entries[i - 1];
        if (prev && compareAscii(prev.id, entry.id) >= 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["entries", i, "id"],
            message: `Fixture entries must be sorted ascending by id ("${prev.id}" precedes "${entry.id}")`,
          });
        }
      }
    }
  });

export type FixtureMetaEntry = z.infer<typeof FixtureMetaEntrySchema>;
export type FixturesMeta = z.infer<typeof FixturesMetaSchema>;

export interface PayloadValidationTarget {
  readonly id: string;
  readonly format: FixtureFormat;
  readonly fetch_strategy?: FetchStrategy;
  readonly required_csv_columns?: readonly string[];
}

export interface PayloadValidationResult {
  readonly record_count: number;
}

/** Deterministic ASCII code-point comparator (locale-independent). */
export function compareAscii(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/** Compute lowercase 64-character hex SHA-256 digest using node:crypto. */
export function sha256Hex(buffer: Uint8Array): string {
  return createHash("sha256").update(buffer).digest("hex");
}

/** Return a new array of fixture metadata entries sorted canonically by id. */
export function sortFixtureMetaEntries(
  entries: readonly FixtureMetaEntry[],
): FixtureMetaEntry[] {
  return [...entries].sort((a, b) => compareAscii(a.id, b.id));
}

function stripUtf8Bom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertNotHtmlOrXmlError(sourceId: string, text: string): void {
  const leading = stripUtf8Bom(text).trimStart().slice(0, 64).toLowerCase();
  if (
    leading.startsWith("<!doctype") ||
    leading.startsWith("<html") ||
    leading.startsWith("<head") ||
    leading.startsWith("<body") ||
    leading.startsWith("<?xml")
  ) {
    throw new Error(
      `Source "${sourceId}" returned an HTML/XML document instead of structured data`,
    );
  }
}

function validateJsonPayload(
  target: PayloadValidationTarget,
  text: string,
): PayloadValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Source "${target.id}" is not valid JSON: ${message}`);
  }

  const strategy = target.fetch_strategy ?? "single";

  if (strategy === "worldbank_v2") {
    if (!Array.isArray(parsed) || parsed.length < 2) {
      if (
        Array.isArray(parsed) &&
        parsed.length === 1 &&
        isRecord(parsed[0]) &&
        "message" in parsed[0]
      ) {
        throw new Error(
          `Source "${target.id}" returned a World Bank API error: ${JSON.stringify(parsed[0])}`,
        );
      }
      throw new Error(
        `Source "${target.id}" expected World Bank v2 [metadata, records] tuple`,
      );
    }
    const meta = parsed[0];
    const records = parsed[1];
    if (!isRecord(meta) || !Array.isArray(records)) {
      throw new Error(
        `Source "${target.id}" World Bank v2 tuple must contain an object header and an array of records`,
      );
    }
    if (records.length === 0) {
      throw new Error(
        `Source "${target.id}" returned zero World Bank v2 records`,
      );
    }
    return { record_count: records.length };
  }

  if (strategy === "data360_paginated" || strategy === "who_odata") {
    if (!isRecord(parsed) || !Array.isArray(parsed.value)) {
      throw new Error(
        `Source "${target.id}" expected JSON object with a "value" array`,
      );
    }
    if (parsed.value.length === 0) {
      throw new Error(
        `Source "${target.id}" returned an empty "value" array`,
      );
    }
    if (
      strategy === "data360_paginated" &&
      typeof parsed.count === "number" &&
      parsed.count !== parsed.value.length
    ) {
      throw new Error(
        `Source "${target.id}" Data360 count mismatch: count=${parsed.count}, value.length=${parsed.value.length}`,
      );
    }
    return { record_count: parsed.value.length };
  }

  if (Array.isArray(parsed)) {
    if (parsed.length === 0) {
      throw new Error(`Source "${target.id}" returned an empty JSON array`);
    }
    return { record_count: parsed.length };
  }

  if (isRecord(parsed)) {
    if (Array.isArray(parsed.value)) {
      if (parsed.value.length === 0) {
        throw new Error(`Source "${target.id}" returned an empty "value" array`);
      }
      return { record_count: parsed.value.length };
    }
    const keys = Object.keys(parsed);
    if (keys.length === 0) {
      throw new Error(`Source "${target.id}" returned an empty JSON object`);
    }
    return { record_count: keys.length };
  }

  throw new Error(
    `Source "${target.id}" JSON payload must be an object or array`,
  );
}

function parseCsvHeaderLine(headerLine: string): string[] {
  return headerLine
    .split(",")
    .map((cell) => cell.trim().replace(/^"|"$/g, ""));
}

function validateCsvPayload(
  target: PayloadValidationTarget,
  text: string,
): PayloadValidationResult {
  const normalized = stripUtf8Bom(text);
  const lines = normalized
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0);

  if (lines.length < 2) {
    throw new Error(
      `Source "${target.id}" CSV must include a header line and at least one data row (got ${lines.length} non-empty lines)`,
    );
  }

  const headerLine = lines[0];
  if (!headerLine || !headerLine.includes(",")) {
    throw new Error(
      `Source "${target.id}" CSV header line is missing comma delimiters`,
    );
  }

  const headers = parseCsvHeaderLine(headerLine);
  const headerSet = new Set(headers);
  if (headers.some((col) => col.length === 0)) {
    throw new Error(
      `Source "${target.id}" CSV header contains an empty column name`,
    );
  }

  const requiredColumns = target.required_csv_columns ?? [];
  for (const required of requiredColumns) {
    if (!headerSet.has(required)) {
      throw new Error(
        `Source "${target.id}" CSV header missing required column "${required}" (found: ${headers.slice(0, 12).join(", ")})`,
      );
    }
  }

  return { record_count: lines.length - 1 };
}

function validateGeoJsonPayload(
  target: PayloadValidationTarget,
  text: string,
): PayloadValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Source "${target.id}" is not valid GeoJSON: ${message}`);
  }

  if (
    !isRecord(parsed) ||
    parsed.type !== "FeatureCollection" ||
    !Array.isArray(parsed.features)
  ) {
    throw new Error(
      `Source "${target.id}" expected GeoJSON FeatureCollection with a features array`,
    );
  }

  if (parsed.features.length === 0) {
    throw new Error(
      `Source "${target.id}" GeoJSON FeatureCollection contains zero features`,
    );
  }

  const first = parsed.features[0];
  if (
    !isRecord(first) ||
    first.type !== "Feature" ||
    !isRecord(first.properties) ||
    !isRecord(first.geometry)
  ) {
    throw new Error(
      `Source "${target.id}" first GeoJSON element is not a valid Feature with properties and geometry`,
    );
  }

  return { record_count: parsed.features.length };
}

/**
 * Sanity-validate raw downloaded bytes before writing a fixture to disk.
 * Rejects empty bodies, HTML/XML error responses, malformed JSON/CSV/GeoJSON, and zero-record payloads.
 */
export function validateRawPayload(
  target: PayloadValidationTarget,
  bytes: Uint8Array,
): PayloadValidationResult {
  if (bytes.byteLength === 0) {
    throw new Error(`Source "${target.id}" returned an empty payload (0 bytes)`);
  }

  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  assertNotHtmlOrXmlError(target.id, text);

  switch (target.format) {
    case "json":
      return validateJsonPayload(target, text);
    case "csv":
      return validateCsvPayload(target, text);
    case "geojson":
      return validateGeoJsonPayload(target, text);
  }
}

export interface VerifyFixturesMetaOptions {
  readonly expectedSourceIds?: readonly string[];
}

/** Validate `fixtures-meta.json` structure, canonical sort order, and optional completeness. */
export function verifyFixturesMeta(
  rawMeta: unknown,
  options?: VerifyFixturesMetaOptions,
): FixturesMeta {
  const parsed = FixturesMetaSchema.parse(rawMeta);

  if (options?.expectedSourceIds) {
    const actualIds = new Set(parsed.entries.map((entry) => entry.id));
    const expectedIds = new Set(options.expectedSourceIds);

    const missing = [...expectedIds]
      .filter((id) => !actualIds.has(id))
      .sort(compareAscii);
    if (missing.length > 0) {
      throw new Error(
        `fixtures-meta.json is missing required sources: ${missing.join(", ")}`,
      );
    }

    const unexpected = [...actualIds]
      .filter((id) => !expectedIds.has(id))
      .sort(compareAscii);
    if (unexpected.length > 0) {
      throw new Error(
        `fixtures-meta.json contains unexpected sources: ${unexpected.join(", ")}`,
      );
    }
  }

  return parsed;
}

/**
 * Verify every fixture file on disk against `fixtures-meta.json` (byte_size + SHA-256).
 * Strictly offline (reads local filesystem only).
 */
export async function verifyFixturesDirectory(
  fixturesDir: string,
  expectedSources?: readonly UpstreamSource[],
): Promise<FixturesMeta> {
  const metaPath = join(fixturesDir, "fixtures-meta.json");
  const rawMetaText = await readFile(metaPath, "utf8");
  const rawMeta: unknown = JSON.parse(rawMetaText);
  const meta = verifyFixturesMeta(rawMeta, {
    expectedSourceIds: expectedSources?.map((source) => source.id),
  });

  for (const entry of meta.entries) {
    const filePath = join(fixturesDir, entry.filename);
    const bytes = await readFile(filePath);
    if (bytes.byteLength !== entry.byte_size) {
      throw new Error(
        `Fixture "${entry.id}" byte_size mismatch: expected ${entry.byte_size}, got ${bytes.byteLength}`,
      );
    }
    const actualHash = sha256Hex(bytes);
    if (actualHash !== entry.sha256) {
      throw new Error(
        `Fixture "${entry.id}" SHA-256 mismatch: expected ${entry.sha256}, got ${actualHash}`,
      );
    }
  }

  return meta;
}
