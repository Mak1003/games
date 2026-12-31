'use strict';
// All obstacles share the same stream of world positions. Horizontal distance
// determines speed and score, so changing refresh rate cannot change a course.
function skyRun() {
  const X = 132,
    floor = 305;
  let y = floor,
    vy = 0,
    grounded = true,
    duck = false,
    meters = 0,
    scroll = 0,
    serial = 0;
  let speed = 340 + startTier * 61,
    lead = 0,
    buffer = 0,
    heldJump = false,
    heldDown = false,
    rail = 0,
    coyote = 0,
    shield = 0,
    safe = 0,
    orb = null;
  let hazards = [],
    dust = [],
    dead = false;
  const down = () => heldDown || keys.has('ArrowDown') || keys.has('s');
  const jumpHeld = () => heldJump || keys.has(' ') || keys.has('ArrowUp') || keys.has('w');
  function drop() {
    if (dead) return;
    heldDown = true;
    if (!grounded) vy = Math.max(vy, 280);
  }
  function jump() {
    if (dead) return;
    buffer = 0.105;
  }
  function spawn() {
    const difficulty = Math.min(1, (speed - 340) / 365);
    let kind =
      serial === 0
        ? 'shard'
        : serial === 1
          ? 'gap'
          : serial === 2
            ? 'drone'
            : ['gap', 'shard', 'drone', 'shard', 'gap'][int(5)];
    if (kind === 'drone' && hazards.at(-1)?.kind === 'drone') kind = 'shard';
    let size =
      kind === 'gap'
        ? speed * (0.325 + 0.122 * difficulty + rnd() * 0.042)
        : kind === 'drone'
          ? 64
          : 38 + int(2 + Math.floor(2 * difficulty)) * 18;
    let x = serial === 0 ? 750 : 826;
    // Even a wide gap leaves a grounded interval before the next required jump.
    hazards.push({ x, kind, size, h: kind === 'shard' ? 43 + int(20) : 0, phase: rnd() * T, done: false });
    lead = size + speed * (1.02 - 0.29 * difficulty + rnd() * 0.38);
    serial++;
  }
  function crash(why) {
    if (safe > 0) return;
    if (shield) {
      shield = 0;
      safe = 1.1;
      y = floor;
      vy = 0;
      grounded = true;
      popup('Shield saved you!', X, floor - 80, '#85e5ff');
      beep(220, 0.2);
      return;
    }
    dead = true;
    hit(why, X, y - 25, true);
  }
  function tick(dt) {
    speed = Math.min(710, 340 + startTier * 61 + meters * 0.42);
    let dx = speed * dt;
    scroll += dx;
    meters = scroll / 20;
    points = Math.floor(meters);
    progress = points - rail;
    lead -= dx;
    if (lead <= 0) spawn();
    for (const h of hazards) h.x -= dx;
    hazards = hazards.filter((h) => h.x + h.size > -110);
    duck = grounded && down();
    safe = Math.max(0, safe - dt);
    coyote = grounded ? 0.08 : Math.max(0, coyote - dt);
    // A shield orb floats at jump height about every ten obstacles.
    if (!orb && !shield && serial > 0 && serial % 10 === 0) orb = { x: 760, y: floor - 95 };
    if (orb) {
      orb.x -= dx;
      if (Math.abs(orb.x - X) < 30 && Math.abs(orb.y - (y - 30)) < 45) {
        shield = 1;
        orb = null;
        popup('Shield!', X, floor - 100, '#85e5ff');
        beep(900, 0.15);
      } else if (orb.x < -20) orb = null;
    }
    if (buffer > 0 && (grounded || coyote > 0) && vy >= 0 && !duck) {
      coyote = 0;
      vy = -680;
      y = floor - 1;
      grounded = false;
      buffer = 0;
      beep(480, 0.085);
      burst(X - 12, y, '#f5ffa0', 7);
    }
    buffer = Math.max(0, buffer - dt);
    if (!grounded) {
      vy += (vy < 0 && !jumpHeld() ? 2180 : 1820) * dt;
      if (down()) vy = Math.max(vy, 340);
      y += vy * dt;
      if (y >= floor) {
        y = floor;
        grounded = true;
        vy = 0;
        duck = down();
        burst(X, y, '#fcebc5', 6);
      }
    }
    const head = y - (duck ? 29 : 60);
    for (let h of hazards) {
      if (h.done) continue;
      const right = h.x + h.size;
      if (h.kind === 'gap') {
        if (grounded && X > h.x + 10 && X < right - 10) {
          y += 15;
          crash('Missed the landing!');
          break;
        }
      } else if (X + 16 > h.x + 5 && X - 16 < right - 5) {
        if (h.kind === 'shard' && y > floor - h.h + 5) {
          crash('Jump over the crystals!');
          break;
        }
        if (h.kind === 'drone' && head < floor - 39 && y > floor - 94) {
          crash('Duck under the drone!');
          break;
        }
      }
      if (right < X - 18) {
        h.done = true;
        beep(740, 0.055);
        if (h.kind === 'gap') burst(X - 14, y, '#a8ff90', 5);
      }
    }
    if (!reduced) {
      if (grounded && intFx(scroll)) dust.push({ x: X - 15, y: floor - 2, age: 0 });
      for (let p of dust) {
        p.x -= dx * 0.75;
        p.y -= 45 * dt;
        p.age += dt;
      }
      dust = dust.filter((p) => p.age < 0.28);
    }
  }
  function intFx(s) {
    return Math.floor(s / 11) % 2 === 0;
  }
  function draw() {
    art.runnerScene(scroll, hazards, dust, y, vy, grounded, duck, shield || safe > 0, orb);
  }
  return {
    tick,
    draw,
    press: jump,
    duck: drop,
    releaseDuck() {
      heldDown = false;
    },
    touchJump(v) {
      heldJump = v;
      if (v) jump();
    },
    key(k) {
      if (k === 'ArrowUp' || k === 'w') jump();
    },
    advance() {
      rail = points;
    },
    speed: () => speed,
  };
}
