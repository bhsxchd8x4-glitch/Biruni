<script lang="ts">
  import type { Manifest } from "@biruni/schema";
  import { fade, fly } from "svelte/transition";
  import { trapModalFocus } from "../a11y/modal-focus";
  import type {
    BrowserAttestationStatus,
    BrowserZkAttestationStatus,
    VerificationReport,
  } from "../core/verifier-port";
  import { i18n } from "../i18n/store.svelte";

  interface Props {
    manifest: Manifest;
    verification: VerificationReport;
    onClose: () => void;
  }

  let { manifest, verification, onClose }: Props = $props();

  type ModalTab = "verification" | "attesters" | "sources";
  let activeTab = $state<ModalTab>("verification");

  const attesters = $derived(verification.tier2.registry?.attesters ?? []);
  const corrections = $derived(verification.tier2.registry?.corrections ?? []);

  function statusBadgeLabel(status: BrowserAttestationStatus): string {
    switch (status) {
      case "verified_tier2":
        return i18n.m.attribution.statusVerifiedTier2;
      case "verified_reference":
        return i18n.m.attribution.statusVerifiedRef;
      case "revoked_attester":
        return i18n.m.attribution.statusRevoked;
      case "rotated_attester":
        return i18n.m.attribution.statusRotated;
      case "invalid_signature":
        return i18n.m.attribution.statusInvalidSig;
      case "unknown_attester":
        return i18n.m.attribution.statusUnknownAttester;
      case "algorithm_mismatch":
        return i18n.m.attribution.statusAlgoMismatch;
      case "fingerprint_mismatch":
        return i18n.m.attribution.statusFpMismatch;
      case "manifest_mismatch":
        return i18n.m.attribution.statusManifestMismatch;
      case "crypto_unavailable":
        return i18n.m.attribution.statusCryptoUnavailable;
    }
  }

  function statusTone(status: BrowserAttestationStatus): "ok" | "ref" | "warn" | "bad" {
    if (status === "verified_tier2") return "ok";
    if (status === "verified_reference") return "ref";
    if (status === "revoked_attester" || status === "rotated_attester" || status === "crypto_unavailable") {
      return "warn";
    }
    return "bad";
  }

  function zkStatusBadgeLabel(status: BrowserZkAttestationStatus): string {
    switch (status) {
      case "verified_tier3_onchain":
        return i18n.m.attribution.zkStatusOnchain;
      case "verified_tier3_simulation":
        return i18n.m.attribution.zkStatusSim;
      case "manifest_mismatch":
      case "invalid_onchain_claim":
        return i18n.m.attribution.zkStatusMismatch;
      case "duplicate_nullifier":
        return i18n.m.attribution.zkStatusDupNullifier;
    }
  }

  function zkStatusTone(status: BrowserZkAttestationStatus): "ok" | "ref" | "bad" {
    if (status === "verified_tier3_onchain") return "ok";
    if (status === "verified_tier3_simulation") return "ref";
    return "bad";
  }

  function outcomeLabel(outcome: string): string {
    switch (outcome) {
      case "upheld_corrected":
        return i18n.m.attribution.outcomeUpheld;
      case "open_challenge":
        return i18n.m.attribution.outcomeOpen;
      case "dismissed":
        return i18n.m.attribution.outcomeDismissed;
      case "retracted":
        return i18n.m.attribution.outcomeRetracted;
      default:
        return outcome;
    }
  }
</script>

<div class="modal-backdrop" transition:fade={{ duration: 140 }}>
  <button
    type="button"
    class="backdrop-hit"
    onclick={onClose}
    aria-label={i18n.m.attribution.closeAria}
  ></button>
  <div
    class="modal glass-panel"
    role="dialog"
    aria-modal="true"
    aria-labelledby="attribution-modal-title"
    tabindex="-1"
    use:trapModalFocus
    transition:fly={{ y: 12, duration: 160 }}
  >
    <header class="modal-head">
      <div>
        <h2 id="attribution-modal-title">{i18n.m.attribution.title}</h2>
        <p class="subtitle">
          {i18n.m.attribution.snapshotLabel} <span class="mono">{manifest.snapshot_id}</span> · {i18n.m.attribution.schemaLabel} v{manifest.schema_version}
        </p>
      </div>
      <button
        type="button"
        class="close-btn"
        onclick={onClose}
        aria-label={i18n.m.attribution.closeAria}
      >
        ×
      </button>
    </header>

    <div class="tab-bar" role="tablist" aria-label={i18n.m.attribution.tabsAria}>
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === "verification"}
        class="tab-btn"
        class:active={activeTab === "verification"}
        onclick={() => {
          activeTab = "verification";
        }}
      >
        {i18n.m.attribution.tabVerification}
        <span class="tab-pill mono">
          {verification.effectiveTrustTier === "ZkAttested"
            ? "T3"
            : verification.effectiveTrustTier === "SignedMultiSource"
              ? "T2"
              : "T1"}
        </span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === "attesters"}
        class="tab-btn"
        class:active={activeTab === "attesters"}
        onclick={() => {
          activeTab = "attesters";
        }}
      >
        {i18n.m.attribution.tabAttesters}
        <span class="tab-pill mono">{attesters.length} / {corrections.length}</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={activeTab === "sources"}
        class="tab-btn"
        class:active={activeTab === "sources"}
        onclick={() => {
          activeTab = "sources";
        }}
      >
        {i18n.m.attribution.tabSources}
        <span class="tab-pill mono">{manifest.upstream_sources.length}</span>
      </button>
    </div>

    <div class="modal-body">
      {#if activeTab === "verification"}
        <section class="tier-grid" aria-label={i18n.m.attribution.tabVerification}>
          <div class="tier-card" class:tier-ok={verification.tier1.status === "verified"} class:tier-bad={verification.tier1.status === "mismatch"}>
            <div class="tier-head">
              <span class="tier-tag mono">Tier 1</span>
              <span class="tier-state">
                {verification.tier1.status === "verified"
                  ? i18n.m.attribution.tier1StateVerified
                  : verification.tier1.status === "mismatch"
                    ? i18n.m.attribution.tier1StateMismatch
                    : i18n.m.attribution.tier1StateUnavailable}
              </span>
            </div>
            <strong>AnchoredSnapshot</strong>
            <p>{i18n.m.attribution.tier1Desc}</p>
          </div>

          <div
            class="tier-card"
            class:tier-ok={verification.tier2.tier2VerifiedCount > 0 && verification.tier2.invalidCount === 0}
            class:tier-ref={verification.tier2.tier2VerifiedCount === 0 && verification.tier2.referenceVerifiedCount > 0 && verification.tier2.invalidCount === 0}
            class:tier-bad={verification.tier2.invalidCount > 0}
          >
            <div class="tier-head">
              <span class="tier-tag mono">Tier 2</span>
              <span class="tier-state">
                {#if verification.tier2.invalidCount > 0}
                  {i18n.m.attribution.tier2Invalid(verification.tier2.invalidCount)}
                {:else if verification.tier2.tier2VerifiedCount > 0}
                  {i18n.m.attribution.tier2Signed(verification.tier2.tier2VerifiedCount)}
                {:else if verification.tier2.referenceVerifiedCount > 0}
                  {i18n.m.attribution.tier2SelfCheckOk}
                {:else}
                  {i18n.m.attribution.tier2ReadyZero}
                {/if}
              </span>
            </div>
            <strong>SignedMultiSource</strong>
            <p>
              {i18n.m.attribution.tier2DescPrefix}<code>VerifierPort</code>{i18n.m.attribution.tier2DescSuffix}
              {#if verification.tier2.tier2VerifiedCount === 0 && verification.tier2.referenceVerifiedCount > 0}
                {i18n.m.attribution.tier2RefNote}
              {/if}
            </p>
          </div>

          <div
            class="tier-card"
            class:tier-ok={verification.tier3.onchainVerifiedCount > 0 && verification.tier3.invalidCount === 0}
            class:tier-ref={verification.tier3.onchainVerifiedCount === 0 && verification.tier3.simulationVerifiedCount > 0 && verification.tier3.invalidCount === 0}
            class:tier-bad={verification.tier3.invalidCount > 0}
            class:tier-planned={!verification.tier3.sidecarLoaded}
          >
            <div class="tier-head">
              <span class="tier-tag mono">Tier 3</span>
              <span class="tier-state">
                {#if verification.tier3.invalidCount > 0}
                  {i18n.m.attribution.tier3Invalid(verification.tier3.invalidCount)}
                {:else if verification.tier3.onchainVerifiedCount > 0}
                  {i18n.m.attribution.tier3LiveOnchain(verification.tier3.onchainVerifiedCount)}
                {:else if verification.tier3.simulationVerifiedCount > 0}
                  {i18n.m.attribution.tier3SimOk(verification.tier3.simulationVerifiedCount)}
                {:else}
                  {i18n.m.attribution.tier3State}
                {/if}
              </span>
            </div>
            <strong>ZkAttested (Midnight)</strong>
            <p>{i18n.m.attribution.tier3Desc}</p>
          </div>
        </section>

        {#if verification.tier3.sidecarLoaded}
          <section class="info-box">
            <h3>{i18n.m.attribution.zkChecksTitle(verification.tier3.details.length)}</h3>
            {#if verification.tier3.sponsorPolicy}
              <p class="section-intro">
                <strong>{i18n.m.attribution.zkSponsorTitle}:</strong>
                {i18n.m.attribution.zkSponsorDetails(
                  verification.tier3.sponsorPolicy.max_sponsored_tx_per_epoch,
                  verification.tier3.sponsorPolicy.mode,
                )}
              </p>
            {/if}
            <ul class="att-list">
              {#each verification.tier3.details as item (item.attestationId)}
                {@const tone = zkStatusTone(item.status)}
                <li class="att-item">
                  <div class="att-top">
                    <span class="att-id mono">{item.attestationId}</span>
                    <span
                      class="status-badge mono"
                      class:tone-ok={tone === "ok"}
                      class:tone-ref={tone === "ref"}
                      class:tone-bad={tone === "bad"}
                    >
                      {zkStatusBadgeLabel(item.status)}
                    </span>
                  </div>
                  <div class="att-meta mono">
                    <span>{item.network.toUpperCase()}</span>
                    <span>·</span>
                    <span>{item.circuitName}</span>
                    <span>·</span>
                    <span>{item.verifiedRuleId}</span>
                    <span>·</span>
                    <span>nullifier {item.nullifierHash.slice(0, 10)}</span>
                  </div>
                  {#if item.thresholdClaim}
                    <div class="threshold-pill mono" class:passed={item.thresholdClaim.passed}>
                      {item.thresholdClaim.entity_id} · {item.thresholdClaim.threshold_display} —
                      {item.thresholdClaim.passed
                        ? i18n.m.attribution.zkThresholdPassed
                        : i18n.m.attribution.zkThresholdFailed}
                    </div>
                  {/if}
                  <p class="att-reason" dir="auto">{item.note}</p>
                </li>
              {/each}
            </ul>
          </section>
        {/if}

        <section class="info-box">
          <h3>{i18n.m.attribution.liveChecksTitle(verification.tier2.details.length)}</h3>
          {#if verification.tier2.details.length === 0}
            <p>{i18n.m.attribution.noAttestations}</p>
          {:else}
            <ul class="att-list">
              {#each verification.tier2.details as item (item.attestationId)}
                {@const tone = statusTone(item.status)}
                <li class="att-item">
                  <div class="att-top">
                    <span class="att-id mono">{item.attestationId}</span>
                    <span
                      class="status-badge mono"
                      class:tone-ok={tone === "ok"}
                      class:tone-ref={tone === "ref"}
                      class:tone-warn={tone === "warn"}
                      class:tone-bad={tone === "bad"}
                    >
                      {statusBadgeLabel(item.status)}
                    </span>
                  </div>
                  <div class="att-meta mono">
                    <span>{item.attesterId}</span>
                    <span>·</span>
                    <span>{item.algorithm.toUpperCase()}</span>
                    <span>·</span>
                    <span>{item.scope}</span>
                    <span>·</span>
                    <span>{item.signedAtUtc.slice(0, 10)}</span>
                  </div>
                  <p class="att-reason">{item.reason}</p>
                </li>
              {/each}
            </ul>
          {/if}
        </section>

        <section class="info-box">
          <h3>{i18n.m.attribution.integrityTitle}</h3>
          <dl class="hash-list mono">
            <div>
              <dt>world_data.json ({verification.tier1.worldDataMatch === true ? i18n.m.attribution.matchWord : verification.tier1.worldDataMatch === false ? i18n.m.attribution.mismatchWord : i18n.m.attribution.unverifiedWord})</dt>
              <dd>{manifest.artifacts.world_data.sha256}</dd>
            </div>
            <div>
              <dt>countries.geojson ({verification.tier1.geoJsonMatch === true ? i18n.m.attribution.matchWord : verification.tier1.geoJsonMatch === false ? i18n.m.attribution.mismatchWord : i18n.m.attribution.unverifiedWord})</dt>
              <dd>{manifest.artifacts.countries_geojson.sha256}</dd>
            </div>
            <div>
              <dt>{i18n.m.attribution.pipelineCommit}</dt>
              <dd>{manifest.pipeline_commit_sha}</dd>
            </div>
          </dl>
        </section>
      {:else if activeTab === "attesters"}
        <section class="info-box">
          <h3>{i18n.m.attribution.registryTitle(attesters.length)}</h3>
          <p class="section-intro">
            {i18n.m.attribution.registryIntroBefore}<code>reference_test</code>{i18n.m.attribution.registryIntroAfter}
          </p>
          {#if attesters.length === 0}
            <p>{i18n.m.attribution.noAttesters}</p>
          {:else}
            <ul class="att-list">
              {#each attesters as att (att.attester_id)}
                <li class="att-item">
                  <div class="att-top">
                    <span class="att-name">{att.name}</span>
                    <span
                      class="status-badge mono"
                      class:tone-ok={att.status === "active" && att.key_class !== "reference_test"}
                      class:tone-ref={att.status === "active" && att.key_class === "reference_test"}
                      class:tone-warn={att.status !== "active"}
                    >
                      {att.status} · {att.key_class}
                    </span>
                  </div>
                  <div class="att-meta mono">
                    <span>{att.attester_id}</span>
                    <span>·</span>
                    <span>{att.organization}</span>
                    <span>·</span>
                    <span>{att.algorithm.toUpperCase()}</span>
                  </div>
                  <div class="fp-row mono">
                    <span>SPKI SHA-256:</span>
                    <span>{att.key_fingerprint_sha256}</span>
                  </div>
                  <div class="stats-row mono">
                    <span>{i18n.m.attribution.statsAttestations}: {att.accuracy_stats.total_attestations}</span>
                    <span>{i18n.m.attribution.statsClean}: {att.accuracy_stats.verified_clean}</span>
                    <span>{i18n.m.attribution.statsCorrections}: {att.accuracy_stats.upheld_corrections}</span>
                    <span>{i18n.m.attribution.statsOpenChallenges}: {att.accuracy_stats.open_challenges}</span>
                  </div>
                </li>
              {/each}
            </ul>
          {/if}
        </section>

        <section class="info-box">
          <h3>{i18n.m.attribution.ledgerTitle(corrections.length)}</h3>
          <p class="section-intro">{i18n.m.attribution.ledgerIntro}</p>
          {#if corrections.length === 0}
            <p>{i18n.m.attribution.noCorrections}</p>
          {:else}
            <ul class="att-list">
              {#each corrections as entry (entry.correction_id)}
                <li class="att-item">
                  <div class="att-top">
                    <span class="att-id mono">{entry.correction_id} · {entry.target_claim_or_snapshot}</span>
                    <span
                      class="status-badge mono"
                      class:tone-ok={entry.outcome === "upheld_corrected"}
                      class:tone-warn={entry.outcome === "open_challenge"}
                      class:tone-ref={entry.outcome === "dismissed" || entry.outcome === "retracted"}
                    >
                      {outcomeLabel(entry.outcome)}
                    </span>
                  </div>
                  <div class="att-meta mono">
                    <span>{i18n.m.attribution.attesterLabel}: {entry.attester_id}</span>
                    <span>·</span>
                    <span>{i18n.m.attribution.reportedLabel} {entry.reported_at_utc.slice(0, 10)}</span>
                    {#if entry.resolved_at_utc}
                      <span>·</span>
                      <span>{i18n.m.attribution.resolvedLabel} {entry.resolved_at_utc.slice(0, 10)}</span>
                    {/if}
                  </div>
                  <p class="att-reason">{entry.summary}</p>
                  <a
                    class="src-url"
                    href={entry.evidence_url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {i18n.m.attribution.primaryEvidence}: {entry.evidence_url} ↗
                  </a>
                </li>
              {/each}
            </ul>
          {/if}
        </section>
      {:else}
        <section class="info-box">
          <h3>{i18n.m.attribution.neutralityTitle}</h3>
          <p>
            {i18n.m.attribution.neutralityBodyBefore}<strong>{manifest.artifacts.countries_geojson.source}</strong>{i18n.m.attribution.neutralityBodyMid}<em>{i18n.m.app.footerDeFacto}</em>{i18n.m.attribution.neutralityBodyAfter}
          </p>
        </section>

        <section class="sources-section">
          <h3>{i18n.m.attribution.publishersTitle(manifest.upstream_sources.length)}</h3>
          <ul class="source-list">
            {#each manifest.upstream_sources as src (src.id)}
              <li class="source-item">
                <div class="src-top">
                  <span class="src-id mono">{src.id}</span>
                  <span class="src-license">{src.license}</span>
                </div>
                <div class="src-meta mono">
                  <span>{i18n.m.attribution.fetchedLabel} {src.fetched_at_utc.slice(0, 10)}</span>
                  <span>·</span>
                  <span>SHA-256 {src.raw_response_sha256.slice(0, 12)}</span>
                </div>
                <a
                  class="src-url"
                  href={src.endpoint}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {src.endpoint} ↗
                </a>
              </li>
            {/each}
          </ul>
        </section>

        <section class="info-box license-box">
          <h3>{i18n.m.attribution.licensingTitle}</h3>
          <p>
            <strong>{i18n.m.attribution.licensingCoreLabel}</strong> {i18n.m.attribution.licensingCoreDesc}
            <strong>{i18n.m.attribution.licensingWebLabel}</strong> {i18n.m.attribution.licensingWebDesc}
          </p>
        </section>
      {/if}
    </div>
  </div>
</div>

<style>
  .modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: 60;
    background: rgba(3, 7, 15, 0.72);
    backdrop-filter: blur(4px);
    display: grid;
    place-items: center;
    padding: 16px;
  }

  .backdrop-hit {
    position: absolute;
    inset: 0;
    border: none;
    background: transparent;
    padding: 0;
    margin: 0;
    cursor: default;
  }

  .modal {
    position: relative;
    z-index: 1;
    width: 720px;
    max-width: 100%;
    max-height: 88vh;
    border-radius: var(--radius-lg);
    border-color: var(--border-gold);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .modal-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    padding: 16px 18px 12px;
    border-bottom: 1px solid var(--border-subtle);
  }

  .modal-head h2 {
    margin: 0;
    font-size: 1.02rem;
    color: var(--text-primary);
  }

  .subtitle {
    margin: 4px 0 0;
    font-size: 0.74rem;
    color: var(--text-muted);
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
    display: grid;
    place-items: center;
    flex-shrink: 0;
  }

  .close-btn:hover {
    color: var(--text-primary);
    background: rgba(148, 163, 184, 0.18);
  }

  .tab-bar {
    display: flex;
    gap: 6px;
    padding: 10px 18px;
    border-bottom: 1px solid var(--border-subtle);
    background: rgba(5, 11, 20, 0.55);
    flex-wrap: wrap;
  }

  .tab-btn {
    appearance: none;
    border: 1px solid var(--border-subtle);
    background: rgba(148, 163, 184, 0.06);
    color: var(--text-secondary);
    padding: 6px 11px;
    border-radius: 8px;
    font-size: 0.75rem;
    font-weight: 500;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    transition: background 120ms ease, border-color 120ms ease, color 120ms ease;
  }

  .tab-btn:hover {
    color: var(--text-primary);
    border-color: rgba(217, 171, 86, 0.4);
  }

  .tab-btn.active {
    background: rgba(217, 171, 86, 0.14);
    border-color: var(--border-gold);
    color: var(--text-primary);
  }

  .tab-pill {
    font-size: 0.65rem;
    padding: 1px 5px;
    border-radius: 999px;
    background: rgba(148, 163, 184, 0.14);
    color: var(--accent-gold);
  }

  .modal-body {
    overflow-y: auto;
    padding: 16px 18px 18px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .tier-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
  }

  @media (max-width: 640px) {
    .tier-grid {
      grid-template-columns: 1fr;
    }
  }

  .tier-card {
    padding: 10px 12px;
    border-radius: var(--radius-sm);
    background: rgba(7, 14, 24, 0.62);
    border: 1px solid var(--border-subtle);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .tier-card.tier-ok {
    border-color: rgba(79, 209, 181, 0.45);
  }

  .tier-card.tier-ref {
    border-color: rgba(217, 171, 86, 0.45);
  }

  .tier-card.tier-bad {
    border-color: rgba(248, 113, 113, 0.55);
  }

  .tier-card.tier-planned {
    opacity: 0.78;
  }

  .tier-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 6px;
  }

  .tier-tag {
    font-size: 0.64rem;
    color: var(--accent-gold);
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  .tier-state {
    font-size: 0.65rem;
    color: var(--accent-teal);
    font-weight: 600;
  }

  .tier-card.tier-bad .tier-state {
    color: #f87171;
  }

  .tier-card.tier-planned .tier-state {
    color: var(--text-muted);
  }

  .tier-card strong {
    font-size: 0.78rem;
    color: var(--text-primary);
  }

  .tier-card p {
    margin: 0;
    font-size: 0.7rem;
    line-height: 1.4;
    color: var(--text-muted);
  }

  .info-box {
    padding: 11px 13px;
    border-radius: var(--radius-sm);
    background: rgba(7, 14, 24, 0.55);
    border: 1px solid var(--border-subtle);
  }

  .info-box h3,
  .sources-section h3 {
    margin: 0 0 6px;
    font-size: 0.74rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--accent-gold);
  }

  .info-box p {
    margin: 0;
    font-size: 0.77rem;
    line-height: 1.48;
    color: var(--text-secondary);
  }

  .section-intro {
    margin-bottom: 10px !important;
    color: var(--text-muted) !important;
    font-size: 0.73rem !important;
  }

  .mono {
    font-family: var(--font-mono);
  }

  .att-list,
  .source-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .att-item,
  .source-item {
    padding: 9px 11px;
    border-radius: 8px;
    background: rgba(7, 14, 24, 0.5);
    border: 1px solid var(--border-subtle);
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .att-top,
  .src-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .att-id,
  .att-name,
  .src-id {
    font-size: 0.74rem;
    font-weight: 600;
    color: var(--text-primary);
  }

  .status-badge {
    font-size: 0.63rem;
    padding: 2px 7px;
    border-radius: 999px;
    border: 1px solid var(--border-subtle);
    background: rgba(148, 163, 184, 0.12);
    color: var(--text-secondary);
  }

  .status-badge.tone-ok {
    border-color: rgba(79, 209, 181, 0.5);
    background: rgba(79, 209, 181, 0.14);
    color: var(--accent-teal);
  }

  .status-badge.tone-ref {
    border-color: rgba(217, 171, 86, 0.5);
    background: rgba(217, 171, 86, 0.14);
    color: var(--accent-gold);
  }

  .status-badge.tone-warn {
    border-color: rgba(251, 191, 36, 0.5);
    background: rgba(251, 191, 36, 0.14);
    color: #fbbf24;
  }

  .status-badge.tone-bad {
    border-color: rgba(248, 113, 113, 0.55);
    background: rgba(248, 113, 113, 0.16);
    color: #f87171;
  }

  .att-meta,
  .src-meta {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    font-size: 0.65rem;
    color: var(--text-muted);
  }

  .att-reason {
    font-size: 0.73rem !important;
    color: var(--text-secondary) !important;
  }

  .fp-row {
    font-size: 0.64rem;
    color: var(--accent-teal);
    word-break: break-all;
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }

  .stats-row {
    display: flex;
    gap: 12px;
    flex-wrap: wrap;
    font-size: 0.65rem;
    color: var(--text-muted);
    padding-top: 2px;
  }

  .hash-list {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 0.68rem;
  }

  .hash-list div {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .hash-list dt {
    color: var(--text-muted);
  }

  .hash-list dd {
    margin: 0;
    color: var(--accent-teal);
    word-break: break-all;
  }

  .src-license {
    font-size: 0.68rem;
    color: var(--accent-gold);
  }

  .src-url {
    font-size: 0.68rem;
    color: var(--accent-teal);
    text-decoration: none;
    word-break: break-all;
  }

  .src-url:hover {
    text-decoration: underline;
  }

  :global([dir="rtl"]) .hash-list dd,
  :global([dir="rtl"]) .fp-row,
  :global([dir="rtl"]) .src-url {
    direction: ltr;
    unicode-bidi: isolate;
    text-align: right;
  }

  .threshold-pill {
    font-size: 0.65rem;
    padding: 4px 8px;
    border-radius: 6px;
    border: 1px solid rgba(248, 113, 113, 0.45);
    background: rgba(248, 113, 113, 0.12);
    color: #fca5a5;
  }

  .threshold-pill.passed {
    border-color: rgba(79, 209, 181, 0.45);
    background: rgba(79, 209, 181, 0.12);
    color: var(--accent-teal);
  }
</style>
