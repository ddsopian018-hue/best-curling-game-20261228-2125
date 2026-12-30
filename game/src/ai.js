// ai.js — the rival skip. Reads the house, names a plan (draw, guard,
// take-out, freeze, raise), then searches aim/weight/turn combinations with
// the shared physics simulation and picks the shot that best serves the
// plan. Difficulty is honest error added to the chosen shot, never a
// different physics.

import { SHEET, simulateShot, scoreEnd, distToButton, inHouse, weightForDistance } from './physics.js';

export const RIVALS = [
  { name: 'Pippa “Pebble” Novak', style: 'Draw artist', error: 0.030, aggression: 0.35 },
  { name: 'Old Man Harrow', style: 'Take-out merchant', error: 0.022, aggression: 0.8 },
  { name: 'Captain Sleet', style: 'Ice-cold tactician', error: 0.014, aggression: 0.55 },
  { name: 'Marta the Metronome', style: 'Never misses weight', error: 0.018, aggression: 0.45 },
];

// How good is this house for `team`? Counting stones dominate, then shot
// stone, then guards that protect something.
export function houseValue(stones, team) {
  const result = scoreEnd(stones);
  let value = 0;
  if (result.team === team) value += result.points * 100;
  else if (result.team !== -1) value -= result.points * 100;
  for (const s of stones) {
    if (s.out) continue;
    const d = distToButton(s);
    const mine = s.team === team;
    if (inHouse(s)) value += (mine ? 1 : -1) * Math.max(0, 40 - d * 0.22);
    else if (s.x > SHEET.hogX && s.x < SHEET.buttonX - 60 && Math.abs(s.y - SHEET.centerY) < 120) {
      value += mine ? 6 : -6; // a guard in front of the house
    }
  }
  return value;
}

function candidateShots(stones, team, rival) {
  const shots = [];
  const opponents = stones.filter(s => !s.out && s.team !== team && inHouse(s))
    .sort((a, b) => distToButton(a) - distToButton(b));
  const mine = stones.filter(s => !s.out && s.team === team && inHouse(s))
    .sort((a, b) => distToButton(a) - distToButton(b));
  const add = (label, targetX, targetY, extraWeight, turn) => {
    const dx = targetX - SHEET.hackX, dy = targetY - SHEET.centerY;
    const dist = Math.hypot(dx, dy);
    shots.push({ label, angle: Math.atan2(dy, dx), weight: weightForDistance(dist) + extraWeight, turn });
  };
  // Draws to the button and to either side of it, both turns.
  for (const turn of [-1, 1]) {
    add('Draw to the button', SHEET.buttonX, SHEET.buttonY, 0, turn);
    add('Draw top four-foot', SHEET.buttonX - 46, SHEET.buttonY + 30 * turn, 0, turn);
    add('Corner guard', SHEET.buttonX - 190, SHEET.buttonY + 118 * turn, 0, turn);
    add('Centre guard', SHEET.buttonX - 205, SHEET.centerY + 26 * turn, 0, turn);
  }
  // Take-outs and freezes on the opponent's best stones.
  for (const target of opponents.slice(0, 3)) {
    for (const turn of [-1, 1]) {
      add('Take-out', target.x, target.y, 150 + rival.aggression * 90, turn);
      add('Hit and roll', target.x, target.y, 95, turn);
      add('Freeze', target.x - 40, target.y, 0, turn);
    }
  }
  // Raise our own guard in, or draw behind it.
  for (const guard of stones.filter(s => !s.out && s.team === team && !inHouse(s) && s.x > SHEET.hogX)) {
    add('Raise the guard', guard.x, guard.y, 70, guard.y < SHEET.centerY ? 1 : -1);
  }
  if (mine.length && opponents.length === 0) {
    add('Bury another', SHEET.buttonX + 30, SHEET.buttonY - 34, 0, 1);
  }
  return shots;
}

// Choose and return {label, angle, weight, turn} for the rival's delivery.
// `stonesLeft` includes this stone; with the hammer the rival plays safe.
export function chooseShot(stones, team, rival, stonesLeft, rng) {
  const candidates = candidateShots(stones, team, rival);
  let best = null;
  for (const c of candidates) {
    // The rival sweeps a draw home but lets a take-out run.
    const sweepPlan = c.label.includes('Draw') || c.label.includes('guard') || c.label === 'Freeze'
      ? (t, shot) => (shot.x > SHEET.hogX ? 0.55 : 0.15)
      : null;
    const sim = simulateShot(stones, team, c.angle, c.weight, c.turn, sweepPlan);
    let value = houseValue(sim.stones, team);
    if (stonesLeft === 1 && scoreEnd(sim.stones).team === team) value += 25; // hammer conversion
    if (!best || value > best.value) best = { ...c, value };
  }
  // Honest execution error, scaled by difficulty.
  const err = rival.error;
  best.angle += (rng() * 2 - 1) * err * 0.16;
  best.weight *= 1 + (rng() * 2 - 1) * err;
  return best;
}
