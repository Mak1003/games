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
let frameId, steeringPointer = null;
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
  steeringPointer = null;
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
  steeringPointer = null;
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
  playScreen.exit();
  if (!mix) {
    let count = attempts;
    selectLevel(startTier, true);
    attempts = count;
  }
  stage.hidden = true;
  (mix || $('#solo')).hidden = false;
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
// Scale only the backing store. Input and collisions stay in 720 × 400 units.
if (window.ResizeObserver) {
  new ResizeObserver(([entry]) => art.resize(entry.contentRect.width)).observe(canvas);
}
function render() {
  art.begin();
  ctx.save();
  if (!reduced && flash > 0) {
    ctx.translate(360, 200);
    ctx.scale(1 + flash * 0.094, 1 + flash * 0.094);
    ctx.translate(-360 + 19 * flash * Math.sin(time * 128), -200 + 10 * flash * Math.cos(time * 100));
  }
  logic.draw();
  ctx.restore();
  art.effectsLayer();
  missionHud();
  const scoreLabel =
    points +
    total +
    (runner ? ' m' : ' pts') +
    (lifeMode ? '   ' + '♥'.repeat(Math.max(0, hp)) : mix && game.i === 9 ? ' · ' + hp + ' misses' : '');
  setHud('#points', scoreLabel);
  let seconds = Math.min(mix ? 20 : encodedLimit, Math.floor(time + 1e-7));
  while (track.length < round * 20 + seconds) track.push(total + points);
  let pace = $('#pace');
  pace.hidden = !rival;
  if (rival) {
    const sampleIndex = round * 20 + seconds - 1;
    const ourScore = sampleIndex < 0 ? 0 : track[sampleIndex];
    let delta = ourScore - (rival[Math.min(rival.length - 1, sampleIndex)] || 0);
    setHud('#pace', 'Pace ' + (delta >= 0 ? '+' : '') + delta);
    pace.style.color = delta < 0 ? '#ff93ae' : '#85e5ff';
  }
  const remainingLabel = mix
    ? round + 1 + '/3 · ' + Math.max(0, Math.ceil(20 - time)) + 's'
    : runner
      ? 'HI ' + Math.max(points, stageRecord.longest || 0)
      : timedStage()
        ? Math.max(0, Math.ceil(stageDuration() - time + levelStarted)) + 's'
        : Math.floor(time) + 's';
  setHud('#remain', remainingLabel);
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
  // High-refresh screens may present multiple frames per simulation tick.
  if (bank < 1 / 60) {
    frameId = requestAnimationFrame(loop);
    return;
  }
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
$('#go').disabled = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseGame();
});
window.addEventListener('blur', pauseGame);
canvas.onpointerdown = (e) => {
  if (mode !== 'playing' || hp <= 0 || cleared() || reason) return;
  e.preventDefault();
  canvas.focus({ preventScroll: true });
  if (steeringPointer !== null) return;
  steeringPointer = e.pointerId;
  canvas.setPointerCapture(e.pointerId);
  let r = canvas.getBoundingClientRect(),
    x = ((e.clientX - r.left) * 720) / r.width,
    y = ((e.clientY - r.top) * 400) / r.height;
  held = x < 360 ? -1 : 1;
  if (runner) logic.touchJump(true);
  else logic.press?.(x, y);
};
canvas.onpointermove = (e) => {
  if (mode !== 'playing' || e.pointerId !== steeringPointer || runner || ![0,6].includes(game.i)) return;
  const r = canvas.getBoundingClientRect();
  held = e.clientX < r.left + r.width / 2 ? -1 : 1;
};
canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = (e) => {
  if (e.pointerId !== steeringPointer) return;
  steeringPointer = null;
  held = 0;
  logic?.touchJump?.(false);
};
if (runner) {
  for (let btn of all('#runButtons button')) {
    const jump = btn.id === 'jump';
    let finger = null;
    btn.onpointerdown = (e) => {
      e.preventDefault();
      if (mode === 'waiting') resume();
      if (mode !== 'playing') return;
      if (finger !== null) return;
      finger = e.pointerId;
      btn.setPointerCapture(finger);
      if (jump) logic.touchJump(true);
      else logic.duck();
    };
    btn.onpointerup = btn.onpointercancel = btn.onlostpointercapture = (e) => {
      if (finger !== e.pointerId) return;
      finger = null;
      if (jump) logic.touchJump(false);
      else logic.releaseDuck();
    };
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
    rise = 0,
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
        rise += d;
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
      art.climbScene(x, y, v, platforms, width, direction(), rise);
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
  const landings = Array(N).fill(-1);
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
      const hiding = peek > 0 && peek <= dt;
      peek -= dt;
      for (let i = 0; i < N; i++) {
        if (drops[i] > 0 && drops[i] <= dt * 1750) landings[i] = time;
        drops[i] = Math.max(0, drops[i] - dt * 1750);
        // A negative flip opens the back from its edge without extending the peek.
        if (hiding && !up.includes(i)) flips[i] = -0.08;
        else if (flips[i] < 0) flips[i] = Math.min(0, flips[i] + dt);
        else flips[i] = Math.max(0, flips[i] - dt);
      }
      if (wait > 0 && (wait -= dt) <= 0 && memory) {
        if (a[up[0]] === a[up[1]]) up.forEach((i) => (a[i] = -1));
        else up.forEach((i) => (flips[i] = -0.08));
        up = [];
        if (a.every((n) => n === -1)) {
          score(100);
          refill();
        }
      }
    },
    draw() {
      art.boardScene(memory, a, cols, rows, L, U, w, drops, flips, up, peek, focus, cursor, landings);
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
            popup('Close one! +20', 175, y - 97, '#ffd45c');
          }
          succeed(40, 124, y - 66);
        }
      }
      obstacles = obstacles.filter((p) => p.x > -50);
      for (const s of scrolls) {
        s.x -= speed * dt;
        if (!s.got && Math.abs(s.x - 118) < 30 && Math.abs(s.y - (y - 30)) < 40) {
          s.got = true;
          score(60);
          popup('Scroll +60', 338, s.y - 33, '#85e5ff');
        }
      }
      scrolls = scrolls.filter((s) => !s.got && s.x > -30);
    },
    draw() {
      art.shadow(y, v, jumps, groundTravel, obstacles, scrolls);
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
      art.canyon(y, v, walls, opening, trail);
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
    success = false,
    streak = 0,
    ball = null;
  const flightPath = [];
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
        flightPath.length = 0;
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
            burst(ball.x, 141, '#ffbc49', 9);
          }
        }
        if (!reduced) {
          flightPath.push({ x: ball.x, y: ball.y });
          if (flightPath.length > 12) flightPath.shift();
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
        }
      } else {
        band = 0.105 - tempo * 0.011;
        angle += dt * (2.67 + 0.42 * tempo);
        pos = 0.5 + 0.5 * Math.sin(angle);
        goal = base + Math.max(0, tier - 1) * 0.034 * Math.sin(time * 3);
      }
    },
    draw() {
      art.hoops(ball, net, pos, goal, band, streak, flightPath);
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
      const perfect = w - overlap < 17 - tier * 2;
      if (perfect) {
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
      const hue = progress % 5 === 0 && perfect ? 3 : progress % 3;
      layers.push({ x: left, w, hue });
      if (layers.length > 9) layers.shift();
      dir *= -1;
      x = dir > 0 ? 0 : 720 - w;
    },
    draw() {
      art.slime(x, w, layers, chip, bounce, dir);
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
      art.alpine(x, velocity, dist, path, tracks, items, next, gate, off);
    },
  };
};
// Ramen Rush
games[7] = () => {
  let tosses = [];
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
      if (!reduced) {
        const to = 360 + (step - (order.length - 1) / 2) * 80;
        tosses.push({ x: 139 + i * 146, to, item: bins[i], start: time });
      }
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
      if (tosses.length) tosses = tosses.filter((t) => time - t.start < 0.2);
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
      art.ramen(order, step, bins, pressed, tapTime, Math.max(0, patience) / allowed, tosses);
    },
  };
};
// Orbit Flip
games[8] = () => {
  const wake = [];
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
      if (!reduced) {
        wake.push({ x: 360 + radius * Math.cos(angle), y: 200 + radius * Math.sin(angle) });
        if (wake.length > 16) wake.shift();
      }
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
      art.orbit(angle, radius, objects, shield, wake);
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
    impact,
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
        impact = { x, y };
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
      art.goalScene(x, y, ball, keeper, dive, status, rest, tx(), ty(), size, streak, impact);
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
      art.racing(scroll, lane, carX, traffic, shield, projection, drift);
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
