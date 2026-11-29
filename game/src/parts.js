// The parts: what the player builds with. Each spawn creates physics points and
// links and returns { ok, part }; a part is a bag of points and links plus the
// handles the world and renderer need (corners for a box, ring for a balloon, p
// for the weight). Beam and box endpoints are JOINTS: a new joint within 16 px of
// an existing joint merges into it, so structures bolt together where they touch.
// A fresh part is lifted out of the ground before its links are made, so its rest
// lengths are measured at rest and it never spawns half-buried (a box spawned with
// its corners exactly on the ground line explodes — the lift is what prevents it).

import { BUILD, FIELD, PART } from './config.js';
import { LINK_ROD, LINK_ROPE, LINK_STEEL, LINK_WOOD, makeLink, makePoint } from './physics.js';

export const KIND_WOOD = 'wood';
export const KIND_STEEL = 'steel';
export const KIND_ROPE = 'rope';
export const KIND_WHEEL = 'wheel';
export const KIND_ROCKET = 'rocket';
export const KIND_BALLOON = 'balloon';
export const KIND_CARGO = 'cargo';
export const KIND_BASKET = 'basket';
export const KIND_WEIGHT = 'weight';

/** The surface a fresh part rests on when it is buried: the pit floor for a point
 *  already below the ground line inside the chasm, the ground line everywhere else.
 *  A deck beam laid across the chasm at the ground line rests ON the ground line
 *  (so the deck is level), while a beam dropped into the pit rests on the pit floor. */
function liftSurface(x, y) {
  return x >= 560 && x <= 760 && y > FIELD.groundY ? 720 : FIELD.groundY;
}

export function createParts(physics) {
  const parts = [];
  let nextId = 1;
  const newId = () => nextId++;

  function indexOf(p) {
    return physics.points.indexOf(p);
  }

  /** Add a link between two points and record it on the part. */
  function addLinkRecord(part, pa, pb, rest, stiff, breakAt, kind) {
    const link = makeLink(indexOf(pa), indexOf(pb), rest, stiff, breakAt, kind, part.id);
    if (physics.addLink(link) < 0) return false;
    part.links.push(link);
    return true;
  }

  /**
   * A joint point: an endpoint beams and boxes attach through. Within the merge
   * radius of an existing point it IS that point (structures bolt together) —
   * the nearest one wins, so a strut aimed at a wheel hub bolts to the hub
   * (distance 0) and not to a cargo corner 11 px away. Points already owned by
   * this part are never merged with, so a very short beam keeps two distinct ends.
   */
  function jointPoint(x, y, invMass, radius, partId, ownPoints) {
    let best = null;
    let bestD = BUILD.mergeRadius;
    for (const p of physics.points) {
      if (ownPoints.includes(p)) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best) return best;
    const p = makePoint(x, y, invMass, radius, partId);
    p.joint = true;
    if (physics.addPoint(p) < 0) return null;
    return p;
  }

  /** A plain point: no merging, never a joint (wheel rims, balloon ring, the weight). */
  function plainPoint(x, y, invMass, radius, partId, joint) {
    const p = makePoint(x, y, invMass, radius, partId);
    p.joint = joint;
    if (physics.addPoint(p) < 0) return null;
    return p;
  }

  /**
   * Lift a fresh part so its lowest OWN point rests on the surface (the ground
   * line, or the pit floor inside the chasm). Only its own points move — a joint
   * merged into another part stays where that part put it. Called before any
   * link is made, so rest lengths are measured at rest. A part floating above
   * the surface is left where it is (a wheel placed in the air stays in the
   * air); only a part buried in the ground is lifted out. Snapping a floating
   * part down to the surface would move a wheel out from under the strut that
   * was just aimed at it, and drag a beam laid across the chasm down to the
   * deck — so this only ever lifts, never lowers.
   */
  function liftOutOfGround(points, partId) {
    let push = 0;
    for (const p of points) {
      if (p.partId !== partId) continue;
      push = Math.max(push, p.y + p.r - liftSurface(p.x, p.y));
    }
    if (push <= 0) return;
    for (const p of points) {
      if (p.partId !== partId) continue;
      p.y -= push;
      p.py -= push;
    }
  }

  function dist(a, b) {
    return Math.hypot(b.x - a.x, b.y - a.y);
  }

  function spawnBeam(kind, x1, y1, x2, y2) {
    const id = newId();
    const part = { id, kind, links: [], points: [] };
    const linkKind = kind === KIND_STEEL ? LINK_STEEL : LINK_WOOD;
    const breakAt = kind === KIND_STEEL ? PART.steelBreak : PART.woodBreak;
    const a = jointPoint(x1, y1, 1, PART.beamRadius, id, part.points);
    const b = jointPoint(x2, y2, 1, PART.beamRadius, id, part.points);
    if (!a || !b) return { ok: false, reason: 'too many points' };
    part.points.push(a, b);
    liftOutOfGround(part.points, id);
    if (!addLinkRecord(part, a, b, dist(a, b), 0.9, breakAt, linkKind)) return { ok: false, reason: 'too many links' };
    parts.push(part);
    return { ok: true, part };
  }

  function spawnRope(x1, y1, x2, y2) {
    const id = newId();
    const part = { id, kind: KIND_ROPE, links: [], points: [] };
    const segs = PART.ropeSegments;
    const len = Math.hypot(x2 - x1, y2 - y1);
    for (let i = 0; i <= segs; i += 1) {
      const t = i / segs;
      const x = x1 + (x2 - x1) * t;
      const y = y1 + (y2 - y1) * t;
      // The ends are joints (a rope ties to things); the middle is plain cord.
      const p = i === 0 || i === segs
        ? jointPoint(x, y, 1, 3, id, part.points)
        : plainPoint(x, y, 1, 3, id, false);
      if (!p) return { ok: false, reason: 'too many points' };
      part.points.push(p);
    }
    liftOutOfGround(part.points, id);
    for (let i = 0; i < segs; i += 1) {
      if (!addLinkRecord(part, part.points[i], part.points[i + 1], len / segs, 0.9, PART.ropeBreak, LINK_ROPE)) {
        return { ok: false, reason: 'too many links' };
      }
    }
    parts.push(part);
    return { ok: true, part };
  }

  function spawnWheel(x, y) {
    const id = newId();
    const part = { id, kind: KIND_WHEEL, links: [], points: [] };
    const r = PART.wheelRadius;
    const hub = plainPoint(x, y, PART.wheelInvMass, 6, id, false);
    if (!hub) return { ok: false, reason: 'too many points' };
    part.points.push(hub);
    part.hub = hub;
    const rim = [];
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const p = plainPoint(x + Math.cos(a) * r, y + Math.sin(a) * r, PART.wheelInvMass, 5, id, false);
      if (!p) return { ok: false, reason: 'too many points' };
      rim.push(p);
      part.points.push(p);
    }
    part.rim = rim;
    liftOutOfGround(part.points, id);
    for (const p of rim) {
      if (!addLinkRecord(part, hub, p, r, 1, Infinity, LINK_ROD)) return { ok: false, reason: 'too many links' };
    }
    for (let i = 0; i < 8; i += 1) {
      const a = rim[i];
      const b = rim[(i + 1) % 8];
      if (!addLinkRecord(part, a, b, dist(a, b), 0.9, Infinity, LINK_ROD)) return { ok: false, reason: 'too many links' };
    }
    parts.push(part);
    return { ok: true, part };
  }

  /** A rigid box: four joint corners, edges and both diagonals, unbreakable. */
  function spawnBox(kind, x, y, w, h, invMass) {
    const id = newId();
    const part = { id, kind, links: [], points: [] };
    const corners = [];
    for (const [cx, cy] of [
      [x - w / 2, y - h / 2],
      [x + w / 2, y - h / 2],
      [x + w / 2, y + h / 2],
      [x - w / 2, y + h / 2],
    ]) {
      const p = jointPoint(cx, cy, invMass, 6, id, part.points);
      if (!p) return { ok: false, reason: 'too many points' };
      corners.push(p);
      part.points.push(p);
    }
    part.corners = corners;
    liftOutOfGround(part.points, id);
    for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]]) {
      if (!addLinkRecord(part, corners[i], corners[j], dist(corners[i], corners[j]), 1, Infinity, LINK_ROD)) {
        return { ok: false, reason: 'too many links' };
      }
    }
    parts.push(part);
    return { ok: true, part };
  }

  function spawnCargo(x, y) {
    return spawnBox(KIND_CARGO, x, y, PART.cargoSize, PART.cargoSize, PART.cargoInvMass);
  }

  /** A rocket: a small box with thrust from its base while the sim runs. */
  function spawnRocket(x, y) {
    const made = spawnBox(KIND_ROCKET, x, y, PART.rocketW, PART.rocketH, PART.rocketInvMass);
    if (!made.ok) return made;
    made.part.thrust = 0; // 0..1, set by the world while simulating
    return made;
  }

  /** A balloon: a ring of light points that lifts, with a little basket below. */
  function spawnBalloon(x, y) {
    const id = newId();
    const part = { id, kind: KIND_BALLOON, links: [], points: [] };
    const r = PART.balloonRadius;
    const ring = [];
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      const p = plainPoint(x + Math.cos(a) * r, y + Math.sin(a) * r, 3, 5, id, false);
      if (!p) return { ok: false, reason: 'too many points' };
      ring.push(p);
      part.points.push(p);
    }
    part.ring = ring;
    liftOutOfGround(part.points, id);
    for (let i = 0; i < 6; i += 1) {
      const a = ring[i];
      const b = ring[(i + 1) % 6];
      if (!addLinkRecord(part, a, b, dist(a, b), 1, Infinity, LINK_ROD)) return { ok: false, reason: 'too many links' };
    }
    const basket = spawnBox(KIND_BASKET, x, y + r + 34, 30, 24, 1);
    if (!basket.ok) return basket;
    part.basket = basket.part;
    // The basket hangs from the ring's two lower points (ring[2] lower right,
    // ring[4] lower left), one rope to each top corner, so it hangs centred.
    if (!addLinkRecord(part, ring[2], basket.part.corners[1], dist(ring[2], basket.part.corners[1]), 0.9, PART.ropeBreak, LINK_ROPE)) {
      return { ok: false, reason: 'too many links' };
    }
    if (!addLinkRecord(part, ring[4], basket.part.corners[0], dist(ring[4], basket.part.corners[0]), 0.9, PART.ropeBreak, LINK_ROPE)) {
      return { ok: false, reason: 'too many links' };
    }
    parts.push(part);
    return { ok: true, part };
  }

  /** The iron weight: one heavy point, for load-testing a bridge. */
  function spawnWeight(x, y) {
    const id = newId();
    const part = { id, kind: KIND_WEIGHT, links: [], points: [] };
    const p = plainPoint(x, y, PART.weightInvMass, PART.weightRadius, id, false);
    if (!p) return { ok: false, reason: 'too many points' };
    part.p = p;
    part.points.push(p);
    liftOutOfGround(part.points, id);
    parts.push(part);
    return { ok: true, part };
  }

  /** Erase a part (and, for a balloon, its basket) from the world. */
  function removePart(part) {
    const ids = [part.id];
    if (part.kind === KIND_BALLOON && part.basket) ids.push(part.basket.id);
    for (let i = parts.length - 1; i >= 0; i -= 1) {
      if (ids.includes(parts[i].id)) parts.splice(i, 1);
    }
    physics.removeParts(ids);
  }

  function clear() {
    parts.length = 0;
    physics.clearAll();
  }

  return {
    parts,
    spawnBeam,
    spawnRope,
    spawnWheel,
    spawnRocket,
    spawnBalloon,
    spawnCargo,
    spawnWeight,
    removePart,
    clear,
  };
}
