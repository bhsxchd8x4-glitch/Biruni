import { z } from "zod";
import { DomainSchema } from "./domain.js";
import {
  HttpUrlSchema,
  IsoUtcTimestampSchema,
  NonEmptyStringSchema,
} from "./primitives.js";

export const Iso3CodeSchema = z
  .string()
  .regex(/^[A-Z]{3}$/, "Expected 3-letter uppercase ISO-3166-1 Alpha-3 code");

export const WikidataQidSchema = z
  .string()
  .regex(/^Q[1-9][0-9]*$/, "Expected valid Wikidata QID (e.g., Q183)");

/**
 * Verifiable milestone status for government/public policy goals (`docs/scoring-model.md` §5).
 * Causal explanations are never scored; status reflects only verifiable milestone state.
 */
export const PolicyMilestoneStatusSchema = z.enum([
  "Declared",
  "Legislated",
  "InProgress",
  "MetricMet",
  "MetricMissed",
]);

export const PolicyEvidenceStanceSchema = z.enum([
  "supporting",
  "critical",
  "contextual",
]);

export const PolicyEvidenceCitationSchema = z
  .object({
    stance: PolicyEvidenceStanceSchema,
    publisher: NonEmptyStringSchema,
    published_year: z.number().int().min(1990).max(2100),
    summary: NonEmptyStringSchema,
    source_url: HttpUrlSchema,
  })
  .strict();

/**
 * Structured, neutral political context per country sourced from Wikidata SPARQL (CC0).
 */
export const PoliticalContextSchema = z
  .object({
    entity_id: Iso3CodeSchema,
    wikidata_qid: WikidataQidSchema,
    wikidata_url: HttpUrlSchema,
    government_form: NonEmptyStringSchema.nullable(),
    head_of_state: NonEmptyStringSchema.nullable(),
    head_of_government: NonEmptyStringSchema.nullable(),
    memberships: z.array(NonEmptyStringSchema),
    last_election_year: z.number().int().min(1900).max(2100).nullable(),
    next_election_year: z.number().int().min(1900).max(2100).nullable(),
    fetched_at_utc: IsoUtcTimestampSchema,
  })
  .strict();

/**
 * Verifiable policy milestone (`EntityKind::Event`) separating measured status
 * from side-by-side supporting/critical primary-source evidence.
 */
export const PolicyGoalSchema = z
  .object({
    goal_id: z
      .string()
      .regex(
        /^[a-z0-9][a-z0-9._-]{2,63}$/,
        "goal_id must be 3-64 lowercase alphanumeric characters (plus '.', '_', '-')",
      ),
    entity_id: Iso3CodeSchema,
    entity_kind: z.literal("Event"),
    title: NonEmptyStringSchema,
    domain: DomainSchema,
    status: PolicyMilestoneStatusSchema,
    declared_year: z.number().int().min(1990).max(2100),
    target_year: z.number().int().min(1990).max(2100),
    target_metric_label: NonEmptyStringSchema,
    target_value_display: NonEmptyStringSchema,
    measured_value_display: NonEmptyStringSchema.nullable(),
    linked_indicator_id: NonEmptyStringSchema.nullable(),
    official_source_url: HttpUrlSchema,
    evidence: z.array(PolicyEvidenceCitationSchema),
  })
  .strict()
  .superRefine((goal, ctx) => {
    if (goal.target_year < goal.declared_year) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["target_year"],
        message: `target_year (${goal.target_year}) must be >= declared_year (${goal.declared_year})`,
      });
    }
  });

/**
 * Canonical Phase 2 M2.2 sidecar (`data/policy_context.json`).
 */
export const PolicyContextSnapshotSchema = z
  .object({
    schema_version: z.literal("1.0.0"),
    generated_at_utc: IsoUtcTimestampSchema,
    source_license: NonEmptyStringSchema,
    contexts: z.array(PoliticalContextSchema),
    goals: z.array(PolicyGoalSchema),
  })
  .strict()
  .superRefine((snapshot, ctx) => {
    const seenEntities = new Set<string>();
    snapshot.contexts.forEach((c, idx) => {
      if (seenEntities.has(c.entity_id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["contexts", idx, "entity_id"],
          message: `Duplicate political context for entity_id "${c.entity_id}"`,
        });
      }
      seenEntities.add(c.entity_id);
    });

    const seenGoals = new Set<string>();
    snapshot.goals.forEach((g, idx) => {
      if (seenGoals.has(g.goal_id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["goals", idx, "goal_id"],
          message: `Duplicate policy goal_id "${g.goal_id}"`,
        });
      }
      seenGoals.add(g.goal_id);
    });
  });

export type PolicyMilestoneStatus = z.infer<typeof PolicyMilestoneStatusSchema>;
export type PolicyEvidenceStance = z.infer<typeof PolicyEvidenceStanceSchema>;
export type PolicyEvidenceCitation = z.infer<typeof PolicyEvidenceCitationSchema>;
export type PoliticalContext = z.infer<typeof PoliticalContextSchema>;
export type PolicyGoal = z.infer<typeof PolicyGoalSchema>;
export type PolicyContextSnapshot = z.infer<typeof PolicyContextSnapshotSchema>;
