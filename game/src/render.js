// All the drawing: the sunset valley, the shed and props, the terrain and the pit,
// every part, the ghost preview, the particles, and the HUD (top bar, toolbar,
// toasts). Nothing here touches the simulation — it only reads the world. The
// frame is a pure function of (world state, elapsed), so the same seed and the
// same step count always draw the same frame.

import { BUILD, FIELD, GOAL_PAD, GOALS, PALETTE, SHED, TERRAIN } from './config.js';
import { KIND_BALLOON, KIND_BASKET, KIND_CARGO, KIND_ROCKET, KIND_ROPE, KIND_STEEL, KIND_WEIGHT, KIND_WHEEL, KIND_WOOD } from './parts.js';
import { TOOLBAR } from './tools.js';

export const SCREEN_PLAY = 'play';

/** A tiny deterministic hash of a number, for shake and flicker (never Math.random here). */
function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSky(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  g.addColorStop(0, PALETTE.skyTop);
  g.addColorStop(0.45, PALETTE.skyMid);
  g.addColorStop(0.75, PALETTE.skyHorizon);
  g.addColorStop(1, '#ff9a52');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Low warm sun, with a glow.
  const sx = 1060;
  const sy = 185;
  const glow = ctx.createRadialGradient(sx, sy, 10, sx, sy, 130);
  glow.addColorStop(0, 'rgba(255, 210, 122, 0.85)');
  glow.addColorStop(1, 'rgba(255, 210, 122, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sx - 130, sy - 130, 260, 260);
  ctx.fillStyle = PALETTE.sun;
  ctx.beginPath();
  ctx.arc(sx, sy, 42, 0, Math.PI * 2);
  ctx.fill();
  // Drifting clouds, slow and soft.
  ctx.fillStyle = 'rgba(255, 220, 230, 0.35)';
  for (let i = 0; i < 5; i += 1) {
    const baseX = 120 + i * 260;
    const cx = ((baseX + t * (6 + i * 2)) % 1500) - 110;
    const cy = 70 + (i % 3) * 55;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 70, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 40, cy + 6, 50, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Birds crossing the sky.
  ctx.strokeStyle = 'rgba(40, 20, 50, 0.8)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i += 1) {
    const bx = ((220 + i * 380 + t * (14 + i * 4)) % 1400) - 60;
    const by = 120 + i * 46 + Math.sin(t * 0.7 + i * 2) * 8;
    const flap = Math.sin(t * 6 + i * 3) * 4;
    ctx.beginPath();
    ctx.moveTo(bx - 10, by + flap);
    ctx.quadraticCurveTo(bx - 3, by - 5, bx, by);
    ctx.quadraticCurveTo(bx + 3, by - 5, bx + 10, by + flap);
    ctx.stroke();
  }
}

function drawHills(ctx) {
  // Far hills, violet; near hills, dark green.
  ctx.fillStyle = PALETTE.hillFar;
  ctx.beginPath();
  ctx.moveTo(0, 600);
  for (let x = 0; x <= FIELD.width; x += 40) {
    ctx.lineTo(x, 500 - Math.sin(x * 0.004) * 46 - Math.sin(x * 0.011 + 2) * 18);
  }
  ctx.lineTo(FIELD.width, 600);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.hillNear;
  ctx.beginPath();
  ctx.moveTo(0, 600);
  for (let x = 0; x <= FIELD.width; x += 40) {
    ctx.lineTo(x, 556 - Math.sin(x * 0.006 + 1) * 30 - Math.sin(x * 0.017) * 10);
  }
  ctx.lineTo(FIELD.width, 600);
  ctx.closePath();
  ctx.fill();
}

function drawShed(ctx) {
  const { x, y, w, h, chimneyX, chimneyY } = SHED;
  // Chimney, brick.
  ctx.fillStyle = '#7a4a3a';
  ctx.fillRect(chimneyX - 12, chimneyY, 24, y - chimneyY + 6);
  ctx.fillStyle = '#8a5a48';
  ctx.fillRect(chimneyX - 15, chimneyY, 30, 8);
  // Walls: vertical planks, alternating shades, with grain lines.
  for (let i = 0; i < 10; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#a87a44' : '#96682f';
    ctx.fillRect(x + (i * w) / 10, y, w / 10, h);
    ctx.strokeStyle = 'rgba(90, 55, 20, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + (i * w) / 10 + 4, y + 8);
    ctx.lineTo(x + (i * w) / 10 + 4, y + h - 6);
    ctx.stroke();
  }
  // Roof: a warm dark pitch.
  ctx.fillStyle = '#5e3a22';
  ctx.beginPath();
  ctx.moveTo(x - 14, y + 6);
  ctx.lineTo(x + w / 2, y - 42);
  ctx.lineTo(x + w + 14, y + 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6e4526';
  ctx.beginPath();
  ctx.moveTo(x - 14, y + 6);
  ctx.lineTo(x + w / 2, y - 42);
  ctx.lineTo(x + w / 2, y - 30);
  ctx.lineTo(x - 8, y + 6);
  ctx.closePath();
  ctx.fill();
  // Door, planks and a handle.
  ctx.fillStyle = '#4a2e18';
  ctx.fillRect(x + 22, y + 52, 44, h - 52);
  ctx.strokeStyle = 'rgba(255, 220, 160, 0.25)';
  ctx.beginPath();
  ctx.moveTo(x + 44, y + 52);
  ctx.lineTo(x + 44, y + h);
  ctx.stroke();
  ctx.fillStyle = '#ffd27a';
  ctx.beginPath();
  ctx.arc(x + 58, y + 96, 3, 0, Math.PI * 2);
  ctx.fill();
  // Window, warm light.
  ctx.fillStyle = '#3a2415';
  ctx.fillRect(x + 108, y + 34, 52, 40);
  ctx.fillStyle = '#ffd27a';
  ctx.fillRect(x + 112, y + 38, 44, 32);
  ctx.strokeStyle = '#3a2415';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + 134, y + 38);
  ctx.lineTo(x + 134, y + 70);
  ctx.moveTo(x + 112, y + 54);
  ctx.lineTo(x + 156, y + 54);
  ctx.stroke();
}

function drawProps(ctx, t) {
  // Fence along the ground left of the chasm.
  ctx.strokeStyle = '#7a5a34';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(280, 578);
  ctx.lineTo(520, 578);
  ctx.moveTo(280, 592);
  ctx.lineTo(520, 592);
  ctx.stroke();
  ctx.fillStyle = '#6b4a2f';
  for (let x = 280; x <= 520; x += 40) ctx.fillRect(x - 3, 566, 6, 34);
  // Crates and barrels by the shed.
  ctx.fillStyle = PALETTE.cargo;
  ctx.fillRect(296, 566, 34, 34);
  ctx.fillRect(308, 532, 34, 34);
  ctx.strokeStyle = PALETTE.cargoDark;
  ctx.lineWidth = 2;
  ctx.strokeRect(296, 566, 34, 34);
  ctx.strokeRect(308, 532, 34, 34);
  ctx.fillStyle = '#5a6b7d';
  ctx.beginPath();
  ctx.ellipse(372, 584, 16, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#42505f';
  ctx.fillRect(356, 566, 32, 6);
  ctx.fillRect(356, 592, 32, 6);
  // A crate and a barrel on the far side too.
  ctx.fillStyle = PALETTE.cargo;
  ctx.fillRect(856, 570, 30, 30);
  ctx.strokeStyle = PALETTE.cargoDark;
  ctx.strokeRect(856, 570, 30, 30);
  ctx.fillStyle = '#5a6b7d';
  ctx.beginPath();
  ctx.ellipse(912, 586, 13, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  // Bunting across the sky, waving.
  const wave = (i) => Math.sin(t * 2 + i * 0.9) * 4;
  ctx.strokeStyle = '#3a2a1a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(270, 96);
  ctx.quadraticCurveTo(640, 150, 1010, 96);
  ctx.stroke();
  const colors = ['#ff5a5a', '#ffd27a', '#7dff8a', '#6ab8ff', '#ff8ad8'];
  for (let i = 0; i < 14; i += 1) {
    const u = i / 13;
    const bx = 270 + u * 740;
    const by = 96 + Math.sin(u * Math.PI) * 26 + wave(i);
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.moveTo(bx - 9, by);
    ctx.lineTo(bx + 9, by);
    ctx.lineTo(bx, by + 18 + wave(i) * 0.5);
    ctx.closePath();
    ctx.fill();
  }
}

function drawTerrain(ctx, t) {
  // The pit first: a depth gradient down to the floor, with stones.
  const pit = ctx.createLinearGradient(0, 600, 0, 720);
  pit.addColorStop(0, '#6b4a2f');
  pit.addColorStop(0.5, '#4a2e1a');
  pit.addColorStop(1, PALETTE.pit);
  ctx.fillStyle = pit;
  ctx.fillRect(560, 600, 200, 120);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  for (let i = 0; i < 26; i += 1) {
    const sx = 566 + hash(i * 3 + 1) * 188;
    const sy = 612 + hash(i * 7 + 2) * 100;
    ctx.beginPath();
    ctx.arc(sx, sy, 2 + hash(i * 5) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // The ground: dirt below the line, grass on top.
  ctx.fillStyle = PALETTE.dirt;
  ctx.beginPath();
  ctx.moveTo(-40, 600);
  ctx.lineTo(560, 600);
  ctx.lineTo(560, 720);
  ctx.lineTo(760, 720);
  ctx.lineTo(760, 600);
  ctx.lineTo(1320, 600);
  ctx.lineTo(1320, 720);
  ctx.lineTo(-40, 720);
  ctx.closePath();
  ctx.fill();
  // Grass: a band along the surface, tufts above it.
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(-40, 592, 600, 10);
  ctx.fillRect(760, 592, 560, 10);
  ctx.fillStyle = PALETTE.grassDark;
  for (let i = 0; i < 60; i += 1) {
    const gx = -20 + hash(i * 11) * 1320;
    if (gx > 556 && gx < 764) continue;
    const gy = 592;
    ctx.beginPath();
    ctx.moveTo(gx - 3, gy);
    ctx.lineTo(gx, gy - 6 - hash(i * 3) * 5);
    ctx.lineTo(gx + 3, gy);
    ctx.closePath();
    ctx.fill();
  }
  // The goal pad on the far side: gold, with a flag.
  ctx.fillStyle = PALETTE.gold;
  roundRect(ctx, GOAL_PAD.x, GOAL_PAD.y - 8, GOAL_PAD.w, 12, 4);
  ctx.fill();
  ctx.fillStyle = '#b8860b';
  ctx.fillRect(GOAL_PAD.x, GOAL_PAD.y + 4, GOAL_PAD.w, 4);
  ctx.strokeStyle = '#3a2a1a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(1100, 592);
  ctx.lineTo(1100, 508);
  ctx.stroke();
  const flap = Math.sin(t * 3) * 4;
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.moveTo(1100, 508);
  ctx.lineTo(1148, 518 + flap);
  ctx.lineTo(1100, 532);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3a2a1a';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('GOAL', 1108, 502);
  // The sky line: dashed, with its label.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(0, GOALS.skyY);
  ctx.lineTo(FIELD.width, GOALS.skyY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('LANGIT', 1270, GOALS.skyY - 8);
  ctx.textAlign = 'left';
}

function drawBeam(ctx, a, b, kind) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const wood = kind === KIND_WOOD;
  ctx.lineCap = 'round';
  ctx.strokeStyle = wood ? PALETTE.wood : PALETTE.steel;
  ctx.lineWidth = wood ? 11 : 9;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  // Grain (wood) or a centre rib (steel).
  ctx.strokeStyle = wood ? 'rgba(122, 82, 40, 0.7)' : 'rgba(66, 80, 95, 0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(a.x + nx * 2, a.y + ny * 2);
  ctx.lineTo(b.x + nx * 2, b.y + ny * 2);
  ctx.stroke();
  // Nails (wood) or rivets (steel) at the ends, rust on steel.
  ctx.fillStyle = wood ? '#5e3a1a' : '#2e3a46';
  for (const p of [a, b]) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!wood) {
    ctx.strokeStyle = 'rgba(138, 90, 46, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x + dx * 0.3, a.y + dy * 0.3);
    ctx.lineTo(a.x + dx * 0.45, a.y + dy * 0.45);
    ctx.stroke();
  }
}

function drawBox(ctx, corners, kind) {
  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  for (let i = 1; i < 4; i += 1) ctx.lineTo(corners[i].x, corners[i].y);
  ctx.closePath();
  if (kind === KIND_CARGO || kind === KIND_BASKET) {
    ctx.fillStyle = PALETTE.cargo;
    ctx.fill();
    ctx.strokeStyle = PALETTE.cargoDark;
    ctx.lineWidth = 3;
    ctx.stroke();
    // Cross planks.
    ctx.strokeStyle = 'rgba(160, 106, 40, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    ctx.lineTo(corners[2].x, corners[2].y);
    ctx.moveTo(corners[1].x, corners[1].y);
    ctx.lineTo(corners[3].x, corners[3].y);
    ctx.stroke();
    return;
  }
  // Rocket: white body, red fins, a round window, a nose.
  ctx.fillStyle = PALETTE.rocketBody;
  ctx.fill();
  ctx.strokeStyle = '#9aa5b1';
  ctx.lineWidth = 2;
  ctx.stroke();
  const top = { x: (corners[0].x + corners[1].x) / 2, y: (corners[0].y + corners[1].y) / 2 };
  const bottom = { x: (corners[2].x + corners[3].x) / 2, y: (corners[2].y + corners[3].y) / 2 };
  const ux = top.x - bottom.x;
  const uy = top.y - bottom.y;
  const len = Math.hypot(ux, uy) || 1;
  const nx = -uy / len;
  const ny = ux / len;
  // Nose cone.
  ctx.fillStyle = PALETTE.rocketFin;
  ctx.beginPath();
  ctx.moveTo(top.x + nx * 10, top.y + ny * 10);
  ctx.lineTo(top.x - nx * 10, top.y - ny * 10);
  ctx.lineTo(top.x + (ux / len) * 16, top.y + (uy / len) * 16);
  ctx.closePath();
  ctx.fill();
  // Fins at the base.
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(bottom.x + nx * 12 * s, bottom.y + ny * 12 * s);
    ctx.lineTo(bottom.x + nx * 20 * s, bottom.y + ny * 20 * s);
    ctx.lineTo(bottom.x - (ux / len) * 14 + nx * 8 * s, bottom.y - (uy / len) * 14 + ny * 8 * s);
    ctx.closePath();
    ctx.fill();
  }
  // Window.
  const mid = { x: (top.x + bottom.x) / 2, y: (top.y + bottom.y) / 2 };
  ctx.fillStyle = '#6ab8ff';
  ctx.beginPath();
  ctx.arc(mid.x, mid.y, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3a5a7a';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawWheel(ctx, part) {
  const { hub, rim } = part;
  const r = Math.hypot(rim[0].x - hub.x, rim[0].y - hub.y);
  ctx.fillStyle = '#2e2e34';
  ctx.beginPath();
  ctx.arc(hub.x, hub.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4a4a55';
  ctx.beginPath();
  ctx.arc(hub.x, hub.y, r - 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a8a96';
  ctx.lineWidth = 2;
  for (const p of rim) {
    ctx.beginPath();
    ctx.moveTo(hub.x, hub.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  ctx.fillStyle = '#c9b8a8';
  ctx.beginPath();
  ctx.arc(hub.x, hub.y, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawBalloon(ctx, part, t) {
  const ring = part.ring;
  let cx = 0;
  let cy = 0;
  for (const p of ring) {
    cx += p.x;
    cy += p.y;
  }
  cx /= ring.length;
  cy /= ring.length;
  const r = Math.hypot(ring[0].x - cx, ring[0].y - cy);
  // Envelope: striped, with a highlight.
  ctx.fillStyle = PALETTE.balloon;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.beginPath();
  ctx.arc(cx - r * 0.35, cy - r * 0.4, r * 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120, 20, 50, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx + r * 0.5, cy, cx, cy + r);
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx - r * 0.5, cy, cx, cy + r);
  ctx.stroke();
  // Ropes down to the basket.
  ctx.strokeStyle = '#8a6a3a';
  ctx.lineWidth = 2;
  for (const [i, corner] of [[2, 1], [4, 0]]) {
    ctx.beginPath();
    ctx.moveTo(ring[i].x, ring[i].y);
    ctx.lineTo(part.basket.corners[corner].x, part.basket.corners[corner].y);
    ctx.stroke();
  }
  drawBox(ctx, part.basket.corners, KIND_BASKET);
  void t;
}

function drawWeight(ctx, part) {
  const p = part.p;
  ctx.fillStyle = PALETTE.weight;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#6a6a78';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 20, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#e8e8e8';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('10', p.x, p.y);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
}

function drawParts(ctx, world, t) {
  const { physics, parts } = world;
  // Beams and ropes first (under the boxes).
  for (const part of parts.parts) {
    if (part.kind === KIND_WOOD || part.kind === KIND_STEEL) {
      const link = part.links[0];
      if (!link || !link.alive) continue;
      drawBeam(ctx, physics.points[link.a], physics.points[link.b], part.kind);
    } else if (part.kind === KIND_ROPE) {
      ctx.strokeStyle = '#c9a06a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(part.points[0].x, part.points[0].y);
      for (let i = 1; i < part.points.length; i += 1) ctx.lineTo(part.points[i].x, part.points[i].y);
      ctx.stroke();
    }
  }
  for (const part of parts.parts) {
    if (part.kind === KIND_CARGO || part.kind === KIND_ROCKET) {
      drawBox(ctx, part.corners, part.kind);
      if (part.kind === KIND_ROCKET && part.thrust > 0) {
        // Flame under the base, flickering.
        const bottom = { x: (part.corners[2].x + part.corners[3].x) / 2, y: (part.corners[2].y + part.corners[3].y) / 2 };
        const top = { x: (part.corners[0].x + part.corners[1].x) / 2, y: (part.corners[0].y + part.corners[1].y) / 2 };
        const ux = top.x - bottom.x;
        const uy = top.y - bottom.y;
        const len = Math.hypot(ux, uy) || 1;
        const flick = 26 + hash(Math.floor(t * 60)) * 14;
        ctx.fillStyle = '#ffb347';
        ctx.beginPath();
        ctx.moveTo(bottom.x - 10, bottom.y);
        ctx.lineTo(bottom.x + 10, bottom.y);
        ctx.lineTo(bottom.x - (ux / len) * flick, bottom.y - (uy / len) * flick);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffe27a';
        ctx.beginPath();
        ctx.moveTo(bottom.x - 5, bottom.y);
        ctx.lineTo(bottom.x + 5, bottom.y);
        ctx.lineTo(bottom.x - (ux / len) * flick * 0.55, bottom.y - (uy / len) * flick * 0.55);
        ctx.closePath();
        ctx.fill();
      }
    } else if (part.kind === KIND_WHEEL) {
      drawWheel(ctx, part);
    } else if (part.kind === KIND_BALLOON) {
      drawBalloon(ctx, part, t);
    } else if (part.kind === KIND_WEIGHT) {
      drawWeight(ctx, part);
    }
  }
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    const a = Math.max(0, p.life / p.maxLife);
    if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(200, 190, 205, ${0.32 * a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'dust') {
      ctx.fillStyle = `rgba(201, 184, 168, ${0.8 * a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'splinter') {
      ctx.fillStyle = `rgba(176, 122, 62, ${a})`;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size / 2);
    } else if (p.kind === 'flame') {
      ctx.fillStyle = `rgba(255, 179, 71, ${a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'leaf') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size, p.size / 2, p.life, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawGhost(ctx, world, tools) {
  const g = tools.ghost();
  if (!g) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(125, 255, 138, 0.9)';
  ctx.fillStyle = 'rgba(125, 255, 138, 0.25)';
  ctx.lineWidth = 3;
  if (g.kind === KIND_WOOD || g.kind === KIND_STEEL || g.kind === KIND_ROPE) {
    ctx.beginPath();
    ctx.moveTo(g.x1, g.y1);
    ctx.lineTo(g.x2, g.y2);
    ctx.stroke();
    const len = Math.round(Math.hypot(g.x2 - g.x1, g.y2 - g.y1));
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(len), (g.x1 + g.x2) / 2, (g.y1 + g.y2) / 2 - 10);
    ctx.textAlign = 'left';
  } else if (g.kind === KIND_WHEEL) {
    ctx.beginPath();
    ctx.arc(g.x1, g.y1, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (g.kind === KIND_WEIGHT) {
    ctx.beginPath();
    ctx.arc(g.x1, g.y1, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (g.kind === KIND_BALLOON) {
    ctx.beginPath();
    ctx.arc(g.x1, g.y1, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    const w = g.kind === KIND_ROCKET ? 34 : 46;
    const h = g.kind === KIND_ROCKET ? 52 : 46;
    ctx.fillRect(g.x1 - w / 2, g.y1 - h / 2, w, h);
    ctx.strokeRect(g.x1 - w / 2, g.y1 - h / 2, w, h);
  }
  ctx.restore();
}

function drawGrid(ctx, world) {
  if (world.state.mode !== 'build') return;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= FIELD.width; x += BUILD.grid) {
    ctx.moveTo(x, 120);
    ctx.lineTo(x, FIELD.height);
  }
  for (let y = 120; y <= FIELD.height; y += BUILD.grid) {
    ctx.moveTo(0, y);
    ctx.lineTo(FIELD.width, y);
  }
  ctx.stroke();
}

function drawToolIcon(ctx, id, x, y) {
  const cx = x + TOOLBAR.w / 2;
  const cy = y + 20;
  ctx.strokeStyle = '#e8e8e8';
  ctx.fillStyle = '#e8e8e8';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  switch (id) {
    case KIND_WOOD:
      ctx.strokeStyle = PALETTE.wood;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy + 8);
      ctx.lineTo(cx + 12, cy - 8);
      ctx.stroke();
      break;
    case KIND_STEEL:
      ctx.strokeStyle = PALETTE.steel;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy + 8);
      ctx.lineTo(cx + 12, cy - 8);
      ctx.stroke();
      break;
    case KIND_ROPE:
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy);
      ctx.quadraticCurveTo(cx - 4, cy + 8, cx + 4, cy);
      ctx.quadraticCurveTo(cx + 8, cy - 6, cx + 12, cy);
      ctx.stroke();
      break;
    case KIND_WHEEL:
      ctx.beginPath();
      ctx.arc(cx, cy, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    case KIND_ROCKET:
      ctx.beginPath();
      ctx.moveTo(cx, cy - 12);
      ctx.lineTo(cx + 7, cy + 8);
      ctx.lineTo(cx - 7, cy + 8);
      ctx.closePath();
      ctx.stroke();
      break;
    case KIND_BALLOON:
      ctx.beginPath();
      ctx.arc(cx, cy - 4, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy + 4);
      ctx.lineTo(cx + 5, cy + 4);
      ctx.stroke();
      break;
    case KIND_CARGO:
      ctx.strokeRect(cx - 10, cy - 10, 20, 20);
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy - 10);
      ctx.lineTo(cx + 10, cy + 10);
      ctx.moveTo(cx + 10, cy - 10);
      ctx.lineTo(cx - 10, cy + 10);
      ctx.stroke();
      break;
    case KIND_WEIGHT:
      ctx.fillStyle = '#3c3c46';
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'erase':
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy - 8);
      ctx.lineTo(cx + 8, cy + 8);
      ctx.moveTo(cx + 8, cy - 8);
      ctx.lineTo(cx - 8, cy + 8);
      ctx.stroke();
      break;
    case 'play':
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy - 9);
      ctx.lineTo(cx + 9, cy);
      ctx.lineTo(cx - 5, cy + 9);
      ctx.closePath();
      ctx.fill();
      break;
    case 'reset':
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0.6, Math.PI * 1.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + 9, cy - 8);
      ctx.lineTo(cx + 9, cy + 2);
      ctx.lineTo(cx + 1, cy - 2);
      ctx.closePath();
      ctx.fill();
      break;
    case 'gravity':
      ctx.beginPath();
      ctx.moveTo(cx, cy + 10);
      ctx.lineTo(cx - 7, cy - 2);
      ctx.lineTo(cx + 7, cy - 2);
      ctx.closePath();
      ctx.fill();
      break;
    case 'wind':
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(cx - 11, cy + i * 7);
        ctx.quadraticCurveTo(cx, cy + i * 7 - 5, cx + 11, cy + i * 7);
        ctx.stroke();
      }
      break;
    default:
      break;
  }
}

function drawHud(ctx, world, tools) {
  const { state } = world;
  // Top bar.
  ctx.fillStyle = 'rgba(20, 12, 40, 0.78)';
  ctx.fillRect(0, 0, FIELD.width, 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SenjaWorks — Bengkel Fisika', 16, 35);
  // Mode badge.
  const modeText = state.mode === 'sim' ? 'SIM' : 'BUILD';
  ctx.fillStyle = state.mode === 'sim' ? '#ff8c42' : '#7dff8a';
  roundRect(ctx, 330, 14, 62, 28, 6);
  ctx.fill();
  ctx.fillStyle = '#1a1030';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(modeText, 361, 33);
  ctx.textAlign = 'left';
  // Goals checklist.
  const goals = [
    ['cargo', 'Kargo ke seberang'],
    ['sky', 'Capai langit'],
    ['load', 'Tahan beban'],
  ];
  ctx.font = '14px sans-serif';
  let gx = 420;
  for (const [key, label] of goals) {
    const done = state.goals[key];
    ctx.fillStyle = done ? '#7dff8a' : 'rgba(255, 255, 255, 0.55)';
    ctx.fillText(done ? '✓' : '○', gx, 34);
    ctx.fillStyle = done ? '#ffffff' : 'rgba(255, 255, 255, 0.75)';
    ctx.fillText(label, gx + 18, 34);
    gx += 18 + ctx.measureText(label).width + 22;
  }
  // Score.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`Skor ${state.score}`, 1150, 34);
  ctx.font = '14px sans-serif';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fillText(`Terbaik ${Math.max(state.best, state.score)}`, 1270, 34);
  ctx.textAlign = 'left';
  // Toolbar.
  for (const r of tools.toolbarRects()) {
    const active =
      r.id === tools.selected ||
      (r.id === 'gravity' && state.gravityLow) ||
      (r.id === 'wind' && state.windOn);
    ctx.fillStyle = active ? 'rgba(125, 255, 138, 0.25)' : 'rgba(20, 12, 40, 0.7)';
    roundRect(ctx, r.x, r.y, r.w, r.h, 8);
    ctx.fill();
    ctx.strokeStyle = active ? '#7dff8a' : 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = active ? 2 : 1;
    roundRect(ctx, r.x, r.y, r.w, r.h, 8);
    ctx.stroke();
    drawToolIcon(ctx, r.id, r.x, r.y);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(r.label, r.x + r.w / 2, r.y + r.h - 5);
    ctx.textAlign = 'left';
  }
  // Toasts.
  ctx.textAlign = 'center';
  ctx.font = 'bold 16px sans-serif';
  state.toasts.forEach((t, i) => {
    const a = Math.min(1, (t.life - t.t) / 0.6);
    ctx.fillStyle = `rgba(255, 215, 0, ${0.92 * a})`;
    const w = ctx.measureText(t.text).width + 36;
    roundRect(ctx, FIELD.width / 2 - w / 2, 150 + i * 44, w, 34, 8);
    ctx.fill();
    ctx.fillStyle = `rgba(40, 20, 10, ${a})`;
    ctx.fillText(t.text, FIELD.width / 2, 150 + i * 44 + 23);
  });
  ctx.textAlign = 'left';
}

/** Draw one frame. `tools` may be null in shot mode's first paint (never: shots pass tools). */
export function draw(ctx, world, tools) {
  const t = world.state.elapsed;
  ctx.save();
  if (world.state.shake > 0.1) {
    const s = world.state.shake;
    ctx.translate(s * (Math.sin(t * 127.1) * 0.6 + Math.sin(t * 311.7) * 0.4), s * (Math.cos(t * 141.3) * 0.6 + Math.cos(t * 271.9) * 0.4));
  }
  drawSky(ctx, t);
  drawHills(ctx);
  drawShed(ctx);
  drawProps(ctx, t);
  drawTerrain(ctx, t);
  drawGrid(ctx, world);
  drawParts(ctx, world, t);
  drawParticles(ctx, world);
  if (tools) drawGhost(ctx, world, tools);
  ctx.restore();
  if (tools) drawHud(ctx, world, tools);
}
