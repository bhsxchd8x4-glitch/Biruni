import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildMediaContextSnapshot, type RsfSubIndexRawBundle } from "./media.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const pipelineRoot = path.resolve(here, "..", "..");
const repoRoot = path.resolve(pipelineRoot, "..");

const fixturesDir = path.join(pipelineRoot, "fixtures");
const curatedOutletsPath = path.join(pipelineRoot, "data", "media_outlets.json");
const worldDataPath = path.join(repoRoot, "data", "world_data.json");
const outputPath = path.join(repoRoot, "data", "media_context.json");

function main(): void {
  const rsfPath = path.join(fixturesDir, "rsf_subindices.json");
  const metaPath = path.join(fixturesDir, "media-fixtures-meta.json");

  if (!existsSync(rsfPath)) {
    throw new Error(
      `Missing frozen RSF sub-indices fixture at ${rsfPath}. Run "pnpm --filter @biruni/pipeline fetch:media-fixtures" once first.`,
    );
  }

  const worldData = JSON.parse(readFileSync(worldDataPath, "utf8")) as {
    entities?: Array<{ id: string }>;
  };
  const allowedEntityIds = new Set<string>(
    (worldData.entities ?? []).map((e) => e.id),
  );

  const rawSubIndices = JSON.parse(
    readFileSync(rsfPath, "utf8"),
  ) as RsfSubIndexRawBundle;
  const meta = existsSync(metaPath)
    ? (JSON.parse(readFileSync(metaPath, "utf8")) as { fetched_at_utc?: string })
    : {};
  const generatedAtUtc = meta.fetched_at_utc ?? "2026-12-15T00:00:00Z";

  const curatedOutlets = JSON.parse(readFileSync(curatedOutletsPath, "utf8")) as unknown[];

  const snapshot = buildMediaContextSnapshot({
    rawSubIndices,
    allowedEntityIds,
    curatedOutlets,
    generatedAtUtc,
  });

  writeFileSync(outputPath, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
  console.log(
    `Built data/media_context.json (${snapshot.countries.length} countries with RSF 5-context, ${snapshot.outlets.length} media outlets)`,
  );
}

main();
