<script lang="ts">
  import type { NormalizationMode, ScoreOutcome } from "@biruni/schema";
  import { i18n } from "../i18n/store.svelte";
  import type { SelectedCountry } from "../map/controller";

  interface Props {
    countries: SelectedCountry[];
    outcomeById: Map<string, ScoreOutcome>;
    mode: NormalizationMode;
    onSelect: (country: SelectedCountry) => void;
  }

  let { countries, outcomeById, mode, onSelect }: Props = $props();

  let query = $state<string>("");
  let open = $state<boolean>(false);
  let activeIndex = $state<number>(0);
  let inputEl = $state<HTMLInputElement | null>(null);
  let rootEl = $state<HTMLDivElement | null>(null);

  const localizedCountries = $derived.by(() => {
    const loc = i18n.locale;
    return countries
      .map((c) => ({
        country: c,
        displayName: i18n.countryName(c.id, c.name),
      }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName, loc));
  });

  const matches = $derived.by(() => {
    const q = query.trim().toLowerCase();
    if (!q) return localizedCountries.slice(0, 8);
    const starts: typeof localizedCountries = [];
    const contains: typeof localizedCountries = [];
    for (const item of localizedCountries) {
      const dispL = item.displayName.toLowerCase();
      const origL = item.country.name.toLowerCase();
      const idL = item.country.id.toLowerCase();
      if (idL === q || dispL.startsWith(q) || origL.startsWith(q)) {
        starts.push(item);
      } else if (dispL.includes(q) || origL.includes(q) || idL.includes(q)) {
        contains.push(item);
      }
    }
    return [...starts, ...contains].slice(0, 8);
  });

  function formatOutcomePill(id: string): { text: string; muted: boolean } {
    const outcome = outcomeById.get(id);
    if (!outcome) return { text: "—", muted: true };
    if (outcome.type === "InsufficientData") {
      return { text: i18n.m.search.insufPill, muted: true };
    }
    const v = outcome.score.overall_score;
    const text = mode === "ZScore" ? `${v >= 0 ? "+" : ""}${v.toFixed(2)}σ` : v.toFixed(1);
    return { text, muted: false };
  }

  function pick(country: SelectedCountry): void {
    query = "";
    open = false;
    activeIndex = 0;
    inputEl?.blur();
    onSelect(country);
  }

  function handleKeydown(e: KeyboardEvent): void {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      open = true;
      if (matches.length > 0) activeIndex = (activeIndex + 1) % matches.length;
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      open = true;
      if (matches.length > 0) activeIndex = (activeIndex - 1 + matches.length) % matches.length;
    } else if (e.key === "Enter" && open && matches.length > 0) {
      e.preventDefault();
      const chosen = matches[activeIndex] ?? matches[0];
      if (chosen) pick(chosen.country);
    } else if (e.key === "Escape") {
      if (open || query) {
        e.stopPropagation();
      }
      open = false;
      query = "";
      inputEl?.blur();
    }
  }

  function handleWindowKeydown(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    const inField =
      target !== null &&
      (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
    if ((e.key === "/" && !inField) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) {
      e.preventDefault();
      open = true;
      inputEl?.focus();
    }
  }

  function handleWindowPointerDown(e: PointerEvent): void {
    if (!open || !rootEl) return;
    if (!rootEl.contains(e.target as Node)) {
      open = false;
    }
  }
</script>

<svelte:window onkeydown={handleWindowKeydown} onpointerdown={handleWindowPointerDown} />

<div class="search-root" bind:this={rootEl}>
  <div class="input-wrap" class:focused={open}>
    <svg class="search-icon" viewBox="0 0 20 20" width="14" height="14" fill="none" aria-hidden="true">
      <circle cx="9" cy="9" r="5.8" stroke="currentColor" stroke-width="1.6" />
      <line x1="13.4" y1="13.4" x2="17.5" y2="17.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
    </svg>
    <input
      bind:this={inputEl}
      type="search"
      role="combobox"
      class="search-input"
      placeholder={i18n.m.search.placeholder}
      aria-label={i18n.m.search.ariaLabel}
      aria-expanded={open}
      aria-controls="country-search-listbox"
      aria-autocomplete="list"
      autocomplete="off"
      spellcheck="false"
      bind:value={query}
      onfocus={() => {
        open = true;
        activeIndex = 0;
      }}
      oninput={() => {
        open = true;
        activeIndex = 0;
      }}
      onkeydown={handleKeydown}
    />
    {#if query}
      <button
        type="button"
        class="clear-btn"
        aria-label={i18n.m.search.clearAria}
        onclick={() => {
          query = "";
          activeIndex = 0;
          inputEl?.focus();
        }}
      >
        ×
      </button>
    {:else}
      <kbd class="kbd-hint desktop-only" aria-hidden="true">/</kbd>
    {/if}
  </div>

  {#if open}
    <ul id="country-search-listbox" class="dropdown glass-panel" role="listbox" aria-label={i18n.m.search.listboxAria}>
      {#if matches.length === 0}
        <li class="empty">{i18n.m.search.empty}</li>
      {:else}
        {#each matches as item, idx (item.country.id)}
          {@const pill = formatOutcomePill(item.country.id)}
          <li role="option" aria-selected={idx === activeIndex}>
            <button
              type="button"
              class="result-btn"
              class:active={idx === activeIndex}
              onmouseenter={() => {
                activeIndex = idx;
              }}
              onclick={() => pick(item.country)}
            >
              <span class="res-left">
                <span class="res-name">{item.displayName}</span>
                <span class="res-iso" dir="ltr">{item.country.id}</span>
              </span>
              <span class="res-score tabular" class:muted={pill.muted} dir="ltr">{pill.text}</span>
            </button>
          </li>
        {/each}
      {/if}
    </ul>
  {/if}
</div>

<style>
  .search-root {
    position: relative;
    width: 190px;
    flex-shrink: 0;
  }

  .input-wrap {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 8px;
    border-radius: 8px;
    background: rgba(7, 14, 24, 0.72);
    border: 1px solid var(--border-subtle);
    transition: border-color 0.14s ease, background 0.14s ease;
  }

  .input-wrap.focused {
    border-color: var(--border-gold);
    background: rgba(7, 14, 24, 0.92);
  }

  .search-icon {
    color: var(--text-muted);
    flex-shrink: 0;
  }

  .search-input {
    width: 100%;
    min-width: 0;
    border: none;
    outline: none;
    background: transparent;
    color: var(--text-primary);
    font-family: var(--font-sans);
    font-size: 0.75rem;
  }

  .search-input::placeholder {
    color: var(--text-muted);
  }

  .search-input::-webkit-search-cancel-button {
    -webkit-appearance: none;
    appearance: none;
  }

  .kbd-hint {
    font-family: var(--font-mono);
    font-size: 0.62rem;
    color: var(--text-muted);
    padding: 1px 4px;
    border-radius: 4px;
    border: 1px solid var(--border-subtle);
    flex-shrink: 0;
  }

  .clear-btn {
    appearance: none;
    border: none;
    background: transparent;
    color: var(--text-muted);
    cursor: pointer;
    font-size: 0.9rem;
    line-height: 1;
    padding: 0 2px;
  }

  .clear-btn:hover {
    color: var(--text-primary);
  }

  .dropdown {
    position: absolute;
    top: calc(100% + 6px);
    inset-inline-start: 0;
    inset-inline-end: auto;
    min-width: 248px;
    width: 256px;
    z-index: 45;
    list-style: none;
    margin: 0;
    padding: 5px;
    border-radius: var(--radius-md);
    border-color: var(--border-gold);
    background: var(--bg-glass-strong);
  }

  .result-btn {
    width: 100%;
    appearance: none;
    border: none;
    background: transparent;
    color: var(--text-primary);
    font-family: var(--font-sans);
    padding: 6px 8px;
    border-radius: 7px;
    cursor: pointer;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    text-align: start;
  }

  .result-btn.active,
  .result-btn:hover {
    background: rgba(217, 171, 86, 0.14);
  }

  .res-left {
    display: flex;
    align-items: baseline;
    gap: 6px;
    min-width: 0;
  }

  .res-name {
    font-size: 0.76rem;
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .res-iso {
    font-family: var(--font-mono);
    font-size: 0.64rem;
    color: var(--accent-gold);
    flex-shrink: 0;
  }

  .res-score {
    font-family: var(--font-mono);
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--accent-teal);
    flex-shrink: 0;
  }

  .res-score.muted {
    color: var(--text-muted);
    font-weight: 400;
  }

  .empty {
    padding: 8px 10px;
    font-size: 0.74rem;
    color: var(--text-muted);
    text-align: center;
  }

  @media (max-width: 640px) {
    .search-root {
      flex: 1 1 110px;
      width: auto;
      min-width: 105px;
    }

    .desktop-only {
      display: none;
    }

    .dropdown {
      inset-inline-start: auto;
      inset-inline-end: 0;
      width: 240px;
      min-width: 0;
    }
  }
</style>
