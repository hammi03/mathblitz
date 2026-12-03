# Projekt: QuantQuiz (Repo `mathblitz`)

Die verbindlichen Projektregeln für alle Agenten stehen in `AGENTS.md` und werden hier importiert. Wer Regeln ändert, ändert sie dort, damit Claude Code, Codex und andere Agenten dieselben Regeln lesen.

@AGENTS.md

## Nur für Claude Code
- Unabhängige Prüfung gegen `docs/PRODUCT_SPEC.md`: Subagent `spec-reviewer` (`.claude/agents/spec-reviewer.md`).
- Die Projekt-Hooks in `.claude/settings.json` erzwingen vor Read/Grep/Bash eine graphify-Abfrage (siehe unten).

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- graphify does not index `css/style.css` or the SQL files (no extractor); read those directly.
