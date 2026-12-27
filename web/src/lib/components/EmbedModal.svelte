<script lang="ts">
  import { fade, fly } from "svelte/transition";
  import { trapModalFocus } from "../a11y/modal-focus";
  import { i18n } from "../i18n/store.svelte";
  import {
    buildEmbedIframeSnippet,
    buildEmbedUrl,
    clampEmbedHeight,
    DEFAULT_EMBED_HEIGHT,
    MAX_EMBED_HEIGHT,
    MIN_EMBED_HEIGHT,
  } from "../state/url-sync";

  interface Props {
    baseHref: string;
    searchWithFocus: string;
    searchWithoutFocus: string;
    focusedCountryName: string | null;
    perspectiveLabel: string;
    onClose: () => void;
  }

  let {
    baseHref,
    searchWithFocus,
    searchWithoutFocus,
    focusedCountryName,
    perspectiveLabel,
    onClose,
  }: Props = $props();

  const HEIGHT_PRESETS = [460, 560, 680] as const;

  let height = $state<number>(DEFAULT_EMBED_HEIGHT);
  let includeFocus = $state<boolean>(true);
  let codeCopied = $state<boolean>(false);
  let urlCopied = $state<boolean>(false);

  let codeTimer: ReturnType<typeof setTimeout> | null = null;
  let urlTimer: ReturnType<typeof setTimeout> | null = null;

  const activeSearch = $derived(
    focusedCountryName && includeFocus ? searchWithFocus : searchWithoutFocus,
  );

  const embedUrl = $derived(buildEmbedUrl(baseHref, activeSearch));

  const iframeSnippet = $derived(
    buildEmbedIframeSnippet(embedUrl, {
      height,
      title: `${i18n.m.embed.iframeTitle} — ${perspectiveLabel}`,
    }),
  );

  function copyText(text: string): void {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
  }

  function handleCopyCode(): void {
    copyText(iframeSnippet);
    codeCopied = true;
    if (codeTimer !== null) clearTimeout(codeTimer);
    codeTimer = setTimeout(() => {
      codeCopied = false;
      codeTimer = null;
    }, 1800);
  }

  function handleCopyUrl(): void {
    copyText(embedUrl);
    urlCopied = true;
    if (urlTimer !== null) clearTimeout(urlTimer);
    urlTimer = setTimeout(() => {
      urlCopied = false;
      urlTimer = null;
    }, 1800);
  }

  function handleHeightInput(e: Event): void {
    const raw = Number((e.currentTarget as HTMLInputElement).value);
    if (Number.isFinite(raw)) {
      height = clampEmbedHeight(raw);
    }
  }

  $effect(() => {
    return () => {
      if (codeTimer !== null) clearTimeout(codeTimer);
      if (urlTimer !== null) clearTimeout(urlTimer);
    };
  });
</script>

<div class="modal-backdrop" transition:fade={{ duration: 140 }}>
  <button
    type="button"
    class="backdrop-hit"
    onclick={onClose}
    aria-label={i18n.m.embed.closeAria}
  ></button>
  <div
    class="modal glass-panel"
    role="dialog"
    aria-modal="true"
    aria-labelledby="embed-modal-title"
    aria-label={i18n.m.embed.dialogAria}
    tabindex="-1"
    use:trapModalFocus
    transition:fly={{ y: 12, duration: 160 }}
  >
    <header class="modal-head">
      <div>
        <h2 id="embed-modal-title">{i18n.m.embed.title}</h2>
        <p class="subtitle">{i18n.m.embed.subtitle}</p>
      </div>
      <button
        type="button"
        class="close-btn"
        onclick={onClose}
        aria-label={i18n.m.embed.closeAria}
      >
        ×
      </button>
    </header>

    <div class="modal-body">
      <div class="meta-pill">
        <span class="meta-dot" aria-hidden="true"></span>
        <span>{perspectiveLabel}</span>
      </div>

      <div class="controls-row">
        <div class="height-group">
          <label for="embed-height-input" class="field-label">{i18n.m.embed.heightLabel}</label>
          <div class="preset-pills" role="group" aria-label={i18n.m.embed.heightLabel}>
            {#each HEIGHT_PRESETS as preset (preset)}
              <button
                type="button"
                class="pill-btn"
                class:active={height === preset}
                dir="ltr"
                onclick={() => {
                  height = preset;
                }}
              >
                {preset}px
              </button>
            {/each}
            <input
              id="embed-height-input"
              type="number"
              min={MIN_EMBED_HEIGHT}
              max={MAX_EMBED_HEIGHT}
              step="20"
              value={height}
              onchange={handleHeightInput}
              class="height-input tabular"
              dir="ltr"
            />
          </div>
        </div>

        {#if focusedCountryName}
          <label class="focus-toggle">
            <input type="checkbox" bind:checked={includeFocus} />
            <span>{i18n.m.embed.includeFocusLabel(focusedCountryName)}</span>
          </label>
        {/if}
      </div>

      <div class="snippet-block">
        <label for="embed-code-textarea" class="field-label">{i18n.m.embed.snippetLabel}</label>
        <textarea
          id="embed-code-textarea"
          class="code-box"
          dir="ltr"
          readonly
          rows="4"
          value={iframeSnippet}
          onclick={(e) => (e.currentTarget as HTMLTextAreaElement).select()}
        ></textarea>
      </div>

      <div class="actions-row">
        <button
          type="button"
          class="primary-btn"
          class:copied={codeCopied}
          onclick={handleCopyCode}
        >
          {codeCopied ? i18n.m.embed.copiedCode : i18n.m.embed.copyCode}
        </button>

        <button
          type="button"
          class="secondary-btn"
          class:copied={urlCopied}
          onclick={handleCopyUrl}
        >
          {urlCopied ? i18n.m.embed.copiedUrl : i18n.m.embed.copyUrl}
        </button>

        <a
          class="preview-link"
          href={embedUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          {i18n.m.embed.openPreview} ↗
        </a>
      </div>

      <p class="newsroom-note">{i18n.m.embed.note}</p>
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
    width: 600px;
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
    font-size: 0.75rem;
    color: var(--text-muted);
    line-height: 1.4;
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
    padding: 15px 18px 18px;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .meta-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    align-self: flex-start;
    padding: 5px 10px;
    border-radius: 999px;
    background: rgba(217, 171, 86, 0.12);
    border: 1px solid var(--border-gold);
    color: var(--accent-gold);
    font-size: 0.74rem;
    font-weight: 600;
  }

  .meta-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--accent-teal);
    flex-shrink: 0;
  }

  .controls-row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 12px;
  }

  .height-group {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .field-label {
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--text-secondary);
    letter-spacing: 0.02em;
  }

  .preset-pills {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .pill-btn {
    appearance: none;
    border: 1px solid var(--border-subtle);
    background: rgba(148, 163, 184, 0.08);
    color: var(--text-secondary);
    font-family: var(--font-mono);
    font-size: 0.72rem;
    padding: 5px 9px;
    border-radius: 7px;
    cursor: pointer;
    transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
  }

  .pill-btn:hover {
    color: var(--text-primary);
    background: rgba(148, 163, 184, 0.16);
  }

  .pill-btn.active {
    border-color: var(--border-gold);
    background: rgba(217, 171, 86, 0.18);
    color: var(--accent-gold);
    font-weight: 600;
  }

  .height-input {
    width: 72px;
    padding: 5px 8px;
    border-radius: 7px;
    border: 1px solid var(--border-subtle);
    background: rgba(7, 14, 24, 0.72);
    color: var(--text-primary);
    font-family: var(--font-mono);
    font-size: 0.74rem;
  }

  .focus-toggle {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    font-size: 0.75rem;
    color: var(--text-secondary);
    cursor: pointer;
    padding-bottom: 4px;
  }

  .focus-toggle input {
    accent-color: var(--accent-teal);
  }

  .snippet-block {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .code-box {
    width: 100%;
    box-sizing: border-box;
    resize: none;
    padding: 10px 12px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-subtle);
    background: rgba(4, 9, 17, 0.84);
    color: #dbeafe;
    font-family: var(--font-mono);
    font-size: 0.72rem;
    line-height: 1.5;
    word-break: break-all;
  }

  .code-box:focus {
    outline: 1px solid var(--accent-teal);
    border-color: var(--accent-teal);
  }

  .actions-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .primary-btn,
  .secondary-btn {
    appearance: none;
    border-radius: 8px;
    font-family: var(--font-sans);
    font-size: 0.76rem;
    font-weight: 600;
    padding: 7px 13px;
    cursor: pointer;
    transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
  }

  .primary-btn {
    border: 1px solid var(--border-gold);
    background: rgba(217, 171, 86, 0.2);
    color: var(--accent-gold);
  }

  .primary-btn:hover {
    background: rgba(217, 171, 86, 0.3);
  }

  .primary-btn.copied,
  .secondary-btn.copied {
    border-color: rgba(79, 209, 181, 0.55);
    background: rgba(79, 209, 181, 0.16);
    color: var(--accent-teal);
  }

  .secondary-btn {
    border: 1px solid var(--border-subtle);
    background: rgba(148, 163, 184, 0.08);
    color: var(--text-primary);
  }

  .secondary-btn:hover {
    background: rgba(148, 163, 184, 0.16);
  }

  .preview-link {
    margin-inline-start: auto;
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--accent-teal);
    text-decoration: none;
  }

  .preview-link:hover {
    text-decoration: underline;
  }

  .newsroom-note {
    margin: 0;
    padding: 9px 11px;
    border-radius: var(--radius-sm);
    background: rgba(79, 209, 181, 0.07);
    border: 1px solid rgba(79, 209, 181, 0.22);
    font-size: 0.72rem;
    line-height: 1.45;
    color: var(--text-secondary);
  }
</style>
