'use strict';
const vm = require('node:vm');
const fs = require('node:fs');
const {library, ico} = require('../site/catalog');
const {articles} = require('./articles.cjs');
const lessons = require('./lessons.cjs');
const games = Object.fromEntries(library.map(g => [g.id, g]));

// Run the game's own level setup at build time so the tables follow rule changes.
const levels = vm.runInNewContext(fs.readFileSync('site/levels.js','utf8') + `
  missions.map(([unit],i)=>{
    game.i=i;
    return {unit,rows:difficulties.map((name,index)=>{
      tier=index;
      setBounds();
      return {name,goal,limit:i===1?remaining:limit,seconds:timedStage()?stageDuration():0};
    })};
  })`, {state:{},game:{},matchMedia:()=>({matches:false}),runner:false,mix:false,hp:0});

function milestones(g) {
  const {unit,rows} = levels[g.i];
  const resource = g.i===1?'Moves':g.i===9?'Misses':'Hearts';
  return `<h2>${g.i===0?'Vertical Climb targets':'Level targets'}</h2>
${g.i===0?'<p>Endless Run starts a new level every 300 metres. You get one life. Switch to <a href="/games/sky-hop/?mode=climb">Vertical Climb</a> for the timed coin targets below.</p>':''}
  <table class="reference missions"><thead><tr><th>Level</th><th>${unit}</th><th>${resource}</th>${rows[0].seconds?'<th>Time</th>':''}</tr></thead><tbody>
  ${rows.map((r,i)=>`<tr><th scope="row">${i+1} · ${r.name}</th><td>${r.goal.toLocaleString('en-US')}</td><td>${r.limit}</td>${r.seconds?`<td>${r.seconds}s</td>`:''}</tr>`).join('')}
  </tbody></table><p>After level five, keep playing in endless mode. Press P to pause or R to retry the selected level.</p>`;
}

function practice(g,esc) {
  const [title,position,answer,detail] = lessons[g.id];
  const related = g.partner ? {url:"/#partners",title:"Explore more partner games"} : g.mini ? {url:"/#minis",title:"Try another mini game"} : articles.find(a=>a.game===g.id)
    || articles.find(a=>a.slug===(g.group?'logic-puzzle-starters':g.duel?'games-with-friends':'inside-daily-run'));
  return `<section class="practice" id="practice">
    <div class="eyebrow"><i></i>Try this position</div><h2>${esc(title)}</h2><p>${esc(position)}</p>
    <details class="answer"><summary>See the reasoning</summary><p>${esc(answer)}</p><p>${esc(detail)}</p></details>
    <a class="relatedReading" href="${related.url}">${related.title} ${ico('arrow',17)}</a>
  </section>`;
}

function tile(a) {
  const g = games[a.game];
  return `<a class="storyTile" href="${a.url}"><img width="760" height="504" src="${g.pic}" loading="lazy" alt="">
    <div><small>${a.section}</small><h3>${a.title}</h3><p>${a.summary}</p></div></a>`;
}

const shelf = `<section id="reading" class="collection"><div class="heading"><h2>${ico('Puzzle',26)}Game guides</h2>
  <a href="/guides/">Read all ${ico('arrow',17)}</a></div>
  <div class="stories">${articles.slice(0,3).map(tile).join('')}</div>
  <a class="weekly" data-picks='${JSON.stringify(library.map(g=>[g.url,g.name,lessons[g.id][0]])).replaceAll("'",'&#39;')}' href="/games/pattern/#practice"><strong>Practice pick</strong><span>Pattern · Overlap a run of five</span>${ico('arrow',19)}</a></section>`;

function publishGuides(page) {
  const first=articles[0];
  page('/guides/','Game guides and worked examples','Learn a Ludo tactic, time a double jump, solve a Sudoku example or choose a game for your group.',
    `<div class="readingRoom"><div class="eyebrow"><i></i>PlayingMonkey</div><h1>Game guides</h1>
    <p>Try a move, check the reasoning and take it back to the game.</p>
    <section><h2>Featured guide</h2>${tile(first)}</section>
    <section><h2>More to explore</h2><div class="stories">${articles.slice(1).map(tile).join('')}</div></section>
    <p>Each of our <a href="/games/">${library.length} games</a> also has a practice question below the play area. <a href="/about/#editorial">How we write our guides</a></p></div>`);
  for(const a of articles) {
    const g = games[a.game];
    const destination = a.slug==='inside-daily-run' ? ['/daily-run/','Try a Daily Run']
      : a.slug==='games-with-friends'?['/#classics','Browse multiplayer games']:[g.url,'Play '+g.name];
    page(a.url,a.title,a.summary,`<article class="copy guide story">
      <a class="backLink" href="/guides/">← All guides</a><div class="eyebrow"><i></i>${a.section}</div>
      <h1>${a.title}</h1><p class="standfirst">${a.summary}</p><p class="byline">By PlayingMonkey · <a href="/about/#editorial">Editorial policy</a></p>
      ${a.body}
      <div class="actions"><a class="primary" href="${destination[0]}">${destination[1]} ${ico('arrow',18)}</a><a href="/guides/">More guides</a></div>
    </article>`,null,a);
  }
}

module.exports = {milestones,practice,shelf,publishGuides};
