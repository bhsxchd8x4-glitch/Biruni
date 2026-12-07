---
trigger: glob
description: "Svelte 5 (Runes), MapLibre GL JS, PWA, Glass-Box UX, and performance rules for the Biruni browser frontend in web/."
globs: **/web/**/*
---

# Web Frontend Rules (`web/`)

## Stack & Svelte 5 Conventions (Locked)
- Build a static **Progressive Web App (PWA)** using **Svelte 5 + TypeScript + Vite + MapLibre GL JS** (zero backend runtime dependency in v1).
- Use **Svelte 5 Runes** (`$state`, `$derived`, `$effect`, `$props`) consistently—do not mix legacy Svelte 4 `export let` or `$:` reactive statements.
- Import shared JSON/bridge types strictly from `@biruni/schema` (`packages/schema/`).
- Consume the compiled MoonBit core (`core/`) strictly via the Wasm/JS bridge defined in `docs/architecture.md`.
- **Zero scoring math in TypeScript/Svelte:** Never compute normalizations, weighted averages, coverage thresholds, Z-scores, or trend arrows in frontend code. Always delegate to the MoonBit engine.

## MapLibre Isolation & Performance
- Encapsulate the imperative **MapLibre GL JS** instance cleanly in a dedicated TypeScript controller / Svelte action so slider drags update MapLibre feature-states directly without triggering full component tree re-renders.
- Load `data/world_data.json`, `data/manifest.json`, and `data/countries.geojson` once at startup and initialize the MoonBit core via `load_snapshot()`.
- On slider or mode changes, pass only the lightweight `WeightProfile` JSON to `compute_all_scores()` and update MapLibre colors in `< 16 ms`.
- Mirror active perspective state (`preset`, custom weights, `mode=anchored|zscore`, `agg=arith|geom`, `focus=ISO3`) in URL query parameters so any viewpoint is shareable via link.

## Glass-Box & Anti-Bias UX Requirements
- **3-Second Clarity:** Full-screen interactive world map with a clean floating control bar for presets (`Balanced`, `Economy`, `Ecology`, `Freedom & Media`) and expandable weight sliders.
- **Insufficient Data Representation:** Countries returning `ScoreOutcome::InsufficientData` must be rendered with a distinct neutral/hatched pattern—never colored like a low score (`0`).
- **Diverging Scale for Z-Score Mode:** When `NormalizationMode::ZScore` is active, switch the choropleth palette to a diverging color scale centered at `0.0`.
- **Glass-Box Country Drawer:** Clicking a country opens an animated detail drawer (using Svelte built-in transitions; right panel on desktop, bottom sheet on mobile) showing:
  - Overall score, `TrendDirection` (`delta_3y` / `delta_5y`), `coverage_ratio`, and `freshness_score`.
  - Expandable per-indicator breakdown: raw value + `observed_year`, `unit_scope`, `reliability` badge, anchor range, normalized value, effective weight, `TrustTier` badge, and clickable primary source + methodology URLs.
- **Neutrality & Attribution Footer:** Explicitly credit Natural Earth (noting its *de facto* boundary policy) and all upstream data publishers with their respective licenses.

## Visual & Performance Gate (Layer 3 — Mandatory Before `@verifier`)
- A green `svelte-check` / `vite build` is necessary but **not sufficient** for UI work packages (`WP-1.3a`–`WP-1.3c`).
- Before invoking `@verifier`, verify the built or running app in the `browser` subagent and capture **at least two screenshots**: Desktop (`1440×900`) and Mobile (`390×844`) covering the active WP states (map choropleth + `InsufficientData` styling, preset/Z-score toggle in `WP-1.3b`, open Glass-Box drawer + footer in `WP-1.3c`).
- Record real timing evidence proving slider recomputation stays `< 16 ms` (`WP-1.3b+`).
- Pass the host-verified screenshot paths and timing output to `@verifier` so it can perform an independent multimodal inspection via `read_file`.
