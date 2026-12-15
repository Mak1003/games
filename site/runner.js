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
  function land(l, r) {
    if (r <= l) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(l, floor, r - l, 110);
    ctx.clip();
    rect(l, floor, r - l, 110, '#321d49');
    rect(l, floor + 10, r - l, 30, '#834537');
    for (let x = -(scroll % 48) - 48; x < 770; x += 48) {
      const k = Math.floor((x + scroll) / 48 + 0.1),
        v = Math.sin(k * 19);
      rect(x, floor + 28, 46, 31 + v * 18, '#633449');
      rect(x + 4, floor + 19, 22, 12, '#b0673e');
      rect(x + 14, floor + 36, 18, 17, '#88404c');
      rect(x + 20, floor + 65, 15, 10, '#51294d');
      rect(x, floor + 8, 40, 13 + v * 8, '#197056');
      rect(x + 20, floor + 10, 13, 10 + v * 5, '#44af46');
    }
    rect(l, floor, r - l, 13, '#54ca56');
    rect(l, floor, r - l, 5, '#dbff80');
    for (let x = -(scroll % 29); x < 750; x += 29) rect(x, floor + 5, 13, 4, '#92ea4b');
    ctx.restore();
  }
  function shard(h) {
    for (let j = 0; j < h.size - 8; j += 19) {
      const x = h.x + j + 10,
        y = floor - h.h + (j === 0 ? 8 : 0);
      poly('#5f1547', x - 13, floor, x - 11, y + 14, x, y - 4, x + 12, y + 14, x + 13, floor);
      poly('#ff3d58', x - 10, floor - 2, x - 8, y + 14, x, y, x + 9, y + 14, x + 10, floor - 2);
      poly('#ffdf8b', x - 8, y + 15, x, y, x, y + 32);
      poly('#c72a60', x, y + 32, x + 9, y + 14, x + 10, floor - 2);
    }
  }
  function drone(h) {
    const x = h.x + 32,
      cy = floor - 65 + Math.sin(time * 8 + h.phase) * 3;
    const flap = 8 + Math.cos(time * 39) * 7;
    for (const d of [-1, 1]) {
      rect(x + d * 26 - 5, cy - 6, 10, 14, '#332554');
      rect(x + d * 26 - 13, cy - flap, 26, 5, '#d4fcff');
      rect(x + d * 26 - 7, cy + 10, 14, flap, '#70eaffaa');
    }
    rect(x - 22, cy - 17, 44, 33, '#221839');
    rect(x - 17, cy - 22, 34, 43, '#221839');
    rect(x - 18, cy - 13, 36, 27, '#9a50ec');
    rect(x - 15, cy - 18, 30, 8, '#d4a8ff');
    rect(x - 19, cy - 6, 38, 15, '#25173d');
    rect(x - 13, cy - 3, 19, 7, '#ff657b');
    rect(x - 11, cy - 3, 10, 3, '#ffefc0');
    if (h.x > 162) {
      ctx.save();
      ctx.translate(x, cy - 47);
      dot(0, 0, 15, '#160f38dc');
      text('↓', 0, -1, 23, '#fff');
      ctx.restore();
    }
  }
  function player() {
    ctx.save();
    ctx.translate(X, y);
    const stride = Math.sin(scroll / 12);
    if (grounded) {
      ctx.fillStyle = '#100d3080';
      ctx.beginPath();
      ctx.ellipse(0, 1, 31, 5, 0, 0, T);
      ctx.fill();
    }
    if (duck) {
      ctx.scale(1.24, 0.47);
      ctx.translate(0, 1);
    }
    if (!grounded) ctx.rotate(Math.max(-0.14, Math.min(0.14, vy / 4100)));
    for (let side of [-1, 1]) {
      const offset = grounded ? side * stride * 12 : side * 12;
      let foot = grounded ? Math.min(0, side * stride * 11) : -5;
      rect(offset - 7, -20, 15, 18 + foot, '#151b45');
      rect(offset - 4, -19, 10, 13 + foot, '#d5eaff');
      rect(offset - 6, foot - 10, 20, 9, '#1c2342');
      rect(offset - 4, foot - 9, 16, 5, '#fc9946');
    }
    ctx.translate(0, grounded ? Math.abs(stride) * 2 : 0);
    rect(-23, -40, 19, 23, '#1f2145');
    rect(-20, -38, 12, 17, '#ff8637');
    if (!grounded) {
      rect(-20, -20, 10, 10 + Math.sin(time * 50) * 5, '#ffa938');
      rect(-17, -21, 5, 9, '#fff5ad');
    }
    rect(-14, -37, 29, 26, '#171438');
    rect(-11, -34, 24, 19, '#e6f5ff');
    rect(1, -25, 10, 6, '#31c4f8');
    const swing = grounded ? stride * 8 : -6;
    rect(-12 - swing, -30, 13, 17, '#293057');
    rect(-10 - swing, -28, 9, 11, '#fff');
    sprite(
      [
        '...kkkkkkk...',
        '..kwwwwwwwk..',
        '.kwwwwwwwwwk.',
        'kwwwwkkkkkkwk',
        'kowwkblllllbk',
        'koowkbbbcbbck',
        'kowwkbbbcbbck',
        '.kwwkbbbbbbbk',
        '..kwwkkkkkkk.',
        '...kkkkkkk...',
      ],
      { k: '#161735', w: '#fff', b: '#192049', c: '#7ffeff', l: '#495291', o: '#ff8d2b' },
      3,
      -46,
      4,
    );
    ctx.restore();
  }
  function draw() {
    scene(0.075, 16 * Math.sin(scroll / 1480), 0);
    const dark = (1 - Math.cos(scroll / 1950)) * 0.35;
    rect(0, 0, 720, 400, 'rgba(19,9,75,' + dark + ')');
    if (dark > 0.17) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (dark - 0.17) * 1.9);
      for (let j = 0; j < 47; j++) {
        let sx = 720 - ((scroll * 0.011 + j * 267) % 720),
          sy = 20 + ((j * j * 17) % 178);
        rect(sx, sy, (j % 3) + 1, (j % 3) + 1, '#fff');
        if (j % 8 === 0) {
          rect(sx - 2, sy, 7, 1, '#d5fcff');
          rect(sx, sy - 3, 1, 8, '#d5fcff');
        }
      }
      ctx.restore();
    }
    if (!reduced) {
      for (let j = 0; j < 19; j++) {
        const x = 770 - ((scroll * (0.1 + (j % 3) * 0.1) + j * 191) % 830);
        rect(x, 35 + ((j * 47) % 225), 6 + (j % 4) * 8, 2, '#fff7');
      }
    }
    let left = 0;
    for (let h of hazards) {
      if (h.kind !== 'gap') continue;
      land(left, h.x);
      rect(h.x - 8, floor, 8, 24, '#fff192');
      rect(h.x + h.size, floor, 8, 24, '#fff192');
      for (let i = 0; i < 3; i++) rect(h.x + 8 + i * 13, floor + 10, 7, 4, '#fff8');
      left = h.x + h.size;
    }
    land(left, 720);
    for (let h of hazards) {
      if (h.kind === 'shard') shard(h);
      if (h.kind === 'drone') drone(h);
    }
    for (let p of dust) rect(p.x, p.y, 7, 5, '#fffbbeaa');
    if (orb) {
      dot(orb.x, orb.y, 16, '#85e5ff88');
      dot(orb.x, orb.y, 9, '#e8fbff');
    }
    if (shield || safe > 0) mark(X, y - 28, 38, '#85e5ff', 3);
    player();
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
