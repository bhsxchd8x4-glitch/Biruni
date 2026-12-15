<script lang="ts">
  import type {
    AggregationMode,
    CountryMediaContext,
    Domain,
    IndicatorBreakdown,
    IndicatorSpec,
    MediaOutletRecord,
    MethodReliability,
    NormalizationMode,
    PolicyGoal,
    PoliticalContext,
    ScoreOutcome,
    TrendDirection,
    TrustTier,
  } from "@biruni/schema";
  import { fly, slide } from "svelte/transition";
  import MediaPressTab from "./MediaPressTab.svelte";
  import PolicyContextTab from "./PolicyContextTab.svelte";

  interface Props {
    name: string;
    id: string;
    region: string;
    outcome: ScoreOutcome | null;
    indicators: IndicatorSpec[];
    politicalContext?: PoliticalContext | null;
    policyGoals?: PolicyGoal[];
    mediaContext?: CountryMediaContext | null;
    mediaOutlets?: MediaOutletRecord[];
    normalization: NormalizationMode;
    aggregation: AggregationMode;
    onClose: () => void;
    onShareFocus: () => void;
    shareCopied: boolean;
  }

  let {
    name,
    id,
    region,
    outcome,
    indicators,
    politicalContext = null,
    policyGoals = [],
    mediaContext = null,
    mediaOutlets = [],
    normalization,
    aggregation,
    onClose,
    onShareFocus,
    shareCopied,
  }: Props = $props();

  type DrawerTab = "indicators" | "policy" | "media";
  let activeTab = $state<DrawerTab>("indicators");
  let expandedIds = $state<Record<string, boolean>>({});

  const DOMAIN_ORDER: readonly Domain[] = [
    "QualityOfLife",
    "Economy",
    "Ecology",
    "RuleOfLawAndMedia",
  ];

  const DOMAIN_LABELS: Record<Domain, string> = {
    QualityOfLife: "Quality of Life",
    Economy: "Economy",
    Ecology: "Ecology",
    RuleOfLawAndMedia: "Rule of Law & Media",
  };

  const groupedBreakdowns = $derived.by(() => {
    if (outcome?.type !== "Computed") return [];
    const byId = new Map<string, IndicatorBreakdown>();
    for (const b of outcome.score.breakdowns) {
      byId.set(b.indicator_id, b);
    }
    return DOMAIN_ORDER.map((domain) => {
      const rows = indicators
        .filter((spec) => spec.domain === domain)
        .map((spec) => ({ spec, breakdown: byId.get(spec.id) ?? null }))
        .filter((row): row is { spec: IndicatorSpec; breakdown: IndicatorBreakdown } => row.breakdown !== null);
      const domainScore = outcome.score.domain_scores[domain];
      return {
        domain,
        label: DOMAIN_LABELS[domain],
        domainScore: typeof domainScore === "number" ? domainScore : null,
        rows,
      };
    }).filter((g) => g.rows.length > 0);
  });

  const allExpanded = $derived(
    outcome?.type === "Computed" &&
      outcome.score.breakdowns.length > 0 &&
      outcome.score.breakdowns.every((b) => Boolean(expandedIds[b.indicator_id])),
  );

  function toggleRow(indicatorId: string): void {
    expandedIds = { ...expandedIds, [indicatorId]: !expandedIds[indicatorId] };
  }

  function toggleAllRows(): void {
    if (outcome?.type !== "Computed") return;
    const nextState = !allExpanded;
    const next: Record<string, boolean> = {};
    for (const b of outcome.score.breakdowns) {
      next[b.indicator_id] = nextState;
    }
    expandedIds = next;
  }

  function formatScore(value: number, mode: NormalizationMode): string {
    if (mode === "ZScore") {
      return `${value >= 0 ? "+" : ""}${value.toFixed(2)}σ`;
    }
    return value.toFixed(1);
  }

  function formatRawValue(value: number, unit: string): string {
    const abs = Math.abs(value);
    let num: string;
    if (abs >= 1000) {
      num = value.toLocaleString("en-US", { maximumFractionDigits: 0 });
    } else if (abs >= 10) {
      num = value.toLocaleString("en-US", { maximumFractionDigits: 1 });
    } else {
      num = value.toLocaleString("en-US", { maximumFractionDigits: 2 });
    }
    return `${num} ${unit}`;
  }

  function formatDelta(value: number | null): string {
    if (value === null) return "n/a";
    const sign = value > 0 ? "+" : "";
    const abs = Math.abs(value);
    if (abs >= 1000) return `${sign}${value.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
    if (abs >= 10) return `${sign}${value.toFixed(1)}`;
    return `${sign}${value.toFixed(2)}`;
  }

  function formatPct(ratio: number): string {
    return `${Math.round(ratio * 100)}%`;
  }

  function trendLabel(trend: TrendDirection): string {
    switch (trend) {
      case "Improving":
        return "↗ Improving";
      case "Declining":
        return "↘ Declining";
      case "Stable":
        return "→ Stable";
      case "Unknown":
        return "· Trend n/a";
    }
  }

  function trendArrow(trend: TrendDirection): string {
    switch (trend) {
      case "Improving":
        return "↗";
      case "Declining":
        return "↘";
      case "Stable":
        return "→";
      case "Unknown":
        return "·";
    }
  }

  function reliabilityLabel(rel: MethodReliability): string {
    switch (rel) {
      case "High":
        return "High reliability";
      case "Medium":
        return "Medium reliability";
      case "Experimental":
        return "Experimental";
    }
  }

  function trustTierLabel(tier: TrustTier | null): string {
    switch (tier) {
      case "AnchoredSnapshot":
        return "Tier 1 · Anchored Snapshot";
      case "SignedMultiSource":
        return "Tier 2 · Signed Multi-Source";
      case "ZkAttested":
        return "Tier 3 · Midnight ZK";
      case "Raw":
        return "Tier 0 · Raw";
      case null:
        return "No verified tier";
    }
  }

  function unitScopeLabel(scope: IndicatorSpec["unit_scope"]): string {
    switch (scope) {
      case "PerCapita":
        return "Per Capita";
      case "Aggregate":
        return "Aggregate";
      case "Ratio":
        return "Ratio";
      case "Index":
        return "Index";
    }
  }

  function polarityLabel(polarity: IndicatorSpec["polarity"]): string {
    switch (polarity.type) {
      case "HigherIsBetter":
        return "Higher is better";
      case "LowerIsBetter":
        return "Lower is better";
      case "TargetBand":
        return `Target band ${polarity.low}–${polarity.high}`;
    }
  }

  function insufficientReasonText(
    out: Extract<ScoreOutcome, { type: "InsufficientData" }>,
  ): string {
    switch (out.reason.type) {
      case "CoverageBelowThreshold":
        return `Weighted data coverage is ${formatPct(out.reason.actual)}, below the required ${formatPct(out.reason.required)} minimum threshold.`;
      case "NoValidClaims":
        return "No verified primary-source claims meet the active trust-tier filter in this snapshot.";
      case "AllWeightsZero":
        return "All active indicator weights are set to 0.0×.";
    }
  }

  const isCompact = $derived(typeof window !== "undefined" && window.innerWidth <= 768);
</script>

<aside
  class="drawer glass-panel"
  role="region"
  aria-label={`Glass-Box breakdown for ${name}`}
  transition:fly={{ x: isCompact ? 0 : 28, y: isCompact ? 32 : 0, duration: 180 }}
>
  <div class="sheet-handle mobile-only" aria-hidden="true"></div>

  <header class="drawer-head">
    <div class="identity">
      <div class="name-row">
        <h2>{name}</h2>
        <span class="iso-tag">{id}</span>
      </div>
      {#if region}
        <p class="region">{region}</p>
      {/if}
    </div>

    <div class="head-actions">
      <button
        type="button"
        class="icon-text-btn"
        class:copied={shareCopied}
        onclick={onShareFocus}
        title="Copy direct link to this country and active perspective"
      >
        {shareCopied ? "Copied" : "Link"}
      </button>
      <button
        type="button"
        class="close-btn"
        onclick={onClose}
        aria-label="Close country Glass-Box drawer"
      >
        ×
      </button>
    </div>
  </header>

  <div class="drawer-tabs" role="tablist" aria-label="Country inspection sections">
    <button
      type="button"
      role="tab"
      aria-selected={activeTab === "indicators"}
      class="drawer-tab-btn"
      class:active={activeTab === "indicators"}
      onclick={() => {
        activeTab = "indicators";
      }}
    >
      Indicators
    </button>
    <button
      type="button"
      role="tab"
      aria-selected={activeTab === "policy"}
      class="drawer-tab-btn"
      class:active={activeTab === "policy"}
      onclick={() => {
        activeTab = "policy";
      }}
    >
      Policy &amp; Context
      {#if policyGoals.length > 0}
        <span class="tab-count">{policyGoals.length}</span>
      {/if}
    </button>
    <button
      type="button"
      role="tab"
      aria-selected={activeTab === "media"}
      class="drawer-tab-btn"
      class:active={activeTab === "media"}
      onclick={() => {
        activeTab = "media";
      }}
    >
      Media &amp; Press
      {#if mediaOutlets.length > 0}
        <span class="tab-count">{mediaOutlets.length}</span>
      {/if}
    </button>
  </div>

  <div class="drawer-scroll">
    {#if activeTab === "policy"}
      <PolicyContextTab countryName={name} context={politicalContext} goals={policyGoals} />
    {:else if activeTab === "media"}
      <MediaPressTab countryName={name} {mediaContext} outlets={mediaOutlets} />
    {:else if outcome?.type === "Computed"}
      {@const coveredCount = outcome.score.breakdowns.filter((b) => b.raw_value !== null).length}

      <section class="summary-block">
        <div class="score-hero">
          <div class="score-left">
            <span class="score-caption">
              {normalization === "ZScore" ? "Composite Z-Score" : "Composite Score"}
            </span>
            <span class="score-big tabular">
              {formatScore(outcome.score.overall_score, normalization)}
            </span>
          </div>
          <span
            class="trend-pill"
            class:improving={outcome.score.overall_trend === "Improving"}
            class:declining={outcome.score.overall_trend === "Declining"}
          >
            {trendLabel(outcome.score.overall_trend)}
          </span>
        </div>

        <div class="meta-badges tabular">
          <div class="badge-box">
            <span class="badge-k">Coverage</span>
            <span class="badge-v">{formatPct(outcome.score.coverage_ratio)}</span>
          </div>
          <div class="badge-box">
            <span class="badge-k">Freshness</span>
            <span class="badge-v">{formatPct(outcome.score.freshness_score)}</span>
          </div>
          <div class="badge-box">
            <span class="badge-k">Indicators</span>
            <span class="badge-v">{coveredCount}/{outcome.score.breakdowns.length}</span>
          </div>
        </div>

        <p class="formula-note">
          Computed locally in MoonBit ·
          {normalization === "ZScore" ? "Z-Score (σ)" : "Anchored 0–100"} ·
          {aggregation === "Geometric" ? "Geometric mean (floor 1.0)" : "Weighted arithmetic mean"}
        </p>

        <div class="domain-grid tabular">
          {#each groupedBreakdowns as group (group.domain)}
            <div class="domain-card">
              <span class="domain-name">{group.label}</span>
              <span class="domain-val">
                {group.domainScore !== null ? formatScore(group.domainScore, normalization) : "n/a"}
              </span>
            </div>
          {/each}
        </div>
      </section>

      <section class="trace-section">
        <div class="trace-head">
          <h3>Glass-Box Calculation Trace</h3>
          <button type="button" class="text-btn" onclick={toggleAllRows}>
            {allExpanded ? "Collapse all" : "Expand all"}
          </button>
        </div>

        {#each groupedBreakdowns as group (group.domain)}
          <div class="domain-group">
            <h4>{group.label}</h4>

            {#each group.rows as { spec, breakdown } (spec.id)}
              {@const isOpen = Boolean(expandedIds[spec.id])}
              {@const hasData = breakdown.raw_value !== null && breakdown.normalized_score !== null}

              <article class="ind-card" class:missing={!hasData}>
                <button
                  type="button"
                  class="ind-summary"
                  aria-expanded={isOpen}
                  onclick={() => toggleRow(spec.id)}
                >
                  <div class="ind-main">
                    <div class="ind-title-row">
                      <span class="ind-name">{spec.label}</span>
                      <span class="chevron" class:open={isOpen} aria-hidden="true">▾</span>
                    </div>
                    <div class="ind-sub tabular">
                      {#if hasData && breakdown.raw_value !== null}
                        <span class="raw-val">
                          {formatRawValue(breakdown.raw_value, spec.unit)}
                        </span>
                        {#if breakdown.observed_year !== null}
                          <span class="year-tag">{breakdown.observed_year}</span>
                        {/if}
                      {:else}
                        <span class="missing-tag">Missing (not imputed)</span>
                      {/if}
                    </div>
                  </div>

                  <div class="ind-right tabular">
                    <span class="norm-score">
                      {breakdown.normalized_score !== null
                        ? formatScore(breakdown.normalized_score, normalization)
                        : "—"}
                    </span>
                    <span class="eff-weight">
                      wt {formatPct(breakdown.effective_weight)}
                      {#if hasData}
                        <span
                          class="mini-trend"
                          class:improving={breakdown.trend === "Improving"}
                          class:declining={breakdown.trend === "Declining"}
                          title={trendLabel(breakdown.trend)}
                        >
                          {trendArrow(breakdown.trend)}
                        </span>
                      {/if}
                    </span>
                  </div>
                </button>

                {#if isOpen}
                  <div class="ind-details" transition:slide={{ duration: 150 }}>
                    <div class="tag-strip">
                      <span class="tag tag-scope">{unitScopeLabel(spec.unit_scope)}</span>
                      <span
                        class="tag"
                        class:tag-high={spec.reliability === "High"}
                        class:tag-med={spec.reliability === "Medium"}
                        class:tag-exp={spec.reliability === "Experimental"}
                      >
                        {reliabilityLabel(spec.reliability)}
                      </span>
                      <span class="tag tag-tier">
                        {trustTierLabel(breakdown.highest_trust_tier)}
                      </span>
                    </div>

                    <dl class="trace-kv tabular">
                      <div>
                        <dt>Polarity &amp; Scale</dt>
                        <dd>{polarityLabel(spec.polarity)} · {spec.transform}</dd>
                      </div>
                      {#if normalization === "ZScore"}
                        <div>
                          <dt>Reference μ / σ</dt>
                          <dd>
                            μ {spec.reference_mean.toLocaleString("en-US", { maximumFractionDigits: 2 })} ·
                            σ {spec.reference_stddev.toLocaleString("en-US", { maximumFractionDigits: 2 })}
                          </dd>
                        </div>
                      {:else}
                        <div>
                          <dt>Anchor Range</dt>
                          <dd>
                            {spec.anchor_min.toLocaleString("en-US", { maximumFractionDigits: 2 })} –
                            {spec.anchor_max.toLocaleString("en-US", { maximumFractionDigits: 2 })} {spec.unit}
                          </dd>
                        </div>
                      {/if}
                      <div>
                        <dt>Trend Δ (3y / 5y)</dt>
                        <dd>
                          {formatDelta(breakdown.delta_3y)} / {formatDelta(breakdown.delta_5y)} ({breakdown.trend})
                        </dd>
                      </div>
                      <div>
                        <dt>Freshness &amp; Eff. Weight</dt>
                        <dd>
                          {formatPct(breakdown.freshness_factor)} · {(breakdown.effective_weight * 100).toFixed(1)}%
                        </dd>
                      </div>
                      <div>
                        <dt>Publisher &amp; License</dt>
                        <dd>{spec.publisher} ({spec.license})</dd>
                      </div>
                    </dl>

                    <div class="proof-links">
                      <a
                        class="source-link"
                        href={spec.methodology_url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Methodology ↗
                      </a>

                      {#each breakdown.proofs as proof, idx (`${spec.id}-p-${idx}`)}
                        {#if proof.payload.type === "SourceUrlHash"}
                          <a
                            class="source-link"
                            href={proof.payload.source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={`Fetched ${proof.payload.fetched_at_utc} · SHA-256 ${proof.payload.payload_sha256}`}
                          >
                            Primary Source ↗
                            <span class="hash-chip">{proof.payload.payload_sha256.slice(0, 8)}</span>
                          </a>
                        {/if}
                      {/each}
                    </div>
                  </div>
                {/if}
              </article>
            {/each}
          </div>
        {/each}
      </section>
    {:else if outcome?.type === "InsufficientData"}
      <section class="insuf-panel">
        <div class="insuf-header">
          <span class="hatch-pill" aria-hidden="true"></span>
          <h3>Insufficient Data</h3>
        </div>
        <p class="insuf-text">{insufficientReasonText(outcome)}</p>
        <p class="anti-bias-note">
          <strong>Anti-bias guarantee (OBL-03):</strong> Biruni never imputes missing indicators as
          <code>0</code> or global averages. Countries below the coverage threshold remain explicitly
          hatched on the map.
        </p>
      </section>
    {:else}
      <section class="insuf-panel">
        <p class="insuf-text">No snapshot entry found for {id}.</p>
      </section>
    {/if}
  </div>
</aside>

<style>
  .drawer {
    position: absolute;
    top: 14px;
    right: 14px;
    bottom: 42px;
    z-index: 26;
    width: 404px;
    max-width: calc(100vw - 28px);
    display: flex;
    flex-direction: column;
    border-radius: var(--radius-lg);
    border-color: var(--border-gold);
    overflow: hidden;
  }

  .sheet-handle {
    width: 38px;
    height: 4px;
    border-radius: 999px;
    background: rgba(148, 163, 184, 0.35);
    margin: 8px auto 2px;
    flex-shrink: 0;
  }

  .mobile-only {
    display: none;
  }

  .drawer-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 10px;
    padding: 14px 16px 12px;
    border-bottom: 1px solid var(--border-subtle);
    flex-shrink: 0;
  }

  .identity {
    min-width: 0;
  }

  .name-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .drawer-head h2 {
    margin: 0;
    font-size: 1.05rem;
    font-weight: 700;
    color: var(--text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .iso-tag {
    font-family: var(--font-mono);
    font-size: 0.7rem;
    color: var(--accent-gold);
    background: rgba(217, 171, 86, 0.14);
    border: 1px solid rgba(217, 171, 86, 0.3);
    padding: 1px 6px;
    border-radius: 5px;
    flex-shrink: 0;
  }

  .region {
    margin: 3px 0 0;
    font-size: 0.74rem;
    color: var(--text-muted);
  }

  .head-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  .icon-text-btn {
    appearance: none;
    border: 1px solid var(--border-subtle);
    background: rgba(148, 163, 184, 0.08);
    color: var(--text-secondary);
    font-family: var(--font-sans);
    font-size: 0.72rem;
    padding: 4px 9px;
    border-radius: 7px;
    cursor: pointer;
  }

  .icon-text-btn:hover {
    color: var(--text-primary);
    background: rgba(148, 163, 184, 0.16);
  }

  .icon-text-btn.copied {
    color: var(--accent-teal);
    border-color: rgba(79, 209, 181, 0.45);
  }

  .close-btn {
    appearance: none;
    border: 1px solid var(--border-subtle);
    background: rgba(148, 163, 184, 0.08);
    color: var(--text-secondary);
    width: 28px;
    height: 28px;
    border-radius: 7px;
    cursor: pointer;
    font-size: 1.05rem;
    line-height: 1;
    display: grid;
    place-items: center;
  }

  .close-btn:hover {
    color: var(--text-primary);
    background: rgba(148, 163, 184, 0.18);
  }

  .drawer-scroll {
    flex: 1 1 auto;
    overflow-y: auto;
    padding: 14px 16px 18px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .summary-block {
    display: flex;
    flex-direction: column;
    gap: 11px;
  }

  .score-hero {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 10px;
  }

  .score-left {
    display: flex;
    flex-direction: column;
  }

  .score-caption {
    font-size: 0.67rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--text-muted);
  }

  .score-big {
    font-size: 2rem;
    font-weight: 700;
    letter-spacing: -0.03em;
    line-height: 1.05;
    color: var(--text-primary);
    margin-top: 2px;
  }

  .trend-pill {
    font-size: 0.76rem;
    font-weight: 600;
    color: var(--text-secondary);
    padding: 4px 10px;
    border-radius: 999px;
    background: rgba(148, 163, 184, 0.12);
    border: 1px solid var(--border-subtle);
  }

  .trend-pill.improving {
    color: var(--accent-teal);
    background: rgba(79, 209, 181, 0.12);
    border-color: rgba(79, 209, 181, 0.3);
  }

  .trend-pill.declining {
    color: var(--accent-warn);
    background: rgba(217, 130, 86, 0.14);
    border-color: rgba(217, 130, 86, 0.32);
  }

  .meta-badges {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }

  .badge-box {
    padding: 8px 10px;
    border-radius: var(--radius-sm);
    background: rgba(7, 14, 24, 0.55);
    border: 1px solid var(--border-subtle);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .badge-k {
    font-size: 0.63rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--text-muted);
  }

  .badge-v {
    font-size: 0.88rem;
    font-weight: 600;
    color: var(--text-primary);
  }

  .formula-note {
    margin: 0;
    font-size: 0.7rem;
    color: var(--text-muted);
    line-height: 1.35;
  }

  .domain-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 7px;
  }

  .domain-card {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 6px;
    padding: 7px 9px;
    border-radius: 8px;
    background: rgba(148, 163, 184, 0.06);
    border: 1px solid var(--border-subtle);
  }

  .domain-name {
    font-size: 0.7rem;
    color: var(--text-secondary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .domain-val {
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--accent-gold);
    flex-shrink: 0;
  }

  .trace-section {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding-top: 12px;
    border-top: 1px solid var(--border-subtle);
  }

  .trace-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }

  .trace-head h3 {
    margin: 0;
    font-size: 0.8rem;
    font-weight: 600;
    letter-spacing: 0.03em;
    color: var(--text-primary);
  }

  .text-btn {
    appearance: none;
    border: none;
    background: transparent;
    color: var(--accent-teal);
    font-family: var(--font-sans);
    font-size: 0.72rem;
    font-weight: 500;
    cursor: pointer;
    padding: 2px 4px;
  }

  .text-btn:hover {
    text-decoration: underline;
  }

  .domain-group {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .domain-group h4 {
    margin: 0;
    font-size: 0.65rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--accent-gold);
  }

  .ind-card {
    border-radius: 9px;
    border: 1px solid var(--border-subtle);
    background: rgba(7, 14, 24, 0.48);
    overflow: hidden;
  }

  .ind-card.missing {
    opacity: 0.76;
    border-style: dashed;
  }

  .ind-summary {
    width: 100%;
    appearance: none;
    border: none;
    background: transparent;
    color: inherit;
    text-align: left;
    padding: 9px 10px;
    cursor: pointer;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    font-family: var(--font-sans);
  }

  .ind-summary:hover {
    background: rgba(148, 163, 184, 0.07);
  }

  .ind-main {
    min-width: 0;
    flex: 1 1 auto;
  }

  .ind-title-row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .ind-name {
    font-size: 0.76rem;
    font-weight: 600;
    color: var(--text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .chevron {
    font-size: 0.7rem;
    color: var(--text-muted);
    transition: transform 0.15s ease;
    flex-shrink: 0;
  }

  .chevron.open {
    transform: rotate(180deg);
    color: var(--accent-gold);
  }

  .ind-sub {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 3px;
    font-size: 0.7rem;
    color: var(--text-secondary);
  }

  .year-tag {
    font-family: var(--font-mono);
    font-size: 0.64rem;
    color: var(--text-muted);
    background: rgba(148, 163, 184, 0.1);
    padding: 0 5px;
    border-radius: 4px;
  }

  .missing-tag {
    color: var(--text-muted);
    font-style: italic;
  }

  .ind-right {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 2px;
    flex-shrink: 0;
  }

  .norm-score {
    font-size: 0.86rem;
    font-weight: 700;
    color: var(--text-primary);
  }

  .eff-weight {
    font-size: 0.66rem;
    color: var(--text-muted);
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .mini-trend.improving {
    color: var(--accent-teal);
  }

  .mini-trend.declining {
    color: var(--accent-warn);
  }

  .ind-details {
    padding: 9px 10px 10px;
    border-top: 1px solid var(--border-subtle);
    background: rgba(5, 10, 18, 0.55);
    display: flex;
    flex-direction: column;
    gap: 9px;
  }

  .tag-strip {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
  }

  .tag {
    font-size: 0.63rem;
    font-weight: 500;
    padding: 2px 6px;
    border-radius: 5px;
    border: 1px solid var(--border-subtle);
    color: var(--text-secondary);
    background: rgba(148, 163, 184, 0.08);
  }

  .tag-high {
    color: var(--accent-teal);
    border-color: rgba(79, 209, 181, 0.3);
    background: rgba(79, 209, 181, 0.08);
  }

  .tag-med {
    color: var(--accent-gold);
    border-color: rgba(217, 171, 86, 0.32);
    background: rgba(217, 171, 86, 0.08);
  }

  .tag-exp {
    color: var(--accent-warn);
    border-color: rgba(217, 130, 86, 0.35);
    background: rgba(217, 130, 86, 0.1);
  }

  .tag-tier {
    color: #93c5fd;
    border-color: rgba(147, 197, 253, 0.28);
    background: rgba(59, 130, 246, 0.1);
  }

  .trace-kv {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .trace-kv div {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 10px;
    font-size: 0.69rem;
  }

  .trace-kv dt {
    color: var(--text-muted);
    flex-shrink: 0;
  }

  .trace-kv dd {
    margin: 0;
    color: var(--text-secondary);
    text-align: right;
  }

  .proof-links {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding-top: 4px;
  }

  .source-link {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 0.68rem;
    font-weight: 500;
    color: var(--accent-teal);
    text-decoration: none;
    padding: 3px 8px;
    border-radius: 6px;
    background: rgba(79, 209, 181, 0.08);
    border: 1px solid rgba(79, 209, 181, 0.24);
  }

  .source-link:hover {
    background: rgba(79, 209, 181, 0.16);
    text-decoration: underline;
  }

  .hash-chip {
    font-family: var(--font-mono);
    font-size: 0.62rem;
    color: var(--text-secondary);
    background: rgba(7, 14, 24, 0.65);
    padding: 1px 4px;
    border-radius: 4px;
  }

  .insuf-panel {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 6px 2px;
  }

  .insuf-header {
    display: flex;
    align-items: center;
    gap: 9px;
  }

  .insuf-header h3 {
    margin: 0;
    font-size: 0.95rem;
    color: var(--text-primary);
  }

  .hatch-pill {
    width: 24px;
    height: 15px;
    border-radius: 4px;
    border: 1px solid rgba(148, 163, 184, 0.45);
    background-color: #162233;
    background-image: repeating-linear-gradient(
      -45deg,
      rgba(148, 168, 194, 0.6) 0px,
      rgba(148, 168, 194, 0.6) 2px,
      transparent 2px,
      transparent 6px
    );
  }

  .insuf-text,
  .anti-bias-note {
    margin: 0;
    font-size: 0.78rem;
    line-height: 1.48;
    color: var(--text-secondary);
  }

  .anti-bias-note {
    padding: 10px 12px;
    border-radius: var(--radius-sm);
    background: rgba(217, 171, 86, 0.08);
    border: 1px solid var(--border-gold);
  }

  .anti-bias-note code {
    font-family: var(--font-mono);
    color: var(--accent-gold);
  }

  .drawer-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 8px 14px;
    border-bottom: 1px solid var(--border-subtle);
    background: rgba(5, 11, 20, 0.5);
    flex-shrink: 0;
  }

  .drawer-tab-btn {
    appearance: none;
    border: 1px solid var(--border-subtle);
    background: rgba(148, 163, 184, 0.06);
    color: var(--text-secondary);
    padding: 5px 10px;
    border-radius: 7px;
    font-size: 0.73rem;
    font-weight: 500;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    transition: background 120ms ease, border-color 120ms ease, color 120ms ease;
  }

  .drawer-tab-btn:hover {
    color: var(--text-primary);
    border-color: rgba(217, 171, 86, 0.4);
  }

  .drawer-tab-btn.active {
    background: rgba(217, 171, 86, 0.15);
    border-color: var(--border-gold);
    color: var(--text-primary);
  }

  .tab-count {
    font-family: var(--font-mono);
    font-size: 0.63rem;
    padding: 1px 5px;
    border-radius: 999px;
    background: rgba(79, 209, 181, 0.16);
    color: var(--accent-teal);
  }

  @media (max-width: 1180px) {
    .drawer {
      top: 130px;
      width: 368px;
    }
  }

  @media (max-width: 768px) {
    .mobile-only {
      display: block;
    }

    .drawer {
      top: auto;
      left: 0;
      right: 0;
      bottom: 0;
      width: 100%;
      max-width: none;
      max-height: 72vh;
      border-radius: 18px 18px 0 0;
      border-left: none;
      border-right: none;
      border-bottom: none;
      z-index: 35;
    }
  }
</style>
