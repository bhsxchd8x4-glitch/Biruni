# Biruni — Antigravity Starter Pack (v3 — Orchestrator-Ready)

Benannt nach dem Universalgelehrten **Al-Biruni (973–1048)**, der den Erdradius empirisch vermaß und vorurteilsfreie Vergleichsstudien auf Basis von Primärquellen begründete.

Dieses Starter-Paket bündelt die vollständige Architektur, Scoring-/Verifikationslogik, offene Datenquellen, Produkt-/Ökonomie-Spezifikation sowie die MoonBit-Starter-Typen im nativen **Google Antigravity**- und **Selûne**-Format – sauber auf **zwei Ökosysteme** beschränkt und gezielt für den **Antigravity Orchestrator Mode** (AI Pro Quota-effizient) vorbereitet:
- **MoonBit 1.0 RC1** (`core/`) für den deterministischen Rechen- & Verifikationskern
- **TypeScript (`pnpm` Workspace, Node 22+ LTS)** für Schema (`packages/schema/`), Fixture-First ETL-Pipeline (`pipeline/`) und **Svelte 5** PWA (`web/`)

## Eingebaute Orchestrator- & Quota-Schutzregeln (v3)
1. **Atomare Work Packages (`WP-1.1a` bis `WP-1.4a`):** Kleine, parallelisierbare Arbeitspakete mit engen Dateigrenzen und frischen Sub-Agent-Kontexten statt aufgeblähter Langlauf-Threads.
2. **Zweistufige Verifikation (`moon test` vor `moon prove`):** `OBL-01`–`OBL-06` werden in Milestone 1.1 über schnelle Unit-/Property-Tests abgesichert; `moon prove` und `core/obligations.mars` laufen erst nach dem Livegang der Karte im dedizierten Härtungs-Sprint **Milestone 1.4**.
3. **Fixture-First Offline-ETL:** Rohdaten der APIs werden einmalig lokal unter `pipeline/fixtures/` eingefroren (`fetch:fixtures`), sodass Parsing, ISO-3-Mapping und Tests (`build:offline`, `test:offline`) offline ohne API-Retry-Loops laufen.

## Schnellstart mit Antigravity (Orchestrator Mode)
1. Entpacke dieses Archiv in ein neues Git-Repository (`cd biruni && git init`).
2. Öffne den Ordner `biruni/` in **Google Antigravity** im **Orchestrator Mode**.
   - `AGENTS.md` wird automatisch als globale Projektleitplanke geladen.
   - `.agents/rules/*.md` werden automatisch anhand ihrer `glob`-Trigger aktiv, sobald ein Sub-Agent in `core/`, `packages/schema/`, `pipeline/`, `data/` oder `web/` arbeitet.
3. Kopiere den Start-Prompt aus `docs/antigravity-kickoff-prompt.md` in den Orchestrator.

## Enthaltenes Inhaltsverzeichnis
- `AGENTS.md` — Globale Projektverfassung inkl. Orchestrator- & Quota-Regeln
- `pnpm-workspace.yaml` — TypeScript-Monorepo-Definition (`packages/*`, `pipeline`, `web`)
- `.gitignore` — Hält Build-Artefakte und Bulk-Fixtures (`pipeline/fixtures/`) aus Git heraus
- `README.md` — Kurzübersicht & Setup-Checkliste
- `.agents/rules/moonbit-core.md` — Regeln für MoonBit 1.0 RC1 & zweistufige Verifikation (M1.1 vs. M1.4)
- `.agents/rules/data-pipeline.md` — TypeScript-ETL-, Fixture-First-, Zod-, ISO-3- & Manifest-Regeln
- `.agents/rules/web-frontend.md` — Svelte-5-Runes-, MapLibre- & Glass-Box-UX-Regeln
- `docs/architecture.md` — 4-Schichten-Architektur, Wasm-Bridge & Midnight-Weichenstellungen
- `docs/scoring-model.md` — Scoring-Pipeline, Dalio-Erweiterungen, Anti-Bias, Trust Tiers & Bridging-Medienscore
- `docs/data-sources.md` — 10 offene Indikatoren, API-Endpunkte, Fixture-Workflow & ETL-Fallstricke
- `docs/product-and-economics.md` — Svelte-5-PWA-UX, Hosting-Kosten, Open-Source-Lizenzen & Midnight-DUST-Ökonomie
- `docs/obligations-spec.md` — Die 6 Invarianten (`OBL-01`–`OBL-06`) mit zweistufiger Durchsetzung
- `docs/mvp-roadmap.md` — Atomare Work Packages (`WP-1.1a` bis `WP-1.4a`) + Phase 2 & 3
- `docs/antigravity-kickoff-prompt.md` — Direkt nutzbarer Orchestrator-Start-Prompt
- `core/src/model.mbt` — MoonBit-1.0-RC1-Starter-Typen (`Entity`, `Claim`, `VerificationRef`, `ScoreOutcome`)
- `data/world_data.example.json` & `data/manifest.example.json` — Kanonische JSON-Beispiele
