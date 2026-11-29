// challenge.js — the Tower Trial: three levels of stacking against the clock. Reach the
// gold line with any piece and hold something above it for three seconds to clear the
// level; run out of time and the level is lost. Also holds the autopilot's building plan,
// which the demo and the end screenshot use to win level 1 the honest way — piece by piece
// through the same spawn tools the player gets.

import { CRATE_SIZE, GROUND_Y } from './config.js';
import { topY } from './physics.js';
import { clearDynamic } from './world.js';

export const HOLD_SECONDS = 3;

export const LEVELS = [
  { name: 'Level 1 · First Stack', target: 200, time: 90, boxes: 8, planks: 2 },
  { name: 'Level 2 · Higher Calling', target: 250, time: 100, boxes: 10, planks: 2 },
  { name: 'Level 3 · Skyline', target: 300, time: 115, boxes: 12, planks: 3 },
];

/** Where the tower stands in every level: the middle of the field. */
export const TOWER_X = 640;

export function createChallenge() {
  return {
    levelIndex: 0,
    /** idle | playing | won | lost | champion */
    phase: 'idle',
    timeLeft: 0,
    hold: 0,
    score: 0,
    pieces: { box: 0, plank: 0 },
    lastGain: 0,
  };
}

export function startLevel(world, ch, index) {
  ch.levelIndex = index;
  const level = LEVELS[index];
  clearDynamic(world);
  ch.phase = 'playing';
  ch.timeLeft = level.time;
  ch.hold = 0;
  ch.pieces = { box: level.boxes, plank: level.planks };
}

export function levelTargetY(ch) {
  return GROUND_Y - LEVELS[ch.levelIndex].target;
}

/** The tallest reach of anything the player has placed, in pixels above the floor. */
export function towerHeight(world) {
  let height = 0;
  for (const b of world.bodies) {
    if (b.isStatic) continue;
    height = Math.max(height, GROUND_Y - topY(b));
  }
  return height;
}

export function tickChallenge(world, ch, dt) {
  if (ch.phase !== 'playing') return;
  ch.timeLeft -= dt;
  const level = LEVELS[ch.levelIndex];
  if (towerHeight(world) >= level.target) {
    ch.hold += dt;
    if (ch.hold >= HOLD_SECONDS) {
      ch.phase = ch.levelIndex === LEVELS.length - 1 ? 'champion' : 'won';
      ch.lastGain = 1000 + Math.ceil(ch.timeLeft) * 10 + (ch.pieces.box + ch.pieces.plank) * 40;
      ch.score += ch.lastGain;
      return;
    }
  } else {
    ch.hold = Math.max(0, ch.hold - dt * 2);
  }
  if (ch.timeLeft <= 0) {
    ch.timeLeft = 0;
    ch.phase = 'lost';
  }
}

/**
 * The autopilot's plan for a level: a two-wide column of crates, layer by layer, each
 * dropped a few pixels above its rest so it lands softly. Layers needed are exactly the
 * crates the level hands out, so a finished plan always crosses the line.
 */
export function towerPlan(levelIndex) {
  const level = LEVELS[levelIndex];
  const size = CRATE_SIZE;
  const layers = Math.ceil((level.target + 8) / size);
  const plan = [];
  for (let layer = 0; layer < layers; layer++) {
    const restY = GROUND_Y - size / 2 - layer * size;
    plan.push({ tool: 'box', x: TOWER_X - size / 2 - 1, y: restY - 5 });
    plan.push({ tool: 'box', x: TOWER_X + size / 2 + 1, y: restY - 5 });
  }
  return plan.slice(0, level.boxes);
}
