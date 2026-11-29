// The screenshot scenes behind ?shot=cover|build|fly|goal. Each one builds a real
// structure with the same place() calls the player uses, then plays the real rules
// forward for a fixed number of steps, so the frame is what a short game really
// looks like — and the same seed always gives the same frame.

import { STEP } from './config.js';
import { MODE_SIM } from './world.js';
import { SCREEN_PLAY } from './render.js';

/**
 * A truss bridge across the chasm: the bottom chord lies on the ground line at
 * both ends (so the ground holds it up), with posts rising from the middle deck
 * joints, a top chord, and diagonals that triangulate every bay. Every joint is
 * part of a triangle — a deck with dangling posts tips over, this one stands.
 */
function buildTrussBridge(world) {
  world.place('wood', 540, 600, 620, 600);
  world.place('wood', 620, 600, 700, 600);
  world.place('wood', 700, 600, 780, 600);
  world.place('wood', 620, 600, 620, 556);
  world.place('wood', 700, 600, 700, 556);
  world.place('wood', 620, 556, 700, 556);
  world.place('wood', 540, 600, 620, 556);
  world.place('wood', 780, 600, 700, 556);
  world.place('wood', 620, 600, 700, 556);
  world.place('wood', 700, 600, 620, 556);
}

/** A pyramid tower: wide base, two leaning legs, one cross beam — it stands. */
function buildPyramidTower(world, x) {
  world.place('wood', x - 60, 600, x + 60, 600);
  world.place('wood', x - 60, 600, x, 520);
  world.place('wood', x + 60, 600, x, 520);
  world.place('wood', x - 30, 560, x + 30, 560);
}

/** A rocket cart: cargo box on two wheels with a rocket on top, axles linking them. */
function buildRocketCart(world, x, y) {
  world.place('cargo', x, y);
  world.place('wheel', x - 26, y + 34);
  world.place('wheel', x + 26, y + 34);
  world.place('steel', x - 23, y + 23, x - 26, y + 34);
  world.place('steel', x + 23, y + 23, x + 26, y + 34);
  world.place('rocket', x, y - 49);
}

function runSteps(world, count) {
  world.state.mode = MODE_SIM;
  for (let i = 0; i < count; i += 1) world.step(STEP);
}

/**
 * Set `world` to the named scene (cover, build, fly or goal; any other name is
 * cover) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world, tools) {
  world.reset();
  if (name === 'build') {
    // Build mode: a pyramid tower half-finished, a wheel waiting for an axle, a
    // rope and a steel beam staged, and a ghost beam being dragged from the
    // tower top — the toolbar, grid and ghost visible.
    tools.select('wood');
    buildPyramidTower(world, 400);
    world.place('wheel', 490, 566);
    world.place('steel', 340, 600, 340, 540);
    world.place('cargo', 250, 577);
    world.place('wood', 545, 600, 620, 600);
    world.place('wood', 620, 600, 700, 600);
    tools.stageDrag(400, 520, 470, 430);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'fly') {
    // A rocket cart climbing with a smoke trail, while below it the truss bridge
    // holds under a weight dropped close above it, and a balloon rises right.
    // 50 steps: the cart is mid-frame, still climbing, not yet out the top.
    buildTrussBridge(world);
    buildRocketCart(world, 380, 520);
    world.place('weight', 655, 500);
    world.place('balloon', 1010, 380);
    runSteps(world, 50);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'goal') {
    // The payoff: the cargo crate rests on the far platform (the goal fires for
    // real), a truss bridge stands across the chasm, a pyramid tower rises left,
    // and a balloon drifts up right. 105 steps: the goal has fired and the
    // balloon is still in frame.
    buildTrussBridge(world);
    buildPyramidTower(world, 400);
    world.place('cargo', 1030, 577);
    world.place('balloon', 1010, 380);
    runSteps(world, 105);
    return { screen: SCREEN_PLAY, best: 100 };
  }
  // Cover: the truss bridge holding under a falling weight, the rocket cart
  // lifting off with smoke, a balloon drifting up — toolbar and goals visible.
  // The cart starts at x=480: thrust follows the rocket's tilt, so it veers
  // left as it climbs; starting right keeps it in frame at 70 steps, high
  // enough that the sky goal has fired and the toast shows.
  buildTrussBridge(world);
  buildRocketCart(world, 480, 520);
  world.place('weight', 655, 430);
  world.place('balloon', 1010, 380);
  world.place('cargo', 655, 577);
  runSteps(world, 70);
  return { screen: SCREEN_PLAY, best: 0 };
}
