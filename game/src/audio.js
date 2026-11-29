// Sound, synthesized with WebAudio — no audio files. The context is created lazily
// on the first user gesture (browsers block audio before that), and every call
// before it is a no-op, so headless screenshot runs stay silent and error-free.

export function createAudio() {
  let ctx = null;
  let rocketGain = null;
  let rocketSrc = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      return true;
    } catch {
      return false;
    }
  }

  function blip(freq, dur, type, vol) {
    if (!ensure()) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + dur);
  }

  function noiseBurst(dur, vol, freq) {
    if (!ensure()) return;
    const t = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(t);
  }

  return {
    ensure,
    /** A soft click when a part is placed. */
    click() {
      blip(660, 0.07, 'square', 0.12);
    },
    /** A low thud, louder for harder impacts. */
    thud(strength) {
      blip(90 + Math.min(60, strength / 10), 0.16, 'sine', Math.min(0.4, 0.1 + strength / 800));
    },
    /** A crack when a link snaps. */
    snap() {
      noiseBurst(0.12, 0.25, 1800);
    },
    /** A little ascending fanfare when a goal fires. */
    fanfare() {
      if (!ensure()) return;
      [523, 659, 784, 1047].forEach((f, i) => {
        setTimeout(() => blip(f, 0.22, 'triangle', 0.18), i * 110);
      });
    },
    /** Start the rocket's looping hiss while any rocket thrusts. */
    rocketStart() {
      if (!ensure() || rocketSrc) return;
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      rocketSrc = ctx.createBufferSource();
      rocketSrc.buffer = buf;
      rocketSrc.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 900;
      rocketGain = ctx.createGain();
      rocketGain.gain.value = 0.05;
      rocketSrc.connect(f).connect(rocketGain).connect(ctx.destination);
      rocketSrc.start();
    },
    rocketStop() {
      if (!rocketSrc) return;
      try {
        rocketSrc.stop();
      } catch {
        // Already stopped.
      }
      rocketSrc = null;
      rocketGain = null;
    },
  };
}
