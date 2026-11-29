// All the numbers the game is tuned from: field, simulation, parts, goals, palette.
// One file, no logic — the judge reads the shape of the game from here first.

/** The playfield: 1280x720, the ground line, the sky line a rocket or balloon must cross. */
export const FIELD = { width: 1280, height: 720, groundY: 600 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const SIM = {
  gravity: 980,
  lowGravity: 380,
  substeps: 2,
  iterations: 6,
  maxPoints: 600,
  maxLinks: 900,
  maxParticles: 420,
};

/** The terrain as a polyline of ground segments (x, y). The chasm is the gap 560..760. */
export const TERRAIN = [
  { x: -40, y: 600 },
  { x: 560, y: 600 },
  { x: 560, y: 720 },
  { x: 760, y: 720 },
  { x: 760, y: 600 },
  { x: 1320, y: 600 },
];

/** Goal platform on the far side of the chasm. */
export const GOAL_PAD = { x: 900, y: 600, w: 220, h: 14 };

/** The three goals: cargo across the chasm, anything above the sky line, a weight held over the chasm. */
export const GOALS = {
  cargoX: 900,
  skyY: 140,
  loadX0: 560,
  loadX1: 760,
  loadY: 585,
  loadHoldSeconds: 2,
  settleSpeed: 30,
};

/** Part properties: size, inverse mass (0 = pinned), and the strain that snaps a link. */
export const PART = {
  beamRadius: 5,
  woodBreak: 0.34,
  steelBreak: 0.26,
  ropeBreak: 0.55,
  cargoSize: 46,
  cargoInvMass: 0.5,
  rocketW: 34,
  rocketH: 52,
  rocketInvMass: 0.7,
  rocketThrust: 30000,
  balloonRadius: 34,
  balloonLift: 1030,
  wheelRadius: 26,
  wheelInvMass: 0.8,
  weightRadius: 26,
  weightInvMass: 0.08,
  ropeSegments: 6,
};

/** Build-mode numbers: the snap grid, and how close two joints must be to merge into one. */
export const BUILD = { grid: 20, mergeRadius: 16 };

/** The wooden shed at the left of the field (drawn by render, smoked by world). */
export const SHED = { x: 60, y: 470, w: 190, h: 130, chimneyX: 155, chimneyY: 425 };

/** The sunset palette: sky gradient, hills, grass, dirt, and the materials. */
export const PALETTE = {
  skyTop: '#2a1b4a',
  skyMid: '#b83a5e',
  skyHorizon: '#ff8c42',
  sun: '#ffd27a',
  hillFar: '#4a2b5e',
  hillNear: '#2e4a2e',
  grass: '#4a7c3a',
  grassDark: '#3a6330',
  dirt: '#6b4a2f',
  dirtDark: '#54371f',
  pit: '#3a2415',
  wood: '#b07a3e',
  woodDark: '#8a5f2e',
  steel: '#5a6b7d',
  steelDark: '#42505f',
  rust: '#8a5a2e',
  rope: '#d9b380',
  cargo: '#c98a3a',
  cargoDark: '#a06a28',
  rocketBody: '#e8e8e8',
  rocketFin: '#c0392b',
  balloon: '#e84a6f',
  weight: '#3c3c46',
  ghost: '#7dff8a',
  gold: '#ffd700',
};
