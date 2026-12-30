// render.js — all drawing: the pebbled ice sheet from above, painted house
// rings, granite stones with team handles, brush trails and brooms, the
// scoreboard with end/hammer/score, menus, banners and particles.

import { SHEET, distToButton } from './physics.js';

export const W = 1280, H = 720;
export const TEAM = [
  { name: 'You', short: 'YOU', color: '#e63946', dark: '#9d1c28', light: '#ff8fa0' },
  { name: 'Rival', short: 'RIV', color: '#1d6fd1', dark: '#0f3f7d', light: '#7db9f2' },
];

// Deterministic ice texture so every frame (and screenshot) matches.
const pebbles = [];
{
  let seed = 1234567;
  const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let i = 0; i < 2600; i++) {
    pebbles.push({ x: SHEET.left + rand() * (SHEET.right - SHEET.left), y: SHEET.top + rand() * (SHEET.bottom - SHEET.top), r: 0.7 + rand() * 1.7, a: 0.05 + rand() * 0.13 });
  }
}

export const particles = [];
export function burst(x, y, color, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, v = (0.3 + Math.random() * 0.7) * speed;
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.5, t: 0, color, r: 1.5 + Math.random() * 2.5 });
  }
}
export function brushPuff(x, y) {
  particles.push({ x: x + (Math.random() - 0.5) * 26, y: y + (Math.random() - 0.5) * 10, vx: 30 + Math.random() * 40, vy: (Math.random() - 0.5) * 30, life: 0.45, t: 0, color: 'rgba(255,255,255,0.85)', r: 2 + Math.random() * 3 });
}
export function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]; p.t += dt;
    if (p.t >= p.life) { particles.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92;
  }
}
function drawParticles(ctx) {
  for (const p of particles) {
    ctx.globalAlpha = 1 - p.t / p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawSheet(ctx, time) {
  // Rink boards and surround.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#12283f'); bg.addColorStop(1, '#0a1828');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#1b3a57';
  roundRect(ctx, SHEET.left - 26, SHEET.top - 26, SHEET.right - SHEET.left + 52, SHEET.bottom - SHEET.top + 52, 22); ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,90,0.55)'; ctx.lineWidth = 3;
  roundRect(ctx, SHEET.left - 26, SHEET.top - 26, SHEET.right - SHEET.left + 52, SHEET.bottom - SHEET.top + 52, 22); ctx.stroke();

  // Ice with a soft sheen sweeping slowly across.
  const ice = ctx.createLinearGradient(SHEET.left, SHEET.top, SHEET.right, SHEET.bottom);
  ice.addColorStop(0, '#eef6fb'); ice.addColorStop(0.5, '#dcecf6'); ice.addColorStop(1, '#cfe3f2');
  ctx.fillStyle = ice;
  ctx.fillRect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);
  ctx.save();
  ctx.beginPath(); ctx.rect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top); ctx.clip();
  const sheenX = SHEET.left + ((time * 26) % (SHEET.right - SHEET.left + 500)) - 250;
  const sheen = ctx.createLinearGradient(sheenX - 160, 0, sheenX + 160, 0);
  sheen.addColorStop(0, 'rgba(255,255,255,0)'); sheen.addColorStop(0.5, 'rgba(255,255,255,0.20)'); sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen; ctx.fillRect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);
  ctx.fillStyle = '#ffffff';
  for (const p of pebbles) { ctx.globalAlpha = p.a; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }
  ctx.globalAlpha = 1;

  // House rings: 12-foot blue, 8-foot white, 4-foot red, button white.
  const rings = [
    [SHEET.houseR, '#2b6cb0'], [SHEET.houseR * 0.66, '#f4f9fd'],
    [SHEET.houseR * 0.36, '#c53030'], [15, '#f4f9fd'],
  ];
  for (const [r, color] of rings) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(SHEET.buttonX, SHEET.buttonY, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(20,50,80,0.35)'; ctx.lineWidth = 1.5;
  for (const [r] of rings) { ctx.beginPath(); ctx.arc(SHEET.buttonX, SHEET.buttonY, r, 0, Math.PI * 2); ctx.stroke(); }

  // Lines: centre, tee, hog, back, hack.
  ctx.strokeStyle = 'rgba(30,70,110,0.5)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(SHEET.left, SHEET.centerY); ctx.lineTo(SHEET.right, SHEET.centerY); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(SHEET.teeX, SHEET.top); ctx.lineTo(SHEET.teeX, SHEET.bottom); ctx.stroke();
  ctx.strokeStyle = '#c53030'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(SHEET.hogX, SHEET.top); ctx.lineTo(SHEET.hogX, SHEET.bottom); ctx.stroke();
  ctx.strokeStyle = 'rgba(30,70,110,0.65)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(SHEET.backX, SHEET.top); ctx.lineTo(SHEET.backX, SHEET.bottom); ctx.stroke();
  // Hack: two footholds.
  ctx.fillStyle = '#33475e';
  roundRect(ctx, SHEET.hackX - 26, SHEET.centerY - 30, 34, 13, 5); ctx.fill();
  roundRect(ctx, SHEET.hackX - 26, SHEET.centerY + 17, 34, 13, 5); ctx.fill();
  ctx.restore();

  // Line labels a skip would call out.
  ctx.fillStyle = 'rgba(23,54,84,0.75)';
  ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('HOG LINE', SHEET.hogX, SHEET.top + 20);
  ctx.fillText('TEE', SHEET.teeX, SHEET.top + 20);
  ctx.fillText('BACK LINE', SHEET.backX, SHEET.top + 20);
  ctx.fillText('HACK', SHEET.hackX, SHEET.bottom - 12);
  ctx.fillStyle = 'rgba(23,54,84,0.45)';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('FREE GUARD ZONE', (SHEET.hogX + SHEET.buttonX - SHEET.houseR) / 2, SHEET.bottom - 12);
}

export function drawStone(ctx, s, opts = {}) {
  const team = TEAM[s.team];
  ctx.save();
  ctx.translate(s.x, s.y);
  // Contact shadow.
  ctx.fillStyle = 'rgba(15,40,66,0.28)';
  ctx.beginPath(); ctx.ellipse(3, 5, SHEET.stoneR + 1, SHEET.stoneR - 2, 0, 0, Math.PI * 2); ctx.fill();
  // Granite body with a polished running band.
  const body = ctx.createRadialGradient(-6, -7, 3, 0, 0, SHEET.stoneR + 2);
  body.addColorStop(0, '#8d99a6'); body.addColorStop(0.65, '#5d6a77'); body.addColorStop(1, '#3c4652');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(0, 0, SHEET.stoneR, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(230,240,248,0.75)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(0, 0, SHEET.stoneR - 3.2, 0, Math.PI * 2); ctx.stroke();
  // Team handle, rotated by the stone's turn so curl reads visually.
  ctx.rotate(s.angle || 0);
  ctx.fillStyle = team.color;
  roundRect(ctx, -11, -4.5, 22, 9, 4.5); ctx.fill();
  ctx.fillStyle = team.dark;
  ctx.beginPath(); ctx.arc(0, 0, 4.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.arc(-1.4, -1.4, 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (opts.counting) {
    ctx.strokeStyle = 'rgba(255,196,0,0.95)'; ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.arc(s.x, s.y, SHEET.stoneR + 6, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (opts.shotStone) {
    ctx.fillStyle = '#173654';
    ctx.font = '800 12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('SHOT', s.x, s.y - SHEET.stoneR - 9);
  }
}

// The broom working ahead of a swept stone, plus its fading brush trail.
export function drawBroom(ctx, x, y, effort, time) {
  if (effort <= 0.02) return;
  const sway = Math.sin(time * 26) * 13 * effort;
  ctx.save();
  ctx.translate(x + 30, y + sway);
  ctx.rotate(0.5 + Math.sin(time * 26) * 0.35 * effort);
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(34, -30); ctx.stroke();
  ctx.fillStyle = '#e8b13c';
  roundRect(ctx, -16, -4, 32, 10, 4); ctx.fill();
  ctx.strokeStyle = 'rgba(160,105,20,0.8)'; ctx.lineWidth = 1.6;
  for (let i = -14; i <= 14; i += 4) { ctx.beginPath(); ctx.moveTo(i, 5); ctx.lineTo(i - 2, 11); ctx.stroke(); }
  ctx.restore();
}

export function drawTrail(ctx, trail) {
  if (trail.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let i = 1; i < trail.length; i++) {
    const t = i / trail.length;
    ctx.strokeStyle = `rgba(255,255,255,${0.10 + t * 0.5})`;
    ctx.lineWidth = 4 + t * 15;
    ctx.beginPath(); ctx.moveTo(trail[i - 1].x, trail[i - 1].y); ctx.lineTo(trail[i].x, trail[i].y); ctx.stroke();
  }
  ctx.restore();
}

// Dotted preview of the opening stretch only — the rest is the skip's read.
export function drawAimPreview(ctx, path, turn) {
  ctx.save();
  for (let i = 2; i < path.length; i += 2) {
    const t = i / path.length;
    ctx.fillStyle = `rgba(23,54,84,${0.75 - t * 0.45})`;
    ctx.beginPath(); ctx.arc(path[i].x, path[i].y, 4.4 - t * 1.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// Top scoreboard: mode, end, hammer, score, stones remaining.
export function drawScoreboard(ctx, g) {
  ctx.save();
  ctx.fillStyle = 'rgba(9,26,44,0.92)';
  roundRect(ctx, 70, 14, 1140, 66, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,90,0.5)'; ctx.lineWidth = 2;
  roundRect(ctx, 70, 14, 1140, 66, 14); ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd65a';
  ctx.font = '900 27px system-ui, sans-serif';
  ctx.fillText('BUTTON & BROOM', 94, 46);
  ctx.fillStyle = '#bcd6ee';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillText(g.modeLabel, 94, 68);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText(`${g.score[0]} — ${g.score[1]}`, 640, 50);
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillStyle = TEAM[0].light; ctx.fillText(TEAM[0].short, 588, 50);
  ctx.fillStyle = TEAM[1].light; ctx.fillText(TEAM[1].short, 692, 50);
  ctx.fillStyle = '#bcd6ee'; ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText(g.endLabel, 640, 70);

  // Hammer marker + stones left, right side.
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd65a'; ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText(g.hammerLabel, 1186, 40);
  for (let team = 0; team < 2; team++) {
    for (let i = 0; i < 8; i++) {
      const x = 1010 + i * 22, y = 58 + team * 0; // single row, split below
      ctx.fillStyle = i < g.stonesLeft[team] ? TEAM[team].color : 'rgba(255,255,255,0.16)';
      ctx.beginPath(); ctx.arc(x, y + (team === 0 ? -6 : 8), 7, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

// Bottom control strip: weight meter, turn selector, context hint.
export function drawControls(ctx, g) {
  ctx.save();
  ctx.fillStyle = 'rgba(9,26,44,0.92)';
  roundRect(ctx, 70, 632, 1140, 74, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,90,0.4)'; ctx.lineWidth = 2;
  roundRect(ctx, 70, 632, 1140, 74, 14); ctx.stroke();

  // Weight meter with named zones a skip actually calls.
  const mx = 94, mw = 470;
  ctx.textAlign = 'left'; ctx.fillStyle = '#bcd6ee';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText('WEIGHT  (wheel / ↑ ↓)', mx, 654);
  const zones = [[0, 0.34, '#3f7fbf', 'GUARD'], [0.34, 0.62, '#37a05a', 'DRAW'], [0.62, 0.82, '#e0a52e', 'HIT'], [0.82, 1, '#c53030', 'PEEL']];
  for (const [a, b, color, label] of zones) {
    ctx.fillStyle = color;
    ctx.fillRect(mx + a * mw, 662, (b - a) * mw - 2, 20);
    ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.font = '800 11px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(label, mx + (a + b) / 2 * mw, 676);
  }
  const wx = mx + g.weightNorm * mw;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(wx, 656); ctx.lineTo(wx - 8, 644); ctx.lineTo(wx + 8, 644); ctx.closePath(); ctx.fill();
  ctx.fillRect(wx - 2, 662, 4, 20);

  // Turn selector.
  ctx.textAlign = 'left'; ctx.fillStyle = '#bcd6ee'; ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText('TURN  (A / D)', 610, 654);
  for (const [i, label] of [[-1, '⟲ IN-TURN'], [1, 'OUT-TURN ⟳']]) {
    const x = i < 0 ? 610 : 748;
    ctx.fillStyle = g.turn === i ? '#ffd65a' : 'rgba(255,255,255,0.14)';
    roundRect(ctx, x, 662, 128, 24, 8); ctx.fill();
    ctx.fillStyle = g.turn === i ? '#173654' : '#dbe9f6';
    ctx.font = '800 13px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(label, x + 64, 678);
  }

  // Sweep meter while a stone runs.
  if (g.sweeping) {
    ctx.textAlign = 'left'; ctx.fillStyle = '#ffd65a'; ctx.font = '900 15px system-ui, sans-serif';
    ctx.fillText('SWEEP!  mash SPACE', 920, 654);
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(920, 662, 250, 18);
    ctx.fillStyle = '#ffd65a'; ctx.fillRect(920, 662, 250 * g.sweep, 18);
  } else {
    ctx.textAlign = 'right'; ctx.fillStyle = '#dbe9f6'; ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText(g.hint, 1186, 676);
  }
  ctx.restore();
}

export function drawBanner(ctx, title, subtitle, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(7,20,36,0.72)';
  ctx.fillRect(0, 252, W, 190);
  ctx.fillStyle = '#ffd65a'; ctx.textAlign = 'center';
  ctx.font = '900 58px system-ui, sans-serif';
  ctx.fillText(title, W / 2, 340);
  ctx.fillStyle = '#e6f1fa'; ctx.font = '600 24px system-ui, sans-serif';
  ctx.fillText(subtitle, W / 2, 392);
  ctx.restore();
}

export function drawMenu(ctx, g, time) {
  drawSheet(ctx, time);
  // A dressed house behind the menu so the cover shot reads as curling.
  for (const s of g.menuStones) drawStone(ctx, s);
  ctx.save();
  ctx.fillStyle = 'rgba(7,20,36,0.66)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd65a';
  ctx.font = '900 84px system-ui, sans-serif';
  ctx.fillText('BUTTON & BROOM', W / 2, 138);
  ctx.fillStyle = '#e6f1fa'; ctx.font = '600 25px system-ui, sans-serif';
  ctx.fillText('Draws, guards, take-outs and the hammer — curling with a broom in your hand.', W / 2, 182);
  const cards = [
    ['MATCH vs RIVAL', '4 ends · hammer rules', 'Out-skip a named rival'],
    ['HOTSEAT 2P', '4 ends · pass and play', 'Red vs Blue, same sheet'],
    ['DRAW CHALLENGE', '10 stones · ring points', 'Chase the gold medal'],
    ['TAKEOUT CHALLENGE', '8 stones · clear the house', 'Combos pay double'],
  ];
  cards.forEach(([title, sub, note], i) => {
    const x = 110 + i * 272, y = 250;
    const hover = g.menuHover === i;
    ctx.fillStyle = hover ? 'rgba(255,214,90,0.96)' : 'rgba(16,44,72,0.95)';
    roundRect(ctx, x, y, 248, 196, 18); ctx.fill();
    ctx.strokeStyle = hover ? '#fff3c4' : 'rgba(255,210,90,0.55)'; ctx.lineWidth = 3;
    roundRect(ctx, x, y, 248, 196, 18); ctx.stroke();
    ctx.fillStyle = hover ? '#173654' : '#ffd65a';
    ctx.font = '900 24px system-ui, sans-serif';
    wrapTitle(ctx, title, x + 124, y + 62);
    ctx.fillStyle = hover ? '#2c4a68' : '#bcd6ee';
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText(sub, x + 124, y + 122);
    ctx.fillText(note, x + 124, y + 150);
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillText(`press ${i + 1}`, x + 124, y + 178);
  });
  ctx.fillStyle = '#bcd6ee'; ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText('Aim with the mouse · weight on the wheel or ↑↓ · turn with A/D · click to deliver · mash SPACE to sweep', W / 2, 512);
  ctx.fillText(`Rival on the sheet: ${g.rival.name} — ${g.rival.style}   ·   M mute · R restart end`, W / 2, 548);
  if (g.bestMedal) {
    ctx.fillStyle = '#ffd65a'; ctx.font = '800 19px system-ui, sans-serif';
    ctx.fillText(`Best Draw Challenge medal: ${g.bestMedal}`, W / 2, 592);
  }
  ctx.restore();
}

function wrapTitle(ctx, title, cx, y) {
  const words = title.split(' ');
  if (words.length <= 2) { ctx.fillText(title, cx, y); return; }
  ctx.fillText(words.slice(0, -1).join(' '), cx, y - 14);
  ctx.fillText(words[words.length - 1], cx, y + 16);
}

export { drawParticles, roundRect };
export function shotStoneOf(stones) {
  let best = null, bestD = Infinity;
  for (const s of stones) {
    if (s.out) continue;
    const d = distToButton(s);
    if (d < bestD) { bestD = d; best = s; }
  }
  return bestD <= SHEET.houseR + SHEET.stoneR ? best : null;
}
