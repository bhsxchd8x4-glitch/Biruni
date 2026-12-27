import {
  PolicyContextSnapshotSchema,
  PolicyGoalSchema,
  type PolicyContextSnapshot,
  type PolicyGoal,
  type PoliticalContext,
} from "@biruni/schema";

export const WIKIDATA_SPARQL_ENDPOINT = "https://query.wikidata.org/sparql";

const PREFERRED_RANK_URI = "http://wikiba.se/ontology#PreferredRank";
const DEPRECATED_RANK_URI = "http://wikiba.se/ontology#DeprecatedRank";

/**
 * Curated major intergovernmental organizations mapped to short neutral labels.
 */
export const INTERNATIONAL_ORG_LABELS: Readonly<Record<string, string>> = {
  Q458: "EU",
  Q7184: "NATO",
  Q41550: "OECD",
  Q1764511: "G7",
  Q19771: "G20",
  Q1065: "UN",
  Q7159: "African Union",
  Q7768: "ASEAN",
  Q4264: "Mercosur",
  Q7785: "Commonwealth",
};

/**
 * Single-shot Wikidata SPARQL query for all ISO-3166-1 Alpha-3 countries.
 * Enforces `wikibase:BestRank` (excludes `DeprecatedRank` and prefers `PreferredRank`
 * over historical `NormalRank` claims), rejects statements with an end time (`pq:P582`),
 * captures start time (`pq:P580`) for deterministic recency selection, and includes `mul`
 * label fallback so personal names without an explicit `en` label resolve cleanly.
 */
export const WIKIDATA_POLITICAL_CONTEXT_QUERY = `
SELECT ?iso3 ?country
       ?govFormLabel ?govRank ?govStart
       ?headOfStateLabel ?hosRank ?hosStart
       ?headOfGovLabel ?hogRank ?hogStart
       ?org
WHERE {
  ?country wdt:P298 ?iso3 .
  OPTIONAL {
    ?country p:P122 ?govStmt .
    ?govStmt a wikibase:BestRank ;
             ps:P122 ?govForm ;
             wikibase:rank ?govRank .
    FILTER(?govRank != wikibase:DeprecatedRank)
    FILTER NOT EXISTS { ?govStmt pq:P582 ?govEnd . }
    OPTIONAL { ?govStmt pq:P580 ?govStart . }
  }
  OPTIONAL {
    ?country p:P35 ?hosStmt .
    ?hosStmt a wikibase:BestRank ;
             ps:P35 ?headOfState ;
             wikibase:rank ?hosRank .
    FILTER(?hosRank != wikibase:DeprecatedRank)
    FILTER NOT EXISTS { ?hosStmt pq:P582 ?hosEnd . }
    FILTER NOT EXISTS { ?headOfState wdt:P570 ?hosDeath . }
    OPTIONAL { ?hosStmt pq:P580 ?hosStart . }
  }
  OPTIONAL {
    ?country p:P6 ?hogStmt .
    ?hogStmt a wikibase:BestRank ;
             ps:P6 ?headOfGov ;
             wikibase:rank ?hogRank .
    FILTER(?hogRank != wikibase:DeprecatedRank)
    FILTER NOT EXISTS { ?hogStmt pq:P582 ?hogEnd . }
    FILTER NOT EXISTS { ?headOfGov wdt:P570 ?hogDeath . }
    OPTIONAL { ?hogStmt pq:P580 ?hogStart . }
  }
  OPTIONAL {
    VALUES ?org { wd:Q458 wd:Q7184 wd:Q41550 wd:Q1764511 wd:Q19771 wd:Q1065 wd:Q7159 wd:Q7768 wd:Q4264 wd:Q7785 }
    ?country p:P463 ?orgStmt .
    ?orgStmt ps:P463 ?org ;
             wikibase:rank ?orgRank .
    FILTER(?orgRank != wikibase:DeprecatedRank)
    FILTER NOT EXISTS { ?orgStmt pq:P582 ?orgEnd . }
  }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
}
`.trim();

export interface WikidataSparqlBindingValue {
  type?: string;
  value?: string;
}

export interface WikidataSparqlResponse {
  results?: {
    bindings?: Array<Record<string, WikidataSparqlBindingValue | undefined>>;
  };
}

interface RankedCandidate {
  label: string;
  rankWeight: number; // 2 = PreferredRank, 1 = NormalRank
  startEpochMs: number; // -Infinity when unknown
}

function extractQid(uriOrId: string | undefined): string | null {
  if (!uriOrId) return null;
  const match = uriOrId.match(/(Q[1-9][0-9]*)$/);
  return match?.[1] ?? null;
}

const MAX_PERSON_LABEL_LEN = 90;
const MAX_GOV_FORM_LABEL_LEN = 120;

const VANDALISM_PERSON_PATTERNS: readonly RegExp[] = [
  /\b(?:is|was|are|were)\s+(?:dead|died|killed|assassinated|gone|fake|corrupt|evil|stupid|idiot|trash|sucks)\b/i,
  /\b(?:r\.i\.p\.|fuck\w*|shit\w*|bitch\w*|cunt\w*|vandal\w*)\b/i,
  /https?:\/\/|www\./i,
  /[<>!?@#=$*[\]{}]/,
];

const VANDALISM_GOV_FORM_PATTERNS: readonly RegExp[] = [
  /https?:\/\/|www\./i,
  /[<>!?@#=$*[\]{}]/,
  /\b(?:fuck\w*|shit\w*|bitch\w*|cunt\w*|vandal\w*)\b/i,
];

export type WikidataLabelKind = "person" | "govForm";

/**
 * Rejects unresolved QIDs, blank nodes, control characters, implausible lengths,
 * and common Wikidata vandalism phrases (e.g. "X is dead") before they can enter snapshots.
 */
export function isSuspiciousWikidataLabel(
  raw: string,
  kind: WikidataLabelKind,
): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (/^Q[0-9]+$/.test(trimmed) || /^t[0-9]+$/.test(trimmed)) return true;
  if (/[\r\n\t\x00-\x1f\x7f]/.test(trimmed)) return true;

  const maxLen = kind === "person" ? MAX_PERSON_LABEL_LEN : MAX_GOV_FORM_LABEL_LEN;
  if (trimmed.length > maxLen) return true;

  const patterns =
    kind === "person" ? VANDALISM_PERSON_PATTERNS : VANDALISM_GOV_FORM_PATTERNS;
  return patterns.some((re) => re.test(trimmed));
}

function cleanLabel(
  raw: string | undefined,
  kind: WikidataLabelKind,
  onReject?: (reason: string) => void,
): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (isSuspiciousWikidataLabel(trimmed, kind)) {
    if (!/^Q[0-9]+$/.test(trimmed) && !/^t[0-9]+$/.test(trimmed)) {
      onReject?.(trimmed);
    }
    return null;
  }
  return trimmed;
}

function titleCaseFirst(value: string): string {
  if (value.length === 0) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function parseRankWeight(rankUri: string | undefined): number {
  if (rankUri === DEPRECATED_RANK_URI) return 0;
  if (rankUri === PREFERRED_RANK_URI) return 2;
  return 1;
}

function parseStartEpochMs(isoOrDate: string | undefined): number {
  if (!isoOrDate) return Number.NEGATIVE_INFINITY;
  const ms = Date.parse(isoOrDate);
  return Number.isFinite(ms) ? ms : Number.NEGATIVE_INFINITY;
}

function recordCandidate(
  bucket: Map<string, RankedCandidate>,
  rawLabel: string | undefined,
  rankUri: string | undefined,
  startRaw: string | undefined,
  kind: WikidataLabelKind,
  capitalize = false,
  onReject?: (value: string) => void,
): void {
  const rankWeight = parseRankWeight(rankUri);
  if (rankWeight === 0) return; // Defense-in-depth: never accept DeprecatedRank
  const cleaned = cleanLabel(rawLabel, kind, onReject);
  if (!cleaned) return;
  const label = capitalize ? titleCaseFirst(cleaned) : cleaned;
  const startEpochMs = parseStartEpochMs(startRaw);

  const existing = bucket.get(label);
  if (!existing) {
    bucket.set(label, { label, rankWeight, startEpochMs });
    return;
  }
  if (
    rankWeight > existing.rankWeight ||
    (rankWeight === existing.rankWeight && startEpochMs > existing.startEpochMs)
  ) {
    bucket.set(label, { label, rankWeight, startEpochMs });
  }
}

function pickBestCandidate(bucket: Map<string, RankedCandidate>): string | null {
  if (bucket.size === 0) return null;
  const sorted = Array.from(bucket.values()).sort((a, b) => {
    if (b.rankWeight !== a.rankWeight) return b.rankWeight - a.rankWeight;
    if (b.startEpochMs !== a.startEpochMs) {
      if (a.startEpochMs === Number.NEGATIVE_INFINITY) return 1;
      if (b.startEpochMs === Number.NEGATIVE_INFINITY) return -1;
      return b.startEpochMs - a.startEpochMs;
    }
    return a.label.localeCompare(b.label);
  });
  return sorted[0]?.label ?? null;
}

interface CountryAccumulator {
  entity_id: string;
  wikidata_qid: string;
  govForms: Map<string, RankedCandidate>;
  headsOfState: Map<string, RankedCandidate>;
  headsOfGov: Map<string, RankedCandidate>;
  memberships: Set<string>;
}

export interface ParseWikidataOptions {
  readonly onSuspiciousLabel?: (info: {
    entity_id: string;
    field: "government_form" | "head_of_state" | "head_of_government";
    rejected_value: string;
  }) => void;
}

/**
 * Deterministically parses a frozen Wikidata SPARQL JSON response into sorted `PoliticalContext` records.
 * Selection priority: non-deprecated `PreferredRank` > `NormalRank`, then most recent `pq:P580` start time,
 * then alphabetical tie-break for full determinism.
 */
export function parseWikidataPoliticalContext(
  raw: WikidataSparqlResponse,
  allowedEntityIds: ReadonlySet<string>,
  fetchedAtUtc: string,
  options?: ParseWikidataOptions,
): PoliticalContext[] {
  const bindings = raw.results?.bindings;
  if (!Array.isArray(bindings)) {
    throw new Error("Invalid Wikidata SPARQL response: missing results.bindings array.");
  }

  const byIso3 = new Map<string, CountryAccumulator>();
  const reportedRejects = new Set<string>();
  const reportReject = (
    entity_id: string,
    field: "government_form" | "head_of_state" | "head_of_government",
    rejected_value: string,
  ): void => {
    const key = `${entity_id}::${field}::${rejected_value}`;
    if (reportedRejects.has(key)) return;
    reportedRejects.add(key);
    options?.onSuspiciousLabel?.({ entity_id, field, rejected_value });
  };

  for (const row of bindings) {
    const iso3 = row.iso3?.value?.trim().toUpperCase();
    if (!iso3 || !/^[A-Z]{3}$/.test(iso3) || !allowedEntityIds.has(iso3)) {
      continue;
    }

    const qid = extractQid(row.country?.value);
    if (!qid) continue;

    let acc = byIso3.get(iso3);
    if (!acc) {
      acc = {
        entity_id: iso3,
        wikidata_qid: qid,
        govForms: new Map(),
        headsOfState: new Map(),
        headsOfGov: new Map(),
        memberships: new Set<string>(),
      };
      byIso3.set(iso3, acc);
    }

    recordCandidate(
      acc.govForms,
      row.govFormLabel?.value,
      row.govRank?.value,
      row.govStart?.value,
      "govForm",
      true,
      (v) => reportReject(iso3, "government_form", v),
    );
    recordCandidate(
      acc.headsOfState,
      row.headOfStateLabel?.value,
      row.hosRank?.value,
      row.hosStart?.value,
      "person",
      false,
      (v) => reportReject(iso3, "head_of_state", v),
    );
    recordCandidate(
      acc.headsOfGov,
      row.headOfGovLabel?.value,
      row.hogRank?.value,
      row.hogStart?.value,
      "person",
      false,
      (v) => reportReject(iso3, "head_of_government", v),
    );

    const orgQid = extractQid(row.org?.value);
    if (orgQid && INTERNATIONAL_ORG_LABELS[orgQid]) {
      acc.memberships.add(INTERNATIONAL_ORG_LABELS[orgQid]);
    }
  }

  return Array.from(byIso3.values())
    .sort((a, b) => a.entity_id.localeCompare(b.entity_id))
    .map((acc) => ({
      entity_id: acc.entity_id,
      wikidata_qid: acc.wikidata_qid,
      wikidata_url: `https://www.wikidata.org/wiki/${acc.wikidata_qid}`,
      government_form: pickBestCandidate(acc.govForms),
      head_of_state: pickBestCandidate(acc.headsOfState),
      head_of_government: pickBestCandidate(acc.headsOfGov),
      memberships: Array.from(acc.memberships).sort((a, b) => a.localeCompare(b)),
      last_election_year: null,
      next_election_year: null,
      fetched_at_utc: fetchedAtUtc,
    }));
}

export interface BuildPolicyContextParams {
  wikidataRaw: WikidataSparqlResponse;
  allowedEntityIds: ReadonlySet<string>;
  curatedGoals: unknown[];
  fetchedAtUtc: string;
  onSuspiciousLabel?: ParseWikidataOptions["onSuspiciousLabel"];
}

/**
 * Builds and Zod-validates the canonical `data/policy_context.json` artifact offline.
 */
export function buildPolicyContextSnapshot(
  params: BuildPolicyContextParams,
): PolicyContextSnapshot {
  const contexts = parseWikidataPoliticalContext(
    params.wikidataRaw,
    params.allowedEntityIds,
    params.fetchedAtUtc,
    params.onSuspiciousLabel
      ? { onSuspiciousLabel: params.onSuspiciousLabel }
      : undefined,
  );

  const goals: PolicyGoal[] = PolicyGoalSchema.array()
    .parse(params.curatedGoals)
    .filter((g) => params.allowedEntityIds.has(g.entity_id))
    .sort((a, b) => {
      const byEntity = a.entity_id.localeCompare(b.entity_id);
      if (byEntity !== 0) return byEntity;
      return a.goal_id.localeCompare(b.goal_id);
    });

  return PolicyContextSnapshotSchema.parse({
    schema_version: "1.0.0",
    generated_at_utc: params.fetchedAtUtc,
    source_license: "CC0 1.0 (Wikidata SPARQL) & primary official government / UN registries",
    contexts,
    goals,
  });
}
