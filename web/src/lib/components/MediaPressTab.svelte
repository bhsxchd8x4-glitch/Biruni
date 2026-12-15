<script lang="ts">
  import type {
    CountryMediaContext,
    MediaOutletRecord,
    OwnershipModel,
    RsfSubIndexValue,
    TransparencyCheckStatus,
    TransparencyCriterion,
  } from "@biruni/schema";
  import { i18n } from "../i18n/store.svelte";

  interface Props {
    countryName: string;
    mediaContext: CountryMediaContext | null;
    outlets: MediaOutletRecord[];
  }

  let { countryName, mediaContext, outlets }: Props = $props();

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
</style>
