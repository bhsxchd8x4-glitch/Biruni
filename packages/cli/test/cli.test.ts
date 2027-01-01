import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign as cryptoSign } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { buildCanonicalAttestationMessage, type Manifest } from "@biruni/schema";
import { runCli, type CliIo } from "../src/cli.js";
import { inspectEntity } from "../src/inspect.js";
import { proveThreshold } from "../src/prove-threshold.js";
import { verifyDataDir } from "../src/verify.js";

const here = path.dirname(fileURLToPath(import.meta.url));
// dist/test/cli.test.js -> repo root is 4 levels up
const repoRoot = path.resolve(here, "..", "..", "..", "..");
const realDataDir = path.join(repoRoot, "data");
const realCorePath = path.join(repoRoot, "web", "vendor", "biruni-core", "core.js");

function createCaptureIo(): { io: CliIo; out: string[]; err: string[] } {
  const out: string[] = [];
  const err: string[] = [];
  return {
    out,
    err,
    io: {
      stdout: (line) => out.push(line),
      stderr: (line) => err.push(line),
    },
  };
}

function makeTempDataCopy(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "biruni-cli-test-"));
  for (const file of [
    "manifest.json",
    "world_data.json",
    "countries.geojson",
    "attesters.json",
    "attestations.json",
    "zk_attestations.json",
  ]) {
    cpSync(path.join(realDataDir, file), path.join(dir, file));
  }
  return dir;
}

test("biruni verify passes on canonical repository data/ (exit 0 + valid JSON)", async () => {
  const cap = createCaptureIo();
  const code = await runCli(["verify", "--data-dir", realDataDir, "--json"], cap.io);
  assert.equal(code, 0, `expected exit 0, stderr=${cap.err.join("\n")}`);
  const parsed = JSON.parse(cap.out.join("\n")) as ReturnType<typeof verifyDataDir>;
  assert.equal(parsed.ok, true);
  assert.equal(parsed.tier1.status, "verified");
  assert.equal(parsed.tier1.world_data_match, true);
  assert.equal(parsed.tier1.countries_geojson_match, true);
  assert.equal(parsed.tier2.sidecars_present, true);
  assert.ok(parsed.tier2.tier2_verified_count >= 1);
  assert.equal(parsed.tier2.invalid_count, 0);
  assert.equal(parsed.tier3.sidecar_present, true);
  assert.equal(parsed.tier3.invalid_count, 0);
  assert.equal(parsed.effective_trust_tier, "SignedMultiSource");
});

test("biruni verify fails closed (exit 1) when world_data.json is tampered", async () => {
  const tempDir = makeTempDataCopy();
  try {
    const worldPath = path.join(tempDir, "world_data.json");
    writeFileSync(worldPath, readFileSync(worldPath, "utf8") + "\n", "utf8");

    const cap = createCaptureIo();
    const code = await runCli(["verify", "--data-dir", tempDir, "--json"], cap.io);
    assert.equal(code, 1);
    const parsed = JSON.parse(cap.out.join("\n")) as ReturnType<typeof verifyDataDir>;
    assert.equal(parsed.ok, false);
    assert.equal(parsed.tier1.status, "mismatch");
    assert.equal(parsed.tier1.world_data_match, false);
    assert.equal(parsed.effective_trust_tier, "Unverified");
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test("biruni verify validates real Ed25519 Tier 2 signature and fails closed when tampered", async () => {
  const tempDir = makeTempDataCopy();
  try {
    const manifest = JSON.parse(
      readFileSync(path.join(tempDir, "manifest.json"), "utf8"),
    ) as Manifest;
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const spkiDer = publicKey.export({ type: "spki", format: "der" });
    const spkiB64 = Buffer.from(spkiDer).toString("base64");
    const fingerprint = createHash("sha256").update(spkiDer).digest("hex");

    const signedAt = "2026-12-27T18:25:00.000Z";
    const attesterId = "ci-ed25519-test";
    const message = buildCanonicalAttestationMessage({
      snapshot_id: manifest.snapshot_id,
      manifest_schema_version: manifest.schema_version,
      world_data_sha256: manifest.artifacts.world_data.sha256,
      countries_geojson_sha256: manifest.artifacts.countries_geojson.sha256,
      attester_id: attesterId,
      scope: "full_snapshot",
      signed_at_utc: signedAt,
    });
    const sigHex = cryptoSign(null, Buffer.from(message, "utf8"), privateKey).toString("hex");

    writeFileSync(
      path.join(tempDir, "attesters.json"),
      JSON.stringify(
        {
          schema_version: "1.0.0",
          updated_at_utc: signedAt,
          attesters: [
            {
              attester_id: attesterId,
              name: "Test CI Attester",
              organization: "Biruni Test",
              role: "ngo_auditor",
              key_class: "accredited_auditor",
              status: "active",
              algorithm: "ed25519",
              public_key_spki_b64: spkiB64,
              key_fingerprint_sha256: fingerprint,
              valid_from_utc: signedAt,
              revoked_at_utc: null,
              revocation_reason: null,
              website_url: "https://example.org/biruni-auditor",
              accuracy_stats: {
                total_attestations: 1,
                verified_clean: 1,
                upheld_corrections: 0,
                open_challenges: 0,
              },
            },
          ],
          corrections: [],
        },
        null,
        2,
      ),
      "utf8",
    );

    const bundle = {
      schema_version: "1.0.0",
      snapshot_id: manifest.snapshot_id,
      manifest_schema_version: manifest.schema_version,
      world_data_sha256: manifest.artifacts.world_data.sha256,
      countries_geojson_sha256: manifest.artifacts.countries_geojson.sha256,
      attestations: [
        {
          attestation_id: "att-ed25519-01",
          attester_id: attesterId,
          algorithm: "ed25519",
          signature_hex: sigHex,
          signed_at_utc: signedAt,
          scope: "full_snapshot",
        },
      ],
    };
    const attPath = path.join(tempDir, "attestations.json");
    writeFileSync(attPath, JSON.stringify(bundle, null, 2), "utf8");

    const okReport = verifyDataDir({ dataDir: tempDir });
    assert.equal(okReport.ok, true);
    assert.equal(okReport.tier2.tier2_verified_count, 1);
    assert.equal(okReport.effective_trust_tier, "SignedMultiSource");

    // Flip first hex nibble to simulate tampering
    const flipped = (sigHex.startsWith("0") ? "1" : "0") + sigHex.slice(1);
    bundle.attestations[0]!.signature_hex = flipped;
    writeFileSync(attPath, JSON.stringify(bundle, null, 2), "utf8");

    const badReport = verifyDataDir({ dataDir: tempDir });
    assert.equal(badReport.ok, false);
    assert.equal(badReport.tier2.invalid_count, 1);
    assert.equal(badReport.tier2.details[0]?.status, "invalid_signature");
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test("biruni verify fails closed (exit 1) when Tier 3 zk_attestations has wrong world_data_sha256", async () => {
  const tempDir = makeTempDataCopy();
  try {
    const zkPath = path.join(tempDir, "zk_attestations.json");
    const zkBundle = JSON.parse(readFileSync(zkPath, "utf8")) as {
      world_data_sha256: string;
    };
    zkBundle.world_data_sha256 = "f".repeat(64);
    writeFileSync(zkPath, JSON.stringify(zkBundle, null, 2), "utf8");

    const report = verifyDataDir({ dataDir: tempDir });
    assert.equal(report.ok, false);
    assert.equal(report.tier3.manifest_matches_bundle, false);
    assert.ok(report.tier3.invalid_count > 0);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test("biruni inspect DEU invokes MoonBit core and returns Glass-Box breakdowns", async () => {
  const cap = createCaptureIo();
  const code = await runCli(
    [
      "inspect",
      "deu",
      "--preset",
      "balanced",
      "--year",
      "2023",
      "--data-dir",
      realDataDir,
      "--core-module",
      realCorePath,
      "--json",
    ],
    cap.io,
  );
  assert.equal(code, 0, `expected exit 0, stderr=${cap.err.join("\n")}`);
  const report = JSON.parse(cap.out.join("\n")) as Awaited<ReturnType<typeof inspectEntity>>;
  assert.equal(report.entity_id, "DEU");
  assert.equal(report.evaluated_year, 2023);
  assert.equal(report.preset_id, "balanced");
  assert.equal(report.outcome.type, "Computed");
  assert.ok(report.outcome.score.overall_score >= 0 && report.outcome.score.overall_score <= 100);
  assert.equal(report.outcome.score.breakdowns.length, 17);
});

test("biruni inspect rejects unknown preset with exit 1 and invalid usage with exit 2", async () => {
  const badUsage = createCaptureIo();
  assert.equal(await runCli(["inspect"], badUsage.io), 2);

  const badPreset = createCaptureIo();
  const code = await runCli(
    [
      "inspect",
      "DEU",
      "--preset",
      "nonexistent",
      "--data-dir",
      realDataDir,
      "--core-module",
      realCorePath,
    ],
    badPreset.io,
  );
  assert.equal(code, 1);
});

test("biruni prove-threshold produces reference_simulation proof without leaking private value or salt", async () => {
  const secretValue = 4.321987;
  const secretSalt = "ultra-private-blinding-salt-987654321";

  const cap = createCaptureIo();
  const code = await runCli(
    [
      "prove-threshold",
      "--entity",
      "DEU",
      "--indicator",
      "co2_per_capita",
      "--rule",
      "rule:eu:co2-lte-6t:2025",
      "--value",
      String(secretValue),
      "--max",
      "6.0",
      "--display",
      "CO2 <= 6.0 t/capita",
      "--salt",
      secretSalt,
      "--attested-at",
      "2026-12-27T12:00:00.000Z",
      "--json",
    ],
    cap.io,
  );

  assert.equal(code, 0, `expected exit 0, stderr=${cap.err.join("\n")}`);
  const rawJson = cap.out.join("\n");
  assert.ok(!rawJson.includes(String(secretValue)), "private measured value leaked in JSON output!");
  assert.ok(!rawJson.includes(secretSalt), "private blinding salt leaked in JSON output!");

  const parsed = JSON.parse(rawJson) as ReturnType<typeof proveThreshold>;
  assert.equal(parsed.verification_mode, "reference_simulation");
  assert.equal(parsed.private_inputs_disclosed, false);
  assert.equal(parsed.passed, true);
  assert.equal(parsed.attestation.entity_id, "DEU");
  assert.equal(parsed.attestation.threshold_claim?.passed, true);
  assert.equal(parsed.attestation.threshold_claim?.private_inputs_disclosed, false);

  // Failing threshold case
  const failing = proveThreshold({
    entityId: "USA",
    indicatorId: "co2_per_capita",
    ruleId: "rule:eu:co2-lte-6t:2025",
    privateMeasuredValue: 14.2,
    publicMaxThreshold: 6.0,
    privateBlindingSalt: secretSalt,
  });
  assert.equal(failing.passed, false);
  assert.equal(failing.attestation.threshold_claim?.passed, false);
});

test("biruni verify validates ECDSA P-256 signature and refuses Tier 2 elevation on sibling SPKI fingerprint mismatch", async () => {
  const tempDir = makeTempDataCopy();
  try {
    const manifest = JSON.parse(
      readFileSync(path.join(tempDir, "manifest.json"), "utf8"),
    ) as Manifest;
    const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    const spkiDer = publicKey.export({ type: "spki", format: "der" });
    const spkiB64 = Buffer.from(spkiDer).toString("base64");
    const fingerprint = createHash("sha256").update(spkiDer).digest("hex");

    const signedAt = "2026-12-27T18:30:00.000Z";
    const attesterId = "auditor-p256-test";
    const message = buildCanonicalAttestationMessage({
      snapshot_id: manifest.snapshot_id,
      manifest_schema_version: manifest.schema_version,
      world_data_sha256: manifest.artifacts.world_data.sha256,
      countries_geojson_sha256: manifest.artifacts.countries_geojson.sha256,
      attester_id: attesterId,
      scope: "full_snapshot",
      signed_at_utc: signedAt,
    });
    const sigHex = cryptoSign("sha256", Buffer.from(message, "utf8"), {
      key: privateKey,
      dsaEncoding: "ieee-p1363",
    }).toString("hex");

    const activeAttester = {
      attester_id: attesterId,
      name: "P-256 Auditor",
      organization: "Biruni Test",
      role: "academic_verifier",
      key_class: "accredited_auditor",
      status: "active",
      algorithm: "ecdsa-p256",
      public_key_spki_b64: spkiB64,
      key_fingerprint_sha256: fingerprint,
      valid_from_utc: signedAt,
      revoked_at_utc: null,
      revocation_reason: null,
      website_url: "https://example.org/p256-auditor",
      accuracy_stats: {
        total_attestations: 1,
        verified_clean: 1,
        upheld_corrections: 0,
        open_challenges: 0,
      },
    };

    const bundle = {
      schema_version: "1.0.0",
      snapshot_id: manifest.snapshot_id,
      manifest_schema_version: manifest.schema_version,
      world_data_sha256: manifest.artifacts.world_data.sha256,
      countries_geojson_sha256: manifest.artifacts.countries_geojson.sha256,
      attestations: [
        {
          attestation_id: "att-p256-01",
          attester_id: attesterId,
          algorithm: "ecdsa-p256",
          signature_hex: sigHex,
          signed_at_utc: signedAt,
          scope: "full_snapshot",
        },
      ],
    };

    writeFileSync(
      path.join(tempDir, "attesters.json"),
      JSON.stringify(
        {
          schema_version: "1.0.0",
          updated_at_utc: signedAt,
          attesters: [activeAttester],
          corrections: [],
        },
        null,
        2,
      ),
      "utf8",
    );
    writeFileSync(path.join(tempDir, "attestations.json"), JSON.stringify(bundle, null, 2), "utf8");

    const okReport = verifyDataDir({ dataDir: tempDir });
    assert.equal(okReport.ok, true);
    assert.equal(okReport.effective_trust_tier, "SignedMultiSource");
    assert.equal(okReport.tier2.tier2_verified_count, 1);

    // Add a second attester with a tampered SPKI fingerprint -> must fail closed and NOT elevate tier
    const badSibling = {
      ...activeAttester,
      attester_id: "tampered-sibling-01",
      key_fingerprint_sha256: "a".repeat(64),
    };
    writeFileSync(
      path.join(tempDir, "attesters.json"),
      JSON.stringify(
        {
          schema_version: "1.0.0",
          updated_at_utc: signedAt,
          attesters: [activeAttester, badSibling],
          corrections: [],
        },
        null,
        2,
      ),
      "utf8",
    );

    const failReport = verifyDataDir({ dataDir: tempDir });
    assert.equal(failReport.ok, false);
    assert.equal(failReport.tier2.registry_fingerprints_valid, false);
    assert.equal(failReport.effective_trust_tier, "AnchoredSnapshot");
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test("biruni verify fails closed when Tier 3 claims onchain_indexer with null indexer_endpoint", () => {
  const tempDir = makeTempDataCopy();
  try {
    const zkPath = path.join(tempDir, "zk_attestations.json");
    const zkBundle = JSON.parse(readFileSync(zkPath, "utf8")) as {
      indexer_endpoint: string | null;
      attestations: Array<{ verification_mode: string }>;
    };
    zkBundle.indexer_endpoint = null;
    zkBundle.attestations[0]!.verification_mode = "onchain_indexer";
    writeFileSync(zkPath, JSON.stringify(zkBundle, null, 2), "utf8");

    const report = verifyDataDir({ dataDir: tempDir });
    assert.equal(report.ok, false);
    assert.notEqual(report.effective_trust_tier, "ZkAttested");
    assert.equal(report.tier3.onchain_verified_count, 0);
    assert.equal(report.tier3.invalid_count, 1);
    assert.equal(report.tier3.details[0]?.status, "invalid_onchain_claim");
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test("biruni CLI returns exit 2 on missing flag values and invalid --network", async () => {
  const c1 = createCaptureIo();
  assert.equal(await runCli(["inspect", "DEU", "--year"], c1.io), 2);

  const c2 = createCaptureIo();
  assert.equal(await runCli(["verify", "--data-dir"], c2.io), 2);

  const c3 = createCaptureIo();
  assert.equal(
    await runCli(
      [
        "prove-threshold",
        "--entity",
        "DEU",
        "--indicator",
        "co2_per_capita",
        "--rule",
        "rule:test",
        "--value",
        "4",
        "--max",
        "6",
        "--network",
        "badnet",
      ],
      c3.io,
    ),
    2,
  );
});
