// The world: the game state around the physics — build/sim modes, the three goals,
// scoring, particles, wind, and the forces (rocket thrust, balloon lift, wind) the
// physics step calls. step() advances one fixed step; the main loop calls it at 60 Hz.

import { FIELD, GOALS, GOAL_PAD, PART, SHED, SIM, TERRAIN } from './config.js';
import { createPhysics } from './physics.js';
import {
  KIND_BALLOON,
  KIND_BASKET,
  KIND_CARGO,
  KIND_ROCKET,
  KIND_ROPE,
  KIND_STEEL,
  KIND_WEIGHT,
  KIND_WHEEL,
  KIND_WOOD,
  createParts,
} from './parts.js';

export const MODE_BUILD = 'build';
export const MODE_SIM = 'sim';

export function createWorld(random) {
  const physics = createPhysics(TERRAIN);
  const partsApi = createParts(physics);

  const state = {
    mode: MODE_BUILD,
    score: 0,
    best: 0,
    goals: { cargo: false, sky: false, load: false },
    brokenCount: 0,
    elapsed: 0,
    loadTimer: 0,
    shake: 0,
    gravityLow: false,
    windOn: true,
    toasts: [],
  };
  const particles = [];
  let smokeTimer = 0;
  let leafTimer = 0;

  function toast(text) {
    state.toasts.push({ text, t: 0, life: 2.6 });
    if (state.toasts.length > 3) state.toasts.shift();
  }

  function spawnParticle(p) {
    if (particles.length >= SIM.maxParticles) particles.shift();
    particles.push({ vx: 0, vy: 0, life: 1, maxLife: 1, size: 4, color: '#ffffff', kind: 'dot', grav: 0, ...p });
  }

  function smokePuff(x, y, vx, vy, size, color) {
    spawnParticle({ x, y, vx, vy, life: 1.6, maxLife: 1.6, size, color, kind: 'smoke', grav: -30 });
  }

  function dust(x, y, n, color) {
    for (let i = 0; i < n; i += 1) {
      spawnParticle({
        x: x + (random() - 0.5) * 14,
        y: y + (random() - 0.5) * 8,
        vx: (random() - 0.5) * 120,
        vy: -random() * 60,
        life: 0.7 + random() * 0.5,
        maxLife: 1.2,
        size: 3 + random() * 4,
        color: color ?? '#c9b8a8',
        kind: 'dust',
        grav: 200,
      });
    }
  }

  function splinters(x, y, n) {
    for (let i = 0; i < n; i += 1) {
      spawnParticle({
        x, y,
        vx: (random() - 0.5) * 260,
        vy: -random() * 200,
        life: 0.6 + random() * 0.6,
        maxLife: 1.2,
        size: 2 + random() * 3,
        color: random() < 0.5 ? '#b07a3e' : '#8a5f2e',
        kind: 'splinter',
        grav: 700,
      });
    }
  }

  /** The wind, in px/s^2: two slow sines, so it gusts and turns over a few seconds. */
  function windAccel() {
    if (!state.windOn) return 0;
    const t = state.elapsed;
    return 70 * Math.sin(t * 0.5) + 45 * Math.sin(t * 1.31 + 2);
  }

  /** Forces the physics step applies: rocket thrust, balloon lift, wind. */
  function applyForces(points) {
    const wind = windAccel();
    for (const part of partsApi.parts) {
      if (part.kind === KIND_ROCKET && state.mode === MODE_SIM) {
        // Thrust along the body's own up vector (top edge minus bottom edge),
        // blended halfway toward straight up: a rocket that follows its tilt
        // exactly veers off the moment it leans (the thrust feeds the lean),
        // so a real cart would fly sideways out of the valley in two seconds.
        // Half body-axis, half vertical keeps it steerable but climbable.
        const top = centroid([part.corners[0], part.corners[1]]);
        const bottom = centroid([part.corners[2], part.corners[3]]);
        let ux = top.x - bottom.x;
        let uy = top.y - bottom.y;
        const len = Math.hypot(ux, uy) || 1;
        ux /= len;
        uy /= len;
        ux = ux * 0.5;
        uy = uy * 0.5 - 0.5;
        const blen = Math.hypot(ux, uy) || 1;
        ux /= blen;
        uy /= blen;
        part.thrust = 1;
        // Thrust from the base only (the bottom edge): the force acts at the
        // hinge where the rocket is bolted to what carries it, so it cannot
        // torque the rocket over — a rocket is an inverted pendulum on its
        // mount, and thrust on the top corners folds it in a fraction of a
        // second. The rigid box carries the push to the whole rocket.
        for (const p of [part.corners[2], part.corners[3]]) {
          p.fx += ux * PART.rocketThrust;
          p.fy += uy * PART.rocketThrust;
        }
        // Exhaust smoke from the base of the rocket.
        const nx = bottom.x + (random() - 0.5) * 10;
        const ny = bottom.y + 6;
        smokePuff(nx, ny, -ux * 30 + (random() - 0.5) * 30, -uy * 30 + 40 + random() * 30, 6 + random() * 6, '#c9b8a8');
        if (random() < 0.3) {
          spawnParticle({
            x: nx, y: ny, vx: -ux * 60, vy: -uy * 60 + 60, life: 0.25, maxLife: 0.25,
            size: 5 + random() * 5, color: '#ffb347', kind: 'flame', grav: 0,
          });
        }
      } else if (part.kind === KIND_ROCKET) {
        part.thrust = 0;
      }
      if (part.kind === KIND_BALLOON && state.mode === MODE_SIM) {
        for (const p of part.ring) p.fy -= PART.balloonLift;
      }
    }
    if (wind !== 0) {
      for (const p of points) {
        if (p.invMass === 0 || p.y > FIELD.groundY - 4) continue;
        // Same acceleration for every free point, whatever its mass — except
        // heavy points barely feel the wind: a 10 kg iron ball is not a sail.
        // Acceleration = wind * min(1, invMass), so fx = wind * min(1, invMass)
        // / invMass (a balloon at invMass 3 still takes the full wind).
        p.fx += (wind * Math.min(1, p.invMass)) / p.invMass;
      }
    }
  }

  function centroid(points) {
    let x = 0;
    let y = 0;
    for (const p of points) {
      x += p.x;
      y += p.y;
    }
    return { x: x / points.length, y: y / points.length };
  }

  function speedOf(p) {
    return Math.hypot(p.x - p.px, p.y - p.py) / (1 / 60);
  }

  function maxSpeed(points) {
    let m = 0;
    for (const p of points) m = Math.max(m, speedOf(p));
    return m;
  }

  function checkGoals() {
    if (!state.goals.cargo) {
      for (const part of partsApi.parts) {
        if (part.kind !== KIND_CARGO) continue;
        const c = centroid(part.corners);
        if (c.x > GOALS.cargoX && maxSpeed(part.corners) < GOALS.settleSpeed) {
          state.goals.cargo = true;
          state.score += 100;
          toast('KARGO SAMPAI! +100');
          break;
        }
      }
    }
    if (!state.goals.sky) {
      for (const part of partsApi.parts) {
        if (part.kind !== KIND_ROCKET && part.kind !== KIND_BALLOON) continue;
        const pts = part.kind === KIND_ROCKET ? part.corners : part.ring;
        if (pts.some((p) => p.y < GOALS.skyY)) {
          state.goals.sky = true;
          state.score += 100;
          toast('MENYENTUH LANGIT! +100');
          break;
        }
      }
    }
    // Load: an iron weight held over the chasm, slow, for two seconds.
    let held = false;
    for (const part of partsApi.parts) {
      if (part.kind !== KIND_WEIGHT) continue;
      const p = part.p;
      if (p.x > GOALS.loadX0 && p.x < GOALS.loadX1 && p.y < GOALS.loadY && speedOf(p) < GOALS.settleSpeed) {
        held = true;
        break;
      }
    }
    if (held) {
      state.loadTimer += 1 / 60;
      if (!state.goals.load && state.loadTimer >= GOALS.loadHoldSeconds) {
        state.goals.load = true;
        state.score += 100;
        toast('BEBAN TERTAHAN! +100');
      }
    } else {
      state.loadTimer = 0;
    }
  }

  function updateParticles(dt) {
    // Chimney smoke, always — the shed is alive even in build mode.
    smokeTimer -= dt;
    if (smokeTimer <= 0) {
      smokeTimer = 0.45;
      smokePuff(SHED.chimneyX + (random() - 0.5) * 6, SHED.chimneyY, (random() - 0.5) * 12, -34 - random() * 14, 7 + random() * 5, '#b8b0c8');
    }
    // Leaves drifting on the wind.
    leafTimer -= dt;
    if (leafTimer <= 0) {
      leafTimer = 0.9;
      const wind = windAccel();
      spawnParticle({
        x: random() < 0.5 ? -10 : 1290,
        y: 120 + random() * 320,
        vx: wind * 0.4 + (random() - 0.5) * 40,
        vy: 18 + random() * 22,
        life: 6,
        maxLife: 6,
        size: 3 + random() * 3,
        color: random() < 0.5 ? '#7a9a4a' : '#c98a3a',
        kind: 'leaf',
        grav: 0,
      });
    }
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'smoke') p.size += 14 * dt;
    }
  }

  /** Place a part: beams and ropes take two endpoints, the rest one point. */
  function place(kind, x1, y1, x2, y2) {
    let made;
    if (kind === KIND_WOOD || kind === KIND_STEEL) made = partsApi.spawnBeam(kind, x1, y1, x2, y2);
    else if (kind === KIND_ROPE) made = partsApi.spawnRope(x1, y1, x2, y2);
    else if (kind === KIND_WHEEL) made = partsApi.spawnWheel(x1, y1);
    else if (kind === KIND_ROCKET) made = partsApi.spawnRocket(x1, y1);
    else if (kind === KIND_BALLOON) made = partsApi.spawnBalloon(x1, y1);
    else if (kind === KIND_CARGO || kind === KIND_BASKET) made = partsApi.spawnCargo(x1, y1);
    else if (kind === KIND_WEIGHT) made = partsApi.spawnWeight(x1, y1);
    else return { ok: false, reason: `unknown part ${kind}` };
    if (made.ok) state.score += 2;
    return made;
  }

  function step(dt) {
    state.elapsed += dt;
    if (state.mode === MODE_SIM) {
      const gravity = state.gravityLow ? SIM.lowGravity : SIM.gravity;
      const { impacts, broken } = physics.step(dt, gravity, applyForces);
      for (const impact of impacts) {
        dust(impact.x, impact.y, 6);
        state.shake = Math.min(10, state.shake + impact.speed / 400);
      }
      for (const b of broken) {
        state.brokenCount += 1;
        splinters(b.x, b.y, 8);
        dust(b.x, b.y, 4, '#8a6a4a');
        state.shake = Math.min(10, state.shake + 2);
      }
      checkGoals();
    }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - 30 * dt);
    for (const t of state.toasts) t.t += dt;
    state.toasts = state.toasts.filter((t) => t.t < t.life);
    updateParticles(dt);
  }

  function reset() {
    partsApi.clear();
    particles.length = 0;
    state.score = 0;
    state.goals = { cargo: false, sky: false, load: false };
    state.brokenCount = 0;
    state.elapsed = 0;
    state.loadTimer = 0;
    state.shake = 0;
    state.toasts = [];
    state.mode = MODE_BUILD;
  }

  return {
    state,
    physics,
    parts: partsApi,
    particles,
    place,
    step,
    reset,
    windAccel,
    toast,
    spawnParticle,
    dust,
    splinters,
    smokePuff,
    centroid,
    speedOf,
  };
}
