# Sports Results — Vibe-Coding Project

This application is a vibe-coding experiment — a learning playground, not a production-ready application.

Why this application exists
- To learn: I used this project to practice vibe-coding - how to do it and what are the pitfalls compared to classic coding.
- To experiment: Many components and utilities were written rapidly and iteratively while exploring ideas.
- To share the process: The code documents a development journey — decisions, corrections, and trade-offs are part of that story.

Important notes for visitors
- Not production-ready: This is intentionally informal and experimental. Do not treat the code here as best-practice examples for architecture, security, or performance.
- Rough edges expected: You will find quick hacks, debugging logs, TODOs, and places where I prioritized learning speed over polish.
- Judgment-free zone: If you spot issues, suggestions are welcome — but please remember this application documents a learning journey in vibe-coding - not how to properly write web-apps.

Acknowledgements
- This project was developed as a collaboration between a human developer and AI tools — a vibe-coding experiment that prioritized iteration and learning.

Sports data
- Most leagues use ESPN's public API. The German 3. Liga, DEL, and DEL2 use [OpenLigaDB](https://www.openligadb.de/), with data made available under the Open Database License (ODbL) 1.0.
- OpenLigaDB access is disabled by default. When enabled in Settings, the app requests its data separately from ESPN. On startup, it requests data once for each selected OpenLigaDB league; subsequent requests are limited to one per minute globally.

If you made it this far: thanks for being curious. The journey was the point, and I hope parts of this repo help you learn something too: https://github.com/UlrikeHeidler/sport-results