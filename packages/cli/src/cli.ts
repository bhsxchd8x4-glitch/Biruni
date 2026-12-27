#!/usr/bin/env node
import { pathToFileURL } from "node:url";
import {
  formatInspectHuman,
  inspectEntity,
  resolveDefaultCoreModulePath,
  resolveDefaultDataDir,
} from "./inspect.js";
import { formatProveThresholdHuman, proveThreshold } from "./prove-threshold.js";
import { formatVerifyHuman, verifyDataDir } from "./verify.js";
import {
  MidnightNetworkSchema,
  type AggregationMode,
  type MidnightNetwork,
  type NormalizationMode,
} from "@biruni/schema";

export interface CliIo {
  stdout: (line: string) => void;
  stderr: (line: string) => void;
}

const DEFAULT_IO: CliIo = {
  stdout: (line) => console.log(line),
  stderr: (line) => console.error(line),
};

const CLI_VERSION = "0.1.0";

export function formatHelp(): string {
  return [
    "biruni — Local Glass-Box Verification & Inspection CLI",
    "",
    "Usage:",
    "  biruni verify [--data-dir <dir>] [--json]",
    "  biruni inspect <ISO3> [--year <YYYY>] [--preset <id>] [--mode anchored|zscore]",
    "                        [--aggregation arithmetic|geometric] [--data-dir <dir>] [--json]",
    "  biruni prove-threshold --entity <ISO3> --indicator <id> --rule <rule_id>",
    "                         --value <num> --max <num> [--display <text>]",
    "                         [--salt <str>] [--network preview|preprod|testnet|mainnet]",
    "                         [--attested-at <iso>] [--json]",
    "",
    "Exit codes:",
    "  0  Verification / command succeeded",
    "  1  Verification failed or runtime error",
    "  2  Invalid arguments / usage error",
  ].join("\n");
}

interface ParsedArgs {
  positionals: string[];
  flags: Map<string, string | boolean>;
}

function parseArgv(argv: string[]): ParsedArgs {
  const positionals: string[] = [];
  const flags = new Map<string, string | boolean>();

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]!;
    if (token === "--") {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (token.startsWith("--")) {
      const eqIdx = token.indexOf("=");
      if (eqIdx !== -1) {
        flags.set(token.slice(2, eqIdx), token.slice(eqIdx + 1));
      } else {
        const key = token.slice(2);
        const next = argv[i + 1];
        if (
          key === "json" ||
          key === "help" ||
          key === "version" ||
          next === undefined ||
          next.startsWith("--")
        ) {
          flags.set(key, true);
        } else {
          flags.set(key, next);
          i += 1;
        }
      }
    } else if (token === "-h") {
      flags.set("help", true);
    } else if (token === "-v") {
      flags.set("version", true);
    } else {
      positionals.push(token);
    }
  }

  return { positionals, flags };
}

class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UsageError";
  }
}

function getStringFlag(flags: Map<string, string | boolean>, key: string): string | undefined {
  const val = flags.get(key);
  if (val === undefined) return undefined;
  if (typeof val === "boolean") {
    throw new UsageError(`Missing value for --${key}.`);
  }
  return val;
}

function parseNormalizationFlag(raw: string | undefined): NormalizationMode | undefined {
  if (!raw) return undefined;
  const lower = raw.toLowerCase();
  if (lower === "anchored" || lower === "anchoredpercent") return "AnchoredPercent";
  if (lower === "zscore" || lower === "z-score") return "ZScore";
  throw new Error(`Invalid --mode "${raw}". Use "anchored" or "zscore".`);
}

function parseAggregationFlag(raw: string | undefined): AggregationMode | undefined {
  if (!raw) return undefined;
  const lower = raw.toLowerCase();
  if (lower === "arithmetic") return "Arithmetic";
  if (lower === "geometric") return "Geometric";
  throw new Error(`Invalid --aggregation "${raw}". Use "arithmetic" or "geometric".`);
}

export async function runCli(argv: string[], io: CliIo = DEFAULT_IO): Promise<number> {
  const { positionals, flags } = parseArgv(argv);
  const asJson = flags.get("json") === true;

  if (flags.get("version") === true) {
    io.stdout(CLI_VERSION);
    return 0;
  }

  const command = positionals[0];
  if (!command || flags.get("help") === true || command === "help") {
    io.stdout(formatHelp());
    return 0;
  }

  if (command === "verify") {
    let dataDir: string;
    try {
      dataDir = getStringFlag(flags, "data-dir") ?? resolveDefaultDataDir();
    } catch (err) {
      io.stderr(`Usage error: ${err instanceof Error ? err.message : String(err)}`);
      return 2;
    }
    const report = verifyDataDir({ dataDir });
    if (asJson) {
      io.stdout(JSON.stringify(report, null, 2));
    } else {
      io.stdout(formatVerifyHuman(report));
    }
    return report.ok ? 0 : 1;
  }

  if (command === "inspect") {
    const iso3 = positionals[1];
    if (!iso3) {
      io.stderr("Usage error: biruni inspect <ISO3> [--year YYYY] [--preset ID] [--json]");
      return 2;
    }

    let year: number | undefined;
    let normalization: NormalizationMode | undefined;
    let aggregation: AggregationMode | undefined;
    let dataDir: string;
    let coreModulePath: string;
    let presetId: string | undefined;
    try {
      const yearRaw = getStringFlag(flags, "year");
      if (yearRaw !== undefined) {
        if (!/^\d{4}$/.test(yearRaw)) {
          throw new UsageError(
            `Invalid --year "${yearRaw}". Expected 4-digit year (e.g. 2024).`,
          );
        }
        year = Number.parseInt(yearRaw, 10);
      }
      normalization = parseNormalizationFlag(getStringFlag(flags, "mode"));
      aggregation = parseAggregationFlag(getStringFlag(flags, "aggregation"));
      dataDir = getStringFlag(flags, "data-dir") ?? resolveDefaultDataDir();
      coreModulePath = getStringFlag(flags, "core-module") ?? resolveDefaultCoreModulePath();
      presetId = getStringFlag(flags, "preset");
    } catch (err) {
      io.stderr(`Usage error: ${err instanceof Error ? err.message : String(err)}`);
      return 2;
    }

    try {
      const report = await inspectEntity({
        iso3,
        dataDir,
        coreModulePath,
        presetId,
        ...(year !== undefined ? { year } : {}),
        ...(normalization ? { normalization } : {}),
        ...(aggregation ? { aggregation } : {}),
      });
      if (asJson) {
        io.stdout(JSON.stringify(report, null, 2));
      } else {
        io.stdout(formatInspectHuman(report));
      }
      return 0;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (asJson) {
        io.stdout(JSON.stringify({ ok: false, error: message }, null, 2));
      } else {
        io.stderr(`Error: ${message}`);
      }
      return 1;
    }
  }

  if (command === "prove-threshold") {
    let entityId: string | undefined;
    let indicatorId: string | undefined;
    let ruleId: string | undefined;
    let valueRaw: string | undefined;
    let maxRaw: string | undefined;
    let thresholdDisplay: string | undefined;
    let privateBlindingSalt: string | undefined;
    let attestedAtUtc: string | undefined;
    let network: MidnightNetwork | undefined;

    try {
      entityId = getStringFlag(flags, "entity");
      indicatorId = getStringFlag(flags, "indicator");
      ruleId = getStringFlag(flags, "rule");
      valueRaw = getStringFlag(flags, "value");
      maxRaw = getStringFlag(flags, "max");
      thresholdDisplay = getStringFlag(flags, "display");
      privateBlindingSalt = getStringFlag(flags, "salt");
      attestedAtUtc = getStringFlag(flags, "attested-at");

      const networkRaw = getStringFlag(flags, "network");
      if (networkRaw !== undefined) {
        const parsedNet = MidnightNetworkSchema.safeParse(networkRaw);
        if (!parsedNet.success) {
          throw new UsageError(
            `Invalid --network "${networkRaw}". Expected one of: preview, preprod, testnet, mainnet.`,
          );
        }
        network = parsedNet.data;
      }
    } catch (err) {
      io.stderr(`Usage error: ${err instanceof Error ? err.message : String(err)}`);
      return 2;
    }

    if (!entityId || !indicatorId || !ruleId || valueRaw === undefined || maxRaw === undefined) {
      io.stderr(
        "Usage error: biruni prove-threshold --entity <ISO3> --indicator <id> --rule <rule_id> --value <num> --max <num> [--display <text>] [--salt <str>] [--json]",
      );
      return 2;
    }

    const privateMeasuredValue = Number(valueRaw);
    const publicMaxThreshold = Number(maxRaw);
    if (!Number.isFinite(privateMeasuredValue) || !Number.isFinite(publicMaxThreshold)) {
      io.stderr("Usage error: --value and --max must be finite numbers.");
      return 2;
    }

    try {
      const report = proveThreshold({
        entityId,
        indicatorId,
        ruleId,
        privateMeasuredValue,
        publicMaxThreshold,
        thresholdDisplay,
        privateBlindingSalt,
        ...(network ? { network } : {}),
        attestedAtUtc,
      });

      if (asJson) {
        io.stdout(JSON.stringify(report, null, 2));
      } else {
        io.stdout(formatProveThresholdHuman(report));
      }
      return 0;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (asJson) {
        io.stdout(JSON.stringify({ ok: false, error: message }, null, 2));
      } else {
        io.stderr(`Error: ${message}`);
      }
      return 1;
    }
  }

  io.stderr(`Unknown command "${command}". Run "biruni --help" for usage.`);
  return 2;
}

const isDirectRun =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  runCli(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((err) => {
      console.error(`Fatal CLI error: ${err instanceof Error ? err.message : String(err)}`);
      process.exitCode = 1;
    });
}
