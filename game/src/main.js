// Boot: the canvas, the world, the tools, the sound, the input — and the fixed-step
// loop at 60 Hz. In shot mode (?shot=cover|build|fly|goal&seed=N) it stages the
// scene, plays it forward, paints one frame and sets window.__shotReady for the
// screenshot rig, and never starts the live loop (the frame must stay the staged
// one). In normal play the seed comes from the URL or the clock.

import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { createTools } from './tools.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { draw } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? Date.now() % 100000);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const world = createWorld(createRandom(seed));
const tools = createTools(world);
const audio = createAudio();
createInput(canvas, world, tools, audio);

const status = document.getElementById('status');
if (status) status.textContent = 'SenjaWorks — Bengkel Fisika. Bangun, lalu tekan Spasi untuk simulasi.';

if (shot) {
  // Deterministic scene: stage it, play it, paint it once.
  const staged = stageShot(shot, world, tools);
  world.state.best = staged.best;
  draw(ctx, world, tools);
  window.__shotReady = true;
} else {
  // Live play: fixed-step accumulator, sound follows the state.
  let last = performance.now();
  let acc = 0;
  let lastBroken = 0;
  let lastToasts = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    while (acc >= STEP) {
      world.step(STEP);
      acc -= STEP;
    }
    if (world.state.brokenCount > lastBroken) {
      audio.snap();
      lastBroken = world.state.brokenCount;
    }
    if (world.state.toasts.length > lastToasts) {
      audio.fanfare();
      lastToasts = world.state.toasts.length;
    }
    if (world.state.toasts.length < lastToasts) lastToasts = world.state.toasts.length;
    const firing = world.parts.parts.some((p) => p.kind === 'rocket' && p.thrust > 0);
    if (firing) audio.rocketStart();
    else audio.rocketStop();
    if (world.state.score > world.state.best) world.state.best = world.state.score;
    draw(ctx, world, tools);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
