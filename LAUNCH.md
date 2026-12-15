# Phase 1A release checklist

PixelRush is a static site with 50 game pages. Publishing, connecting a domain, enabling tracking and requesting ads are separate steps. The default build keeps ads and analytics off.

## Before publishing

- [ ] Review the [terms](site/terms/index.html) and [privacy notice](site/privacy/index.html) against the actual business identity, countries served, age groups, hosting provider, log retention and contact arrangements. These are draft site policies. Get jurisdiction-specific advice where needed.
- [ ] Decide how to receive private requests. The [support page](site/contact/index.html) currently directs only public bug reports to GitHub. A monitored public-facing address can be added with the `SUPPORT_EMAIL` build setting. Check the mailbox and update the privacy notice with the actual handling and retention policy.
- [ ] Use Safari on a physical iPhone and Chrome on a physical Android device. Check portrait and landscape, input near screen edges, sound after the first tap, pause and resume after switching apps, fullscreen exit and returning from a shared link.
- [ ] On each device, try a jump and duck in Sky Hop, hold and steer in Vertical Climb, double jump in Shadow Dash, serve a Ramen Rush order, tap a Gem Rush group, play a Daily Run, enter a Sudoku number and drag a piece in Pegs. Confirm that favorites survive reloading and that the menu stays reachable at larger text sizes.

## Repeatable preflight

Follow [the setup instructions](README.md#browser-checks) for the commands.

1. Run `npm run build` and `npm test`. The build checks puzzle file hashes, bundled license notices, game identifiers and font licenses. The tests exercise local links, mission values, a five-stage Shadow Dash simulation and disposable production builds.
2. Run the browser suite for Chromium, Firefox and WebKit. Playwright WebKit is useful for compatibility checks. It cannot verify iOS Safari’s device behavior.
3. Run `npm run test:performance` separately on an idle machine. It samples the home page, library, Sky Hop, Chess and Loopy. Repeat after deployment and compare with real-user metrics when enough traffic is available. A single simulated interaction cannot establish sitewide performance.
4. Inspect the [attributions](site/about/index.html). Retain the four board library notices, the puzzle collection and runtime notices, and both font licenses. The board libraries use MIT or BSD-2-Clause, the puzzles use MIT and the fonts use SIL OFL. These notices do not grant rights to unrelated assets.

## Phase 1A test record

The full browser suite passed on Chromium 156, Firefox 162 and Playwright WebKit 27.2 at 1366 × 900 and 390 × 844. The tests exercised the 13 arcade modes, Daily Run transitions, 4 classic game finishes, 34 puzzle boards and the support pages. The separate Shadow Dash simulation finished all five stages on 10 seeded courses. Neither test demonstrates that every possible course or puzzle can be solved.

One local Chromium run with fresh contexts and an idle host produced the following results. There was no network or CPU throttling. INP samples cover opening and closing the stats dialog. The host served uncompressed static files. Use these values as a development baseline. Field results require real visits.

| Route | Desktop LCP | Phone LCP | Desktop INP | Phone INP | CLS on both |
| --- | ---: | ---: | ---: | ---: | ---: |
| Home | 344 ms | 324 ms | 96 ms | 48 ms | 0 |
| Game library | 356 ms | 468 ms | 80 ms | 56 ms | 0 |
| Sky Hop | 272 ms | 312 ms | 80 ms | 48 ms | 0 |
| Chess | 224 ms | 204 ms | 72 ms | 56 ms | 0 |
| Loopy | 328 ms | 208 ms | 72 ms | 48 ms | 0 |

## On the deployed origin

- [ ] Serve `site/` from the root over HTTPS. Check a direct game link and refresh a puzzle board. Verify that the WASM response is `application/wasm`.
- [ ] Request a nonexistent nested path. Verify HTTP 404, the branded error page and working links to the game library and Daily Run. Netlify serves the top-level `404.html` automatically.
- [ ] Check `robots.txt` and all 57 sitemap URLs against the chosen domain. Keep favorites, puzzle frames and the error page out of the index. Confirm that challenge links use the clean game URL as canonical.
- [ ] Test real devices again on the public domain. Check slow connections, saved scores and whether the launch host adds any cookies, analytics or external requests. Align the privacy notice with what is actually served.
- [ ] Keep advertising off until account approval and the required consent flow are in place. Recheck privacy, consent withdrawal, ad placement and page performance whenever advertising changes.
