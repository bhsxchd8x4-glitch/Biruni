<script lang="ts">
  import type { Manifest } from "@biruni/schema";
  import { fade, fly } from "svelte/transition";

  interface Props {
    manifest: Manifest;
    onClose: () => void;
  }

  let { manifest, onClose }: Props = $props();
</script>

<div class="modal-backdrop" transition:fade={{ duration: 140 }}>
  <button
    type="button"
    class="backdrop-hit"
    onclick={onClose}
    aria-label="Close sources and licenses modal"
  ></button>
  <div
    class="modal glass-panel"
    role="dialog"
    aria-modal="true"
    aria-labelledby="attribution-modal-title"
    transition:fly={{ y: 12, duration: 160 }}
  >
    <header class="modal-head">
      <div>
        <h2 id="attribution-modal-title">Sources, Boundaries &amp; Verification</h2>
        <p class="subtitle">
          Snapshot <span class="mono">{manifest.snapshot_id}</span> · Schema v{manifest.schema_version}
        </p>
      </div>
      <button
        type="button"
        class="close-btn"
        onclick={onClose}
        aria-label="Close sources and licenses modal"
      >
        ×
      </button>
    </header>

    <div class="modal-body">
      <section class="info-box">
        <h3>Cartographic Neutrality (Natural Earth)</h3>
        <p>
          Country geometries come from <strong>{manifest.artifacts.countries_geojson.source}</strong>.
          Biruni follows Natural Earth’s <em>de facto</em> boundary policy strictly as a neutral,
          public-domain geographic reference and takes no political stance on territorial disputes.
        </p>
      </section>

      <section class="info-box">
        <h3>Cryptographic Snapshot Integrity</h3>
        <dl class="hash-list mono">
          <div>
            <dt>world_data.json</dt>
            <dd>{manifest.artifacts.world_data.sha256}</dd>
          </div>
          <div>
            <dt>countries.geojson</dt>
            <dd>{manifest.artifacts.countries_geojson.sha256}</dd>
          </div>
          <div>
            <dt>pipeline commit</dt>
            <dd>{manifest.pipeline_commit_sha}</dd>
          </div>
        </dl>
      </section>

      <section class="sources-section">
        <h3>Primary Upstream Publishers ({manifest.upstream_sources.length})</h3>
        <ul class="source-list">
          {#each manifest.upstream_sources as src (src.id)}
            <li class="source-item">
              <div class="src-top">
                <span class="src-id mono">{src.id}</span>
                <span class="src-license">{src.license}</span>
              </div>
              <div class="src-meta mono">
                <span>Fetched {src.fetched_at_utc.slice(0, 10)}</span>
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
        <h3>Open-Source Licensing</h3>
        <p>
          <strong>Deterministic Core, Schema &amp; ETL Pipeline:</strong> MIT / Apache-2.0 (fully
          auditable by researchers &amp; journalists).
          <strong>Web PWA Frontend:</strong> AGPL-3.0. All public indicators remain free without
          paywalls or user tracking.
        </p>
      </section>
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
    width: 680px;
    max-width: 100%;
    max-height: 86vh;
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

  .modal-body {
    overflow-y: auto;
    padding: 16px 18px 18px;
    display: flex;
    flex-direction: column;
    gap: 14px;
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

  .mono {
    font-family: var(--font-mono);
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

  .source-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .source-item {
    padding: 9px 11px;
    border-radius: 8px;
    background: rgba(7, 14, 24, 0.5);
    border: 1px solid var(--border-subtle);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .src-top {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
    flex-wrap: wrap;
  }

  .src-id {
    font-size: 0.73rem;
    font-weight: 600;
    color: var(--text-primary);
  }

  .src-license {
    font-size: 0.68rem;
    color: var(--accent-gold);
  }

  .src-meta {
    display: flex;
    gap: 6px;
    font-size: 0.65rem;
    color: var(--text-muted);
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
</style>
