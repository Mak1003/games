# PlayingMonkey

[Download the complete project](https://github.com/Mak1003/games/archive/refs/heads/rebrand/playing-monkey.zip) · [Browse game rules](site/catalog.js) · [Browser tests](tests/browser.cjs)

![PlayingMonkey skyline and neon racing car](site/assets/hero.webp)

PlayingMonkey is a browser arcade with **50 games**. The checked-in `site/` directory includes the HTML, artwork, fonts, game code and WebAssembly files. The standard build loads its assets locally. It uses browser storage for favorites and arcade progress.

The live arcade is at [playingmonkey.netlify.app](https://playingmonkey.netlify.app/). Browser saves and analytics choices belong to each web address. Players start fresh on the new address and need new invitations for multiplayer rooms. The internal `pixelrush` storage keys remain unchanged.

## Play locally

Download and extract the ZIP or clone this repository. In the folder containing `package.json`, use Node.js 22.12+ to start the complete arcade with a temporary in-memory room storage.

```sh
npm ci
npm start
```

Open [the local preview](http://127.0.0.1:3000/). Set `PORT` to preview on another port. A web server is needed for the module imports, root-relative URLs and WebAssembly. The local room store runs in memory and resets when the server stops. Use two independent browser profiles to try an invitation. The Python 3 command `python3 scripts/serve.py` serves the static files only, without online rooms.

## What's included

- **12 arcade games with 13 modes.** Sky Hop has Endless Run and Vertical Climb. The other games are Gem Rush, Shadow Dash, Canyon Loop, Rooftop Hoops, Slime Stack, Alpine Rally, Ramen Rush, Orbit Flip, Jelly Pairs, Goal Glow and Neon Drift. Five stages lead into endless play.
- **Four board classics.** Chess and Four in a Row support computer opponents and two players on one device or online through private rooms. Sudoku and Minesweeper are single-player.
- **34 portable puzzles.** Each puzzle has a separate game page, instructions, keyboard support and touch controls. Only the selected puzzle loads its WebAssembly module.
- **Daily Run** combines three arcade rounds of up to 20 seconds each. The lineup changes at midnight UTC. Custom challenges can be shared with a link. Challenge scores are self-reported.

## Phase 2A private rooms

In Chess or Four in a Row, choose **Online → Create private room**. Send the link or ten-character code to one friend. The friend opens the link and chooses **Join**, or enters the code in the same game. The host plays White or Gold. Use **Quick chat** for preset messages or emojis. A room lasts three hours. Reload in the original tab to recover a seat. Closing the tab may lose access.

The [browser client](site/classics/online.js) checks for updates about every 1.5–3 seconds in active games. It backs off when idle, stops in hidden tabs and resumes on activity. [The server](server/rooms.mjs) checks a random seat credential, move number and legal moves using the bundled game libraries. Each move, join or chat creates a separate immutable snapshot in Netlify Blobs. A conditional create reserves the next filename. If two actions compete, the second request must pass validation against the new position. Each snapshot includes seat key hashes, moves and the last eight quick messages. Older snapshots keep earlier messages until cleanup. An expiry check blocks late access and a daily function deletes expired records.

Run `npm run test:rooms` for isolated API checks. With the local server running and Chromium installed, run `npm run test:online` to exercise two independent browsers. The test creates real rooms at the configured `BASE_URL`, so use localhost by default.

Deploy the entire repository to Netlify with Functions and Blobs available. The Netlify runtime supplies storage access directly. No SQL database, migration or manually configured token is needed. Production uses a private site-wide store, with separate deploy-scoped storage for previews. Only the room function handles player requests. A static upload alone cannot serve `/api/rooms`. Monitor function usage and storage limits as more people play.

## Edit and rebuild

Use Node.js 22.12 or newer. Run commands from the repository root.

| File or directory | Purpose |
| --- | --- |
| [site/catalog.js](site/catalog.js) | Game IDs, categories, tips, rules and credits. Preserve numeric IDs for existing saves. |
| [build.js](build.js) | Page templates, metadata, credits, optional ads, integrity checks and sitemap generation. |
| [scripts/info.cjs](scripts/info.cjs) | Contact, terms, privacy and 404 templates. |
| [site/app.js](site/app.js) and [site/style.css](site/style.css) | Discovery, search, favorites, player stats and shared interface. |
| [site/engine.js](site/engine.js), [site/levels.js](site/levels.js), [site/runner.js](site/runner.js) | Arcade simulation, level rules and Endless Run. |
| [site/classics](site/classics) and [site/boards](site/boards) | Board interfaces and puzzle controls. |
| [site/vendor](site/vendor) | Self-hosted third-party libraries, puzzle modules and license notices. |
| [scripts/art.cjs](scripts/art.cjs) | Generates pixel artwork and compact arcade thumbnails in [site/assets](site/assets). |

Run `npm run build` after editing templates or the catalog. This regenerates the HTML in `site/`, so make page changes in the generator. Run `npm test` to check internal links, artwork, game rules and the five-stage Shadow Dash simulation on ten seeded courses. The same test command builds temporary release copies to verify canonical URLs, the sitemap, support settings, privacy disclosures and advertising options. Neither command requires npm dependencies.

### Browser checks

With the local server running, open another terminal in the repository root.

```sh
npm ci
npx playwright install chromium firefox webkit
npm run test:browser
BROWSER=firefox npm run test:browser
BROWSER=webkit npm run test:browser
npm run test:performance
```

The browser suite runs at 1366 × 900 and with touch enabled at 390 × 844. Firefox uses a narrow desktop viewport with touch. The Pegs drag uses Chromium’s touch protocol on mobile and mouse input elsewhere. Tests cover browsing, support pages, 404 recovery, 13 arcade modes, Daily Run transitions, all four classic game finishes and interactions with every puzzle. They do not solve each puzzle or replace testing on physical phones. Linux WebKit and Firefox may also need Playwright’s system dependencies.

Set `BASE_URL` to test another server. Set `CHROMIUM_PATH`, `FIREFOX_PATH` or `WEBKIT_PATH` to select a compatible browser binary. If present, `/usr/bin/chromium` is preferred over Playwright’s Chromium.

Run the performance check by itself on an idle machine. It loads five routes in separate Chromium contexts at both sizes. It records transferred bytes before clicking, largest contentful paint (LCP), cumulative layout shift (CLS), and interaction to next paint (INP) for opening and closing player stats. The test injects the web-vitals library locally. No metrics script ships with the site. These are lab samples. Field performance depends on actual users, devices, network conditions and hosting.

The 12 illustrated arcade covers (760 × 504 WebP) and the Neon Drift banner are source assets in `site/assets/`. Running `npm run art` keeps these originals intact. It creates 380 × 252 card thumbnails in `site/assets/thumbs/` and regenerates pixel-art scenery, board game covers and the avatar. Use `ART_ONLY=sky-hop npm run art` to refresh one thumbnail after replacing its original.

## Publish

Host **the contents of `site/` at the root of an HTTPS domain**. The host must serve directory indexes and use `application/wasm` for WebAssembly. A project subdirectory such as `/games/` will conflict with the site's own routes. A Netlify configuration is included.

Set `SITE_URL` to the public HTTPS origin without a path. On Netlify the build can use its `URL` variable. For example, replace the domain here with the actual host.

```sh
SITE_URL=https://example.com npm run build
```

This produces absolute canonical and social links, structured data, `robots.txt` and a sitemap for 64 public pages. The 404 page, favorites and puzzle frames are excluded from indexing. Submit the live sitemap in Search Console after verifying the domain.

### Search and sharing

The library links to seven static category pages. Edit the titles, examples and category descriptions in [scripts/guides.cjs](scripts/guides.cjs). Run `npm run social` with the Playwright dependencies after updating artwork or game names. This generates 59 share cards at 1200 × 630 in [site/assets/share](site/assets/share). The images are referenced in social metadata and do not load with the game grid.

See [Phase 1C setup](LAUNCH.md#phase-1c-search-and-measurement) for Search Console and Bing verification, sitemap submission, optional GA4 consent and domain changes. The optional public build variables are `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` and `GA4_ID`. Never use private keys as build identifiers.

### Netlify

When connecting the existing GitHub repository, use the repository root as the base directory. [netlify.toml](netlify.toml) selects Node.js 22, runs `node build.js && npm test` and publishes `site/`. The build uses Netlify’s primary HTTPS address for canonical links and the sitemap unless you supply a different `SITE_URL`. Keep the build command enabled so that Netlify generates these files for the assigned address. Ads and analytics are off by default.

The generated [site/_headers](site/_headers) applies security headers and the WebAssembly content type. Netlify branch deploys and deploy previews add an HTTP noindex directive and omit advertising, even if production ad variables are available. The preview URL is still reachable by anyone allowed by your Netlify access settings.

After a production deploy, use the exact public origin to check all 64 pages, sitemap links, response headers, the error page and game resources. Replace the example address with the assigned Netlify hostname or verified custom domain.

```sh
SITE_URL=https://example.com npm run test:hosted
```

The check sends read-only HTTP requests. For a local rehearsal, run a build with the same `SITE_URL`, serve it with `npm start`, and add `BASE_URL=http://127.0.0.1:3000` to the test command. Local checks skip the Netlify-specific response headers. Verify those and the live TLS certificate again on the public origin.

### Support and launch review

The default [Contact page](site/contact/index.html) links to the public GitHub issue tracker for bug reports. It warns players to keep private details out of reports. Production sets the public `SUPPORT_EMAIL` build variable. Contact, Privacy and Terms use it for private support requests. Keep that mailbox monitored. Don’t put a password, token or other secret in that setting.

Before public launch, review the [terms](site/terms/index.html) and [privacy text](site/privacy/index.html) for the actual operator, jurisdiction, audience, hosting logs and contact arrangements. Keep all credit files in the deployment. Check the [release checklist](LAUNCH.md) for remaining live and physical-device checks.

### Advertising

Ads are off by default. Follow [Phase 1D](LAUNCH.md#phase-1d-adsense) for review, audience safety, consent and rollback.

- Set only `ADSENSE_CLIENT` (a public `ca-pub-` ID with 16 digits) and the production HTTPS origin for AdSense review. This emits the verification meta tag and direct seller record in `ads.txt`. No Google ad script or ad slot loads.
- Only after approval and consent configuration, set a numeric `ADSENSE_SLOT` and `ADSENSE_ENABLED=true` to allow a single manual placement on the homepage and All games. Leave Auto ads off. Set `ADSENSE_ENABLED=false` and rebuild to pause delivery while retaining verification.
- A direct sponsor can instead use `SPONSOR_NAME` and an HTTPS `SPONSOR_URL`. This is a labelled text link. Do not mix it with ad serving.

Run `npm run test:ads` with the browser dependencies installed. The test uses a disposable build and intercepts network requests. It checks simulated consent states, age restrictions, withdrawal, Global Privacy Control and placement on desktop and phone layouts. It never requests real ads.

## Third-party licenses

Keep the license files and attributions with redistributed copies. The [About page](site/about/index.html) and individual game pages carry credits.

- [chess.js](site/vendor/chess.js/LICENSE.txt) uses BSD-2-Clause. [sudoku-core](site/vendor/sudoku-core/LICENSE.txt), [four-in-a-row](site/vendor/four-in-a-row/LICENSE.txt) and [minesweeper](site/vendor/minesweeper/LICENSE.txt) use MIT. See [versions and upstream package hashes](site/vendor/sources.json).
- The 34 puzzle modules come from [Simon Tatham’s Portable Puzzle Collection](https://www.chiark.greenend.org.uk/~sgtatham/puzzles/). See the [MIT notice](site/vendor/sgt/LICENSE.txt), [Emscripten](site/vendor/sgt/EMSCRIPTEN-LICENSE.txt), [musl](site/vendor/sgt/MUSL-COPYRIGHT.txt) and [source and module hashes](site/vendor/sgt/sources.json). PlayingMonkey uses an adapted shared loader and a separate frame per board.
- [DM Sans](site/assets/dm-sans-LICENSE.txt) and [Russo One](site/assets/russo-one-LICENSE.txt) use the SIL Open Font License.

These terms apply to their respective components only.
