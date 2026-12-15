import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  ManifestSchema,
  MediaContextSnapshotSchema,
  type BridgingVoteInput,
} from "@biruni/schema";
import {
  buildPhase3Artifacts,
  deriveDeterministicNullifier,
  solveBridgingConsensus,
} from "../src/bridging-engine.js";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "..", "..", "..");

function vote(voter: string, claimId: string, direction: "helpful" | "disputed"): BridgingVoteInput {
  return {
    voter_handle: voter,
    claim_id: claimId,
    nullifier_hash: deriveDeterministicNullifier("bridging_vote", claimId, `secret:${voter}`),
    direction,
  };
}

test("solveBridgingConsensus blocks one-sided partisan brigading (40 brigade votes != consensus)", () => {
  const votes: BridgingVoteInput[] = [];
  const campA = Array.from({ length: 40 }, (_, i) => `brigade-a-${String(i + 1).padStart(2, "0")}`);
  const campB = Array.from({ length: 12 }, (_, i) => `camp-b-${String(i + 1).padStart(2, "0")}`);

  // Anchor opposite viewpoints on two polarized anchor claims
  for (const v of campA) {
    votes.push(vote(v, "anchor-polar-1", "helpful"));
    votes.push(vote(v, "anchor-polar-2", "disputed"));
  }
  for (const v of campB) {
    votes.push(vote(v, "anchor-polar-1", "disputed"));
    votes.push(vote(v, "anchor-polar-2", "helpful"));
  }

  // Brigade attempt: 40 Camp A voters flood "brigaded-claim" as helpful, Camp B disputes it
  for (const v of campA) votes.push(vote(v, "brigaded-claim", "helpful"));
  for (const v of campB) votes.push(vote(v, "brigaded-claim", "disputed"));

  // Genuine bridging claim: both Camp A and Camp B agree
  for (const v of campA.slice(0, 10)) votes.push(vote(v, "genuine-bridge-claim", "helpful"));
  for (const v of campB.slice(0, 10)) votes.push(vote(v, "genuine-bridge-claim", "helpful"));

  // Genuine cross-camp disputed claim: both camps flag it as misleading
  for (const v of campA.slice(0, 10)) votes.push(vote(v, "genuine-disputed-claim", "disputed"));
  for (const v of campB.slice(0, 10)) votes.push(vote(v, "genuine-disputed-claim", "disputed"));

  const res = solveBridgingConsensus(votes);

  assert.equal(res.claimStatuses.get("brigaded-claim"), "polarized_no_consensus");
  assert.equal(res.claimStatuses.get("genuine-bridge-claim"), "bridging_consensus_helpful");
  assert.equal(res.claimStatuses.get("genuine-disputed-claim"), "bridging_consensus_disputed");
});

test("solveBridgingConsensus deduplicates duplicate nullifiers and is bit-for-bit deterministic", () => {
  const baseVotes: BridgingVoteInput[] = [];
  for (let i = 0; i < 6; i++) {
    baseVotes.push(vote(`a-${i}`, "polar-x", "helpful"));
    baseVotes.push(vote(`b-${i}`, "polar-x", "disputed"));
    baseVotes.push(vote(`a-${i}`, "shared-y", "helpful"));
    baseVotes.push(vote(`b-${i}`, "shared-y", "helpful"));
  }
  // Inject 3 duplicate nullifier replays
  const withReplays: BridgingVoteInput[] = [
    ...baseVotes,
    baseVotes[0]!,
    baseVotes[1]!,
    baseVotes[2]!,
  ];

  const run1 = solveBridgingConsensus(withReplays);
  const run2 = solveBridgingConsensus(withReplays);

  assert.equal(run1.rejectedDuplicateNullifiers, 3);
  assert.deepEqual(
    Object.fromEntries(run1.claimFactors),
    Object.fromEntries(run2.claimFactors),
  );
  assert.deepEqual(
    Object.fromEntries(run1.claimNullifierRoots),
    Object.fromEntries(run2.claimNullifierRoots),
  );
});

test("solveBridgingConsensus returns insufficient_votes below 6 unique nullifiers", () => {
  const votes = [
    vote("u1", "tiny-claim", "helpful"),
    vote("u2", "tiny-claim", "helpful"),
    vote("u3", "tiny-claim", "helpful"),
  ];
  const res = solveBridgingConsensus(votes);
  assert.equal(res.claimStatuses.get("tiny-claim"), "insufficient_votes");
});

test("buildPhase3Artifacts emits valid canonical bundles bound to current manifest and outlets", () => {
  const manifest = ManifestSchema.parse(
    JSON.parse(readFileSync(resolve(repoRoot, "data/manifest.json"), "utf8")),
  );
  const mediaContext = MediaContextSnapshotSchema.parse(
    JSON.parse(readFileSync(resolve(repoRoot, "data/media_context.json"), "utf8")),
  );

  const { bridgingBundle, zkBundle } = buildPhase3Artifacts(manifest, mediaContext);

  assert.equal(bridgingBundle.snapshot_id, manifest.snapshot_id);
  assert.equal(zkBundle.world_data_sha256, manifest.artifacts.world_data.sha256);
  assert.ok(bridgingBundle.claims.length >= 6);
  assert.equal(
    bridgingBundle.claims.find((c) => c.claim_id === "claim-deu-housing-subsidy-debate")
      ?.consensus_status,
    "polarized_no_consensus",
  );
  assert.equal(
    bridgingBundle.claims.find((c) => c.claim_id === "claim-deu-renewables-2024")
      ?.consensus_status,
    "bridging_consensus_helpful",
  );
  assert.ok(
    zkBundle.attestations.every((a) => a.verification_mode === "reference_simulation"),
  );
});
