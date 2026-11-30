# Deploying to GitHub Pages

The site is built and deployed by GitHub Actions (`.github/workflows/deploy.yml`). After the CI workflow succeeds on a push to `master`, the workflow builds the app and publishes `dist/` using the GitHub Pages deployment actions.

One-time setup:

1. In the repository, go to **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.

After that, every push to `master` that passes CI is deployed automatically. There is no `gh-pages` branch and no manual deploy script.

Notes:
- The app `base` URL is set to `/sport-results/` in `vite.config.js` so assets load correctly on GitHub Pages.
- GitHub Pages cannot set response headers, so the Content-Security-Policy is injected as a `<meta>` tag at build time (see `cspPlugin` in `vite.config.js`). If you add a new API host, add it to `connect-src` there.
- The `homepage` field in `package.json` points to `https://UlrikeHeidler.github.io/sport-results` — update this if you deploy under a different owner or repo name.
