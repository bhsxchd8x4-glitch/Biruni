<script lang="ts">
  import type {
    BridgingClaimRecord,
    BridgingConsensusStatus,
    BridgingVoteDirection,
    CountryMediaContext,
    MediaOutletRecord,
    OwnershipModel,
    RsfSubIndexValue,
    TransparencyCheckStatus,
    TransparencyCriterion,
  } from "@biruni/schema";
  import { deriveBrowserNullifierPreview } from "../core/verifier-port";
  import { i18n } from "../i18n/store.svelte";

  interface Props {
    countryName: string;
    mediaContext: CountryMediaContext | null;
    outlets: MediaOutletRecord[];
    bridgingClaims?: BridgingClaimRecord[];
  }

  let { countryName, mediaContext, outlets, bridgingClaims = [] }: Props = $props();

  let previewClaimId = $state<string | null>(null);
  let previewSecret = $state<string>("biruni-demo-witness");
  let previewDirection = $state<BridgingVoteDirection>("helpful");
  let previewNullifier = $state<string | null>(null);

  $effect(() => {
    const cid = previewClaimId;
    const secret = previewSecret.trim();
    if (!cid || !secret) {
      previewNullifier = null;
      return;
    }
    let stale = false;
    deriveBrowserNullifierPreview(cid, secret).then((hash) => {
      if (!stale) previewNullifier = hash;
    });
    return () => {
      stale = true;
    };
  });

  function bridgingStatusLabel(status: BridgingConsensusStatus): string {
    switch (status) {
      case "bridging_consensus_helpful":
        return i18n.m.media.bridgingStatusHelpful;
      case "bridging_consensus_disputed":
        return i18n.m.media.bridgingStatusDisputed;
      case "polarized_no_consensus":
        return i18n.m.media.bridgingStatusPolarized;
      case "insufficient_votes":
        return i18n.m.media.bridgingStatusInsufficient;
    }
  }

  function bridgingStatusTone(status: BridgingConsensusStatus): "ok" | "bad" | "warn" | "muted" {
    switch (status) {
      case "bridging_consensus_helpful":
        return "ok";
      case "bridging_consensus_disputed":
        return "bad";
      case "polarized_no_consensus":
        return "warn";
      case "insufficient_votes":
        return "muted";
    }
  }

  const dimensions = $derived.by(() => {
    if (!mediaContext) return [];
    const rows: Array<{
      key: string;
      label: string;
      hint: string;
      data: RsfSubIndexValue | null;
    }> = [
      {
        key: "political",
        label: i18n.m.media.dimPolitical,
        hint: i18n.m.media.dimPoliticalHint,
        data: mediaContext.political,
      },
      {
        key: "economic",
        label: i18n.m.media.dimEconomic,
        hint: i18n.m.media.dimEconomicHint,
        data: mediaContext.economic,
      },
      {
        key: "legislative",
        label: i18n.m.media.dimLegislative,
        hint: i18n.m.media.dimLegislativeHint,
        data: mediaContext.legislative,
      },
      {
        key: "social",
        label: i18n.m.media.dimSocial,
        hint: i18n.m.media.dimSocialHint,
        data: mediaContext.social,
      },
      {
        key: "safety",
        label: i18n.m.media.dimSafety,
        hint: i18n.m.media.dimSafetyHint,
        data: mediaContext.safety,
      },
    ];
    return rows;
  });

  function barTone(score: number): "high" | "mid" | "low" {
    if (score >= 75) return "high";
    if (score >= 50) return "mid";
    return "low";
  }

  function ownershipLabel(model: OwnershipModel): string {
    switch (model) {
      case "public_service":
        return i18n.m.media.modelPublicService;
      case "nonprofit_foundation":
        return i18n.m.media.modelNonprofit;
      case "cooperative_reader_funded":
        return i18n.m.media.modelCooperative;
      case "commercial_private":
        return i18n.m.media.modelCommercial;
      case "state_owned":
        return i18n.m.media.modelStateOwned;
    }
  }

  function statusLabel(status: TransparencyCheckStatus): string {
    switch (status) {
      case "verified":
        return i18n.m.media.statusVerified;
      case "partial":
        return i18n.m.media.statusPartial;
      case "not_published":
        return i18n.m.media.statusNotPublished;
    }
  }

  function outletCriteriaList(
    outlet: MediaOutletRecord,
  ): Array<{ key: string; label: string; item: TransparencyCriterion }> {
    return [
      {
        key: "ownership",
        label: i18n.m.media.critOwnership,
        item: outlet.criteria.ownership_disclosure,
      },
      {
        key: "corrections",
        label: i18n.m.media.critCorrections,
        item: outlet.criteria.corrections_policy,
      },
      {
        key: "charter",
        label: i18n.m.media.critCharter,
        item: outlet.criteria.editorial_charter,
      },
      {
        key: "sources",
        label: i18n.m.media.critSources,
        item: outlet.criteria.primary_source_linking,
      },
    ];
  }

  function countVerified(outlet: MediaOutletRecord): number {
    const vals = Object.values(outlet.criteria);
    return vals.filter((c) => c.status === "verified").length;
  }
</script>

<div class="media-tab">
  <section class="panel-box">
    <div class="section-head">
      <h3>{i18n.m.media.rsfTitle}</h3>
      {#if mediaContext}
        <a
          class="ext-link mono"
          href={mediaContext.source_url}
          target="_blank"
          rel="noopener noreferrer"
        >
          RSF {mediaContext.rsf_year} ↗
        </a>
      {/if}
    </div>

    {#if mediaContext}
      <p class="sub-copy">
        {i18n.m.media.rsfIntro}
      </p>

      <div class="dim-list">
        {#each dimensions as dim (dim.key)}
          <div class="dim-row">
            <div class="dim-top">
              <div>
                <span class="dim-label">{dim.label}</span>
                <span class="dim-hint">{dim.hint}</span>
              </div>
              <span class="dim-val mono" dir="ltr">
                {dim.data ? dim.data.score.toFixed(1) : "n/a"}
              </span>
            </div>
            {#if dim.data}
              {@const tone = barTone(dim.data.score)}
              <div class="bar-track" aria-hidden="true">
                <div
                  class="bar-fill"
                  class:tone-high={tone === "high"}
                  class:tone-mid={tone === "mid"}
                  class:tone-low={tone === "low"}
                  style={`width: ${Math.max(2, Math.min(100, dim.data.score))}%`}
                ></div>
              </div>
            {/if}
          </div>
        {/each}
      </div>
    {:else}
      <p class="empty-copy">
        {i18n.m.media.noRsf(countryName)}
      </p>
    {/if}
  </section>

  <section class="panel-box">
    <div class="section-head">
      <h3>{i18n.m.media.bridgingTitle(bridgingClaims.length)}</h3>
      <span class="neutral-tag mono">{i18n.m.media.nonScored}</span>
    </div>

    <p class="guardrail-note">
      {i18n.m.media.bridgingGuardrail}
    </p>

    {#if bridgingClaims.length === 0}
      <p class="empty-copy">
        {i18n.m.media.bridgingNoClaims(countryName)}
      </p>
    {:else}
      <div class="claim-list">
        {#each bridgingClaims as claim (claim.claim_id)}
          {@const tone = bridgingStatusTone(claim.consensus_status)}
          {@const isPreviewOpen = previewClaimId === claim.claim_id}
          <article class="claim-card">
            <div class="claim-top">
              <span
                class="claim-badge mono"
                class:tone-ok={tone === "ok"}
                class:tone-bad={tone === "bad"}
                class:tone-warn={tone === "warn"}
                class:tone-muted={tone === "muted"}
              >
                {bridgingStatusLabel(claim.consensus_status)}
              </span>
              <span
                class="mode-chip mono"
                class:mode-live={claim.verification_mode === "onchain_indexer"}
              >
                {claim.verification_mode === "onchain_indexer"
                  ? i18n.m.media.bridgingModeLive
                  : i18n.m.media.bridgingModeSim}
              </span>
            </div>

            <h4 class="claim-title" dir="auto">{claim.article_title}</h4>
            <p class="claim-summary" dir="auto">{claim.claim_summary}</p>

            <div class="factor-grid tabular">
              <div class="factor-box">
                <span class="factor-k">{i18n.m.media.bridgingCommonGround}</span>
                <span class="factor-v mono" dir="ltr">
                  {claim.factors.common_ground_intercept >= 0 ? "+" : ""}{claim.factors.common_ground_intercept.toFixed(2)}
                </span>
              </div>
              <div class="factor-box">
                <span class="factor-k">{i18n.m.media.bridgingPolarization}</span>
                <span class="factor-v mono" dir="ltr">
                  {Math.abs(claim.factors.polarization_factor).toFixed(2)}
                </span>
              </div>
              <div class="factor-box">
                <span class="factor-k">{i18n.m.media.bridgingCampA}</span>
                <span class="factor-v mono" dir="ltr">
                  +{claim.factors.camp_a_helpful} / −{claim.factors.camp_a_disputed}
                </span>
              </div>
              <div class="factor-box">
                <span class="factor-k">{i18n.m.media.bridgingCampB}</span>
                <span class="factor-v mono" dir="ltr">
                  +{claim.factors.camp_b_helpful} / −{claim.factors.camp_b_disputed}
                </span>
              </div>
            </div>

            <div class="claim-foot">
              <span class="nullifier-meta mono">
                {i18n.m.media.bridgingNullifiers(claim.factors.unique_nullifier_count)} ·
                <span dir="ltr">{claim.nullifier_merkle_root.slice(0, 8)}</span>
              </span>
              <div class="claim-links">
                <a
                  class="crit-link"
                  href={claim.article_url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {i18n.m.media.bridgingArticleLink}
                </a>
                <a
                  class="crit-link"
                  href={claim.primary_evidence_url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {i18n.m.media.bridgingEvidenceLink}
                </a>
              </div>
            </div>

            <button
              type="button"
              class="zk-preview-toggle"
              aria-expanded={isPreviewOpen}
              onclick={() => {
                previewClaimId = isPreviewOpen ? null : claim.claim_id;
              }}
            >
              {isPreviewOpen ? i18n.m.media.bridgingPreviewHide : i18n.m.media.bridgingPreviewBtn}
            </button>

            {#if isPreviewOpen}
              <div class="zk-preview-box">
                <div class="zk-preview-title">{i18n.m.media.bridgingPreviewTitle}</div>
                <p class="zk-preview-intro">{i18n.m.media.bridgingPreviewIntro}</p>

                <div class="zk-vote-row" role="group" aria-label={i18n.m.media.bridgingPreviewTitle}>
                  <button
                    type="button"
                    class="zk-dir-btn"
                    class:active={previewDirection === "helpful"}
                    onclick={() => {
                      previewDirection = "helpful";
                    }}
                  >
                    {i18n.m.media.bridgingPreviewVoteHelpful}
                  </button>
                  <button
                    type="button"
                    class="zk-dir-btn"
                    class:active={previewDirection === "disputed"}
                    onclick={() => {
                      previewDirection = "disputed";
                    }}
                  >
                    {i18n.m.media.bridgingPreviewVoteDisputed}
                  </button>
                </div>

                <input
                  type="text"
                  class="zk-secret-input"
                  placeholder={i18n.m.media.bridgingPreviewPlaceholder}
                  bind:value={previewSecret}
                  autocomplete="off"
                  spellcheck="false"
                />

                {#if previewNullifier}
                  <div class="zk-derived">
                    <span class="zk-derived-k">{i18n.m.media.bridgingPreviewDerived}</span>
                    <code class="zk-derived-v mono" dir="ltr">{previewNullifier}</code>
                  </div>
                {/if}

                <p class="zk-sponsor-foot">{i18n.m.media.bridgingPreviewSponsorNote}</p>
              </div>
            {/if}
          </article>
        {/each}
      </div>
    {/if}
  </section>

  <section class="panel-box">
    <div class="section-head">
      <h3>{i18n.m.media.transparencyTitle(outlets.length)}</h3>
      <span class="neutral-tag mono">{i18n.m.media.nonScored}</span>
    </div>

    <p class="guardrail-note">
      {i18n.m.media.guardrailNote}
    </p>

    {#if outlets.length === 0}
      <p class="empty-copy">
        {i18n.m.media.noOutlets(countryName)}
      </p>
    {:else}
      <div class="outlet-list">
        {#each outlets as outlet (outlet.outlet_id)}
          {@const verifiedCount = countVerified(outlet)}
          <article class="outlet-card">
            <div class="outlet-top">
              <a
                class="outlet-name"
                dir="auto"
                href={outlet.website_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {outlet.name} ↗
              </a>
              <div class="outlet-badges mono">
                <span class="model-badge">{ownershipLabel(outlet.ownership_model)}</span>
                <span class="score-badge">{i18n.m.media.verifiedOf4(verifiedCount)}</span>
              </div>
            </div>

            <ul class="criteria-list">
              {#each outletCriteriaList(outlet) as row (row.key)}
                <li class="crit-item">
                  <div class="crit-head">
                    <span class="crit-label">{row.label}</span>
                    <span
                      class="crit-status mono"
                      class:st-ok={row.item.status === "verified"}
                      class:st-partial={row.item.status === "partial"}
                      class:st-missing={row.item.status === "not_published"}
                    >
                      {statusLabel(row.item.status)}
                    </span>
                  </div>
                  <p class="crit-note" dir="auto">{row.item.note}</p>
                  {#if row.item.evidence_url}
                    <a
                      class="crit-link"
                      href={row.item.evidence_url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {i18n.m.media.primaryDisclosure}
                    </a>
                  {/if}
                </li>
              {/each}
            </ul>
          </article>
        {/each}
      </div>
    {/if}
  </section>
</div>

<style>
  .media-tab {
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

  .ext-link {
    font-size: 0.66rem;
    color: var(--accent-teal);
    text-decoration: none;
  }

  .ext-link:hover {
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

  .sub-copy,
  .empty-copy {
    margin: 0;
    font-size: 0.73rem;
    line-height: 1.46;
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

  .dim-list {
    display: flex;
    flex-direction: column;
    gap: 9px;
  }

  .dim-row {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .dim-top {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
  }

  .dim-label {
    display: block;
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--text-primary);
  }

  .dim-hint {
    display: block;
    font-size: 0.65rem;
    color: var(--text-muted);
  }

  .dim-val {
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--text-primary);
    flex-shrink: 0;
  }

  .bar-track {
    width: 100%;
    height: 6px;
    border-radius: 999px;
    background: rgba(148, 163, 184, 0.14);
    overflow: hidden;
  }

  .bar-fill {
    height: 100%;
    border-radius: 999px;
    transition: width 180ms ease;
  }

  .bar-fill.tone-high {
    background: linear-gradient(90deg, #2ca58d, #4fd1b5);
  }

  .bar-fill.tone-mid {
    background: linear-gradient(90deg, #b88b3a, #d9ab56);
  }

  .bar-fill.tone-low {
    background: linear-gradient(90deg, #b94a48, #f87171);
  }

  :global([dir="rtl"]) .bar-fill.tone-high {
    background: linear-gradient(270deg, #2ca58d, #4fd1b5);
  }

  :global([dir="rtl"]) .bar-fill.tone-mid {
    background: linear-gradient(270deg, #b88b3a, #d9ab56);
  }

  :global([dir="rtl"]) .bar-fill.tone-low {
    background: linear-gradient(270deg, #b94a48, #f87171);
  }

  .outlet-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .outlet-card {
    padding: 10px 11px;
    border-radius: 8px;
    background: rgba(5, 11, 20, 0.62);
    border: 1px solid var(--border-subtle);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .outlet-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .outlet-name {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--text-primary);
    text-decoration: none;
  }

  .outlet-name:hover {
    color: var(--accent-gold);
    text-decoration: underline;
  }

  .outlet-badges {
    display: flex;
    gap: 5px;
    flex-wrap: wrap;
    font-size: 0.61rem;
  }

  .model-badge {
    padding: 2px 6px;
    border-radius: 999px;
    border: 1px solid var(--border-subtle);
    color: var(--text-secondary);
    background: rgba(148, 163, 184, 0.1);
  }

  .score-badge {
    padding: 2px 6px;
    border-radius: 999px;
    border: 1px solid rgba(79, 209, 181, 0.45);
    color: var(--accent-teal);
    background: rgba(79, 209, 181, 0.12);
  }

  .criteria-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .crit-item {
    padding: 7px 8px;
    border-radius: 6px;
    background: rgba(148, 163, 184, 0.05);
    border: 1px solid rgba(148, 163, 184, 0.12);
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .crit-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 6px;
  }

  .crit-label {
    font-size: 0.7rem;
    font-weight: 500;
    color: var(--text-primary);
  }

  .crit-status {
    font-size: 0.6rem;
    padding: 1px 6px;
    border-radius: 999px;
  }

  .crit-status.st-ok {
    background: rgba(79, 209, 181, 0.16);
    color: var(--accent-teal);
  }

  .crit-status.st-partial {
    background: rgba(217, 171, 86, 0.16);
    color: var(--accent-gold);
  }

  .crit-status.st-missing {
    background: rgba(248, 113, 113, 0.16);
    color: #f87171;
  }

  .crit-note {
    margin: 0;
    font-size: 0.69rem;
    line-height: 1.4;
    color: var(--text-secondary);
  }

  .crit-link {
    font-size: 0.65rem;
    color: var(--accent-teal);
    text-decoration: none;
  }

  .crit-link:hover {
    text-decoration: underline;
  }

  .claim-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .claim-card {
    padding: 10px 11px;
    border-radius: 8px;
    background: rgba(5, 11, 20, 0.65);
    border: 1px solid var(--border-subtle);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .claim-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .claim-badge {
    font-size: 0.61rem;
    padding: 2px 7px;
    border-radius: 999px;
    border: 1px solid var(--border-subtle);
  }

  .claim-badge.tone-ok {
    border-color: rgba(79, 209, 181, 0.5);
    background: rgba(79, 209, 181, 0.14);
    color: var(--accent-teal);
  }

  .claim-badge.tone-bad {
    border-color: rgba(248, 113, 113, 0.55);
    background: rgba(248, 113, 113, 0.16);
    color: #f87171;
  }

  .claim-badge.tone-warn {
    border-color: rgba(217, 171, 86, 0.5);
    background: rgba(217, 171, 86, 0.14);
    color: var(--accent-gold);
  }

  .claim-badge.tone-muted {
    color: var(--text-muted);
    background: rgba(148, 163, 184, 0.1);
  }

  .mode-chip {
    font-size: 0.59rem;
    padding: 1px 6px;
    border-radius: 999px;
    border: 1px solid rgba(217, 171, 86, 0.35);
    color: var(--accent-gold);
    background: rgba(217, 171, 86, 0.08);
  }

  .mode-chip.mode-live {
    border-color: rgba(79, 209, 181, 0.45);
    color: var(--accent-teal);
    background: rgba(79, 209, 181, 0.12);
  }

  .claim-title {
    margin: 0;
    font-size: 0.78rem;
    line-height: 1.35;
    color: var(--text-primary);
  }

  .claim-summary {
    margin: 0;
    font-size: 0.71rem;
    line-height: 1.42;
    color: var(--text-secondary);
  }

  .factor-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 6px;
  }

  .factor-box {
    padding: 5px 8px;
    border-radius: 6px;
    background: rgba(148, 163, 184, 0.06);
    border: 1px solid rgba(148, 163, 184, 0.12);
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 6px;
  }

  .factor-k {
    font-size: 0.63rem;
    color: var(--text-muted);
  }

  .factor-v {
    font-size: 0.69rem;
    font-weight: 600;
    color: var(--text-primary);
    direction: ltr;
    unicode-bidi: bidi-override;
    white-space: nowrap;
  }

  .claim-foot {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .nullifier-meta {
    font-size: 0.61rem;
    color: var(--text-muted);
  }

  .claim-links {
    display: inline-flex;
    gap: 10px;
  }

  .zk-preview-toggle {
    appearance: none;
    align-self: flex-start;
    border: 1px solid rgba(147, 197, 253, 0.35);
    background: rgba(59, 130, 246, 0.1);
    color: #93c5fd;
    font-family: var(--font-sans);
    font-size: 0.67rem;
    font-weight: 500;
    padding: 4px 8px;
    border-radius: 6px;
    cursor: pointer;
  }

  .zk-preview-toggle:hover {
    background: rgba(59, 130, 246, 0.18);
  }

  .zk-preview-box {
    padding: 9px 10px;
    border-radius: 7px;
    background: rgba(7, 14, 24, 0.78);
    border: 1px solid rgba(147, 197, 253, 0.28);
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .zk-preview-title {
    font-size: 0.7rem;
    font-weight: 600;
    color: #93c5fd;
  }

  .zk-preview-intro {
    margin: 0;
    font-size: 0.67rem;
    line-height: 1.42;
    color: var(--text-muted);
  }

  .zk-vote-row {
    display: flex;
    gap: 6px;
  }

  .zk-dir-btn {
    flex: 1 1 0;
    appearance: none;
    border: 1px solid var(--border-subtle);
    background: rgba(148, 163, 184, 0.08);
    color: var(--text-secondary);
    font-family: var(--font-sans);
    font-size: 0.68rem;
    padding: 4px 8px;
    border-radius: 6px;
    cursor: pointer;
  }

  .zk-dir-btn.active {
    border-color: var(--border-gold);
    background: rgba(217, 171, 86, 0.16);
    color: var(--text-primary);
    font-weight: 600;
  }

  .zk-secret-input {
    width: 100%;
    padding: 6px 8px;
    border-radius: 6px;
    border: 1px solid var(--border-subtle);
    background: rgba(5, 11, 20, 0.85);
    color: var(--text-primary);
    font-family: var(--font-mono);
    font-size: 0.68rem;
  }

  .zk-derived {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .zk-derived-k {
    font-size: 0.61rem;
    color: var(--text-muted);
  }

  .zk-derived-v {
    font-size: 0.63rem;
    color: var(--accent-teal);
    word-break: break-all;
    background: rgba(79, 209, 181, 0.08);
    border: 1px solid rgba(79, 209, 181, 0.24);
    padding: 4px 6px;
    border-radius: 5px;
  }

  .zk-sponsor-foot {
    margin: 0;
    font-size: 0.63rem;
    color: var(--accent-gold);
  }
</style>
