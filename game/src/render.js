// render.js — everything the canvas shows: the workshop scene, the pieces, the toolbar,
// the challenge HUD and the title and settlement screens. It also owns the toolbar's
// layout, so the input code hit-tests exactly the buttons that are drawn.

import { BALL_RADIUS, COLORS, CRATE_SIZE, FIELD, GRAVITY_MAX, GRAVITY_MIN, GROUND_Y, PLANK, RAMP, STAGE, TOOL_LABELS, TOOLBAR_H, TOOLS } from './config.js';
import { LEVELS, levelTargetY, towerHeight } from './challenge.js';
import { corners } from './physics.js';

export const SLIDER = { x: 774, y: 24, w: 128, h: 8 };

/** The toolbar's buttons for the current state, in draw order. Input hit-tests this list. */
export function toolbarLayout(app) {
  const buttons = [];
  const add = (id, x, w, label, opts = {}) => buttons.push({ id, x, y: 8, w, h: 40, label, ...opts });
  add('mode-sandbox', 8, 80, 'Sandbox', { active: app.mode === 'sandbox' });
  add('mode-challenge', 92, 92, 'Challenge', { active: app.mode === 'challenge' });
  let x = 204;
  const widths = { grab: 56, box: 48, ball: 48, plank: 58, ramp: 56, erase: 56 };
  for (const tool of TOOLS) {
    let label = TOOL_LABELS[tool];
    let disabled = false;
    if (app.mode === 'challenge') {
      if (tool === 'box') { label = `Box ×${app.challenge.pieces.box}`; disabled = app.challenge.pieces.box <= 0; }
      if (tool === 'plank') { label = `Plank ×${app.challenge.pieces.plank}`; disabled = app.challenge.pieces.plank <= 0; }
      if (tool === 'ball' || tool === 'ramp') disabled = true;
    }
    add(`tool-${tool}`, x, widths[tool], label, { active: app.tool === tool, disabled });
    x += widths[tool] + 6;
  }
  const grav = [
    ['grav-down', '▼', 'down'],
    ['grav-left', '◀', 'left'],
    ['grav-right', '▶', 'right'],
    ['grav-up', '▲', 'up'],
    ['grav-zero', '0g', 'zero'],
  ];
  let gx = 576;
  for (const [id, label, dir] of grav) {
    add(id, gx, 34, label, { active: app.world.gravityDir === dir });
    gx += 38;
  }
  add('pause', 914, 58, app.paused ? 'Resume' : 'Pause');
  add('step', 978, 52, 'Step');
  add('clear', 1036, 56, 'Clear');
  return buttons;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawButton(ctx, b) {
  ctx.save();
  roundRect(ctx, b.x, b.y, b.w, b.h, 8);
  ctx.fillStyle = b.active ? COLORS.buttonActive : COLORS.button;
  ctx.fill();
  ctx.strokeStyle = COLORS.toolbarEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = b.disabled ? COLORS.buttonDim : COLORS.buttonText;
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
  ctx.restore();
}

function drawToolbar(ctx, app) {
  ctx.fillStyle = COLORS.toolbar;
  ctx.fillRect(0, 0, STAGE.width, TOOLBAR_H);
  ctx.fillStyle = COLORS.toolbarEdge;
  ctx.fillRect(0, TOOLBAR_H - 1, STAGE.width, 1);
  for (const b of toolbarLayout(app)) drawButton(ctx, b);
  // The gravity strength slider, between the direction arrows and the pause button.
  const strength = app.world.gravityStrength;
  const t = (strength - GRAVITY_MIN) / (GRAVITY_MAX - GRAVITY_MIN);
  ctx.fillStyle = COLORS.buttonDim;
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('GRAVITY', SLIDER.x, 18);
  roundRect(ctx, SLIDER.x, SLIDER.y, SLIDER.w, SLIDER.h, 4);
  ctx.fillStyle = COLORS.button;
  ctx.fill();
  roundRect(ctx, SLIDER.x, SLIDER.y, SLIDER.w * t, SLIDER.h, 4);
  ctx.fillStyle = COLORS.buttonActive;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(SLIDER.x + SLIDER.w * t, SLIDER.y + SLIDER.h / 2, 9, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.text;
  ctx.fill();
  ctx.fillStyle = COLORS.textDim;
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(`${Math.round(strength)}`, SLIDER.x + SLIDER.w + 8, SLIDER.y + 8);
  // The right-hand readout: pieces in play, and the score once a challenge is running.
  ctx.fillStyle = COLORS.textDim;
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'right';
  const pieces = app.world.bodies.filter((b) => !b.isStatic).length;
  const score = app.mode === 'challenge' ? ` · Score ${app.challenge.score}` : '';
  ctx.fillText(`${pieces} pieces${score}`, STAGE.width - 10, TOOLBAR_H / 2 + 4);
}

function drawBackground(ctx) {
  const grad = ctx.createLinearGradient(0, TOOLBAR_H, 0, STAGE.height);
  grad.addColorStop(0, COLORS.skyTop);
  grad.addColorStop(1, COLORS.skyBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, TOOLBAR_H, STAGE.width, STAGE.height - TOOLBAR_H);
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = FIELD.left; x <= FIELD.right; x += 40) { ctx.moveTo(x, FIELD.top); ctx.lineTo(x, GROUND_Y); }
  for (let y = FIELD.top; y <= GROUND_Y; y += 40) { ctx.moveTo(FIELD.left, y); ctx.lineTo(FIELD.right, y); }
  ctx.stroke();
}

function drawBody(ctx, b) {
  const speed = Math.hypot(b.vx, b.vy);
  if (!b.isStatic && speed > 260) {
    // Motion streaks: in a still frame, these are what say the piece is flying.
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (const off of [-10, 0, 10]) {
      const px = b.x + (-b.vy / speed) * off;
      const py = b.y + (b.vx / speed) * off;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - b.vx * 0.055, py - b.vy * 0.055);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  if (b.kind === 'ground') {
    ctx.fillStyle = COLORS.ground;
    ctx.fillRect(-b.hw, -b.hh, b.hw * 2, b.hh * 2);
    ctx.fillStyle = COLORS.groundEdge;
    ctx.fillRect(-b.hw, -b.hh, b.hw * 2, 5);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = -b.hw + 90; x < b.hw; x += 90) { ctx.moveTo(x, -b.hh + 6); ctx.lineTo(x, b.hh); }
    ctx.stroke();
  } else if (b.shape === 'circle') {
    const grad = ctx.createRadialGradient(-b.r * 0.35, -b.r * 0.35, b.r * 0.15, 0, 0, b.r);
    grad.addColorStop(0, '#f0836c');
    grad.addColorStop(0.55, COLORS.ball);
    grad.addColorStop(1, COLORS.ballDark);
    ctx.beginPath();
    ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = COLORS.ballDark;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-b.r, 0);
    ctx.lineTo(b.r, 0);
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.stroke();
  } else if (b.kind === 'crate') {
    const w = b.hw * 2;
    const h = b.hh * 2;
    roundRect(ctx, -b.hw, -b.hh, w, h, 4);
    ctx.fillStyle = COLORS.crate;
    ctx.fill();
    ctx.strokeStyle = COLORS.crateEdge;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = COLORS.crateBrace;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-b.hw + 4, -b.hh + 4);
    ctx.lineTo(b.hw - 4, b.hh - 4);
    ctx.moveTo(b.hw - 4, -b.hh + 4);
    ctx.lineTo(-b.hw + 4, b.hh - 4);
    ctx.stroke();
    ctx.strokeStyle = COLORS.crateEdge;
    ctx.lineWidth = 2;
    ctx.strokeRect(-b.hw + 7, -b.hh + 7, w - 14, h - 14);
  } else if (b.kind === 'plank') {
    roundRect(ctx, -b.hw, -b.hh, b.hw * 2, b.hh * 2, 3);
    ctx.fillStyle = COLORS.plank;
    ctx.fill();
    ctx.strokeStyle = COLORS.plankEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = COLORS.plankEdge;
    for (const dx of [-b.hw + 10, b.hw - 10]) {
      ctx.beginPath();
      ctx.arc(dx, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (b.kind === 'ramp') {
    roundRect(ctx, -b.hw, -b.hh, b.hw * 2, b.hh * 2, 3);
    ctx.fillStyle = COLORS.ramp;
    ctx.fill();
    ctx.strokeStyle = COLORS.rampEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(120,60,0,0.45)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    for (let x = -b.hw - b.hh; x < b.hw + b.hh; x += 26) {
      ctx.moveTo(x, b.hh + 4);
      ctx.lineTo(x + b.hh * 2, -b.hh - 4);
    }
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawTargetLine(ctx, app) {
  const ch = app.challenge;
  const y = levelTargetY(ch);
  ctx.save();
  ctx.strokeStyle = COLORS.target;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([14, 9]);
  ctx.beginPath();
  ctx.moveTo(FIELD.left, y);
  ctx.lineTo(FIELD.right, y);
  ctx.stroke();
  ctx.setLineDash([]);
  // The flag on the right end of the line.
  ctx.fillStyle = COLORS.target;
  ctx.fillRect(FIELD.right - 4, y - 26, 3, 26);
  ctx.beginPath();
  ctx.moveTo(FIELD.right - 1, y - 26);
  ctx.lineTo(FIELD.right - 26, y - 19);
  ctx.lineTo(FIELD.right - 1, y - 12);
  ctx.closePath();
  ctx.fill();
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`TARGET ${LEVELS[ch.levelIndex].target}px`, FIELD.right - 34, y - 14);
  ctx.restore();
}

function drawGhost(ctx, app) {
  const p = app.pointer;
  if (!p.inside || app.screen !== 'play' || app.paused) return;
  if (app.tool === 'grab' || app.tool === 'erase') return;
  if (p.y < FIELD.top) return;
  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.translate(p.x, p.y);
  if (app.tool === 'box') {
    ctx.fillStyle = COLORS.crate;
    ctx.fillRect(-CRATE_SIZE / 2, -CRATE_SIZE / 2, CRATE_SIZE, CRATE_SIZE);
  } else if (app.tool === 'ball') {
    ctx.beginPath();
    ctx.arc(0, 0, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.ball;
    ctx.fill();
  } else if (app.tool === 'plank') {
    ctx.fillStyle = COLORS.plank;
    ctx.fillRect(-PLANK.width / 2, -PLANK.height / 2, PLANK.width, PLANK.height);
  } else if (app.tool === 'ramp') {
    ctx.rotate(app.rampAngle);
    ctx.fillStyle = COLORS.ramp;
    ctx.fillRect(-RAMP.width / 2, -RAMP.height / 2, RAMP.width, RAMP.height);
  }
  ctx.restore();
}

function panel(ctx, w, h) {
  const x = (STAGE.width - w) / 2;
  const y = (STAGE.height - h) / 2;
  roundRect(ctx, x, y, w, h, 16);
  ctx.fillStyle = COLORS.panel;
  ctx.fill();
  ctx.strokeStyle = COLORS.toolbarEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  return { x, y };
}

function centeredText(ctx, text, y, font, color) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, STAGE.width / 2, y);
}

function drawTitle(ctx, app) {
  ctx.fillStyle = 'rgba(10,14,24,0.45)';
  ctx.fillRect(0, TOOLBAR_H, STAGE.width, STAGE.height - TOOLBAR_H);
  const { y } = panel(ctx, 640, 400);
  centeredText(ctx, 'TOPPLEWORKS', y + 62, '800 58px system-ui, sans-serif', COLORS.text);
  centeredText(ctx, 'A  P H Y S I C S  S A N D B O X', y + 106, '600 16px system-ui, sans-serif', COLORS.target);
  centeredText(ctx, 'Stack crates, swing planks, flip gravity — then watch it all fall down.', y + 148, '16px system-ui, sans-serif', COLORS.textDim);
  centeredText(ctx, 'SANDBOX — free building with boxes, balls, planks and ramps', y + 196, '600 16px system-ui, sans-serif', COLORS.text);
  centeredText(ctx, 'TOWER TRIAL — stack past the gold line and hold it, against the clock', y + 226, '600 16px system-ui, sans-serif', COLORS.text);
  centeredText(ctx, 'Drag pieces to move them · flick to throw · R rotates a ramp · Space pauses', y + 274, '14px system-ui, sans-serif', COLORS.textDim);
  centeredText(ctx, 'Click anywhere to start building', y + 336, '700 20px system-ui, sans-serif', COLORS.target);
}

function drawSettle(ctx, app) {
  const ch = app.challenge;
  const won = ch.phase === 'won' || ch.phase === 'champion';
  const { y } = panel(ctx, 560, 320);
  if (ch.phase === 'champion') {
    centeredText(ctx, 'SKYLINE CHAMPION!', y + 58, '800 38px system-ui, sans-serif', COLORS.target);
    centeredText(ctx, 'All three towers stood. The workshop is yours.', y + 104, '16px system-ui, sans-serif', COLORS.textDim);
  } else if (ch.phase === 'won') {
    centeredText(ctx, 'LEVEL COMPLETE!', y + 58, '800 38px system-ui, sans-serif', COLORS.target);
    centeredText(ctx, `${LEVELS[ch.levelIndex].name} — tower held above the line`, y + 104, '16px system-ui, sans-serif', COLORS.textDim);
  } else {
    centeredText(ctx, 'TIME UP', y + 58, '800 38px system-ui, sans-serif', '#e06a5a');
    centeredText(ctx, `${LEVELS[ch.levelIndex].name} — the tower never held the line`, y + 104, '16px system-ui, sans-serif', COLORS.textDim);
  }
  centeredText(ctx, `Level bonus  +${ch.lastGain}`, y + 158, '600 18px system-ui, sans-serif', COLORS.text);
  centeredText(ctx, `Total score  ${ch.score}`, y + 192, '700 24px system-ui, sans-serif', COLORS.text);
  const next = ch.phase === 'won' ? 'Click for the next level' : ch.phase === 'champion' ? 'Click to return to the title' : 'Click to try this level again';
  centeredText(ctx, next, y + 262, '700 18px system-ui, sans-serif', COLORS.target);
}

function drawChallengeHud(ctx, app) {
  const ch = app.challenge;
  const level = LEVELS[ch.levelIndex];
  ctx.save();
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLORS.text;
  ctx.fillText(`${level.name} · tower ${Math.floor(towerHeight(app.world))} / ${level.target}px`, FIELD.left + 6, FIELD.top + 14);
  // The clock, top right: a shrinking bar and the seconds left.
  const w = 190;
  const x = FIELD.right - w - 6;
  const frac = Math.max(0, ch.timeLeft / level.time);
  roundRect(ctx, x, FIELD.top + 6, w, 12, 6);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.fill();
  roundRect(ctx, x, FIELD.top + 6, w * frac, 12, 6);
  ctx.fillStyle = ch.timeLeft < 15 ? '#e06a5a' : COLORS.target;
  ctx.fill();
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.ceil(ch.timeLeft)}s`, FIELD.right - 6, FIELD.top + 34);
  if (ch.hold > 0 && ch.phase === 'playing') {
    const hw = 240;
    const hx = (STAGE.width - hw) / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.target;
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillText(`HOLD IT… ${ch.hold.toFixed(1)} / 3.0s`, STAGE.width / 2, FIELD.top + 16);
    roundRect(ctx, hx, FIELD.top + 28, hw, 9, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fill();
    roundRect(ctx, hx, FIELD.top + 28, hw * (ch.hold / 3), 9, 4);
    ctx.fillStyle = COLORS.target;
    ctx.fill();
  }
  ctx.restore();
}

/** Draw the whole frame for the app's current state. */
export function drawScene(ctx, app) {
  drawBackground(ctx);
  if (app.mode === 'challenge' && app.screen === 'play') drawTargetLine(ctx, app);
  for (const b of app.world.bodies) {
    if (b.kind === 'wall') continue;
    drawBody(ctx, b);
  }
  drawGhost(ctx, app);
  if (app.mode === 'challenge' && app.screen === 'play') drawChallengeHud(ctx, app);
  if (app.mode === 'sandbox' && app.screen === 'play') {
    ctx.fillStyle = 'rgba(230,238,250,0.75)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('Pick a tool, click the field to drop a piece. Drag any piece to move it, flick to throw it.', FIELD.left + 6, STAGE.height - 12);
  }
  drawToolbar(ctx, app);
  if (app.screen === 'title') drawTitle(ctx, app);
  if (app.mode === 'challenge' && (app.challenge.phase === 'won' || app.challenge.phase === 'lost' || app.challenge.phase === 'champion')) {
    drawSettle(ctx, app);
  }
  if (app.paused && app.screen === 'play') {
    centeredText(ctx, 'PAUSED', 120, '800 30px system-ui, sans-serif', 'rgba(242,245,250,0.85)');
  }
}

// Re-exported so input can clamp pointer maths to the same field.
export { FIELD, STAGE };
