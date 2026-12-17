'use strict';

function supportAddress(email) {
  if (!email) return '';
  if (!/^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(email))
    throw Error('SUPPORT_EMAIL must be a public email address');
  return email;
}

function informationPages(page, {email, advertising, sponsor, analytics}) {
  const issues='https://github.com/Mak1003/games/issues';
  const inbox=email ? `<a href="mailto:${email.replaceAll('+','%2B')}">${email}</a>` : '';
  const intro=(label,title)=>`<article class="copy guide"><div class="eyebrow"><i></i>${label}</div><h1>${title}</h1>`;
  const ads=advertising
    ? 'With your consent, Google may use cookies and device information to deliver and measure ads. PixelRush also checks the Global Privacy Control signal before requesting ads. See <a href="https://policies.google.com/technologies/partner-sites">how Google uses data on partner sites</a>.'
    : sponsor ? 'A paid sponsor link appears on the site. If you visit the sponsor, its own privacy policy applies.'
      : analytics ? 'This version shows no ads.' : 'This version serves games, artwork and fonts locally. It loads no third-party advertising or analytics scripts.';

  page('/contact/', 'Contact us', 'Report a game problem, find help with saved progress or check how to send a privacy request.',
    intro('Player support','Contact us')+`
    <section class="support">
      <h2>Report a game problem</h2>
      <p>Include the game name, level, browser and device. Tell us what you did, what you expected and what happened instead.</p>
      <p><strong>GitHub reports are public.</strong> Leave out names, email addresses, private links and personal details. You’ll need a GitHub account to post.</p>
      <div class="actions"><a class="primary" href="${issues}/new" rel="noreferrer">Open a public issue</a>
      <a href="${issues}" rel="noreferrer">View existing reports</a></div>
    </section>
    <h2>Privacy and other questions</h2>
    <p>${inbox ? 'Email '+inbox+' for privacy, licensing or other questions. Share only what we need to respond.'
      : 'We don’t have a private support inbox yet. Please keep personal requests off the public issue tracker.'}</p>
    <p>See <a href="/privacy/#remove">how to remove your saved data</a> or <a href="/about/#licenses">check game credits and licenses</a>.</p>
    <h2>Missing your progress?</h2>
    <p>Try the browser and device where you played. Private windows and other browser profiles have separate saves. PixelRush has no server backup to restore cleared scores.</p>
    </article>`);

  page('/privacy/', 'Privacy', 'What stays in your browser, what a shared challenge reveals and how to remove PixelRush data.',
    intro('Your data','Privacy')+`
    <h2>What stays on your device</h2>
    <p>You can play without an account. PixelRush uses local storage for favorites, sound settings, best scores, unlocked levels and round counts. Some puzzle boards also save preferences. Anyone using the same browser profile can see these records.</p>
    <h2 id="remove">Remove your saved data</h2>
    <p>Close the game tabs, open your browser’s site data settings, find this website and clear its stored data. This removes progress and settings on that browser. Repeat on other devices if needed. PixelRush can’t recover deleted saves.</p>
    <h2>Links you share</h2>
    <p>A challenge link can contain your selected games, level, course seed, score and pace. Anyone with the link can read those details. A copy can remain in your clipboard, browser history, messages or server logs after you clear your saves.</p>
    <h2>Hosting and support</h2>
    <p>The hosting provider receives requests to load pages and games. It may log your IP address, browser details, request time and URL for delivery and security. Its settings determine how long logs are kept.</p>
    <p>Reports on GitHub are public and subject to <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement" rel="noreferrer">GitHub’s privacy statement</a>. Keep personal information out of reports.${inbox ? ' We use your email address and message to handle your request.' : ''}</p>
${analytics?`<section id="analytics"><h2>Optional analytics</h2>
    <p>If you allow Google Analytics, Google receives page visits and browser and device information to measure which games people visit. Google may process your IP address to estimate your region. Analytics cookies last up to 90 days from your latest visit. Advertising features are disabled.</p>
    <p>Your choice stays in this browser. You can turn analytics off here at any time. This stops future measurement and removes the site’s GA4 cookies. It does not delete data already sent. <a href="https://policies.google.com/technologies/partner-sites">How Google uses data</a></p>
    <p id="analyticsStatus" role="status">Analytics is off.</p>
    <div class="actions"><button class="secondary" id="analyticsAllow">Allow analytics</button><button class="secondary" id="analyticsStop">Turn off</button></div></section>`:''}
    <h2>Advertising</h2><p>${ads}</p>
    <h2>Privacy questions</h2><p>${inbox ? 'Send private requests to '+inbox+'.' : 'There is currently no private support inbox. Check <a href="/contact/">Contact us</a> for available support options.'}</p>
    </article>`);

  page('/terms/', 'Terms and conditions', 'Rules for playing PixelRush, sharing challenges, saving scores and using licensed games.',
    intro('Playing on PixelRush','Terms and conditions')+`
    <p>These terms apply when you use PixelRush. If you disagree with them, please stop using the site.</p>
    <h2>Play and share fairly</h2>
    <p>Games are free to play in your browser. You can send challenge links to friends. Scores are self-reported and have no cash value. Please don’t misrepresent results, impersonate others or disrupt access for other players.</p>
    <h2>Games and ownership</h2>
    <p>Games, artwork, software and fonts belong to their respective rights holders. See the <a href="/about/#licenses">credits and license notices</a> for third-party components. Their licenses govern reuse of those components. These terms do not restrict rights those licenses grant.</p>
    <h2>Progress and availability</h2>
    <p>Games may change or become unavailable. We can’t guarantee uninterrupted play or recover scores lost when you clear browser data. Read the <a href="/privacy/">privacy notice</a> before sharing challenges.</p>
    <h2>Other websites</h2>
    <p>External sites, including GitHub, have their own terms and privacy practices. Check those before you post a report or share information.</p>
    <h2>Questions</h2>
    <p>Visit <a href="/contact/">Contact us</a> for help. These terms leave your mandatory consumer rights intact.</p>
    </article>`);

  page('/404.html','Page not found','Find another game or return to PixelRush.',`
    <section class="lost"><div class="eyebrow">Error 404</div><h1>Page not found</h1>
    <p>This link may be out of date. Find your game in the library or try today’s three-game challenge.</p>
    <div class="actions"><a class="primary" href="/games/">Browse games</a><a class="secondary" href="/daily-run/">Daily Run</a></div></section>`);
}

module.exports={supportAddress,informationPages};
