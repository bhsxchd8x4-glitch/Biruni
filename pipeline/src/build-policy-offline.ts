import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildPolicyContextSnapshot, type WikidataSparqlResponse } from "./policy.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const pipelineRoot = path.resolve(here, "..", "..");
const repoRoot = path.resolve(pipelineRoot, "..");

const fixturesDir = path.join(pipelineRoot, "fixtures");
const curatedGoalsPath = path.join(pipelineRoot, "data", "policy_goals.json");
const worldDataPath = path.join(repoRoot, "data", "world_data.json");
const outputPath = path.join(repoRoot, "data", "policy_context.json");

function main(): void {
  const wikidataPath = path.join(fixturesDir, "wikidata_political_context.json");
  const metaPath = path.join(fixturesDir, "policy-fixtures-meta.json");

  if (!existsSync(wikidataPath)) {
    throw new Error(
      `Missing frozen Wikidata fixture at ${wikidataPath}. Run "pnpm --filter @biruni/pipeline fetch:policy-fixtures" once first.`,
    );
  }

  const worldData = JSON.parse(readFileSync(worldDataPath, "utf8")) as {
    entities?: Array<{ id: string }>;
  };
  const allowedEntityIds = new Set<string>(
    (worldData.entities ?? []).map((e) => e.id),
  );

  const wikidataRaw = JSON.parse(
    readFileSync(wikidataPath, "utf8"),
  ) as WikidataSparqlResponse;
  const meta = existsSync(metaPath)
    ? (JSON.parse(readFileSync(metaPath, "utf8")) as { fetched_at_utc?: string })
    : {};
  const fetchedAtUtc = meta.fetched_at_utc ?? "2026-12-15T00:00:00Z";

  const curatedGoals = JSON.parse(readFileSync(curatedGoalsPath, "utf8")) as unknown[];

  const snapshot = buildPolicyContextSnapshot({
    wikidataRaw,
    allowedEntityIds,
    curatedGoals,
    fetchedAtUtc,
    onSuspiciousLabel: ({ entity_id, field, rejected_value }) => {
      console.warn(
        `[policy] Rejected suspicious Wikidata label for ${entity_id}.${field}: ${JSON.stringify(rejected_value)}`,
      );
    },
  });

  writeFileSync(outputPath, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
  console.log(
    `Built data/policy_context.json (${snapshot.contexts.length} country contexts, ${snapshot.goals.length} policy goals)`,
  );
}

main();
