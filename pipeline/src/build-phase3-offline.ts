import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ManifestSchema, MediaContextSnapshotSchema } from "@biruni/schema";
import { buildPhase3Artifacts } from "./bridging-engine.js";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "..", "..", "..");
const dataDir = resolve(repoRoot, "data");

const manifest = ManifestSchema.parse(
  JSON.parse(readFileSync(resolve(dataDir, "manifest.json"), "utf8")),
);
const mediaContext = MediaContextSnapshotSchema.parse(
  JSON.parse(readFileSync(resolve(dataDir, "media_context.json"), "utf8")),
);

const { bridgingBundle, zkBundle } = buildPhase3Artifacts(manifest, mediaContext);

const bridgingPath = resolve(dataDir, "bridging_claims.json");
const zkPath = resolve(dataDir, "zk_attestations.json");

writeFileSync(bridgingPath, `${JSON.stringify(bridgingBundle, null, 2)}\n`, "utf8");
writeFileSync(zkPath, `${JSON.stringify(zkBundle, null, 2)}\n`, "utf8");

console.log(
  `Phase 3 offline artifacts built: ${bridgingBundle.claims.length} bridging claims, ${zkBundle.attestations.length} ZK reference attestations (snapshot ${manifest.snapshot_id}).`,
);
