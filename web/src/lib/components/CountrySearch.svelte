<script lang="ts">
  import type { NormalizationMode, ScoreOutcome } from "@biruni/schema";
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

  const matches = $derived.by(() => {
    const q = query.trim().toLowerCase();
    if (!q) return countries.slice(0, 8);
    const starts: SelectedCountry[] = [];
    const contains: SelectedCountry[] = [];
    for (const c of countries) {
      const nameL = c.name.toLowerCase();
      const idL = c.id.toLowerCase();
      if (idL === q || nameL.startsWith(q)) {
        starts.push(c);
      } else if (nameL.includes(q) || idL.includes(q)) {
        contains.push(c);
      }
    }
    return [...starts, ...contains].slice(0, 8);
  });

  function formatOutcomePill(id: string): { text: string; muted: boolean } {
    const outcome = outcomeById.get(id);
    if (!outcome) return { text: "—", muted: true };
    if (outcome.type === "InsufficientData") return { text: "Insuf.", muted: true };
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
      if (chosen) pick(chosen);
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
      placeholder="Search country…"
      aria-label="Search country by name or ISO-3 code"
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
        aria-label="Clear search"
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
    <ul id="country-search-listbox" class="dropdown glass-panel" role="listbox" aria-label="Matching countries">
      {#if matches.length === 0}
        <li class="empty">No matching country</li>
      {:else}
        {#each matches as country, idx (country.id)}
          {@const pill = formatOutcomePill(country.id)}
          <li role="option" aria-selected={idx === activeIndex}>
            <button
              type="button"
              class="result-btn"
              class:active={idx === activeIndex}
              onmouseenter={() => {
                activeIndex = idx;
              }}
              onclick={() => pick(country)}
            >
              <span class="res-left">
                <span class="res-name">{country.name}</span>
                <span class="res-iso">{country.id}</span>
              </span>
              <span class="res-score tabular" class:muted={pill.muted}>{pill.text}</span>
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
    left: 0;
    right: 0;
    min-width: 248px;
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
    text-align: left;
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
      left: auto;
      right: 0;
      width: 240px;
      min-width: 0;
    }
  }
</style>
