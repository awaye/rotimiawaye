# AGENTS.md — rotimiawaye.com

Rules for any agent editing this repository (`awaye/rotimiawaye`):

1. **Pull first.** Always run `git pull origin main` before making changes so edits made in `/admin/` or `?edit` are never overwritten.
2. **Every page needs its own social preview (`og:image`).** Never let a new page or post fall back to the generic `/assets/photos/og.jpg`. `src/build.py` + `src/og.py` automatically generate a 1200x630 hero-matched JPEG in `dist/assets/_og/` for every page and blog post unless `share_image` is explicitly set in the page YAML (like `/before-we-press-play/`). After adding a page or changing templates, verify the built HTML carries its own `og:image` and that the file exists in `dist/`.
3. **Keep CMS config in sync.** If content fields change in `content/`, update `src/cms_config.py` and regenerate `admin/config.yml`.
4. **No secrets in git.** This is a public repository. Keep all API keys and OAuth secrets in Cloudflare Pages environment variables only.
5. **Ask Rotimi before pushing to `main`.** Every push to `main` deploys live to `rotimiawaye.com` via Cloudflare Pages in ~40 seconds.
