<script lang="ts">
  import { fade, fly } from "svelte/transition";
  import { trapModalFocus } from "../a11y/modal-focus";
  import { i18n } from "../i18n/store.svelte";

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
    aria-label={i18n.m.guide.closeAria}
  ></button>
  <div
    class="modal glass-panel"
    role="dialog"
    aria-modal="true"
    aria-labelledby="guide-modal-title"
    tabindex="-1"
    use:trapModalFocus
    transition:fly={{ y: 12, duration: 160 }}
  >
    <header class="modal-head">
      <div>
        <h2 id="guide-modal-title">{i18n.m.guide.title}</h2>
        <p class="subtitle">{i18n.m.guide.subtitle}</p>
      </div>
      <button
        type="button"
        class="close-btn"
        onclick={onClose}
        aria-label={i18n.m.guide.closeAria}
      >
        ×
      </button>
    </header>

    <div class="modal-body">
      <section class="steps-grid" aria-label={i18n.m.guide.title}>
        <div class="step-card">
          <span class="step-num">1</span>
          <h3>{i18n.m.guide.step1Title}</h3>
          <p>
            {i18n.m.guide.step1BodyPrefix}<strong>{i18n.m.guide.step1Weights}</strong>{i18n.m.guide.step1BodySuffix}
          </p>
        </div>
        <div class="step-card">
          <span class="step-num">2</span>
          <h3>{i18n.m.guide.step2Title}</h3>
          <p>
            {i18n.m.guide.step2BodyPrefix}<kbd>/</kbd>{i18n.m.guide.step2BodyMid}<strong>{i18n.m.guide.step2Drawer}</strong>{i18n.m.guide.step2BodySuffix}
          </p>
        </div>
        <div class="step-card">
          <span class="step-num">3</span>
          <h3>{i18n.m.guide.step3Title}</h3>
          <p>
            {i18n.m.guide.step3BodyPrefix}<strong>{i18n.m.guide.step3Share}</strong>{i18n.m.guide.step3BodySuffix}
          </p>
        </div>
      </section>

      <section class="glossary">
        <h3>{i18n.m.guide.modesTitle}</h3>
        <dl class="term-list">
          <div>
            <dt>{i18n.m.guide.modeScaleTerm}</dt>
            <dd>
              <strong>{i18n.m.guide.modeScaleAnchored}</strong>{i18n.m.guide.modeScaleAnchoredDesc}
              <strong>{i18n.m.guide.modeScaleZScore}</strong>{i18n.m.guide.modeScaleZScoreAbove}<span class="pos" dir="ltr">+σ</span>{i18n.m.guide.modeScaleZScoreBelow}<span class="neg" dir="ltr">−σ</span>{i18n.m.guide.modeScaleZScoreEnd}
            </dd>
          </div>
          <div>
            <dt>{i18n.m.guide.modeAggTerm}</dt>
            <dd>
              <strong>{i18n.m.guide.modeAggArith}</strong>{i18n.m.guide.modeAggArithDesc}
              <strong>{i18n.m.guide.modeAggGeom}</strong>{i18n.m.guide.modeAggGeomDesc}
            </dd>
          </div>
          <div>
            <dt>{i18n.m.guide.modeHatchTerm}</dt>
            <dd>
              {i18n.m.guide.modeHatchBefore}<strong>{i18n.m.guide.modeHatchNever}</strong>{i18n.m.guide.modeHatchMid}<code>0</code>{i18n.m.guide.modeHatchAfter}
            </dd>
          </div>
        </dl>
      </section>

      <section class="trust-box">
        <h3>{i18n.m.guide.trustTitle}</h3>
        <p>
          {i18n.m.guide.trustBodyBefore}<strong>MoonBit</strong>{i18n.m.guide.trustBodyMid}<strong>SHA-256</strong>{i18n.m.guide.trustBodyAfter}
        </p>
        <div class="methodology-row">
          <p class="methodology-desc">{i18n.m.guide.methodologyDesc}</p>
          <a
            class="methodology-link"
            href="https://github.com/bhsxchd8x4-glitch/Biruni/blob/main/docs/METHODOLOGY.md"
            target="_blank"
            rel="noopener noreferrer"
          >
            {i18n.m.guide.methodologyLink} ↗
          </a>
        </div>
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
    width: min(660px, calc(100vw - 32px));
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

  .methodology-row {
    margin-top: 10px;
    padding-top: 10px;
    border-top: 1px solid rgba(79, 209, 181, 0.2);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 12px;
  }

  .methodology-desc {
    flex: 1 1 260px;
    font-size: 0.72rem;
    color: var(--text-muted);
  }

  .methodology-link {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    padding: 5px 11px;
    border-radius: 8px;
    border: 1px solid rgba(79, 209, 181, 0.45);
    background: rgba(79, 209, 181, 0.14);
    color: var(--accent-teal);
    font-size: 0.74rem;
    font-weight: 600;
    text-decoration: none;
    white-space: normal;
    text-align: center;
    max-width: 100%;
    line-height: 1.35;
  }

  .methodology-link:hover {
    background: rgba(79, 209, 181, 0.25);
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
