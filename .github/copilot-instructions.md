# Sports Results App — Guide for AI Assistants

Frontend-only React 18 + Vite app showing live sports scores. There is no backend. It is a public,
experimental project (see `README.md`), deployed to GitHub Pages.

## Commands

```bash
npm run dev         # http://localhost:5173/sport-results/ (note the base path)
npm run build       # production build into dist/
npm run test:ci     # Vitest, single run (use `npm test` for watch mode)
npm run lint        # ESLint (security-focused CI config)
npm run typecheck   # tsc --noEmit
npm run test:e2e    # Playwright
```

CI runs test:ci, lint, typecheck and build. Deployment is described in `README_DEPLOY.md`.

## Data flow

```
ESPN API / OpenLigaDB
  → services/sportsApi.js (ESPN) · services/openLigaDbApi.js
  → services/normalizeScoreboard.js, normalizeGameSummary.js, normalizeStatus.js, normalizeSituation.js
  → App.jsx (state) → hooks/useGameFiltering.js
  → components/layout/ActiveGameLayout.jsx
  → components/game-tiles/GameTileFactory.jsx → sport-specific tile (extends BaseGameTile.jsx)
```

- Request helpers with retry/timeout: `services/apiRequest.js`, `services/cachedJson.js`.
- Incremental refresh: `services/incrementalUpdates.js` and `hooks/useIncrementalUpdates.js`.
- Display formatting (status text, times): `services/gamePresentation.js`.
- Provider payloads are untrusted: normalize and validate them; never render API strings as HTML.

## Configuration lives in `src/config/constants.js`

`API_ENDPOINTS`, `LEAGUE_INFO` (name, sport, emoji), `LEAGUE_COLORS`, `SPORT_GROUPS`,
`ESPN_STANDINGS_LEAGUES`, `OPENLIGADB_LEAGUES`, `DEFAULT_SETTINGS`, `STATUS_TYPES`.
Look leagues up with `getLeagueInfo` / `getLeagueColors`: they accept only known keys and fall back
safely for unknown or hostile input. Do not index these objects directly with API-supplied strings.

## Adding a league

1. Add the endpoint to `API_ENDPOINTS` (ESPN), or the league key to `OPENLIGADB_LEAGUES`.
2. Add entries to `LEAGUE_INFO`, `LEAGUE_COLORS` and `SPORT_GROUPS`.
3. If the payload differs from existing ones, extend the matching `normalize*.js` module.
4. A new sport needs its own tile in `components/game-tiles/`, registered in `GameTileFactory.jsx`.
5. A new API host must be added to `connect-src` in the `cspPlugin` in `vite.config.js`.
6. Add tests, including malformed or hostile payloads.

## Persistence and settings

- Settings: `localStorage` key `sportsAppSettings` (`hooks/useSettings.js`, validated in `utils/storage.js`).
- Zoom: `sportsAppZoom`. OpenLigaDB opt-in: cookie `openLigaDbEnabled` (off by default).
- Treat stored values as untrusted and validate them on load.

## Styling

- Dark mode is `[data-theme="dark"]` on `<html>`, set by `useSettings`. Colors come from CSS variables in `src/index.css`.
- Game tiles take their league colors from the CSS custom properties `--league-primary` and `--league-bg`,
  set inline on the tile. All painting (including dark mode) happens in CSS, so do not add `!important` or inline backgrounds.
- Drag and drop uses `@hello-pangea/dnd`.

## Conventions

- Tests sit next to the code (`*.test.jsx`) or in `__tests__/`. New behavior needs tests, and input handling needs hostile-input tests.
