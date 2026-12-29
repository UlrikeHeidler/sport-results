[![CI](https://github.com/UlrikeHeidler/sport-results/actions/workflows/ci.yml/badge.svg)](https://github.com/UlrikeHeidler/sport-results/actions/workflows/ci.yml)
[![Pages Deploy](https://github.com/UlrikeHeidler/sport-results/actions/workflows/deploy.yml/badge.svg)](https://github.com/UlrikeHeidler/sport-results/actions/workflows/deploy.yml)

# Sports Results — Vibe-Coding Project

> This repository is a vibe-coding experiment — a learning playground, not a production example.

This app started as a personal exploration of building a real-time sports scoreboard UI while collaborating with AI. The goal here was the journey: learning, experimenting, iterating, and seeing how quickly ideas can be prototyped when pairing with AI tools.

Why this repo exists
- To learn: I used this project to practice React, Vite, and integrations with live data sources.
- To experiment: Many components and utilities were written rapidly and iteratively while exploring ideas.
- To share the process: The code documents a development journey — decisions, corrections, and trade-offs are part of that story.

Important notes for visitors
- Not production-ready: This is intentionally informal and experimental. Do not treat the code here as best-practice examples for architecture, security, or performance.
- Rough edges expected: You will find quick hacks, debugging logs, TODOs, and places where I prioritized learning speed over polish.
- Judgment-free zone: If you spot issues, suggestions are welcome — but please remember this repo documents a learning journey.

If you want to run or explore locally
- See `README_DEPLOY.md` for deployment instructions (this repo includes a GitHub Pages setup).
- To run locally in development:

```bash
npm ci
npm run dev
```

CI also runs these quality checks:

```bash
npm run test:ci
npm run lint
npm run typecheck
npm run build
```

The CI lint configuration checks security-sensitive JavaScript constructs. The
repository's broader legacy ESLint configuration currently reports existing
findings and is not used as a blocking CI gate.

Supported leagues: NFL, FBS, FCS (College Football), NHL, DEL, DEL2, MLB, WBC (World Baseball Classic), NBA, NCAAM, NCAAW, MLS, Bundesliga 1 & 2, 3. Liga, DFB-Pokal, UEFA Champions League, and FIFA World Cup. Most leagues use ESPN's public API; 3. Liga, DEL, and DEL2 use [OpenLigaDB](https://www.openligadb.de/) under ODbL 1.0. OpenLigaDB access is disabled by default and must be explicitly enabled in Settings; the opt-in is stored in a cookie. On startup, the app requests data once for each selected OpenLigaDB league; subsequent OpenLigaDB requests are limited to one per minute globally.

Favorite teams can be selected in Settings. Use the favorite-only view option there on smaller screens, or the Favorites switch in the compact header on larger screens, to filter the current games to those teams.

The detail view shows pre-game context for scheduled games, including available team records, rankings, recent results, and supported season statistics. Team Stats tabs are reserved for in-game statistics and stay hidden before play begins. Recent form is omitted for leagues without a supported team schedule.

Contributing
- Pull requests are welcome if you want to help harden pieces of this project.
- If you submit changes, please note whether they are refactors, bug fixes, or attempts to make the project production-ready.

Acknowledgements
- This project was developed as a collaboration between a human developer and AI tools — a vibe-coding experiment that prioritized iteration and learning.

If you made it this far: thanks for being curious. The journey was the point, and I hope parts of this repo help you learn something too.