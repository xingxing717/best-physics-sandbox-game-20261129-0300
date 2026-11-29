// shots.js — the staged scenes behind ?shot=start|play|end and the showcase backdrop the
// title screen stands in front of. Every scene is built from the real spawn tools and
// stepped forward a fixed number of steps, so the same seed always gives the same frame:
// the screenshots are renders of the game itself, never arranged by hand.

import { GROUND_Y, STEP } from './config.js';
import { HOLD_SECONDS, LEVELS, startLevel, tickChallenge, towerPlan } from './challenge.js';
import { makeCircle } from './physics.js';
import { addBody, buildBounds, clearDynamic, spawnBall, spawnCrate, spawnPlank, spawnRamp, stepWorld } from './world.js';

/**
 * A little castle scene for the sandbox: two crate towers with a plank roof and a ball on
 * top, a ramp with a ball resting on it, and a few loose pieces — the sandbox at rest,
 * one nudge away from chaos.
 */
export function buildShowcase(world) {
  buildBounds(world);
  clearDynamic(world);
  // The castle, right of centre, clear of the title panel.
  for (let layer = 0; layer < 3; layer++) {
    spawnCrate(world, 1006, GROUND_Y - 26 - layer * 52);
    spawnCrate(world, 1138, GROUND_Y - 26 - layer * 52);
  }
  spawnPlank(world, 1072, GROUND_Y - 3 * 52 - 8);
  spawnCrate(world, 1072, GROUND_Y - 3 * 52 - 8 - 33);
  spawnBall(world, 1072, GROUND_Y - 3 * 52 - 8 - 66 - 20);
  // A ramp on the left with a ball part-way down it.
  spawnRamp(world, 268, GROUND_Y - 42, 0.30);
  const rampBall = spawnBall(world, 226, GROUND_Y - 108);
  rampBall.vx = 55;
  // Loose pieces waiting to be played with.
  spawnCrate(world, 420, GROUND_Y - 26);
  spawnCrate(world, 420, GROUND_Y - 78);
  spawnCrate(world, 474, GROUND_Y - 26);
  spawnPlank(world, 560, GROUND_Y - 60, 0.5);
  spawnBall(world, 620, GROUND_Y - 20);
}

function runSteps(world, steps, ch) {
  for (let i = 0; i < steps; i++) {
    stepWorld(world, STEP);
    if (ch) tickChallenge(world, ch, STEP);
  }
}

/**
 * Run the challenge autopilot: place the plan's pieces one at a time through the spawn
 * tools, stepping between placements so each lands before the next drops. Returns when
 * the level is won or the step budget runs out.
 */
export function runAutopilot(world, ch, maxSteps = 60 * 60) {
  const plan = towerPlan(ch.levelIndex);
  let index = 0;
  let wait = 0;
  let steps = 0;
  while (steps < maxSteps && ch.phase === 'playing') {
    if (index < plan.length && wait <= 0) {
      const piece = plan[index++];
      spawnCrate(world, piece.x, piece.y);
      ch.pieces.box = Math.max(0, ch.pieces.box - 1);
      wait = 48;
    }
    runSteps(world, 1, ch);
    wait -= 1;
    steps += 1;
  }
  return ch.phase;
}

/** Set the app to the named scene. Any name but play/end is the start scene. */
export function stageShot(name, app) {
  const { world, challenge } = app;
  if (name === 'play') {
    app.mode = 'challenge';
    app.screen = 'play';
    buildBounds(world);
    startLevel(world, challenge, 0);
    // The full tower stands; a heavy ball is already rolling at its base. Freeze
    // mid-collapse, with the tower coming down and crates in the air.
    const plan = towerPlan(0);
    for (const piece of plan) {
      spawnCrate(world, piece.x, piece.y + 3);
      challenge.pieces.box -= 1;
    }
    runSteps(world, 42, challenge);
    const ball = addBody(world, makeCircle(292, 646, 30, { kind: 'ball', color: '#d84f3a', density: 4, rest: 0.25 }));
    ball.vx = 820;
    runSteps(world, 37, challenge);
    challenge.timeLeft = 61.4;
    challenge.hold = 0;
    return;
  }
  if (name === 'end') {
    app.mode = 'challenge';
    app.screen = 'play';
    buildBounds(world);
    startLevel(world, challenge, 0);
    runAutopilot(world, challenge);
    // A few settling steps so the settlement screen stands over a calm, finished tower.
    runSteps(world, 20, challenge);
    return;
  }
  app.mode = 'sandbox';
  app.screen = 'title';
  buildShowcase(world);
  const ball = spawnBall(world, 150, 240);
  ball.vx = 130;
  runSteps(world, 52);
}

export { HOLD_SECONDS, LEVELS };
