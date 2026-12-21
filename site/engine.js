'use strict';
const stage = $('#stage'),
  canvas = $('canvas'),
  ctx = canvas.getContext('2d'),
  overlay = $('#overlay');
const params = new URLSearchParams(location.search),
  mix = $('#mix'),
  day = Math.floor(Date.now() / 86400000);
const seedValue = () => crypto.getRandomValues(new Uint32Array(1))[0] || 1;
function randomGenerator(s) {
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const validSeed = /^\d{1,10}$/.test(params.get('seed') || '');
// A challenge link keeps its course. Normal attempts get a new one.
let shared = validSeed,
  chain = 0;
let seed = validSeed ? Number(params.get('seed')) : mix ? day : seedValue(),
  ids,
  custom = false,
  round = 0,
  total = 0,
  game,
  target = validSeed && /^\d{1,8}$/.test(params.get('target') || '') ? Number(params.get('target')) : null;
// The pace track stores one cumulative score per second, including early finishes.
const skyPage = !!$('.game[data-game="0"]'),
  climb = skyPage && (params.get('mode') === 'climb' || !!window.PR_CLIMB),
  runner = skyPage && !climb;

let track = [];
const encodedLimit = 180;
const encoded = params.get('pace') || '';
const samples = /^[a-z0-9.]{1,1260}$/.test(encoded) ? encoded.split('.').map((v) => parseInt(v, 36)) : [];
let frameId;
let rival =
  (mix ? samples.length === 60 : samples.length > 0 && samples.length <= encodedLimit) &&
  samples.at(-1) === target &&
  samples.every((v, i) => v >= 0 && (!i || v >= samples[i - 1]))
    ? samples
    : null;
let mode = 'ready',
  time = 0,
  points = 0,
  hp = 3,
  hurt = 0,
  rnd,
  logic,
  held = 0,
  keys = new Set(),
  last,
  bank,
  lifeMode = false;
const T = Math.PI * 2,
  clamp = (n, l, h) => Math.min(h, Math.max(l, n)),
  int = (n) => Math.floor(rnd() * n);
const direction = () => held || Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
function runUrl(score) {
  let url = new URL(location.pathname, location.origin);
  url.searchParams.set('seed', seed);
  if (mix) url.searchParams.set('games', ids.join('-'));
  else url.searchParams.set('level', startTier + 1);
  if (climb) url.searchParams.set('mode', 'climb');
  if (score != null) {
    url.searchParams.set('target', score);
    url.searchParams.set('pace', track.map((x) => x.toString(36)).join('.'));
  }
  return url.href;
}
async function share(score) {
  let url = runUrl(score);
  try {
    await navigator.clipboard.writeText(url);
    toast('Challenge link copied');
  } catch {
    if (document.fullscreenElement) await document.exitFullscreen();
    dialog(
      '<h2>Share challenge</h2><p>Copy this link to send the challenge.</p><br><input readonly aria-label="Challenge link">',
    );
    let box = $('#modal input');
    box.value = url;
    box.select();
  }
}
$('.share').onclick = () => {
  pauseGame();
  share();
};
function dailyIds() {
  // Scramble the day number so neighbouring days give unrelated lineups.
  let h = Math.imul(day ^ (day >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  const rand = randomGenerator((h ^ (h >>> 16)) >>> 0),
    pool = catalog.map((g) => g.i);
  return Array.from({ length: 3 }, () => pool.splice(Math.floor(rand() * pool.length), 1)[0]);
}
if (mix) {
  const input = (params.get('games') || '').split('-').map(Number);
  ids =
    validSeed && input.length === 3 && new Set(input).size === 3 && input.every((i) => catalog[i])
      ? input
      : dailyIds();
  custom = seed !== day || ids.join() !== dailyIds().join();
  function lineup(editing = false) {
    $('.game h1').textContent = custom ? 'Custom Run' : 'Daily Run';
    $('#mix p').textContent =
      'Three games, 20 seconds each. ' +
      (target !== null
        ? 'Beat ' + target + ' points.' + (rival ? ' Live pace comparison on.' : '')
        : !custom && state.runDay === day
          ? 'Today’s best is ' + Number(state.runBest) + ' points.'
          : 'One combined score.');
    $('#lineup').innerHTML = ids
      .map(
        (id, n) =>
          `<div><img src="${catalog[id].pic}" alt="">${editing ? `<select aria-label="Round ${n + 1}">${catalog.map((g) => `<option value="${g.i}" ${g.i === id ? 'selected' : ''}>${g.name}</option>`).join('')}</select>` : catalog[id].name}</div>`,
      )
      .join('');
    all('#lineup select').forEach(
      (el, i) =>
        (el.onchange = () => {
          let other = ids.indexOf(+el.value);
          if (other >= 0) ids[other] = ids[i];
          ids[i] = +el.value;
          lineup(true);
        }),
    );
    $('#edit').textContent = editing ? 'Use daily games' : 'Build your own';
    $('#edit').onclick = () => {
      custom = !editing;
      target = null;
      seed = editing ? day : seedValue();
      if (editing) ids = dailyIds();
      lineup(!editing);
    };
  }
  lineup(custom && target === null);
} else {
  ids = [+$('.game').dataset.game];
  if (skyPage) {
    $('.skyTabs a:nth-child(' + (climb ? 2 : 1) + ')').setAttribute('aria-current', 'page');
    if (climb) {
      $('.game h1').textContent = 'Sky Hop · Climb';
      $('.splash h2').textContent = 'Chase moving ledges and climb for coins.';
      $('#how').textContent =
        'Hold the left or right half of the screen, or use ← and → to steer. You bounce automatically.';
      $('#strategy').textContent =
        'Watch the direction arrows. Red ledges crumble after a landing. Collect the coins before time runs out.';
    }
  }
  launchSolo();
}
function panel(title, sub, buttons) {
  overlay.className = '';
  overlay.hidden = false;
  overlay.innerHTML = '<h2>' + title + '</h2><p>' + sub + '</p><div class="actions"></div>';
  buttons.forEach(([name, click], i) => {
    let b = document.createElement('button');
    b.className = i ? 'secondary' : 'primary';
    b.textContent = name;
    b.onclick = click;
    $('#overlay .actions').append(b);
  });
  $('#overlay button').focus({ preventScroll: true });
}
function start() {
  track = [];
  round = total = 0;
  stage.hidden = false;
  (mix || $('#solo')).hidden = true;
  stage.scrollIntoView({ block: 'center' });
  prepare();
}
function prepare() {
  game = catalog[ids[round]];
  if (!game.i && !runner)
    game = { ...game, controls: 'Hold either side or use ← and → to steer. Bounce up for coins.' };
  mode = 'waiting';
  points = time = hurt = held = 0;
  resetMission();
  if (!mix) attempts++;
  keys.clear();
  lifeMode = ![1, 9].includes(game.i);
  rnd = randomGenerator(seed + round * 5491);
  logic = runner ? skyRun() : games[game.i]();
  $('#hint').textContent = (mix ? game.name + ' · ' : '') + game.controls;
  if (runner) {
    $('#stage').classList.add('runner');
    $('#runButtons').hidden = false;
  }
  render();
  panel(
    game.name,
    runner
      ? 'Space or tap to jump · Hold ↓ to duck'
      : (mix
          ? ''
          : '<strong>' +
            objective(game.i) +
            (timedStage() ? ' in ' + stageDuration() + 's' : '') +
            '</strong><br>') +
          game.controls +
          '<br>' +
          describe(),
    [
      [runner ? 'Run' : 'Start', resume],
      ['Back', exitGame],
    ],
  );
  if (runner) overlay.classList.add('runnerReady');
  overlay.insertAdjacentHTML(
    'afterbegin',
    '<div class="roundLabel">' +
      (mix ? 'Round ' + (round + 1) : 'Level 0' + (tier + 1)) +
      ' · ' +
      difficulties[tier] +
      '</div>',
  );
}
function resume() {
  mode = 'playing';
  overlay.hidden = true;
  canvas.focus({ preventScroll: true });
  last = performance.now();
  bank = 0;
  beep(460);
  frameId = requestAnimationFrame(loop);
}
function pauseGame() {
  if (mode !== 'playing') return;
  mode = 'paused';
  cancelAnimationFrame(frameId);
  held = 0;
  logic.releaseDuck?.();
  logic.touchJump?.(false);
  keys.clear();
  panel('Paused', game.controls, [
    ['Resume', resume],
    ['Restart' + (mix ? ' run' : ''), mix ? start : retry],
    ['Exit', exitGame],
  ]);
}
function exitGame() {
  mode = 'ready';
  stage.classList.remove('expanded');
  if (!mix) {
    let count = attempts;
    selectLevel(startTier, true);
    attempts = count;
  }
  stage.hidden = true;
  (mix || $('#solo')).hidden = false;
  if (document.fullscreenElement) document.exitFullscreen();
}
function finish() {
  mode = 'ended';

  total += points;
  state.rounds++;
  beep(250, 0.28);
  const length = mix ? (round + 1) * 20 : Math.min(encodedLimit, Math.max(1, Math.ceil(time - 1e-7)));
  while (track.length < length) track.push(total);
  track[track.length - 1] = total;
  if (!mix) return soloEnd();
  if (mix && round < 2) {
    save();
    round++;
    prepare();
    resume();
    return;
  }
  let summary = game.name;
  if (!custom) {
    state.daily = (state.daily || 0) + 1;
    state.runBest = Math.max(total, state.runDay === day ? state.runBest : 0);
    state.runDay = day;
    summary = 'Daily best · ' + state.runBest;
  } else summary = 'Custom Run complete';
  save();
  if (target !== null)
    summary += (total > target ? ' · You beat ' : total === target ? ' · Tied at ' : ' · Target ') + target;
  panel(total + ' points', summary, [
    ['Play again', start],
    ['Copy challenge', () => share(total)],
    ['Save card', saveCard],
    ['Exit', exitGame],
  ]);
}
function score(n) {
  points += n;
  beep(600 + Math.min(n, 300));
}
function hit(why = 'Collision!', x = 360, y = 200, force = false) {
  if (!force && hurt > 0) return;
  hp--;
  chain = 0;
  hurt = force ? 0 : 0.4;
  flash = 0.23;
  if (hp <= 0) reason = why;
  burst(x, y, '#ff6249', 26);
  popup(why, x, y, '#ff9b89');
  beep(115, 0.24);
}
function render() {
  ctx.save();
  if (!reduced && flash > 0) {
    ctx.translate(19 * flash * Math.sin(time * 128), 10 * flash * Math.cos(time * 100));
  }
  logic.draw();
  ctx.restore();
  drawEffects();
  if (flash > 0.14 && !reduced) rect(0, 0, 720, 400, '#ff284b33');
  missionHud();
  $('#points').textContent =
    points +
    total +
    (runner ? ' m' : ' pts') +
    (lifeMode ? '   ' + '♥'.repeat(Math.max(0, hp)) : mix && game.i === 9 ? ' · ' + hp + ' misses' : '');
  let seconds = Math.min(mix ? 20 : encodedLimit, Math.floor(time + 1e-7));
  while (track.length < round * 20 + seconds) track.push(total + points);
  let pace = $('#pace');
  pace.hidden = !rival;
  if (rival) {
    const sampleIndex = round * 20 + seconds - 1;
    const ourScore = sampleIndex < 0 ? 0 : track[sampleIndex];
    let delta = ourScore - (rival[Math.min(rival.length - 1, sampleIndex)] || 0);
    pace.hidden = false;
    pace.textContent = 'Pace ' + (delta >= 0 ? '+' : '') + delta;
    pace.style.color = delta < 0 ? '#ff93ae' : '#85e5ff';
  }
  $('#remain').textContent = mix
    ? round + 1 + '/3 · ' + Math.max(0, Math.ceil(20 - time)) + 's'
    : runner
      ? 'HI ' + Math.max(points, stageRecord.longest || 0)
      : timedStage()
        ? Math.max(0, Math.ceil(stageDuration() - time + levelStarted)) + 's'
        : Math.floor(time) + 's';
}
function simulationStep() {
  const dt = 1 / 60;
  if (cleared()) {
    advanceStage();
  }
  time += dt;
  announcement = Math.max(0, announcement - dt);
  // The speed curve is continuous, including when a checkpoint is crossed.
  const heat = mix ? time / 20 : Math.min(0.99, progress / goal);
  const targetTempo = Math.min(5.2, tier + heat + lap * 0.25);
  tempo += Math.max(0, Math.min(0.035, targetTempo - tempo));
  hurt -= dt;
  effects(dt);
  logic.tick(dt);
  // Sample inside the fixed step, independent of how many ticks a frame covers.
  const second = Math.min(mix ? 20 : encodedLimit, Math.floor(time + 1e-7));
  if (track.length < round * 20 + second) track.push(total + points);
  if (cleared()) advanceStage();
}
function loop(now) {
  if (mode !== 'playing') return;
  bank += Math.min(0.15, (now - last) / 1000);
  last = now;
  while (bank >= 1 / 60 && hp > 0 && !outOfTime() && !reason) {
    bank -= 1 / 60;
    simulationStep();
  }
  render();
  if (outOfTime() || hp <= 0 || reason) finish();
  else frameId = requestAnimationFrame(loop);
}
$('#go').onclick = start;
$('#pause').onclick = pauseGame;
$('#full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await stage.requestFullscreen();
  } catch {
    stage.classList.toggle('expanded');
  }
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseGame();
});
window.addEventListener('blur', pauseGame);
canvas.onpointerdown = (e) => {
  if (mode !== 'playing' || hp <= 0 || cleared() || reason) return;
  e.preventDefault();
  canvas.focus({ preventScroll: true });
  canvas.setPointerCapture(e.pointerId);
  let r = canvas.getBoundingClientRect(),
    x = ((e.clientX - r.left) * 720) / r.width,
    y = ((e.clientY - r.top) * 400) / r.height;
  held = x < 360 ? -1 : 1;
  if (runner) logic.touchJump(true);
  else logic.press?.(x, y);
};
canvas.onpointerup = canvas.onpointercancel = () => {
  held = 0;
  logic?.touchJump?.(false);
};
if (runner) {
  for (let btn of all('#runButtons button')) {
    const jump = btn.id === 'jump';
    btn.onpointerdown = (e) => {
      e.preventDefault();
      if (mode === 'waiting') resume();
      if (mode !== 'playing') return;
      btn.setPointerCapture(e.pointerId);
      if (jump) logic.touchJump(true);
      else logic.duck();
    };
    btn.onpointerup = btn.onpointercancel = () => (jump ? logic.touchJump(false) : logic.releaseDuck());
    btn.onclick = (e) => {
      if (e.detail === 0 && mode === 'playing') {
        if (jump) logic.press();
        else {
          logic.duck();
          const current = logic;
          setTimeout(() => current.releaseDuck(), 550);
        }
      }
    };
  }
}

document.addEventListener('keydown', (e) => {
  if (
    runner &&
    e.target !== search &&
    !$('#modal').open &&
    !e.repeat &&
    [' ', 'ArrowUp', 'w'].includes(e.key) &&
    !e.ctrlKey &&
    !e.metaKey
  ) {
    if (mode === 'ready' || mode === 'waiting' || mode === 'ended') {
      e.preventDefault();
      if (mode === 'ready') start();
      if (mode === 'ended') retry();
      else resume();
      keys.add(e.key);
      logic.press();
      return;
    }
  }
  if (
    !mix &&
    !e.repeat &&
    e.key.toLowerCase() === 'r' &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey &&
    e.target !== search &&
    !$('#modal').open &&
    ['playing', 'ended', 'paused'].includes(mode)
  ) {
    e.preventDefault();
    retry();
    return;
  }
  if (mode !== 'playing' || hp <= 0 || cleared() || reason || e.target === search || e.ctrlKey || e.metaKey)
    return;
  if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
    pauseGame();
    return;
  }
  if (![' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', '1', '2', '3', '4', 'w', 's'].includes(e.key))
    return;
  e.preventDefault();
  keys.add(e.key);
  if (e.repeat) return;
  if (e.key === ' ') logic.press?.();
  else logic.key?.(e.key);
});
document.addEventListener('keyup', (e) => keys.delete(e.key));
// Canvas drawing primitives and deterministic backgrounds
function rect(x, y, w, h, c) {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
function dot(x, y, r, c) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, T);
  ctx.fill();
}
function poly(c, ...v) {
  ctx.fillStyle = c;
  ctx.beginPath();
  for (let i = 0; i < v.length; i += 2) ctx.lineTo(v[i], v[i + 1]);
  ctx.closePath();
  ctx.fill();
}
function text(s, x, y, size = 25, c = 'white') {
  ctx.fillStyle = c;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold ' + size + 'px DM, sans-serif';
  ctx.fillText(s, x, y);
}
function sky(a, b) {
  let g = ctx.createLinearGradient(0, 0, 0, 400);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  rect(0, 0, 720, 400, g);
}
function stars() {
  for (let i = 0; i < 80; i++)
    rect((i * 257) % 720, (i * i * 17) % 400, 2 + (i % 3), 2 + (i % 3), '#ffffff99');
}
function sprite(rows, palette, x, y, k = 4) {
  rows.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      if (palette[ch]) rect(x + (i - row.length / 2) * k, y + (j - rows.length / 2) * k, k, k, palette[ch]);
    }),
  );
}
function face(x, y, color = '#c4fc5d') {
  rect(x - 25, y - 9, 50, 23, color);
  rect(x - 18, y - 17, 36, 10, color);
  rect(x - 11, y - 5, 5, 9, '#11152a');
  rect(x + 7, y - 5, 5, 9, '#11152a');
  rect(x - 3, y + 5, 8, 3, '#11152a');
}
function car(x, y, w, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w / 100, w / 100);
  rect(-49, -9, 98, 25, '#151127');
  for (let k of [-1, 1]) rect(k * 37 - 10, -6, 20, 25, '#080818');
  poly(color, -47, -12, -33, -37, 33, -37, 47, -12);

  rect(-38, -35, 76, 37, color);
  poly('#181538', -35, -15, -28, -33, 28, -33, 35, -15);
  for (let j = 0; j < 4; j++) rect(-28 - j, -31 + j * 4, 56 + j * 2, 1, '#7865c5');
  rect(-49, -16, 98, 22, color);
  rect(-44, -11, 88, 12, '#191738');
  rect(-41, -9, 28, 7, '#ff3675');
  rect(13, -9, 28, 7, '#ff3675');
  rect(-9, -5, 18, 7, '#fff3a7');
  rect(-48, -21, 96, 5, '#23152e');
  rect(-47, -23, 94, 3, '#ffc4fe');
  rect(-49, 4, 98, 3, '#0c0e29');
  rect(-39, 10, 78, 2, '#f353ff');
  for (let k of [-1, 1]) {
    rect(26 * k - 14, -7, 28, 2, '#ffdfc1');
    rect(26 * k - 14, -4, 28, 1, '#6b1c41');
    rect(42 * k - 2, -25, 4, 9, '#14122f');
    dot(k * 28, 11, 4, '#ad8ada');
    dot(k * 28, 11, 2, '#090a19');
  }
  ctx.restore();
}
function star(x, y, r) {
  let v = [];
  for (let i = 0; i < 10; i++) {
    let t = (i * T) / 10 - T / 4,
      k = i % 2 ? r * 0.48 : r;
    v.push(x + k * Math.cos(t), y + k * Math.sin(t));
  }
  poly('#ffdd50', ...v);
}
function cursorKey(index, k, cols, rows) {
  const dx = k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0,
    dy = k === 'ArrowDown' ? 1 : k === 'ArrowUp' ? -1 : 0;
  return (index + dx + dy * cols + cols * rows) % (cols * rows);
}
const games = [];
// Sky Hop
games[0] = () => {
  let x = 360,
    y = 300,
    v = 0,
    alt = 0,
    platforms = [],
    vx = 0,
    from = 360;
  let serial = 0,
    width = 100,
    phase = 0;
  // A 610 px/s bounce peaks 151 px above takeoff. At the highest tier,
  // even a 130 px rise leaves over 0.67 seconds to cross the gap.
  const gap = () => 114 + 4 * tier;

  function spawn(y) {
    let shift = (174 + int(31) + tier * 5) * (int(2) ? 1 : -1);
    if (from + shift < 106 || from + shift > 614) shift *= -1;
    from += shift;
    serial++;
    let moves = true;
    platforms.push({
      x: from,
      base: from,
      y,
      coin: true,
      phase: rnd() * T,
      moves,
      fragile: serial % Math.max(2, 5 - tier) === 0,
      spring: serial % 7 === 3 && serial % Math.max(2, 5 - tier) !== 0,
    });
  }
  function reset() {
    x = from = 360;
    y = 301;
    v = -610;
    platforms = [{ x, y: 324, base: x }];
    for (let h = 324 - gap(); h > -150; h -= gap()) spawn(h);
  }
  reset();
  return {
    tick(dt) {
      phase += dt * (3.9 + tempo * 0.6);
      width = 100 - tempo * 7;
      vx = direction() * 575;
      x = clamp(x + vx * dt, 18, 702);
      let prev = y;
      v += 1190 * dt;
      y += v * dt;
      for (let p of platforms) {
        if (p.moves) {
          p.x = p.base + Math.sin(phase + p.phase) * (43 + tempo * 2);
          p.right = Math.cos(phase + p.phase) > 0;
        }
        if (p.gone) continue;
        if (p.coin && Math.hypot(x - p.x, y - p.y + 35) < 37) {
          p.coin = false;
          succeed(30, p.x, p.y - 30);
        }
        if (v > 0 && Math.abs(x - p.x) < width / 2 + 10 && prev + 22 <= p.y && y + 22 >= p.y) {
          v = p.spring ? -900 : -610;
          if (p.spring) popup('Boing!', p.x, p.y - 40);
          y = p.y - 22;
          burst(x, p.y, '#abff74', 7);
          if (p.fragile) {
            p.gone = true;
            burst(p.x, p.y, '#ff8766');
          }
          beep(380);
        }
      }
      if (y < 153) {
        let d = 153 - y;
        alt += d;
        points += Math.floor(alt / 5);
        alt %= 5;
        y = 153;
        platforms.forEach((p) => (p.y += d));
        platforms = platforms.filter((p) => p.y < 430);
        if (platforms.at(-1).y > -10) spawn(platforms.at(-1).y - gap());
      }
      if (y > 450) {
        hit('Missed the island!', x, 352);
        reset();
      }
    },
    draw() {
      scene(0.14, (360 - x) * 0.043, 7 * Math.sin(time * 0.7));
      for (let p of platforms) {
        if (p.gone) continue;
        let l = p.x - width / 2;
        rect(l + 6, p.y + 6, width - 12, 22, '#48283a');
        rect(l + 14, p.y + 17, width - 28, 18, '#784336');
        for (let i = 0; i < width - 20; i += 15) rect(l + 10 + i, p.y + 13, 8, 10, '#b46236');
        rect(l - 2, p.y - 2, width + 4, 15, '#193449');
        rect(l, p.y, width, 11, p.fragile ? '#ff5643' : p.moves ? '#34b3ff' : '#43b745');
        rect(l, p.y, width, 5, p.fragile ? '#ffb562' : p.moves ? '#7dffff' : '#c6ff63');
        if (p.spring) {
          rect(p.x - 13, p.y - 10, 26, 8, '#ffd45c');
          rect(p.x - 9, p.y - 15, 18, 5, '#ff8c19');
        }
        if (p.moves) text((p.fragile ? '! ' : '') + (p.right ? '→' : '←'), p.x, p.y + 20, 19);
        if (p.coin) {
          ctx.save();
          ctx.translate(p.x, p.y - 35);
          ctx.scale(0.28 + 0.72 * Math.abs(Math.cos(time * 4 + p.phase)), 1);
          dot(0, 0, 15, '#ae5407');
          dot(0, -1, 13, '#ffca16');
          dot(0, -2, 10, '#ffed56');
          rect(-2, -8, 5, 13, '#ff9417');
          ctx.restore();
        }
      }
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(direction() * 0.16);
      ctx.translate(-x, -y);
      if (v < 0)
        for (let d of [-1, 1]) {
          rect(x + 13 * d - 4, y + 14, 8, 16 + Math.sin(time * 45) * 7, '#ff962e');
          rect(x + 13 * d - 2, y + 16, 4, 9, '#fef076');
        }
      sprite(
        [
          '..wwwww..',
          '.wwwwwww.',
          'wwbbbbbww',
          'wbbcbbc bw'.replace(' ', ''),
          'owbbbbbwo',
          'owwwwwwwo',
          '.wwcccww.',
          '.ww...ww.',
        ],
        { w: 'white', c: '#4bfdff', b: '#131846', o: '#ff8c19' },
        x,
        y,
        5,
      );
      ctx.restore();
    },
  };
};
// Gem Rush and Jelly Pairs
games[1] = () => board(false);
games[9] = () => board(true);
function board(memory) {
  const cols = memory ? [4, 4, 5, 6, 6][tier] : 8,
    rows = memory ? (tier === 0 ? 3 : 4) : 6,
    w = memory ? 94 : 64,
    N = cols * rows,
    L = (720 - cols * w) / 2,
    U = (400 - rows * w) / 2;
  let drops = Array(N).fill(0),
    flips = Array(N).fill(0),
    peek = memory ? 2.2 - 0.36 * tier : 0;
  let a,
    cursor = 0,
    up = [],
    wait = 0,
    focus = false;
  const colors = ['#fb488d', '#ffcf38', '#45deff', '#9a69ff', '#64ef94'];
  function refill() {
    a = Array.from({ length: N }, (_, i) => (memory ? i % (N / 2) : int(5)));
    if (memory)
      for (let i = N - 1; i > 0; i--) {
        let j = int(i + 1);
        [a[i], a[j]] = [a[j], a[i]];
      }
  }
  refill();
  const neighbors = (i) =>
    [
      i >= cols ? i - cols : -1,
      i + cols < N ? i + cols : -1,
      i % cols ? i - 1 : -1,
      i % cols < cols - 1 ? i + 1 : -1,
    ].filter((n) => n >= 0);
  const BOMB = 5,
    STAR = 6,
    hasMove = () => a.some((v, i) => v >= BOMB || neighbors(i).some((j) => v === a[j]));
  let run = 0;
  function press(x, y) {
    if (wait > 0 || peek > 0) return;
    if (x !== undefined) {
      const c = Math.floor((x - L) / w),
        r = Math.floor((y - U) / w);
      if (c < 0 || c >= cols || r < 0 || r >= rows) return;
      cursor = r * cols + c;
      focus = false;
    }
    if (memory) {
      if (a[cursor] < 0 || up.includes(cursor)) return;
      up.push(cursor);
      flips[cursor] = 0.16;
      beep();
      if (up.length === 2) {
        if (a[up[0]] === a[up[1]]) {
          run++;
          if (run > 1) score(25 * (run - 1));
          if (run % 3 === 0 && progress + 1 < goal) {
            peek = 0.6;
            popup('Hot streak: peek!', 360, 200);
          }
          succeed(50, L + ((cursor % cols) + 0.5) * w, U + (Math.floor(cursor / cols) + 0.5) * w);
          if (!mix && progress === goal) score(100);
          wait = 0.25;
        } else {
          run = 0;
          hit(
            'Wrong pair!',
            L + ((cursor % cols) + 0.5) * w,
            U + (Math.floor(cursor / cols) + 0.5) * w,
            true,
          );
          wait = 0.55;
        }
      }
      return;
    }
    let set = new Set([cursor]);
    const kind = a[cursor];
    if (kind === BOMB) {
      const cx = cursor % cols,
        cy = Math.floor(cursor / cols);
      for (let i = 0; i < N; i++)
        if (Math.abs((i % cols) - cx) <= 1 && Math.abs(Math.floor(i / cols) - cy) <= 1) set.add(i);
    } else if (kind === STAR) {
      const count = [0, 0, 0, 0, 0];
      a.forEach((v) => v < BOMB && count[v]++);
      const most = count.indexOf(Math.max(...count));
      a.forEach((v, i) => v === most && set.add(i));
    } else {
      set.forEach((i) =>
        neighbors(i).forEach((j) => {
          if (a[i] === a[j]) set.add(j);
        }),
      );
      if (set.size < 2) {
        beep(170);
        return;
      }
    }
    remaining--;
    let n = kind >= BOMB ? 20 * set.size : 5 * set.size ** 2;
    const made = kind >= BOMB ? 0 : set.size >= 7 ? STAR : set.size >= 5 ? BOMB : 0;
    const tapped = cursor;
    succeed(n, L + ((cursor % cols) + 0.5) * w, U + (Math.floor(cursor / cols) + 0.5) * w, '+' + n, n);
    if (remaining <= 0 && !cleared()) reason = 'Out of moves!';
    for (let i of set)
      burst(L + ((i % cols) + 0.5) * w, U + (Math.floor(i / cols) + 0.5) * w, colors[a[i]] || '#fff', 6);
    // A big group leaves a special gem where you tapped.
    if (made) {
      set.delete(tapped);
      a[tapped] = made;
    }
    for (let c = 0; c < cols; c++) {
      let v = [];
      for (let j = c; j < N; j += cols) if (!set.has(j)) v.push([a[j], j]);
      const missing = rows - v.length;
      for (let j = N - cols + c; j >= 0; j -= cols) {
        let [gem, old] = v.length ? v.pop() : [int(5), j - missing * cols];
        a[j] = gem;
        drops[j] = ((j - old) / cols) * w;
      }
    }
    wait = 0.16;
    if (!hasMove()) refill();
  }
  return {
    press,
    key(k) {
      cursor = cursorKey(cursor, k, cols, rows);
      focus = true;
    },
    tick(dt) {
      if (memory && !mix && peek > 0) levelStarted += dt;
      peek -= dt;
      for (let i = 0; i < N; i++) {
        drops[i] = Math.max(0, drops[i] - dt * 1750);
        flips[i] = Math.max(0, flips[i] - dt);
      }
      if (wait > 0 && (wait -= dt) <= 0 && memory) {
        if (a[up[0]] === a[up[1]]) up.forEach((i) => (a[i] = -1));
        up = [];
        if (a.every((n) => n === -1)) {
          score(100);
          refill();
        }
      }
    },
    draw() {
      scene(0.31);
      a.forEach((v, i) => {
        let x = L + ((i % cols) + 0.5) * w,
          y = U + (Math.floor(i / cols) + 0.5) * w;
        if (focus && cursor === i) rect(x - w / 2, y - w / 2, w, w, '#c4ff69');
        rect(x - w / 2 + 2, y - w / 2 + 2, w - 4, w - 4, memory && v >= 0 ? '#175882ed' : '#201839dc');
        if (memory) {
          if ((peek > 0 || up.includes(i)) && v >= 0) {
            ctx.save();
            ctx.translate(x, y);
            ctx.scale(Math.abs(Math.cos(flips[i] * 19.63)), 1);
            ctx.translate(-x, -y);
            text(['🐙', '🐚', '🐬', '🦀', '🐳', '🐠', '🐋', '🐡', '🐟', '🦑', '🦐', '🐢'][v], x, y, 45);
            ctx.restore();
          } else if (v >= 0) {
            y += Math.sin(time * 3 + i) * 3;
            dot(x, y - 4, 21, '#53e0dc');
            for (let t = -1; t <= 1; t++) rect(x + 12 * t - 3, y + 9, 7, 12, '#53e0dc');
            rect(x - 10, y - 5, 4, 7, '#092941');
            rect(x + 6, y - 5, 4, 7, '#092941');
          }
        } else {
          let c = colors[v];
          ctx.save();
          ctx.translate(x, y - drops[i]);
          ctx.rotate([0, 0.15, 0.4, 0.77, 0, 0, 0][v]);
          if (v === BOMB) {
            dot(0, 3, 21, '#11152a');
            rect(-3, -26, 6, 10, '#ffbd29');
            dot(0, -27, 5, '#ff6249');
            text('3x3', 0, 4, 15);
          } else if (v === STAR) {
            dot(0, 0, 25, '#ffffff');
            star(0, 0, 21);
          } else if (v === 4) dot(0, 0, 23, c);
          else if (v === 1) star(0, 0, 26);
          else poly(c, -24, -7, -13, -21, 13, -21, 24, -7, 0, 24);
          if (v < BOMB) {
            poly('#ffffff75', -15, -7, -8, -16, 6, -16, -2, -7);
            poly('#240e6250', 2, 17, 6, -4, 17, -4);
          }
          ctx.restore();
        }
      });
      if (peek > 0) rect(0, 393, Math.min(720, (720 * peek) / (2.2 - 0.36 * tier)), 7, '#baff55');
    },
  };
}
// Shadow Dash
games[2] = () => {
  let groundTravel = 0,
    y = 290,
    v = 0,
    jumps = 0,
    obstacles = [],
    delay = 0.28,
    serial = 0,
    scrolls = [];
  return {
    press() {
      if (jumps < 2) {
        v = -555;
        jumps++;
        burst(114, y, '#fee4a9', 8);
        beep(410);
      }
    },
    tick(dt) {
      v += 1460 * dt;
      y += v * dt;
      if (y >= 290) {
        y = 290;
        v = jumps = 0;
      }
      let speed = 368 + tempo * 58;
      groundTravel += speed * dt;
      if ((delay -= dt) <= 0) {
        serial++;
        const pair = tier >= 1 && serial % 3 === 0;
        const high = !pair && tier >= 2 && serial % 3 === 2;
        delay = (pair ? 1.78 : high ? 1.58 : 1.35) - tier * 0.064 + rnd() * 0.18;
        obstacles.push({ x: 760, h: high ? 130 + int(18) : 55 + int(28) });
        if (pair) obstacles.push({ x: 760 + speed * 0.48, h: 54 + int(19) });
        if (!pair && serial % 4 === 1) scrolls.push({ x: 760, y: 140 + int(50) });
      }
      for (let p of obstacles) {
        p.x -= speed * dt;
        if (!p.done && Math.abs(p.x - 124) < 35 && y > 293 - p.h) {
          p.done = true;
          hit('Gate clipped!', 124, y);
        }
        if (Math.abs(p.x - 124) < 35) p.margin = Math.min(p.margin ?? 999, 293 - p.h - y);
        if (!p.done && p.x < 84) {
          p.done = true;
          if (p.margin < 14) {
            score(20);
            popup('Close one! +20', 170, y - 60, '#ffd45c');
          }
          succeed(40, 120, y - 42);
        }
      }
      obstacles = obstacles.filter((p) => p.x > -50);
      for (const s of scrolls) {
        s.x -= speed * dt;
        if (!s.got && Math.abs(s.x - 118) < 30 && Math.abs(s.y - (y - 30)) < 40) {
          s.got = true;
          score(60);
          popup('Scroll +60', 160, s.y, '#85e5ff');
        }
      }
      scrolls = scrolls.filter((s) => !s.got && s.x > -30);
    },
    draw() {
      scene(0.2, -20 * Math.sin(time * 0.18));
      for (let i = 0; i < 24; i++) {
        let x = 740 - ((i * 139 + time * (120 + i * 3)) % 770),
          y = 30 + ((i * 83) % 238) + Math.sin(time * 3 + i) * 15;
        poly(i % 2 ? '#edfe8a' : '#5dde6c', x - 8, y - 2, x + 6, y - 5, x, y + 2);
      }
      rect(0, 290, 720, 110, '#112d35');
      rect(0, 290, 720, 9, '#80da6a');
      for (let i = 0; i < 35; i++)
        rect(728 - ((i * 59 + groundTravel) % 758), 300 + ((i * 11) % 88), 27, 5, '#235254');
      for (let p of obstacles) {
        rect(p.x - 19, 290 - p.h, 38, p.h, '#474258');
        rect(p.x - 24, 285 - p.h, 48, 11, '#99829f');
        rect(p.x - 8, 307 - p.h, 16, 15, '#ff6847');
        if (p.h > 100) text('↑↑', p.x, 265, 19, '#fff993');
      }
      for (const s of scrolls) {
        rect(s.x - 13, s.y - 9, 26, 18, '#fff3cd');
        rect(s.x - 17, s.y - 12, 6, 24, '#ff6847');
        rect(s.x + 11, s.y - 12, 6, 24, '#ff6847');
      }
      rect(92, y - 32, 36, 23, '#161526');
      let stride = jumps ? 9 : Math.sin(time * 27) * 12;
      rect(99 + stride, y - 10, 15, 10, '#171629');
      rect(120 - stride, y - 10, 14, 10, '#171629');
      dot(118, y - 45, 27, '#141526');
      poly('#fff', 117, y - 44, 138, y - 47, 136, y - 39, 122, y - 39);
      rect(89, y - 57, 55, 8, '#ff324d');
      poly('#ed2445', 97, y - 55, 44, y - 72 + Math.sin(time * 20) * 10, 55, y - 56, 95, y - 45);
    },
  };
};
// Canyon Loop
games[3] = () => {
  let y = 180,
    v = 0,
    walls = [],
    delay = 0.7,
    gap = 188,
    opening = 84 - 7 * tier,
    trail = [];
  return {
    press() {
      v = -285;
      beep(420);
    },
    tick(dt) {
      trail.unshift(y);
      if (trail.length > 23) trail.pop();
      v += 850 * dt;
      y += v * dt;
      if (y < 8 || y > 392) {
        hit('Out of bounds!', 155, y);
        y = 190;
        v = 0;
      }
      if ((delay -= dt) <= 0) {
        gap = clamp(gap + int(171) - 85, 102, 298);
        walls.push({ x: 770, gap, mid: gap, phase: rnd() * T, ring: int(3) === 0 ? gap + int(61) - 30 : 0 });
        delay = 1.32 - 0.09 * tempo;
      }
      walls.forEach((w) => {
        opening = 84 - 5.2 * tempo;
        w.x -= (248 + tempo * 39) * dt;
        w.gap = w.mid + Math.sin(time * 2.6 + w.phase) * Math.max(0, tempo - 0.7) * 5;
        if (!w.done && Math.abs(w.x - 155) < 46 && Math.abs(w.gap - y) > opening - 11) {
          hit('Clipped the arch!', 155, y);
          w.done = true;
        }
        if (w.ring && Math.abs(w.x - 155) < 14 && Math.abs(w.ring - y) < 24) {
          w.ring = 0;
          score(75);
          popup('Ring +75', 200, y, '#ffd45c');
          beep(880);
        }
        if (!w.done && w.x < 106) {
          w.done = true;
          succeed(50, 155, y);
        }
      });
      walls = walls.filter((w) => w.x > -50);
    },
    draw() {
      scene(0.1, 20 * Math.cos(time * 0.33));
      for (let i = 0; i < trail.length; i++) {
        let r = 9 - i * 0.32;
        dot(136 - i * 5, trail[i], r, '#fff7');
      }
      for (let w of walls) if (w.ring) mark(w.x, w.ring, 17, '#ffdd50', 5);
      for (let w of walls)
        for (let d of [-1, 1]) {
          let edge = w.gap + d * opening;
          rect(w.x - 26, edge, 52, d * 400, '#983e3a');
          rect(w.x - 19, edge, 14, d * 400, '#e4713f');
          rect(w.x - 32, edge, 64, d * 15, '#ffae48');
          rect(w.x - 30, edge, 60, d * 4, '#fff5ae');
          dot(w.x - 28, edge, 6 + Math.sin(time * 7) * 1.5, '#ff4942');
        }
      ctx.save();
      ctx.translate(155, y);
      ctx.rotate(clamp(v / 700, -0.45, 0.5));
      rect(-58, -3, 36, 5, '#fff8');
      rect(-29, -14, 10, 21, '#b41e39');
      dot(2, -8, 11, '#263459');
      rect(-26, -7, 53, 17, '#f02643');
      rect(-11, 4, 23, 10, '#ffb823');
      let prop = 6 + Math.abs(Math.cos(time * 28)) * 15;
      rect(26, -prop, 4, prop * 2, '#fff');
      ctx.restore();
    },
  };
};
// Rooftop Hoops
games[4] = () => {
  let pos = 0,
    base = 0.25 + rnd() * 0.5,
    goal = base,
    angle = 0,
    band = 0.105 - tier * 0.012,
    net = 0,
    flight = 0,
    success = false,
    streak = 0,
    ball = null;
  const G = 700,
    FLY = 1.3,
    R0 = 24;
  function bounceOff(px, py) {
    const dx = ball.x - px,
      dy = ball.y - py,
      d = Math.hypot(dx, dy);
    if (d >= R0 + 4 || d === 0) return;
    const nx = dx / d,
      ny = dy / d,
      dot = ball.vx * nx + ball.vy * ny;
    if (dot < 0) {
      ball.vx -= 1.6 * dot * nx;
      ball.vy -= 1.6 * dot * ny;
      ball.touched = true;
      beep(200, 0.05);
    }
    ball.x = px + nx * (R0 + 4);
    ball.y = py + ny * (R0 + 4);
  }
  return {
    press() {
      if (!ball) {
        // Timing sets the power. The ball then obeys gravity, the rim and the backboard.
        const error = clamp((pos - goal) / band, -8, 8);
        ball = {
          x: 123,
          y: 211,
          vx: (578 - 123 + error * 18) / FLY,
          vy: ((140 - 211 - 0.5 * G * FLY * FLY) / FLY) * (1 + error * 0.03),
          age: 0,
          made: false,
          touched: false,
        };
        flight = 1;
        beep(350);
      }
    },
    tick(dt) {
      net = Math.max(0, net - dt * 4);
      if (ball) {
        for (let k = 0; k < 4; k++) {
          const s = (dt / 4) * 1.35,
            oldY = ball.y;
          ball.vy += G * s;
          ball.x += ball.vx * s;
          ball.y += ball.vy * s;
          if (ball.x + R0 > 605 && ball.x < 617 && ball.y > 55 && ball.y < 150 && ball.vx > 0) {
            ball.x = 605 - R0;
            ball.vx *= -0.2;
            ball.touched = true;
          }
          bounceOff(531, 141);
          bounceOff(607, 141);
          if (!ball.made && oldY < 141 && ball.y >= 141 && ball.x > 535 && ball.x < 603) {
            ball.made = true;
            net = 1;
          }
        }
        ball.age += dt;
        if (ball.y > 330 || ball.x > 760 || ball.age > 3) {
          success = ball.made;
          if (success) succeed((ball.touched ? 50 : 70) + 10 * streak++, 562, 110, ball.touched ? 'Basket!' : 'Swish!');
          else {
            streak = 0;
            hit(pos < goal ? 'Left of green!' : 'Right of green!', 550, 123, true);
          }
          base = 0.2 + rnd() * 0.6;
          goal = base;
          ball = null;
          flight = 0;
        }
      } else {
        band = 0.105 - tempo * 0.011;
        angle += dt * (2.67 + 0.42 * tempo);
        pos = 0.5 + 0.5 * Math.sin(angle);
        goal = base + Math.max(0, tier - 1) * 0.034 * Math.sin(time * 3);
      }
    },
    draw() {
      scene(0.17);
      rect(80, 286, 560, 77, '#0c0e24ca');
      rect(605, 68, 12, 87, '#fdfbfc');
      rect(15, 16, 180, 46, '#151330cc');
      rect(620, 96, 10, 159, '#251e44');
      rect(605, 55, 10, 100, '#ebe0fb');
      for (let i = 0; i < 6; i++) rect(545 + i * 11 + net * 5, 143, 3, 40 + net * 27, '#fffd');
      rect(531, 137, 80, 8, '#f54f37');
      const x = ball ? ball.x : 123,
        y = ball ? ball.y : 211,
        t = ball ? ball.age : 0;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * 9);
      dot(0, 0, 24, '#692732');
      dot(0, 0, 21, '#ff7b2f');
      rect(-21, -2, 42, 4, '#682431');
      rect(-2, -21, 4, 42, '#682431');
      ctx.restore();
      text('STREAK  ' + streak, 106, 42, 20);
      rect(100, 315, 520, 22, '#100f2d');
      rect(100 + 520 * (goal - band), 315, 1040 * band, 22, '#baff55');
      rect(96 + pos * 520, 305, 8, 42, 'white');
    },
  };
};
// Slime Stack
games[5] = () => {
  let layers = [],
    chip = null,
    bounce = 0,
    x,
    w,
    dir,
    lock = 0;
  function reset() {
    x = 0;
    w = 206 - tier * 13;
    dir = 1;
    layers = [{ x: 360 - w / 2, w }];
  }
  reset();
  return {
    tick(dt) {
      lock -= dt;
      bounce = Math.max(0, bounce - dt * 4);
      if (chip) {
        chip.x += chip.dx * dt;
        chip.v += 920 * dt;
        chip.y += chip.v * dt;
      }
      x += dir * (300 + tempo * 65 + Math.max(0, tempo - 1) * 32 * Math.sin(time * 5)) * dt;
      if (x < 0 || x + w > 720) {
        dir *= -1;
        x = clamp(x, 0, 720 - w);
      }
    },
    press() {
      if (lock > 0) return;
      lock = 0.18;
      let prev = layers.at(-1),
        overlap = w - Math.abs(x - prev.x);
      if (overlap <= 0) {
        hit('Tower dropped!', x + w / 2, 330 - 30 * layers.length, true);
        // A miss knocks off three layers instead of the whole tower.
        if (hp > 0) progress = Math.max(0, progress - 3);
        layers.length = Math.max(1, layers.length - 3);
        w = Math.max(w, layers.at(-1).w);
        x = 0;
        dir = 1;
        return;
      }
      let left = Math.max(x, prev.x);
      const top = 330 - 30 * layers.length;
      bounce = 1;
      if (w - overlap < 17 - tier * 2) {
        w = Math.min(240, w + 10);
        left = clamp(prev.x - 5, 0, 720 - w);
        const golden = (progress + 1) % 5 === 0;
        succeed(golden ? 150 : 60, left + w / 2, top, golden ? 'Golden!' : 'Perfect!');
      } else {
        chip = {
          x: x < prev.x ? x : prev.x + prev.w,
          w: w - overlap,
          y: top,
          dx: x < prev.x ? -95 : 95,
          v: -100,
        };
        w = overlap;
        succeed(25, left + w / 2, top);
      }
      layers.push({ x: left, w });
      if (layers.length > 9) layers.shift();
      dir *= -1;
      x = dir > 0 ? 0 : 720 - w;
    },
    draw() {
      scene(0.13, 0, 6 * Math.sin(time * 0.32));
      if (chip) {
        ctx.save();
        ctx.translate(chip.x + chip.w / 2, chip.y);
        ctx.rotate(chip.v * 0.006);
        rect(-chip.w / 2, 0, chip.w, 25, '#a3e84b');
        ctx.restore();
      }
      rect(0, 361, 720, 39, '#377965');
      layers.forEach((p, i) => {
        rect(p.x, 330 - i * 30, p.w, 30, '#267d78');
        rect(p.x, 330 - i * 30, p.w, 24, i % 2 ? '#48e1a9' : '#81d96e');
        rect(p.x, 330 - i * 30, p.w, 5, '#d1fc98');
      });
      let y = 330 - 30 * layers.length;
      rect(x, y, w, 30, '#84bc31');
      rect(x, y, w, 22, '#c2ff56');
      ctx.save();
      ctx.translate(x + w / 2, y - 15);
      ctx.scale(1 + bounce * 0.23, 1 - bounce * 0.3);
      face(0, 0);
      poly('#ffbd29', -14, -18, -16, -32, -6, -24, 0, -34, 7, -24, 16, -32, 14, -18);
      ctx.restore();
    },
  };
};
// Alpine Rally
games[6] = () => {
  let x = 360,
    phase = rnd() * 6,
    dist = 0,
    next = 350,
    velocity = 0,
    gate = 92 - tier * 10,
    tracks = [],
    items = [],
    far = 456,
    off = false;
  const path = (s) => 360 + 151 * Math.sin(s / 162 + phase) + 55 * Math.sin(s / 87);
  x = path(0);
  return {
    tick(dt) {
      gate = 92 - tempo * 8.7;
      off = Math.abs(x - path(dist)) > 147;
      dist += (201 + tempo * 28) * (off ? 0.55 : 1) * dt;
      if (off) chain = 0;
      // Between gates: a coin, or a rock near the road edge.
      while (far < dist + 400) {
        const side = int(2) ? 1 : -1,
          rock = int(2) === 0;
        items.push({ s: far, x: path(far) + side * (rock ? 108 : 45), rock });
        far += 213;
      }
      for (const it of items)
        if (!it.done && dist >= it.s) {
          it.done = true;
          if (Math.abs(x - it.x) < (it.rock ? 40 : 34)) {
            if (it.rock) hit('Hit a rock!', x, 300);
            else {
              score(25);
              popup('+25', x, 290, '#ffd45c');
              beep(880);
            }
            it.hit = true;
          }
        }
      items = items.filter((it) => it.s > dist - 90);
      velocity += (direction() * 510 - velocity) * (0.32 - tier * 0.034);
      x = clamp(x + velocity * dt, 32, 688);
      tracks.unshift({ x, dist });
      if (tracks.length > 35) tracks.pop();
      if (dist >= next) {
        if (Math.abs(x - path(next)) < gate) succeed(50, x, 295);
        else hit('Outside the flags!', x, 320);
        next += 213;
      }
    },
    draw() {
      scene(0.05);
      for (let y = -8; y < 408; y += 4) {
        let c = path(dist + 325 - y);
        rect(c - 147, y, 294, 5, '#c68950');
        rect(c - 118, y, 236, 5, '#e9b66a');
        if (Math.floor((dist - y) / 27) % 2) for (let s of [-1, 1]) rect(c + 134 * s, y, 6, 5, 'white');
      }
      for (let p of tracks) for (let d of [-26, 26]) rect(p.x + d, 335 + dist - p.dist, 10, 6, '#79452787');
      for (const it of items) {
        const iy = 325 + dist - it.s;
        if (it.rock) {
          dot(it.x, iy, 19, '#4a4458');
          dot(it.x - 5, iy - 6, 9, '#817a94');
        } else if (!it.hit) {
          dot(it.x, iy, 11, '#ae5407');
          dot(it.x, iy, 8, '#ffe04a');
        }
      }
      for (let s = next - 213; s < dist + 400; s += 213)
        for (let d of [-1, 1]) {
          let cx = path(s) + gate * d,
            cy = 325 + dist - s;
          rect(cx - 3, cy - 42, 6, 44, '#283149');
          rect(cx - 3, cy - 45, d * 34, 23, '#ff3750');
          rect(cx - 3, cy - 30, d * 34, 6, 'white');
        }
      for (let i = 0; i < 12; i++) {
        let tx = i % 2 ? 32 : 682,
          ty = ((i * 67 + dist) % 460) - 40;
        poly('#205751', tx - 34, ty + 36, tx, ty - 35, tx + 34, ty + 36);
        poly('#f7f9ff', tx - 23, ty + 4, tx, ty - 35, tx + 23, ty + 4);
      }
      ctx.save();
      ctx.translate(x, 325);
      ctx.rotate(velocity / 1750);
      car(0, 0, 78, '#ffcf34');
      ctx.restore();
    },
  };
};
// Ramen Rush
games[7] = () => {
  const items = ['🥚', '🍄', '🌽', '🍤'];
  let order,
    step,
    bins = [0, 1, 2, 3],
    pressed = -1,
    tapTime = 0,
    patience = 0,
    allowed = 1;
  function ticket() {
    step = 0;
    order = Array.from({ length: 3 + Math.floor(tier / 2) + int(2) }, () => int(4));
    patience = allowed = 2.5 + order.length * (0.85 - tier * 0.07);
    if (tier > 1)
      for (let i = 3; i > 0; i--) {
        let j = int(i + 1);
        [bins[i], bins[j]] = [bins[j], bins[i]];
      }
  }
  ticket();
  function choose(i) {
    pressed = i;
    tapTime = 0.17;
    if (order[step] === bins[i]) {
      score(10);
      step++;
      if (step === order.length) {
        const tip = Math.round((40 * patience) / allowed);
        score(tip);
        popup('Tip +' + tip, 480, 95, '#ffd45c');
        succeed(50, 360, 95, 'Served!');
        ticket();
      }
    } else {
      step = 0;
      hit('Wrong topping!', 139 + i * 146, 261, true);
    }
  }
  return {
    tick(dt) {
      tapTime = Math.max(0, tapTime - dt);
      if ((patience -= dt) <= 0) {
        hit('Customer left!', 360, 95, true);
        ticket();
      }
    },
    key(k) {
      if (+k) choose(+k - 1);
    },
    press(x, y) {
      if (y > 246 && y < 370 && x > 68 && x < 652) choose(Math.floor((x - 68) / 146));
    },
    draw() {
      scene(0.22);
      text('🐱', 360, 60 + 6 * Math.sin(time * 5), 76);
      for (let j = 0; j < 5; j++)
        dot(294 + j * 36 + 8 * Math.sin(time * 4 + j), 93 - ((time * 68 + j * 23) % 108), 4 + j, '#fff5');
      rect(64, 100, 592, 109, '#fff3cd');
      rect(64, 214, (592 * Math.max(0, patience)) / allowed, 9, patience / allowed > 0.35 ? '#baff55' : '#ff5643');
      order.forEach((v, i) => {
        let x = 360 + (i - (order.length - 1) / 2) * 80;
        if (i === step) rect(x - 36, 116, 72, 76, '#ffc461');
        text(i < step ? '✓' : items[v], x, 153, 47, '#279c64');
      });
      bins.forEach((item, i) => {
        let v = items[item];
        rect(72 + i * 146, 250, 135, 119, pressed === i && tapTime > 0 ? '#b56031' : '#341f2d');
        text(v, 139 + i * 146, 295 - (pressed === i ? tapTime * 64 : 0), 55);
        text(i + 1, 139 + i * 146, 347, 20);
      });
    },
  };
};
// Orbit Flip
games[8] = () => {
  let angle = 0,
    ring = 0,
    next = 1,
    objects = [],
    radius = 109,
    lastRing = 0,
    made = 0,
    shield = 0;
  return {
    press() {
      ring = 1 - ring;
      beep(350);
    },
    tick(dt) {
      radius += (109 + 66 * ring - radius) * 0.5;
      angle += (1.98 + tempo * 0.27) * dt;
      while (next < angle + 5.95) {
        let starRing = rnd() < 0.65 ? 1 - lastRing : lastRing;
        lastRing = starRing;
        made++;
        objects.push({ a: next, r: starRing, gift: made % 12 === 0 });
        next += 1.31 - 0.08 * tier + rnd() * 0.59;
      }
      while (objects[0]?.a <= angle) {
        let x = 360 + radius * Math.cos(angle),
          y = 200 + radius * Math.sin(angle);
        const o = objects.shift();
        if (o.r === ring) {
          if (o.gift) {
            shield = 1;
            popup('Shield!', x, y - 25, '#85e5ff');
          }
          succeed(35, x, y);
        } else if (shield) {
          shield = 0;
          popup('Shield used', x, y, '#85e5ff');
        } else hit('Asteroid!', x, y, true);
      }
    },
    draw() {
      scene(0.23);
      ctx.save();
      ctx.translate(360, 200);
      ctx.rotate(time * 0.32);
      ctx.translate(-360, -200);
      dot(360, 200, 62, '#6540c8');
      dot(347, 185, 45, '#9969ff');
      dot(336, 167, 11, '#b897ff');
      ctx.strokeStyle = '#c9b8f8';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(360, 200, 85, 22, 0.35, 0, Math.PI);
      ctx.stroke();
      ctx.restore();
      for (let i = 0; i < 2; i++) {
        let r = 109 + 66 * i;
        ctx.beginPath();
        ctx.arc(360, 200, r, 0, T);
        ctx.strokeStyle = '#a794e9';
        ctx.lineWidth = 2;
        ctx.stroke();
        for (let o of objects) {
          let x = 360 + r * Math.cos(o.a),
            y = 200 + r * Math.sin(o.a);
          if (o.r === i) {
            if (o === objects[0]) mark(x, y, 22 + 2 * Math.sin(time * 12), '#baff55');
            if (o.gift) mark(x, y, 27, '#85e5ff', 4);
            star(x, y, 17);
          } else {
            dot(x, y, 17, '#ba6577');
            dot(x - 4, y - 3, 10, '#713652');
            dot(x + 8, y + 7, 4, '#79344f');
          }
        }
      }
      ctx.translate(360, 200);
      ctx.rotate(angle);
      ctx.translate(radius, 0);
      poly('#ff813e', -6, -14, 0, -32 + 6 * Math.sin(time * 52), 6, -14);
      rect(-12, -14, 24, 8, '#ff3545');
      poly('white', -9, -12, 9, -12, 6, 8, 0, 18, -6, 8);
      dot(0, 0, 5, '#549bff');
      if (shield) mark(0, 0, 28, '#85e5ff', 3);
    },
  };
};
// Goal Glow
games[10] = () => {
  let x = 360,
    y = 131,
    ball = 0,
    streak = 0,
    phase = rnd() * T,
    keeper = 360,
    status = '',
    spot = 0,
    axis = 0,
    locked = false,
    dive = 0,
    from = 360,
    rest = 0;
  let size = 62 - tier * 6,
    keeperPhase = phase;
  function aim() {
    spot = spot && spot < 360 ? 450 + int(105) : 170 + int(102);
    axis = 117 + int(62);
  }
  aim();
  const tx = () => spot + Math.max(0, tier - 1) * 12 * Math.sin(time * 3.4);
  const ty = () => axis + Math.max(0, tier - 1) * 6 * Math.sin(time * 4);
  function kick(a, b) {
    if (ball > 0) return;
    if (a != null) {
      if (a < 88 || a > 632 || b < 55 || b > 244) return;
      x = a;
      y = b;
    }
    locked = Math.hypot(x - tx(), y - ty()) <= size;
    ball = 1;
    status = '';
    // The keeper reads the shot late and can only dive so far.
    dive = clamp(x - keeper, -36 - tier * 6, 36 + tier * 6);
    from = keeper;
    beep(240);
  }
  return {
    press: kick,
    key(k) {
      if (ball > 0) return;
      if (k === 'ArrowLeft' || k === 'ArrowRight') x = clamp(x + direction() * 58, 95, 625);
      if (k === 'ArrowUp' || k === 'ArrowDown') y = clamp(y + (k === 'ArrowUp' ? -40 : 40), 64, 232);
    },
    tick(dt) {
      size = 62 - tempo * 5;
      if (ball > 0) keeper = from + dive * clamp((1 - ball - 0.3) / 0.7, 0, 1);
      else if (rest > 0) rest -= dt;
      else {
        keeperPhase += dt * (2 + tempo * 0.34);
        keeper = 360 + 212 * Math.sin(keeperPhase);
      }
      if (ball > 0 && (ball -= dt * 2.6) <= 0) {
        // Only the drawn body and arms can stop the ball.
        const dx = Math.abs(x - keeper),
          saved = (dx < 108 && y > 104 && y < 168) || (dx < 42 && y > 70);
        if (!locked || saved) {
          status = locked ? 'Saved!' : 'Off target!';
          streak = 0;
          hit(status, x, y, true);
        } else {
          status = 'Goal!';
          succeed(50 + 10 * streak++, x, y);
          aim();
        }
        ball = 0;
        rest = 0.45;
      }
    },
    draw() {
      scene(0.26);
      rect(244, 0, 232, 45, '#121425aa');
      rect(83, 50, 554, 194, '#18243eab');
      for (let i = 0; i < 23; i++) rect(85 + 25 * i, 50, 2, 194, '#fff4');
      for (let i = 0; i < 8; i++) rect(85, 60 + i * 25, 548, 2, '#fff4');
      rect(80, 46, 560, 9, 'white');
      rect(80, 46, 9, 204, 'white');
      rect(631, 46, 9, 204, 'white');
      if (!ball) {
        dot(tx(), ty(), size, '#baff5544');
        mark(tx(), ty(), size, '#bbff55', 5);
        mark(tx(), ty(), size * 0.5, '#ffffffc9');
        dot(tx(), ty(), 5, '#ecff93');
      }
      rect(keeper - 26, 108, 52, 112, '#ff951c');
      rect(keeper - 91, 125, 182, 20, '#ffd81c');
      face(keeper, 96, '#f6b695');
      for (let d of [-1, 1]) {
        rect(keeper + d * 90 - 12, 119, 24, 33, 'white');
        rect(keeper + d * 16 - 8, 212, 16, 31, '#141c37');
      }
      let t = ball > 0 ? 1 - ball : 0;
      if (!ball) {
        ctx.strokeStyle = '#ecff93';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(x, y, 15, 0, T);
        ctx.stroke();
      }
      ctx.save();
      ctx.translate(360 + (x - 360) * t, 335 + (y - 335) * t - 36 * Math.sin(t * Math.PI));
      ctx.rotate(t * 7);
      text('⚽', 0, 0, 65 - t * 35);
      ctx.restore();
      text(status, 360, 24, 23);
      text('Streak ' + streak, 85, 360, 20);
    },
  };
};
// Each wave reserves a clear exit. Merges only occur before the collision zone.
games[11] = () => {
  let lane = 1,
    carX = 1,
    traffic = [],
    delay = 0.35,
    scroll = 0,
    serial = 0,
    previous = 1,
    shield = 0;
  function change(d) {
    let next = clamp(lane + d, 0, 2);
    if (next !== lane) {
      lane = next;
      beep(275, 0.06);
    }
  }
  function projection(l, z) {
    let k = 0.16 + 0.84 * z;
    return [360 + (l - 1) * 182 * k, 165 + z * 171];
  }
  function spawn() {
    let safe = (previous + 1 + int(2)) % 3;
    if (tier >= 3 && Math.abs(safe - previous) > 1 && serial % 3 !== 0) safe = 1;
    const blocked = [0, 1, 2].filter((i) => i !== safe);
    if (tier <= 1 && serial % (tier === 0 ? 2 : 4) === 1) blocked.splice(int(2), 1);
    const merge = tier >= 2 && serial % (tier === 2 ? 4 : 3) === 1;
    const cars = blocked.map((end, i) => ({
      end,
      from: merge && Math.abs(end - safe) === 1 && (!i || Math.abs(blocked[0] - safe) !== 1) ? safe : end,
      color: ['#11d7ed', '#ffac29', '#ff5577', '#7bf595'][int(4)],
    }));
    const pickup = serial % 9 === 5 ? 'shield' : serial % 3 === 2 ? 'coin' : '';
    traffic.push({ cars, z: 0, safe, done: false, pickup });
    serial++;
    previous = safe;
  }
  function drift(p, w) {
    let f = clamp((w.z - 0.23) / 0.36, 0, 1);
    return p.from + (p.end - p.from) * f * f * (3 - 2 * f);
  }
  return {
    key(k) {
      if (k === 'ArrowLeft' || k === 'ArrowRight') change(k === 'ArrowLeft' ? -1 : 1);
    },
    press(x) {
      if (x != null) change(x < 360 ? -1 : 1);
    },
    tick(dt) {
      carX += (lane - carX) * 0.3;
      let speed = 0.79 + 0.1 * tempo;
      scroll += speed * dt;
      if ((delay -= dt) <= 0) {
        spawn();
        delay = 1.045 - tempo * 0.08 + Math.sin(serial * 3.7) * 0.068;
      }
      for (let w of traffic) {
        w.z += dt * speed;
        if (!w.done && w.z > 0.895 && w.z < 1.11 && w.cars.some((c) => Math.abs(carX - c.end) < 0.58)) {
          w.done = true;
          if (shield) {
            shield = 0;
            popup('Shield used', projection(carX, 1)[0], 290, '#85e5ff');
          } else hit('Side swipe!', projection(carX, 1)[0], 316, true);
        }
        if (w.pickup && w.z > 0.93 && w.z < 1.1 && Math.abs(carX - w.safe) < 0.4) {
          if (w.pickup === 'shield') shield = 1;
          else score(30);
          popup(w.pickup === 'shield' ? 'Shield!' : '+30', projection(carX, 1)[0], 270, '#ffd45c');
          beep(880);
          w.pickup = '';
        }
        if (!w.done && w.z >= 1.11) {
          w.done = true;
          succeed(w.cars.length * 40, projection(carX, 1)[0], 288);
        }
      }
      traffic = traffic.filter((w) => w.z < 1.64);
    },
    draw() {
      scene(0.02, (1 - carX) * 9);
      const road = ctx.createLinearGradient(0, 165, 0, 400);
      road.addColorStop(0, '#b13bad');
      road.addColorStop(0.25, '#42226d');
      road.addColorStop(1, '#191031');
      poly(road, 311, 165, 409, 165, 740, 400, -20, 400);
      for (let side of [-1, 1]) {
        poly(
          '#ff39c8',
          360 + side * 48,
          165,
          360 + side * 52,
          165,
          360 + side * 399,
          400,
          360 + side * 377,
          400,
        );
        for (let i = 0; i < 11; i++) {
          let z = ((scroll * 0.77 + i / 11) % 1) ** 1.7 * 1.43;
          let [x, y] = projection(1 + side * 0.5, z);
          poly(
            '#e9caff',
            x,
            y,
            x + 4 * z,
            y,
            x + 4 * z + side * z * 10,
            y + z * 19,
            x + side * z * 10,
            y + z * 19,
          );
          let bx = 360 + side * (49 + z * 241);
          rect(bx - 2 * z, y - 39 * z, 6 * z, 39 * z, '#130e38');
          rect(bx - 2 * z, y - 39 * z, 5 * z, 21 * z, '#71fffb');
        }
      }
      for (let w of [...traffic].reverse()) {
        const [gx, gy] = projection(w.safe, w.z);
        const size = 17 + w.z * 34;
        if (w.pickup) {
          dot(gx, gy - 14 * w.z, 4 + 12 * w.z, w.pickup === 'shield' ? '#85e5ff' : '#ffdd50');
        }
        // From level 3 the safe-lane arrows fade out as the wave gets close.
        if (!w.done && (tier < 2 || w.z < 0.45)) {
          ctx.save();
          ctx.strokeStyle = '#72ffff';
          ctx.lineWidth = 2 + w.z * 3;
          ctx.shadowColor = '#36f7ff';
          ctx.shadowBlur = 11;
          for (let d of [0, 8]) {
            ctx.beginPath();
            ctx.moveTo(gx - size * 0.55, gy + d + 7);
            ctx.lineTo(gx, gy + d);
            ctx.lineTo(gx + size * 0.55, gy + d + 7);
            ctx.stroke();
          }
          ctx.restore();
        }
        for (let p of w.cars) {
          const [x, y] = projection(drift(p, w), w.z);
          car(x, y, 20 + w.z * 90, p.color);
          if (p.from !== p.end && w.z < 0.62) {
            const left = p.end < p.from;
            rect(x - 23, y - 59, 46, 32, '#26153be0');
            text(left ? '←' : '→', x, y - 45, 31, '#ffd45c');
          }
        }
      }
      let [x, y] = projection(carX, 1),
        lean = lane - carX;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(lean * 0.15);
      for (let d of [-1, 1]) {
        const glow = ctx.createLinearGradient(0, 10, 0, 64);
        glow.addColorStop(0, '#ff2aafdd');
        glow.addColorStop(1, '#6d00fa00');
        poly(glow, d * 56, 8, d * 21, 8, d * 26 - lean * 86, 70, d * 86 - lean * 86, 70);
      }
      if (shield) mark(0, -10, 82, '#85e5ff', 4);
      if (hurt <= 0 || Math.floor(time * 14) % 2 === 0) car(0, Math.sin(time * 30) * 1.2, 136, '#935bff');
      ctx.restore();
    },
  };
};
if (params.has('play')) start();
if (runner) {
  $('#go').onclick = () => {
    start();
    resume();
  };
  canvas.addEventListener('pointerdown', () => {
    if (mode === 'waiting') resume();
  });
}
window.addEventListener('pageshow', (e) => {
  if (e.persisted && mode === 'playing') pauseGame();
});

// Draw a downloadable scorecard entirely on the player's device.
async function saveCard() {
  await document.fonts.load('100px Russo').catch(() => {});
  const card = document.createElement('canvas'),
    c = card.getContext('2d');
  card.width = 1200;
  card.height = 630;
  const images = await Promise.all(
    ids.map(async (id) => {
      let im = new Image();
      im.src = catalog[id].pic;
      await im.decode();
      return im;
    }),
  );
  c.fillStyle = '#141323';
  c.fillRect(0, 0, 1200, 630);
  images.forEach((im, i) => {
    const width = 1200 / ids.length,
      ratio = Math.max(width / im.width, 630 / im.height);
    c.save();
    c.beginPath();
    c.rect(i * width, 0, width, 630);
    c.clip();
    c.drawImage(
      im,
      i * width + (width - im.width * ratio) / 2,
      (630 - im.height * ratio) / 2,
      im.width * ratio,
      im.height * ratio,
    );
    c.restore();
  });
  const gradient = c.createLinearGradient(0, 0, 0, 630);
  gradient.addColorStop(0, '#08092488');
  gradient.addColorStop(0.47, '#10102498');
  gradient.addColorStop(1, '#09091c');
  c.fillStyle = gradient;
  c.fillRect(0, 0, 1200, 630);
  c.drawImage($('.brand img'), 52, 39, 66, 66);
  c.fillStyle = 'white';
  c.font = '44px Russo, DM, sans-serif';
  c.fillText('Playing', 131, 88);
  c.fillStyle = '#baff55';
  c.fillText('Monkey', 131 + c.measureText('Playing').width, 88);
  c.font = '800 34px DM';
  c.fillStyle = '#baff55';
  c.fillText(
    (mix
      ? custom
        ? 'Custom Run'
        : 'Daily Run'
      : game.name + (climb ? ' Climb' : '') + ' · Level ' + runLevel()
    ).toUpperCase(),
    56,
    333,
  );
  c.font = '100px Russo, DM, sans-serif';
  c.fillStyle = '#fff';
  c.fillText(total + (runner ? ' METERS' : ' POINTS'), 52, 446, 1100);
  c.font = '700 32px DM';
  c.fillText(mix ? ids.map((i) => catalog[i].name).join('  •  ') : game.desc, 58, 506, 1090);
  c.font = '800 26px DM';
  c.fillStyle = '#baff55';
  c.fillText('Can you beat my score?', 58, 585);
  const href = $('link[rel=canonical]')?.href;
  if (href) {
    c.textAlign = 'right';
    c.fillText(new URL(href).host, 1144, 585, 560);
  }
  const link = document.createElement('a');
  link.href = card.toDataURL('image/png');
  link.download = 'PlayingMonkey-' + total + '.png';
  link.click();
}
