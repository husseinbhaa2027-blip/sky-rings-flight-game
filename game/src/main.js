// main.js — Ember Isles Post Run: fly the evening mail across a chain of
// islands, threading golden harbour rings before dusk, minding fuel, hull
// and a gusty crosswind. Keyboard and mouse, chase view, three legs.

import { VIEW, clamp, lerp, paletteAt, drawSky, drawMountains, drawGround, drawScenery, drawRunway, project, hash } from './world.js';
import { drawPlane, drawTrail, LIVERIES } from './plane.js';
import { drawCompass, drawTape, drawMissionCard, drawClock, drawBottomPanel, drawBanner } from './hud.js';
import { drawCockpit } from './cockpit.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);

const LEGS = [
  { name: 'LEG 1 · HARBOUR GATE', title: 'Thread the harbour rings', rings: 6, wind: 6, dusk0: 0.05, dusk1: 0.24, biome: 'isles', par: 150 },
  { name: 'LEG 2 · LIGHTHOUSE TURN', title: 'Round the lighthouse', rings: 7, wind: 11, dusk0: 0.24, dusk1: 0.44, biome: 'isles', par: 165 },
  { name: 'LEG 3 · STORM POST', title: 'Through the thunderheads', rings: 8, wind: 19, dusk0: 0.44, dusk1: 0.64, biome: 'isles', par: 180, storm: true },
  { name: 'LEG 4 · SNOWLINE PASS', title: 'Over the white mountains', rings: 8, wind: 14, dusk0: 0.6, dusk1: 0.82, biome: 'snow', par: 180 },
  { name: 'LEG 5 · CITY LIGHTS', title: 'Last drop over the city', rings: 9, wind: 12, dusk0: 0.82, dusk1: 1.0, biome: 'city', par: 195 },
];
const TOTAL_RINGS = LEGS.reduce((a, l) => a + l.rings, 0);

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
  stats: { ringsHit: 0, ringsSeen: 0, centred: 0, landings: 0, gentle: 0, nearMiss: 0, onTime: 0 },
  best: 0,
  traffic: [],            // other mail planes sharing the sky
  boost: 1, boosting: false, fov: 0,
  rollT: 0, rollDir: 1, loopT: 0, lastTap: { dir: 0, t: -9 }, lastClimbTap: -9,
  gForce: 0, beat: 0, nextNote: 0, musicStep: 0,
  legTime: 0, parLeft: 0, parExpired: false,
  lightning: 0, bolt: null, nextBolt: 4,
  livery: 0,
  scores: [],             // local best-sorties table
};
try { S.best = Number(localStorage.getItem('ember-isles-best') || 0) || 0; } catch { S.best = 0; }
try { S.livery = clamp(Number(localStorage.getItem('ember-isles-livery') || 0) || 0, 0, LIVERIES.length - 1); } catch { S.livery = 0; }
try { S.scores = JSON.parse(localStorage.getItem('ember-isles-scores') || '[]'); } catch { S.scores = []; }
if (!Array.isArray(S.scores)) S.scores = [];

function makeRings(leg) {
  const rings = [];
  let z = 680;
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
  S.speed = 58; S.throttle = 0.8; S.heading = 18 + i * 24;
  S.boost = 1; S.rollT = 0; S.loopT = 0;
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
  // Fellow mail planes on the same route: same direction, their own pace
  // and paint. A close pass earns a wave and a bonus; a touch hurts.
  S.traffic = [];
  for (let k = 0; k < 4; k++) {
    S.traffic.push({
      z: 1800 + k * (made.length / 4) + hash(k * 23 + i) * 900,
      x: (hash(k * 37 + i * 5) - 0.5) * 760,
      alt: 210 + hash(k * 11 + i) * 220,
      speed: 34 + hash(k * 7) * 26,
      bank: 0, ph: hash(k * 3) * 6,
      livery: (k + i + 1) % LIVERIES.length,
      counted: false,
    });
  }
  S.legTime = 0;
  S.parLeft = leg.par;
  S.parExpired = false;
  S.nextBolt = 2.5 + Math.random() * 4;
  S.lightning = 0; S.bolt = null;
  S.mode = 'fly';
  banner(leg.name, `${leg.title} — ${leg.rings} rings, land inside ${leg.par}s for the time bonus`);
}

function startGame() {
  S.score = 0; S.combo = 1; S.bestCombo = 1; S.scoreSaved = false;
  S.fuel = 1; S.hull = 1;
  S.stats = { ringsHit: 0, ringsSeen: 0, centred: 0, landings: 0, gentle: 0, nearMiss: 0, onTime: 0 };
  startLeg(0);
}

function saveBest() {
  if (S.score > S.best) {
    S.best = S.score;
    try { localStorage.setItem('ember-isles-best', String(S.best)); } catch { /* private mode */ }
  }
  // The hangar-wall table: five best sorties, kept on this machine.
  if (S.score > 0 && !S.scoreSaved) {
    S.scoreSaved = true;
    S.scores.push({
      score: S.score,
      grade: gradeFor(S.score)[0],
      rings: `${S.stats.ringsHit}/${TOTAL_RINGS}`,
      leg: S.leg + 1,
      when: new Date().toISOString().slice(0, 10),
    });
    S.scores.sort((a, b) => b.score - a.score);
    S.scores = S.scores.slice(0, 5);
    try { localStorage.setItem('ember-isles-scores', JSON.stringify(S.scores)); } catch { /* private mode */ }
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
function startRoll(dir) {
  if (S.mode !== 'fly' || S.rollT > 0 || S.loopT > 0) return;
  S.rollT = 0.0001; S.rollDir = dir;
  S.score += 40;
  popup(planeScreenX(), planeScreenY() - 150, 'BARREL ROLL +40', '#8ff0d8');
  tone(520, 0.32, 'sine', 0.13, dir * 420);
}
function startLoop() {
  if (S.mode !== 'fly' || S.loopT > 0 || S.rollT > 0 || S.speed < 40) return;
  S.loopT = 0.0001;
  S.score += 80;
  popup(planeScreenX(), planeScreenY() - 150, 'LOOP-THE-LOOP +80', '#ffd98a');
  tone(392, 0.5, 'sine', 0.14, 520);
}

addEventListener('keydown', e => {
  if (!e.repeat && S.mode === 'fly') {
    const dir = (e.code === 'ArrowLeft' || e.code === 'KeyA') ? -1
      : (e.code === 'ArrowRight' || e.code === 'KeyD') ? 1 : 0;
    if (dir) {
      if (S.lastTap.dir === dir && S.time - S.lastTap.t < 0.32) startRoll(dir);
      S.lastTap = { dir, t: S.time };
    }
    if (e.code === 'KeyR') startRoll(S.steer < 0 ? -1 : 1);
    if (e.code === 'KeyL') startLoop();
    if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      if (S.time - S.lastClimbTap < 0.32) startLoop();
      S.lastClimbTap = S.time;
    }
  }
  keys.add(e.code);
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  ensureAudio();
  if (e.code === 'Space' || e.code === 'Enter') {
    if (S.mode === 'menu' || S.mode === 'done' || S.mode === 'crashed') startGame();
    else if (S.mode === 'landed') nextAfterLanding();
  }
  if (S.mode === 'menu' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'KeyA' || e.code === 'KeyD')) {
    const dir = (e.code === 'ArrowRight' || e.code === 'KeyD') ? 1 : -1;
    S.livery = (S.livery + dir + LIVERIES.length) % LIVERIES.length;
    try { localStorage.setItem('ember-isles-livery', String(S.livery)); } catch { /* private mode */ }
    tone(440 + S.livery * 60, 0.12, 'triangle', 0.1);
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
canvas.addEventListener('pointerdown', e => {
  ensureAudio();
  const r = canvas.getBoundingClientRect();
  const mx = (e.clientX - r.left) / r.width * VIEW.w;
  const my = (e.clientY - r.top) / r.height * VIEW.h;
  if (S.mode === 'menu' && my > 588 && my < 632) {
    // Paint swatches row: clicking one repaints her instead of launching.
    const idx = Math.floor((mx - (VIEW.w / 2 - LIVERIES.length * 34)) / 68);
    if (idx >= 0 && idx < LIVERIES.length) {
      S.livery = idx;
      try { localStorage.setItem('ember-isles-livery', String(S.livery)); } catch { /* private mode */ }
      tone(440 + S.livery * 60, 0.12, 'triangle', 0.1);
      return;
    }
  }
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
  // The delivery clock: land inside par for a bonus that melts by the second.
  S.legTime += dt;
  S.parLeft = leg.par - S.legTime;
  if (S.parLeft <= 0 && !S.parExpired) {
    S.parExpired = true;
    banner('LATE FOR THE POST', 'No time bonus this leg — the rings still count');
    tone(330, 0.35, 'triangle', 0.12, -80);
  }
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
  // BOOST: hold Shift to burn the nitro — FOV kicks, wind screams.
  S.boosting = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && S.boost > 0.02;
  if (S.boosting) S.boost = Math.max(0, S.boost - dt * 0.34);
  else S.boost = Math.min(1, S.boost + dt * 0.045);
  S.fov = lerp(S.fov, S.boosting ? 1 : 0, 1 - Math.exp(-dt * 5));
  if (keys.has('ControlLeft') || keys.has('KeyZ')) S.throttle = clamp(S.throttle - dt * 0.55, 0.12, 1);
  if (keys.has('KeyQ')) S.throttle = clamp(S.throttle - dt * 0.8, 0.12, 1);
  if (keys.has('KeyE')) S.throttle = clamp(S.throttle + dt * 0.8, 0.12, 1);
  S.steer = lerp(S.steer, steer, 1 - Math.exp(-dt * 7));
  S.climbIn = lerp(S.climbIn, climb, 1 - Math.exp(-dt * 7));

  // Gusty crosswind pushes her sideways; stronger on later legs.
  S.gust = Math.sin(S.time * 0.7) * 0.6 + Math.sin(S.time * 1.9 + 2) * 0.4;
  const windPush = (S.windKt * 0.55) * (0.55 + 0.45 * S.gust);

  S.bank = lerp(S.bank, steer * 0.72, 1 - Math.exp(-dt * 7.5));
  S.pitch = lerp(S.pitch, climb * 0.55, 1 - Math.exp(-dt * 6));
  S.heading = (S.heading + steer * dt * 7 + 360) % 360;

  const targetSpeed = 24 + S.throttle * 58 - climb * 7 + (S.boosting ? 34 : 0);
  S.speed = lerp(S.speed, targetSpeed, 1 - Math.exp(-dt * (S.boosting ? 1.8 : 0.9)));
  S.vx = lerp(S.vx, steer * 68 + windPush, 1 - Math.exp(-dt * 3.1));
  S.valt = lerp(S.valt, climb * 31 - (S.speed < 30 ? 9 : 0), 1 - Math.exp(-dt * 3.2));
  S.gForce = lerp(S.gForce, climb, 1 - Math.exp(-dt * 2.6));
  // Aerobatics timers.
  if (S.rollT > 0) { S.rollT += dt / 0.72; if (S.rollT >= 1) S.rollT = 0; }
  if (S.loopT > 0) {
    S.loopT += dt / 1.15;
    S.alt += Math.sin(S.loopT * Math.PI) * dt * 46;
    if (S.loopT >= 1) S.loopT = 0;
  }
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
      S.boost = Math.min(1, S.boost + (centred ? 0.3 : 0.18));
      if (S.combo >= 4) banner(S.combo >= 7 ? 'ON FIRE! ×' + S.combo : 'STREAK ×' + S.combo,
        S.combo >= 7 ? 'Blue flame — do not miss now' : 'The tail is burning gold');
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

  // Traffic: fellow mail planes weaving along the route. Passing close
  // without touching earns a wave bonus; touching costs hull.
  for (const t of S.traffic) {
    t.z += t.speed * dt;
    t.x += Math.sin(S.time * 0.55 + t.ph) * dt * 14;
    t.alt += Math.cos(S.time * 0.4 + t.ph) * dt * 6;
    t.bank = Math.sin(S.time * 0.55 + t.ph) * 0.3;
    const dz = t.z - S.dist;
    if (!t.counted && Math.abs(dz) < 30) {
      const off = Math.hypot(S.x - t.x, S.alt - t.alt);
      if (off < 46) {
        t.counted = true;
        hurt(0.18, 'MID-AIR TOUCH!', 'Paint swapped with a fellow postie — hull is hurting');
      } else if (off < 150) {
        t.counted = true;
        S.stats.nearMiss++;
        const pts = 120 * S.combo;
        S.score += pts;
        S.boost = Math.min(1, S.boost + 0.22);
        popup(planeScreenX(), planeScreenY() - 130, `NEAR MISS +${pts}`, '#8ff0d8');
        tone(880, 0.2, 'sine', 0.12, 220);
      }
    }
    if (dz < -600) { // recycle ahead so the sky never empties
      t.z = S.dist + 3400 + Math.random() * 1600;
      t.x = (Math.random() - 0.5) * 820;
      t.alt = 200 + Math.random() * 240;
      t.counted = false;
    }
  }

  // Storm leg: lightning cracks the sky open every few seconds.
  if (leg.storm) {
    S.nextBolt -= dt;
    if (S.nextBolt <= 0) {
      S.nextBolt = 2.2 + Math.random() * 4.5;
      S.lightning = 1;
      const bx = 140 + Math.random() * (VIEW.w - 280);
      S.bolt = [{ x: bx, y: 30 }];
      let cx = bx, cy = 30;
      while (cy < VIEW.horizon + 40) {
        cx += (Math.random() - 0.5) * 90;
        cy += 34 + Math.random() * 46;
        S.bolt.push({ x: cx, y: cy });
      }
      S.shake = Math.max(S.shake, 0.35);
      // Thunder: a low rolling rumble a breath after the flash.
      setTimeout(() => tone(58, 1.1, 'sawtooth', 0.16, -26), 260);
      setTimeout(() => tone(44, 1.4, 'triangle', 0.14, -14), 420);
    }
  }
  S.lightning = Math.max(0, S.lightning - dt * 3.2);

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
  // Streak fire: combo 4+ burns gold, 7+ burns blue. Boost flames too.
  if (S.combo >= 4 || S.boosting) {
    const hot = S.combo >= 7;
    for (let i = 0; i < 3; i++) {
      S.sparks.push({
        x: planeScreenX() + (Math.random() - 0.5) * 26,
        y: planeScreenY() + 52 + Math.random() * 16,
        vx: (Math.random() - 0.5) * 70 - S.vx * 0.7,
        vy: 190 + Math.random() * 150 + (S.boosting ? 160 : 0),
        t: 0, color: hot ? '#6fd8ff' : (Math.random() < 0.5 ? '#ffb84d' : '#ff7a3c'),
      });
    }
  }
  if (S.boosting) {
    for (let i = 0; i < 3; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      S.streaks.push({
        x: VIEW.w / 2 + side * (120 + Math.random() * 520),
        y: 60 + Math.random() * 560,
        vx: side * (520 + Math.random() * 420), vy: 160 + Math.random() * 120,
        t: 0, life: 0.34,
      });
    }
    S.shake = Math.max(S.shake, 0.12);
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
  // On the storm leg, rain slants hard through the light; snowflakes
  // drift over the pass instead.
  if (leg.storm && Math.random() < 0.98) {
    S.streaks.push({
      x: Math.random() * (VIEW.w + 200) - 100, y: -10,
      vx: -190 - S.windKt * 6, vy: 640 + Math.random() * 160,
      t: 0, life: 1.1, rain: true,
    });
  }
  if (leg.biome === 'snow' && Math.random() < 0.8) {
    S.leaves.push({
      x: Math.random() * VIEW.w, y: -12,
      vx: -60 - S.windKt * 4 + (Math.random() - 0.5) * 40, vy: 90 + Math.random() * 80,
      rot: Math.random() * 6, spin: (Math.random() - 0.5) * 3,
      ph: Math.random() * 6, t: 0, life: 4.5,
      col: '#f4f8fc',
    });
  }

  if (engineOsc && !S.muted) {
    engineOsc.frequency.value = 52 + S.throttle * 74 + Math.sin(S.time * 31) * 2.5;
    if (engineOsc._sub) engineOsc._sub.frequency.value = 26 + S.throttle * 37;
    engineGain.gain.value = (0.028 + S.throttle * 0.03) * (S.view === 'cockpit' ? 0.72 : 1);
  }
  // Dynamic music: a driving bass always, arpeggio joins at combo 3,
  // hats and lead at 5, everything hotter while boosting.
  if (AC && !S.muted) {
    const bpm = S.boosting ? 152 : 132;
    const stepDur = 60 / bpm / 2;
    if (S.time >= S.nextNote) {
      S.nextNote = S.time + stepDur;
      const s = S.musicStep++;
      const bassLine = [110, 110, 130.8, 110, 98, 98, 146.8, 164.8];
      if (s % 2 === 0) tone(bassLine[(s / 2) % 8], stepDur * 1.7, 'triangle', 0.11);
      if (S.combo >= 3) {
        const arp = [440, 523.3, 659.3, 880, 659.3, 523.3];
        tone(arp[s % arp.length], stepDur * 0.9, 'sine', 0.05);
      }
      if (S.combo >= 5 && s % 2 === 1) tone(6000, 0.03, 'square', 0.012);
      if (S.combo >= 7 && s % 8 === 6) tone(1046.5, stepDur * 2.4, 'sine', 0.07);
      if (S.boosting && s % 4 === 0) tone(220, stepDur, 'sawtooth', 0.035);
    }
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
  let pts = gentle ? 500 : 300;
  let timeNote = '';
  if (S.parLeft > 0) {
    const bonus = Math.round(S.parLeft) * 10;
    pts += bonus;
    S.stats.onTime++;
    timeNote = ` · on time +${bonus}`;
  }
  S.score += pts;
  S.stats.landings++;
  if (gentle) S.stats.gentle++;
  S.mode = 'landed';
  S.alt = 14;
  banner(gentle ? 'GREASED IT ON!' : 'DOWN SAFE', `Landing bonus +${pts}${timeNote} — press SPACE to continue`);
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
    ['← →  or  A / D', 'bank and turn (double-tap = barrel roll!)'],
    ['↑ ↓  or  W / S', 'climb and dive (double-tap ↑ = loop!)'],
    ['SHIFT', '🔥 BOOST — rings refill the nitro'],
    ['Mouse · E / Q', 'lean to pointer · throttle'],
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
  const routeY = 540;
  const stopX = [252, 446, 640, 834, 1028];
  ctx.strokeStyle = 'rgba(255,217,138,0.75)';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([7, 7]);
  ctx.beginPath();
  ctx.moveTo(stopX[0], routeY);
  for (let i = 1; i < stopX.length; i++) {
    ctx.quadraticCurveTo((stopX[i - 1] + stopX[i]) / 2, routeY + (i % 2 ? -30 : 26), stopX[i], routeY);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  const stopSubs = ['6 rings', '7 rings', '8 · storm', '8 · snow', '9 · city'];
  LEGS.forEach((leg, i) => {
    const sx = stopX[i];
    ctx.fillStyle = '#ffb84d';
    ctx.beginPath(); ctx.arc(sx, routeY, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#10182b';
    ctx.beginPath(); ctx.arc(sx, routeY, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f6ecd8';
    ctx.font = '800 13px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(leg.name.split('·')[1].trim(), sx, routeY + 25);
    ctx.fillStyle = 'rgba(246,236,216,0.75)';
    ctx.font = '600 12px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillText(stopSubs[i], sx, routeY + 43);
  });

  // Paint shop: swatches under the route, arrows or a click to repaint.
  const swY = 610;
  ctx.fillStyle = 'rgba(246,236,216,0.9)';
  ctx.font = '800 14px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`PAINT — ${LIVERIES[S.livery].name.toUpperCase()}  (← →)`, VIEW.w / 2, swY - 24);
  LIVERIES.forEach((liv, i) => {
    const cx = VIEW.w / 2 - LIVERIES.length * 34 + i * 68 + 34;
    ctx.fillStyle = liv.main;
    ctx.beginPath(); ctx.roundRect(cx - 26, swY - 14, 52, 30, 9); ctx.fill();
    ctx.fillStyle = liv.accent;
    ctx.beginPath(); ctx.roundRect(cx - 26, swY + 6, 52, 10, 5); ctx.fill();
    if (i === S.livery) {
      ctx.strokeStyle = '#ffd98a';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(cx - 30, swY - 18, 60, 38, 11); ctx.stroke();
    }
  });

  // Hangar-wall best sorties, top right.
  if (S.scores.length) {
    const bx = VIEW.w - 252, by = 96;
    ctx.fillStyle = 'rgba(16,24,40,0.72)';
    ctx.beginPath(); ctx.roundRect(bx, by, 224, 44 + S.scores.length * 27, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,184,77,0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(bx, by, 224, 44 + S.scores.length * 27, 12); ctx.stroke();
    ctx.fillStyle = '#ffd98a';
    ctx.font = '900 15px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('★ BEST SORTIES', bx + 16, by + 27);
    S.scores.forEach((row, i) => {
      const y = by + 56 + i * 27;
      ctx.fillStyle = i === 0 ? '#8ff0d8' : 'rgba(246,236,216,0.92)';
      ctx.font = '700 15px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText(`${i + 1}. ${row.score}`, bx + 16, y);
      ctx.textAlign = 'right';
      ctx.fillText(`${row.grade} · ${row.rings} rings`, bx + 208, y);
      ctx.textAlign = 'left';
    });
  }
  ctx.textAlign = 'center';
  const pulse = 0.72 + Math.sin(S.time * 4) * 0.28;
  ctx.fillStyle = `rgba(255,184,77,${pulse})`;
  ctx.font = '900 30px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('PRESS SPACE OR CLICK TO FLY', VIEW.w / 2, 682);
  void pal;
}

function gradeFor(score) {
  if (score >= 11000) return ['S', 'Postmaster of the Isles'];
  if (score >= 8500) return ['A', 'First-class mail pilot'];
  if (score >= 6000) return ['B', 'Steady hand, dry letters'];
  if (score >= 3800) return ['C', 'Mostly delivered'];
  if (score >= 1800) return ['D', 'The gulls send regards'];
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
  if (S.fov > 0.01) {
    // Boost FOV kick: the world stretches past the canopy.
    const z = 1 + S.fov * 0.07;
    ctx.translate(VIEW.w / 2, VIEW.h / 2);
    ctx.scale(z, z);
    ctx.translate(-VIEW.w / 2, -VIEW.h / 2);
  }
  if (S.shake > 0) {
    ctx.translate((Math.random() - 0.5) * S.shake * 15, (Math.random() - 0.5) * S.shake * 11);
  }
  const biome = S.mode === 'menu' ? 'isles' : LEGS[S.leg].biome;
  drawSky(ctx, pal, dusk, cam.x / 60);
  drawMountains(ctx, pal, cam.x / 60, dusk, biome);
  drawGround(ctx, pal, cam, S.dist, biome);
  const runwayZ = (S.legLength || 9000) - 1500 - S.dist;
  if (S.mode !== 'menu' && runwayZ > -1000) drawRunway(ctx, pal, cam, Math.max(40, runwayZ));
  drawScenery(ctx, pal, cam, S.dist, dusk, biome);
  // Storm light: the whole sky whites out for a blink, bolt drawn jagged.
  if (S.lightning > 0) {
    ctx.fillStyle = `rgba(235,242,255,${(S.lightning * 0.42).toFixed(3)})`;
    ctx.fillRect(-30, -30, VIEW.w + 60, VIEW.h + 60);
    if (S.bolt && S.lightning > 0.35) {
      ctx.strokeStyle = `rgba(255,252,230,${S.lightning.toFixed(3)})`;
      ctx.lineWidth = 3.4;
      ctx.shadowColor = 'rgba(180,205,255,0.95)';
      ctx.shadowBlur = 22;
      ctx.beginPath();
      S.bolt.forEach((pt, i) => i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y));
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
  }

  // Far things first.
  const sortedRings = [...S.rings].sort((a, b) => b.z - a.z);
  for (const ring of sortedRings) drawRing(ctx, ring, cam, ring === S.rings[S.ringIdx], S.time);
  for (const b of [...S.balloons].sort((a, b) => b.z - a.z)) drawBalloon(ctx, b, cam);
  drawBirds(ctx, cam);
  // Fellow posties, far to near, each in her own paint.
  for (const t of [...S.traffic].sort((a, b) => b.z - a.z)) {
    const z = t.z - S.dist;
    if (z < 26 || z > 3600) continue;
    const p = project(t.x, t.alt, z, cam);
    const sc = clamp(p.s * 0.34, 0.03, 1.15);
    if (p.x < -320 || p.x > VIEW.w + 320) continue;
    ctx.save();
    ctx.globalAlpha = clamp(1 - z / 4200, 0.25, 1);
    drawPlane(ctx, p.x, p.y, t.bank, 0, S.prop * 1.13 + t.ph, sc, 0, S.time + t.ph, LIVERIES[t.livery]);
    ctx.restore();
  }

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

  const px = planeScreenX();
  let py = planeScreenY();
  if (S.loopT > 0) py -= Math.sin(S.loopT * Math.PI) * 150;
  if (S.mode !== 'crashed' && S.view !== 'cockpit') {
    const roll = S.rollT > 0 ? S.rollDir * S.rollT * Math.PI * 2 : 0;
    const loopFlip = S.loopT > 0 ? Math.cos(S.loopT * Math.PI * 2) : 1;
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(1, loopFlip >= 0 ? Math.max(0.25, loopFlip) : Math.min(-0.25, loopFlip));
    ctx.translate(-px, -py);
    drawPlane(ctx, px, py, S.bank + roll, S.pitch, S.prop, 1, 1 - S.hull, S.time, LIVERIES[S.livery]);
    ctx.restore();
  } else if (S.mode === 'crashed') {
    ctx.save();
    ctx.translate(px, py + 60);
    ctx.rotate(0.5);
    drawPlane(ctx, 0, 0, 0, 0, 0, 0.92, 1, S.time, LIVERIES[S.livery]);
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
  // G-force: hard climbs grey the edges, steep dives flush them red.
  if (Math.abs(S.gForce) > 0.55 && S.mode === 'fly') {
    const gA = (Math.abs(S.gForce) - 0.55) * 0.55;
    const gg = ctx.createRadialGradient(VIEW.w / 2, VIEW.h / 2, 300, VIEW.w / 2, VIEW.h / 2, 820);
    gg.addColorStop(0, 'rgba(0,0,0,0)');
    gg.addColorStop(1, S.gForce > 0 ? `rgba(10,10,18,${gA.toFixed(3)})` : `rgba(120,20,10,${(gA * 0.8).toFixed(3)})`);
    ctx.fillStyle = gg;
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
  // Delivery clock chip under the compass: green while the bonus lives.
  if (S.mode === 'fly' || S.mode === 'landed') {
    const left = Math.max(0, Math.ceil(S.parLeft));
    const mm = Math.floor(left / 60), ss = String(left % 60).padStart(2, '0');
    const urgent = S.parLeft > 0 && S.parLeft < 30;
    ctx.fillStyle = 'rgba(16,24,40,0.78)';
    ctx.beginPath(); ctx.roundRect(VIEW.w / 2 - 118, 122, 236, 34, 10); ctx.fill();
    ctx.strokeStyle = S.parLeft > 0 ? (urgent ? 'rgba(255,150,90,0.9)' : 'rgba(95,212,196,0.8)') : 'rgba(150,150,160,0.6)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(VIEW.w / 2 - 118, 122, 236, 34, 10); ctx.stroke();
    ctx.fillStyle = S.parLeft > 0 ? (urgent ? '#ffb84d' : '#8ff0d8') : 'rgba(200,200,210,0.8)';
    ctx.font = '800 17px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(S.parLeft > 0 ? `✉ DELIVER IN ${mm}:${ss} · +${left * 10}` : '✉ LATE — NO TIME BONUS', VIEW.w / 2, 140);
    ctx.textBaseline = 'alphabetic';
  }
  // Nitro meter, bottom centre above the panel.
  if (S.mode === 'fly') {
    const bw = 300, bx = VIEW.w / 2 - bw / 2, by = VIEW.h - 96;
    ctx.fillStyle = 'rgba(16,24,40,0.72)';
    ctx.beginPath(); ctx.roundRect(bx - 8, by - 22, bw + 16, 40, 10); ctx.fill();
    ctx.fillStyle = S.boosting ? '#ffd98a' : 'rgba(246,236,216,0.85)';
    ctx.font = '900 13px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(S.boosting ? '🔥 BOOST!' : 'BOOST — HOLD SHIFT', VIEW.w / 2, by - 8);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.roundRect(bx, by, bw, 10, 5); ctx.fill();
    const bg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    bg.addColorStop(0, '#ff7a3c'); bg.addColorStop(0.6, '#ffb84d'); bg.addColorStop(1, '#6fd8ff');
    ctx.fillStyle = bg;
    if (S.boost > 0.01) { ctx.beginPath(); ctx.roundRect(bx, by, bw * S.boost, 10, 5); ctx.fill(); }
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
      'Five legs, one sunset, every island served.',
      `Final score ${S.finalScore} · best combo ×${S.bestCombo}`,
      `Rings ${S.stats.ringsHit}/${TOTAL_RINGS} threaded · ${S.stats.centred} centred · ${S.stats.gentle} greased landings`,
      `${S.stats.onTime} on-time deliveries · ${S.stats.nearMiss} near misses waved at`,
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
  } else if (state === 'snow') {
    startLeg(3);
    S.dist = S.legLength * 0.42; S.x = -40; S.alt = 330; S.speed = 62;
    S.throttle = 0.72; S.score = 6420; S.combo = 7; S.fuel = 0.55; S.hull = 0.86;
    S.ringIdx = 4;
    for (let i = 0; i < 4; i++) S.rings[i].done = true;
    S.rings[4].z = S.dist + 460; S.rings[4].x = 20; S.rings[4].alt = 345;
    S.traffic[0].z = S.dist + 900; S.traffic[0].x = -420; S.traffic[0].alt = 380;
    S.parLeft = 96;
    S.bannerT = 0;
  } else if (state === 'city') {
    startLeg(4);
    S.dist = S.legLength * 0.5; S.x = 30; S.alt = 300; S.speed = 66;
    S.throttle = 0.78; S.score = 8940; S.combo = 8; S.fuel = 0.4; S.hull = 0.8;
    S.ringIdx = 5;
    for (let i = 0; i < 5; i++) S.rings[i].done = true;
    S.rings[5].z = S.dist + 450; S.rings[5].x = -10; S.rings[5].alt = 315;
    S.traffic[0].z = S.dist + 800; S.traffic[0].x = 460; S.traffic[0].alt = 350;
    S.parLeft = 74;
    S.bannerT = 0;
  } else if (state === 'storm') {
    startLeg(2);
    S.dist = S.legLength * 0.45; S.x = -20; S.alt = 320; S.speed = 68;
    S.throttle = 0.8; S.score = 4710; S.combo = 6; S.fuel = 0.6; S.hull = 0.82;
    S.ringIdx = 4;
    for (let i = 0; i < 4; i++) S.rings[i].done = true;
    S.rings[4].z = S.dist + 470; S.rings[4].x = 0; S.rings[4].alt = 330;
    S.lightning = 0.9;
    S.bolt = [{ x: 930, y: 20 }, { x: 890, y: 90 }, { x: 945, y: 160 }, { x: 905, y: 240 }, { x: 950, y: 330 }];
    S.parLeft = 88;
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
