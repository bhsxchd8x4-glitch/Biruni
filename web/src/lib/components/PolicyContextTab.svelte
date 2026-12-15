<script lang="ts">
  import type { PolicyGoal, PolicyMilestoneStatus, PoliticalContext } from "@biruni/schema";
  import { i18n } from "../i18n/store.svelte";

  interface Props {
    countryName: string;
    context: PoliticalContext | null;
    goals: PolicyGoal[];
  }

  let { countryName, context, goals }: Props = $props();

  function statusLabel(status: PolicyMilestoneStatus): string {
    switch (status) {
      case "Declared":
        return i18n.m.policy.statusDeclared;
      case "Legislated":
        return i18n.m.policy.statusLegislated;
      case "InProgress":
        return i18n.m.policy.statusInProgress;
      case "MetricMet":
        return i18n.m.policy.statusMetricMet;
      case "MetricMissed":
        return i18n.m.policy.statusMetricMissed;
    }
  }

  function statusTone(status: PolicyMilestoneStatus): "ok" | "mid" | "warn" | "bad" {
    switch (status) {
      case "MetricMet":
        return "ok";
      case "Legislated":
      case "InProgress":
        return "mid";
      case "Declared":
        return "warn";
      case "MetricMissed":
        return "bad";
    }
  }
</script>

<div class="policy-tab">
  <section class="panel-box">
    <div class="section-head">
      <h3>{i18n.m.policy.contextTitle}</h3>
      {#if context}
        <a
          class="wiki-link mono"
          href={context.wikidata_url}
          target="_blank"
          rel="noopener noreferrer"
          title={i18n.m.policy.wikidataTitle}
        >
          Wikidata {context.wikidata_qid} ↗
        </a>
      {/if}
    </div>

    {#if context}
      <dl class="meta-grid">
        <div>
          <dt>{i18n.m.policy.system}</dt>
          <dd dir="auto">{context.government_form ?? i18n.m.policy.systemFallback}</dd>
        </div>
        <div>
          <dt>{i18n.m.policy.headOfState}</dt>
          <dd dir="auto">{context.head_of_state ?? "—"}</dd>
        </div>
        <div>
          <dt>{i18n.m.policy.headOfGovernment}</dt>
          <dd dir="auto">{context.head_of_government ?? "—"}</dd>
        </div>
      </dl>

      {#if context.memberships.length > 0}
        <div class="memberships-block">
          <span class="sub-label">{i18n.m.policy.memberships}</span>
          <div class="chip-row">
            {#each context.memberships as org (org)}
              <span class="org-chip">{org}</span>
            {/each}
          </div>
        </div>
      {/if}

      <p class="source-foot mono">
        {i18n.m.policy.sourceFoot(context.fetched_at_utc.slice(0, 10))}
      </p>
    {:else}
      <p class="empty-copy">
        {i18n.m.policy.noContext(countryName)}
      </p>
    {/if}
  </section>

  <section class="panel-box">
    <div class="section-head">
      <h3>{i18n.m.policy.trackerTitle(goals.length)}</h3>
      <span class="neutral-tag mono">{i18n.m.policy.nonScored}</span>
    </div>

    <p class="guardrail-note">
      {i18n.m.policy.guardrailNote}
    </p>

    {#if goals.length === 0}
      <p class="empty-copy">
        {i18n.m.policy.noGoals(countryName)}
      </p>
    {:else}
      <div class="goals-list">
        {#each goals as goal (goal.goal_id)}
          {@const tone = statusTone(goal.status)}
          {@const supporting = goal.evidence.filter((e) => e.stance === "supporting")}
          {@const critical = goal.evidence.filter((e) => e.stance === "critical")}
          {@const contextual = goal.evidence.filter((e) => e.stance === "contextual")}

          <article class="goal-card">
            <div class="goal-top">
              <span class="goal-domain mono">{i18n.m.domains[goal.domain]} · <span dir="ltr">{goal.declared_year} → {goal.target_year}</span></span>
              <span
                class="milestone-badge mono"
                class:tone-ok={tone === "ok"}
                class:tone-mid={tone === "mid"}
                class:tone-warn={tone === "warn"}
                class:tone-bad={tone === "bad"}
              >
                {statusLabel(goal.status)}
              </span>
            </div>

            <h4 class="goal-title" dir="auto">{goal.title}</h4>

            <dl class="metric-compare">
              <div>
                <dt>{i18n.m.policy.targetLabel(goal.target_metric_label)}</dt>
                <dd dir="auto">{goal.target_value_display}</dd>
              </div>
              <div>
                <dt>{i18n.m.policy.measuredLabel}</dt>
                <dd class="measured" dir="auto">{goal.measured_value_display ?? i18n.m.policy.noMeasurement}</dd>
              </div>
            </dl>

            <a
              class="official-link"
              href={goal.official_source_url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {i18n.m.policy.officialSource}
            </a>

            {#if supporting.length > 0 || critical.length > 0 || contextual.length > 0}
              <div class="evidence-columns">
                {#if supporting.length > 0}
                  <div class="ev-col ev-pro">
                    <span class="ev-heading mono">{i18n.m.policy.supportingHeading}</span>
                    {#each supporting as item, idx (`pro-${idx}`)}
                      <div class="ev-item">
                        <p dir="auto">{item.summary}</p>
                        <a
                          href={item.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          class="ev-src"
                        >
                          {item.publisher} ({item.published_year}) ↗
                        </a>
                      </div>
                    {/each}
                  </div>
                {/if}

                {#if critical.length > 0}
                  <div class="ev-col ev-con">
                    <span class="ev-heading mono">{i18n.m.policy.criticalHeading}</span>
                    {#each critical as item, idx (`con-${idx}`)}
                      <div class="ev-item">
                        <p dir="auto">{item.summary}</p>
                        <a
                          href={item.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          class="ev-src"
                        >
                          {item.publisher} ({item.published_year}) ↗
                        </a>
                      </div>
                    {/each}
                  </div>
                {/if}
              </div>

              {#if contextual.length > 0}
                <div class="ev-col ev-ctx">
                  <span class="ev-heading mono">{i18n.m.policy.contextualHeading}</span>
                  {#each contextual as item, idx (`ctx-${idx}`)}
                    <div class="ev-item">
                      <p dir="auto">{item.summary}</p>
                      <a
                        href={item.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        class="ev-src"
                      >
                        {item.publisher} ({item.published_year}) ↗
                      </a>
                    </div>
                  {/each}
                </div>
              {/if}
            {/if}
          </article>
        {/each}
      </div>
    {/if}
  </section>
</div>

<style>
  .policy-tab {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .panel-box {
    padding: 12px;
    border-radius: var(--radius-sm);
    background: rgba(7, 14, 24, 0.56);
    border: 1px solid var(--border-subtle);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .section-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .section-head h3 {
    margin: 0;
    font-size: 0.72rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--accent-gold);
  }

  .mono {
    font-family: var(--font-mono);
  }

  .wiki-link {
    font-size: 0.66rem;
    color: var(--accent-teal);
    text-decoration: none;
  }

  .wiki-link:hover {
    text-decoration: underline;
  }

  .neutral-tag {
    font-size: 0.62rem;
    padding: 2px 6px;
    border-radius: 999px;
    border: 1px solid var(--border-subtle);
    color: var(--text-muted);
    background: rgba(148, 163, 184, 0.08);
  }

  .meta-grid {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .meta-grid div {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .meta-grid dt {
    font-size: 0.65rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--text-muted);
  }

  .meta-grid dd {
    margin: 0;
    font-size: 0.78rem;
    color: var(--text-primary);
  }

  .memberships-block {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .sub-label {
    font-size: 0.65rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--text-muted);
  }

  .chip-row {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
  }

  .org-chip {
    font-size: 0.67rem;
    font-family: var(--font-mono);
    padding: 2px 7px;
    border-radius: 6px;
    border: 1px solid rgba(79, 209, 181, 0.35);
    background: rgba(79, 209, 181, 0.1);
    color: var(--accent-teal);
  }

  .source-foot {
    margin: 0;
    font-size: 0.63rem;
    color: var(--text-muted);
  }

  .guardrail-note {
    margin: 0;
    font-size: 0.71rem;
    line-height: 1.45;
    color: var(--text-muted);
    padding: 7px 9px;
    border-radius: 7px;
    background: rgba(217, 171, 86, 0.06);
    border: 1px solid rgba(217, 171, 86, 0.22);
  }

  .empty-copy {
    margin: 0;
    font-size: 0.75rem;
    line-height: 1.48;
    color: var(--text-muted);
  }

  .goals-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .goal-card {
    padding: 10px 11px;
    border-radius: 8px;
    background: rgba(5, 11, 20, 0.62);
    border: 1px solid var(--border-subtle);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .goal-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .goal-domain {
    font-size: 0.64rem;
    color: var(--text-muted);
  }

  .milestone-badge {
    font-size: 0.62rem;
    padding: 2px 7px;
    border-radius: 999px;
    border: 1px solid var(--border-subtle);
  }

  .milestone-badge.tone-ok {
    border-color: rgba(79, 209, 181, 0.5);
    background: rgba(79, 209, 181, 0.14);
    color: var(--accent-teal);
  }

  .milestone-badge.tone-mid {
    border-color: rgba(217, 171, 86, 0.5);
    background: rgba(217, 171, 86, 0.14);
    color: var(--accent-gold);
  }

  .milestone-badge.tone-warn {
    border-color: rgba(148, 163, 184, 0.45);
    background: rgba(148, 163, 184, 0.12);
    color: var(--text-secondary);
  }

  .milestone-badge.tone-bad {
    border-color: rgba(248, 113, 113, 0.55);
    background: rgba(248, 113, 113, 0.16);
    color: #f87171;
  }

  .goal-title {
    margin: 0;
    font-size: 0.8rem;
    line-height: 1.35;
    color: var(--text-primary);
  }

  .metric-compare {
    margin: 0;
    display: grid;
    grid-template-columns: 1fr;
    gap: 6px;
    padding: 7px 9px;
    border-radius: 6px;
    background: rgba(148, 163, 184, 0.06);
  }

  .metric-compare dt {
    font-size: 0.63rem;
    color: var(--text-muted);
  }

  .metric-compare dd {
    margin: 2px 0 0;
    font-size: 0.74rem;
    color: var(--text-primary);
    font-weight: 500;
  }

  .metric-compare dd.measured {
    color: var(--accent-teal);
  }

  .official-link {
    font-size: 0.68rem;
    color: var(--accent-gold);
    text-decoration: none;
  }

  .official-link:hover {
    text-decoration: underline;
  }

  .evidence-columns {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .ev-col {
    padding: 7px 9px;
    border-radius: 7px;
    border: 1px solid var(--border-subtle);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .ev-pro {
    border-inline-start: 2px solid rgba(79, 209, 181, 0.65);
    background: rgba(79, 209, 181, 0.05);
  }

  .ev-con {
    border-inline-start: 2px solid rgba(248, 113, 113, 0.65);
    background: rgba(248, 113, 113, 0.05);
  }

  .ev-ctx {
    border-inline-start: 2px solid rgba(148, 163, 184, 0.55);
    background: rgba(148, 163, 184, 0.05);
  }

  .ev-heading {
    font-size: 0.62rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--text-muted);
  }

  .ev-item p {
    margin: 0 0 3px;
    font-size: 0.72rem;
    line-height: 1.42;
    color: var(--text-secondary);
  }

  .ev-src {
    font-size: 0.66rem;
    color: var(--accent-teal);
    text-decoration: none;
  }

  .ev-src:hover {
    text-decoration: underline;
  }
</style>
