// input.js — pointer and keyboard, translated into app calls. It owns the conversion from
// page pixels to stage pixels (the stage is letterboxed to fit the window) and the hit
// tests for the toolbar and the gravity slider, using render.js's own layout.

import { FIELD, GRAVITY_MAX, GRAVITY_MIN, STAGE, TOOLBAR_H } from './config.js';
import { SLIDER, toolbarLayout } from './render.js';

export function toStage(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / STAGE.width, rect.height / STAGE.height);
  const ox = (rect.width - STAGE.width * scale) / 2;
  const oy = (rect.height - STAGE.height * scale) / 2;
  return {
    x: (clientX - rect.left - ox) / scale,
    y: (clientY - rect.top - oy) / scale,
  };
}

function onSlider(x, y) {
  return x >= SLIDER.x - 8 && x <= SLIDER.x + SLIDER.w + 34 && y >= 4 && y <= TOOLBAR_H - 4;
}

function sliderValue(x) {
  const t = Math.max(0, Math.min(1, (x - SLIDER.x) / SLIDER.w));
  return Math.round(GRAVITY_MIN + t * (GRAVITY_MAX - GRAVITY_MIN));
}

export function attachInput(canvas, app) {
  let sliderDrag = false;

  canvas.addEventListener('pointerdown', (event) => {
    const p = toStage(canvas, event.clientX, event.clientY);
    app.pointer.x = p.x;
    app.pointer.y = p.y;
    app.pointer.inside = true;
    canvas.setPointerCapture(event.pointerId);
    if (p.y < TOOLBAR_H) {
      if (onSlider(p.x, p.y)) {
        sliderDrag = true;
        app.setGravityStrength(sliderValue(p.x));
        return;
      }
      for (const b of toolbarLayout(app)) {
        if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
          if (!b.disabled) app.pressButton(b.id);
          return;
        }
      }
      return;
    }
    app.fieldDown(p.x, p.y);
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = toStage(canvas, event.clientX, event.clientY);
    app.pointer.x = p.x;
    app.pointer.y = p.y;
    app.pointer.inside = p.x >= 0 && p.x <= STAGE.width && p.y >= 0 && p.y <= STAGE.height;
    if (sliderDrag) {
      app.setGravityStrength(sliderValue(p.x));
      return;
    }
    app.fieldMove(p.x, p.y);
  });

  const release = (event) => {
    sliderDrag = false;
    const p = toStage(canvas, event.clientX, event.clientY);
    app.fieldUp(p.x, p.y);
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', () => { app.pointer.inside = false; });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    app.pressKey(event.key);
  });
}

export { FIELD };
