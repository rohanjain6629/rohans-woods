import { config } from '../config.js';
import { clamp, smoothstep } from '../utils/random.js';

// Ambient forest sound, synthesized in the browser (no audio files): wind in
// the trees, birdsong by day, crickets toward dusk, the rustle of running and
// a soft thump for each footfall. Off until the visitor turns it on, since
// browsers only allow sound after a click anyway.
export function createAmbience() {
  let ctx = null;
  let nodes = null;
  let on = false;
  let nextBird = 1;
  let lastFoot = 0;

  function build() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();

    // Two seconds of soft noise, the raw material for wind, rustle and footfalls
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let smooth = 0;
    for (let i = 0; i < data.length; i++) {
      smooth = smooth * 0.6 + (Math.random() * 2 - 1) * 0.4;
      data[i] = smooth;
    }

    const master = ctx.createGain();
    master.gain.value = 0;
    // Everything passes through this: it closes down inside the cab, like shut windows
    const walls = ctx.createBiquadFilter();
    walls.type = 'lowpass';
    walls.frequency.value = 16000;
    walls.connect(master).connect(ctx.destination);

    const loop = (type, frequency, q) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(walls);
      source.start();
      return { filter, gain };
    };
    const wind = loop('lowpass', 420, 0.4);
    const rustle = loop('bandpass', 2600, 0.7);

    // Crickets: one high tone, chopped into chirps by a slow square wave
    const cricket = ctx.createOscillator();
    cricket.frequency.value = 4300;
    const chop = ctx.createGain();
    chop.gain.value = 0;
    const pulse = ctx.createOscillator();
    pulse.type = 'square';
    pulse.frequency.value = 15;
    const depth = ctx.createGain();
    depth.gain.value = 0.5;
    pulse.connect(depth).connect(chop.gain);
    const crickets = ctx.createGain();
    crickets.gain.value = 0;
    cricket.connect(chop).connect(crickets).connect(walls);
    cricket.start();
    pulse.start();

    nodes = { buffer, master, walls, wind, rustle, crickets };
  }

  // A few quick sliding whistles, somewhere off to one side
  function chirp(volume) {
    const now = ctx.currentTime;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    pan.connect(nodes.walls);
    const base = 2200 + Math.random() * 2000;
    const notes = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < notes; i++) {
      const start = now + i * (0.09 + Math.random() * 0.05);
      const length = 0.06 + Math.random() * 0.07;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.setValueAtTime(base * (0.9 + Math.random() * 0.3), start);
      osc.frequency.exponentialRampToValueAtTime(base * (1.1 + Math.random() * 0.5), start + length);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(volume, start + length * 0.3);
      gain.gain.linearRampToValueAtTime(0, start + length);
      osc.connect(gain).connect(pan);
      osc.start(start);
      osc.stop(start + length + 0.02);
    }
  }

  function thump(volume) {
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = nodes.buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 170;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    source.connect(filter).connect(gain).connect(nodes.walls);
    source.start(now, Math.random() * 1.5, 0.14);
  }

  function setOn(value) {
    on = value;
    if (on && !ctx) build();
    if (!ctx) return;
    if (on) ctx.resume();
    nodes.master.gain.setTargetAtTime(on ? config.sound.volume : 0, ctx.currentTime, 0.35);
  }

  // state: { time, pace (0..1 run speed), phase (the gait's, radians), day (0..1), inside (0..1 in the cab) }
  function update(dt, { time, pace, phase, day, inside }) {
    if (!on || !ctx) return;
    const s = config.sound;
    const now = ctx.currentTime;
    const dusk = smoothstep(0.72, 0.9, day);

    nodes.wind.gain.gain.setTargetAtTime(s.wind * (0.7 + 0.3 * Math.sin(time * 0.23) + 0.5 * pace), now, 0.3);
    nodes.wind.filter.frequency.setTargetAtTime(380 + 160 * Math.sin(time * 0.17) + 500 * pace, now, 0.3);
    nodes.rustle.gain.gain.setTargetAtTime(s.rustle * pace, now, 0.15);
    nodes.crickets.gain.setTargetAtTime(s.crickets * dusk, now, 0.5);
    nodes.walls.frequency.setTargetAtTime(16000 - 14800 * inside, now, 0.3);

    // Birds sing through the day and go quiet as it gets dark
    nextBird -= dt;
    if (nextBird <= 0) {
      if (Math.random() > dusk * 0.85) chirp(s.birds * (0.5 + Math.random() * 0.5));
      nextBird = 0.5 + Math.random() * 3.2;
    }

    // Two footfalls per stride, close together: a gallop's front paws landing
    const offset = config.bear.gallopOffset;
    const foot = Math.floor(phase / (Math.PI * 2)) * 2 + Math.floor((phase + offset) / (Math.PI * 2)) - Math.floor(phase / (Math.PI * 2));
    if (foot !== lastFoot && pace > 0.06) thump(s.steps * clamp(pace * 1.4, 0.2, 1));
    lastFoot = foot;
  }

  return { setOn, update, isOn: () => on, state: () => ctx?.state ?? 'none' };
}
