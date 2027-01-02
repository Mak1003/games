'use strict';

function supportAddress(email) {
  if (!email) return '';
  if (!/^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(email))
    throw Error('SUPPORT_EMAIL must be a public email address');
  return email;
}

function informationPages(page, {email, advertising, sponsor, analytics,preview,tunnel,accounts=false}) {
  const issues='https://github.com/Mak1003/games/issues';
  const inbox=email ? `<a href="mailto:${email.replaceAll('+','%2B')}">${email}</a>` : '';
  const intro=(label,title)=>`<article class="copy guide"><div class="eyebrow"><i></i>${label}</div><h1>${title}</h1>`;
  const ads=advertising
    ? 'The homepage loads Google’s advertising tag to check ad choices. Google receives network and browser information when the tag loads. With your permission, Google may use cookies and device identifiers to deliver and measure ads. We request teen-restricted ads for everyone, with interest-based advertising and remarketing disabled. To change permission, select <strong>Ad choices</strong> in the homepage footer when the permission service is available. Global Privacy Control blocks the Google ad tag. See <a href="https://policies.google.com/technologies/partner-sites">how Google uses data</a>.'
    : sponsor ? 'A paid sponsor link appears on the site. If you visit the sponsor, its own privacy policy applies.'
      : 'PlayingMonkey does not place ads on its pages in this version. External games may include ads.';

  page('/contact/', 'Contact us', 'Report a game problem, find help with saved progress or check how to send a privacy request.',
    intro('Player support','Contact us')+`
${inbox ? '<p>Email '+inbox+' for game support, privacy requests or licensing questions. Include only the details needed to help you. Never send passwords or payment information.</p>' : ''}
    <p><strong>Players under 18</strong> should ask a parent or guardian to contact us. Keep your name, school, location and photos private.</p>
    <section class="support">
      <h2>Report a game problem</h2>
      <p>Include the game name, level, browser and device. Tell us what you did, what you expected and what happened instead.</p>
      <p><strong>GitHub reports are public.</strong> Leave out names, email addresses, private links and personal details. You’ll need a GitHub account to post.</p>
      <div class="actions"><a class="primary" href="${issues}/new" rel="noreferrer">Open a public issue</a>
      <a href="${issues}" rel="noreferrer">View existing reports</a></div>
    </section>
    <h2>Privacy and game credits</h2>
    ${inbox ? '' : '<p>We don’t have a private support inbox yet. Please keep personal requests off the public issue tracker.</p>'}
    <p>See <a href="/privacy/#remove">how to remove your saved data</a> or <a href="/about/#licenses">check game credits and licenses</a>.</p>
    <h2>Missing your progress?</h2>
    <p>Try the browser and device where you played. Private windows and other browser profiles have separate saves. PlayingMonkey has no server backup to restore cleared scores.${accounts?' If you used <a href="/privacy/#cloud">cloud saves</a>, sign in to your linked player and reconnect Google Drive to restore your last sync.':''}</p>
    </article>`);

  page('/privacy/', 'Privacy', 'What stays in your browser, what a shared challenge reveals and how to remove PlayingMonkey data.',
    intro('Your data','Privacy')+`
    <p>PlayingMonkey works without an account. You can <a href="#remove">clear your saves</a>${analytics?', <a href="#analytics">change analytics settings</a>':''} or <a href="#requests">ask a privacy question</a>.</p>
    <h2>Players and families</h2>
    <p>PlayingMonkey is run by an independent operator in India for teens and adults. The games are not designed for younger children. You don’t need to tell us your name, age or address to play. If you’re under 18, ask a parent or guardian for help before sharing links, sending email or visiting another website.</p>
    <h2>What stays on your device</h2>
    <p>PlayingMonkey uses local storage for favorites, sound settings, best scores, unlocked levels and round counts. Some puzzle boards also save preferences. These records stay until you or the browser clear them. Anyone using the same browser profile can see them.</p>
    <h2 id="remove">Remove your saved data</h2>
    <p>Close the game tabs, open your browser’s site data settings, find this website and clear its stored data. This removes progress and settings on that browser. Repeat on other devices if needed. PlayingMonkey can’t recover deleted saves.</p>
    <h2>Links you share</h2>
    <p>A challenge link can contain your selected games, level, course seed, score and pace. Anyone with the link can read those details. A copy can remain in your clipboard, browser history, messages or server logs after you clear your saves.</p>
    ${accounts?`<h2 id="accounts">Optional player accounts</h2>
    <p>Use a nickname without personal details. We store your nickname, monkey avatar, preferences, a salted password hash if you choose a password, friend requests, friendships and results for completed matches between signed-in players. We do not offer password resets. Save your unique password in a password manager.</p>
    <p><strong>Sign in with Google</strong> is optional. Choosing it loads <a href="https://policies.google.com/privacy" rel="noreferrer">Google’s sign-in service</a>. Google receives your network and browser information. The signed identity information may include your email, name and photo. We verify it and store only a hash of your Google account identifier for the link. We do not save the Google token, email, name or photo. Signing in alone gives us no access to Gmail or Drive.</p>
    <p>A temporary secure cookie connects the sign-in to this browser for up to five minutes. Already have a password? Sign in first and use Edit profile → Link Google to keep your friends and scores. You can unlink Google there with your password. If Google is your only sign-in method, keep access to that Google account. You can delete your player with a fresh Google sign-in.</p>
    <h2 id="cloud">Optional Google Drive saves</h2>
    <p>Choose <strong>Profile → Google Drive → Connect Google Drive</strong> to sync your solo bests, level records, most recent Daily Run best and favorites. You can include existing browser scores and favorites on first connection. We keep a separate local copy for your linked player. Sound and play counts stay on this device. Multiplayer results, chats, credentials and partner game saves stay out of the file.</p>
    <p>We ask Google for your account identifier to match your linked player and for access to PlayingMonkey’s private application data folder in Drive. The server temporarily processes your save and keeps the Drive access token in memory for up to an hour. It sends a compressed file to Google Drive. We use these permissions only to provide cloud saves. Other Drive files stay private. Our use of Google API data follows the <a href="https://developers.google.com/terms/api-services-user-data-policy" rel="noreferrer">Google API Services User Data Policy</a>, including Limited Use requirements.</p>
    <p>While connected, the highest scores, furthest levels and most recent changes to favorites carry across devices. After permission expires or the server restarts, reconnect to resume. Select <strong>Pause sync</strong> to stop for this session. You can also remove access in <a href="https://myaccount.google.com/connections" rel="noreferrer">Google Account connections</a>.</p>
    <p>Before unlinking Google or deleting your player, choose <strong>Delete cloud copy</strong> and confirm if you want to erase the Drive file. Deleting a player or clearing browser storage leaves the Drive copy in place. Deleting the file stops sync on all devices but keeps local copies. Reconnecting can upload them again. To remove all copies, delete the cloud save first and clear site data on each device.</p>
    <p>A secure sign-in cookie lasts up to seven days. We keep a hash of the session token on the server. Sign out on shared devices. This browser also keeps up to 256 notification identifiers to avoid repeating alerts. You can clear them in your browser’s site data.</p>
    <p>Players who know your nickname can send a friend request. Request recipients and friends see your nickname and avatar. In Edit profile you can turn off new requests or choose to share your nickname, avatar and win count on the public weekly and all-time leaderboards. Public listing starts off. You can remove connections in Friends.</p>
    <p>Invitations share the game and private room code with a friend for up to 15 minutes. We clean up expired invitations and sessions hourly. Signed-in room records contain numeric account references until room cleanup. Use Edit profile → Delete account and confirm with your password or Google for a Google-only profile to remove your profile, sessions, connections, invitations and results. Existing room records, reports and local backup copies follow their own expiry schedules. Browser saves stay on this device.</p>`:''}
    <h2>Online game rooms</h2>
    <p>Coconut Bank, Market Mix, Last Lantern, Ludo, Snakes and Ladders, Memory Match, Crazy Eights, Chess, Four in a Row, Sudoku, Minesweeper, Checkers, Reversi, Gomoku and Dots and Boxes let you invite a friend or find a stranger playing the same game. A search lasts up to a minute. A private invite can be used by anyone with the code until the room fills. Keep it private. The code may stay in your browser history.</p>
    <p>This tab stores a random seat key, the active room code and your mute choice. Closing the tab may lose your seat. The server stores a hash of the key, your last connection time, match and round data, chat choices and timestamped messages. Other players can see the shared board, turns, recent messages and approximate connection status. Rooms stop working after three hours. Expired records, including earlier versions of moves and chat, are scheduled for ${tunnel?'hourly':'daily'} deletion. Clearing your browser does not delete server records.</p>
    <h2>Chat and reporting</h2>
    <p>Quick chat has preset replies. All players must choose to allow typed messages. Avoid sharing personal details. Mute hides incoming messages in this tab. It does not delete them. Report a recent opponent message to flag it for the operator and mute incoming chat. Reports are private, not monitored in real time. They include the message, time, reason, game, room reference and a hash of the reported seat key. They expire after seven days and are removed at the next cleanup. Leave the room if you feel unsafe.</p>
    <h2>Hosting and support</h2>
    <p>${preview?'<a href="https://www.netlify.com/privacy/">Netlify</a> hosts this test version. It may log your IP address, browser details, request time and URL for delivery and security. Netlify’s settings determine how long those logs are kept.':'This version runs on a PlayingMonkey server. Page and game requests reach the server and may appear in access or error logs with your IP address, browser details, request time and URL.'}</p>${tunnel?'<p><a href="https://www.cloudflare.com/privacypolicy/" rel="noreferrer">Cloudflare</a> handles HTTPS and forwards requests to PlayingMonkey. It processes your IP address and request details for delivery and security. We use your IP address in memory to limit repeated '+(accounts?'room and account':'room')+' requests. We make local '+(accounts?'room and account':'room')+' database backups every 30 minutes and remove copies aged three hours or more at the next backup run.</p>':''}
    <p>Reports on GitHub are public and subject to <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement" rel="noreferrer">GitHub’s privacy statement</a>. Keep personal information out of reports.</p>
${inbox ? '<p>We use your email address, message and any attachments you send to investigate and reply. We have no fixed retention period for support messages. You can ask us to delete your correspondence.</p>' : ''}
${email.endsWith('@gmail.com')?'<p>Support mail is handled through <a href="https://policies.google.com/privacy">Gmail</a>.</p>':''}
${analytics?`<section id="analytics"><h2>Optional analytics</h2>
    <p>If you allow Google Analytics, Google receives page visits and browser and device information to measure which games people visit. Google may process your IP address to estimate your region. Analytics cookies last up to 90 days from your latest visit. Google Analytics advertising features are disabled. If you’re under 18, ask a parent or guardian before turning analytics on.</p>
    <p>Choose <strong>Always off</strong> or turn analytics on to save your preference in this browser. A 24-hour reminder only postpones the question. Analytics stays off until you agree. Global Privacy Control blocks measurement. You can turn analytics off here at any time. This stops future measurement and removes the site’s GA4 cookies. It does not delete data already sent. <a href="https://policies.google.com/technologies/partner-sites">How Google uses data</a></p>
    <p id="analyticsStatus" role="status">Analytics is off.</p>
    <div class="actions"><button class="secondary" id="analyticsAllow">Allow analytics</button><button class="secondary" id="analyticsStop">Turn off</button></div></section>`:''}
    <h2 id="game-hosts">Games from other hosts</h2>
    <p>Choosing Load game or following a game link connects your browser to GameMonetize, Sandspiel or OpenFront. The host receives your IP address and browser details and may use cookies, save progress, run multiplayer sessions or show ads. Their own policies and settings apply independently of your PlayingMonkey analytics choice. PlayingMonkey does not send your account, room code or saved scores to these providers.</p>
    <p>See <a href="https://gamemonetize.com/privacypolicy">GameMonetize privacy</a>. To avoid external games, use the <a href="/#minis">local mini games</a>.</p>
    <h2>Advertising</h2><p>${ads}</p>
    <h2 id="requests">Privacy questions</h2><p>${inbox ? 'To ask about access, corrections or deletion, email '+inbox+'. Tell us which information you mean and where you shared it. A parent or guardian can contact us about a child’s information. Clearing browser data won’t delete messages you sent us.'  : 'There is currently no private support inbox. Check <a href="/contact/">Contact us</a> for available support options.'}</p>
    </article>`);

  page('/terms/', 'Terms and conditions', 'Rules for playing PlayingMonkey, sharing challenges, saving scores and using licensed games.',
    intro('Playing on PlayingMonkey','Terms and conditions')+`
    <p>PlayingMonkey is independently operated from India. These terms apply when you use PlayingMonkey. If you disagree with them, please stop using the site.</p>
    <p>If you are under 18, please review these rules with a parent or guardian. Ask them to handle reports and questions. Keep personal information out of shared links and public reports.</p>
    <h2>Play and share fairly</h2>
    <p>Games are free to play in your browser. You can send challenge links and private room invitations to friends. Respect your opponent. Do not harass people, spam, share personal details, request private contact or post room codes publicly. Use Report beside a message to flag abuse. ${accounts?'The server counts completed multiplayer matches between distinct signed-in accounts for rankings. Games with withdrawals do not count. Browser scores and rankings have no cash value.':'Scores are self-reported and have no cash value.'} Please don’t misrepresent results, impersonate others, send abusive reports or disrupt access for other players.</p>
    <h2>Using the site</h2>
    <p>You can play, save progress on your device and share links to game pages. Don’t use bots to inflate traffic, scores or advertising clicks. Visit <a href="/contact/">Contact us</a> to report problems. Never publish another player’s information.</p>
    <h2>Games and ownership</h2>
    <p>Games, artwork, software and fonts belong to their respective rights holders. See the <a href="/about/#licenses">credits and license notices</a> for third-party components. Their licenses govern reuse of those components. These terms do not restrict rights those licenses grant.</p>
    <h2>Progress and availability</h2>
    <p>Games may change or become unavailable. We can’t guarantee uninterrupted play or recover scores lost when you clear browser data. Read the <a href="/privacy/">privacy notice</a> before sharing challenges.</p>
    <h2>Other websites</h2>
    <p>External sites, including GitHub, have their own terms and privacy practices. Check those before you post a report or share information.</p>
    <h2>Questions</h2>
    <p>${inbox ? 'Email '+inbox+' with questions about these terms or to report a rights issue.' : 'Visit <a href="/contact/">Contact us</a> for help.'} These terms leave your mandatory consumer rights intact.</p>
    </article>`);

  page('/404.html','Page not found','Find another game or return to PlayingMonkey.',`
    <section class="lost"><div class="eyebrow">Error 404</div><h1>Page not found</h1>
    <p>This link may be out of date. Find your game in the library or try today’s three-game challenge.</p>
    <div class="actions"><a class="primary" href="/games/">Browse games</a><a class="secondary" href="/daily-run/">Daily Run</a></div></section>`);
}

module.exports={supportAddress,informationPages};
