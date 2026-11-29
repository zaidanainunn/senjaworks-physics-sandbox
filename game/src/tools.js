// The build tools: the toolbar (what the player can place), the mouse drag that
// draws beams and ropes, the ghost preview, snap-to-grid, and erase. The world
// owns the parts; this owns the pointer. The toolbar geometry lives here so the
// renderer draws the same buttons the input code hit-tests.

import { BUILD } from './config.js';
import { KIND_BALLOON, KIND_CARGO, KIND_ROCKET, KIND_ROPE, KIND_STEEL, KIND_WEIGHT, KIND_WHEEL, KIND_WOOD } from './parts.js';

export const TOOLBAR = { x: 8, y: 64, w: 46, h: 46, gap: 6 };

/** The toolbar, left to right: parts, then erase, then the sim controls. */
export const TOOL_DEFS = [
  { id: KIND_WOOD, label: 'Kayu', key: '1' },
  { id: KIND_STEEL, label: 'Baja', key: '2' },
  { id: KIND_ROPE, label: 'Tali', key: '3' },
  { id: KIND_WHEEL, label: 'Roda', key: '4' },
  { id: KIND_ROCKET, label: 'Roket', key: '5' },
  { id: KIND_BALLOON, label: 'Balon', key: '6' },
  { id: KIND_CARGO, label: 'Kargo', key: '7' },
  { id: KIND_WEIGHT, label: 'Beban', key: '8' },
  { id: 'erase', label: 'Hapus', key: '9' },
  { id: 'play', label: 'Main', key: ' ' },
  { id: 'reset', label: 'Ulang', key: 'r' },
  { id: 'gravity', label: 'Gravitasi', key: 'g' },
  { id: 'wind', label: 'Angin', key: 'w' },
];

const BEAM_TOOLS = new Set([KIND_WOOD, KIND_STEEL, KIND_ROPE]);

export function createTools(world) {
  let selected = KIND_WOOD;
  let drag = null; // {x1, y1, x2, y2} while a beam/rope is being drawn
  let mouse = { x: 640, y: 300, down: false };

  function toolbarRects() {
    return TOOL_DEFS.map((def, i) => ({
      ...def,
      x: TOOLBAR.x + i * (TOOLBAR.w + TOOLBAR.gap),
      y: TOOLBAR.y,
      w: TOOLBAR.w,
      h: TOOLBAR.h,
    }));
  }

  function toolbarHit(x, y) {
    for (const r of toolbarRects()) {
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r.id;
    }
    return null;
  }

  function snap(v) {
    return Math.round(v / BUILD.grid) * BUILD.grid;
  }

  function select(id) {
    if (id === 'play') {
      world.state.mode = world.state.mode === 'sim' ? 'build' : 'sim';
      return;
    }
    if (id === 'reset') {
      world.reset();
      return;
    }
    if (id === 'gravity') {
      world.state.gravityLow = !world.state.gravityLow;
      return;
    }
    if (id === 'wind') {
      world.state.windOn = !world.state.windOn;
      return;
    }
    if (id === 'erase') {
      selected = 'erase';
      return;
    }
    selected = id;
  }

  /** The ghost preview: what would be placed at the pointer right now. */
  function ghost() {
    if (world.state.mode !== 'build') return null;
    if (drag) return { kind: selected, x1: drag.x1, y1: drag.y1, x2: drag.x2, y2: drag.y2 };
    const x = snap(mouse.x);
    const y = snap(mouse.y);
    if (BEAM_TOOLS.has(selected)) return null; // beams need a drag, not a hover
    return { kind: selected, x1: x, y1: y, x2: x, y2: y };
  }

  function eraseAt(x, y) {
    // The part whose nearest point is closest to the click, within 18 px.
    let best = null;
    let bestD = 18;
    for (const part of world.parts.parts) {
      for (const p of part.points) {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bestD) {
          bestD = d;
          best = part;
        }
      }
    }
    if (best) world.parts.removePart(best);
    return best !== null;
  }

  function pointerDown(x, y) {
    mouse = { x, y, down: true };
    if (world.state.mode !== 'build') return;
    const hit = toolbarHit(x, y);
    if (hit) {
      select(hit);
      return;
    }
    if (y < 64) return; // the top bar is not the field
    if (selected === 'erase') {
      eraseAt(x, y);
      return;
    }
    const sx = snap(x);
    const sy = snap(y);
    if (BEAM_TOOLS.has(selected)) {
      drag = { x1: sx, y1: sy, x2: sx, y2: sy };
      return;
    }
    world.place(selected, sx, sy);
  }

  function pointerMove(x, y) {
    mouse = { x, y, down: mouse.down };
    if (drag) {
      drag.x2 = snap(x);
      drag.y2 = snap(y);
    }
  }

  function pointerUp(x, y) {
    mouse = { x, y, down: false };
    if (!drag) return;
    const d = drag;
    drag = null;
    if (world.state.mode !== 'build') return;
    if (Math.hypot(d.x2 - d.x1, d.y2 - d.y1) < BUILD.grid) return; // too short to be a beam
    world.place(selected, d.x1, d.y1, d.x2, d.y2);
  }

  /** Set up a fake drag for the build screenshot (a beam being drawn). */
  function stageDrag(x1, y1, x2, y2) {
    drag = { x1, y1, x2, y2 };
  }

  return {
    get selected() {
      return selected;
    },
    get drag() {
      return drag;
    },
    get mouse() {
      return mouse;
    },
    select,
    ghost,
    toolbarRects,
    toolbarHit,
    pointerDown,
    pointerMove,
    pointerUp,
    stageDrag,
    eraseAt,
    snap,
  };
}
