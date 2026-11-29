// The physics core: verlet points and distance links, with ground-segment collision,
// point-to-point collision, point-to-beam collision, link breaking under strain, and
// a fixed-step integrator. No drawing and no browser in here — the world owns the
// state, this owns the motion.

import { FIELD, SIM } from './config.js';

export const LINK_WOOD = 'wood';
export const LINK_STEEL = 'steel';
export const LINK_ROPE = 'rope';
export const LINK_ROD = 'rod';

/**
 * A verlet point: current and previous position, inverse mass (0 = pinned), a radius
 * for collisions, and the id of the part it belongs to (so a part can be erased).
 */
export function makePoint(x, y, invMass, radius, partId) {
  return { x, y, px: x, py: y, invMass, r: radius, partId, fx: 0, fy: 0 };
}

/**
 * A distance link between two points. `stiff` is the fraction of the error corrected
 * per iteration; `breakAt` is the strain (|len-rest|/rest) that snaps it (Infinity =
 * unbreakable, e.g. inside a rigid body). Rope links only pull, never push.
 * `partId` is the part that owns the link, so erasing a part removes its links even
 * when an endpoint joint belongs to another part.
 */
export function makeLink(a, b, rest, stiff, breakAt, kind, partId) {
  return { a, b, rest, stiff, breakAt, kind, partId, alive: true };
}

export function createPhysics(terrain) {
  const points = [];
  const links = [];

  // Which parts are bolted together (directly or through other parts), as a
  // union-find over part ids, rebuilt lazily whenever a link is added or
  // breaks. Segment collision skips parts of the same assembly: a wheel tucked
  // under a cargo box is joined to it by a strut, so its rim must not scrape
  // the box's bottom edge and jam the cart — the strut already holds them
  // apart. Parts that merely touch (a weight on a bridge, a box on a deck) are
  // in different assemblies and still collide. Ropes do NOT bolt parts
  // together: a rope only tethers, so a cargo tied to a bridge still rests on
  // the deck instead of passing through it.
  const partParent = new Map();
  let partLinksDirty = true;
  function findPart(id) {
    let r = id;
    while (partParent.has(r) && partParent.get(r) !== r) r = partParent.get(r);
    let n = id;
    while (partParent.has(n) && partParent.get(n) !== r) {
      const next = partParent.get(n);
      partParent.set(n, r);
      n = next;
    }
    return r;
  }
  function rebuildPartUnions() {
    partParent.clear();
    for (const l of links) {
      if (!l.alive || l.kind === LINK_ROPE) continue;
      const pa = points[l.a].partId;
      const pb = points[l.b].partId;
      if (pa === pb) continue;
      const ra = findPart(pa);
      const rb = findPart(pb);
      if (ra !== rb) partParent.set(ra, rb);
    }
    partLinksDirty = false;
  }

  function addPoint(point) {
    if (points.length >= SIM.maxPoints) return -1;
    points.push(point);
    return points.length - 1;
  }

  function addLink(link) {
    if (links.length >= SIM.maxLinks) return -1;
    links.push(link);
    partLinksDirty = true;
    return links.length - 1;
  }

  /** Push a point out of the terrain polyline; returns impact speed in px/s (0 = no touch).
   *  `vx`, `vy` are the point's per-substep displacement; `h` is the substep length.
   *
   *  The polyline is the top surface of solid ground (the solid is always below it,
   *  in the direction the polyline travels), so the push-out normal of a segment is
   *  its left-hand normal (dy, -dx): up on flat ground, into the pit on the walls,
   *  up on the pit floor. Pushing along (point - closest) instead drives a point
   *  that is already under the surface deeper into the ground, and the solver then
   *  holds it there — a box sinks until its top corners touch the ground. */
  function collideGround(p, vx, vy, h) {
    let impact = 0;
    for (let s = 0; s < terrain.length - 1; s += 1) {
      const a = terrain[s];
      const b = terrain[s + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len === 0) continue;
      // Outward normal: the solid is below the polyline, so the normal points up.
      const nx = dy / len;
      const ny = -dx / len;
      // Closest point on the segment, and how far along it (0/1 = an endpoint).
      let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (len * len);
      t = Math.max(0, Math.min(1, t));
      const cx = a.x + dx * t;
      const cy = a.y + dy * t;
      let pushX;
      let pushY;
      let depth;
      if (t > 0 && t < 1) {
        // Interior: signed distance from the segment line along the outward normal.
        const sd = (p.x - a.x) * nx + (p.y - a.y) * ny;
        if (sd >= p.r) continue;
        depth = p.r - sd;
        pushX = nx;
        pushY = ny;
      } else {
        // Endpoint: push radially away from the vertex.
        const rx = p.x - cx;
        const ry = p.y - cy;
        const d = Math.hypot(rx, ry);
        if (d >= p.r || d === 0) continue;
        depth = p.r - d;
        pushX = rx / d;
        pushY = ry / d;
      }
      p.x += pushX * depth;
      p.y += pushY * depth;
      p.grounded = true;
      const vn = vx * pushX + vy * pushY;
      if (vn >= 0) continue;
      impact = Math.max(impact, -vn / h);
      // Bounce with restitution 0.35, tangential friction keeps 92% of slide speed.
      const tx = -pushY;
      const ty = pushX;
      const vt = vx * tx + vy * ty;
      const vnNew = -vn * 0.35;
      const vtNew = vt * 0.92;
      p.px = p.x - (vnNew * pushX + vtNew * tx);
      p.py = p.y - (vnNew * pushY + vtNew * ty);
    }
    return impact;
  }

  /**
   * Point-to-beam collision: a point resting on a beam's middle must not fall
   * through it. Links are lines, but the points only collide with each other,
   * so a ball dropped between two joints of a deck passes straight through the
   * deck and into the pit. Here each live beam (wood, steel, or a rigid edge)
   * is a capsule of its half-width, and a point overlapping it is pushed out
   * along the segment normal, the push shared with the segment's endpoints by
   * inverse mass — so the load reaches the structure (a weight on a bridge
   * stresses the bridge) instead of floating on it. Ropes are too thin to
   * catch anything and are skipped; a point never collides with a link it
   * belongs to, and never with a beam of its own assembly (see the union-find).
   *
   * Cost guard: each beam first rejects points outside its bounding box
   * (expanded by the largest point radius plus the beam half-width), so the
   * full capsule test only runs for points near the beam. Without it the pass
   * is links x points per solver iteration, which at the caps (900 x 600 x 12)
   * is far over the frame budget.
   */
  function collideSegments() {
    if (partLinksDirty) rebuildPartUnions();
    for (let li = 0; li < links.length; li += 1) {
      const link = links[li];
      if (!link.alive || link.kind === LINK_ROPE) continue;
      const half = link.kind === LINK_WOOD ? 5.5 : link.kind === LINK_STEEL ? 4 : 3;
      const a = points[link.a];
      const b = points[link.b];
      if (!a || !b) continue;
      const aPart = findPart(a.partId);
      const bPart = findPart(b.partId);
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const lenSq = abx * abx + aby * aby;
      if (lenSq === 0) continue;
      const pad = 32;
      const minX = Math.min(a.x, b.x) - pad;
      const maxX = Math.max(a.x, b.x) + pad;
      const minY = Math.min(a.y, b.y) - pad;
      const maxY = Math.max(a.y, b.y) + pad;
      for (let pi = 0; pi < points.length; pi += 1) {
        const p = points[pi];
        if (p === a || p === b || p.invMass === 0) continue;
        if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;
        // Same assembly as either end of the beam: joined, not colliding.
        const pPart = findPart(p.partId);
        if (pPart === aPart || pPart === bPart) continue;
        let t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / lenSq;
        t = Math.max(0, Math.min(1, t));
        const cx = a.x + abx * t;
        const cy = a.y + aby * t;
        const dx = p.x - cx;
        const dy = p.y - cy;
        const minD = p.r + half;
        const dSq = dx * dx + dy * dy;
        if (dSq >= minD * minD || dSq === 0) continue;
        const d = Math.sqrt(dSq);
        const nx = dx / d;
        const ny = dy / d;
        const push = minD - d;
        const segInv = (1 - t) * a.invMass + t * b.invMass;
        const total = p.invMass + segInv;
        if (total === 0) continue;
        const wp = p.invMass / total;
        const wa = ((1 - t) * a.invMass) / total;
        const wb = (t * b.invMass) / total;
        p.x += nx * push * wp;
        p.y += ny * push * wp;
        a.x -= nx * push * wa;
        a.y -= ny * push * wa;
        b.x -= nx * push * wb;
        b.y -= ny * push * wb;
        // Bounce the point off the beam, judged from its integration velocity.
        const vn = p.ovx * nx + p.ovy * ny;
        if (vn < 0) {
          const tx = -ny;
          const ty = nx;
          const vt = p.ovx * tx + p.ovy * ty;
          const vnNew = -vn * 0.3;
          const vtNew = vt * 0.9;
          p.px = p.x - (vnNew * nx + vtNew * tx);
          p.py = p.y - (vnNew * ny + vtNew * ty);
        }
      }
    }
  }

  /** Cheap circle collision between free points (n is small: a few hundred at most). */
  function collidePoints() {
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i];
      if (a.invMass === 0) continue;
      for (let j = i + 1; j < points.length; j += 1) {
        const b = points[j];
        if (b.invMass === 0) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        const dSq = dx * dx + dy * dy;
        if (dSq >= min * min || dSq === 0) continue;
        const d = Math.sqrt(dSq);
        const push = (min - d) / d;
        const wa = a.invMass / (a.invMass + b.invMass);
        const wb = b.invMass / (a.invMass + b.invMass);
        a.x -= dx * push * wa;
        a.y -= dy * push * wa;
        b.x += dx * push * wb;
        b.y += dy * push * wb;
      }
    }
  }

  /**
   * One constraint pass (a single iteration). Returns the links that snapped this
   * pass (for splinters and sound), so the caller can react without the solver
   * knowing about effects.
   */
  function solveLinksOnce() {
    const broken = [];
    for (let i = 0; i < links.length; i += 1) {
      const link = links[i];
      if (!link.alive) continue;
      const a = points[link.a];
      const b = points[link.b];
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist === 0) continue;
      const strain = (dist - link.rest) / link.rest;
      if (link.breakAt !== Infinity && Math.abs(strain) > link.breakAt) {
        link.alive = false;
        partLinksDirty = true;
        broken.push({ link, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, strain });
        continue;
      }
      if (link.kind === LINK_ROPE && dist < link.rest) continue; // rope never pushes
      const diff = ((dist - link.rest) / dist) * link.stiff;
      const wa = a.invMass / (a.invMass + b.invMass);
      const wb = b.invMass / (a.invMass + b.invMass);
      if (a.invMass === 0 && b.invMass === 0) continue;
      a.x += dx * diff * wa;
      a.y += dy * diff * wa;
      b.x -= dx * diff * wb;
      b.y -= dy * diff * wb;
    }
    return broken;
  }

  /**
   * Advance the world one fixed step. `forces` is a callback run before integration
   * (rockets, balloons, wind) that may add to each point's fx/fy. Returns impacts:
   * [{x, y, speed}] for dust and shake, and the links broken this step.
   *
   * The constraint iterations and the collisions run together: integrate, then
   * repeat (solve links, collide points, collide segments, collide ground) so the
   * solver and the ground converge on the same positions. Colliding only before
   * the solver lets the solver push resting bodies back into the ground, a little
   * deeper every step, until they sink through it.
   *
   * Ground contact also gives structural joints static friction: a joint resting
   * on the ground is anchored horizontally (it may move at most 0.03 px from
   * where it first came to rest), so the wind cannot shove a whole bridge
   * sideways along the dirt.
   * Without it the solver drags a structure's feet along the ground, because the
   * ground only ever pushed up. Fast-sliding points and non-joints (wheel rims,
   * the iron weight) are exempt, so wheels still roll and crates still slide
   * when something really shoves them. And an assembly under a real horizontal
   * force — a tilted rocket firing, |fx| over 500 on any of its points, where
   * the wind never exceeds ~115 — is exempt too: a rocket sled must be able to
   * accelerate from rest instead of crawling at the creep limit.
   */
  function step(dt, gravity, forces) {
    const impacts = [];
    let broken = [];
    const h = dt / SIM.substeps;
    for (let s = 0; s < SIM.substeps; s += 1) {
      for (const p of points) {
        p.fx = 0;
        p.fy = 0;
      }
      if (forces) forces(points, h);
      // Assemblies under a real horizontal push (a firing rocket) are exempt
      // from static friction this substep; the wind alone never reaches it.
      if (partLinksDirty) rebuildPartUnions();
      const powered = new Set();
      for (const p of points) {
        if (Math.abs(p.fx) > 500) powered.add(findPart(p.partId));
      }
      for (let i = 0; i < points.length; i += 1) {
        const p = points[i];
        // The static-friction anchor is set once, when the joint first comes
        // to rest on the ground, and held while it stays in contact: clamping
        // to a fixed anchor holds the joint, while re-basing the anchor every
        // substep lets it creep 0.03 px per substep (~3.6 px/s) under a
        // sustained push. While the joint is still sliding fast (|ovx| >= 1),
        // not a joint, or under thrust (powered), friction cannot hold it, so
        // the anchor follows the point — when it does slow down it pins where
        // it stopped, not where it first touched. Lift-off clears the anchor.
        if (!p.grounded) {
          p.anchorX = null;
        } else if (!p.joint || Math.abs(p.ovx) >= 1 || powered.has(findPart(p.partId))) {
          p.anchorX = p.x;
        } else if (p.anchorX == null) {
          p.anchorX = p.x;
        }
        p.grounded = false;
        if (p.invMass === 0) continue;
        const vx = (p.x - p.px) * 0.995;
        const vy = (p.y - p.py) * 0.995;
        p.px = p.x;
        p.py = p.y;
        p.x += vx + p.fx * p.invMass * h * h;
        p.y += vy + (p.fy * p.invMass + gravity) * h * h;
        // The integration velocity, before the solver runs. The ground bounce is
        // judged from this, never from the post-solver displacement: the solver's
        // positional corrections are not impact velocity, and treating them as
        // such injects energy and shakes resting bodies apart.
        p.ovx = vx;
        p.ovy = vy;
      }
      const hardest = new Map();
      for (let iter = 0; iter < SIM.iterations; iter += 1) {
        broken = broken.concat(solveLinksOnce());
        collidePoints();
        collideSegments();
        for (let i = 0; i < points.length; i += 1) {
          const p = points[i];
          if (p.invMass === 0) continue;
          const impact = collideGround(p, p.ovx, p.ovy, h);
          if (impact > 140) hardest.set(p, Math.max(hardest.get(p) ?? 0, impact));
          if (
            p.grounded && p.joint && p.anchorX !== null && Math.abs(p.ovx) < 1 &&
            !powered.has(findPart(p.partId))
          ) {
            const dx = p.x - p.anchorX;
            const MAX_CREEP = 0.03;
            if (dx > MAX_CREEP) {
              p.x = p.anchorX + MAX_CREEP;
              p.px = p.x;
            } else if (dx < -MAX_CREEP) {
              p.x = p.anchorX - MAX_CREEP;
              p.px = p.x;
            }
          }
        }
      }
      for (const [p, speed] of hardest) impacts.push({ x: p.x, y: p.y, speed });
    }
    return { impacts, broken };
  }

  /** Remove every point/link whose partId is in `partIds`; returns links removed.
   *  A link is removed when its own partId is gone, so a shared joint point that
   *  belongs to another part survives with the other part's links intact. */
  function removeParts(partIds) {
    const gone = new Set(partIds);
    let removedLinks = 0;
    partLinksDirty = true;
    for (let i = links.length - 1; i >= 0; i -= 1) {
      if (gone.has(links[i].partId)) {
        links.splice(i, 1);
        removedLinks += 1;
      }
    }
    removePointObjects(points.filter((p) => gone.has(p.partId)));
    return removedLinks;
  }

  /** Remove the given point objects (and any link touching one), remapping indices. */
  function removePointObjects(objs) {
    if (objs.length === 0) return;
    const gone = new Set(objs);
    partLinksDirty = true;
    // Snapshot each surviving link's point objects before indices shift.
    for (const link of links) {
      link.pa = points[link.a];
      link.pb = points[link.b];
    }
    for (let i = links.length - 1; i >= 0; i -= 1) {
      if (gone.has(links[i].pa) || gone.has(links[i].pb)) links.splice(i, 1);
    }
    const indexMap = new Map();
    const kept = [];
    for (const p of points) {
      if (gone.has(p)) continue;
      indexMap.set(p, kept.length);
      kept.push(p);
    }
    points.length = 0;
    for (const p of kept) points.push(p);
    for (const link of links) {
      link.a = indexMap.get(link.pa);
      link.b = indexMap.get(link.pb);
      delete link.pa;
      delete link.pb;
    }
  }

  function clearAll() {
    points.length = 0;
    links.length = 0;
    partLinksDirty = true;
  }

  return { points, links, addPoint, addLink, step, removeParts, removePointObjects, clearAll, collideGround };
}
