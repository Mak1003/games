# PlayingMonkey

[Deploy and maintain the Ubuntu server for playingmonkey.in](ops/production/README.md)

[Download the complete project](https://github.com/Mak1003/games/archive/refs/heads/server/production.zip) · [Browse game rules](site/catalog.js) · [Browser tests](tests/browser.cjs)

![PlayingMonkey skyline and neon racing car](site/assets/hero.webp)

PlayingMonkey is a browser arcade with **98 listed games**. The checked-in `site/` directory includes the HTML, artwork, fonts, game code and WebAssembly files. The catalog and covers are local. Eight games connect to external hosts only after launch. It uses browser storage for favorites and arcade progress.

Ubuntu is the primary deployment target. Netlify is for testing only. The self-hosted release includes optional password accounts, [Google sign-in](ops/production/README.md#phase-3d1-google-sign-in) and [opt-in Drive saves](ops/production/README.md#phase-3d2-google-drive-saves). The Phase 2C pilot stays separate over SSH. Browser saves and analytics choices belong to each web address. Players start fresh on the new address and need new invitations for multiplayer rooms. The internal `pixelrush` storage keys remain unchanged.

## Play locally

Download and extract the ZIP or clone this repository. In the folder containing `package.json`, use Node.js 22.12+ to start the complete arcade with a temporary in-memory room storage.

```sh
npm ci
npm start
```

Open [the local preview](http://127.0.0.1:3000/). Set `PORT` to preview on another port. A web server is needed for the module imports, root-relative URLs and WebAssembly. The local room store runs in memory and resets when the server stops. Use two independent browser profiles to try an invitation. The Python 3 command `python3 scripts/serve.py` serves the static files only, without online rooms.

## What's included

- **11 listed arcade games.** Sky Hop has Endless Run and Vertical Climb. The other games are Gem Rush, Shadow Dash, Canyon Loop, Slime Stack, Alpine Rally, Ramen Rush, Orbit Flip, Jelly Pairs, Goal Glow and Neon Drift. Five stages lead into endless play.
- **30 solo mini games.** Play short rounds with touch, a mouse or the keyboard. Try Star Patrol, Bubble Bay, Fruit Flick, Gear Shift, Potion Sort or Tile Forge. Each game has a practice problem and a local best score. Press P to pause. Use the Restart button for a fresh round.
- **15 PlayingMonkey room games.** Coconut Bank, Market Mix, Last Lantern, Ludo, Snakes and Ladders, Memory Match and Crazy Eights have 2–4 seats, with computer, pass-and-play and online modes. Chess, Four in a Row, Checkers, Reversi, Gomoku and Dots and Boxes support online play, two players on one device and a computer opponent. Sudoku and Minesweeper have solo and online modes.
- **34 portable puzzles.** Each puzzle has a separate game page, instructions, keyboard support and touch controls. Only the selected puzzle loads its WebAssembly module.
- **Daily Run** combines three arcade rounds of up to 20 seconds each. The lineup changes at midnight UTC. Custom challenges can be shared with a link. Challenge scores are self-reported.

- **8 partner games.** Splash Rivals, Bean Party Obby, Crash Courier, Iron Tank 3D, Drunk Basket and Rumble Trail use [GameMonetize publisher frames](https://gamemonetize.com/faq). Sandspiel loads from sandspiel.club. OpenFront requires a new tab because its host limits embedding. These games use their own servers and controls. PlayingMonkey rooms, accounts, chat, sound controls and ranking verification do not extend to these games.

Rooftop Hoops and Island Rush are unlisted and excluded from the sitemap. Their URLs and numeric IDs still work for old favorites, Daily Run and room invitations. Drunk Basket and OpenFront have new IDs and separate progress.

### Testing hosted games

Start the server, then run `npm run test:partners` in another terminal. This checks launches on desktop and phone layouts with stubbed third-party responses. Before public release, check the actual games and provider consent flow from the final HTTPS origin. Publisher ads may be present even when PlayingMonkey AdSense is off. No payout account is configured by this change.

## Game guides

See [the guide index](site/guides/index.html) or visit `/guides/` on the running server. Edit the longer walkthroughs in [articles.cjs](scripts/articles.cjs) and game exercises in [lessons.cjs](scripts/lessons.cjs). The build reads arcade targets from `site/levels.js`. The homepage rotates the practice pick on Mondays UTC. The game instructions and guide answers work without scripts.

Run `npm run build` and `npm test`. Commit the generated pages with their sources so the VM checkout can serve them directly. Rehearse a public build in a separate release directory to avoid putting production settings in the private pilot or Git. With a local server running, use `ONLY=reading npm run test:browser` for the guide checks.

## Phase 2C private player pilot

Use Node 24. Run `npm run pilot` for an in-memory server, or use the SSH command below for a separate persistent Ubuntu test. Default local builds and Netlify functions keep their existing guest-only behavior. The pilot binds to loopback, requires a matching browser origin and uses an HTTP-only session cookie. Only use it on your own machine or through SSH. Cookies on a hostname can reach other ports on that hostname. Use a dedicated browser profile and throwaway credentials.

### Try on the Ubuntu VM

Run this from **Windows PowerShell**. It creates a separate checkout on first use. It verifies the player API in a temporary home before starting the pilot. Keep this window open and stop with Ctrl+C.

```powershell
ssh -t -i "$HOME\.ssh\playingmonkey" -o IdentitiesOnly=yes -o ExitOnForwardFailure=yes -p 2223 -L 127.0.0.1:3033:127.0.0.1:3001 mak@127.0.0.1 'set -e; if [ ! -d ~/playingmonkey-2c ]; then git clone --branch phase-2c --single-branch https://github.com/Mak1003/games.git ~/playingmonkey-2c; fi; cd ~/playingmonkey-2c; git pull --ff-only; bash ops/virtualbox/phase-2c.sh'
```

If Ubuntu reports that port 3001 is busy, stop your previous SSH session with Ctrl+C if available. To restart a leftover pilot, use `bash ops/virtualbox/phase-2c.sh restart` in the SSH command above. On Ubuntu the launcher runs the account tests first, then checks the listener, user, checkout, Node arguments and open pilot database before sending SIGTERM. It leaves other processes alone. Wait for **PlayingMonkey ready** before opening the browser.

1. Open [the player pilot](http://127.0.0.1:3033/) in a regular window and a separate private window. Two ordinary tabs share an account.
2. Use the monkey icon and **Create an account**. Pick different nicknames. **Edit profile** changes the avatar and lets each player opt into rankings.
3. Under **Friends**, send a request using the other nickname. In the other window, select **Accept** on the monkey popup or accept it in Friends.
4. Start a private online match, select **Invite friends** and send the invitation. Choose **Open invite** on the popup or in Friends. It opens a new tab. The invitation doesn’t reserve a seat. It disappears when the room fills or closes, or after 15 minutes.
5. Play a round to completion. Check **Profile** for totals and the last ten results, then **Rankings** for the top 50 by wins on this server. Weeks begin on Monday at midnight UTC. Guest matches, quits and resignations don’t count. All seats must be held by distinct signed-in players when claimed. Room rules and guest browser saves stay unchanged.

Signed-in players receive in-page friend and game alerts. A visible tab checks the private inbox every four seconds and checks again when returning to a hidden tab. A popup can be dismissed without rejecting anything. Pending items stay under Friends and count toward the profile badge. Popups time out after 12 seconds unless hovered or focused. The browser remembers up to 256 opaque event IDs to avoid repeating notifications across pages. No browser push permission is needed. Closed tabs receive no alerts.

A short original monkey call plays when sound is enabled and the browser has allowed audio after a tap or keypress. Muting uses the existing speaker control. Reduced motion keeps the actions visible with a still mascot.

The VM pilot uses `~/.local/state/playingmonkey/pilot.sqlite`, separate from the running Phase 2B server and its backups. It stores nicknames, salted scrypt password verifiers, selected avatars, hashed seven-day sessions, friend links, invites, results and private pilot rooms. Delete a profile from **Edit profile** with its password. Room snapshots retain numeric seat references until normal cleanup. Reports retain their seven-day expiry. There is no email or password recovery. The existing backup timer only covers Phase 2B.

Run `npm run test:players` with Node 24 for isolated registration, session, access, restart, match, ranking and deletion checks. Run `npm run test:player-ui` with Playwright and Chromium for a desktop and mobile-sized match. For the release build, run `npm ci --prefix ops/production --ignore-scripts` and then `node tests/player-ui.mjs --production` on Linux. This uses a temporary database and intercepts HTTPS requests locally. See [Phase 3C operations](ops/production/README.md#phase-3c-player-accounts) for the public account settings, backup and rollback behavior. Rankings cannot detect collusion or multiple accounts held by one person.

## Phase 2B online play

Open **Online** in any of the 15 PlayingMonkey room games. Each player needs a separate tab on the same server. For a private VM, only devices with access to that server can use the invitation.

### Group games

For games marked **1–4 players**, choose two, three or four players. Create one room and share the same invitation with everyone, or use **Find players** to match by game and group size. Choose a colour before joining or use Any. The server reserves a unique colour per player, even after a rematch rotates the opening seat. Play begins when every seat is filled. Leaving before the start frees the seat. During play, resignation or leaving removes the player from the rotation and disables typed chat. One remaining player wins. Refresh the same tab to recover a seat. Closing a tab without leaving can stall a turn until that player returns or the room expires.

[Group rules](site/classics/party.js) use server dice and shuffles for online matches. A browser receives its own hand, other hand sizes and public moves. Hidden Memory Match symbols stay on the server until turned up. Crazy Eights hides the next hand between turns on a shared screen. A completed group can rotate seats by unanimous vote if everyone stayed.

Run `node tests/party.mjs` for the group rules and room tests. With the test server running, `npm run test:party` opens four independent Chromium sessions including two touch viewports.

### Two-player rooms and shared controls

- **Create private room** gives one friend a link or ten-character code. An open private seat is available to whoever joins first. Choose a side before creating or joining a room. The first colour in the picker opens. If both choose Any, the host starts. The computer opens if you pick the second side in local play.
- **Find opponent** pairs two players looking for the same game on the same server. Cancel to leave the queue. A search expires after one minute. There is no bot fallback. Closing the tab without cancelling may leave a ticket until it times out.
- **Resign** requires confirmation and awards the round to the other player. **Rematch** starts only after both players agree. They swap sides, a fresh board opens, and the chat history clears from the screen. Leaving closes the room. Rematches keep the original three-hour expiry.
- **Sudoku** alternates one digit at a time. Correct entries claim a square, wrong answers pass the turn. Most squares wins. **Minesweeper** alternates reveals on a shared field. The first pick is safe. Blanks spread to neighboring tiles. Each safe tile scores one point. A mine loses immediately, otherwise the higher score wins when the field is clear. These rules apply only online.
- Use **Quick chat** for preset messages and emojis. All players must choose **Allow text chat** before sending a custom message. Anyone can turn it off. **Mute** hides messages in this tab and survives a refresh. **Report** beside an opponent’s message saves that message for operator review and mutes chat locally.

Use the expand icon by the game title to fill more of the screen. Press Escape or tap it again to exit. Move animations respect the device’s reduced motion setting.

[Shared board rules](site/classics/strategy.js) handle forced jumps and king promotion in Checkers, automatic passes in Reversi, five or more stones in Gomoku and bonus turns in Dots and Boxes. The server validates each move and returns the next player. Rematches reset the position and swap seats.

### Try Phase 2B beside the existing VM service

In the Ubuntu SSH session with Node 24, use a separate folder and a temporary room store. Leave this terminal running.

```sh
git clone --depth 1 --branch phase-2b https://github.com/Mak1003/games.git ~/playingmonkey-2b &&
  cd ~/playingmonkey-2b &&
  PORT=3001 node scripts/local.mjs
```

In a new Windows PowerShell window, use the existing VirtualBox SSH forwarding rule and key. Keep this window open too.

```powershell
ssh -N -i "$HOME\.ssh\playingmonkey" -o IdentitiesOnly=yes -o ExitOnForwardFailure=yes -p 2223 -L 127.0.0.1:3032:127.0.0.1:3001 mak@127.0.0.1
```

Open [the test site](http://127.0.0.1:3032/) in one regular window and one private window. Select the same game in both, then choose **Online → Find opponent** within one minute of each other. Try **Allow text chat** in both windows. This address is private to the Windows computer. Use Ctrl+C in both terminals to finish. The service on port 3000 and its SQLite database are independent of this preview.

### Upgrade the existing private VM service

Use this only on the Ubuntu account with the original `~/playingmonkey` service, backup timer, enabled lingering and private Nginx already running. The temporary test above must have been cloned into `~/playingmonkey-2b`. Finish any temporary matches before pressing Ctrl+C in that test terminal. Only the original persistent database carries over.

From Windows PowerShell, use the existing SSH key and reuse the now-free Windows port 3032.

```powershell
ssh -t -i "$HOME\.ssh\playingmonkey" -o IdentitiesOnly=yes -o ExitOnForwardFailure=yes -p 2223 -L 127.0.0.1:3032:127.0.0.1:8088 mak@127.0.0.1 'cd ~/playingmonkey-2b && git pull --ff-only && bash ops/virtualbox/phase-2b.sh install && exec bash -l'
```

The [upgrade script](ops/virtualbox/phase-2b.sh) checks the original setup and runs isolated tests. It verifies a backup, adds a user service override for the working directory, briefly restarts the service and checks the served Sudoku page and room API via Nginx. A failed switch attempts to restore the previous working directory. A successful switch prints the active folder ending in `playingmonkey-2b`. The original checkout still supplies the backup job. Keep both folders. No database migration or public port is needed.

Open [Sudoku](http://127.0.0.1:3032/games/sudoku/) in a fresh tab and choose Online. For a persistence test, start a private game in two browser profiles, play a move and run `systemctl --user restart playingmonkey` in the SSH session. Refresh both original tabs to confirm the same board and score. The service starts with Ubuntu. Windows still needs the SSH tunnel for browser access. To reconnect, run the SSH command above up to and including `mak@127.0.0.1`.

Run these separately in Ubuntu as the same user. Status is read-only. Rollback briefly interrupts play and returns to the earlier game set, retaining the shared SQLite file. Phase 2B rooms cannot be played on the old version. The older server lacks cleanup for the new report and presence records, so use rollback temporarily and resume Phase 2B for expiry cleanup.

```bash
bash ~/playingmonkey-2b/ops/virtualbox/phase-2b.sh status
```

```bash
bash ~/playingmonkey-2b/ops/virtualbox/phase-2b.sh rollback
```

### How rooms work

The [browser client](site/classics/online.js) stores a random seat key and active room code per game in the current tab. Refresh that tab at the same address and port to reconnect, even if the room fragment has disappeared. Temporary server failures trigger retries. An explicit invitation takes priority. Leaving clears the saved seat. Closing the tab or clearing its data can lose access. A room code alone cannot restore an occupied seat. The browser polls about every 1.5–3 seconds during play, backs off while idle and suspends in hidden tabs. A recent heartbeat indicates an online player. The Away indicator appears after about 45 seconds without a heartbeat, including background tabs. It does not end the round.

[Room actions](server/rooms.mjs) check the seat, round and turn on the server. [Puzzle rules](server/duels.mjs) send only public game state. Room revisions are write-once. Simultaneous writers compete to reserve the same revision, then recheck the winning state. A conditional update replaces the per-game queue pointer. Separate presence entries expire with the room.

For local testing use `npm start` with in-memory storage. For a dedicated private Ubuntu VM with Node 24 use `node scripts/local.mjs --persist` to keep SQLite in `~/.local/state/playingmonkey/rooms.sqlite`. The server listens only on loopback. Avoid running multiple test servers against the same database. Netlify uses Functions and Blobs with a private production store and deploy-scoped preview stores. A static upload cannot serve `/api/rooms`.

### Operator checks before launch

Typed chat accepts up to 120 characters and shares a two-second cooldown with quick replies. Basic screening blocks common links and contact patterns. It cannot reliably recognize abuse or personal details. Review the safety policy for the intended audience and assign someone to handle reports before enabling public testing. Reports do not trigger an email or automatically ban a person.

The last eight messages are visible in the current room. Older revisions may contain earlier messages until cleanup. Reports include the selected message, game, reason, timestamp and reported seat hash, keyed by room and message ID. Reports expire after seven days. Expired records are pruned hourly in the local server and daily by the scheduled Netlify function. Keep backups and report output private.

- On the persistent Ubuntu server, run `npm run rooms:reports` privately as the service user to read unexpired reports. Local memory-only tests lose all reports at shutdown.
- On Netlify an authorized operator can review the private `reports/` prefix in the `pixelrush-rooms-v1` store. There is no public report-reading endpoint.
- Test with `npm run test:rooms` (memory and Blobs emulator) and `npm run test:vm` (isolated Node 24 SQLite home, recovery and report review). Run `npm run test:reconnect` with Node 24 and Chromium for a two-tab refresh and restart check on an isolated SQLite server. Run `npm run test:online` with Chromium and a local server. It creates matches, messages and test reports at `BASE_URL`. Use a disposable local database.
- Check function and storage usage during a pilot. Matching, chat and presence use server requests. An emulator cannot establish production capacity or concurrency guarantees.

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

The browser suite runs at 1366 × 900 and with touch enabled at 390 × 844. Firefox uses a narrow desktop viewport with touch. The Pegs drag uses Chromium’s touch protocol on mobile and mouse input elsewhere. Tests cover browsing, support pages, 404 recovery, 13 arcade modes, Daily Run transitions, the original four classic game finishes, computer and shared-screen play in the four strategy additions, and interactions with every puzzle. They do not solve each puzzle or replace testing on physical phones. Linux WebKit and Firefox may also need Playwright’s system dependencies.

Set `BASE_URL` to test another server. Set `CHROMIUM_PATH`, `FIREFOX_PATH` or `WEBKIT_PATH` to select a compatible browser binary. If present, `/usr/bin/chromium` is preferred over Playwright’s Chromium.

Run the performance check by itself on an idle machine. It loads five routes in separate Chromium contexts at both sizes. It records transferred bytes before clicking, largest contentful paint (LCP), cumulative layout shift (CLS), and interaction to next paint (INP) for opening and closing player stats. The test injects the web-vitals library locally. No metrics script ships with the site. These are lab samples. Field performance depends on actual users, devices, network conditions and hosting.

The 34 new covers in `site/assets/minis/` and the new HTML5 game modules in `site/minis/` use the [MIT license](site/minis/LICENSE.txt). Keep the notice with copies. Existing assets and dependencies keep their original terms. No Flash plugin, SWF, third-party game feed or external game service is required. Recreate the SVG covers with `node scripts/mini-art.cjs`. Solo covers use the same drawing commands as the playable game. The multiplayer modes use the same rules modules on the client and server.

The 12 illustrated arcade covers (760 × 504 WebP) and the Neon Drift banner are source assets in `site/assets/`. Running `npm run art` keeps these originals intact. It creates 380 × 252 card thumbnails in `site/assets/thumbs/` and regenerates pixel-art scenery, board game covers and the avatar. Use `ART_ONLY=sky-hop npm run art` to refresh one thumbnail after replacing its original.

## Publish

Host **the contents of `site/` at the root of an HTTPS domain**. The host must serve directory indexes and use `application/wasm` for WebAssembly. A project subdirectory such as `/games/` will conflict with the site's own routes. A Netlify configuration is included.

Set `SITE_URL` to the public HTTPS origin without a path. For example, replace the domain here with the actual host.

```sh
SITE_URL=https://example.com npm run build
```

This produces absolute canonical and social links, structured data, `robots.txt` and a sitemap for 120 public pages. The 404 page, favorites and puzzle frames are excluded from indexing. Submit the live sitemap in Search Console after verifying the domain.

### Search and sharing

The library links to seven static category pages. Edit the titles, examples and category descriptions in [scripts/guides.cjs](scripts/guides.cjs). Run `npm run social` with the Playwright dependencies after updating artwork or game names. Run the build again to use the new cards. Until each new JPEG exists, its game page uses a category preview. A full render produces 101 share cards at 1200 × 630 in [site/assets/share](site/assets/share). The images are referenced in social metadata and do not load with the game grid.

See [Phase 1C setup](LAUNCH.md#phase-1c-search-and-measurement) for Search Console and Bing verification, sitemap submission, optional GA4 consent and domain changes. The optional public build variables are `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` and `GA4_ID`. Never use private keys as build identifiers.

### Netlify testing

[netlify.toml](netlify.toml) builds and tests the site. Every build with `NETLIFY=true`, including the default context, emits noindex headers and page metadata. It omits canonical URLs, sitemap, ownership tags, analytics, ads and sponsors. This takes effect on a fresh build. Existing deployments are unaffected until replaced. Do not upload a public build manually to Netlify. Noindex does not restrict access. Use test data only.

### Self-hosted release checks

Use the public HTTPS origin to check all 120 routes, sitemap links, response headers, the error page and game resources. Keep the private player pilot and its SQLite files off the public web. Check the reverse proxy separately. The private Nginx setup deliberately sends noindex.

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
- Only after approval and consent configuration, set a numeric `ADSENSE_SLOT` and `ADSENSE_ENABLED=true` to allow a single manual placement on the homepage only. Leave Auto ads off. Set `ADSENSE_ENABLED=false` and rebuild to pause delivery while retaining verification.
- A direct sponsor can instead use `SPONSOR_NAME` and an HTTPS `SPONSOR_URL`. This is a labelled text link. Do not mix it with ad serving.

Run `npm run test:ads` with the browser dependencies installed. The test uses a disposable build and intercepts network requests. It checks simulated consent states, age restrictions, withdrawal, Global Privacy Control and placement on desktop and phone layouts. It never requests real ads.

## Third-party licenses

Keep the license files and attributions with redistributed copies. The [About page](site/about/index.html) and individual game pages carry credits.

- [chess.js](site/vendor/chess.js/LICENSE.txt) uses BSD-2-Clause. [sudoku-core](site/vendor/sudoku-core/LICENSE.txt), [four-in-a-row](site/vendor/four-in-a-row/LICENSE.txt) and [minesweeper](site/vendor/minesweeper/LICENSE.txt) use MIT. See [versions and upstream package hashes](site/vendor/sources.json).
- The 34 puzzle modules come from [Simon Tatham’s Portable Puzzle Collection](https://www.chiark.greenend.org.uk/~sgtatham/puzzles/). See the [MIT notice](site/vendor/sgt/LICENSE.txt), [Emscripten](site/vendor/sgt/EMSCRIPTEN-LICENSE.txt), [musl](site/vendor/sgt/MUSL-COPYRIGHT.txt) and [source and module hashes](site/vendor/sgt/sources.json). PlayingMonkey uses an adapted shared loader and a separate frame per board.
- [DM Sans](site/assets/dm-sans-LICENSE.txt) and [Russo One](site/assets/russo-one-LICENSE.txt) use the SIL Open Font License.

These terms apply to their respective components only.
