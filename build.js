const fs = require('node:fs');
const roomPanel = require('./scripts/room-panel.cjs');
const {supportAddress,informationPages} = require('./scripts/info.cjs');
const email = supportAddress(process.env.SUPPORT_EMAIL);
const crypto = require('node:crypto');
const {allGames, library, gamesByNumber, catalog, classics, puzzles, categories, card, fav, ico} = require('./site/catalog');
const partners=library.filter(g=>g.partner);
const minis=library.filter(g=>g.mini);
const {guides,groups,categoryUrl}=require('./scripts/guides.cjs');
const {milestones,practice,shelf,publishGuides}=require('./scripts/editorial.cjs');
const sources = require('./site/vendor/sources.json');
const collection = require('./site/vendor/sgt/sources.json');
const esc = s => s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function write(path, contents) {
  const file = 'site'+path;
  fs.mkdirSync(require('node:path').dirname(file),{recursive:true});
  fs.writeFileSync(file,contents.trim()+'\n');
}
function verify() {
  const check=(path,digest) => {
    const data=fs.readFileSync('site/vendor/sgt/'+path);
    if(crypto.createHash('sha256').update(data).digest('hex')!==digest) throw Error('Verify '+path);
  };
  check('puzzles.js',collection.sharedLoaderSHA256);
  for(const g of puzzles)check(g.id+'.wasm',collection.games[g.id].sha256);
  for(const file of ['LICENSE.txt','EMSCRIPTEN-LICENSE.txt','MUSL-COPYRIGHT.txt'])
    if(!fs.readFileSync('site/vendor/sgt/'+file,'utf8').includes('Permission is hereby granted'))throw Error('Missing license in '+file);
  for(const font of ['dm-sans','russo-one']){
    const terms=fs.readFileSync('site/assets/'+font+'-LICENSE.txt','utf8');
    if(!terms.includes('SIL OPEN FONT LICENSE Version 1.1')||!terms.includes('Copyright'))
      throw Error('Check license for '+font);
  }
  for(const g of classics){
    if(['strategy','party'].includes(g.engine))continue;
    const path='site/vendor/'+g.engine+'/';
    const notice=fs.readFileSync(path+'LICENSE.txt','utf8');
    if(!notice.includes(g.author))throw Error('Check credits for '+g.name);
    for(const f of sources[g.engine].files)
      if(!fs.readFileSync(path+f.split('/').pop().replace('.mjs','.js'),'utf8').includes(notice))throw Error('Missing license in '+f);
  }
  if(partners.length!==8 || library.length!==98 || minis.length!==30 || classics.length!==15 || new Set(allGames.map(g=>g.id)).size!==allGames.length)throw Error('Invalid catalog');
  allGames.forEach((g,i)=>{
    if(!Number.isSafeInteger(g.i)||g.i<0||gamesByNumber.get(g.i)!==g)
      throw Error('Invalid or duplicate game id '+g.id);
    if(i<catalog.length&&g.i!==i)throw Error('Unexpected arcade challenge id '+g.id);
  });
}
verify();
const {SITE_URL}=process.env;
const netlify=process.env.NETLIFY==='true';
// All Netlify contexts are for testing. Only a self-hosted release gets a public origin.
const preview=netlify;
const {SPONSOR_NAME:sponsor, SPONSOR_URL:landing}=preview ? {} : process.env;
const domain=preview ? '' : SITE_URL;
const origin=domain?new URL(domain).origin:'';
const accounts=origin==='https://playingmonkey.in' && !preview && process.env.PLAYERS_ENABLED==='true';
// Cloudflare can cache scripts and styles for hours after a deployment.
// Give each player asset a new URL whenever its contents change.
const hubFiles=new Map();
if(accounts)for(const file of ['app.js','progress.js','cloud.js','players.js','notices.js','players.css','levels.js']){
  const revision=crypto.createHash('sha256').update(fs.readFileSync('site/'+file)).digest('hex').slice(0,16);
  hubFiles.set(file,file+'?v='+revision);
}
if(domain && (!origin.startsWith('https://')||origin!==domain.replace(/\/$/,'')))throw Error('Use the HTTPS origin without a path');
// Only public identifiers are allowed. Never put account credentials into HTML.
function identifier(key, pattern) {
  const value = preview ? '' : (process.env[key]||'').trim();
  if(value && (!origin || !pattern.test(value)))throw Error('Check '+key+' and HTTPS site URL');
  return value;
}
const google=identifier('GOOGLE_SITE_VERIFICATION',/^[a-zA-Z0-9_-]{10,200}$/);
const bing=identifier('BING_SITE_VERIFICATION',/^[a-f0-9]{32}$/i);
const analytics=identifier('GA4_ID',/^G-[A-Z0-9]{6,16}$/);
// Verification never enables ad serving. Omit both from previews.
const pub=identifier('ADSENSE_CLIENT',/^ca-pub-\d{16}$/);
const slot=identifier('ADSENSE_SLOT',/^\d{1,20}$/);
const advertising=identifier('ADSENSE_ENABLED',/^(true|false)$/)==='true';
if((slot && !pub) || (advertising && (!slot || !pub)))
  throw Error('Ad serving requires ADSENSE_CLIENT and ADSENSE_SLOT');
if((sponsor||landing)&&(!sponsor||!landing||new URL(landing).protocol!=='https:'||advertising))throw Error('Provide one sponsor name and HTTPS link, or AdSense');
const partner=sponsor
  ? `<aside class="ad">Advertisement <a rel="sponsored noreferrer" target="_blank" href="${esc(landing)}">${esc(sponsor)} ↗</a></aside>`
  : advertising ? `<aside class="ad" hidden id="ad" data-client="${pub}" data-slot="${slot}" aria-label="Advertisement">Advertisement</aside><script defer src="/consent.js"></script>` : '';
const urls=[];
const brand=`<a href="/" class="brand"><img width="44" height="44" src="/assets/playing-monkey.svg" alt=""><span>Playing<span>Monkey</span></span></a>`;
const navigation=[['/','compass','Discover'],['/daily-run/','bolt','Daily Run'],['/favorites/','heart','Favorites']];
const analyticsPrompt=`<dialog id="analyticsPrompt" aria-labelledby="analyticsTitle" aria-describedby="analyticsInfo analyticsRemember" data-nosnippet>
  <button class="circle" id="analyticsLater" aria-label="Ask again on refresh or next visit" title="Ask again on refresh or next visit">${ico('close')}</button>
  <div class="analyticsLabel"><img src="/assets/playing-monkey.svg" width="32" height="32" alt="">Optional analytics</div>
  <h2 id="analyticsTitle" tabindex="-1" autofocus>Help improve PlayingMonkey?</h2>
  <p id="analyticsInfo">Can we use Google Analytics cookies to monitor which game pages people visit and how long they stay?</p>
  <p id="analyticsRemember">We’ll remember your choice in this browser. If you choose 24 hours, we’ll ask again later. Analytics stays off unless you turn it on.</p>
  <div class="analyticsActions">
    <button id="analyticsYes">Turn on</button><button id="analyticsNo">Always off</button>
    <button id="analyticsSnooze">Keep off for 24 hours</button>
  </div>
  <a href="/privacy/#analytics">Privacy details</a>
  <p role="status" hidden></p>
</dialog>`;
function page(path,title,description,body,g,article){
  const category=categories.slice(1).find(name=>categoryUrl(name)===path);
  const list=category?library.filter(game=>game.cat===category):path==='/games/'?library:null;
  const categoryCard=g?.pack && !fs.existsSync('site/assets/share/'+g.id+'.jpg');
  const cardId=categoryCard?g.cat.toLowerCase():article?.game || g?.id || category?.toLowerCase() || (path==='/daily-run/'?'daily-run':'home');
  const image=origin+'/assets/share/'+cardId+'.jpg';
  const imageAlt=esc((categoryCard?g.cat+' games':g?.name || (article && library.find(game=>game.id===article.game).name) || (category && category+' games') || (path==='/daily-run/'?'Daily Run':'Free browser games'))+' on PlayingMonkey');
  const schema={'@context':'https://schema.org','@type':g?'VideoGame':list?'CollectionPage':'WebPage',name:g?g.name:title,url:origin+path,image,description,isAccessibleForFree:true,
    ...(g?{genre:g.genre||g.cat,gamePlatform:'Web browser',operatingSystem:'Any',applicationCategory:'Game',playMode:g.players==='4v4'?'MultiPlayer':g.duel||['Online','1–2 local'].includes(g.players)?['SinglePlayer','MultiPlayer']:'SinglePlayer'}:{})};
  if(article) Object.assign(schema,{'@type':'Article',headline:title,author:{'@type':'Organization',name:'PlayingMonkey',url:origin+'/about/'}});
  if(path==='/') schema.isPartOf={'@type':'WebSite',name:'PlayingMonkey',alternateName:'Playing Monkey',url:origin+'/'};
  if(list) schema.mainEntity={'@type':'ItemList',numberOfItems:list.length,
    itemListElement:list.map((game,i)=>({'@type':'ListItem',position:i+1,name:game.name,url:origin+game.url}))};
  const scripts=g?.partner?['partners/play']:g?.mini?['minis/play']:g?.group?['boards/play']:g?.engine?['classics/play']:g||path==='/daily-run/'?['motion','runner','levels','engine']:[];
  const css=g?.partner||g?.mini||g?.group||g?.engine?`<link rel="stylesheet" href="/${scripts[0]}.css">`:'';
  // Discover the first shared modules in parallel with the game script.
  const modules=g?.duel?['effects','online','colours',...(g.engine==='party'?['party-board']:g.engine==='strategy'?['arena']:[])]:[];
  const player=scripts.length>0;
  const placement=path==='/' ? partner : '';
  const missing=path==='/404.html';
  const hub=accounts && !missing;
  const indexable=!preview && !g?.replacement && !missing && path!=='/favorites/';
  write(missing?path:path+'index.html',`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | PlayingMonkey</title><meta name="description" content="${esc(description)}"><meta name="theme-color" content="#0e0f12">
${origin && indexable?`<link rel="canonical" href="${origin+path}">`:''}${!indexable?'<meta name="robots" content="noindex">':''}
${path==='/' && google?`<meta name="google-site-verification" content="${google}">`:''}
${path==='/' && bing?`<meta name="msvalidate.01" content="${bing}">`:''}
${pub && indexable?`<meta name="google-adsense-account" content="${pub}">`:''}
<meta property="og:title" content="${esc(title)} | PlayingMonkey"><meta property="og:description" content="${esc(description)}"><meta property="og:image" content="${image}"><meta property="og:url" content="${origin+path}"><meta property="og:type" content="website">
<meta property="og:site_name" content="PlayingMonkey"><meta property="og:image:alt" content="${imageAlt}">
<meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${image}"><meta name="twitter:image:alt" content="${imageAlt}">
${analytics && indexable?`<script defer src="/analytics.js" data-id="${analytics}"></script>`:''}
<link rel="icon" href="/assets/playing-monkey.svg"><link rel="preload" as="font" href="/assets/dm-sans.woff2" crossorigin>
<link rel="preload" as="font" href="/assets/russo-one.woff2" crossorigin>
<link rel="stylesheet" href="/style.css">${hub?`<link rel="stylesheet" href="/${hubFiles.get('players.css')}">`:''}${css}${g?.duel?'<link rel="stylesheet" href="/classics/chat.css">':''}${g?.engine==='party'?'<link rel="stylesheet" href="/classics/party.css">':''}${player?'<link rel="stylesheet" href="/screen.css">':''}${modules.map(m=>`<link rel="modulepreload" href="/classics/${m}.js">`).join('')}
<script type="application/ld+json">${JSON.stringify(schema)}</script>
${['catalog','app',...(hub?['notices','progress','cloud','players']:[]),...(player?['screen']:[]),...scripts].map(file=>`<script defer src="/${hubFiles.get(file+'.js')||file+'.js'}"></script>`).join('')}
</head><body>
<header><div class="shell top">${brand}<nav>${navigation.map(([link,icon,text])=>`<a href="${link}" ${link===path?'aria-current="page"':''}>${ico(icon,19)}${text}</a>`).join('')}</nav>
<div class="tools"><label class="search">${ico('search')}<input type="search" id="search" placeholder="Search games..." aria-label="Search games" maxlength="70" autocomplete="off"><kbd>/</kbd></label><button id="searchBtn" aria-label="Search games">${ico('search')}</button><button id="sound" aria-label="Mute sound">${ico('sound',22)}</button><button id="profile" aria-label="Player stats"><img width="40" height="40" src="/assets/avatar.webp" alt=""></button></div>
</div></header>
<main class="shell"><section id="results" hidden><h2>Search games</h2><div class="grid"></div></section>
<div id="content">${body}${placement}</div>
</main>
<footer class="shell"><div class="footer-brand">${brand}<span>Built by Mak</span></div><a href="/games/">All games</a><a href="/guides/">Guides</a><a href="/about/">About</a><a href="/contact/">Contact</a><a href="/privacy/">Privacy</a>${analytics?'<a href="/privacy/#analytics">Analytics choices</a>':''}<a href="/terms/">Terms</a>${placement && advertising?'<button id="adChoices" hidden>Ad choices</button>':''}</footer>
<dialog id="modal"><button class="circle close" aria-label="Close">${ico('close')}</button><div id="modalBody"></div></dialog><div id="toast" role="status" hidden></div>
${analytics && indexable && path!=='/privacy/'?analyticsPrompt:''}</body></html>`);
  if(indexable)urls.push(origin+path);
}
function gameGuide(g){
 if(g.partner||g.pack)return `<p class="browseLinks"><a href="/games/">All games</a> / <a href="${categoryUrl(g.cat)}">${g.cat} games ${ico('arrow',17)}</a></p>`;
 const [,question,answer]=guides[g.id];
 return `<h2>${esc(question)}</h2><p>${esc(answer)}</p>
 <p class="browseLinks"><a href="/games/">All games</a> / <a href="${categoryUrl(g.cat)}">${g.cat} games ${ico('arrow',17)}</a></p>`;
}
function onlineGuide(g) {
  if(g.engine==='party')return `<h2>Play with two to four players</h2><p>Choose Computer to play against bots, or Pass &amp; play to take turns on one device. Pick a colour before the first move. On a shared screen, choosing another player’s colour swaps the two. For separate screens, choose Online and select a room size and an available colour. Leave it on Any for automatic assignment. Select <strong>Find players</strong> to meet others looking for the same game and room size. You can also create a private room and send the same link or code to each friend. Play starts when every seat is filled.</p>
  <p>Refresh the original tab to reconnect. Quick chat uses preset replies. Everyone must allow text chat before anyone can type. Keep contact details private. Mute hides incoming messages. Report flags a message for review.</p>
  <p>Rooms last three hours. If someone resigns or leaves during play, text chat stops and the remaining players continue. The last player left wins. If everyone stays, vote for a rematch to rotate the starting player and keep your colours.</p>`;
  const rules={
    sudoku:'Take turns filling one empty square. A correct digit earns a point. A mistake passes the turn without filling the square. The higher score wins when the grid is complete.',
    minesweeper:'Take turns opening a square. The first pick is safe. Each safe square revealed earns a point, including those opened together. A mine loses the round. If all safe squares open, the higher score wins. Flags are for solo play.'
  };
  return `<h2>Play online</h2><p>Choose Online and Find opponent to play a stranger, or create a private room and share the invite link or code with one friend. Choose a side before joining or leave it on Any. The first colour shown moves first. If both players leave it on Any, the host opens. ${rules[g.id]||'For a shared screen, choose 2 players.'}</p>
  <p>Quick chat sends preset replies. Both players must allow text chat before typing. Keep contact details private. Use Mute to hide incoming messages, or Report next to a message to flag it for review.</p>
  <p>Resign to finish a round. Both players can choose a rematch to swap sides. Rooms last three hours in total. Refresh the original tab to reconnect. Leaving closes the room for both players.</p>`;
}
function gameTitle(g){
 if(g.partner)return g.name+' – '+g.genre;
 const format=g.mini?'Free '+g.genre:g.genre+' for 2 to 4 Players';
 return g.name+' – '+(g.pack?format:guides[g.id][0]);
}
function gameDescription(g){
 const base=g.desc+' '+g.controls;
 return base.length<=160?base:g.desc+' Play '+g.name+' free in your browser with rules and tips.';
}
function section(title,list,icon='Puzzle',id='',extra=''){
  return `<section class="collection" ${id?'id="'+id+'"':''}><div class="heading"><h2>${ico(icon,27)}<span>${title}</span></h2>${extra}</div><div class="grid">${list.map(card).join('')}</div></section>`;
}
const filters=`<div class="filters"><div class="chips">${categories.map((c,i)=>`<button class="chip ${i?'':'selected'}" data-cat="${i}" aria-pressed="${!i}">${ico(i?c:'grid',18)}${c}</button>`).join('')}</div><button id="surprise">${ico('dice',21)}Surprise me</button></div>`;
const hero=`<section id="hero" aria-label="Featured games"><img id="banner" fetchpriority="high" src="/assets/hero.webp" alt="">
<div class="intro"><div class="eyebrow"><i></i>Featured game</div><h1>Neon Drift</h1><p>${catalog[11].desc}</p>
<div class="actions"><a class="primary" href="/games/neon-drift/?play">${ico('play',17)} Play now</a>${fav(catalog[11])}</div></div>
<div class="dots">${[0,1,2,3].map(i=>`<button class="${i?'':'on'}" aria-label="Featured game ${i+1}"></button>`).join('')}</div>
<div class="arrows"><button class="circle" aria-label="Previous game">${ico('left')}</button><button class="circle" aria-label="Next game">${ico('right')}</button></div></section>`;
page('/','Free Online Games & Daily Challenges','Play '+library.length+' free games on your phone or computer. Race through neon streets, challenge friends to a daily run and solve logic puzzles.',
 hero+filters+section('Top Picks',catalog.slice(0,4),'fire','picks','<a href="/games/">View all '+library.length+' '+ico('arrow',17)+'</a>')+
 `<a class="promo" href="/daily-run/"><div><h2>${ico('bolt',28)} Daily Run</h2><p>Three games, one minute. Beat today’s trio or build your own.</p></div><span class="primary">Play Daily Run ${ico('arrow')}</span></a>`+
 section('New games',partners,'fire','partners','<a href="/about/#partners-info">Game hosts '+ico('arrow',17)+'</a>')+
 shelf+section('Online multiplayer',[...classics.filter(g=>g.engine==='party'),...classics.filter(g=>g.engine!=='party')],'Strategy','classics','<a href="/about/#licenses">Game credits '+ico('arrow',17)+'</a>')+
 section('More PlayingMonkey originals',catalog.slice(4).filter(g=>!g.replacement),'Casual','more')+
 section('Mini games',minis,'Arcade','minis')+
 '<div id="collections">'+[...new Set(puzzles.map(g=>g.group))].map(name=>section(name,puzzles.filter(g=>g.group===name))).join('')+'</div>');
// Keep Discover's instant filtering. Library links also work without JavaScript.
function directory(active){
 const links=categories.map((c,i)=>`<a href="${i?categoryUrl(c):'/games/'}" class="chip${active===c?' selected':''}" ${active===c?'aria-current="page"':''}>${ico(i?c:'grid',18)}${c}</a>`);
 return `<div class="filters"><div class="chips" role="navigation" aria-label="Game categories">${links.join('')}</div><button id="surprise">${ico('dice',21)}Surprise me</button></div>`;
}
page('/games/','All '+library.length+' Browser Games','Browse free arcade, racing, sports and puzzle games by category. Play instantly in your browser.','<h1>All games</h1><p class="libraryNote">Jump to <a href="/#partners">new games</a>, <a href="/#minis">30 solo mini games</a> or <a href="/#classics">'+classics.length+' room games</a>. <a href="/guides/">Browse the game guides →</a></p>'+directory('All Games')+section('All Games',library,'grid','picks'));
for(const cat of categories.slice(1)){
 const [title,description,question,answer]=groups[cat];
 const list=library.filter(g=>g.cat===cat);
 page(categoryUrl(cat),title,description,`<div class="categoryIntro" data-category="${cat}"><h1>${title}</h1><p>${esc(description)}</p></div>`+
   directory(cat)+section(list.length+' games',list,cat,'picks')+
   `<section class="copy categoryHelp"><h2>${esc(question)}</h2><p>${esc(answer)}</p><a href="/games/">Explore all ${library.length} games ${ico('arrow',17)}</a></section>`);
}
page('/favorites/','Favorites','Return to your favorite games saved in this browser.',section('Favorites',[],'heart','saved'));
const stage=`<div id="stage" hidden><div class="hud"><strong id="points"></strong><span hidden id="pace"></span><span id="remain"></span><button id="pause" aria-label="Pause">${ico('pause')}</button><button id="full" aria-label="Full screen">${ico('expand')}</button></div>
<div id="objective"><b></b><span></span><em></em><i></i></div><div class="arcadeScreen"><canvas width="720" height="400" tabindex="0" aria-label="Game area"></canvas></div><div id="overlay" hidden></div>
<div id="runButtons" hidden><button id="duck">↓ Hold to duck</button><button id="jump">↑ Jump</button></div><div id="hint"></div></div>`;
const share=`<button class="circle share" aria-label="Share challenge">${ico('share')}</button>`;
const archived=g=> {
 if(!g.replacement)return '';
 const updated=partners.find(x=>x.id===g.replacement);
 return `<p class="libraryNote">Archived game · <a href="${updated.url}">Try ${updated.name} →</a></p>`;
};
const heading=g=>`<div class="heading"><h1>${g.name}</h1>${(g.duel||g.group)?'<button id="expandBoard" class="circle" aria-label="Expand board" title="Expand board" aria-pressed="false">'+ico('expand')+'</button>':''}${fav(g)}${g.i<12?share:''}</div>${archived(g)}`;
page('/daily-run/','Daily Run – Three Games in One Minute','Play three 20-second arcade rounds. Share your score or pick your own games for a custom challenge.',
 `<div class="game"><div class="heading"><h1>Daily Run</h1>${share}</div><section id="mix"><p></p><div id="lineup"></div><div class="actions"><button id="go" class="primary" disabled>Start run</button><button class="secondary" id="edit">Build your own</button></div></section>${stage}
 <div class="copy"><h2>How the run works</h2><p>Everyone gets the same trio until midnight UTC. Each round lasts up to 20 seconds. Lose all your hearts and the next game starts early. Your points carry over.</p><h2>Race a friend</h2><p>Pick three games with Build your own. Share the lineup or finish a run and copy your challenge. A positive pace means you’re ahead of the other player.</p></div></div>`);
function next(g,pool){
 const list=pool.filter(x=>x!==g).sort((a,b)=>Number(b.cat===g.cat)+Number(b.group===g.group)-Number(a.cat===g.cat)-Number(a.group===g.group)).slice(0,4);
 return section('Play next',list,'Casual');
}
for(const g of catalog)page(g.url,gameTitle(g),gameDescription(g),`<div class="game" data-game="${g.i}">${heading(g)}
${g.i===0?'<nav class="skyTabs" aria-label="Sky Hop modes"><a href="/games/sky-hop/">Endless run</a><a href="/games/sky-hop/?mode=climb">Vertical climb</a></nav>':''}
<div id="solo"><div class="splash" style="--art:url('${g.pic}')"><div class="eyebrow">${g.cat} · Continuous play</div><h2>${g.desc}</h2><div id="mission"></div><div id="target"></div><button id="go" class="primary" disabled>Play now</button></div><div id="levels" aria-label="Level select"></div></div>
${stage}<div class="copy"><h2>How to play ${g.name}</h2><p id="how">${g.controls}</p><h2>Scoring tips</h2><p id="strategy">${g.tips}</p>
${practice(g,esc)}${milestones(g)}
<h2>Challenge a friend</h2><p>Copy your challenge after a round. Friends get the same course and can compare their pace with yours.</p><a href="/daily-run/">Try a Daily Run →</a>${gameGuide(g)}</div></div>`+next(g,catalog.filter(x=>!x.replacement)),g);
for(const g of partners){
 const external=g.id==='openfront';
 const publisher=g.partner.startsWith('https://html5.gamemonetize.co/');
 const host=publisher?'GameMonetize':new URL(g.partner).hostname;
 const notice=publisher?'This game may show ads and use cookies.':'The game runs on '+host+'.';
 const launch=external?'Play on OpenFront ↗':'Load game';
 const link=`href="${esc(g.partner)}" rel="noopener noreferrer" target="_blank"`;
 page(g.url,gameTitle(g),gameDescription(g),`<div class="game">${heading(g)}
 <section id="guest" aria-label="${g.name} game">
   <div class="launch">
     <img src="${g.pic}" alt="" width="760" height="504">
     <div><div class="eyebrow">${g.cat} · ${g.players}</div><h2>${g.desc}</h2>
     <p>${notice} ${external?'Opens in a new tab.':'Loading connects you to '+host+'.'} <a href="/privacy/#game-hosts">Privacy</a></p>
  <a class="primary" ${external?'':'id="loadGuest"'} ${link}>${ico('play',16)}${launch}</a></div>
   </div>
${external?'':`<div id="session" hidden>
     <div id="viewport"></div>
     <div class="guestBar"><button id="exitGuest">Close game</button><a ${link}>New tab ↗</a><button id="expandGuest">Full screen</button></div>
   </div>`}
 </section>
 <div class="copy"><h2>How to play ${g.name}</h2><p>${g.controls}</p><p>${g.tips}</p>
 ${practice(g,esc)}${gameGuide(g)}
 <h2>Game credits</h2><p>${g.name} by ${g.author}. Hosted by ${host}. The host handles gameplay, progress and any matchmaking separately from PlayingMonkey.</p></div></div>`+next(g,partners),g);
}
for(const g of minis)page(g.url,gameTitle(g),gameDescription(g),`<div class="game">${heading(g)}
<section id="mini" data-id="${g.i}" aria-label="${g.name} game">
  <div class="miniHud"><strong id="miniInfo"></strong><span id="miniBest"></span>
    <button id="miniPause" disabled>Pause</button><button id="miniRestart" disabled>Restart</button><button id="miniFull" aria-label="Full screen">${ico('expand')}</button>
  </div>
  <div class="miniScreen">
    <canvas width="720" height="480" tabindex="0" aria-label="${g.name} play area" aria-describedby="miniControls"></canvas>
    <div id="miniCover"><div><h2 id="miniTitle">${g.name}</h2><p id="miniDesc">${esc(g.controls)}</p>
      <button id="miniStart" class="primary" disabled>${ico('play',18)} Play now</button>
    </div></div>
  </div>
</section>
<div class="copy"><h2>How to play ${g.name}</h2><p id="miniControls">${g.desc} ${g.controls}</p><p>${g.tips}</p>
<p>Press P to pause${g.id==='firefly-hunt'?' and use Restart for a fresh round':' or R to restart'}.${g.aim?' Use the arrow keys to move the crosshair, hold Shift for smaller steps and press Enter to tap. For a drag, hold Enter while moving, then release.':''} Your best score stays in this browser.</p>
${practice(g,esc)}${gameGuide(g)}<h2>Game credits</h2>${credit(g)}</div></div>`+next(g,minis),g);
function credit(g){
 if(g.pack)return '<p>PlayingMonkey created this game. The new game modules and cover art are available under the <a href="/minis/LICENSE.txt">MIT license</a>.</p>';
 if(['strategy','party'].includes(g.engine))return '<p>PlayingMonkey created this browser version, including the rules engine, computer opponent and artwork.</p>';
 const r=sources[g.engine];
 return `<p>${g.name} uses <a href="https://www.npmjs.com/package/${g.engine}/v/${r.version}">${g.engine} ${r.version}</a> by ${g.author}. <a href="/vendor/${g.engine}/LICENSE.txt">${r.license} license</a></p>`;
}
function lobbyArt(g) {
  const caption={
    chess:'Checkmate the opposing king.',
    'four-in-a-row':'Connect four discs in any direction.',
    sudoku:'Take turns scoring one point per correct digit.',
    minesweeper:'Claim safe tiles. Hit a mine and lose the round.'
  };
  return `<div class="lobbyArt"><img loading="lazy" src="${g.pic}" alt=""><div><small>${ico('Strategy',17)} ${g.engine==='party'?'2–4 PLAYERS':'ONLINE DUEL'}</small><strong>${g.name}</strong><span>${g.tagline||caption[g.id]}</span></div></div>`;
}
const puzzleCredit=`<p>From <a href="https://www.chiark.greenend.org.uk/~sgtatham/puzzles/">Simon Tatham’s Portable Puzzle Collection</a>. <a href="/vendor/sgt/LICENSE.txt">MIT license and contributors</a> · <a href="/vendor/sgt/EMSCRIPTEN-LICENSE.txt">Emscripten</a> · <a href="/vendor/sgt/MUSL-COPYRIGHT.txt">musl</a></p>`;
for(const g of allGames.filter(g=>g.engine||g.group)){
 // Isolate each puzzle's globals without loading a second hosted page with its own toolbar.
 const frame=g.group?`<!doctype html>
<html lang="en" data-binary="${g.id}"><head><meta charset="utf-8"><title>${g.name} board</title>
<link rel="license" href="/vendor/sgt/LICENSE.txt"><link rel="stylesheet" href="/boards/frame.css"><script defer src="/vendor/sgt/puzzles.js"></script></head>
<body><main id="puzzle" style="display:none"><form id="gamemenu" hidden>
<ul><li><ul id="gametype"></ul></li></ul>
<button type="button" id="new">New</button><button type="button" id="restart">Restart</button>
<button type="button" id="undo">Undo</button><button type="button" id="redo">Redo</button>
</form><div id="puzzlecanvascontain"><canvas tabindex="0" id="puzzlecanvas" aria-label="${g.name} puzzle"></canvas></div>
<div hidden id="statusbar"></div><a hidden id="permalink-desc"></a></main></body></html>`:'';
 if(frame)write(g.url+'board.html',frame.replace('<title>', '<meta name="robots" content="noindex"><title>'));
 const board=g.group?`<div class="boardArea"><iframe title="${g.name} game" srcdoc="${esc(frame)}"></iframe><div id="loader" role="status">Preparing board…</div><div id="progress" role="status"></div></div>`:`<div id="board" role="group" aria-label="${g.name} board"></div>`;
 const tools=g.group?`<div class="instructions"><h2>${g.group}</h2><p>${g.controls}</p></div><fieldset disabled>
${g.modes.length>1?`<div class="modes">${g.modes.map((m,i)=>`<button data-mode="${[0,2,1][i]}" aria-pressed="${!i}">${m}</button>`).join('')}</div>`:''}
${g.keypad?`<div class="pad">${[1,2,3,4,5,6,7,8,9,'Erase'].map(n=>`<button data-key="${n==='Erase'?'Backspace':n}">${n}</button>`).join('')}</div>`:''}
<div class="history"><button data-command="undo">↶ Undo</button><button data-command="redo">↷ Redo</button><button data-command="restart">Restart</button></div>
<select id="preset" aria-label="Board size and difficulty" hidden></select><button class="primary" data-command="new">New game</button></fieldset>`:
 `<div class="readout"><strong id="turn" role="status">Loading…</strong><span id="detail"></span></div><div id="tools"></div><button id="reset" class="primary" disabled>New game</button>`;
 page(g.url,gameTitle(g),gameDescription(g),`<div class="game">${heading(g)}
<section id="table" data-title="${g.id}">${board}${g.duel?lobbyArt(g):''}<div class="panel">${g.engine==='party'?'':`<picture><source media="(max-width:800px)" srcset="/assets/playing-monkey.svg"><img loading="lazy" src="${g.pic}" alt=""></picture>`}${tools}${g.duel?roomPanel(g.engine==='party'):''}</div></section>
<div class="copy"><h2>How to play ${g.name}</h2><p>${g.desc} ${g.controls}</p><p>${g.tips}</p>
${practice(g,esc)}${g.duel?onlineGuide(g):''}${g.group?'<p>Restart restores the starting position. Press N for a new board or U to undo a move. Use the board picker to try other variations where available.</p>':''}
${gameGuide(g)}<h2>Game credits</h2>${g.group?puzzleCredit:credit(g)}</div></div>`+next(g,g.group?puzzles:[...classics,catalog[2]]),g);
}
publishGuides(page);
page('/about/','About PlayingMonkey','Learn about our games, daily challenges, credits and licenses.',`<article class="game copy"><h1>About PlayingMonkey</h1><p><strong>Less work. More monkey business.</strong></p><p>Choose from ${library.length} free games with no account or download. Try a quick arcade run, share a challenge or take your time with a puzzle.</p>
${accounts?'<h2>Play with friends</h2><p>Open the monkey icon to create an optional profile. Add a friend by their exact nickname, then create a private room and choose Invite friends. You can also keep playing as a guest. <a href="/privacy/#accounts">How accounts work</a></p>':''}
<h2>Inside the arcade</h2><p>PlayingMonkey is an independent browser arcade operated from India. We built 12 arcade games, including Shadow Dash and Gem Rush, and 30 solo mini games. Sky Hop has two ways to play, a horizontal run and a vertical climb. The multiplayer tables and the portable puzzle collection have separate credits below.</p>
<h2 id="editorial">How we write our game guides</h2><p>Our <a href="/guides/">guides</a> describe the rules in the versions you can play here. We use positions you can reason through before revealing an answer. Practice examples are illustrative. The screenshots of Ludo, Shadow Dash and Gem Rush come from the games on this site.</p>
<p>The arcade target tables come from the same level settings as the games. The Shadow Dash guide explains timing from automated runs, so you can compare it with your own results. Strategies are suggestions. If a rule or position looks wrong, <a href="/contact/">send a correction</a> with the game, mode, level and move that led to it. Leave out private room codes.</p>
<h2>Daily challenges</h2><p>Daily Run combines three of our 12 arcade games. Pick a custom lineup and race your friends on the same course. Scores are self-reported and saved in your browser.</p>
<h2 id="licenses">Board classics and licenses</h2><p>All ${classics.length} PlayingMonkey room games support private rooms and matchmaking. We built Ludo, Snakes and Ladders, Memory Match, Crazy Eights, Checkers, Reversi, Gomoku and Dots and Boxes with original code and artwork. Our 30 mini games and three additional multiplayer games use original game modules and covers released under the <a href="/minis/LICENSE.txt">MIT license</a>. Four games use the open-source libraries listed below.</p>${classics.filter(g=>!['strategy','party'].includes(g.engine)).map(credit).join('')}
<h2 id="partners-info">Games from other hosts</h2><p>GameMonetize provides Splash Rivals, Bean Party Obby, Crash Courier, Iron Tank 3D, Drunk Basket and Rumble Trail through its <a href="https://gamemonetize.com/publishers">publisher service</a>. Max Bittker hosts Sandspiel. OpenFront opens on its own site. These games use separate servers and may have their own ads and data policies. <a href="/privacy/#game-hosts">How game hosts use data</a></p>
<h2>34 portable puzzles</h2>${puzzleCredit}
<h2>Typefaces</h2><p><a href="/assets/dm-sans-LICENSE.txt">DM Sans</a> · <a href="/assets/russo-one-LICENSE.txt">Russo One</a></p></article>`);
informationPages(page,{email, advertising, sponsor, analytics,preview,accounts,tunnel:origin==='https://playingmonkey.in'});
// Include Netlify headers in the publish directory for both Git and manual deploys.
write('/_headers',`/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
${preview?'  X-Robots-Tag: noindex':''}
/vendor/sgt/*.wasm
  Content-Type: application/wasm`);
write('/robots.txt','User-agent: *\nAllow: /\n'+(origin?'Sitemap: '+origin+'/sitemap.xml':''));
if(origin)write('/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls.map(u=>'<url><loc>'+u+'</loc></url>').join('\n')+'</urlset>');
else fs.rmSync('site/sitemap.xml',{force:true});
if(pub)write('/ads.txt','google.com, '+pub.slice(3)+', DIRECT, f08c47fec0942fa0');
else fs.rmSync('site/ads.txt',{force:true});
console.log('Built '+library.length+' games and '+urls.length+' indexable pages.');
