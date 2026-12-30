// physics.js — stone motion on ice: sliding friction, curl from the turn,
// sweeping (less friction, straighter line), and stone-on-stone collisions
// with momentum transfer. Pure functions over plain stone objects so the
// shot preview, the AI and the live game all share one simulation.

export const SHEET = {
  left: 70, right: 1210, top: 104, bottom: 616, // playable ice, logical px
  centerY: 360,                                  // centre line height
  hackX: 168,                                    // delivery point
  hogX: 742,                                     // far hog line
  teeX: 1006,                                    // tee line through the button
  backX: 1162,                                   // back line
  buttonX: 1006, buttonY: 360,                   // the button (house centre)
  houseR: 152,                                   // outer ring radius (12-foot)
  stoneR: 17,
};

export const FRICTION = 92;        // px/s^2 deceleration on clean ice
export const SWEEP_FRICTION = 58; // while the brooms are working hard
export const CURL = 13;           // lateral px/s^2 at full turn, scaled by speed (~50px break on a draw)
export const RESTITUTION = 0.94;  // granite on granite is lively
export const STOP_SPEED = 4;      // below this a stone is at rest
export const HOG_X = SHEET.hogX;  // a delivered stone must cross this line

export function makeStone(team, x, y) {
  return { team, x, y, vx: 0, vy: 0, turn: 0, spin: 0, angle: 0, moving: false, out: false, touched: false };
}

export function stoneSpeed(s) { return Math.hypot(s.vx, s.vy); }
export function distToButton(s) { return Math.hypot(s.x - SHEET.buttonX, s.y - SHEET.buttonY); }
export function inHouse(s) { return distToButton(s) <= SHEET.houseR + SHEET.stoneR; }

// One physics step. `sweep` is 0..1 broom effort on the delivered stone.
// Returns collision events [{a, b, impact}] for sound and particles.
export function stepStones(stones, delivered, sweep, dt) {
  const events = [];
  for (const s of stones) {
    if (s.out || !s.moving) continue;
    const speed = stoneSpeed(s);
    if (speed <= STOP_SPEED) { s.vx = 0; s.vy = 0; s.moving = false; continue; }
    const ux = s.vx / speed, uy = s.vy / speed;
    const isDelivered = s === delivered;
    const friction = isDelivered ? FRICTION - (FRICTION - SWEEP_FRICTION) * sweep : FRICTION;
    // Curl grows as the stone slows: the classic late break.
    const curlScale = Math.min(1, 260 / Math.max(speed, 60));
    const curl = s.turn * CURL * curlScale * (isDelivered ? 1 - 0.72 * sweep : 1);
    s.vx += (-ux * friction + -uy * curl) * dt;
    s.vy += (-uy * friction + ux * curl) * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.angle += s.turn * dt * 1.6 + dt * 0.4;
    if (s.x > SHEET.right + 30 || s.y < SHEET.top - 30 || s.y > SHEET.bottom + 30 || s.x < SHEET.left - 30) {
      s.out = true; s.moving = false;
    }
  }
  // Collisions: equal masses, exchange the normal component of velocity.
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i], b = stones[j];
      if (a.out || b.out) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy, min = SHEET.stoneR * 2;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      const overlap = (min - d) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel <= 0) continue;
      const impulse = rel * RESTITUTION;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      a.moving = stoneSpeed(a) > STOP_SPEED;
      b.moving = stoneSpeed(b) > STOP_SPEED;
      a.touched = b.touched = true;
      events.push({ a, b, impact: rel });
    }
  }
  return events;
}

export function anyMoving(stones) { return stones.some(s => s.moving && !s.out); }

// Simulate a delivery without touching the real stones: used for the dotted
// aim preview (only the first stretch is shown) and by the AI to grade shots.
export function simulateShot(stones, team, aimAngle, weight, turn, sweepPlan = null) {
  const ghost = stones.filter(s => !s.out).map(s => ({ ...s, vx: 0, vy: 0, moving: false }));
  const shot = makeStone(team, SHEET.hackX, SHEET.centerY);
  shot.vx = Math.cos(aimAngle) * weight;
  shot.vy = Math.sin(aimAngle) * weight;
  shot.turn = turn; shot.moving = true;
  ghost.push(shot);
  const path = [{ x: shot.x, y: shot.y }];
  const dt = 1 / 120;
  for (let t = 0; t < 14 && anyMoving(ghost); t += dt) {
    const sweep = sweepPlan ? sweepPlan(t, shot) : 0;
    stepStones(ghost, shot, sweep, dt);
    if (path.length === 0 || Math.hypot(shot.x - path[path.length - 1].x, shot.y - path[path.length - 1].y) > 14) {
      path.push({ x: shot.x, y: shot.y });
    }
    if (shot.out) break;
  }
  return { stones: ghost, shot, path };
}

// Score an end: the team owning the stone closest to the button scores one
// for each of its stones closer than the opponent's best. Only stones in
// the house count. Returns {team, points, counting:[stones]} (team -1 = blank).
export function scoreEnd(stones) {
  const live = stones.filter(s => !s.out && inHouse(s)).sort((a, b) => distToButton(a) - distToButton(b));
  if (live.length === 0) return { team: -1, points: 0, counting: [] };
  const winner = live[0].team;
  const counting = [];
  for (const s of live) {
    if (s.team !== winner) break;
    counting.push(s);
  }
  return { team: winner, points: counting.length, counting };
}

// Weight (initial speed) that stops a stone after travelling `distance`.
export function weightForDistance(distance, sweep = 0) {
  const f = FRICTION - (FRICTION - SWEEP_FRICTION) * sweep;
  return Math.sqrt(2 * f * Math.max(distance, 0));
}
