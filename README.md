# Zangetsu Public-Domain Sources & Extension Template

Working native Zangetsu JavaScript providers for **Internet Archive** (public-domain movies, classic animation, and Creative Commons open shorts), plus reusable starter templates for building your own custom sources.

Compatible with Android, Android TV, iOS, tvOS, and Desktop.

## Working Sources Included (`index.json`)

| Source | Type | Catalog | Features |
| --- | --- | --- | --- |
| **Archive.org Movies** (`providers/archive-movies.js`) | `movie` | Public-domain feature films (`feature_films`) | Paginated home rows, search, `.mp4` streams, `.vtt`/`.srt` subtitles, quality & low-res settings |
| **Archive.org Animation** (`providers/archive-animation.js`) | `anime` | Classic cartoons, animation & open shorts (`animationandcartoons`) | Paginated home rows, Blender open movies, multi-episode grouping, `.mp4` streams, subtitles |

## Reusable Templates (`templates/`)

Not listed in `index.json` so they won't clutter Zangetsu with placeholder entries:

- `templates/template-anime.js` — anime template (`malId` tracker sync, sub/dub, `getHome`/`getHomePage`, `getSettings`)
- `templates/template-movie.js` — movies & series template (`tmdbId`/`tmdbIsTv`, `imdbId` Simkl sync)
- `templates/template-novel.js` — reading/novel template (`getText` + chapter mapping)

## Install in Zangetsu

1. Push this repository to **GitHub** (or any host that serves raw static files).
2. In Zangetsu, open **Settings → Sources → Add repo**.
3. Paste your raw manifest URL:
   ```text
   https://raw.githubusercontent.com/<user>/<repo>/main/index.json
   ```
4. Tap **Install** next to **Archive.org Movies** and/or **Archive.org Animation**.

## Local Testing & Validation

Requires Node.js 18+:

```bash
npm test
```

This runs `scripts/validate.js` (checks `index.json`, unique IDs, required exports, `getInfo()` parity, and `getSettings()` schema) followed by unit tests for both Archive.org providers and all three starter templates.

## Updating a Source

When editing a provider file, bump `VERSION` inside the `.js` file and `version` inside `index.json`. `npm run validate` verifies they match.

## License

MIT
