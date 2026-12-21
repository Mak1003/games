# PlayingMonkey release checklist

PlayingMonkey serves 50 static game pages and uses Netlify Functions and Netlify Blobs for private online matches. Publishing, connecting a domain, enabling tracking and requesting ads are separate steps. The default build keeps ads and analytics off.

## Before publishing

- [ ] Review the [terms](site/terms/index.html) and [privacy notice](site/privacy/index.html) against the actual business identity, countries served, age groups, hosting provider, log retention and contact arrangements. These are draft site policies. Get jurisdiction-specific advice where needed.
- [x] Configure the public support inbox through `SUPPORT_EMAIL` on Netlify. The operator is based in India. PlayingMonkey is designed for teens and adults. The privacy page discloses that support emails have no fixed retention period.
- [ ] Set a retention policy for support correspondence, ensure it works in the mailbox and update the notice when it changes.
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
- [ ] Check `robots.txt` and all 64 sitemap URLs against the chosen domain. Keep favorites, puzzle frames and the error page out of the index. Confirm that challenge links use the clean game URL as canonical.
- [ ] Test real devices again on the public domain. Check slow connections, saved scores and whether the launch host adds any cookies, analytics or external requests. Align the privacy notice with what is actually served.
- [ ] Keep advertising off until account approval and the required consent flow are in place. Recheck privacy, consent withdrawal, ad placement and page performance whenever advertising changes.

## Phase 1C search and measurement

The search setup works on the current Netlify address. A custom domain is optional. Use the same HTTPS hostname throughout these steps.

### Connect the site

1. Open [Google Search Console](https://search.google.com/search-console/welcome), add a **URL prefix** property and enter `https://pixelrush-u1ni.netlify.app/`. Choose **HTML tag**. The public token is the text between the quotes in the tag’s `content` attribute.
2. In the Netlify project’s environment variables, set `GOOGLE_SITE_VERIFICATION` to the token for production builds. Publish a fresh build and check the home page source for the matching tag. Select **Verify** in Search Console. Leave the tag in place for future ownership checks.
3. Open **Sitemaps** and submit [sitemap.xml](https://pixelrush-u1ni.netlify.app/sitemap.xml). Check the status and inspect the homepage and a game URL. Discovery and indexing can take time. A successful submission does not guarantee inclusion or rankings.
4. In [Bing Webmaster Tools](https://www.bing.com/webmasters/), import the verified Google property or add the URL manually. For manual verification, set `BING_SITE_VERIFICATION` to the public value from the `msvalidate.01` tag, then rebuild and verify. Check the sitemap in Bing and submit it if missing.
5. Review the indexing report, clicks, search terms and impressions weekly. Look for game pages with many impressions and few clicks before rewriting titles. Check that individual game URLs appear under the selected canonical host.

### Optional GA4

In [Google Analytics](https://analytics.google.com/), create or select a property, then open **Admin → Data streams → Web**. Enter the site URL, choose a stream name and copy the public measurement ID beginning with `G-`. Never share passwords, private API keys or login codes. Review privacy disclosures, data retention, consent requirements and the audience before enabling measurement. Disable enhanced measurement in the stream if only measuring page visits.

Set `GA4_ID` in production and rebuild. Without this variable the analytics script and consent UI are absent. Visitors can choose **Turn on** or **Always off** on their first visit to a measured page. The separate **Keep off for 24 hours** option pauses the prompt for one day. After the deadline the prompt returns on the next visit or refresh, with analytics still off. Closing the prompt leaves analytics off and defers the question until a refresh or a new visit. The browser remembers permanent choices until the visitor changes it using **Analytics choices** in the footer or clears site data. The privacy page always opens directly so the controls are accessible. Global Privacy Control blocks analytics and suppresses the prompt. Check Realtime after opting in on a test device. This setting is separate from advertising consent. Netlify preview builds exclude both analytics and verification tags.

Run `BASE_URL=https://example.com npm run test:analytics` with the address of an analytics-enabled build and the browser dependencies installed. The tests use isolated browser profiles, intercept third-party requests and check consent and withdrawal on desktop and phone layouts.

### Moving to a custom domain

Attach the domain to the existing Netlify project, configure DNS and wait for HTTPS. Make the chosen hostname primary. Update any explicit `SITE_URL` or use Netlify’s primary URL and rebuild. Keep every existing path. Configure permanent redirects from the former hostname to the matching path on the new host and check that query strings survive. Keep the old address working for at least a year.

Verify both properties, use Search Console’s Change of Address tool when eligible, update Bing, and submit the new sitemap. Update the existing GA4 stream URL. Check the old and new URLs for redirect loops, then run `SITE_URL=https://example.com npm run test:hosted` with the new hostname. Keep monitoring both properties. Favorites and progress in local storage stay on the old origin and do not automatically transfer.

## Phase 1D AdSense

### Submit the site

1. Use the existing HTTPS site `pixelrush-u1ni.netlify.app`. No domain purchase is needed to deploy the verification files. The Netlify production build uses the public `ADSENSE_CLIENT` variable. Keep `ADSENSE_ENABLED` unset and Auto ads off.
2. In [AdSense](https://www.google.com/adsense/), check **Sites → pixelrush-u1ni.netlify.app → Meta tag**. Compare the publisher ID with the homepage source and [ads.txt](https://pixelrush-u1ni.netlify.app/ads.txt). The seller ID in that file omits the leading `ca-`. Use **Verify** and **Request review** when the account and site are ready. Complete account, payment and identity steps only in Google’s interface. See [Google’s review guide](https://support.google.com/adsense/answer/7584263?hl=en).
3. Check the policy center, [publisher policies](https://support.google.com/publisherpolicies/answer/10502938?hl=en), game descriptions, controls, credits and rights to all assets. The build checks license files and game data. Google decides eligibility and approval. Review any feedback in the account. Keep ad serving off until the site is **Ready**.

### Before showing ads

- Review the [privacy notice](https://pixelrush-u1ni.netlify.app/privacy/), operator disclosures, audience, age requirements and lawful processing for each market. The site collects no age declaration. All manual units request [Google teen-restricted treatment](https://support.google.com/adsense/answer/3248194?hl=en) with `data-tag-for-age-treatment="2"`. Reassess if the site’s content or marketing targets younger children. This setting does not verify age or parental permission.
- In AdSense **Privacy & messaging**, configure and publish [Google’s certified consent solution](https://support.google.com/adsense/answer/10960768?hl=en) for the regions served. Link to the public privacy notice. Include consent, refusal and options. Configure Google consent mode for ad storage and ad user data. Review US state messages and opt-out controls where applicable. Keep GA4 consent separate. Resolve any required age or parental checks before serving.
- Disable Auto ads, including overlays and interstitials. Create one responsive display unit. PlayingMonkey limits it to the bottom of the homepage and game library with an Advertisement label and space from controls. Games and Daily Run have no units. See [Google’s guidance for games](https://support.google.com/adsense/answer/2768340?hl=en).
- Test the published message with Google’s preview tools. When enabled, the Google tag loads to start Privacy & messaging. [The callback](https://developers.google.com/funding-choices/fc-api-docs) must report explicit grants for both ad storage and ad user data before a manual unit is created. Missing, unconfigured and non-applicable signals skip the unit, including in regions without a message. Global Privacy Control suppresses the tag. **Ad choices** in the footer reopens the Google message where available. Check refusal, withdrawal and any regional opt-outs with real devices. Never click your own ads.
- Run `npm test`, `npm run test:ads` and the physical-device checks above. After approval and consent testing, configure the numeric `ADSENSE_SLOT` and `ADSENSE_ENABLED=true` in production and rebuild. Monitor layout, ad quality and invalid traffic. To pause, set `ADSENSE_ENABLED=false` and rebuild. Keep the publisher ID for verification.

### Verify a release

Run `SITE_URL=https://pixelrush-u1ni.netlify.app npm run test:hosted` with the same public `ADSENSE_CLIENT` and `SUPPORT_EMAIL` variables as the deployment. This checks the meta tag, seller entry, support links and ad exclusions in addition to the normal route and asset checks. Netlify previews omit publisher identifiers, ad units and analytics. Test IDs belong only in isolated builds.
