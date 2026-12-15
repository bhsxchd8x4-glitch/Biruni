<script lang="ts">
  import { i18n, type SupportedLocale } from "../i18n/store.svelte";

  interface Props {
    onChangeLocale?: (locale: SupportedLocale) => void;
  }

  let { onChangeLocale }: Props = $props();

  let open = $state<boolean>(false);
  let rootEl = $state<HTMLDivElement | null>(null);

  function selectLocale(code: SupportedLocale): void {
    i18n.setLocale(code, true);
    open = false;
    onChangeLocale?.(code);
  }

  function handleWindowPointerDown(e: PointerEvent): void {
    if (!open || !rootEl) return;
    if (!rootEl.contains(e.target as Node)) {
      open = false;
    }
  }

  function handleWindowKeydown(e: KeyboardEvent): void {
    if (e.key === "Escape" && open) {
      e.stopPropagation();
      open = false;
    }
  }
</script>

<svelte:window onpointerdown={handleWindowPointerDown} onkeydown={handleWindowKeydown} />

<div class="lang-root" bind:this={rootEl}>
  <button
    type="button"
    class="lang-btn"
    class:open
    aria-haspopup="listbox"
    aria-expanded={open}
    aria-label={`${i18n.m.app.languageLabel}: ${i18n.meta.nativeLabel}`}
    title={`${i18n.m.app.languageLabel}: ${i18n.meta.nativeLabel}`}
    onclick={() => {
      open = !open;
    }}
  >
    <svg viewBox="0 0 20 20" width="13" height="13" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="7.5" stroke="currentColor" stroke-width="1.4" />
      <ellipse cx="10" cy="10" rx="3.4" ry="7.5" stroke="currentColor" stroke-width="1.2" />
      <line x1="2.8" y1="10" x2="17.2" y2="10" stroke="currentColor" stroke-width="1.2" />
    </svg>
    <span class="lang-code">{i18n.meta.shortCode}</span>
  </button>

  {#if open}
    <ul class="lang-menu glass-panel" role="listbox" aria-label={i18n.m.app.languageLabel}>
      {#each i18n.locales as entry (entry.code)}
        {@const active = entry.code === i18n.locale}
        <li role="option" aria-selected={active}>
          <button
            type="button"
            class="lang-option"
            class:active
            onclick={() => selectLocale(entry.code)}
          >
            <span class="opt-native" dir={entry.dir}>{entry.nativeLabel}</span>
            <span class="opt-code" dir="ltr">{entry.shortCode}</span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .lang-root {
    position: relative;
    flex-shrink: 0;
  }

  .lang-btn {
    appearance: none;
    border: 1px solid var(--border-subtle);
    background: rgba(148, 163, 184, 0.08);
    color: var(--text-secondary);
    height: 28px;
    padding: 0 8px;
    border-radius: 7px;
    font-size: 0.7rem;
    font-weight: 600;
    font-family: var(--font-mono);
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    transition: background 120ms ease, border-color 120ms ease, color 120ms ease;
  }

  .lang-btn:hover,
  .lang-btn.open {
    color: var(--text-primary);
    border-color: var(--border-gold);
    background: rgba(217, 171, 86, 0.14);
  }

  .lang-code {
    letter-spacing: 0.04em;
  }

  .lang-menu {
    position: absolute;
    top: calc(100% + 6px);
    inset-inline-end: 0;
    z-index: 40;
    list-style: none;
    margin: 0;
    padding: 4px;
    min-width: 152px;
    max-height: 280px;
    overflow-y: auto;
    border-radius: var(--radius-sm);
    border-color: var(--border-gold);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .lang-option {
    appearance: none;
    width: 100%;
    border: none;
    background: transparent;
    color: var(--text-secondary);
    padding: 6px 9px;
    border-radius: 6px;
    font-size: 0.76rem;
    cursor: pointer;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    text-align: start;
  }

  .lang-option:hover {
    background: rgba(148, 163, 184, 0.14);
    color: var(--text-primary);
  }

  .lang-option.active {
    background: rgba(217, 171, 86, 0.18);
    color: var(--text-primary);
    font-weight: 600;
  }

  .opt-code {
    font-family: var(--font-mono);
    font-size: 0.65rem;
    color: var(--accent-gold);
  }
</style>
