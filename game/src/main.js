// main.js — the boot and the state machine: title and play screens, sandbox and Tower
// Trial modes, the toolbar's actions, and the fixed-step loop. It also stages the
// ?shot= scenes (frozen frames for the maker's screenshots) and the ?demo=challenge
// autopilot run (the scripted playthrough).

import { FIELD, GRAVITY_DEFAULT, STAGE, STEP, TOOLS } from './config.js';
import { createChallenge, startLevel, tickChallenge, towerPlan } from './challenge.js';
import { attachInput } from './input.js';
import { drawScene } from './render.js';
import { buildShowcase, stageShot } from './shots.js';
import {
  bodyAt, buildBounds, clearDynamic, createWorld, removeBody, setGravity,
  spawnBall, spawnCrate, spawnPlank, spawnRamp, stepWorld,
} from './world.js';

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const demoMode = params.get('demo');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const world = createWorld();
setGravity(world, 'down', GRAVITY_DEFAULT);

const app = {
  world,
  challenge: createChallenge(),
  mode: 'sandbox',
  screen: 'title',
  tool: 'grab',
  rampAngle: -0.32,
  paused: false,
  pointer: { x: 0, y: 0, inside: false },
  pressButton, setGravityStrength, fieldDown, fieldMove, fieldUp, pressKey,
};
window.__game = app;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  canvas.dataset.dpr = String(dpr);
}
window.addEventListener('resize', resize);
resize();

function describeStatus() {
  const ch = app.challenge;
  if (app.mode === 'challenge') {
    if (ch.phase === 'won') return `Toppleworks: Tower Trial level ${ch.levelIndex + 1} complete. Score ${ch.score}.`;
    if (ch.phase === 'champion') return `Toppleworks: Tower Trial champion — all levels complete. Score ${ch.score}.`;
    if (ch.phase === 'lost') return `Toppleworks: Tower Trial level ${ch.levelIndex + 1} failed, time up. Score ${ch.score}.`;
    if (ch.phase === 'playing') return `Toppleworks: Tower Trial level ${ch.levelIndex + 1} playing. Score ${ch.score}.`;
  }
  return 'Toppleworks: physics sandbox.';
}

let lastStatus = '';
function updateStatus() {
  const text = describeStatus();
  if (text !== lastStatus) {
    lastStatus = text;
    statusEl.textContent = text;
  }
}

// ---- toolbar and field actions ----

function pressButton(id) {
  if (id === 'mode-sandbox') {
    app.mode = 'sandbox';
    app.challenge.phase = 'idle';
    app.screen = 'play';
    clearDynamic(world);
  } else if (id === 'mode-challenge') {
    app.mode = 'challenge';
    app.challenge.score = 0;
    startLevel(world, app.challenge, 0);
    app.screen = 'play';
  } else if (id.startsWith('tool-')) {
    app.tool = id.slice(5);
  } else if (id.startsWith('grav-')) {
    setGravity(world, id.slice(5), world.gravityStrength);
  } else if (id === 'pause') {
    if (app.screen === 'play') app.paused = !app.paused;
  } else if (id === 'step') {
    if (app.paused) singleStep();
  } else if (id === 'clear') {
    if (app.mode === 'challenge') startLevel(world, app.challenge, app.challenge.levelIndex);
    else clearDynamic(world);
  }
  updateStatus();
}

function setGravityStrength(value) {
  setGravity(world, world.gravityDir, value);
}

function singleStep() {
  stepWorld(world, STEP);
  if (app.mode === 'challenge') tickChallenge(world, app.challenge, STEP);
  updateStatus();
}

function fieldDown(x, y) {
  if (app.screen === 'title') {
    app.screen = 'play';
    return;
  }
  const ch = app.challenge;
  if (app.mode === 'challenge' && ch.phase !== 'playing' && ch.phase !== 'idle') {
    if (ch.phase === 'won') startLevel(world, ch, ch.levelIndex + 1);
    else if (ch.phase === 'lost') startLevel(world, ch, ch.levelIndex);
    else if (ch.phase === 'champion') {
      ch.phase = 'idle';
      ch.score = 0;
      app.mode = 'sandbox';
      app.screen = 'title';
      buildShowcase(world);
    }
    updateStatus();
    return;
  }
  if (app.paused) return;
  const cx = Math.max(30, Math.min(STAGE.width - 30, x));
  const cy = Math.max(FIELD.top + 12, Math.min(680, y));
  if (app.tool === 'grab') {
    const body = bodyAt(world, x, y);
    if (body && !body.isStatic) {
      const c = Math.cos(body.angle);
      const s = Math.sin(body.angle);
      const dx = x - body.x;
      const dy = y - body.y;
      world.mouse = { body, lx: dx * c + dy * s, ly: -dx * s + dy * c, x, y };
    }
  } else if (app.tool === 'erase') {
    const body = bodyAt(world, x, y);
    if (body) removeBody(world, body);
  } else if (app.tool === 'box') {
    if (app.mode === 'challenge') {
      if (ch.pieces.box <= 0) return;
      ch.pieces.box -= 1;
    }
    spawnCrate(world, cx, cy);
  } else if (app.tool === 'plank') {
    if (app.mode === 'challenge') {
      if (ch.pieces.plank <= 0) return;
      ch.pieces.plank -= 1;
    }
    spawnPlank(world, cx, cy);
  } else if (app.tool === 'ball') {
    if (app.mode === 'challenge') return;
    spawnBall(world, cx, cy);
  } else if (app.tool === 'ramp') {
    if (app.mode === 'challenge') return;
    spawnRamp(world, cx, cy, app.rampAngle);
  }
}

function fieldMove(x, y) {
  if (world.mouse) {
    world.mouse.x = x;
    world.mouse.y = y;
  }
}

function fieldUp() {
  world.mouse = null;
}

function pressKey(key) {
  if (key === ' ') {
    if (app.screen === 'play') app.paused = !app.paused;
  } else if (key === '.') {
    if (app.paused) singleStep();
  } else if (key === 'c' || key === 'C') {
    pressButton('clear');
  } else if (key === 'r' || key === 'R') {
    app.rampAngle += Math.PI / 12;
    if (app.rampAngle > 0.65) app.rampAngle = -0.65;
  } else if (key === 'g' || key === 'G') {
    const dirs = ['down', 'left', 'up', 'right', 'zero'];
    const next = dirs[(dirs.indexOf(world.gravityDir) + 1) % dirs.length];
    setGravity(world, next, world.gravityStrength);
  } else if (key === 'Escape') {
    app.screen = 'title';
    if (app.mode === 'sandbox') buildShowcase(world);
  } else if (key >= '1' && key <= '6') {
    app.tool = TOOLS[Number(key) - 1];
  }
  updateStatus();
}

// ---- the demo: an autopilot that plays the Tower Trial through the real rules ----

const demo = { plan: null, index: 0, wait: 0 };
function startDemo() {
  app.mode = 'challenge';
  app.screen = 'play';
  app.challenge.score = 0;
  startLevel(world, app.challenge, 0);
  demo.plan = towerPlan(0);
  demo.index = 0;
  demo.wait = 0.4;
}

function demoTick(dt) {
  if (!demo.plan || app.challenge.phase !== 'playing') return;
  demo.wait -= dt;
  if (demo.wait <= 0 && demo.index < demo.plan.length) {
    const piece = demo.plan[demo.index++];
    if (app.challenge.pieces.box > 0) {
      app.challenge.pieces.box -= 1;
      spawnCrate(world, piece.x, piece.y);
    }
    demo.wait = 0.55;
  }
}

// ---- boot and the main loop ----

buildBounds(world);
if (shotName) {
  stageShot(shotName, app);
} else if (demoMode === 'challenge') {
  startDemo();
} else {
  buildShowcase(world);
}
attachInput(canvas, app);
updateStatus();

let last = performance.now();
let acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const scale = Math.min(canvas.width / STAGE.width, canvas.height / STAGE.height);
  const ox = (canvas.width - STAGE.width * scale) / 2;
  const oy = (canvas.height - STAGE.height * scale) / 2;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b0f18';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, ox, oy);
  if (shotName) {
    drawScene(ctx, app);
    if (!window.__shotReady) {
      window.__shotReady = true;
      updateStatus();
    }
    return;
  }
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.1) dt = 0.1;
  acc += dt;
  while (acc >= STEP) {
    acc -= STEP;
    if (app.screen === 'title') {
      stepWorld(world, STEP);
    } else if (!app.paused) {
      if (demoMode === 'challenge') demoTick(STEP);
      stepWorld(world, STEP);
      if (app.mode === 'challenge') tickChallenge(world, app.challenge, STEP);
    }
  }
  updateStatus();
  drawScene(ctx, app);
}
requestAnimationFrame(frame);
