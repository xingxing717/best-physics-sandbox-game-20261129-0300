// world.js — the state of one play field: its bodies, its gravity, the pointer's grip, and
// the spawn tools that drop new pieces into it. Rendering and rules live elsewhere; this
// file only keeps the world and steps it.

import { BALL_RADIUS, COLORS, CRATE_SIZE, GROUND_Y, MAX_BODIES, PLANK, RAMP, SOLVER_ITERATIONS, STAGE, SUBSTEPS } from './config.js';
import { makeBox, makeCircle, stepPhysics, wake, wakeAll } from './physics.js';

export function createWorld() {
  return {
    bodies: [],
    gravity: { x: 0, y: 900 },
    gravityDir: 'down',
    gravityStrength: 900,
    time: 0,
    /** The pointer's grip: { body, lx, ly, x, y } — local anchor plus target point. */
    mouse: null,
  };
}

/** The floor and the two side walls: static bodies every scene stands on. */
export function buildBounds(world) {
  world.bodies.length = 0;
  const ground = makeBox(STAGE.width / 2, GROUND_Y + 14, STAGE.width + 480, 28, {
    isStatic: true, kind: 'ground', color: COLORS.ground, fric: 0.9, rest: 0.05,
  });
  const left = makeBox(-14, STAGE.height / 2, 28, STAGE.height * 2, { isStatic: true, kind: 'wall', fric: 0.4 });
  const right = makeBox(STAGE.width + 14, STAGE.height / 2, 28, STAGE.height * 2, { isStatic: true, kind: 'wall', fric: 0.4 });
  world.bodies.push(ground, left, right);
}

export function addBody(world, body) {
  if (world.bodies.length >= MAX_BODIES + 3) return null;
  world.bodies.push(body);
  return body;
}

export function removeBody(world, body) {
  const index = world.bodies.indexOf(body);
  if (index !== -1) world.bodies.splice(index, 1);
  if (world.mouse && world.mouse.body === body) world.mouse = null;
}

/** Everything the player dropped in, leaving the floor and walls standing. */
export function clearDynamic(world) {
  world.bodies = world.bodies.filter((b) => b.kind === 'ground' || b.kind === 'wall');
  world.mouse = null;
}

export function dynamicBodies(world) {
  return world.bodies.filter((b) => !b.isStatic);
}

// ---- the spawn tools ----

export function spawnCrate(world, x, y, size = CRATE_SIZE) {
  return addBody(world, makeBox(x, y, size, size, { kind: 'crate', color: COLORS.crate, fric: 0.65, rest: 0.1 }));
}

export function spawnBall(world, x, y, r = BALL_RADIUS) {
  return addBody(world, makeCircle(x, y, r, { kind: 'ball', color: COLORS.ball, fric: 0.35, rest: 0.55 }));
}

export function spawnPlank(world, x, y, angle = 0) {
  return addBody(world, makeBox(x, y, PLANK.width, PLANK.height, {
    kind: 'plank', color: COLORS.plank, fric: 0.5, rest: 0.1, angle, density: 0.85,
  }));
}

/** A ramp is a static slab: things slide and roll off it, it never moves. */
export function spawnRamp(world, x, y, angle) {
  return addBody(world, makeBox(x, y, RAMP.width, RAMP.height, {
    isStatic: true, kind: 'ramp', color: COLORS.ramp, fric: 0.25, rest: 0.2, angle,
  }));
}

export function setGravity(world, dir, strength) {
  world.gravityDir = dir;
  world.gravityStrength = strength;
  const s = strength;
  world.gravity =
    dir === 'down' ? { x: 0, y: s } :
    dir === 'up' ? { x: 0, y: -s } :
    dir === 'left' ? { x: -s, y: 0 } :
    dir === 'right' ? { x: s, y: 0 } :
    { x: 0, y: 0 };
  wakeAll(world.bodies);
}

/** The topmost body under the point, or null: what a click grabs or erases. */
export function bodyAt(world, x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (b.kind === 'ground' || b.kind === 'wall') continue;
    if (b.shape === 'circle') {
      if (Math.hypot(x - b.x, y - b.y) <= b.r + 2) return b;
    } else {
      const c = Math.cos(b.angle);
      const s = Math.sin(b.angle);
      const dx = x - b.x;
      const dy = y - b.y;
      const lx = dx * c + dy * s;
      const ly = -dx * s + dy * c;
      if (Math.abs(lx) <= b.hw + 2 && Math.abs(ly) <= b.hh + 2) return b;
    }
  }
  return null;
}

/**
 * The pointer's grip acts like a stiff spring on the held body: each substep the body's
 * velocity is pulled toward whatever carries its anchor to the pointer, so a slow drag
 * places a piece gently and a fast flick throws it.
 */
function applyMouseJoint(world) {
  const m = world.mouse;
  if (!m) return;
  const b = m.body;
  if (b.isStatic) return;
  wake(b);
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  const ax = b.x + m.lx * c - m.ly * s;
  const ay = b.y + m.lx * s + m.ly * c;
  const k = 16;
  let vx = (m.x - ax) * k;
  let vy = (m.y - ay) * k;
  const speed = Math.hypot(vx, vy);
  const max = 1700;
  if (speed > max) { vx = (vx / speed) * max; vy = (vy / speed) * max; }
  b.vx = vx;
  b.vy = vy;
  b.va *= 0.72;
}

export function stepWorld(world, dt) {
  const sub = dt / SUBSTEPS;
  for (let i = 0; i < SUBSTEPS; i++) {
    applyMouseJoint(world);
    stepPhysics(world.bodies, world.gravity, sub, SOLVER_ITERATIONS);
  }
  world.time += dt;
}
