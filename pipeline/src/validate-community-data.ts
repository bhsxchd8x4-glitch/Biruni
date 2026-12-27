import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { MediaOutletRecordSchema, PolicyGoalSchema } from "@biruni/schema";
import { isValidIso3Code } from "./iso3.js";

export type CommunityDataFileKind = "policy_goals" | "media_outlets";

export interface CommunityValidationIssue {
  readonly file: CommunityDataFileKind;
  readonly index: number;
  readonly id: string | null;
  readonly rule:
    | "json-shape"
    | "zod-schema"
    | "unique-id"
    | "valid-iso3"
    | "https-url"
    | "balanced-evidence"
    | "known-indicator";
  readonly path: string;
  readonly message: string;
}

export interface CommunityValidationOptions {
  readonly knownIso3Codes?: ReadonlySet<string>;
  readonly knownIndicatorIds?: ReadonlySet<string>;
}

export interface CommunityValidationResult {
  readonly ok: boolean;
  readonly goalCount: number;
  readonly outletCount: number;
  readonly issues: readonly CommunityValidationIssue[];
}

/**
 * Enforces strict public HTTPS primary-source URLs:
 * - Must parse cleanly via WHATWG `URL`
 * - Must use `https:` (never `http:`, `javascript:`, `data:`, etc.)
 * - Must not embed credentials or point to `localhost` / loopback hosts
 */
export function isStrictHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return false;
    if (parsed.username !== "" || parsed.password !== "") return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || !host.includes(".")) return false;
    if (host === "localhost" || host.endsWith(".localhost") || host === "127.0.0.1") {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function checkIso3(
  entityId: string,
  knownIso3Codes: ReadonlySet<string> | undefined,
): string | null {
  if (!isValidIso3Code(entityId)) {
    return `entity_id "${entityId}" is not a valid country ISO-3 code (aggregates/non-ISO codes are rejected).`;
  }
  if (knownIso3Codes && !knownIso3Codes.has(entityId)) {
    return `entity_id "${entityId}" is not present in the canonical world_data.json snapshot entity list.`;
  }
  return null;
}

/**
 * Validates `pipeline/data/policy_goals.json` records for Community Data PRs:
 * Zod schema, unique `goal_id`, valid ISO-3 code, strict HTTPS primary URLs,
 * known `linked_indicator_id`, and balanced supporting + critical evidence.
 */
export function validatePolicyGoals(
  rawData: unknown,
  options: CommunityValidationOptions = {},
): CommunityValidationIssue[] {
  const issues: CommunityValidationIssue[] = [];
  if (!Array.isArray(rawData)) {
    issues.push({
      file: "policy_goals",
      index: -1,
      id: null,
      rule: "json-shape",
      path: "$",
      message: "Expected top-level JSON array of PolicyGoal entries.",
    });
    return issues;
  }

  const seenGoalIds = new Set<string>();

  rawData.forEach((entry, index) => {
    const parsed = PolicyGoalSchema.safeParse(entry);
    if (!parsed.success) {
      const candidateId =
        typeof entry === "object" &&
        entry !== null &&
        typeof (entry as { goal_id?: unknown }).goal_id === "string"
          ? (entry as { goal_id: string }).goal_id
          : null;
      for (const zIssue of parsed.error.issues) {
        issues.push({
          file: "policy_goals",
          index,
          id: candidateId,
          rule: "zod-schema",
          path: zIssue.path.join(".") || "$",
          message: zIssue.message,
        });
      }
      return;
    }

    const goal = parsed.data;

    if (seenGoalIds.has(goal.goal_id)) {
      issues.push({
        file: "policy_goals",
        index,
        id: goal.goal_id,
        rule: "unique-id",
        path: "goal_id",
        message: `Duplicate goal_id "${goal.goal_id}". Every policy goal must have a unique identifier.`,
      });
    } else {
      seenGoalIds.add(goal.goal_id);
    }

    const isoErr = checkIso3(goal.entity_id, options.knownIso3Codes);
    if (isoErr) {
      issues.push({
        file: "policy_goals",
        index,
        id: goal.goal_id,
        rule: "valid-iso3",
        path: "entity_id",
        message: isoErr,
      });
    }

    if (!isStrictHttpsUrl(goal.official_source_url)) {
      issues.push({
        file: "policy_goals",
        index,
        id: goal.goal_id,
        rule: "https-url",
        path: "official_source_url",
        message: `official_source_url must be a public HTTPS URL (got "${goal.official_source_url}").`,
      });
    }

    if (
      goal.linked_indicator_id !== null &&
      options.knownIndicatorIds &&
      !options.knownIndicatorIds.has(goal.linked_indicator_id)
    ) {
      issues.push({
        file: "policy_goals",
        index,
        id: goal.goal_id,
        rule: "known-indicator",
        path: "linked_indicator_id",
        message: `linked_indicator_id "${goal.linked_indicator_id}" does not match any canonical snapshot indicator.`,
      });
    }

    let supportingCount = 0;
    let criticalCount = 0;
    goal.evidence.forEach((ev, evIdx) => {
      if (ev.stance === "supporting") supportingCount++;
      if (ev.stance === "critical") criticalCount++;
      if (!isStrictHttpsUrl(ev.source_url)) {
        issues.push({
          file: "policy_goals",
          index,
          id: goal.goal_id,
          rule: "https-url",
          path: `evidence[${evIdx}].source_url`,
          message: `Evidence citation source_url must be a public HTTPS URL (got "${ev.source_url}").`,
        });
      }
    });

    if (supportingCount === 0 || criticalCount === 0) {
      issues.push({
        file: "policy_goals",
        index,
        id: goal.goal_id,
        rule: "balanced-evidence",
        path: "evidence",
        message: `Policy goal "${goal.goal_id}" must include balanced primary-source evidence (>=1 supporting and >=1 critical; got supporting=${supportingCount}, critical=${criticalCount}).`,
      });
    }
  });

  return issues;
}

/**
 * Validates `pipeline/data/media_outlets.json` records for Community Data PRs:
 * Zod schema, unique `outlet_id`, valid ISO-3 code, and strict HTTPS primary URLs
 * for `website_url` and every non-null criterion `evidence_url`.
 */
export function validateMediaOutlets(
  rawData: unknown,
  options: CommunityValidationOptions = {},
): CommunityValidationIssue[] {
  const issues: CommunityValidationIssue[] = [];
  if (!Array.isArray(rawData)) {
    issues.push({
      file: "media_outlets",
      index: -1,
      id: null,
      rule: "json-shape",
      path: "$",
      message: "Expected top-level JSON array of MediaOutletRecord entries.",
    });
    return issues;
  }

  const seenOutletIds = new Set<string>();

  rawData.forEach((entry, index) => {
    const parsed = MediaOutletRecordSchema.safeParse(entry);
    if (!parsed.success) {
      const candidateId =
        typeof entry === "object" &&
        entry !== null &&
        typeof (entry as { outlet_id?: unknown }).outlet_id === "string"
          ? (entry as { outlet_id: string }).outlet_id
          : null;
      for (const zIssue of parsed.error.issues) {
        issues.push({
          file: "media_outlets",
          index,
          id: candidateId,
          rule: "zod-schema",
          path: zIssue.path.join(".") || "$",
          message: zIssue.message,
        });
      }
      return;
    }

    const outlet = parsed.data;

    if (seenOutletIds.has(outlet.outlet_id)) {
      issues.push({
        file: "media_outlets",
        index,
        id: outlet.outlet_id,
        rule: "unique-id",
        path: "outlet_id",
        message: `Duplicate outlet_id "${outlet.outlet_id}". Every media outlet must have a unique identifier.`,
      });
    } else {
      seenOutletIds.add(outlet.outlet_id);
    }

    const isoErr = checkIso3(outlet.entity_id, options.knownIso3Codes);
    if (isoErr) {
      issues.push({
        file: "media_outlets",
        index,
        id: outlet.outlet_id,
        rule: "valid-iso3",
        path: "entity_id",
        message: isoErr,
      });
    }

    if (!isStrictHttpsUrl(outlet.website_url)) {
      issues.push({
        file: "media_outlets",
        index,
        id: outlet.outlet_id,
        rule: "https-url",
        path: "website_url",
        message: `website_url must be a public HTTPS URL (got "${outlet.website_url}").`,
      });
    }

    const criteriaEntries = Object.entries(outlet.criteria) as Array<
      [keyof typeof outlet.criteria, (typeof outlet.criteria)[keyof typeof outlet.criteria]]
    >;
    for (const [key, criterion] of criteriaEntries) {
      if (criterion.evidence_url !== null && !isStrictHttpsUrl(criterion.evidence_url)) {
        issues.push({
          file: "media_outlets",
          index,
          id: outlet.outlet_id,
          rule: "https-url",
          path: `criteria.${key}.evidence_url`,
          message: `criteria.${key}.evidence_url must be a public HTTPS URL (got "${criterion.evidence_url}").`,
        });
      }
    }
  });

  return issues;
}

export interface CommunityDataFilePaths {
  readonly policyGoalsPath?: string;
  readonly mediaOutletsPath?: string;
  readonly worldDataPath?: string;
}

function defaultRepoPaths(): Required<CommunityDataFilePaths> {
  const here = path.dirname(fileURLToPath(import.meta.url));
  // Works from both pipeline/src/ and pipeline/dist/src/
  const pipelineRoot = here.endsWith(path.join("dist", "src"))
    ? path.resolve(here, "..", "..")
    : path.resolve(here, "..");
  const repoRoot = path.resolve(pipelineRoot, "..");
  return {
    policyGoalsPath: path.join(pipelineRoot, "data", "policy_goals.json"),
    mediaOutletsPath: path.join(pipelineRoot, "data", "media_outlets.json"),
    worldDataPath: path.join(repoRoot, "data", "world_data.json"),
  };
}

/**
 * Offline validation runner for repository Community Data JSON files.
 */
export async function validateCommunityDataFiles(
  paths: CommunityDataFilePaths = {},
): Promise<CommunityValidationResult> {
  const defaults = defaultRepoPaths();
  const policyGoalsPath = paths.policyGoalsPath ?? defaults.policyGoalsPath;
  const mediaOutletsPath = paths.mediaOutletsPath ?? defaults.mediaOutletsPath;
  const worldDataPath = paths.worldDataPath ?? defaults.worldDataPath;

  const [policyRaw, mediaRaw, worldRaw] = await Promise.all([
    readFile(policyGoalsPath, "utf8"),
    readFile(mediaOutletsPath, "utf8"),
    readFile(worldDataPath, "utf8"),
  ]);

  const worldParsed = JSON.parse(worldRaw) as {
    entities?: Array<{ id?: unknown }>;
    indicators?: Array<{ id?: unknown }>;
  };

  const knownIso3Codes = new Set<string>(
    (worldParsed.entities ?? [])
      .map((e) => (typeof e.id === "string" ? e.id : ""))
      .filter((id) => id.length === 3),
  );
  const knownIndicatorIds = new Set<string>(
    (worldParsed.indicators ?? [])
      .map((i) => (typeof i.id === "string" ? i.id : ""))
      .filter((id) => id.length > 0),
  );

  const policyData: unknown = JSON.parse(policyRaw);
  const mediaData: unknown = JSON.parse(mediaRaw);

  const policyIssues = validatePolicyGoals(policyData, {
    knownIso3Codes,
    knownIndicatorIds,
  });
  const mediaIssues = validateMediaOutlets(mediaData, {
    knownIso3Codes,
  });

  const issues = [...policyIssues, ...mediaIssues];
  return {
    ok: issues.length === 0,
    goalCount: Array.isArray(policyData) ? policyData.length : 0,
    outletCount: Array.isArray(mediaData) ? mediaData.length : 0,
    issues,
  };
}

const isDirectRun =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  validateCommunityDataFiles()
    .then((result) => {
      if (result.ok) {
        console.log(
          `community-data-validator: PASS (${result.goalCount} policy goals, ${result.outletCount} media outlets, 0 issues)`,
        );
        process.exit(0);
      }
      console.error(
        `community-data-validator: FAIL (${result.issues.length} issue(s) across ${result.goalCount} goals & ${result.outletCount} outlets)`,
      );
      for (const issue of result.issues) {
        const tag = issue.id ? `${issue.file}[${issue.index}](${issue.id})` : `${issue.file}[${issue.index}]`;
        console.error(`  - [${issue.rule}] ${tag}.${issue.path}: ${issue.message}`);
      }
      process.exit(1);
    })
    .catch((err: unknown) => {
      console.error(
        `community-data-validator: ERROR — ${err instanceof Error ? err.message : String(err)}`,
      );
      process.exit(1);
    });
}
