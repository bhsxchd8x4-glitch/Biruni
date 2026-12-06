# Biruni — Antigravity Orchestrator Kickoff Prompt (Copy & Paste)

Öffne den entpackten `biruni/` Ordner in **Antigravity** im **Orchestrator Mode** und gib folgenden ersten Prompt ein:

---

```text
Lies zuerst AGENTS.md, team/lessons.md, pnpm-workspace.yaml, alle Regeln unter .agents/rules/ sowie die Spezifikationen in docs/ (architecture.md, scoring-model.md, data-sources.md, product-and-economics.md, obligations-spec.md, mvp-roadmap.md) und das Starter-Datenmodell in core/src/model.mbt.

Wir arbeiten im Orchestrator Mode unter AI-Pro-Quota-Disziplin. Beachte dabei zwingend die Ausführungsregeln aus AGENTS.md:
1. Atomare Arbeitspakete & frische Sub-Agent-Kontexte: Zerlege Phase 1 exakt entlang der Work Packages WP-1.1a bis WP-1.4a aus docs/mvp-roadmap.md. Jeder Sub-Agent bearbeitet nur sein enges Paket, prüft sein Verification Gate und schließt sauber ab.
2. Zweistufige Verifikation: In Milestone 1.1 (WP-1.1a–c) werden OBL-01 bis OBL-06 ausschließlich über schnelle Unit- und Property-Tests (`moon test`) abgesichert. Führe in M1.1 KEIN `moon prove` und KEIN `core/obligations.mars` aus – formale Beweise sind strikt für den Härtungs-Sprint Milestone 1.4 (WP-1.4a) nach dem Livegang der Karte in M1.3 reserviert.
3. Fixture-First Offline-ETL: In Milestone 1.2 werden Live-API-Antworten einmalig über `fetch:fixtures` lokal in `pipeline/fixtures/` eingefroren; alle Transformationen und Tests (`build:offline`, `test:offline`) laufen ohne Netzwerkzugriffe.
4. Unabhängiger Prüfer & Eskalation: Nach jedem abgeschlossenen Work Package prüft der Read-Only-Subagent `@verifier` (`.agents/agents/verifier.md`) Pfade und führt das Verification Gate erneut aus (`ACCEPT` oder nummeriertes `REJECT`). Maximal 2 Fix-Runden; bei gleichem Fehler 2× sofort stoppen und rückfragen. Vor `/compact` kurzen Zwischenstand in `HANDOFF.md` sichern.

Erstelle jetzt einen kompakten Orchestrierungsplan für die erste Welle (WP-1.1a + WP-1.2a können parallel starten) inklusive der jeweiligen Verification Gates und warte auf mein Go, bevor Sub-Agents gestartet werden.
```
