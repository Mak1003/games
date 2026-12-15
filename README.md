# PixelRush

[Download the complete project](https://github.com/Mak1003/games/archive/refs/heads/main.zip) · [Browse game rules](site/catalog.js) · [Browser tests](tests/browser.cjs)

![PixelRush skyline and neon racing car](site/assets/hero.webp)

PixelRush is a static browser arcade with **50 games**. The checked-in `site/` directory includes the HTML, artwork, fonts, game code and WebAssembly files. The standard build loads its assets locally. It uses browser storage for favorites and arcade progress.

## Play locally

Download and extract the ZIP or clone this repository. In the folder containing `package.json`, run the following with Python 3.

```sh
python3 -m http.server 3000 --directory site
```

Open [localhost on port 3000](http://localhost:3000/). A web server is needed for the module imports, root-relative URLs and WebAssembly. Installing npm packages is optional for playing.

## What's included

- **12 arcade games with 13 modes.** Sky Hop has Endless Run and Vertical Climb. The other games are Gem Rush, Shadow Dash, Canyon Loop, Rooftop Hoops, Slime Stack, Alpine Rally, Ramen Rush, Orbit Flip, Jelly Pairs, Goal Glow and Neon Drift. Five stages lead into endless play.
- **Four board classics.** Chess and Four in a Row support computer opponents and two players on one device. Sudoku and Minesweeper are single-player.
- **34 portable puzzles.** Each puzzle has a separate game page, instructions, keyboard support and touch controls. Only the selected puzzle loads its WebAssembly module.
- **Daily Run** combines three arcade rounds of up to 20 seconds each. The lineup changes at midnight UTC. Custom challenges can be shared with a link. Challenge scores are self-reported.

## Edit and rebuild

Use Node.js 20 or newer. Run commands from the repository root.

| File or directory | Purpose |
| --- | --- |
| [site/catalog.js](site/catalog.js) | Game IDs, categories, tips, rules and credits. Preserve numeric IDs for existing saves. |
| [build.js](build.js) | Page templates, metadata, credits, optional ads, integrity checks and sitemap generation. |
| [site/app.js](site/app.js) and [site/style.css](site/style.css) | Discovery, search, favorites, player stats and shared interface. |
| [site/engine.js](site/engine.js), [site/levels.js](site/levels.js), [site/runner.js](site/runner.js) | Arcade simulation, level rules and Endless Run. |
| [site/classics](site/classics) and [site/boards](site/boards) | Board interfaces and puzzle controls. |
| [site/vendor](site/vendor) | Self-hosted third-party libraries, puzzle modules and license notices. |
| [scripts/art.cjs](scripts/art.cjs) | Generates the artwork under [site/assets](site/assets). |

Run `npm run build` after editing templates or the catalog. This regenerates the HTML in `site/`, so make page changes in the generator. Run `npm test` to check internal links, artwork, game rules and the five-stage Shadow Dash simulation on ten seeded courses. Neither command requires npm dependencies.

### Browser checks

With the local server running, open another terminal in the repository root.

```sh
npm ci
npx playwright install chromium
npm run test:browser
```

The suite uses Chromium at 1366 × 900 and emulated touch at 390 × 844. It checks discovery, the 13 arcade modes, Daily Run transitions, four board game finishes and interactions with each puzzle. It does not solve every puzzle or test physical phones. Set `BASE_URL` to change the local server address or `CHROMIUM_PATH` to choose an installed Chromium executable. If present, `/usr/bin/chromium` is used by default.

Run `npm run art` with the same browser dependencies to regenerate the 64 WebP images. Use `ART_ONLY=hero,sky-hop npm run art` in a POSIX shell to regenerate selected images.

## Publish

Host **the contents of `site/` at the root of an HTTPS domain**. The host must serve directory indexes and use `application/wasm` for WebAssembly. A project subdirectory such as `/games/` will conflict with the site's own routes. A Netlify configuration is included.

Set `SITE_URL` to the public HTTPS origin without a path. On Netlify the build can use its `URL` variable. For example, replace the domain here with the actual host.

```sh
SITE_URL=https://example.com npm run build
```

This produces absolute canonical and social links, structured data, `robots.txt` and a sitemap for 55 public pages. Favorites and puzzle frames are excluded from indexing. Submit the live sitemap in Search Console after verifying the domain.

### Advertising

Ads are off by default. Configure one option in the hosting provider's build environment.

- A direct sponsor uses `SPONSOR_NAME` and an HTTPS `SPONSOR_URL`.
- Google AdSense uses `SITE_URL`, an approved publisher's `ADSENSE_CLIENT` in the form `ca-pub-` followed by 16 digits, and the numeric `ADSENSE_SLOT`. This generates `ads.txt` for a direct publisher. Verify the entry against your account.

Before enabling AdSense, integrate a consent manager that meets applicable requirements, update the privacy text and verify the provider's policies for your audience. [site/consent.js](site/consent.js) only requests ads when your consent manager sets `window.pixelRushAdsAllowed = true` before the script runs or dispatches `window.dispatchEvent(new Event('pixelrush:ads-allowed'))` after consent. Global Privacy Control blocks the request. Account approval, consent management and revenue are outside this project.

## Third-party licenses

Keep the license files and attributions with redistributed copies. The [About page](site/about/index.html) and individual game pages carry credits.

- [chess.js](site/vendor/chess.js/LICENSE.txt) uses BSD-2-Clause. [sudoku-core](site/vendor/sudoku-core/LICENSE.txt), [four-in-a-row](site/vendor/four-in-a-row/LICENSE.txt) and [minesweeper](site/vendor/minesweeper/LICENSE.txt) use MIT. See [versions and upstream package hashes](site/vendor/sources.json).
- The 34 puzzle modules come from [Simon Tatham’s Portable Puzzle Collection](https://www.chiark.greenend.org.uk/~sgtatham/puzzles/). See the [MIT notice](site/vendor/sgt/LICENSE.txt), [Emscripten](site/vendor/sgt/EMSCRIPTEN-LICENSE.txt), [musl](site/vendor/sgt/MUSL-COPYRIGHT.txt) and [source and module hashes](site/vendor/sgt/sources.json). PixelRush uses an adapted shared loader and a separate frame per board.
- [DM Sans](site/assets/dm-sans-LICENSE.txt) and [Russo One](site/assets/russo-one-LICENSE.txt) use the SIL Open Font License.

These terms apply to their respective components only.
