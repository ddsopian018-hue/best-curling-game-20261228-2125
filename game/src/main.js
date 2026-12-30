// main.js — Button & Broom game flow: menu, aiming (mouse line, weight
// meter, in/out turn), delivery, sweeping, rival turns, end scoring with
// hammer rules, and the Draw / Takeout challenge modes.

import { SHEET, makeStone, stepStones, anyMoving, simulateShot, scoreEnd, distToButton, stoneSpeed } from './physics.js';
import { RIVALS, chooseShot } from './ai.js';
import { W, H, TEAM, drawSheet, drawStone, drawBroom, drawTrail, drawAimPreview, drawScoreboard, drawControls, drawBanner, drawMenu, drawParticles, updateParticles, burst, brushPuff, shotStoneOf } from './render.js';
import { initAudio, graniteClick, broomSwish, releaseWhoosh, uiClick, scoreChime, medalFanfare, sadSlide, hogBuzz, updateRumble, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');

const WEIGHT_MIN = 295, WEIGHT_MAX = 790;
const ENDS = 4, STONES_PER_END = 8;

const g = {
  state: 'menu', // menu | aim | sliding | aiThink | banner | over
  mode: 'match', // match | hotseat | draw | takeout
  modeLabel: 'Match vs Rival',
  endLabel: 'End 1 of 4',
  hammerLabel: '🔨 Hammer: You',
  hint: 'Click a mode to play',
  score: [0, 0], endScores: [],
  end: 1, hammer: 0, turnTeam: 1,
  stones: [], thrown: [0, 0],
  stonesLeft: [8, 8],
  aimAngle: 0, weightNorm: 0.42, turn: 1,
  delivered: null, sweep: 0, sweeping: false,
  trail: [], banner: null, bannerUntil: 0,
  rival: RIVALS[1], aiPlan: '', aiAt: 0,
  challengeLeft: 0, challengePoints: 0,
  menuHover: -1, menuStones: [],
  bestMedal: localStorage.getItem('button-broom-medal') || '',
  time: 0, paused: false, lastScorer: -1,
};
let rngState = 987654321;
const rng = () => { rngState = (rngState * 1103515245 + 12345) & 0x7fffffff; return rngState / 0x7fffffff; };

function say(text) { statusEl.textContent = text; }
function weight() { return WEIGHT_MIN + g.weightNorm * (WEIGHT_MAX - WEIGHT_MIN); }
function isHumanTurn() { return g.mode !== 'match' || g.turnTeam === 0; }

function refreshLabels() {
  const modeNames = { match: `Match vs ${g.rival.name}`, hotseat: 'Hotseat — Red vs Blue', draw: 'Draw Challenge — 10 stones', takeout: 'Takeout Challenge — clear the house' };
  g.modeLabel = modeNames[g.mode];
  if (g.mode === 'draw' || g.mode === 'takeout') {
    g.endLabel = `${g.challengeLeft} stones left · ${g.challengePoints} pts`;
    g.hammerLabel = g.mode === 'draw' ? 'Gold ≥ 55 · Silver ≥ 40' : 'Blue out = 10 pts';
    g.stonesLeft = [g.challengeLeft, 0];
  } else {
    g.endLabel = `End ${g.end} of ${ENDS}` + (g.endScores.length ? ` · ends: ${g.endScores.join(' ')}` : '');
    g.hammerLabel = `🔨 Hammer: ${g.hammer === 0 ? (g.mode === 'hotseat' ? 'Red' : 'You') : (g.mode === 'hotseat' ? 'Blue' : g.rival.name.split(' ')[0])}`;
    g.stonesLeft = [STONES_PER_END - g.thrown[0], STONES_PER_END - g.thrown[1]];
  }
}

function startMatch(mode) {
  g.mode = mode; g.score = [0, 0]; g.endScores = []; g.end = 1; g.hammer = 0;
  if (mode === 'match') g.rival = RIVALS[Math.floor(rng() * RIVALS.length)];
  startEnd();
  showBanner(mode === 'hotseat' ? 'RED vs BLUE' : `YOU vs ${g.rival.name.toUpperCase()}`,
    `${ENDS} ends · 8 stones each · hammer throws last`, 1.6);
}

function startEnd() {
  g.stones = []; g.thrown = [0, 0]; g.delivered = null; g.trail = [];
  g.turnTeam = 1 - g.hammer; // non-hammer delivers first
  refreshLabels();
  nextTurn();
}

function startChallenge(mode) {
  g.mode = mode; g.stones = []; g.thrown = [0, 0]; g.score = [0, 0];
  g.challengePoints = 0; g.turnTeam = 0; g.delivered = null; g.trail = [];
  if (mode === 'draw') {
    g.challengeLeft = 10;
    showBanner('DRAW CHALLENGE', '10 stones · button 10 · four-foot 7 · eight-foot 4 · twelve-foot 2', 1.8);
  } else {
    g.challengeLeft = 8;
    const spots = [[1006, 360], [958, 318], [1052, 402], [986, 428], [1078, 322], [930, 386]];
    for (const [x, y] of spots) { const s = makeStone(1, x, y); s.angle = rng() * 3; g.stones.push(s); }
    showBanner('TAKEOUT CHALLENGE', '8 stones · knock every blue out of the house', 1.8);
  }
  refreshLabels();
  g.state = 'aim';
  g.hint = 'Aim with mouse · click to deliver';
}

function nextTurn() {
  refreshLabels();
  if (g.mode === 'match' && g.turnTeam === 1) {
    g.state = 'aiThink';
    g.aiAt = g.time + 1.0;
    const stonesLeft = STONES_PER_END - g.thrown[1];
    const plan = chooseShot(g.stones, 1, g.rival, stonesLeft, rng);
    g.aiPlan = plan.label;
    g.pendingAi = plan;
    g.hint = `${g.rival.name} is reading the ice…`;
    say(`${g.rival.name} to play`);
  } else {
    g.state = 'aim';
    g.hint = g.mode === 'hotseat'
      ? `${g.turnTeam === 0 ? 'Red' : 'Blue'} to play — aim, then click to deliver`
      : 'Aim with mouse · click to deliver';
    say(g.hint);
  }
}

function deliver(team, angle, speed, turn) {
  const stone = makeStone(team, SHEET.hackX, SHEET.centerY);
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.turn = turn; stone.moving = true;
  g.stones.push(stone);
  g.delivered = stone;
  g.thrown[team]++;
  g.sweep = 0; g.trail = [{ x: stone.x, y: stone.y }];
  g.state = 'sliding';
  g.sweeping = isHumanTurn();
  g.hint = 'Mash SPACE to sweep — straighter and farther';
  releaseWhoosh();
  refreshLabels();
}

function settleShot() {
  g.sweeping = false; g.sweep = 0;
  // House rules: a delivered stone that never crossed the hog line and hit
  // nothing is removed; stones past the back line are out.
  const d = g.delivered;
  if (d && !d.out && !d.touched && d.x < SHEET.hogX && g.mode !== 'draw') {
    d.out = true;
    hogBuzz();
    showBanner('HOGGED!', 'The stone never crossed the hog line', 1.1);
  }
  for (const s of g.stones) if (!s.out && s.x - SHEET.stoneR > SHEET.backX) s.out = true;
  g.delivered = null;

  if (g.mode === 'draw' || g.mode === 'takeout') return settleChallenge();
  if (g.thrown[0] >= STONES_PER_END && g.thrown[1] >= STONES_PER_END) return settleEnd();
  g.turnTeam = 1 - g.turnTeam;
  nextTurn();
}

function settleEnd() {
  const result = scoreEnd(g.stones);
  g.counting = result.counting;
  if (result.team === -1) {
    g.endScores.push('0–0');
    showBanner('BLANK END', 'No score — hammer stays where it is', 2.0);
    say('Blank end');
  } else {
    g.score[result.team] += result.points;
    g.endScores.push(result.team === 0 ? `${result.points}–0` : `0–${result.points}`);
    g.hammer = 1 - result.team; // scored team gives up the hammer
    const who = g.mode === 'hotseat' ? (result.team === 0 ? 'Red' : 'Blue') : (result.team === 0 ? 'You score' : `${g.rival.name} scores`);
    showBanner(`${who} ${result.points}!`, `End ${g.end} done · score ${g.score[0]}–${g.score[1]}`, 2.2);
    if (result.team === 0) scoreChime(result.points); else sadSlide();
    say(`End ${g.end}: ${who} ${result.points}`);
  }
  refreshLabels();
  g.state = 'banner';
  g.bannerUntil = g.time + 2.3;
  g.afterBanner = () => {
    g.counting = [];
    if (g.end >= ENDS && g.score[0] !== g.score[1]) return gameOver();
    g.end++;
    if (g.end > ENDS) showBanner('EXTRA END', 'Tied game — one more end decides it', 1.6);
    startEnd();
  };
}

function gameOver() {
  g.state = 'over';
  const youWon = g.score[0] > g.score[1];
  const title = g.mode === 'hotseat'
    ? `${g.score[0] > g.score[1] ? 'RED' : 'BLUE'} WINS ${g.score[0]}–${g.score[1]}`
    : youWon ? `YOU WIN ${g.score[0]}–${g.score[1]}!` : `${g.rival.name.toUpperCase()} WINS ${g.score[1]}–${g.score[0]}`;
  showBanner(title, `Ends: ${g.endScores.join('  ·  ')} — click or press Enter for the menu`, 999);
  if (youWon || g.mode === 'hotseat') { medalFanfare(); burst(SHEET.buttonX, SHEET.buttonY, '#ffd65a', 90, 320); }
  say(title);
}

function settleChallenge() {
  g.challengeLeft--;
  if (g.mode === 'draw') {
    g.challengePoints = g.stones.filter(s => !s.out && s.team === 0).reduce((sum, s) => {
      const d = distToButton(s);
      return sum + (d <= 32 ? 10 : d <= SHEET.houseR * 0.36 + SHEET.stoneR ? 7 : d <= SHEET.houseR * 0.66 + SHEET.stoneR ? 4 : d <= SHEET.houseR + SHEET.stoneR ? 2 : 0);
    }, 0);
  } else {
    const bluesOut = g.stones.filter(s => s.team === 1 && (s.out || distToButton(s) > SHEET.houseR + SHEET.stoneR)).length;
    const redsIn = g.stones.filter(s => s.team === 0 && !s.out && distToButton(s) <= SHEET.houseR + SHEET.stoneR).length;
    g.challengePoints = bluesOut * 10 + redsIn * 2;
  }
  refreshLabels();
  if (g.challengeLeft <= 0) {
    g.state = 'over';
    let medal = 'No medal — the ice wins this time';
    if (g.mode === 'draw') {
      medal = g.challengePoints >= 55 ? '🥇 GOLD MEDAL' : g.challengePoints >= 40 ? '🥈 SILVER MEDAL' : g.challengePoints >= 25 ? '🥉 BRONZE MEDAL' : medal;
      if (g.challengePoints >= 25) {
        const name = medal.split(' ')[1];
        const rank = { GOLD: 3, SILVER: 2, BRONZE: 1 };
        if (!g.bestMedal || rank[name] > rank[g.bestMedal]) { g.bestMedal = name; localStorage.setItem('button-broom-medal', name); }
      }
    } else {
      medal = g.challengePoints >= 62 ? '🥇 HOUSE CLEARED — GOLD' : g.challengePoints >= 45 ? '🥈 SILVER' : g.challengePoints >= 30 ? '🥉 BRONZE' : medal;
    }
    showBanner(`${g.challengePoints} POINTS`, `${medal} — click or press Enter for the menu`, 999);
    if (g.challengePoints >= 25) { medalFanfare(); burst(SHEET.buttonX, SHEET.buttonY, '#ffd65a', 80, 300); }
    say(`${g.challengePoints} points. ${medal}`);
    return;
  }
  g.state = 'aim';
  g.hint = `${g.challengeLeft} stones left · ${g.challengePoints} pts — aim, then click`;
}

function showBanner(title, subtitle, seconds) {
  g.banner = { title, subtitle };
  g.bannerUntil = g.time + seconds;
  if (g.state !== 'over') g.bannerOnly = true;
}

// ---- input ---------------------------------------------------------------
function toLogical(event) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / W, rect.height / H);
  const ox = (rect.width - W * scale) / 2, oy = (rect.height - H * scale) / 2;
  return { x: (event.clientX - rect.left - ox) / scale, y: (event.clientY - rect.top - oy) / scale };
}

canvas.addEventListener('pointermove', (event) => {
  const p = toLogical(event);
  g.mouse = p;
  if (g.state === 'menu') {
    g.menuHover = -1;
    for (let i = 0; i < 4; i++) {
      const x = 110 + i * 272;
      if (p.x >= x && p.x <= x + 248 && p.y >= 250 && p.y <= 446) g.menuHover = i;
    }
  }
  if (g.state === 'aim') {
    const dx = Math.max(p.x, SHEET.hackX + 60) - SHEET.hackX;
    g.aimAngle = Math.atan2(p.y - SHEET.centerY, dx);
    g.aimAngle = Math.max(-0.30, Math.min(0.30, g.aimAngle));
  }
});

canvas.addEventListener('pointerdown', (event) => {
  initAudio();
  const p = toLogical(event);
  if (g.state === 'menu') {
    for (let i = 0; i < 4; i++) {
      const x = 110 + i * 272;
      if (p.x >= x && p.x <= x + 248 && p.y >= 250 && p.y <= 446) { uiClick(); pickMode(i); return; }
    }
    return;
  }
  if (g.state === 'over') { toMenu(); return; }
  if (g.state === 'aim' && isHumanTurn()) {
    deliver(g.turnTeam, g.aimAngle, weight(), g.turn);
  } else if (g.state === 'sliding' && g.sweeping) {
    g.mouseSweep = true;
  }
});
window.addEventListener('pointerup', () => { g.mouseSweep = false; });
canvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  if (g.state === 'aim') g.weightNorm = clamp01(g.weightNorm - Math.sign(event.deltaY) * 0.018);
}, { passive: false });

function clamp01(v) { return Math.max(0, Math.min(1, v)); }
function pickMode(i) {
  if (i === 0) startMatch('match');
  else if (i === 1) startMatch('hotseat');
  else startChallenge(i === 2 ? 'draw' : 'takeout');
}
function toMenu() {
  g.state = 'menu'; g.banner = null; g.counting = [];
  dressMenuHouse();
  say('Button and Broom menu');
}

window.addEventListener('keydown', (event) => {
  initAudio();
  const key = event.key.toLowerCase();
  if (key === 'm') { setMuted(!isMuted()); return; }
  if (g.state === 'menu' && ['1', '2', '3', '4'].includes(key)) { uiClick(); pickMode(Number(key) - 1); return; }
  if (g.state === 'over' && (key === 'enter' || key === ' ')) { toMenu(); return; }
  if (key === 'escape') { toMenu(); return; }
  if (g.state === 'aim') {
    if (key === 'a' || key === 'arrowleft') g.turn = -1;
    if (key === 'd' || key === 'arrowright') g.turn = 1;
    if (key === 'arrowup' || key === 'w') g.weightNorm = clamp01(g.weightNorm + 0.02);
    if (key === 'arrowdown' || key === 's') g.weightNorm = clamp01(g.weightNorm - 0.02);
    if (key === ' ' || key === 'enter') { event.preventDefault(); if (isHumanTurn()) deliver(g.turnTeam, g.aimAngle, weight(), g.turn); }
  }
  if (g.state === 'sliding' && key === ' ') {
    event.preventDefault();
    if (g.sweeping && !event.repeat) { g.sweep = Math.min(1, g.sweep + 0.36); broomSwish(); }
  }
  if (key === 'r' && (g.mode === 'match' || g.mode === 'hotseat') && g.state !== 'menu') startEnd();
});

// ---- per-frame update ------------------------------------------------------
function update(dt) {
  g.time += dt;
  updateParticles(dt);
  if (g.banner && g.time > g.bannerUntil && g.state !== 'over') g.banner = null;
  if (g.state === 'banner' && g.time >= g.bannerUntil && g.afterBanner) {
    const fn = g.afterBanner; g.afterBanner = null; fn();
  }
  if (g.state === 'aiThink' && g.time >= g.aiAt) {
    const plan = g.pendingAi;
    g.hint = `${g.rival.name}: ${plan.label}`;
    deliver(1, plan.angle, plan.weight, plan.turn);
    g.sweeping = false;
    g.aiSweepPlan = plan.label;
  }
  if (g.state === 'sliding' && !g.paused) {
    // Sweep effort: player mashes (decays), rival sweeps draws home.
    if (g.sweeping) {
      if (g.mouseSweep) g.sweep = Math.min(1, g.sweep + dt * 1.4);
      g.sweep = Math.max(0, g.sweep - dt * 0.85);
    } else if (g.delivered && g.delivered.team === 1) {
      const wants = g.aiSweepPlan && (g.aiSweepPlan.includes('Draw') || g.aiSweepPlan.includes('guard') || g.aiSweepPlan === 'Freeze');
      g.sweep = wants && g.delivered.x > SHEET.hogX ? 0.55 : 0.12;
    }
    const steps = 3, sub = dt / steps;
    for (let i = 0; i < steps; i++) {
      const events = stepStones(g.stones, g.delivered, g.sweep, sub);
      for (const e of events) {
        graniteClick(e.impact);
        burst((e.a.x + e.b.x) / 2, (e.a.y + e.b.y) / 2, '#ffffff', Math.min(16, 4 + e.impact / 22), 130);
      }
    }
    if (g.delivered && !g.delivered.out) {
      const last = g.trail[g.trail.length - 1];
      if (!last || Math.hypot(g.delivered.x - last.x, g.delivered.y - last.y) > 12) {
        g.trail.push({ x: g.delivered.x, y: g.delivered.y });
        if (g.trail.length > 90) g.trail.shift();
      }
      if (g.sweep > 0.25) brushPuff(g.delivered.x + 26, g.delivered.y);
    }
    const fastest = Math.max(0, ...g.stones.filter(s => !s.out).map(stoneSpeed));
    updateRumble(fastest, g.sweep);
    if (!anyMoving(g.stones)) { updateRumble(0, 0); settleShot(); }
  }
}

// ---- drawing ---------------------------------------------------------------
function draw() {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(rect.width * dpr)) {
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
  }
  const scale = Math.min(canvas.width / W, canvas.height / H);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b1626'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate((canvas.width - W * scale) / 2, (canvas.height - H * scale) / 2);
  ctx.scale(scale, scale);

  if (g.state === 'menu') { drawMenu(ctx, g, g.time); drawParticles(ctx); return; }

  drawSheet(ctx, g.time);
  drawTrail(ctx, g.trail);
  if (g.state === 'aim') {
    const sim = simulateShot(g.stones, g.turnTeam, g.aimAngle, weight(), g.turn);
    drawAimPreview(ctx, sim.path.slice(0, Math.ceil(sim.path.length * 0.62)), g.turn);
    const ghost = makeStone(g.turnTeam, SHEET.hackX, SHEET.centerY);
    ghost.angle = g.turn * 0.7;
    drawStone(ctx, ghost);
    // Skip's broom target marker where the mouse aims.
    if (g.mouse) {
      ctx.strokeStyle = 'rgba(197,48,48,0.85)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(g.mouse.x, g.mouse.y, 13, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(g.mouse.x - 19, g.mouse.y); ctx.lineTo(g.mouse.x + 19, g.mouse.y);
      ctx.moveTo(g.mouse.x, g.mouse.y - 19); ctx.lineTo(g.mouse.x, g.mouse.y + 19);
      ctx.stroke();
    }
  }
  const shotStone = shotStoneOf(g.stones);
  for (const s of g.stones) {
    if (s.out) continue;
    drawStone(ctx, s, {
      counting: !!(g.counting && g.counting.includes(s)),
      shotStone: s === shotStone && g.state !== 'sliding',
    });
  }
  if (g.delivered && !g.delivered.out) drawBroom(ctx, g.delivered.x, g.delivered.y, g.sweep, g.time);
  drawParticles(ctx);
  drawScoreboard(ctx, g);
  drawControls(ctx, g);
  if (g.state === 'aiThink') {
    ctx.fillStyle = 'rgba(9,26,44,0.88)';
    ctx.beginPath(); ctx.roundRect(430, 636, 420, 0, 1); ctx.fill();
    ctx.fillStyle = '#ffd65a'; ctx.font = '800 19px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`${g.rival.name} is reading the ice…`, W / 2, 128);
  }
  if (g.banner) drawBanner(ctx, g.banner.title, g.banner.subtitle);
}

function dressMenuHouse() {
  g.menuStones = [];
  const spots = [[0, 986, 344], [1, 1032, 388], [0, 950, 402], [1, 1006, 292], [0, 1088, 330], [1, 812, 352], [0, 770, 428]];
  for (const [team, x, y] of spots) { const s = makeStone(team, x, y); s.angle = x * 0.01; g.menuStones.push(s); }
}

// Screenshot staging (?shot=cover|aim|challenge|menu): real game states,
// frozen mid-action so the maker can photograph them.
function stageShot(name) {
  g.paused = true;
  if (name === 'menu') { toMenu(); g.menuHover = 0; return; }
  if (name === 'challenge') {
    startChallenge('draw');
    g.banner = null;
    const spots = [[1006, 358], [968, 322], [1058, 398], [920, 430], [1018, 446], [884, 300]];
    for (const [x, y] of spots) { const s = makeStone(0, x, y); s.angle = x * 0.013; g.stones.push(s); }
    g.challengeLeft = 4; g.challengePoints = 31;
    g.aimAngle = -0.035; g.weightNorm = 0.40; g.turn = 1;
    g.mouse = { x: 1006, y: 318 };
    refreshLabels();
    return;
  }
  // Match states.
  g.mode = 'match'; g.rival = RIVALS[2]; g.score = [4, 3]; g.end = 3;
  g.endScores = ['2–0', '0–3']; g.hammer = 0; g.thrown = [5, 6]; g.turnTeam = 0;
  const house = [
    [0, 992, 348], [1, 1038, 392], [0, 946, 404], [1, 1002, 288],
    [0, 1092, 326], [1, 922, 318], [0, 1058, 452], [1, 812, 356], [0, 768, 434],
  ];
  g.stones = house.map(([team, x, y]) => { const s = makeStone(team, x, y); s.angle = x * 0.011; return s; });
  refreshLabels();
  if (name === 'aim') {
    g.state = 'aim'; g.aimAngle = -0.045; g.weightNorm = 0.44; g.turn = 1;
    g.mouse = { x: 1006, y: 322 };
    g.hint = 'Aim with mouse · click to deliver';
  } else { // cover: stone running into the house, brooms working
    const running = makeStone(0, 688, 386);
    running.turn = 1; running.angle = 0.9; running.moving = true;
    g.stones.push(running);
    g.delivered = running; g.state = 'sliding'; g.sweeping = true; g.sweep = 0.88;
    g.trail = [];
    for (let i = 0; i <= 26; i++) {
      const t = i / 26;
      g.trail.push({ x: 196 + t * 492, y: 360 + Math.sin(t * 2.4) * 16 + t * 26 });
    }
    g.hint = 'Mash SPACE to sweep';
    for (let i = 0; i < 26; i++) brushPuff(688 + (rng() - 0.5) * 60, 386 + (rng() - 0.5) * 30);
  }
}

dressMenuHouse();
refreshLabels();
if (shotMode) stageShot(shotMode);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
