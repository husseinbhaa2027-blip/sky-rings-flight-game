// main.js — Ember Isles Post Run: fly the evening mail across a chain of
// islands, threading golden harbour rings before dusk, minding fuel, hull
// and a gusty crosswind. Keyboard and mouse, chase view, three legs.

import { VIEW, clamp, lerp, paletteAt, drawSky, drawMountains, drawGround, drawScenery, drawRunway, project, hash } from './world.js';
import { drawPlane, drawTrail } from './plane.js';
import { drawCompass, drawTape, drawMissionCard, drawClock, drawBottomPanel, drawBanner } from './hud.js';
import { drawCockpit } from './cockpit.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);

const LEGS = [
  { name: 'LEG 1 · HARBOUR GATE', title: 'Thread the harbour rings', rings: 6, wind: 6, dusk0: 0.08, dusk1: 0.34 },
  { name: 'LEG 2 · LIGHTHOUSE TURN', title: 'Round the lighthouse', rings: 7, wind: 11, dusk0: 0.34, dusk1: 0.66 },
  { name: 'LEG 3 · DUSK DELIVERY', title: 'Beat the dark home', rings: 8, wind: 16, dusk0: 0.66, dusk1: 1.0 },
];

const S = {
  mode: 'menu',           // menu | fly | landed | crashed | done
  leg: 0,
  dist: 0,                // metres flown this leg
  x: 0, alt: 240,         // lateral offset (m), altitude (m)
  vx: 0, valt: 0,
  speed: 46,              // m/s
  throttle: 0.62,
  heading: 18,
  bank: 0, pitch: 0,
  fuel: 1, hull: 1,
  score: 0, combo: 1, bestCombo: 1,
  rings: [], ringIdx: 0,
  balloons: [], birds: [],
  trail: [], popups: [], sparks: [],
  banner: '', bannerSub: '', bannerT: 0,
  shake: 0, flash: 0,
  time: 0, prop: 0,
  windDir: 270, windKt: 6, gust: 0,
  muted: false, paused: false,
  mouse: null,
  finalScore: 0,
  view: 'chase',          // chase | cockpit (C toggles)
  steer: 0, climbIn: 0,
  streaks: [], leaves: [],
  stats: { ringsHit: 0, ringsSeen: 0, centred: 0, landings: 0, gentle: 0 },
  best: 0,
};
try { S.best = Number(localStorage.getItem('ember-isles-best') || 0) || 0; } catch { S.best = 0; }

function makeRings(leg) {
  const rings = [];
  let z = 900;
  for (let i = 0; i < leg.rings; i++) {
    rings.push({
      z,
      x: (hash(leg.rings * 91 + i * 17) - 0.5) * 520,
      alt: 150 + hash(i * 29 + leg.rings) * 260,
      r: 62 - leg.rings * 1.6,
      done: false, missed: false,
    });
    z += 1150 + hash(i * 7 + 3) * 500;
  }
  return { rings, length: z + 1600 };
}

function startLeg(i) {
  const leg = LEGS[i];
  const made = makeRings(leg);
  S.leg = i;
  S.rings = made.rings;
  S.legLength = made.length;
  S.ringIdx = 0;
  S.dist = 0; S.x = 0; S.alt = 240; S.vx = 0; S.valt = 0;
  S.speed = 46; S.throttle = 0.62; S.heading = 18 + i * 24;
  S.fuel = Math.min(1, S.fuel + 0.45);
  S.hull = Math.min(1, S.hull + 0.3);
  S.windKt = leg.wind;
  S.windDir = 240 + i * 30;
  S.balloons = [];
  for (let k = 0; k < 7; k++) {
    S.balloons.push({
      z: 1400 + k * (made.length / 7) + hash(k * 13 + i) * 600,
      x: (hash(k * 31 + i * 7) - 0.5) * 900,
      alt: 190 + hash(k * 7) * 240,
      hue: [8, 200, 130, 280, 45][k % 5],
      hit: false,
    });
  }
  S.birds = [];
  for (let k = 0; k < 5; k++) {
    S.birds.push({ z: 800 + k * 1900, x: (hash(k * 41) - 0.5) * 700, alt: 260 + hash(k * 3) * 160, ph: hash(k) * 6 });
  }
  S.mode = 'fly';
  banner(leg.name, `${leg.title} — ${leg.rings} rings, then land her home`);
}

function startGame() {
  S.score = 0; S.combo = 1; S.bestCombo = 1;
  S.fuel = 1; S.hull = 1;
  S.stats = { ringsHit: 0, ringsSeen: 0, centred: 0, landings: 0, gentle: 0 };
  startLeg(0);
}

function saveBest() {
  if (S.score > S.best) {
    S.best = S.score;
    try { localStorage.setItem('ember-isles-best', String(S.best)); } catch { /* private mode */ }
  }
}

function banner(text, sub = '') {
  S.banner = text; S.bannerSub = sub; S.bannerT = 3.2;
}

function popup(x, y, text, color = '#ffd98a') {
  S.popups.push({ x, y, text, color, t: 0 });
}

// ---- sound: tiny synthesized engine, chimes and thuds (WebAudio) ----
let AC = null, engineOsc = null, engineGain = null, windGain = null, windFilter = null;
function ensureAudio() {
  if (AC || S.muted) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = AC.createOscillator();
    engineOsc.type = 'sawtooth';
    const filt = AC.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = 420;
    engineGain = AC.createGain(); engineGain.gain.value = 0.0;
    engineOsc.connect(filt).connect(engineGain).connect(AC.destination);
    engineOsc.start();
    // A second, breathier oscillator an octave down gives the engine body.
    const sub = AC.createOscillator();
    sub.type = 'triangle';
    sub.frequency.value = 38;
    const subGain = AC.createGain(); subGain.gain.value = 0.5;
    sub.connect(subGain).connect(engineGain);
    sub.start();
    engineOsc._sub = sub;
    // Wind: looped noise through a bandpass that opens with airspeed.
    const len = AC.sampleRate * 2;
    const buffer = AC.createBuffer(1, len, AC.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 3.2;
    }
    const noise = AC.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    windFilter = AC.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 620; windFilter.Q.value = 0.55;
    windGain = AC.createGain(); windGain.gain.value = 0.0;
    noise.connect(windFilter).connect(windGain).connect(AC.destination);
    noise.start();
  } catch { AC = null; }
}
function tone(freq, dur, type = 'sine', vol = 0.16, slide = 0) {
  if (!AC || S.muted) return;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.value = freq;
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), AC.currentTime + dur);
  g.gain.setValueAtTime(vol, AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dur);
  o.connect(g).connect(AC.destination);
  o.start(); o.stop(AC.currentTime + dur);
}
function chime(combo, centred = false) {
  const base = 660 * Math.pow(1.059, Math.min(combo, 8));
  tone(base, 0.35, 'sine', 0.18);
  setTimeout(() => tone(base * 1.5, 0.4, 'sine', 0.14), 70);
  if (centred) {
    setTimeout(() => tone(base * 2, 0.5, 'sine', 0.15), 140);
    setTimeout(() => tone(base * 2.5, 0.55, 'triangle', 0.1), 215);
  }
}

// Two soft warning pips when the tank runs low.
let lastFuelWarn = -9;
function fuelWarning() {
  if (S.time - lastFuelWarn < 4) return;
  lastFuelWarn = S.time;
  tone(1180, 0.12, 'square', 0.045);
  setTimeout(() => tone(1180, 0.12, 'square', 0.045), 180);
}

// ---- input ----
const keys = new Set();
addEventListener('keydown', e => {
  keys.add(e.code);
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  ensureAudio();
  if (e.code === 'Space' || e.code === 'Enter') {
    if (S.mode === 'menu' || S.mode === 'done' || S.mode === 'crashed') startGame();
    else if (S.mode === 'landed') nextAfterLanding();
  }
  if (e.code === 'KeyP' && S.mode === 'fly') S.paused = !S.paused;
  if (e.code === 'KeyM') { S.muted = !S.muted; if (engineGain) engineGain.gain.value = 0; if (windGain) windGain.gain.value = 0; }
  if ((e.code === 'KeyC' || e.code === 'KeyV') && S.mode === 'fly') {
    S.view = S.view === 'chase' ? 'cockpit' : 'chase';
    banner(S.view === 'cockpit' ? 'IN THE COCKPIT' : 'CHASE VIEW',
      S.view === 'cockpit' ? 'Mind the dials — C to step back out' : 'There she is — C to climb back in');
    tone(S.view === 'cockpit' ? 520 : 392, 0.14, 'triangle', 0.1);
  }
});
addEventListener('keyup', e => keys.delete(e.code));
canvas.addEventListener('pointermove', e => {
  const r = canvas.getBoundingClientRect();
  S.mouse = {
    x: (e.clientX - r.left) / r.width * VIEW.w,
    y: (e.clientY - r.top) / r.height * VIEW.h,
  };
});
canvas.addEventListener('pointerdown', () => {
  ensureAudio();
  if (S.mode === 'menu' || S.mode === 'done' || S.mode === 'crashed') startGame();
  else if (S.mode === 'landed') nextAfterLanding();
});
canvas.addEventListener('pointerleave', () => { S.mouse = null; });

function nextAfterLanding() {
  if (S.leg < LEGS.length - 1) startLeg(S.leg + 1);
  else { S.mode = 'done'; S.finalScore = S.score; saveBest(); }
}

// ---- simulation ----
function step(dt) {
  S.time += dt;
  S.prop += dt * (18 + S.throttle * 46);
  if (S.bannerT > 0) S.bannerT -= dt;
  S.shake = Math.max(0, S.shake - dt * 2.4);
  S.flash = Math.max(0, S.flash - dt * 2);
  for (const p of S.popups) { p.t += dt; p.y -= dt * 46; }
  S.popups = S.popups.filter(p => p.t < 1.5);
  for (const p of S.trail) { p.t += dt; p.r += dt * 26; p.a = Math.max(0, 0.34 - p.t * 0.4); p.y += dt * 30; }
  S.trail = S.trail.filter(p => p.a > 0.01);
  for (const p of S.sparks) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; }
  S.sparks = S.sparks.filter(p => p.t < 0.9);
  for (const p of S.streaks) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  S.streaks = S.streaks.filter(p => p.t < p.life);
  for (const p of S.leaves) {
    p.t += dt;
    p.x += (p.vx + Math.sin(S.time * 3 + p.ph) * 36) * dt;
    p.y += (p.vy + Math.cos(S.time * 2.4 + p.ph) * 22) * dt;
    p.rot += dt * p.spin;
  }
  S.leaves = S.leaves.filter(p => p.t < p.life && p.y < VIEW.h + 30);

  if (S.mode !== 'fly' || S.paused) {
    if (engineGain) engineGain.gain.value = 0;
    if (windGain) windGain.gain.value = 0;
    return;
  }

  const leg = LEGS[S.leg];
  // Steering: arrows/A,D bank her; mouse position leans her toward it.
  let steer = 0, climb = 0;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) steer -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) steer += 1;
  if (keys.has('ArrowUp') || keys.has('KeyW')) climb += 1;
  if (keys.has('ArrowDown') || keys.has('KeyS')) climb -= 1;
  if (S.mouse && steer === 0 && climb === 0) {
    steer = clamp((S.mouse.x - VIEW.w / 2) / 330, -1, 1);
    climb = clamp((VIEW.h * 0.52 - S.mouse.y) / 240, -1, 1);
  }
  if (keys.has('ShiftLeft') || keys.has('ShiftRight')) S.throttle = clamp(S.throttle + dt * 0.55, 0.12, 1);
  if (keys.has('ControlLeft') || keys.has('KeyZ')) S.throttle = clamp(S.throttle - dt * 0.55, 0.12, 1);
  if (keys.has('KeyQ')) S.throttle = clamp(S.throttle - dt * 0.8, 0.12, 1);
  if (keys.has('KeyE')) S.throttle = clamp(S.throttle + dt * 0.8, 0.12, 1);
  S.steer = lerp(S.steer, steer, 1 - Math.exp(-dt * 7));
  S.climbIn = lerp(S.climbIn, climb, 1 - Math.exp(-dt * 7));

  // Gusty crosswind pushes her sideways; stronger on later legs.
  S.gust = Math.sin(S.time * 0.7) * 0.6 + Math.sin(S.time * 1.9 + 2) * 0.4;
  const windPush = (S.windKt * 0.55) * (0.55 + 0.45 * S.gust);

  S.bank = lerp(S.bank, steer * 0.62, 1 - Math.exp(-dt * 5));
  S.pitch = lerp(S.pitch, climb * 0.5, 1 - Math.exp(-dt * 4));
  S.heading = (S.heading + steer * dt * 7 + 360) % 360;

  const targetSpeed = 24 + S.throttle * 58 - climb * 7;
  S.speed = lerp(S.speed, targetSpeed, 1 - Math.exp(-dt * 0.9));
  S.vx = lerp(S.vx, steer * 58 + windPush, 1 - Math.exp(-dt * 2.2));
  S.valt = lerp(S.valt, climb * 26 - (S.speed < 30 ? 9 : 0), 1 - Math.exp(-dt * 2.4));
  S.x = clamp(S.x + S.vx * dt, -720, 720);
  S.alt += S.valt * dt;
  S.dist += S.speed * dt;

  // Fuel burns with throttle; an empty tank means a glide and a prayer.
  S.fuel = Math.max(0, S.fuel - dt * (0.004 + S.throttle * 0.011));
  if (S.fuel < 0.24 && S.fuel > 0) fuelWarning();
  if (S.fuel === 0) {
    S.throttle = Math.max(0.12, S.throttle - dt * 0.4);
    if (Math.random() < dt * 0.5) banner('TANK DRY!', 'Glide her home — nose down, keep your speed');
  }

  // Ground and ceiling.
  if (S.alt <= 14) {
    const onRunway = S.dist > S.legLength - 1500 && Math.abs(S.x) < 60;
    if (onRunway && S.speed < 62 && S.valt > -16) {
      land();
    } else if (S.valt < -20 || S.bank > 0.5 || S.bank < -0.5) {
      crash('She came down too hard and too crooked.');
    } else {
      S.alt = 14;
      S.hull = Math.max(0, S.hull - dt * 0.16);
      S.shake = Math.max(S.shake, 0.5);
      if (Math.random() < dt * 2) banner('WHEELS IN THE WHEAT!', 'Climb, or find the strip and land');
      if (S.hull <= 0) crash('The undercarriage folded in the field.');
    }
  }
  S.alt = Math.min(S.alt, 620);

  // Rings: threaded, centred, or missed as they pass the camera plane.
  const ring = S.rings[S.ringIdx];
  if (ring && S.dist >= ring.z) {
    const dx = S.x - ring.x, dy = S.alt - ring.alt;
    const off = Math.hypot(dx, dy);
    const cam = camera();
    const p = project(ring.x, ring.alt, 60, cam);
    S.stats.ringsSeen++;
    if (off < ring.r) {
      ring.done = true;
      S.stats.ringsHit++;
      const centred = off < ring.r * 0.38;
      if (centred) S.stats.centred++;
      const pts = (centred ? 260 : 150) * S.combo;
      S.score += pts;
      popup(p.x, p.y - 60, centred ? `CENTRED +${pts}` : `THREADED +${pts}`, centred ? '#8ff0d8' : '#ffd98a');
      burst(p.x, p.y, centred ? '#8ff0d8' : '#ffe9a8');
      chime(S.combo, centred);
      S.combo = Math.min(9, S.combo + 1);
      S.bestCombo = Math.max(S.bestCombo, S.combo);
      S.fuel = Math.min(1, S.fuel + 0.035);
    } else {
      ring.missed = true;
      S.combo = 1;
      popup(p.x, p.y - 60, 'MISSED', '#ff9a7a');
      tone(210, 0.4, 'triangle', 0.14, -90);
      banner('RING MISSED', 'The next one is already coming — watch the gold');
    }
    S.ringIdx++;
    if (S.ringIdx >= S.rings.length) {
      banner('ALL RINGS FLOWN', 'Bring her home: low, slow and straight over the strip');
    }
  }

  // Balloons and birds are solid.
  for (const b of S.balloons) {
    if (b.hit) continue;
    if (Math.abs(S.dist - b.z) < 26 && Math.hypot(S.x - b.x, S.alt - b.alt) < 58) {
      b.hit = true;
      hurt(0.22, 'BALLOON!', 'Canvas and wicker everywhere — hull is hurting');
    }
  }
  for (const b of S.birds) {
    b.x += Math.sin(S.time * 2 + b.ph) * dt * 26;
    if (Math.abs(S.dist - b.z) < 20 && Math.hypot(S.x - b.x, S.alt - b.alt) < 40) {
      b.z = -9999;
      hurt(0.1, 'BIRD STRIKE!', 'Feathers in the prop — she still flies');
    }
  }

  // End of leg without landing: you overfly the field and must circle.
  if (S.dist > S.legLength + 900 && S.mode === 'fly') {
    banner('YOU OVERFLEW THE FIELD', 'Turning her around — one more approach');
    S.dist = S.legLength - 2600;
    S.hull = Math.max(0.15, S.hull - 0.05);
  }

  // Wingtip vapour when she banks hard at speed.
  if (Math.abs(S.bank) > 0.34 && S.speed > 52 && Math.random() < 0.75) {
    const px = planeScreenX(), py = planeScreenY();
    S.trail.push({ x: px - 225, y: py + 4, r: 5, a: 0.3, t: 0 });
    S.trail.push({ x: px + 225, y: py + 4, r: 5, a: 0.3, t: 0 });
  }
  if (S.hull < 0.4 && Math.random() < 0.6) {
    S.trail.push({ x: planeScreenX() + 24, y: planeScreenY() - 60, r: 8, a: 0.32, t: 0 });
  }

  // Weather and speed made visible: streaks rush past when she is fast,
  // and low over the fields the slipstream kicks up leaves and chaff.
  if (S.speed > 56 && Math.random() < 0.85) {
    const side = Math.random() < 0.5 ? -1 : 1;
    S.streaks.push({
      x: VIEW.w / 2 + side * (180 + Math.random() * 430),
      y: 90 + Math.random() * 430,
      vx: side * (260 + S.speed * 6), vy: 90 + Math.random() * 80,
      t: 0, life: 0.42,
    });
  }
  if (S.alt < 130 && Math.random() < 0.5) {
    S.leaves.push({
      x: Math.random() * VIEW.w, y: VIEW.h - 120 - Math.random() * 160,
      vx: (Math.random() - 0.5) * 130 - S.vx * 1.6, vy: -30 - Math.random() * 60,
      rot: Math.random() * 6, spin: (Math.random() - 0.5) * 9,
      ph: Math.random() * 6, t: 0, life: 1.6,
      col: ['#7fae4c', '#c9a13c', '#a86a34', '#5d9448'][Math.floor(Math.random() * 4)],
    });
  }
  // On the gusty third leg, dusk drizzle slants through the light.
  if (S.leg === 2 && Math.random() < 0.9) {
    S.streaks.push({
      x: Math.random() * (VIEW.w + 200) - 100, y: -10,
      vx: -190 - S.windKt * 6, vy: 640 + Math.random() * 160,
      t: 0, life: 1.1, rain: true,
    });
  }

  if (engineOsc && !S.muted) {
    engineOsc.frequency.value = 52 + S.throttle * 74 + Math.sin(S.time * 31) * 2.5;
    if (engineOsc._sub) engineOsc._sub.frequency.value = 26 + S.throttle * 37;
    engineGain.gain.value = (0.028 + S.throttle * 0.03) * (S.view === 'cockpit' ? 0.72 : 1);
  }
  if (windGain && !S.muted) {
    const rush = clamp((S.speed - 34) / 58, 0, 1);
    windGain.gain.value = rush * rush * 0.075 * (S.view === 'cockpit' ? 0.55 : 1);
    windFilter.frequency.value = 480 + rush * 980;
  }
  void leg;
}

function hurt(amount, title, sub) {
  S.hull = Math.max(0, S.hull - amount);
  S.shake = 1; S.flash = 0.8; S.combo = 1;
  banner(title, sub);
  tone(96, 0.5, 'sawtooth', 0.2, -50);
  burst(planeScreenX(), planeScreenY() - 40, '#ffb84d');
  if (S.hull <= 0) crash('The hull gave up over the islands.');
}

function burst(x, y, color = '#ffe9a8') {
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 190;
    S.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, t: 0, color });
  }
}

function land() {
  const gentle = S.valt > -8;
  const pts = gentle ? 500 : 300;
  S.score += pts;
  S.stats.landings++;
  if (gentle) S.stats.gentle++;
  S.mode = 'landed';
  S.alt = 14;
  banner(gentle ? 'GREASED IT ON!' : 'DOWN SAFE', `Landing bonus +${pts} — press SPACE to continue`);
  tone(523, 0.3, 'sine', 0.16);
  setTimeout(() => tone(659, 0.3, 'sine', 0.14), 110);
  setTimeout(() => tone(784, 0.5, 'sine', 0.16), 220);
  // Dust and chaff billow out from the wheels.
  for (let i = 0; i < 22; i++) {
    S.leaves.push({
      x: planeScreenX() + (Math.random() - 0.5) * 190,
      y: planeScreenY() + 74 + Math.random() * 22,
      vx: (Math.random() - 0.5) * 320, vy: -24 - Math.random() * 66,
      rot: Math.random() * 6, spin: (Math.random() - 0.5) * 7,
      ph: Math.random() * 6, t: 0, life: 1.3,
      col: ['#c9b183', '#a68d5c', '#e0cda0'][i % 3],
    });
  }
  if (engineGain) engineGain.gain.value = 0;
  if (windGain) windGain.gain.value = 0;
}

function crash(why) {
  S.mode = 'crashed';
  S.crashWhy = why;
  S.shake = 1.4; S.flash = 1;
  saveBest();
  burst(planeScreenX(), planeScreenY(), '#ff8a5c');
  tone(70, 0.9, 'sawtooth', 0.24, -40);
  if (engineGain) engineGain.gain.value = 0;
  if (windGain) windGain.gain.value = 0;
}

function camera() {
  return { x: S.x * 0.82, alt: S.alt };
}
function planeScreenX() { return VIEW.w / 2 + (S.x - camera().x) * 2.2; }
function planeScreenY() { return 472 - S.pitch * 34 + Math.sin(S.time * 2.1) * 3; }
function duskNow() {
  const leg = LEGS[S.leg];
  const f = S.mode === 'menu' ? 0.22 : clamp(S.dist / Math.max(1, S.legLength || 1), 0, 1);
  return lerp(leg.dusk0, leg.dusk1, f);
}

// ---- drawing the world objects ----
function drawRing(ctx, ring, cam, isNext, t) {
  const z = ring.z - S.dist;
  if (z < 24 || z > 4200) return;
  const p = project(ring.x, ring.alt, z, cam);
  const r = ring.r * p.s * 0.62;
  if (r < 3) return;
  const fog = clamp(z / 4200, 0, 0.72);
  ctx.save();
  ctx.globalAlpha = 1 - fog * 0.75;
  // Glow halo, brighter for the next ring.
  const glow = ctx.createRadialGradient(p.x, p.y, r * 0.6, p.x, p.y, r * 1.55);
  glow.addColorStop(0, 'rgba(255,196,80,0)');
  glow.addColorStop(0.75, isNext ? 'rgba(255,196,80,0.4)' : 'rgba(255,196,80,0.16)');
  glow.addColorStop(1, 'rgba(255,196,80,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 1.55, 0, Math.PI * 2); ctx.fill();
  // Double band with chasing lights.
  ctx.lineWidth = Math.max(2, r * 0.075);
  ctx.strokeStyle = ring.done ? '#5fd4c4' : ring.missed ? 'rgba(160,160,170,0.7)' : '#f5b93c';
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = Math.max(1.2, r * 0.035);
  ctx.strokeStyle = 'rgba(255,240,200,0.9)';
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.9, 0, Math.PI * 2); ctx.stroke();
  const bulbs = 14;
  for (let i = 0; i < bulbs; i++) {
    const a = (i / bulbs) * Math.PI * 2 + t * (isNext ? 1.6 : 0.5);
    const lit = (i + Math.floor(t * 6)) % 2 === 0;
    ctx.fillStyle = lit ? '#ffe9a8' : '#c98a2c';
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, Math.max(1.4, r * 0.045), 0, Math.PI * 2);
    ctx.fill();
  }
  if (isNext && r > 26) {
    ctx.fillStyle = 'rgba(16,24,40,0.72)';
    const labelText = `${Math.round(z)} m`;
    ctx.font = '700 15px "Trebuchet MS", Verdana, sans-serif';
    const tw = ctx.measureText(labelText).width + 22;
    ctx.beginPath(); ctx.roundRect(p.x - tw / 2, p.y - r - 40, tw, 26, 8); ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(labelText, p.x, p.y - r - 26);
  }
  ctx.restore();
}

function drawBalloon(ctx, b, cam) {
  const z = b.z - S.dist;
  if (z < 30 || z > 3800 || b.hit) return;
  const p = project(b.x, b.alt + Math.sin(S.time * 0.8 + b.z) * 7, z, cam);
  const r = 44 * p.s * 0.62;
  if (r < 3) return;
  const fog = clamp(z / 3800, 0, 0.7);
  ctx.save();
  ctx.globalAlpha = 1 - fog * 0.7;
  for (let i = -2; i <= 2; i++) {
    ctx.fillStyle = i % 2 === 0 ? `hsl(${b.hue} 72% 52%)` : '#f6ecd8';
    ctx.beginPath();
    ctx.ellipse(p.x + i * r * 0.34, p.y, r * 0.36, r * 1.08, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(70,52,36,0.8)';
  ctx.lineWidth = Math.max(1, r * 0.03);
  for (const sx of [-0.5, 0.5]) {
    ctx.beginPath();
    ctx.moveTo(p.x + sx * r * 0.7, p.y + r * 0.92);
    ctx.lineTo(p.x + sx * r * 0.3, p.y + r * 1.42);
    ctx.stroke();
  }
  ctx.fillStyle = '#8a6538';
  ctx.fillRect(p.x - r * 0.32, p.y + r * 1.42, r * 0.64, r * 0.42);
  ctx.restore();
}

function drawBirds(ctx, cam) {
  ctx.strokeStyle = 'rgba(34,42,58,0.85)';
  for (const b of S.birds) {
    const z = b.z - S.dist;
    if (z < 30 || z > 2600) continue;
    const p = project(b.x, b.alt, z, cam);
    const s = clamp(p.s * 2.4, 2, 17);
    const flap = Math.sin(S.time * 9 + b.ph) * s * 0.55;
    ctx.lineWidth = Math.max(1.2, s * 0.16);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y - flap);
    ctx.quadraticCurveTo(p.x - s * 0.4, p.y + s * 0.24, p.x, p.y);
    ctx.quadraticCurveTo(p.x + s * 0.4, p.y + s * 0.24, p.x + s, p.y - flap);
    ctx.stroke();
  }
}

function drawMenu(ctx, pal) {
  ctx.fillStyle = 'rgba(10,16,30,0.42)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '900 84px "Trebuchet MS", Verdana, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 5;
  ctx.fillText('EMBER ISLES', VIEW.w / 2, 168);
  ctx.font = '900 54px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#f6ecd8';
  ctx.fillText('✉  POST RUN  ✉', VIEW.w / 2, 232);
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.font = '600 21px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = 'rgba(246,236,216,0.95)';
  ctx.fillText('Fly the evening mail across the islands. Thread every golden ring,', VIEW.w / 2, 282);
  ctx.fillText('mind the fuel, the hull and the crosswind — and land before dark.', VIEW.w / 2, 312);

  const lines = [
    ['← →  or  A / D', 'bank and turn'],
    ['↑ ↓  or  W / S', 'climb and dive'],
    ['Mouse', 'lean toward the pointer'],
    ['E / Q  or  Shift / Ctrl', 'throttle up / down'],
    ['C  cockpit view', 'P  pause ·  M  mute'],
  ];
  ctx.font = '700 19px "Trebuchet MS", Verdana, sans-serif';
  lines.forEach(([k, v], i) => {
    const y = 356 + i * 32;
    ctx.fillStyle = '#5fd4c4'; ctx.textAlign = 'right';
    ctx.fillText(k, VIEW.w / 2 - 18, y);
    ctx.fillStyle = 'rgba(246,236,216,0.92)'; ctx.textAlign = 'left';
    ctx.fillText(v, VIEW.w / 2 + 18, y);
  });

  // The evening's route, pinned like a chart on the hangar wall.
  const routeY = 548;
  ctx.strokeStyle = 'rgba(255,217,138,0.75)';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([7, 7]);
  ctx.beginPath();
  ctx.moveTo(330, routeY);
  ctx.quadraticCurveTo(520, routeY - 34, VIEW.w / 2, routeY);
  ctx.quadraticCurveTo(760, routeY + 30, 950, routeY - 6);
  ctx.stroke();
  ctx.setLineDash([]);
  const stops = [
    [330, routeY, 'HARBOUR GATE', '6 rings'],
    [VIEW.w / 2, routeY, 'LIGHTHOUSE TURN', '7 rings'],
    [950, routeY - 6, 'DUSK DELIVERY', '8 rings · rain'],
  ];
  for (const [sx, sy, name, sub] of stops) {
    ctx.fillStyle = '#ffb84d';
    ctx.beginPath(); ctx.arc(sx, sy, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#10182b';
    ctx.beginPath(); ctx.arc(sx, sy, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f6ecd8';
    ctx.font = '800 14px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(name, sx, sy + 26);
    ctx.fillStyle = 'rgba(246,236,216,0.75)';
    ctx.font = '600 12.5px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(sub, sx, sy + 45);
  }
  if (S.best > 0) {
    ctx.fillStyle = '#8ff0d8';
    ctx.font = '800 17px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`BEST SORTIE  ${S.best}`, VIEW.w / 2, 332);
  }
  ctx.textAlign = 'center';
  const pulse = 0.72 + Math.sin(S.time * 4) * 0.28;
  ctx.fillStyle = `rgba(255,184,77,${pulse})`;
  ctx.font = '900 30px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('PRESS SPACE OR CLICK TO FLY', VIEW.w / 2, 652);
  void pal;
}

function gradeFor(score) {
  if (score >= 6500) return ['S', 'Postmaster of the Isles'];
  if (score >= 5000) return ['A', 'First-class mail pilot'];
  if (score >= 3600) return ['B', 'Steady hand, dry letters'];
  if (score >= 2200) return ['C', 'Mostly delivered'];
  if (score >= 1000) return ['D', 'The gulls send regards'];
  return ['E', 'A scenic route was taken'];
}

function drawEndCard(ctx, title, lines, grade = null) {
  ctx.fillStyle = 'rgba(10,16,30,0.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const w = 680, h = 356, x = VIEW.w / 2 - w / 2, y = 156;
  ctx.fillStyle = 'rgba(16,24,40,0.92)';
  ctx.strokeStyle = 'rgba(255,184,77,0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 20); ctx.fill(); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '900 46px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(title, VIEW.w / 2, y + 72);
  ctx.font = '600 21px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#f6ecd8';
  lines.forEach((line, i) => ctx.fillText(line, VIEW.w / 2, y + 122 + i * 36));
  if (grade) {
    // A wax-seal grade stamp, thumped onto the corner of the card.
    ctx.save();
    ctx.translate(x + w - 78, y + 76);
    ctx.rotate(0.16);
    ctx.fillStyle = 'rgba(200,64,46,0.94)';
    ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(246,236,216,0.85)';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(0, 0, 36, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#f6ecd8';
    ctx.font = '900 44px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(grade[0], 0, 2);
    ctx.restore();
    ctx.fillStyle = '#8ff0d8';
    ctx.font = '700 17px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(grade[1], VIEW.w / 2, y + 122 + lines.length * 36 + 8);
  }
  const pulse = 0.72 + Math.sin(S.time * 4) * 0.28;
  ctx.fillStyle = `rgba(95,212,196,${pulse})`;
  ctx.font = '900 25px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('PRESS SPACE TO FLY AGAIN', VIEW.w / 2, y + h - 42);
}

function render() {
  const dusk = duskNow();
  const pal = paletteAt(dusk);
  const cam = camera();
  ctx.save();
  if (S.shake > 0) {
    ctx.translate((Math.random() - 0.5) * S.shake * 15, (Math.random() - 0.5) * S.shake * 11);
  }
  drawSky(ctx, pal, dusk, cam.x / 60);
  drawMountains(ctx, pal, cam.x / 60, dusk);
  drawGround(ctx, pal, cam, S.dist);
  const runwayZ = (S.legLength || 9000) - 1500 - S.dist;
  if (S.mode !== 'menu' && runwayZ > -1000) drawRunway(ctx, pal, cam, Math.max(40, runwayZ));
  drawScenery(ctx, pal, cam, S.dist, dusk);

  // Far things first.
  const sortedRings = [...S.rings].sort((a, b) => b.z - a.z);
  for (const ring of sortedRings) drawRing(ctx, ring, cam, ring === S.rings[S.ringIdx], S.time);
  for (const b of [...S.balloons].sort((a, b) => b.z - a.z)) drawBalloon(ctx, b, cam);
  drawBirds(ctx, cam);

  drawTrail(ctx, S.trail);
  // Speed streaks and dusk rain slanting past the canopy.
  ctx.lineCap = 'round';
  for (const p of S.streaks) {
    const fade = 1 - p.t / p.life;
    ctx.strokeStyle = p.rain
      ? `rgba(190,214,240,${(fade * 0.5).toFixed(3)})`
      : `rgba(248,252,255,${(fade * 0.42).toFixed(3)})`;
    ctx.lineWidth = p.rain ? 1.6 : 2.6;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
    ctx.stroke();
  }
  // Leaves and chaff kicked up low over the fields.
  for (const p of S.leaves) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = clamp(1 - p.t / p.life, 0, 1) * 0.9;
    ctx.fillStyle = p.col;
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  const px = planeScreenX(), py = planeScreenY();
  if (S.mode !== 'crashed' && S.view !== 'cockpit') {
    drawPlane(ctx, px, py, S.bank, S.pitch, S.prop, 1, 1 - S.hull, S.time);
  } else if (S.mode === 'crashed') {
    ctx.save();
    ctx.translate(px, py + 60);
    ctx.rotate(0.5);
    drawPlane(ctx, 0, 0, 0, 0, 0, 0.92, 1);
    ctx.restore();
  }
  for (const p of S.sparks) {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = 1 - p.t / 0.9;
    ctx.beginPath(); ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const p of S.popups) {
    ctx.globalAlpha = 1 - p.t / 1.5;
    ctx.font = '900 30px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = p.color;
    ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 8;
    ctx.fillText(p.text, p.x, p.y);
    ctx.shadowBlur = 0;
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  if (S.flash > 0) {
    ctx.fillStyle = `rgba(255,90,50,${S.flash * 0.22})`;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }
  // Vignette to seat the instruments.
  const vg = ctx.createRadialGradient(VIEW.w / 2, VIEW.h / 2, 420, VIEW.w / 2, VIEW.h / 2, 900);
  vg.addColorStop(0, 'rgba(8,12,24,0)');
  vg.addColorStop(1, 'rgba(8,12,24,0.34)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  if (S.mode === 'menu') {
    drawMenu(ctx, pal);
    return;
  }

  const leg = LEGS[S.leg];
  const next = S.rings[S.ringIdx];
  const nextRing = next ? next.z - S.dist : Math.max(0, (S.legLength - 1500) - S.dist);
  if (S.view === 'cockpit' && S.mode !== 'crashed') {
    drawCockpit(ctx, {
      bank: S.bank, pitch: S.pitch, steer: S.steer,
      speed: S.speed, alt: S.alt, heading: S.heading,
      throttle: S.throttle, fuel: S.fuel, hull: S.hull,
      windKt: S.windKt, nextRing, dusk, time: S.time,
      legName: leg.name.split('·')[1].trim(),
      ringsDone: S.rings.filter(r => r.done).length,
      ringsTotal: leg.rings, score: S.score,
    });
  }
  drawMissionCard(ctx, {
    title: leg.title,
    detail: `${leg.name.split('·')[1].trim()} — ring ${Math.min(S.ringIdx + 1, leg.rings)} of ${leg.rings}`,
    total: leg.rings,
    done: S.rings.filter(r => r.done).length,
  }, S.score, S.combo);
  drawClock(ctx, dusk, leg.name);
  drawCompass(ctx, S.heading);
  if (S.view !== 'cockpit' || S.mode === 'crashed') {
    drawTape(ctx, 'left', S.speed * 3.6, 'km/h', 'AIRSPEED', 40, '#5fd4c4');
    drawTape(ctx, 'right', S.alt, 'metres', 'ALTITUDE', 100, '#ffb84d');
    drawBottomPanel(ctx, {
      throttle: S.throttle, fuel: S.fuel, hull: S.hull,
      vsi: S.valt / 10, bank: S.bank, pitch: S.pitch,
      windDir: S.windDir, windKt: S.windKt,
      nextRing,
    });
  }
  if (S.bannerT > 0) drawBanner(ctx, S.banner, S.bannerSub, Math.min(1, S.bannerT));
  if (S.paused) drawBanner(ctx, 'PAUSED', 'Press P to keep flying', 1);
  if (S.mode === 'landed' && S.bannerT <= 0) {
    drawBanner(ctx, 'DOWN SAFE', 'Press SPACE for the next leg', 1);
  }
  if (S.mode === 'crashed') {
    drawEndCard(ctx, 'SHE\'S DOWN', [
      S.crashWhy || 'The islands claimed another mail plane.',
      `Score ${S.score} · best combo ×${S.bestCombo}`,
      `Rings ${S.stats.ringsHit}/${S.stats.ringsSeen} threaded · ${S.stats.centred} centred`,
      S.best > 0 ? `Best sortie ${S.best} — the mail, mostly, survived.` : 'The mail, mostly, survived. Mostly.',
    ], gradeFor(S.score));
  }
  if (S.mode === 'done') {
    drawEndCard(ctx, 'MAIL DELIVERED!', [
      'Three legs, one sunset, every island served.',
      `Final score ${S.finalScore} · best combo ×${S.bestCombo}`,
      `Rings ${S.stats.ringsHit}/21 threaded · ${S.stats.centred} centred · ${S.stats.gentle} greased landings`,
      `Fuel ${Math.round(S.fuel * 100)}% · hull ${Math.round(S.hull * 100)}% · best sortie ${S.best}`,
    ], gradeFor(S.finalScore));
  }
}

// Screenshot / demo states: ?state=menu|play|sunset|landed sets a composed
// scene so the maker's screenshots show the game at its best.
function applyStateParam() {
  const state = params.get('state');
  if (!state) return;
  if (state === 'menu') { S.mode = 'menu'; S.dist = 2400; S.alt = 260; return; }
  startGame();
  if (state === 'play') {
    S.dist = 2600; S.x = -60; S.alt = 268; S.speed = 64; S.throttle = 0.74;
    S.score = 1240; S.combo = 4; S.ringIdx = 2;
    S.rings[0].done = true; S.rings[1].done = true;
    S.rings[2].z = S.dist + 430; S.rings[2].x = 30; S.rings[2].alt = 285;
    S.balloons[0].z = S.dist + 1500; S.balloons[0].x = -520; S.balloons[0].alt = 330;
    S.bannerT = 0;
  } else if (state === 'sunset') {
    startLeg(2);
    S.dist = S.legLength * 0.62; S.x = 40; S.alt = 310; S.speed = 58;
    S.throttle = 0.66; S.score = 3980; S.combo = 6; S.fuel = 0.42; S.hull = 0.78;
    S.ringIdx = 5;
    for (let i = 0; i < 5; i++) S.rings[i].done = true;
    S.rings[5].z = S.dist + 480; S.rings[5].x = -20; S.rings[5].alt = 320;
    S.bannerT = 0;
  } else if (state === 'cockpit') {
    startLeg(1);
    S.view = 'cockpit';
    S.dist = 3400; S.x = -30; S.alt = 296; S.speed = 66; S.throttle = 0.78;
    S.score = 2870; S.combo = 5; S.fuel = 0.68; S.hull = 0.9;
    S.bank = 0.22; S.steer = 0.4; S.heading = 64;
    S.ringIdx = 3;
    for (let i = 0; i < 3; i++) S.rings[i].done = true;
    S.rings[3].z = S.dist + 520; S.rings[3].x = 10; S.rings[3].alt = 305;
    S.balloons[0].z = S.dist + 1700; S.balloons[0].x = 560; S.balloons[0].alt = 360;
    S.bannerT = 0;
  } else if (state === 'approach') {
    startLeg(1);
    S.dist = S.legLength - 1780; S.x = 12; S.alt = 72; S.speed = 44;
    S.throttle = 0.4; S.score = 2610; S.combo = 3;
    S.ringIdx = S.rings.length;
    S.rings.forEach(r => { r.done = true; });
    S.bannerT = 0;
  }
}
applyStateParam();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (S.mode === 'menu') {
    S.dist += dt * 42;
    S.prop += dt * 30;
    S.bank = Math.sin(S.time * 0.6) * 0.16;
    S.time += dt;
  } else {
    step(dt);
  }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
