<script lang="ts">
  import { fade, fly } from "svelte/transition";

  interface Props {
    onClose: () => void;
  }

  let { onClose }: Props = $props();
</script>

<div class="modal-backdrop" transition:fade={{ duration: 140 }}>
  <button
    type="button"
    class="backdrop-hit"
    onclick={onClose}
    aria-label="Close How Biruni works guide"
  ></button>
  <div
    class="modal glass-panel"
    role="dialog"
    aria-modal="true"
    aria-labelledby="guide-modal-title"
    transition:fly={{ y: 12, duration: 160 }}
  >
    <header class="modal-head">
      <div>
        <h2 id="guide-modal-title">How Biruni Works</h2>
        <p class="subtitle">A Glass-Box world atlas — no hidden rankings, no server, no tracking</p>
      </div>
      <button
        type="button"
        class="close-btn"
        onclick={onClose}
        aria-label="Close How Biruni works guide"
      >
        ×
      </button>
    </header>

    <div class="modal-body">
      <section class="steps-grid" aria-label="Quick start">
        <div class="step-card">
          <span class="step-num">1</span>
          <h3>Choose Your Lens</h3>
          <p>
            Switch between 4 presets or open <strong>Weights</strong> to set your own priorities
            across 10 public indicators. The map recalculates locally in milliseconds.
          </p>
        </div>
        <div class="step-card">
          <span class="step-num">2</span>
          <h3>Inspect Any Country</h3>
          <p>
            Click a country (or press <kbd>/</kbd> to search) to open the <strong>Glass-Box
            Drawer</strong> with raw values, 3y/5y trends, and clickable primary-source links.
          </p>
        </div>
        <div class="step-card">
          <span class="step-num">3</span>
          <h3>Share or Use Offline</h3>
          <p>
            Every weight, mode, and focused country lives in the URL. Click <strong>Share</strong>
            to link your exact viewpoint — or install as an offline PWA.
          </p>
        </div>
      </section>

      <section class="glossary">
        <h3>Reading the Modes</h3>
        <dl class="term-list">
          <div>
            <dt>0–100 vs. Z-Score (σ)</dt>
            <dd>
              <strong>0–100</strong> maps each indicator onto documented global anchors.
              <strong>Z-Score</strong> shows standard deviations above (<span class="pos">+σ</span>)
              or below (<span class="neg">−σ</span>) the global average.
            </dd>
          </div>
          <div>
            <dt>Arithmetic vs. Geometric Mean</dt>
            <dd>
              <strong>Arithmetic</strong> averages all weighted indicators linearly.
              <strong>Geometric</strong> (0–100 mode) penalizes severe weaknesses so a high score in
              one domain cannot easily mask a collapse in another.
            </dd>
          </div>
          <div>
            <dt>Hatched / Insufficient Data</dt>
            <dd>
              Missing indicators are <strong>never</strong> imputed as <code>0</code> or global
              averages. Countries below the 60% weighted coverage threshold remain neutrally hatched.
            </dd>
          </div>
        </dl>
      </section>

      <section class="trust-box">
        <h3>Why You Can Verify Every Number</h3>
        <p>
          All scoring runs deterministically inside your browser via a formally verified
          <strong>MoonBit</strong> core. On load, Biruni checks cryptographic
          <strong>SHA-256</strong> hashes against the public snapshot manifest so nobody can
          silently alter the data.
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
    width: 660px;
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
    font-size: 1.04rem;
    color: var(--text-primary);
  }

  .subtitle {
    margin: 4px 0 0;
    font-size: 0.75rem;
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
    gap: 15px;
  }

  .steps-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
  }

  .step-card {
    padding: 11px 12px;
    border-radius: var(--radius-sm);
    background: rgba(7, 14, 24, 0.55);
    border: 1px solid var(--border-subtle);
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .step-num {
    width: 20px;
    height: 20px;
    border-radius: 999px;
    display: grid;
    place-items: center;
    font-family: var(--font-mono);
    font-size: 0.7rem;
    font-weight: 700;
    color: var(--accent-gold);
    background: rgba(217, 171, 86, 0.14);
    border: 1px solid var(--border-gold);
  }

  .step-card h3 {
    margin: 2px 0 0;
    font-size: 0.8rem;
    color: var(--text-primary);
  }

  .step-card p {
    margin: 0;
    font-size: 0.73rem;
    line-height: 1.45;
    color: var(--text-secondary);
  }

  .glossary h3,
  .trust-box h3 {
    margin: 0 0 8px;
    font-size: 0.73rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.07em;
    color: var(--accent-gold);
  }

  .term-list {
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .term-list div {
    padding: 9px 12px;
    border-radius: 8px;
    background: rgba(7, 14, 24, 0.5);
    border: 1px solid var(--border-subtle);
  }

  .term-list dt {
    font-size: 0.76rem;
    font-weight: 600;
    color: var(--text-primary);
    margin-bottom: 3px;
  }

  .term-list dd {
    margin: 0;
    font-size: 0.74rem;
    line-height: 1.45;
    color: var(--text-secondary);
  }

  .pos {
    color: var(--accent-teal);
    font-family: var(--font-mono);
  }

  .neg {
    color: var(--accent-warn);
    font-family: var(--font-mono);
  }

  .trust-box {
    padding: 11px 13px;
    border-radius: var(--radius-sm);
    background: rgba(79, 209, 181, 0.07);
    border: 1px solid rgba(79, 209, 181, 0.24);
  }

  .trust-box p {
    margin: 0;
    font-size: 0.75rem;
    line-height: 1.48;
    color: var(--text-secondary);
  }

  kbd,
  code {
    font-family: var(--font-mono);
    font-size: 0.7rem;
    padding: 1px 4px;
    border-radius: 4px;
    background: rgba(148, 163, 184, 0.14);
    color: var(--accent-gold);
  }

  @media (max-width: 640px) {
    .steps-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
