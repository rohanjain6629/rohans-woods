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
  // The wind comes in gusts: a random strength it swells toward, then another
  let gust = 0;
  let gustTo = 0;
  let nextGust = 0;
  let nextBubble = 0;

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

    const loop = (type, frequency, q, rate = 1) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.playbackRate.value = rate; // so the loops don't all repeat in step
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const pan = ctx.createStereoPanner();
      source.connect(filter).connect(gain).connect(pan).connect(walls);
      source.start(0, Math.random());
      return { filter, gain, pan };
    };
    const river = loop('bandpass', 2300, 0.8, 1.13); // the bright hiss of shallow water
    const roar = loop('lowpass', 2600, 0.3, 0.83); // the falls: a steady, fuller rush
    const wind = loop('lowpass', 420, 1.1); // a low, soft whoosh, nothing like the water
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

    nodes = { buffer, master, walls, wind, rustle, crickets, river, roar };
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

  // A burst of filtered noise, for splashes and static
  function burst(out, frequency, q, volume, length, delay = 0) {
    const start = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    source.buffer = nodes.buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + length * 0.15);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    source.connect(filter).connect(gain).connect(out);
    source.start(start, Math.random() * 1.4, length + 0.05);
  }

  // One sine note that rings out; `to` slides its pitch
  function note(out, frequency, volume, length, delay = 0, to = frequency) {
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.setValueAtTime(frequency, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + length * 0.6);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    osc.connect(gain).connect(out);
    osc.start(start);
    osc.stop(start + length + 0.02);
  }

  // A paw in the shallows: a splash and a couple of droplets
  function splash() {
    const v = config.sound.splash;
    burst(nodes.walls, 1500 + Math.random() * 900, 0.8, v, 0.22);
    for (let i = 0; i < 2; i++) {
      const f = 700 + Math.random() * 800;
      note(nodes.walls, f, v * 0.18, 0.12, 0.05 + i * 0.07, f * 1.9);
    }
  }

  // Arriving at a stop: two soft notes, like a small bell
  function chime() {
    if (!on || !ctx) return;
    note(nodes.walls, 659, config.sound.chime, 1.3);
    note(nodes.walls, 988, config.sound.chime * 0.8, 1.6, 0.16);
  }

  // The lookout's radio, when touched: static and a few call tones. It plays
  // even with the ambience off, since the visitor asked for it
  function radio() {
    if (!ctx) build();
    ctx.resume();
    const out = ctx.createGain();
    out.gain.value = config.sound.radio;
    out.connect(ctx.destination);
    for (let i = 0; i < 9; i++) burst(out, 1200 + Math.random() * 1800, 2.5, 0.5 + Math.random() * 0.5, 0.08 + Math.random() * 0.16, i * 0.13);
    for (let i = 0; i < 3; i++) note(out, 880 + i * 220, 0.25, 0.12, 1.25 + i * 0.16);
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
  // water: { river, falls, wading } — how near each is (0..1) with its pan (-1..1)
  function update(dt, { time, pace, phase, day, inside, water }) {
    if (!on || !ctx) return;
    const s = config.sound;
    const now = ctx.currentTime;
    const dusk = smoothstep(0.72, 0.9, day);

    nextGust -= dt;
    if (nextGust <= 0) {
      gustTo = Math.random() < 0.35 ? 0.6 + Math.random() * 0.8 : Math.random() * 0.3; // mostly calm, now and then a real gust
      nextGust = 1.8 + Math.random() * 4.5;
    }
    gust += (gustTo - gust) * (1 - Math.exp(-0.9 * dt));
    nodes.wind.gain.gain.setTargetAtTime(s.wind * (0.4 + 0.7 * gust + 0.25 * pace), now, 0.6);
    nodes.wind.filter.frequency.setTargetAtTime(520 + 320 * gust + 180 * pace, now, 0.4);

    // The water babbles: its level flickers, and little bubbles pop over it
    nodes.river.gain.gain.setTargetAtTime(s.river * water.river.near * (0.55 + 0.45 * Math.random()), now, 0.06);
    nextBubble -= dt;
    while (water.river.near > 0.02 && nextBubble <= 0) {
      const f = 320 + Math.random() * 850;
      note(nodes.river.pan, f, s.bubbles * water.river.near * (0.4 + Math.random() * 0.6), 0.05 + Math.random() * 0.08, Math.random() * 0.03, f * 1.7);
      nextBubble += (0.4 + Math.random() * 1.2) / s.bubbleRate;
    }
    nextBubble = Math.max(nextBubble, 0);
    nodes.river.pan.pan.setTargetAtTime(water.river.pan, now, 0.2);
    nodes.roar.gain.gain.setTargetAtTime(s.falls * water.falls.near, now, 0.25);
    nodes.roar.pan.pan.setTargetAtTime(water.falls.pan, now, 0.2);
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
    if (foot !== lastFoot && pace > 0.06) {
      thump(s.steps * clamp(pace * 1.4, 0.2, 1));
      if (water.wading) splash();
    }
    lastFoot = foot;
  }

  return { setOn, update, chime, radio, isOn: () => on, state: () => ctx?.state ?? 'none' };
}
