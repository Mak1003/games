'use strict';
const $ = (q) => document.querySelector(q),
  all = (q) => [...document.querySelectorAll(q)];
let state = { saved: [], best: {}, rounds: 0, sound: true };
try {
  Object.assign(state, JSON.parse(localStorage.getItem('pixelrush')));
} catch {}
function save() {
  try {
    if(!window.pmCloud?.save())localStorage.setItem('pixelrush', JSON.stringify(state));
  } catch {
    toast('Progress is only available in this tab.');
  }
}
let timer, audio;
function toast(message) {
  clearTimeout(timer);
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  timer = setTimeout(() => ($('#toast').hidden = true), 2100);
}
function beep(f = 530, duration = 0.09) {
  if (!state.sound || !window.AudioContext) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
    let tone = audio.createOscillator(),
      amp = audio.createGain(),
      now = audio.currentTime;
    tone.type = 'triangle';
    tone.frequency.value = f;
    amp.gain.setValueAtTime(0.12, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + duration);
    tone.connect(amp).connect(audio.destination);
    tone.start();
    tone.stop(now + duration);
  } catch {}
}
function sound() {
  $('#sound').innerHTML = ico(state.sound ? 'sound' : 'mute', 23);
  $('#sound').ariaLabel = state.sound ? 'Mute sound' : 'Enable sound';
}
sound();
$('#sound').onclick = () => {
  state.sound = !state.sound;
  sound();
  save();
  beep();
};
function dialog(html) {
  window.pauseGame?.();
  $('#modalBody').innerHTML = html;
  $('#modal').showModal();
}
$('.close').onclick = () => $('#modal').close();
$('#modal').onclick = (e) => {
  if (e.target === $('#modal')) $('#modal').close();
};
$('#profile').onclick = () => {
  const scored = allGames.filter(g => g.i < 12 || g.mini);
  const rows = scored.filter((g) => state.best[g.i] != null);
  dialog(`<h2>${ico('trophy', 25)} My stats</h2><p>Saved in this browser</p><br>
 <div class="stat">Rounds played <b>${Number(state.rounds)}</b></div><div class="stat">Games with scores <b>${rows.length} / ${scored.length}</b></div>
 <div class="stat">Levels cleared <b>${Object.values(state.levels || {}).reduce((sum, r) => sum + (Number(r.cleared) || 0), 0)} / 65</b></div><div class="stat">Daily Runs completed <b>${Number(state.daily || 0)}</b></div><br>
 <h3>Solo bests</h3>${state.best.climb != null ? `<div class="stat">Sky Hop Climb <b>${Number(state.best.climb)}</b></div>` : ''}${rows.map((g) => `<a class="stat" href="${g.url}">${g.name} <b>${Number(state.best[g.i])}</b></a>`).join('') || '<p>Finish a solo game to set your first score.</p>'}`);
};
function hearts() {
  all('[data-fav]').forEach((b) => {
    let g = gamesByNumber.get(+b.dataset.fav),
      on = state.saved.includes(g.i);
    b.setAttribute('aria-pressed', on);
    b.ariaLabel = on ? 'Remove ' + g.name + ' from favorites' : 'Save ' + g.name;
  });
}
function favorites() {
  if ($('#saved'))
    $('#saved .grid').innerHTML =
      state.saved.map(i=>gamesByNumber.get(i)).filter(Boolean).map(card).join('') ||
      '<div class="empty">Use the heart on any game to save it here.<br><a href="/games/">Explore all games →</a></div>';
  hearts();
}
favorites();
document.addEventListener('click', (e) => {
  let b = e.target.closest('[data-fav]');
  if (!b) return;
  let id = +b.dataset.fav,
    on = state.saved.includes(id);
  state.saved = on ? state.saved.filter((i) => i !== id) : [id, ...state.saved];
  save();
  favorites();
  beep(on ? 330 : 740);
  toast(on ? 'Removed from favorites' : 'Saved to favorites');
});
window.addEventListener('pageshow', (e) => {
  if (e.persisted && !window.pmCloud?.active()) {
    try {
      Object.assign(state, JSON.parse(localStorage.getItem('pixelrush')));
    } catch {}
    favorites();
    sound();
  }
});
function showGames(container, list) {
  container.innerHTML =
    list.map(card).join('') || '<div class="empty">No games found. Try a title or genre.</div>';
  hearts();
}
const search = $('#search');
function filterSearch() {
  const term = search.value.toLowerCase().trim();
  $('#content').hidden = !!term;
  $('#results').hidden = !term;
  if (term)
    showGames(
      $('#results .grid'),
      library.filter((g) => ([g.name,g.cat,g.desc,g.group,g.genre,
        g.mini?'mini games':'',g.partner ? g.players + (['Online','4v4'].includes(g.players)?' online multiplayer':'') + (g.players==='1–2 local'?' solo local multiplayer 2 players':'') : g.duel?'online multiplayer 2 players':'solo',
        g.engine==='party'?'3 players 4 players':''].join(' ')).toLowerCase().includes(term)),
    );
}
search.onfocus = () => window.pauseGame?.();
search.oninput = filterSearch;
$('#searchBtn').onclick = () => {
  $('.tools').classList.add('searching');
  search.focus();
};
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.search') && !search.value) $('.tools').classList.remove('searching');
});
document.addEventListener('keydown', (e) => {
  if ($('#modal').open) return;
  if (e.key === '/' && !e.target.closest('input,textarea,select,[contenteditable]')) {
    e.preventDefault();
    $('#searchBtn').click();
  }
  if (e.key === 'Escape' && (search.value || e.target === search)) {
    search.value = '';
    search.blur();
    filterSearch();
    $('.tools').classList.remove('searching');
  }
  if (e.key === 'Enter' && e.target === search && search.value.trim()) $('#results a')?.click();
});
if ($('#hero')) {
  const weekly = $('.weekly');
  const picks = JSON.parse(weekly.dataset.picks);
  // The UTC week begins on Monday. Every game gets a turn.
  const week = Math.floor((Date.now() / 86400000 + 3) / 7);
  const [url, name, exercise] = picks[week % picks.length];
  weekly.href = url + '#practice';
  weekly.querySelector('strong').textContent = 'This week’s challenge';
  weekly.querySelector('span').textContent = name + ' · ' + exercise;
  const games = [catalog[11], catalog[2], catalog[1], catalog[10]],
    dots = all('.dots button');
  let current = 0;
  function slide(i) {
    current = (i + games.length) % games.length;
    let g = games[current];
    $('#hero').classList.toggle('alt', !!current);
    $('#banner').src = current ? g.pic : '/assets/hero.webp';
    $('.intro h1').textContent = g.name;
    $('.intro p').textContent = g.desc;
    $('.intro a').href = g.url + '?play';
    $('.intro .favorite').dataset.fav = g.i;
    hearts();
    dots.forEach((b, n) => b.classList.toggle('on', n === current));
  }
  dots.forEach((b, i) => (b.onclick = () => slide(i)));
  all('.arrows button').forEach((b, i) => (b.onclick = () => slide(current + (i ? 1 : -1))));
  let startX;
  $('#hero').ontouchstart = (e) => (startX = e.touches[0].clientX);
  $('#hero').ontouchend = (e) => {
    let delta = startX - e.changedTouches[0].clientX;
    if (Math.abs(delta) > 60) slide(current + Math.sign(delta));
  };
}
if ($('#picks')) {
  const home = !!$('#hero');
  const category = $('.categoryIntro')?.dataset.category;
  let pool = category ? library.filter(g=>g.cat === category) : library;
  const active = $('.chips a[aria-current]');
  if (active) active.parentElement.scrollLeft = active.offsetLeft - active.parentElement.offsetLeft - 12;
  all('button.chip').forEach(
    (b, i) =>
      (b.onclick = () => {
        all('.chip').forEach((t) => {
          t.classList.toggle('selected', t === b);
          t.setAttribute('aria-pressed', t === b);
        });
        b.scrollIntoView({ inline: 'nearest', block: 'nearest' });
        pool = library.filter((g) => !i || g.cat === categories[i]);
        $('#picks h2 span').textContent = i ? categories[i] + ' Games' : home ? 'Top Picks' : 'All Games';
        showGames($('#picks .grid'), !i && home ? pool.slice(0, 4) : pool);
        if (home) {
          $('#partners').hidden = $('#reading').hidden = $('#collections').hidden = $('#classics').hidden = $('#more').hidden = $('#minis').hidden = $('.promo').hidden = !!i;
        }
      }),
  );
  $('#surprise').onclick = () =>
    (location.href = pool[Math.floor(Math.random() * pool.length)].url + '?play');
}
