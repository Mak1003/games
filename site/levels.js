'use strict';
// Each row describes a different skill. Targets count actions, not time spent in a level.
const missions = [
  ['coins', [8, 13, 17, 20, 23], 'Collect', 'Yellow springs launch you higher. Red ledges crumble.'],
  ['points', [1150, 1400, 1700, 2050, 2450], 'Score', 'Match 5 for a bomb, 7 for a colour star. Tap them to blast.'],
  ['gates', [8, 12, 16, 21, 26], 'Jump', 'Grab scrolls in the air. Skim a gate for a bonus.'],
  ['arches', [6, 9, 12, 16, 20], 'Pass', 'Fly through gold rings for bonus points.'],
  ['baskets', [5, 7, 9, 11, 13], 'Sink', 'Release in the green. Just outside it can rattle the rim.'],
  ['layers', [8, 11, 14, 17, 20], 'Stack', 'A miss knocks off 3 layers. Aim for perfect drops on layers 5, 10, 15 and 20.'],
  ['gates', [8, 12, 16, 20, 25], 'Pass', 'Take coins, dodge rocks, and stay on the road.'],
  ['orders', [5, 7, 9, 11, 13], 'Serve', 'Serve before the bar empties. Faster orders tip more.'],
  ['stars', [12, 17, 23, 30, 38], 'Catch', 'Blue-ringed stars give you a shield.'],
  ['pairs', [6, 8, 10, 12, 12], 'Match', 'Study the reveal. Each mismatch uses one chance.'],
  ['targets', [5, 7, 9, 11, 14], 'Hit', 'Aim in the target, away from the keeper. He dives!'],
  ['waves', [10, 15, 20, 26, 32], 'Dodge', 'Grab coins and shields in the safe lane.'],
];
const difficulties = ['Ignition', 'Overdrive', 'Chaos', 'Brutal', 'Rage Mode'];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sceneCache = {};
let startTier = 0,
  lap = 0,
  levelStarted = 0,
  lastScore = 0,
  announcement = 0,
  tempo = 0,
  tier = 0,
  progress = 0,
  goal = 0,
  limit = 0,
  attempts = 0,
  reason = '',
  remaining = 0,
  particles = [],
  feedback = [],
  flash = 0,
  stageRecord;
state.levels ??= {};
function recordFor(id) {
  return (state.levels[id] ??= { cleared: 0, bests: [] });
}
function courseSeed(id, level) {
  return (0x389bc127 + 7919 * id + 25757 * level + (id === 1 ? [24, 36, 2, 8, 16][level] : 0)) >>> 0;
}
function selectLevel(level, keepSeed = false) {
  startTier = tier = level;
  if (!keepSeed) {
    shared = false;
    seed = seedValue();
    target = null;
    rival = null;
    history.replaceState(null, '', location.pathname + (climb ? '?mode=climb' : ''));
  }
  attempts = 0;
  const area = $('#levels'),
    best = runner ? null : stageRecord.bests[tier];
  area.innerHTML = difficulties
    .map((name, i) => {
      const cleared = i < stageRecord.cleared,
        locked = i > stageRecord.cleared && i !== tier;
      return `<button type="button" class="level" data-level="${i + 1}" ${locked ? 'disabled' : ''} aria-pressed="${i === tier}" aria-label="Level ${i + 1}, ${name}${cleared ? ', cleared' : locked ? ', locked' : ''}"><span>${cleared ? '✓ ' : ''}0${i + 1}</span><small>${locked ? 'Locked' : name}</small></button>`;
    })
    .join('');
  all('.level').forEach(
    (el, i) =>
      (el.onclick = () => {
        if (i !== tier) selectLevel(i);
      }),
  );
  $('#target').textContent =
    target !== null
      ? 'Beat ' + target + ' points' + (rival ? ' · Live pace on' : '')
      : best != null
        ? 'Level best · ' + best + ' pts'
        : '';
  $('#go').innerHTML = ico('play', 18) + ' Play level ' + (tier + 1);
  $('#mission').textContent = runner
    ? 'Endless · One life · Best ' + (stageRecord.longest || 0) + ' m'
    : objective(ids[0]) + ' · ' + difficulties[tier];
}
function objective(id) {
  if (runner) return 'Run as far as possible';
  const [unit, goals, verb] = missions[id];
  return verb + ' ' + goals[tier] + ' ' + unit;
}
function setBounds() {
  goal = runner ? 300 : missions[game.i][1][tier];
  limit = runner ? 1 : game.i === 9 ? [9, 10, 11, 12, 10][tier] : game.i === 7 ? [3, 3, 3, 2, 2][tier] : [3, 3, 2, 2, 1][tier];
  hp = limit;
  remaining = mix ? Infinity : [19, 20, 21, 22, 23][tier];
}
function resetMission() {
  tier = mix ? round + 1 : startTier;
  lap = levelStarted = lastScore = announcement = 0;
  tempo = tier;
  setBounds();
  progress = flash = 0;
  chain = 0;
  reason = '';
  particles = [];
  feedback = [];
  if (!sceneCache[game.i]) {
    let img = new Image();
    img.onload = () => {
      if (mode === 'waiting' && sceneCache[game.i] === img) render();
    };
    img.src = '/assets/scene-' + game.i + '.webp';
    sceneCache[game.i] = img;
  }
  $('#objective').hidden = !!mix;
}
function describe() {
  let id = game.i,
    rule = missions[id][3];
  if (id === 0)
    rule = runner
      ? 'Jump over crystals and gaps. Hold down to slide beneath drones.'
      : 'Aim ahead of the moving ledges. Each red ledge breaks on contact.';
  if (id === 1)
    rule = mix ? 'Clear large clusters for a higher score.' : remaining + ' moves. Bigger groups score more.';
  if (id === 2 && tier === 0) rule = 'Jump just before the gate reaches you.';
  return rule;
}
function cleared() {
  return !mix && progress >= goal && hp > 0;
}
function runLevel() {
  return tier + 1 + lap;
}
function timedStage() {
  return !runner && [0, 1, 4, 5, 7, 9, 10].includes(game.i);
}
function stageDuration() {
  return Math.max(28, 45 - tier * 2 - Math.min(lap, 9));
}
function outOfTime() {
  return mix ? time >= 20 : timedStage() && time - levelStarted >= stageDuration();
}
function missionHud() {
  if (mix) return;
  const label = $('#objective b');
  label.textContent = 'LV ' + runLevel();
  $('#objective span').textContent = runner
    ? progress + ' / ' + goal + ' m'
    : progress + ' / ' + goal + ' ' + missions[game.i][0];
  $('#objective em').textContent =
    game.i === 1
      ? remaining + ' moves'
      : game.i === 9
        ? hp + ' misses'
        : runner
          ? (logic.speed() / 340).toFixed(2) + '×'
          : '';
  $('#objective i').style.width = Math.min(100, (100 * progress) / goal) + '%';
  $('#stage').classList.toggle(
    'danger',
    (timedStage() && stageDuration() - time + levelStarted < 6) || (!runner && hp === 1) || remaining <= 3,
  );
  $('#objective').classList.toggle('levelUp', announcement > 0);
  if (announcement > 0)
    $('#objective span').textContent = lap
      ? 'Endless · Keep going!'
      : '↑ ' + difficulties[tier] + ' · Faster!';
}
function saveMilestone(won) {
  if (won && tier <= stageRecord.cleared) stageRecord.cleared = Math.max(tier + 1, stageRecord.cleared);
  stageRecord.bests[tier] = Math.max(points - lastScore, stageRecord.bests[tier] || 0);
  stageRecord.longest = Math.max(points, stageRecord.longest || 0);
  // Climb scores points and Endless Run scores meters, so they need separate bests.
  const key = climb && !mix ? 'climb' : game.i;
  state.best[key] = Math.max(points, state.best[key] || 0);
  save();
}
function advanceStage() {
  saveMilestone(true);
  lastScore = points;
  if (tier < 4) tier++;
  else lap++;
  progress = 0;
  levelStarted = time;
  announcement = 1.25;
  setBounds();
  // A new puzzle needs its own board. Motion games retain every object and input.
  if (game.i === 9 || game.i === 1) {
    rnd = randomGenerator(seed + tier * 7919 + lap * 104729);
    logic = games[game.i]();
  } else logic.advance?.();
  beep(960, 0.14);
}
function succeed(n, x, y, word = '', units = 1) {
  progress += units;
  // Clean actions in a row raise the multiplier up to x4. Puzzles have their own bonuses.
  if (game.i !== 1 && game.i !== 9) {
    const mult = Math.min(4, 1 + Math.floor(++chain / 5));
    if (mult > 1 && chain % 5 === 0) popup('Combo x' + mult + '!', x, y - 30, '#ffd45c');
    n *= mult;
  }
  score(n);
  burst(x, y, '#bbff6b', 10);
  if (word || units) popup(word || '+' + n, x, y);
}
function popup(word, x, y, color = '#e5ff9e') {
  feedback.push({ word, x: clamp(x, 75, 645), y: clamp(y - 15, 55, 363), color, t: 0.62 });
}
function burst(x, y, color, count = 14) {
  if (reduced) return;
  for (let i = 0; i < count; i++) {
    const a = (T * i) / count,
      s = 50 + (i % 5) * 32;
    particles.push({
      x,
      y,
      dx: Math.cos(a) * s,
      dy: Math.sin(a) * s - 64,
      c: i % 3 ? color : '#fff',
      t: 0.27 + (i % 5) * 0.06,
    });
  }
}
function effects(dt) {
  flash = Math.max(0, flash - dt);
  for (const p of particles) {
    p.t -= dt;
    p.dy += 390 * dt;
    p.x += p.dx * dt;
    p.y += p.dy * dt;
  }
  particles = particles.filter((p) => p.t > 0);
  for (const f of feedback) {
    f.t -= dt;
    if (!reduced) f.y -= 48 * dt;
  }
  feedback = feedback.filter((f) => f.t > 0);
}
function drawEffects() {
  ctx.save();
  for (const p of particles) {
    ctx.globalAlpha = Math.min(1, p.t * 5);
    rect(p.x, p.y, 5, 5, p.c);
  }
  for (const f of feedback) {
    ctx.globalAlpha = Math.min(1, f.t * 5);
    ctx.shadowColor = '#070a16';
    ctx.shadowBlur = 5;
    text(f.word, f.x, f.y + 2, 22, '#101326');
    text(f.word, f.x, f.y, 22, f.color);
  }
  ctx.restore();
}
function scene(dark = 0.2, dx = 0, dy = 0) {
  const im = sceneCache[game.i];
  if (im?.naturalWidth) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(im, -22 + dx, -10 + dy, 764, 420);
  } else sky('#351d58', '#665e99');
  rect(0, 0, 720, 400, 'rgba(10,8,29,' + dark + ')');
}
function mark(x, y, r, c, width = 3) {
  ctx.strokeStyle = c;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, T);
  ctx.stroke();
}
function launchSolo() {
  stageRecord = recordFor(climb ? 'climb' : ids[0]);
  let requested = Number(params.get('level')) - 1;
  selectLevel(
    validSeed && Number.isInteger(requested) && requested >= 0 && requested < 5 ? requested : 0,
    validSeed,
  );
}
function retry() {
  if (mode === 'playing') cancelAnimationFrame(frameId);
  track = [];
  total = round = 0;
  if (!mix && !shared) seed = seedValue();
  prepare();
  resume();
}
function soloEnd() {
  saveMilestone(false);
  const margin = goal - progress,
    unit = runner ? 'm' : missions[game.i][0];
  const quips = [
    'Gravity wins.',
    'Rock bottom.',
    'Gate wins.',
    'Mind the gap.',
    'All rim.',
    'Going down!',
    'Missed the turn.',
    'Order rejected.',
    'Space debris.',
    'Déjà vu?',
    'Keeper says no.',
    'Rush hour.',
  ];
  const tease = [quips[game.i], 'That was the plan?', 'Run it back.', 'Almost had it.'][(attempts - 1) % 4];
  const headline = runner
    ? total + ' m'
    : margin === 1
      ? 'One short!'
      : margin / goal <= 0.15
        ? 'So close!'
        : tease;
  const record =
    target === null
      ? 'Best ' + stageRecord.longest
      : total > target
        ? 'Rival beaten'
        : total === target
          ? 'Tied with rival'
          : 'Rival ' + target;
  const status = (reason || 'Time’s up.') + ' ' + (runner ? '' : progress + ' / ' + goal + ' ' + unit + '.');
  const buttons = [
    ['Retry', retry],
    ['Copy challenge', () => share(total)],
    ['Save card', saveCard],
    ['Levels', exitGame],
  ];

  panel(
    headline,
    status + '<br>' + (runner ? '' : points + ' pts · ') + record + ' · Attempt ' + attempts,
    buttons,
  );
  overlay.className = 'lost';
  overlay.insertAdjacentHTML(
    'afterbegin',
    '<div class="roundLabel">Level ' + runLevel() + ' · ' + difficulties[tier] + '</div>',
  );
}
