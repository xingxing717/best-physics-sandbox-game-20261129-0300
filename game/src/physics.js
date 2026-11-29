// physics.js — a small rigid-body engine written for this game: boxes and circles, impulse
// contacts with friction and restitution, positional correction, and sleeping, so a stack of
// crates stands still while a wrecking ball can still send it flying. No library code.

let nextBodyId = 1;

function baseBody(shape, x, y, opts, mass, inertia, dims) {
  const isStatic = !!opts.isStatic;
  return {
    id: nextBodyId++,
    shape,
    x, y,
    vx: opts.vx ?? 0,
    vy: opts.vy ?? 0,
    angle: opts.angle ?? 0,
    va: opts.va ?? 0,
    invMass: isStatic ? 0 : 1 / mass,
    invInertia: isStatic ? 0 : 1 / Math.max(inertia, 1e-6),
    rest: opts.rest ?? 0.15,
    fric: opts.fric ?? 0.55,
    isStatic,
    kind: opts.kind ?? shape,
    color: opts.color ?? '#c98f4e',
    sleeping: false,
    sleepTime: 0,
    hadContact: false,
    ...dims,
  };
}

/** A box body: `hw`/`hh` are its half extents, the angle turns it into a plank or a ramp. */
export function makeBox(x, y, w, h, opts = {}) {
  const density = opts.density ?? 1;
  const mass = (density * w * h) / 1000;
  const inertia = (mass * (w * w + h * h)) / 12;
  return baseBody('box', x, y, opts, mass, inertia, { hw: w / 2, hh: h / 2 });
}

/** A circle body: dense and bouncy by default, the sandbox's wrecking ball. */
export function makeCircle(x, y, r, opts = {}) {
  const density = opts.density ?? 2.1;
  const mass = (density * Math.PI * r * r) / 1000;
  const inertia = 0.5 * mass * r * r;
  return baseBody('circle', x, y, opts, mass, inertia, { r });
}

/** The body's four corners in world space (circles report their bounding square). */
export function corners(b) {
  if (b.shape === 'circle') {
    return [
      { x: b.x - b.r, y: b.y - b.r },
      { x: b.x + b.r, y: b.y - b.r },
      { x: b.x + b.r, y: b.y + b.r },
      { x: b.x - b.r, y: b.y + b.r },
    ];
  }
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  const pts = [];
  for (const [lx, ly] of [[-b.hw, -b.hh], [b.hw, -b.hh], [b.hw, b.hh], [-b.hw, b.hh]]) {
    pts.push({ x: b.x + lx * c - ly * s, y: b.y + lx * s + ly * c });
  }
  return pts;
}

/** The highest point of the body (smallest y): how tall a tower reaches. */
export function topY(b) {
  if (b.shape === 'circle') return b.y - b.r;
  let top = Infinity;
  for (const p of corners(b)) top = Math.min(top, p.y);
  return top;
}

function aabb(b) {
  if (b.shape === 'circle') return { l: b.x - b.r, t: b.y - b.r, r: b.x + b.r, d: b.y + b.r };
  let l = Infinity, t = Infinity, r = -Infinity, d = -Infinity;
  for (const p of corners(b)) {
    l = Math.min(l, p.x); t = Math.min(t, p.y);
    r = Math.max(r, p.x); d = Math.max(d, p.y);
  }
  return { l, t, r, d };
}

export function wake(b) {
  b.sleeping = false;
  b.sleepTime = 0;
}

export function wakeAll(bodies) {
  for (const b of bodies) wake(b);
}

function toLocal(b, px, py) {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  const dx = px - b.x;
  const dy = py - b.y;
  return { x: dx * c + dy * s, y: -dx * s + dy * c };
}

function toWorldDir(b, lx, ly) {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  return { x: lx * c - ly * s, y: lx * s + ly * c };
}

function pointInBox(b, px, py, pad) {
  const l = toLocal(b, px, py);
  return Math.abs(l.x) <= b.hw + pad && Math.abs(l.y) <= b.hh + pad;
}

// ---- narrow phase: each returns contacts {a, b, px, py, nx, ny, pen} with the normal
// pointing from a to b, or an empty list when the pair is apart. ----

function collideCircleCircle(a, b, out) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const rr = a.r + b.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rr * rr) return;
  const d = Math.sqrt(d2) || 0.0001;
  const nx = dx / d;
  const ny = dy / d;
  out.push({ a, b, px: a.x + nx * (a.r - (rr - d) / 2), py: a.y + ny * (a.r - (rr - d) / 2), nx, ny, pen: rr - d, jn: 0, jt: 0, vn0: 0 });
}

function collideCircleBox(circle, box, out, flip) {
  const l = toLocal(box, circle.x, circle.y);
  const cx = Math.max(-box.hw, Math.min(box.hw, l.x));
  const cy = Math.max(-box.hh, Math.min(box.hh, l.y));
  let nl; // contact normal in the box's local frame, from the box toward the circle
  let pen;
  let pl; // contact point in the box's local frame
  if (cx === l.x && cy === l.y) {
    // The centre is inside the box: push out along the nearest face.
    const dx = box.hw - Math.abs(l.x);
    const dy = box.hh - Math.abs(l.y);
    if (dx < dy) { nl = { x: Math.sign(l.x) || 1, y: 0 }; pen = circle.r + dx; pl = { x: nl.x * box.hw, y: l.y }; }
    else { nl = { x: 0, y: Math.sign(l.y) || 1 }; pen = circle.r + dy; pl = { x: l.x, y: nl.y * box.hh }; }
  } else {
    const ddx = l.x - cx;
    const ddy = l.y - cy;
    const d = Math.hypot(ddx, ddy);
    if (d >= circle.r) return;
    nl = { x: ddx / d, y: ddy / d };
    pen = circle.r - d;
    pl = { x: cx, y: cy };
  }
  const nw = toWorldDir(box, nl.x, nl.y);
  const c = Math.cos(box.angle);
  const s = Math.sin(box.angle);
  const pw = { x: box.x + pl.x * c - pl.y * s, y: box.y + pl.x * s + pl.y * c };
  if (flip) out.push({ a: box, b: circle, px: pw.x, py: pw.y, nx: nw.x, ny: nw.y, pen, jn: 0, jt: 0, vn0: 0 });
  else out.push({ a: circle, b: box, px: pw.x, py: pw.y, nx: -nw.x, ny: -nw.y, pen, jn: 0, jt: 0, vn0: 0 });
}

function collideBoxBox(a, b, out) {
  const axes = [];
  for (const body of [a, b]) {
    const c = Math.cos(body.angle);
    const s = Math.sin(body.angle);
    axes.push({ x: c, y: s }, { x: -s, y: c });
  }
  const ca = corners(a);
  const cb = corners(b);
  let best = null;
  for (const axis of axes) {
    let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
    for (const p of ca) { const v = p.x * axis.x + p.y * axis.y; minA = Math.min(minA, v); maxA = Math.max(maxA, v); }
    for (const p of cb) { const v = p.x * axis.x + p.y * axis.y; minB = Math.min(minB, v); maxB = Math.max(maxB, v); }
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) return;
    if (best === null || overlap < best.pen) best = { nx: axis.x, ny: axis.y, pen: overlap };
  }
  // Face the normal from a to b.
  if ((b.x - a.x) * best.nx + (b.y - a.y) * best.ny < 0) { best.nx = -best.nx; best.ny = -best.ny; }
  const pts = [];
  for (const p of cb) if (pointInBox(a, p.x, p.y, 0.5)) pts.push(p);
  for (const p of ca) if (pointInBox(b, p.x, p.y, 0.5)) pts.push(p);
  if (pts.length === 0) pts.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  for (const p of pts.slice(0, 4)) {
    out.push({ a, b, px: p.x, py: p.y, nx: best.nx, ny: best.ny, pen: best.pen, jn: 0, jt: 0, vn0: 0 });
  }
}

function collide(a, b, out) {
  if (a.shape === 'circle' && b.shape === 'circle') collideCircleCircle(a, b, out);
  else if (a.shape === 'circle') collideCircleBox(a, b, out, false);
  else if (b.shape === 'circle') collideCircleBox(b, a, out, true);
  else collideBoxBox(a, b, out);
}

// ---- the solver ----

function velocityAt(b, px, py) {
  const rx = px - b.x;
  const ry = py - b.y;
  return { x: b.vx - b.va * ry, y: b.vy + b.va * rx };
}

function applyImpulse(b, jx, jy, px, py) {
  if (b.invMass === 0) return;
  b.vx += jx * b.invMass;
  b.vy += jy * b.invMass;
  const rx = px - b.x;
  const ry = py - b.y;
  b.va += (rx * jy - ry * jx) * b.invInertia;
}

function solveVelocity(ct) {
  const { a, b } = ct;
  const ima = a.sleeping ? 0 : a.invMass;
  const imb = b.sleeping ? 0 : b.invMass;
  const iia = a.sleeping ? 0 : a.invInertia;
  const iib = b.sleeping ? 0 : b.invInertia;
  const sum = ima + imb;
  if (sum === 0) return;
  const rax = ct.px - a.x, ray = ct.py - a.y;
  const rbx = ct.px - b.x, rby = ct.py - b.y;
  const va = velocityAt(a, ct.px, ct.py);
  const vb = velocityAt(b, ct.px, ct.py);
  const rvx = vb.x - va.x;
  const rvy = vb.y - va.y;
  const vn = rvx * ct.nx + rvy * ct.ny;
  const raCn = rax * ct.ny - ray * ct.nx;
  const rbCn = rbx * ct.ny - rby * ct.nx;
  const massN = sum + iia * raCn * raCn + iib * rbCn * rbCn;
  // Restitution: a fast impact (vn0 recorded before solving) aims the pair back apart at
  // e * |vn0|; a gentle touch aims for rest, so stacks do not jitter.
  const e = Math.max(a.rest, b.rest);
  const bias = ct.vn0 < -80 ? -e * ct.vn0 : 0;
  let j = (bias - vn) / massN;
  const oldJn = ct.jn;
  ct.jn = Math.max(0, oldJn + j);
  j = ct.jn - oldJn;
  if (j !== 0) {
    if (!a.sleeping) applyImpulse(a, -ct.nx * j, -ct.ny * j, ct.px, ct.py);
    if (!b.sleeping) applyImpulse(b, ct.nx * j, ct.ny * j, ct.px, ct.py);
  }
  // Friction, clamped by the normal impulse pressing the pair together.
  const va2 = velocityAt(a, ct.px, ct.py);
  const vb2 = velocityAt(b, ct.px, ct.py);
  const tx = -ct.ny;
  const ty = ct.nx;
  const vt = (vb2.x - va2.x) * tx + (vb2.y - va2.y) * ty;
  const raCt = rax * ty - ray * tx;
  const rbCt = rbx * ty - rby * tx;
  const massT = sum + iia * raCt * raCt + iib * rbCt * rbCt;
  let jt = -vt / massT;
  const mu = Math.sqrt(a.fric * b.fric);
  const maxF = mu * ct.jn;
  const oldJt = ct.jt;
  ct.jt = Math.max(-maxF, Math.min(maxF, oldJt + jt));
  jt = ct.jt - oldJt;
  if (jt !== 0) {
    if (!a.sleeping) applyImpulse(a, -tx * jt, -ty * jt, ct.px, ct.py);
    if (!b.sleeping) applyImpulse(b, tx * jt, ty * jt, ct.px, ct.py);
  }
}

function solvePosition(ct) {
  const { a, b } = ct;
  const ima = a.sleeping ? 0 : a.invMass;
  const imb = b.sleeping ? 0 : b.invMass;
  const sum = ima + imb;
  if (sum === 0) return;
  const corr = (Math.max(ct.pen - 0.4, 0) * 0.7) / sum;
  a.x -= ct.nx * corr * ima;
  a.y -= ct.ny * corr * ima;
  b.x += ct.nx * corr * imb;
  b.y += ct.ny * corr * imb;
}

/**
 * Advance every body by `dt` under `gravity` ({x, y} in px/s²). Bodies list order never
 * changes, so a stepped world is deterministic.
 */
export function stepPhysics(bodies, gravity, dt, iterations) {
  for (const b of bodies) {
    b.hadContact = false;
    if (b.isStatic || b.sleeping) continue;
    b.vx += gravity.x * dt;
    b.vy += gravity.y * dt;
    const speed = Math.hypot(b.vx, b.vy);
    if (speed > 2600) { b.vx = (b.vx / speed) * 2600; b.vy = (b.vy / speed) * 2600; }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.va * dt;
  }
  const contacts = [];
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i];
      const b = bodies[j];
      if (a.invMass === 0 && b.invMass === 0) continue;
      if (a.sleeping && b.sleeping) continue;
      const ba = aabb(a);
      const bb = aabb(b);
      if (ba.r < bb.l || bb.r < ba.l || ba.d < bb.t || bb.d < ba.t) continue;
      const before = contacts.length;
      collide(a, b, contacts);
      if (contacts.length > before) { a.hadContact = true; b.hadContact = true; }
    }
  }
  // A moving body wakes whatever it lands on.
  for (const ct of contacts) {
    const speedA = Math.hypot(ct.a.vx, ct.a.vy);
    const speedB = Math.hypot(ct.b.vx, ct.b.vy);
    if (ct.a.sleeping && !ct.b.sleeping && speedB > 40) wake(ct.a);
    if (ct.b.sleeping && !ct.a.sleeping && speedA > 40) wake(ct.b);
  }
  for (const ct of contacts) {
    const va = velocityAt(ct.a, ct.px, ct.py);
    const vb = velocityAt(ct.b, ct.px, ct.py);
    ct.vn0 = (vb.x - va.x) * ct.nx + (vb.y - va.y) * ct.ny;
  }
  for (let k = 0; k < iterations; k++) {
    for (const ct of contacts) solveVelocity(ct);
  }
  for (const ct of contacts) solvePosition(ct);
  // Sleep: slow, supported and still for a while means the stack has settled.
  for (const b of bodies) {
    if (b.isStatic || b.sleeping) continue;
    const speed = Math.hypot(b.vx, b.vy);
    if (b.hadContact && speed < 9 && Math.abs(b.va) < 0.3) {
      b.sleepTime += dt;
      if (b.sleepTime > 0.55) {
        b.sleeping = true;
        b.vx = 0; b.vy = 0; b.va = 0;
      }
    } else {
      b.sleepTime = 0;
    }
  }
}
