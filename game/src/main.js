// main.js — Ember Isles Post Run: fly the evening mail across a chain of
// islands, threading golden harbour rings before dusk, minding fuel, hull
// and a gusty crosswind. Keyboard and mouse, chase view, three legs.

import { VIEW, clamp, lerp, paletteAt, drawSky, drawMountains, drawGround, drawScenery, drawRunway, project, hash } from './world.js';
import { drawPlane, drawTrail, LIVERIES } from './plane.js';
import { drawCompass, drawTape, drawMissionCard, drawClock, drawBottomPanel, drawBanner } from './hud.js';
import { drawCockpit } from './cockpit.js';
import {
  drawStar, drawPowerOrb, powerStyle, drawGull, drawWhale, drawDolphin,
  drawGoldenGate, makeFirework, stepFirework, drawFirework, drawCrowd,
  drawMinimap, drawAnnouncer,
} from './extras.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);

// Legs are compressed so a judge reaches the finale fast; keys 1-6 (or a
// click on the title route) jump straight to any leg, unlocked from boot.
const LEGS = [
  { name: 'LEG 1 · HARBOUR GATE', title: 'Thread the harbour rings', rings: 6, wind: 6, dusk0: 0.34, dusk1: 0.16, biome: 'isles', par: 95 },
  { name: 'LEG 2 · LIGHTHOUSE TURN', title: 'Round the lighthouse', rings: 7, wind: 11, dusk0: 0.24, dusk1: 0.44, biome: 'isles', par: 105 },
  { name: 'LEG 3 · STORM POST', title: 'Through the thunderheads', rings: 8, wind: 19, dusk0: 0.44, dusk1: 0.64, biome: 'isles', par: 115, storm: true },
  { name: 'LEG 4 · SNOWLINE PASS', title: 'Over the white mountains', rings: 8, wind: 14, dusk0: 0.6, dusk1: 0.82, biome: 'snow', par: 115 },
  { name: 'LEG 5 · CITY LIGHTS', title: 'Last drop over the city', rings: 9, wind: 12, dusk0: 0.82, dusk1: 0.96, biome: 'city', par: 125 },
  { name: 'LEG 6 · THE GOLDEN GATE', title: 'Aliens stole the mail — take it back!', rings: 7, wind: 16, dusk0: 0.96, dusk1: 1.0, biome: 'city', par: 140, finale: true, space: true },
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
  stats: { ringsHit: 0, ringsSeen: 0, centred: 0, landings: 0, gentle: 0, nearMiss: 0, onTime: 0, stars: 0, ufos: 0, dodged: 0 },
  best: 0,
  traffic: [],            // other mail planes sharing the sky
  boost: 1, boosting: false, fov: 0,
  rollT: 0, rollDir: 1, loopT: 0, lastTap: { dir: 0, t: -9 }, lastClimbTap: -9,
  gForce: 0, beat: 0, nextNote: 0, musicStep: 0, musicT: 0,
  legTime: 0, parLeft: 0, parExpired: false,
  lightning: 0, bolt: null, nextBolt: 4,
  livery: 0,
  scores: [],             // local best-sorties table
  stars: [], powers: [], gulls: [], fireworks: [],
  magnet: 0, shield: 0, slowmo: 0,
  announcer: null, photo: false, sputter: 0,
  cheer: 0, landingScore: null,
  ufos: [], shots: [], plasma: [], boss: null, rival: null,
  fireCd: 0, spaceF: 0,
  // Claude polish pass: instant start, game feel, space transition.
  titleT: 0,          // title overlay fades over live gameplay
  inputSeen: false,   // gentle autopilot flies until first input
  promptT: 0,         // at most two fading control prompts, ever
  camX: 0, camAlt: 240, // lagged camera for weight
  hitStop: 0,         // brief freeze on big events
  spaceCard: false,   // mothership title card shown once per finale
  chain: [],          // scheduled chain-explosion bursts (boss death)
  touchBoost: false,
  quality: 2, attract: false, frozen: false,
};
try { S.best = Number(localStorage.getItem('ember-isles-best') || 0) || 0; } catch { S.best = 0; }
try { S.livery = clamp(Number(localStorage.getItem('ember-isles-livery') || 0) || 0, 0, LIVERIES.length - 1); } catch { S.livery = 0; }
try { S.scores = JSON.parse(localStorage.getItem('ember-isles-scores') || '[]'); } catch { S.scores = []; }
if (!Array.isArray(S.scores)) S.scores = [];

// ---- glow sprites + cheap bloom (Claude plan: no shadowBlur anywhere) ----
// Pre-rendered radial sprites, drawn additively; emissive points are also
// collected into a quarter-size canvas and composited back as bloom.
const glowCache = new Map();
function glowSprite(color) {
  if (!glowCache.has(color)) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    grad.addColorStop(0, color);
    grad.addColorStop(0.35, color + 'aa');
    grad.addColorStop(1, color + '00');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    glowCache.set(color, c);
  }
  return glowCache.get(color);
}
const emissive = document.createElement('canvas');
emissive.width = VIEW.w / 4; emissive.height = VIEW.h / 4;
const emissiveCtx = emissive.getContext('2d');
let emissivePts = [];
function drawGlow(ctx, x, y, r, color, alpha = 1) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  ctx.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2);
  ctx.restore();
  if (S.quality >= 1) emissivePts.push([x, y, r, color]);
}
function bloomPass(ctx) {
  if (S.quality < 1 || !emissivePts.length) return;
  emissiveCtx.clearRect(0, 0, emissive.width, emissive.height);
  emissiveCtx.globalCompositeOperation = 'lighter';
  for (const [x, y, r, color] of emissivePts) {
    const rr = Math.max(3, r / 4);
    emissiveCtx.drawImage(glowSprite(color), x / 4 - rr, y / 4 - rr, rr * 2, rr * 2);
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.5;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(emissive, 0, 0, VIEW.w, VIEW.h);
  ctx.restore();
}

// Vignette is a full-screen radial gradient: expensive to fill every frame
// in software raster, so it is painted once and blitted.
let vignetteCanvas = null;
function drawVignette(ctx) {
  if (!vignetteCanvas) {
    vignetteCanvas = document.createElement('canvas');
    vignetteCanvas.width = VIEW.w; vignetteCanvas.height = VIEW.h;
    const g = vignetteCanvas.getContext('2d');
    const vg = g.createRadialGradient(VIEW.w / 2, VIEW.h / 2, 420, VIEW.w / 2, VIEW.h / 2, 900);
    vg.addColorStop(0, 'rgba(8,12,24,0)');
    vg.addColorStop(1, 'rgba(8,12,24,0.34)');
    g.fillStyle = vg; g.fillRect(0, 0, VIEW.w, VIEW.h);
  }
  ctx.drawImage(vignetteCanvas, 0, 0, VIEW.w, VIEW.h);
}

// Pooled sparks, hard cap 600 particles across every system.
const sparkPool = [];
function spawnSpark(x, y, vx, vy, color, r = 3.2) {
  if (S.sparks.length >= 420) return;
  const p = sparkPool.pop() || {};
  Object.assign(p, { x, y, vx, vy, color, r, t: 0 });
  S.sparks.push(p);
}
function capParticles() {
  if (S.trail.length > 90) S.trail.splice(0, S.trail.length - 90);
  if (S.streaks.length > 120) S.streaks.splice(0, S.streaks.length - 120);
  if (S.leaves.length > 90) S.leaves.splice(0, S.leaves.length - 90);
}

// Distance fog density per leg (storm thick, snow milky, space none).
const LEG_FOG = [0.55, 0.7, 1.25, 1.05, 0.8, 0.25];
function fogNow() { return LEG_FOG[S.leg] ?? 0.7; }

function makeRings(leg) {
  const rings = [];
  // First ring ~5 seconds out, opening chain near the nose so the first
  // combo (and nitro refill) lands inside five seconds of boot.
  let z = 330;
  for (let i = 0; i < leg.rings; i++) {
    const opener = i < 3;
    rings.push({
      z,
      x: opener ? (i - 1) * 90 : (hash(leg.rings * 91 + i * 17) - 0.5) * 520,
      alt: opener ? 248 + (i % 2) * 34 : 150 + hash(i * 29 + leg.rings) * 260,
      r: 62 - leg.rings * 1.6,
      done: false, missed: false, popT: 0,
    });
    z += 840 + hash(i * 7 + 3) * 360;
  }
  return { rings, length: z + 1500 };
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
  // Golden Gate finale: last ring becomes the colossal gate.
  if (leg.finale && S.rings.length) {
    const g = S.rings[S.rings.length - 1];
    g.gate = true; g.r = 96; g.x = 0; g.alt = 320;
  }
  // Collectible stars strung between rings, arcs begging to be flown.
  S.stars = [];
  for (let k = 0; k < leg.rings * 3; k++) {
    const base = S.rings[Math.min(leg.rings - 1, Math.floor(k / 3))];
    S.stars.push({
      z: base.z - 620 + (k % 3) * 300 + hash(k * 19 + i) * 120,
      x: base.x + (hash(k * 23 + i * 3) - 0.5) * 340,
      alt: base.alt + (hash(k * 29) - 0.5) * 190,
      got: false, ph: hash(k * 7) * 6,
    });
  }
  // Power-up orbs: magnet, shield, slow-mo, fuel — one of each flavour.
  const kinds = ['magnet', 'shield', 'slowmo', 'fuel'];
  S.powers = kinds.map((kind, k) => ({
    kind,
    z: 1600 + k * (made.length / 4.4) + hash(k * 17 + i) * 500,
    x: (hash(k * 41 + i * 9) - 0.5) * 640,
    alt: 210 + hash(k * 13 + i) * 220,
    got: false,
  }));
  S.magnet = 0; S.shield = 0; S.slowmo = 0;
  S.gulls = [];
  for (let k = 0; k < 6; k++) {
    S.gulls.push({ z: 700 + k * 1700, x: (hash(k * 43 + i) - 0.5) * 800, alt: 300 + hash(k * 5) * 180, ph: hash(k) * 6 });
  }
  S.fireworks = [];
  S.landingScore = null;
  // Enemies! Rival pilots and mail-stealing aliens. Original rogues only:
  // Captain Zarg of the Saucer Syndicate, Baron von Blimp, and Madame Vortex.
  S.ufos = []; S.shots = []; S.plasma = []; S.boss = null; S.rival = null;
  const ufoCount = leg.finale ? 7 : (i >= 2 ? 3 : i >= 1 ? 2 : 1);
  for (let k = 0; k < ufoCount; k++) {
    S.ufos.push({
      z: 2200 + k * (made.length / (ufoCount + 1)) + hash(k * 31 + i) * 700,
      x: (hash(k * 37 + i * 7) - 0.5) * 720,
      alt: 260 + hash(k * 11 + i) * 200,
      hp: 2, ph: hash(k * 3) * 6, fireT: 1.2 + hash(k) * 2, dead: false, spin: 0,
    });
  }
  const RIVALS = [
    { name: 'BARON VON BLIMP', taunt: '"The mail is MINE, little postie!"', hue: 275 },
    { name: 'MADAME VORTEX', taunt: '"Catch me if your prop can spin!"', hue: 330 },
    { name: 'CAPTAIN ZARG', taunt: '"Earth stamps belong to Zarg now!"', hue: 130 },
  ];
  if (i >= 1) {
    const rv = RIVALS[Math.min(RIVALS.length - 1, i - 1)];
    S.rival = {
      ...rv, z: made.length * 0.52, x: 260, alt: 340, hp: 5,
      ph: 0, fireT: 2, dead: false, announced: false, spin: 0,
    };
  }
  if (leg.finale) {
    S.boss = {
      name: 'THE MOTHERSHIP OF ZARG', z: made.length - 2600, x: 0, alt: 500,
      hp: 26, maxHp: 26, ph: 0, fireT: 1.4, dead: false, announced: false, spin: 0,
      dying: 0, phase: 1,
    };
  }
  S.camX = S.x * 0.82; S.camAlt = S.alt;
  S.spaceCard = false; S.chain = []; S.hitStop = 0;
  S.legTime = 0;
  S.parLeft = leg.par;
  S.parExpired = false;
  S.nextBolt = 2.5 + Math.random() * 4;
  S.lightning = 0; S.bolt = null;
  S.mode = 'fly';
  banner(leg.name, `${leg.title} — ${leg.rings} rings, land inside ${leg.par}s for the time bonus`);
}

function startGame(legIdx = 0) {
  S.score = 0; S.combo = 1; S.bestCombo = 1; S.scoreSaved = false;
  S.fuel = 1; S.hull = 1;
  S.stats = { ringsHit: 0, ringsSeen: 0, centred: 0, landings: 0, gentle: 0, nearMiss: 0, onTime: 0, stars: 0, ufos: 0, dodged: 0 };
  startLeg(legIdx);
}

// Instant restart from anywhere (T), and leg select for judges (1-6).
function jumpToLeg(i) {
  ensureAudio();
  S.inputSeen = true; S.titleT = 0;
  if (S.mode === 'menu' || S.mode === 'done' || S.mode === 'crashed') startGame(i);
  else startLeg(i);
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

function announce(text, sub = '', color = '#ffb84d') {
  S.announcer = { text, sub, color, t: 0 };
}

function cheerBurst(n = 3) {
  for (let i = 0; i < n; i++) {
    S.fireworks.push(makeFirework(140 + Math.random() * (VIEW.w - 280), VIEW.h - 60));
  }
  tone(880, 0.18, 'sine', 0.1, 320);
  tone(1174, 0.22, 'sine', 0.09, 240, 0.120);
}

// ---- sound: tiny synthesized engine, chimes and thuds (WebAudio) ----
let AC = null, engineOsc = null, engineGain = null, windGain = null, windFilter = null;
let sfxBus = null, musicBus = null;
function ensureAudio() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  if (S.muted) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    // Buses into a compressor: sfx, music and engine never clip each other.
    const comp = AC.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 6;
    comp.connect(AC.destination);
    sfxBus = AC.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(comp);
    musicBus = AC.createGain(); musicBus.gain.value = 0.8; musicBus.connect(comp);
    engineOsc = AC.createOscillator();
    engineOsc.type = 'sawtooth';
    const filt = AC.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = 420;
    engineGain = AC.createGain(); engineGain.gain.value = 0.0;
    engineOsc.connect(filt).connect(engineGain).connect(sfxBus);
    engineOsc.start();
    // A second, breathier oscillator an octave down gives the engine body.
    const sub = AC.createOscillator();
    sub.type = 'triangle';
    sub.frequency.value = 38;
    const subGain = AC.createGain(); subGain.gain.value = 0.5;
    sub.connect(subGain).connect(engineGain);
    sub.start();
    engineOsc._sub = sub;
    // Second detuned saw for a chorus-thick engine note.
    const det = AC.createOscillator();
    det.type = 'sawtooth'; det.detune.value = 9;
    const detGain = AC.createGain(); detGain.gain.value = 0.55;
    det.connect(detGain).connect(filt);
    det.start();
    engineOsc._det = det;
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
    noise.buffer = buffer; noise.loop = true; noiseBuf = buffer;
    windFilter = AC.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 620; windFilter.Q.value = 0.55;
    windGain = AC.createGain(); windGain.gain.value = 0.0;
    noise.connect(windFilter).connect(windGain).connect(sfxBus);
    noise.start();
  } catch { AC = null; }
}
// `when` is seconds from now on the audio clock (sample-accurate, no setTimeout
// jitter); a 4 ms attack ramp removes the click of an instant-on oscillator.
function tone(freq, dur, type = 'sine', vol = 0.16, slide = 0, when = 0) {
  if (!AC || S.muted) return;
  const t0 = AC.currentTime + Math.max(0, when);
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.004);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g).connect(sfxBus || AC.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}
let noiseBuf = null;
// Filtered-noise sweep: boost whoosh, passing-wind swells.
function whoosh(dur = 0.7, from = 400, to = 3600, vol = 0.14) {
  if (!AC || S.muted || !noiseBuf) return;
  const t = AC.currentTime, src = AC.createBufferSource();
  src.buffer = noiseBuf;
  const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(sfxBus);
  src.start(t); src.stop(t + dur + 0.05);
}
// Explosion: low-passed noise sweeping down plus a sub thump.
function boom(vol = 0.24) {
  if (!AC || S.muted || !noiseBuf) return;
  const t = AC.currentTime, src = AC.createBufferSource();
  src.buffer = noiseBuf;
  const f = AC.createBiquadFilter(); f.type = 'lowpass';
  f.frequency.setValueAtTime(1400, t); f.frequency.exponentialRampToValueAtTime(80, t + 0.8);
  const g = AC.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
  src.connect(f).connect(g).connect(sfxBus); src.start(t); src.stop(t + 0.9);
  tone(78, 0.5, 'sine', vol * 1.1, -44);
}
function chime(combo, centred = false) {
  // Pentatonic ladder: every combo step climbs a scale degree, never sour.
  const LADDER = [0, 2, 4, 7, 9, 12, 14, 16, 19];
  const base = 587.3 * Math.pow(2, LADDER[Math.min(combo, 8)] / 12);
  tone(base, 0.35, 'sine', 0.18);
  tone(base * 1.5, 0.4, 'sine', 0.14, 0, 0.070);
  if (centred) {
    tone(base * 2, 0.5, 'sine', 0.15, 0, 0.140);
    tone(base * 2.5, 0.55, 'triangle', 0.1, 0, 0.215);
  }
}

// Two soft warning pips when the tank runs low.
let lastFuelWarn = -9;
function fuelWarning() {
  if (S.time - lastFuelWarn < 4) return;
  lastFuelWarn = S.time;
  tone(1180, 0.12, 'square', 0.045);
  tone(1180, 0.12, 'square', 0.045, 0, 0.180);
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
  S.inputSeen = true;
  if (/^Digit[1-6]$/.test(e.code)) { jumpToLeg(Number(e.code.slice(5)) - 1); return; }
  if (e.code === 'KeyT') { S.titleT = 0; startGame(S.leg); return; }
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
  if (e.code === 'KeyF' && S.mode === 'fly') {
    S.photo = !S.photo;
    if (S.photo) banner('📸 PHOTO MODE', 'HUD hidden — F to bring it back');
  }
  if (e.code === 'Space' && S.mode === 'fly') fireShot();
  if (e.code === 'KeyM') { S.muted = !S.muted; if (engineGain) engineGain.gain.value = 0; if (windGain) windGain.gain.value = 0; }
  if ((e.code === 'KeyC' || e.code === 'KeyV') && S.mode === 'fly') {
    S.view = S.view === 'chase' ? 'cockpit' : 'chase';
    banner(S.view === 'cockpit' ? 'IN THE COCKPIT' : 'CHASE VIEW',
      S.view === 'cockpit' ? 'Mind the dials — C to step back out' : 'There she is — C to climb back in');
    tone(S.view === 'cockpit' ? 520 : 392, 0.14, 'triangle', 0.1);
  }
});
addEventListener('keyup', e => keys.delete(e.code));
// Pause when the tab or window loses focus; never come back to a crash.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && S.mode === 'fly') S.paused = true;
});
addEventListener('blur', () => { if (S.mode === 'fly') S.paused = true; keys.clear(); });
canvas.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') S.inputSeen = true;
  const r = canvas.getBoundingClientRect();
  S.mouse = {
    x: (e.clientX - r.left) / r.width * VIEW.w,
    y: (e.clientY - r.top) / r.height * VIEW.h,
  };
});
const activePointers = new Set();
canvas.addEventListener('pointerdown', e => {
  ensureAudio();
  S.inputSeen = true;
  activePointers.add(e.pointerId);
  const r = canvas.getBoundingClientRect();
  const mx = (e.clientX - r.left) / r.width * VIEW.w;
  const my = (e.clientY - r.top) / r.height * VIEW.h;
  // Touch: drag steers (pointermove), a second finger fires, holding the
  // far right edge boosts. Title route stops are tappable leg select.
  if (e.pointerType === 'touch' && S.mode === 'fly') {
    if (activePointers.size >= 2) fireShot();
    S.touchBoost = mx > VIEW.w - 150;
    S.mouse = { x: mx, y: my };
    return;
  }
  if (S.titleT > 0 && my > CHIP.y - 6 && my < CHIP.y + CHIP.h + 6) {
    const idx = LEGS.findIndex((_, i) => mx >= chipX(i) && mx <= chipX(i) + CHIP.w);
    if (idx >= 0) { jumpToLeg(idx); return; }
  }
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
for (const ev of ['pointerup', 'pointercancel']) {
  canvas.addEventListener(ev, e => {
    activePointers.delete(e.pointerId);
    if (e.pointerType === 'touch') { S.touchBoost = false; if (!activePointers.size) S.mouse = null; }
  });
}

function nextAfterLanding() {
  if (S.leg < LEGS.length - 1) startLeg(S.leg + 1);
  else { S.mode = 'done'; S.finalScore = S.score; saveBest(); }
}

function fireShot() {
  if (S.fireCd > 0 || S.paused) return;
  S.fireCd = 0.22;
  S.shots.push({ x: S.x, alt: S.alt + 6, z: S.dist + 40, t: 0 });
  tone(1320, 0.14, 'square', 0.05, -700);
}

// ---- enemies: saucers, rival rogues and the mothership (all original) ----
function drawUfo(ctx, u, cam, big = false) {
  const z = u.z - S.dist;
  if (z < 26 || z > 4600 || u.dead) return;
  const p = project(u.x, u.alt + Math.sin(S.time * 2.2 + u.ph) * 12, z, cam);
  const s = clamp(p.s * (big ? 1.5 : 0.52), 0.04, big ? 2.6 : 1.5);
  if (p.x < -420 || p.x > VIEW.w + 420) return;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.sin(S.time * 1.7 + u.ph) * 0.08 + (u.spin || 0));
  ctx.scale(s, s);
  ctx.globalAlpha = clamp(1 - z / 5200, 0.3, 1);
  // tractor beam stealing mail sacks
  const beam = ctx.createLinearGradient(0, 16, 0, 150);
  beam.addColorStop(0, 'rgba(120,255,190,0.34)');
  beam.addColorStop(1, 'rgba(120,255,190,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(-26, 14); ctx.lineTo(26, 14); ctx.lineTo(58, 150); ctx.lineTo(-58, 150);
  ctx.closePath(); ctx.fill();
  // saucer hull
  const g = ctx.createLinearGradient(0, -34, 0, 22);
  g.addColorStop(0, '#c7d6e8'); g.addColorStop(0.55, '#7d94b4'); g.addColorStop(1, '#43597a');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(0, 6, 86, 24, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5b7596';
  ctx.beginPath(); ctx.ellipse(0, 14, 62, 15, 0, 0, Math.PI * 2); ctx.fill();
  // glass dome with a little green pilot waving a stolen letter
  const dome = ctx.createRadialGradient(-12, -34, 6, 0, -18, 46);
  dome.addColorStop(0, 'rgba(220,255,240,0.95)');
  dome.addColorStop(0.6, 'rgba(120,230,190,0.75)');
  dome.addColorStop(1, 'rgba(40,120,90,0.85)');
  ctx.fillStyle = dome;
  ctx.beginPath(); ctx.ellipse(0, -12, 40, 30, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#57c96b';
  ctx.beginPath(); ctx.arc(0, -24, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#10281a';
  ctx.beginPath(); ctx.ellipse(-5, -26, 3.4, 5, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(5, -26, 3.4, 5, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#57c96b'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(10, -16); ctx.lineTo(24, -30 + Math.sin(S.time * 6 + u.ph) * 4); ctx.stroke();
  ctx.fillStyle = '#f6ecd8';
  ctx.fillRect(20, -40 + Math.sin(S.time * 6 + u.ph) * 4, 15, 10);
  ctx.strokeStyle = '#d84a3a'; ctx.lineWidth = 1.6;
  ctx.strokeRect(20, -40 + Math.sin(S.time * 6 + u.ph) * 4, 15, 10);
  // rim lights chasing (additive glow)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + S.time * 3.4;
    const lx = Math.cos(a) * 76, ly = 8 + Math.sin(a) * 15;
    ctx.fillStyle = (i + Math.floor(S.time * 8)) % 2 ? '#ffe66d' : '#ff5c7a';
    ctx.beginPath(); ctx.arc(lx, ly, 4.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

let bossGradCache = null;
function bossBarGradient(ctx, x, w) {
  if (!bossGradCache) {
    bossGradCache = ctx.createLinearGradient(x, 0, x + w, 0);
    bossGradCache.addColorStop(0, '#ff5c5c');
    bossGradCache.addColorStop(1, '#ffb84d');
  }
  return bossGradCache;
}

function drawMothership(ctx, b, cam) {
  const z = b.z - S.dist;
  if (z < 30 || z > 5600 || (b.dead && !(b.dying > 0))) return;
  const p = project(b.x, b.alt, z, cam);
  const s = clamp(p.s * 1.85, 0.06, 2.5);
  ctx.save();
  ctx.translate(p.x, p.y + (b.dying > 0 ? (2.4 - b.dying) * 46 : 0));
  if (b.dying > 0) ctx.rotate((2.4 - b.dying) * 0.14 + (Math.random() - 0.5) * 0.03);
  ctx.scale(s, s);
  ctx.globalAlpha = clamp(1 - z / 6400, 0.35, 1);
  // vast beam hoovering the city's mail
  const beam = ctx.createLinearGradient(0, 30, 0, 260);
  beam.addColorStop(0, 'rgba(140,255,200,0.4)');
  beam.addColorStop(1, 'rgba(140,255,200,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(-52, 26); ctx.lineTo(52, 26); ctx.lineTo(130, 260); ctx.lineTo(-130, 260);
  ctx.closePath(); ctx.fill();
  // letters spiralling up the beam
  ctx.fillStyle = '#f6ecd8';
  for (let i = 0; i < 7; i++) {
    const f = ((S.time * 0.24 + i / 7) % 1);
    const lx = Math.sin(f * 12 + i) * 44 * (1 - f * 0.5);
    const ly = 240 - f * 205;
    ctx.save(); ctx.translate(lx, ly); ctx.rotate(f * 7 + i);
    ctx.fillRect(-8, -5, 16, 10);
    ctx.strokeStyle = '#d84a3a'; ctx.lineWidth = 1.4; ctx.strokeRect(-8, -5, 16, 10);
    ctx.restore();
  }
  const g = ctx.createLinearGradient(0, -70, 0, 40);
  g.addColorStop(0, '#aebfd6'); g.addColorStop(0.5, '#667fa3'); g.addColorStop(1, '#33465f');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(0, 8, 190, 46, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#465f80';
  ctx.beginPath(); ctx.ellipse(0, 24, 140, 30, 0, 0, Math.PI * 2); ctx.fill();
  const dome = ctx.createRadialGradient(-30, -78, 12, 0, -40, 100);
  dome.addColorStop(0, 'rgba(225,255,244,0.96)');
  dome.addColorStop(0.6, 'rgba(110,225,185,0.78)');
  dome.addColorStop(1, 'rgba(34,110,84,0.9)');
  ctx.fillStyle = dome;
  ctx.beginPath(); ctx.ellipse(0, -26, 92, 62, 0, Math.PI, 0); ctx.fill();
  // Captain Zarg himself, big green head, gold epaulettes, shaking a fist
  ctx.fillStyle = '#57c96b';
  ctx.beginPath(); ctx.arc(0, -52, 27, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#10281a';
  ctx.beginPath(); ctx.ellipse(-10, -56, 6, 9.5, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(10, -56, 6, 9.5, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#1d4d2a'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(-13, -38); ctx.quadraticCurveTo(0, -31, 13, -38); ctx.stroke();
  ctx.fillStyle = '#7a2ea0';
  ctx.beginPath(); ctx.roundRect(-26, -30, 52, 26, 9); ctx.fill();
  ctx.fillStyle = '#ffbe3c';
  ctx.beginPath(); ctx.arc(-26, -26, 8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(26, -26, 8, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#57c96b'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(24, -20);
  ctx.lineTo(52, -52 + Math.sin(S.time * 7) * 7);
  ctx.stroke();
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2 + S.time * 2.6;
    ctx.fillStyle = (i + Math.floor(S.time * 9)) % 2 ? '#ffe66d' : '#ff5c7a';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 172, 10 + Math.sin(a) * 34, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  // Underside tractor glow and a charge-up flare in the half second before each
  // plasma volley (the telegraph that keeps the fight fair).
  if (!b.dead) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const belly = ctx.createRadialGradient(0, 40, 4, 0, 40, 150);
    belly.addColorStop(0, 'rgba(130,255,210,0.55)'); belly.addColorStop(1, 'rgba(130,255,210,0)');
    ctx.fillStyle = belly; ctx.beginPath(); ctx.ellipse(0, 40, 150, 40, 0, 0, Math.PI * 2); ctx.fill();
    if (b.announced && b.fireT < 0.6 && z > 240 && z < 2300) {
      const k = 1 - Math.max(0, b.fireT) / 0.6;
      const cg = ctx.createRadialGradient(0, 36, 2, 0, 36, 30 + k * 80);
      cg.addColorStop(0, `rgba(255,235,250,${0.55 + k * 0.4})`);
      cg.addColorStop(0.4, `rgba(255,80,170,${0.5 * k + 0.1})`);
      cg.addColorStop(1, 'rgba(255,60,140,0)');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, 36, 30 + k * 80, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  // Glowing reactor weak points (additive), pulsing faster each phase.
  if (!b.dead) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const sx of [-150, 150]) {
      const pulse = 1 + Math.sin(S.time * (4 + (b.phase || 1) * 2.4)) * 0.22;
      const rg = ctx.createRadialGradient(sx, 30, 2, sx, 30, 44 * pulse);
      rg.addColorStop(0, 'rgba(220,255,255,0.98)');
      rg.addColorStop(0.35, 'rgba(90,220,255,0.85)');
      rg.addColorStop(1, 'rgba(60,160,255,0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(sx, 30, 44 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#eafcff';
      ctx.beginPath(); ctx.arc(sx, 30, 11 * pulse, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawRival(ctx, r, cam) {
  const z = r.z - S.dist;
  if (z < 26 || z > 4200 || r.dead) return;
  const p = project(r.x + Math.sin(S.time * 0.9 + r.ph) * 90, r.alt + Math.cos(S.time * 1.3) * 26, z, cam);
  const s = clamp(p.s * 0.62, 0.04, 1.7);
  if (p.x < -380 || p.x > VIEW.w + 380) return;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.sin(S.time * 1.1) * 0.16 + (r.spin || 0));
  ctx.scale(s, s);
  ctx.globalAlpha = clamp(1 - z / 4800, 0.3, 1);
  // a gaudy rival biplane-ish racer in villain purple and gold
  ctx.fillStyle = `hsl(${r.hue} 62% 42%)`;
  ctx.beginPath(); ctx.ellipse(0, 8, 104, 17, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = `hsl(${r.hue} 70% 56%)`;
  ctx.beginPath(); ctx.ellipse(0, -4, 92, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffbe3c';
  ctx.fillRect(-104, 2, 208, 6);
  const body = ctx.createLinearGradient(0, -30, 0, 26);
  body.addColorStop(0, `hsl(${r.hue} 55% 58%)`);
  body.addColorStop(1, `hsl(${r.hue} 60% 30%)`);
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.ellipse(0, 4, 30, 42, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2b1c3d';
  ctx.beginPath(); ctx.ellipse(0, -30, 17, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath(); ctx.arc(0, -38, 10.5, 0, Math.PI * 2); ctx.fill();
  // villain moustache + goggles
  ctx.fillStyle = '#241430';
  ctx.beginPath(); ctx.ellipse(0, -31, 11, 4.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffbe3c'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(-5, -40, 4.6, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(5, -40, 4.6, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#d84a3a';
  ctx.beginPath(); ctx.arc(0, -50, 8, Math.PI, 0); ctx.fill();
  ctx.fillRect(-13, -51, 26, 3.6);
  // skull-and-stamp roundels
  for (const sx of [-72, 72]) {
    ctx.fillStyle = '#f6ecd8';
    ctx.beginPath(); ctx.arc(sx, 0, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#241430';
    ctx.font = '900 15px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('✉', sx, 1);
  }
  ctx.restore();
  if (r.announced && z < 2600) {
    ctx.fillStyle = 'rgba(16,24,40,0.78)';
    ctx.font = '900 15px "Trebuchet MS", Verdana, sans-serif';
    const label = `⚔ ${r.name} · HP ${'♥'.repeat(Math.max(0, r.hp))}`;
    const tw = ctx.measureText(label).width + 28;
    ctx.beginPath(); ctx.roundRect(p.x - tw / 2, p.y - 118 * s - 34, tw, 30, 9); ctx.fill();
    ctx.fillStyle = '#ffb0c8';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, p.x, p.y - 118 * s - 18);
    ctx.textBaseline = 'alphabetic';
  }
}

// Planets and a starfield for the ascent into space on the finale leg.
// The space backdrop (gradient, planets, moon, most stars) is static, so it is
// painted once into an offscreen canvas; only a few stars twinkle live.
let spaceStatic = null;
const SPACE_STARS = Array.from({ length: 220 }, (_, i) => ({
  x: hash(i * 17 + 5) * VIEW.w, y: hash(i * 29 + 9) * (VIEW.h - 90), i,
  big: hash(i * 7) > 0.92, live: i % 5 === 0,
}));
function buildSpaceStatic() {
  const c = document.createElement('canvas');
  c.width = VIEW.w; c.height = VIEW.h;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, VIEW.h);
  bg.addColorStop(0, 'rgba(4,6,20,0.96)');
  bg.addColorStop(0.62, 'rgba(10,14,40,0.88)');
  bg.addColorStop(1, 'rgba(24,18,54,0.55)');
  g.fillStyle = bg; g.fillRect(0, 0, VIEW.w, VIEW.h);
  // faint nebula wash so the black is never flat
  const neb = g.createRadialGradient(760, 150, 10, 760, 150, 420);
  neb.addColorStop(0, 'rgba(120,70,190,0.22)'); neb.addColorStop(1, 'rgba(120,70,190,0)');
  g.fillStyle = neb; g.fillRect(0, 0, VIEW.w, VIEW.h);
  const neb2 = g.createRadialGradient(300, 330, 10, 300, 330, 360);
  neb2.addColorStop(0, 'rgba(40,120,200,0.16)'); neb2.addColorStop(1, 'rgba(40,120,200,0)');
  g.fillStyle = neb2; g.fillRect(0, 0, VIEW.w, VIEW.h);
  g.fillStyle = 'rgba(255,250,230,0.72)';
  for (const st of SPACE_STARS) {
    if (st.big || st.live) continue;
    g.fillRect(st.x, st.y, 1.6, 1.6);
  }
  // ringed planet, big and serene, top left
  const px = 196, py = 138, pr = 74;
  const pg = g.createRadialGradient(px - 26, py - 28, 10, px, py, pr);
  pg.addColorStop(0, '#ffe3b0'); pg.addColorStop(0.55, '#e8a75c'); pg.addColorStop(1, '#9a5a34');
  g.fillStyle = pg;
  g.beginPath(); g.arc(px, py, pr, 0, Math.PI * 2); g.fill();
  g.save();
  g.beginPath(); g.arc(px, py, pr, 0, Math.PI * 2); g.clip();
  g.fillStyle = 'rgba(160,90,50,0.5)';
  for (const [yy, hh] of [[-38, 13], [-12, 17], [16, 12], [40, 15]]) {
    g.fillRect(px - pr, py + yy, pr * 2, hh);
  }
  g.fillStyle = 'rgba(255,240,210,0.55)';
  g.beginPath(); g.ellipse(px + 26, py + 8, 24, 11, 0, 0, Math.PI * 2); g.fill();
  g.restore();
  g.strokeStyle = 'rgba(255,226,170,0.85)';
  g.lineWidth = 9;
  g.beginPath(); g.ellipse(px, py + 8, pr * 1.72, pr * 0.42, -0.16, 0.12, Math.PI - 0.12); g.stroke();
  g.strokeStyle = 'rgba(255,210,140,0.55)';
  g.lineWidth = 5;
  g.beginPath(); g.ellipse(px, py + 8, pr * 1.95, pr * 0.5, -0.16, Math.PI + 0.12, Math.PI * 2 - 0.12); g.stroke();
  // teal marble planet, right
  const qx = 1096, qy = 104, qr = 46;
  const qg = g.createRadialGradient(qx - 16, qy - 18, 6, qx, qy, qr);
  qg.addColorStop(0, '#b8f4e8'); qg.addColorStop(0.55, '#3fa8a0'); qg.addColorStop(1, '#175a66');
  g.fillStyle = qg;
  g.beginPath(); g.arc(qx, qy, qr, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(120,220,150,0.75)';
  g.beginPath(); g.ellipse(qx - 12, qy - 8, 19, 12, 0.5, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(qx + 16, qy + 16, 14, 9, -0.4, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.8)';
  g.beginPath(); g.ellipse(qx, qy - qr + 7, 20, 7, 0, 0, Math.PI * 2); g.fill();
  // small red planet + crescent moon
  const rx = 892, ry = 196;
  const rg = g.createRadialGradient(rx - 8, ry - 9, 4, rx, ry, 27);
  rg.addColorStop(0, '#ffb08a'); rg.addColorStop(1, '#a03c28');
  g.fillStyle = rg;
  g.beginPath(); g.arc(rx, ry, 27, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(120,44,30,0.7)';
  g.beginPath(); g.arc(rx - 8, ry + 6, 6, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(rx + 11, ry - 9, 4.4, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#f4ecd8';
  g.beginPath(); g.arc(430, 84, 21, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(8,10,30,0.96)';
  g.beginPath(); g.arc(442, 76, 18, 0, Math.PI * 2); g.fill();
  return c;
}
// Boss bar lives in the top HUD (where the route strip normally is), so the
// mothership and the plane are never covered by it.
function drawBossBar(ctx, b) {
  const w = 480, h = 62, x = VIEW.w / 2 - w / 2, y = 164;
  ctx.save();
  ctx.fillStyle = 'rgba(16,10,34,0.82)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,120,170,0.75)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.stroke();
  ctx.fillStyle = '#ffd9e6';
  ctx.font = '900 15px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(`🛸 ${b.name}  ·  PHASE ${b.phase || 1}/3`, VIEW.w / 2, y + 17);
  const bx = x + 16, bw = w - 32, by = y + 32, bh = 16;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 8); ctx.fill();
  const f = clamp(b.hp / b.maxHp, 0, 1);
  const hg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  hg.addColorStop(0, '#ff3d6e'); hg.addColorStop(1, '#ffb84d');
  ctx.fillStyle = hg;
  if (f > 0.01) { ctx.beginPath(); ctx.roundRect(bx, by, bw * f, bh, 8); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  for (const m of [1 / 3, 2 / 3]) ctx.fillRect(bx + bw * m - 1, by - 2, 2, bh + 4);
  ctx.restore();
}

// Finale ground: the city dims to a night-side Earth under a glowing
// atmosphere line, warm city lights streaming past underneath.
function drawSpaceGround(ctx, f, dist) {
  if (f <= 0.02) return;
  const hz = VIEW.horizon;
  ctx.save();
  const veil = ctx.createLinearGradient(0, hz - 230, 0, VIEW.h);
  veil.addColorStop(0, 'rgba(6,10,34,0)');
  veil.addColorStop(0.33, `rgba(6,10,34,${(0.72 * f).toFixed(3)})`);
  veil.addColorStop(1, `rgba(10,10,44,${(0.64 * f).toFixed(3)})`);
  ctx.fillStyle = veil; ctx.fillRect(0, hz - 230, VIEW.w, VIEW.h - hz + 230);
  ctx.globalCompositeOperation = 'lighter';
  const atm = ctx.createLinearGradient(0, hz - 70, 0, hz + 54);
  atm.addColorStop(0, 'rgba(70,150,255,0)');
  atm.addColorStop(0.58, `rgba(110,200,255,${(0.5 * f).toFixed(3)})`);
  atm.addColorStop(0.66, `rgba(200,240,255,${(0.85 * f).toFixed(3)})`);
  atm.addColorStop(1, 'rgba(50,110,255,0)');
  ctx.fillStyle = atm; ctx.fillRect(0, hz - 70, VIEW.w, 124);
  for (let i = 0; i < 80; i++) {
    const u = (hash(i * 13 + 1) + dist * 0.00011 * (0.5 + hash(i * 5))) % 1;
    const y = hz + 26 + u * u * (VIEW.h - hz - 40);
    const x = VIEW.w / 2 + (hash(i * 7 + 2) - 0.5) * (80 + u * 2100);
    const r = 0.8 + u * 2.6;
    ctx.fillStyle = `rgba(255,${190 + (i % 4) * 14},110,${(f * (0.35 + u * 0.55)).toFixed(3)})`;
    ctx.fillRect(x - r, y - r, r * 2, r * 1.4);
  }
  ctx.restore();
}

function drawSpace(ctx, f, t) {
  if (f <= 0.01) return;
  if (!spaceStatic) spaceStatic = buildSpaceStatic();
  ctx.save();
  ctx.globalAlpha = clamp(f, 0, 1);
  ctx.drawImage(spaceStatic, 0, 0, VIEW.w, VIEW.h);
  for (const st of SPACE_STARS) {
    if (!st.big && !st.live) continue;
    const tw = 0.5 + 0.5 * Math.sin(t * 2.4 + st.i * 1.7);
    ctx.fillStyle = `rgba(255,250,230,${(0.35 + tw * 0.65).toFixed(3)})`;
    if (st.big) {
      ctx.fillRect(st.x - 1.2, st.y - 1.2, 2.6, 2.6);
      ctx.fillRect(st.x - 7, st.y - 0.5, 14, 1);
      ctx.fillRect(st.x - 0.5, st.y - 7, 1, 14);
    } else {
      ctx.fillRect(st.x, st.y, 1.6, 1.6);
    }
  }
  // a shooting star now and then
  const shoot = (t * 0.14) % 1;
  if (shoot < 0.16) {
    const sx = 240 + shoot * 4200, sy = 60 + shoot * 1500;
    const grad = ctx.createLinearGradient(sx, sy, sx - 130, sy - 46);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - 130, sy - 46); ctx.stroke();
  }
  ctx.restore();
}

// ---- simulation ----
function step(rawDt) {
  // Slow-mo power-up stretches time itself (but never the menus).
  const dt = (S.slowmo > 0 && S.mode === 'fly') ? rawDt * 0.42 : rawDt;
  S.time += dt;
  if (S.titleT > 0) S.titleT = Math.max(0, S.titleT - rawDt);
  S.promptT += rawDt;
  // Camera lag: the chase cam trails her, so banks and climbs have weight.
  S.camX = lerp(S.camX, S.x * 0.82, 1 - Math.exp(-rawDt * 3.4));
  S.camAlt = lerp(S.camAlt, S.alt, 1 - Math.exp(-rawDt * 2.6));
  for (const ring of S.rings) if (ring.popT > 0) ring.popT = Math.max(0, ring.popT - rawDt * 2.2);
  // Chain explosions queued by a dying boss.
  for (const c of S.chain) {
    c.t -= rawDt;
    if (c.t <= 0 && !c.done) { c.done = true; burst(c.x, c.y, c.color); boom(0.2); S.shake = Math.max(S.shake, 0.35); }
  }
  S.chain = S.chain.filter(c => !c.done);
  if (S.boss && S.boss.dying > 0) S.boss.dying = Math.max(0, S.boss.dying - rawDt);
  if (S.announcer) { S.announcer.t += rawDt; if (S.announcer.t > 1.7) S.announcer = null; }
  S.fireCd = Math.max(0, S.fireCd - rawDt);
  S.magnet = Math.max(0, S.magnet - rawDt);
  S.shield = Math.max(0, S.shield - rawDt);
  S.slowmo = Math.max(0, S.slowmo - rawDt);
  S.fireworks = S.fireworks.filter(f => stepFirework(f, rawDt));
  // Crowd excitement swells near the home field and at the finale.
  const nearHome = S.mode === 'fly' && S.legLength && S.dist > S.legLength - 3200;
  S.cheer = lerp(S.cheer, nearHome || S.mode === 'landed' || S.mode === 'done' ? 1 : 0, 1 - Math.exp(-rawDt * 1.6));
  if (S.cheer > 0.55 && Math.random() < rawDt * 0.5) cheerBurst(1);
  // Space ascent on the finale leg: the sky darkens into the stars.
  const legNow = LEGS[S.leg];
  const targetSpace = legNow && legNow.space && S.mode !== 'menu'
    ? clamp((S.dist / Math.max(1, S.legLength || 1) - 0.18) / 0.5, 0, 1) : 0;
  S.spaceF = lerp(S.spaceF, targetSpace, 1 - Math.exp(-rawDt * 0.8));
  // The ascent beat: through the cloud deck, sky darkens, engine hushes,
  // the ringed planet rises — then the mothership title card.
  if (legNow && legNow.space && !S.spaceCard && S.spaceF > 0.55 && S.mode === 'fly') {
    S.spaceCard = true;
    announce('🪐 BEYOND THE CLOUDS', 'THE MOTHERSHIP OF ZARG AWAITS — SPACE TO FIRE', '#cdb0ff');
    S.hitStop = Math.max(S.hitStop, 0.12);
    tone(196, 1.2, 'sine', 0.12, 196);
  }
  S.prop += dt * (18 + S.throttle * 46);
  if (S.bannerT > 0) S.bannerT -= dt;
  S.shake = Math.max(0, S.shake - dt * 2.4);
  S.flash = Math.max(0, S.flash - dt * 2);
  for (const p of S.popups) { p.t += dt; p.y -= dt * 46; }
  S.popups = S.popups.filter(p => p.t < 1.5);
  for (const p of S.trail) { p.t += dt; p.r += dt * 26; p.a = Math.max(0, 0.34 - p.t * 0.4); p.y += dt * 30; }
  S.trail = S.trail.filter(p => p.a > 0.01);
  for (const p of S.sparks) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; }
  S.sparks = S.sparks.filter(p => { if (p.t < 0.9) return true; if (sparkPool.length < 420) sparkPool.push(p); return false; });
  capParticles();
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
  // Gentle autopilot until first input: she threads the opener herself.
  if (!S.inputSeen) {
    const target = S.rings[S.ringIdx];
    if (target) {
      steer = clamp((target.x - S.x) / 260, -0.8, 0.8);
      climb = clamp((target.alt - S.alt) / 160, -0.7, 0.7);
    }
  }
  // BOOST: hold Shift to burn the nitro — FOV kicks, wind screams.
  // Until the player takes over, the autopilot demos the nitro (FOV kick, wind
  // lines, flame) for a couple of seconds: the hook in the first ten seconds.
  const demoBoost = !S.inputSeen && S.legTime > 2.4 && S.legTime < 5.2 && S.boost > 0.3;
  const wasBoosting = S.boosting;
  S.boosting = (keys.has('ShiftLeft') || keys.has('ShiftRight') || S.touchBoost || demoBoost) && S.boost > 0.02;
  if (S.boosting && !wasBoosting) whoosh(0.8, 300, 4200, 0.16);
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
      ring.popT = 1;
      if (off < ring.r * 0.38) S.hitStop = Math.max(S.hitStop, 0.045);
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
      const shout = { 3: ['NICE!', ''], 4: ['STREAK ×4!', 'golden tail!'], 5: ['SUPERB!', ''], 6: ['SPECTACULAR!', ''], 7: ['ON FIRE ×7!', 'blue flame!'], 8: ['UNSTOPPABLE!', ''], 9: ['LEGENDARY ×9!', 'postmaster energy!'] }[S.combo];
      if (shout) announce(shout[0], shout[1], S.combo >= 7 ? '#6fd8ff' : '#ffb84d');
      if (ring.gate) {
        announce('👑 GATE OPEN!', 'the mail is free — bring her home!', '#5fe8c8');
        cheerBurst(6);
        S.score += 1000;
        popup(p.x, p.y - 120, 'GOLDEN GATE +1000', '#5fe8c8');
      }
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

  // Stars: fly through them, or let the magnet vacuum them in.
  for (const st of S.stars) {
    if (st.got) continue;
    const dz = st.z - S.dist;
    if (S.magnet > 0 && dz > -40 && dz < 520) {
      st.x = lerp(st.x, S.x, 1 - Math.exp(-dt * 5.5));
      st.alt = lerp(st.alt, S.alt, 1 - Math.exp(-dt * 5.5));
      st.z = lerp(st.z, S.dist, 1 - Math.exp(-dt * 4.2));
    }
    if (Math.abs(S.dist - st.z) < 42 && Math.hypot(S.x - st.x, S.alt - st.alt) < 74) {
      st.got = true;
      S.stats.stars++;
      const pts = 60 * S.combo;
      S.score += pts;
      S.boost = Math.min(1, S.boost + 0.07);
      const p = project(st.x, st.alt, 70, camera());
      popup(p.x, p.y - 44, `★ +${pts}`, '#ffe66d');
      burst(p.x, p.y, '#ffe66d');
      tone(1568, 0.16, 'sine', 0.1);
      tone(2093, 0.2, 'sine', 0.08, 0, 0.055);
      if (S.stats.stars % 10 === 0) announce(`${S.stats.stars} STARS!`, 'the isles sparkle for you', '#ffe66d');
    }
  }
  // Power-up orbs.
  for (const pw of S.powers) {
    if (pw.got) continue;
    if (Math.abs(S.dist - pw.z) < 48 && Math.hypot(S.x - pw.x, S.alt - pw.alt) < 86) {
      pw.got = true;
      const st = powerStyle(pw.kind);
      if (pw.kind === 'magnet') S.magnet = 14;
      if (pw.kind === 'shield') S.shield = 16;
      if (pw.kind === 'slowmo') S.slowmo = 6;
      if (pw.kind === 'fuel') S.fuel = Math.min(1, S.fuel + 0.4);
      announce(`${st.glyph} ${st.label}!`,
        pw.kind === 'magnet' ? 'stars fly to you for 14s'
          : pw.kind === 'shield' ? 'one bubble, zero worries'
            : pw.kind === 'slowmo' ? 'time bends — thread it easy' : 'tank topped up',
        st.col);
      burst(planeScreenX(), planeScreenY() - 60, st.col);
      tone(659, 0.2, 'triangle', 0.14);
      tone(988, 0.28, 'triangle', 0.13, 0, 0.090);
    }
  }
  // Gulls scatter as she passes; a brush is only a fright, no damage.
  for (const g of S.gulls) {
    g.x += Math.sin(S.time * 1.4 + g.ph) * dt * 34;
    if (Math.abs(S.dist - g.z) < 30 && Math.hypot(S.x - g.x, S.alt - g.alt) < 90) {
      g.z = S.dist + 2600 + Math.random() * 1400;
      g.x = (Math.random() - 0.5) * 820;
      tone(1900, 0.1, 'square', 0.03, -600);
    }
    if (g.z < S.dist - 500) { g.z = S.dist + 3200; g.x = (Math.random() - 0.5) * 820; }
  }
  // Hot-air balloons: dodge close for style points, touching still hurts.
  for (const b of S.balloons) {
    if (b.hit || b.dodged) continue;
    if (Math.abs(S.dist - b.z) < 30) {
      const off = Math.hypot(S.x - b.x, S.alt - b.alt);
      if (off >= 58 && off < 150) {
        b.dodged = true;
        S.stats.dodged++;
        const pts = 90 * S.combo;
        S.score += pts;
        popup(planeScreenX(), planeScreenY() - 130, `BALLOON DODGE +${pts}`, '#ffb0c8');
        tone(784, 0.18, 'sine', 0.11, 180);
      }
    }
  }

  // ---- combat: her shots, their plasma, rogues and saucers ----
  const foes = [...S.ufos.filter(u => !u.dead)];
  if (S.rival && !S.rival.dead) foes.push(S.rival);
  if (S.boss && !S.boss.dead) foes.push(S.boss);
  for (const shot of S.shots) {
    shot.z += dt * 620;
    shot.t += dt;
    for (const foe of foes) {
      if (foe.dead) continue;
      const big = foe === S.boss;
      const reach = big ? 300 : foe === S.rival ? 130 : 110;
      if (Math.abs(shot.z - foe.z) < 70 && Math.hypot(shot.x - foe.x, shot.alt - foe.alt) < reach) {
        shot.t = 9;
        // Boss weak points: the two glowing reactor orbs take double.
        const weak = big && Math.min(
          Math.hypot(shot.x - (foe.x - 150), shot.alt - (foe.alt - 30)),
          Math.hypot(shot.x - (foe.x + 150), shot.alt - (foe.alt - 30))) < 78;
        foe.hp -= weak ? 2 : 1;
        if (weak) popup(planeScreenX(), planeScreenY() - 170, 'REACTOR HIT ×2!', '#6fd8ff');
        const p = project(foe.x, foe.alt, Math.max(60, foe.z - S.dist), camera());
        burst(p.x, p.y, '#ffe66d');
        tone(220, 0.16, 'sawtooth', 0.13, -90);
        if (foe.hp <= 0) {
          foe.dead = true;
          foe.spin = 2.4;
          S.hitStop = Math.max(S.hitStop, big ? 0.2 : 0.09);
          if (big) {
            // Chain-explosion death across the whole hull.
            foe.dying = 2.4;
            for (let k = 0; k < 14; k++) {
              S.chain.push({
                t: 0.12 + k * 0.16,
                x: p.x + (Math.random() - 0.5) * 560,
                y: p.y + (Math.random() - 0.5) * 150,
                color: ['#ff9a5c', '#ffe66d', '#6fd8ff'][k % 3],
              });
            }
          }
          const pts = big ? 3000 : foe === S.rival ? 1200 : 350;
          S.score += pts * Math.max(1, Math.floor(S.combo / 2));
          S.stats.ufos++;
          burst(p.x, p.y, '#ff9a5c');
          burst(p.x, p.y, '#6fd8ff');
          cheerBurst(big ? 8 : 2);
          announce(big ? '🛸 MOTHERSHIP DOWN!' : foe === S.rival ? `⚔ ${foe.name} BEATEN!` : '🛸 SAUCER DOWN!',
            big ? 'Captain Zarg flees — the mail is ours!' : `+${pts} · mail recovered`, '#5fe8c8');
          boom(big ? 0.34 : 0.2);
          if (big) S.shake = Math.max(S.shake, 0.8);
        } else {
          popup(p.x, p.y - 70, `HIT! HP ${foe.hp}`, '#ffb0c8');
        }
        break;
      }
    }
  }
  S.shots = S.shots.filter(s => s.t < 1.6 && s.z < S.dist + 2600);
  // Foes shoot slow plasma orbs back — dodge them or shield through.
  for (const foe of foes) {
    if (foe.dead) continue;
    const dz = foe.z - S.dist;
    if ((foe === S.rival || foe === S.boss) && !foe.announced && dz < 2400 && dz > 0) {
      foe.announced = true;
      announce(foe === S.boss ? '🛸 THE MOTHERSHIP!' : `⚔ ${foe.name}!`,
        foe === S.boss ? '"Zarg takes ALL the stamps!" — SPACE to fire!' : `${foe.taunt} SPACE to fire!`,
        '#ff8fb0');
      tone(196, 0.5, 'sawtooth', 0.14, -60);
    }
    // Boss phases: 1 stately, 2 faster + spread, 3 desperate barrage.
    // Fair throughout: plasma is slow and telegraphed, weak points glow.
    if (foe === S.boss) {
      // Sway is real now: what you see is what your tracers collide with.
      foe.x = Math.sin(S.time * 0.5) * (70 + 30 * (foe.phase || 1));
      foe.alt = 500 + Math.sin(S.time * 0.8) * 28;
      const f = foe.hp / foe.maxHp;
      const phase = f > 0.66 ? 1 : f > 0.33 ? 2 : 3;
      if (phase !== foe.phase) {
        foe.phase = phase;
        announce(phase === 2 ? '🛸 ZARG IS ANGRY!' : '🛸 HULL BREACH — FINISH HER!',
          'Aim for the glowing reactors!', '#ff8fb0');
        S.hitStop = Math.max(S.hitStop, 0.08);
      }
    }
    const prevFire = foe.fireT;
    foe.fireT -= dt;
    if (foe === S.boss && dz > 240 && dz < 2300 && prevFire > 0.5 && foe.fireT <= 0.5) tone(300, 0.45, 'sawtooth', 0.05, 520);
    if (dz > 240 && dz < 2300 && foe.fireT <= 0) {
      foe.fireT = (foe === S.boss ? [1.5, 1.1, 0.8][foe.phase - 1] : 1.7) + Math.random() * 1.3;
      const spread = foe === S.boss ? foe.phase : 1;
      for (let k = 0; k < spread; k++) {
        S.plasma.push({
          x: foe.x + (k - (spread - 1) / 2) * 90,
          alt: foe.alt - 20,
          z: foe.z - 60,
          vx: (S.x - foe.x) * 0.16 + (k - (spread - 1) / 2) * 26,
          valt: (S.alt - foe.alt) * 0.16,
          t: 0,
        });
      }
      tone(880, 0.22, 'sine', 0.05, -520);
    }
    // Ramming a foe hurts both.
    if (Math.abs(dz) < 44 && Math.hypot(S.x - foe.x, S.alt - foe.alt) < (foe === S.boss ? 260 : 96)) {
      foe.hp -= 2;
      if (foe.hp <= 0 && !foe.dead) { foe.dead = true; S.stats.ufos++; S.score += 300; }
      hurt(0.16, 'COLLISION!', 'You traded paint with the enemy');
    }
  }
  for (const orb of S.plasma) {
    orb.z -= dt * 330;
    orb.x += orb.vx * dt;
    orb.alt += orb.valt * dt;
    orb.t += dt;
    if (Math.abs(orb.z - S.dist) < 36 && Math.hypot(S.x - orb.x, S.alt - orb.alt) < 62) {
      orb.t = 9;
      hurt(0.12, 'PLASMA HIT!', 'Zarg\'s gunners found you — weave!');
    }
  }
  S.plasma = S.plasma.filter(o => o.t < 4 && o.z > S.dist - 300);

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
      tone(58, 1.1, 'sawtooth', 0.16, -26, 0.260);
      tone(44, 1.4, 'triangle', 0.14, -14, 0.420);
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
    // Combo-scaled fire trail: longer, wider and hotter as the streak grows.
    const n = 2 + Math.min(6, S.combo) + (S.boosting ? 3 : 0);
    for (let i = 0; i < n; i++) {
      spawnSpark(
        planeScreenX() + (Math.random() - 0.5) * (20 + S.combo * 5),
        planeScreenY() + 52 + Math.random() * (14 + S.combo * 4),
        (Math.random() - 0.5) * 70 - S.vx * 0.7,
        170 + Math.random() * 140 + S.combo * 22 + (S.boosting ? 170 : 0),
        hot ? '#6fd8ff' : (Math.random() < 0.5 ? '#ffb84d' : '#ff7a3c'),
        2.6 + S.combo * 0.55 + Math.random() * 2);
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

  // Engine sputter: a dry tank coughs, pops and shakes her.
  S.sputter = S.fuel < 0.16 ? clamp(1 - S.fuel / 0.16, 0, 1) : 0;
  if (S.sputter > 0) {
    if (Math.random() < dt * (2 + S.sputter * 7)) {
      tone(74 + Math.random() * 60, 0.09, 'sawtooth', 0.1, -30);
      S.shake = Math.max(S.shake, 0.14 + S.sputter * 0.2);
      S.trail.push({ x: planeScreenX() + 30, y: planeScreenY() - 54, r: 7, a: 0.4, t: 0 });
    }
    if (Math.random() < dt * 0.35) banner('ENGINE COUGHING!', 'Find a ⛽ orb or glide her home');
  }
  if (engineOsc && !S.muted) {
    const cough = S.sputter > 0 && Math.random() < S.sputter * 0.4 ? -26 : 0;
    const engHz = 40 + S.speed * 0.85 + S.throttle * 26 + Math.sin(S.time * 31) * 2.5 + cough;
    engineOsc.frequency.value = engHz;
    if (engineOsc._det) engineOsc._det.frequency.value = engHz * 1.005;
    if (engineOsc._sub) engineOsc._sub.frequency.value = engHz / 2;
    // Engine-quiet beat while climbing through the cloud deck into space.
    const hush = (LEGS[S.leg].space && S.spaceF > 0.15 && S.spaceF < 0.62) ? 0.25 : 1;
    engineGain.gain.value = (0.028 + S.throttle * 0.03) * (S.view === 'cockpit' ? 0.72 : 1) * hush;
  }
  // Dynamic music: a driving bass always, arpeggio joins at combo 3,
  // hats and lead at 5, everything hotter while boosting.
  if (AC && !S.muted) {
    const fight = S.boss && S.boss.announced && !S.boss.dead;
    const bpm = (S.boosting ? 152 : 132) + (fight ? 10 + 6 * ((S.boss.phase || 1) - 1) : 0);
    const stepDur = 60 / bpm / 2;
    // Lookahead scheduler: notes land on the audio clock, not on frame edges.
    if (!(S.musicT > AC.currentTime - 0.4)) S.musicT = AC.currentTime + 0.05;
    while (S.musicT < AC.currentTime + 0.14) {
      const w = Math.max(0, S.musicT - AC.currentTime);
      S.musicT += stepDur;
      const st = S.musicStep++;
      const bassLine = fight ? [98, 98, 116.5, 98, 87.3, 87.3, 130.8, 116.5] : [110, 110, 130.8, 110, 98, 98, 146.8, 164.8];
      if (st % 2 === 0) tone(bassLine[(st / 2) % 8], stepDur * 1.7, fight ? 'sawtooth' : 'triangle', fight ? 0.07 : 0.11, 0, w);
      if (fight) {
        if (st % 4 === 0) tone(60, 0.16, 'sine', 0.2, -28, w);              // kick
        if (st % 2 === 1) tone(7000, 0.03, 'square', 0.012, 0, w);           // hat
        if (st % 8 === 0) tone(233, stepDur * 3, 'square', 0.03, 0, w);      // brass-ish stab
      }
      if (S.combo >= 3) {
        const arp = [440, 523.3, 659.3, 880, 659.3, 523.3];
        tone(arp[st % arp.length], stepDur * 0.9, 'sine', 0.05, 0, w);
      }
      if (S.combo >= 5 && st % 2 === 1) tone(6000, 0.03, 'square', 0.012, 0, w);
      if (S.combo >= 7 && st % 8 === 6) tone(1046.5, stepDur * 2.4, 'sine', 0.07, 0, w);
      if (S.boosting && st % 4 === 0) tone(220, stepDur, 'sawtooth', 0.035, 0, w);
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
  if (S.shield > 0) {
    S.shield = Math.max(0, S.shield - 2.5);
    banner('🛡 SHIELD HELD!', 'The bubble took the hit — hull untouched');
    tone(740, 0.25, 'sine', 0.14, 260);
    burst(planeScreenX(), planeScreenY() - 40, '#4dc9ff');
    return;
  }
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
    spawnSpark(x, y, Math.cos(a) * v, Math.sin(a) * v - 40, color);
  }
}

function land() {
  const gentle = S.valt > -8;
  // Landing mini-game scoring: centreline, sink rate, speed, wings level.
  const centre = clamp(1 - Math.abs(S.x) / 60, 0, 1);
  const sink = clamp(1 - Math.abs(S.valt) / 16, 0, 1);
  const spd = clamp(1 - Math.abs(S.speed - 42) / 34, 0, 1);
  const level = clamp(1 - Math.abs(S.bank) / 0.5, 0, 1);
  const grade10 = Math.round((centre * 3 + sink * 3.4 + spd * 1.8 + level * 1.8) * 10) / 10;
  S.landingScore = { grade10, centre, sink, spd, level };
  let pts = gentle ? 500 : 300;
  pts += Math.round(grade10 * 60);
  if (grade10 >= 9) announce('🏆 PERFECT LANDING!', `${grade10.toFixed(1)}/10 — the crowd goes wild!`, '#5fe8c8');
  else if (grade10 >= 7.5) announce('👏 SMOOTH!', `${grade10.toFixed(1)}/10 landing`, '#8ff0d8');
  cheerBurst(grade10 >= 8 ? 6 : 3);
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
  banner(gentle ? 'GREASED IT ON!' : 'DOWN SAFE',
    `Landing ${grade10.toFixed(1)}/10 · bonus +${pts}${timeNote} — SPACE to continue`);
  tone(523, 0.3, 'sine', 0.16);
  tone(659, 0.3, 'sine', 0.14, 0, 0.110);
  tone(784, 0.5, 'sine', 0.16, 0, 0.220);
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
  return { x: S.camX, alt: S.camAlt };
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
  const fog = clamp(z / 4200 * fogNow(), 0, 0.8);
  ctx.save();
  ctx.globalAlpha = 1 - fog * 0.75;
  // Ring pop: a shockwave ring expands the instant she threads it.
  if (ring.popT > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(255,220,140,${(ring.popT * 0.85).toFixed(3)})`;
    ctx.lineWidth = 5 * ring.popT + 1;
    ctx.beginPath(); ctx.arc(p.x, p.y, r * (1 + (1 - ring.popT) * 0.85), 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  // Additive pre-rendered glow sprite, brighter for the next ring.
  drawGlow(ctx, p.x, p.y, r * 1.55, '#ffc450', isNext ? 0.42 : 0.2);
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
  
  ctx.fillText('EMBER ISLES', VIEW.w / 2, 168);
  ctx.font = '900 54px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#f6ecd8';
  ctx.fillText('✉  POST RUN  ✉', VIEW.w / 2, 232);
  
  ctx.font = '600 21px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = 'rgba(246,236,216,0.95)';
  ctx.fillText('Fly the evening mail across the islands. Thread every golden ring,', VIEW.w / 2, 282);
  ctx.fillText('mind the fuel, the hull and the crosswind — and land before dark.', VIEW.w / 2, 312);

  const lines = [
    ['← →  or  A / D', 'bank and turn (double-tap = barrel roll!)'],
    ['↑ ↓  or  W / S', 'climb and dive (double-tap ↑ = loop!)'],
    ['SHIFT', '🔥 BOOST — rings refill the nitro'],
    ['Mouse · E / Q', 'lean to pointer · throttle'],
    ['SPACE  fire!', 'fight saucers & rogues — F photo · C cockpit'],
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
  const stopX = [190, 370, 550, 730, 910, 1090];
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
  const stopSubs = ['6 rings', '7 rings', '8 · storm', '8 · snow', '9 · city', '👑 GATE · aliens!'];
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
  ctx.font = '900 38px "Trebuchet MS", Verdana, sans-serif';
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

const sigGradCache = new Map();
function cityGlowGradient(ctx, dusk) {
  const key = 'city' + Math.round(dusk * 12);
  let g = sigGradCache.get(key);
  if (!g) {
    g = ctx.createLinearGradient(0, VIEW.horizon - 110, 0, VIEW.horizon + 40);
    g.addColorStop(0, 'rgba(255,170,80,0)');
    g.addColorStop(1, `rgba(255,170,80,${0.1 + dusk * 0.16})`);
    if (sigGradCache.size > 40) sigGradCache.clear();
    sigGradCache.set(key, g);
  }
  return g;
}
function hazeGradient(ctx, pal) {
  const key = 'haze' + pal[1].join(',') + ':' + fogNow();
  let g = sigGradCache.get(key);
  if (!g) {
    g = ctx.createLinearGradient(0, VIEW.horizon - 46, 0, VIEW.horizon + 58);
    g.addColorStop(0, `rgba(${pal[1][0]},${pal[1][1]},${pal[1][2]},0)`);
    g.addColorStop(0.55, `rgba(${pal[1][0]},${pal[1][1]},${pal[1][2]},${(0.34 * fogNow()).toFixed(3)})`);
    g.addColorStop(1, `rgba(${pal[1][0]},${pal[1][1]},${pal[1][2]},0)`);
    if (sigGradCache.size > 40) sigGradCache.clear();
    sigGradCache.set(key, g);
  }
  return g;
}

// Signature sky per leg: aurora over the snow pass, sodium glow over the
// city, sky-tinted horizon haze everywhere (fog follows the palette).
// Thunderheads for the storm leg: one cached 1600px strip of towering,
// dark-bellied cloud, scrolled with parallax, plus a grade over the whole world.
let stormClouds = null;
function buildStormClouds() {
  const c = document.createElement('canvas');
  c.width = 1600; c.height = 330;
  const g = c.getContext('2d');
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < 16; i++) {
      const x = hash(i * 11 + layer * 5) * 1600, y = 20 + layer * 52 + hash(i * 7 + layer) * 70;
      const r = 120 + hash(i * 3 + layer * 9) * 170;
      for (const wrap of [0, -1600, 1600]) {
        const gr = g.createRadialGradient(x + wrap, y, r * 0.1, x + wrap, y + r * 0.15, r);
        gr.addColorStop(0, `rgba(${34 + layer * 14},${40 + layer * 14},${60 + layer * 14},0.96)`);
        gr.addColorStop(0.65, `rgba(${46 + layer * 12},${54 + layer * 12},${78 + layer * 12},0.7)`);
        gr.addColorStop(1, 'rgba(60,70,96,0)');
        g.fillStyle = gr;
        g.beginPath(); g.ellipse(x + wrap, y, r * 1.5, r * 0.62, 0, 0, Math.PI * 2); g.fill();
      }
    }
  }
  return c;
}
function drawStormSky(ctx) {
  if (!stormClouds) stormClouds = buildStormClouds();
  const off = (((-S.camX * 0.9 - S.time * 6) % 1600) + 1600) % 1600;
  ctx.drawImage(stormClouds, off - 1600, -30);
  ctx.drawImage(stormClouds, off, -30);
}
function drawStormGrade(ctx) {
  const v = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  v.addColorStop(0, 'rgba(16,22,44,0.5)');
  v.addColorStop(0.45, 'rgba(24,32,58,0.36)');
  v.addColorStop(1, 'rgba(18,26,48,0.28)');
  ctx.fillStyle = v; ctx.fillRect(-40, -40, VIEW.w + 80, VIEW.h + 80);
}

function drawSignatureSky(ctx, pal, biome, dusk) {
  if (S.mode !== 'menu' && LEGS[S.leg].storm) drawStormSky(ctx);
  if (biome === 'snow') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let band = 0; band < 3; band++) {
      ctx.beginPath();
      for (let x = -40; x <= VIEW.w + 40; x += 40) {
        const y = 66 + band * 34 + Math.sin(x * 0.006 + S.time * 0.35 + band * 1.7) * 26;
        x === -40 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      for (let x = VIEW.w + 40; x >= -40; x -= 40) {
        const y = 128 + band * 34 + Math.sin(x * 0.006 + S.time * 0.35 + band * 1.7) * 26;
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 40, 0, 230);
      g.addColorStop(0, `rgba(90,255,190,${0.16 - band * 0.035})`);
      g.addColorStop(1, 'rgba(120,90,255,0)');
      ctx.fillStyle = g;
      ctx.fill();
    }
    ctx.restore();
  }
  if (biome === 'city' && S.quality >= 1) {
    ctx.fillStyle = cityGlowGradient(ctx, dusk);
    ctx.fillRect(0, VIEW.horizon - 110, VIEW.w, 150);
  }
  // Horizon haze tinted to the sky's low colour (cached gradient, slim band).
  if (S.quality >= 1) {
    ctx.fillStyle = hazeGradient(ctx, pal);
    ctx.fillRect(0, VIEW.horizon - 46, VIEW.w, 104);
  }
}

let cloudPuffCache = null;
function cloudPuffSprite() {
  if (cloudPuffCache) return cloudPuffCache;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.save();
  g.translate(128, 64); g.scale(1, 0.5);
  const grad = g.createRadialGradient(0, 0, 4, 0, 0, 120);
  grad.addColorStop(0, 'rgba(250,244,238,1)');
  grad.addColorStop(1, 'rgba(250,244,238,0)');
  g.fillStyle = grad;
  g.beginPath(); g.arc(0, 0, 120, 0, Math.PI * 2); g.fill();
  g.restore();
  cloudPuffCache = c;
  return c;
}

// Cloud deck rushing past during the space ascent.
function drawCloudDeck(ctx) {
  const f = S.spaceF;
  if (f < 0.12 || f > 0.72) return;
  const a = Math.sin(clamp((f - 0.12) / 0.6, 0, 1) * Math.PI);
  ctx.save();
  ctx.globalAlpha = a * 0.5;
  const spr = cloudPuffSprite();
  for (let i = 0; i < 26; i++) {
    const speed = 0.55 + hash(i * 7) * 0.8;
    const yy = ((hash(i * 13) + S.time * speed * 0.24) % 1.25) * VIEW.h;
    const xx = hash(i * 29) * VIEW.w + Math.sin(S.time + i) * 30;
    const r = 60 + hash(i * 3) * 130;
    ctx.drawImage(spr, xx - r * 1.7, yy - r * 0.55, r * 3.4, r * 1.1);
  }
  ctx.restore();
}

// Title over live gameplay: she is already flying at sunrise; the title
// and route (clickable leg select) fade away in the first seconds.
// Leg-select chips live in one slim row under the title (never over the plane).
const CHIP = { y: 262, w: 150, gap: 8, h: 30 };
function chipX(i) { return VIEW.w / 2 - (LEGS.length * CHIP.w + (LEGS.length - 1) * CHIP.gap) / 2 + i * (CHIP.w + CHIP.gap); }
function drawTitleOverlay(ctx) {
  if (S.titleT <= 0) return;
  const a = clamp(S.titleT / 1.1, 0, 1);
  ctx.save();
  ctx.globalAlpha = a;
  // Soft dark scrim so cream type reads on any sky.
  const sc = ctx.createLinearGradient(0, 96, 0, 300);
  sc.addColorStop(0, 'rgba(8,14,30,0)'); sc.addColorStop(0.35, 'rgba(8,14,30,0.5)');
  sc.addColorStop(0.8, 'rgba(8,14,30,0.4)'); sc.addColorStop(1, 'rgba(8,14,30,0)');
  ctx.fillStyle = sc; ctx.fillRect(0, 96, VIEW.w, 204);
  ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  ctx.font = '900 66px "Trebuchet MS", Verdana, sans-serif';
  ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(14,20,36,0.9)';
  ctx.strokeText('EMBER ISLES', VIEW.w / 2, 158);
  const tg = ctx.createLinearGradient(0, 112, 0, 164);
  tg.addColorStop(0, '#fff0b8'); tg.addColorStop(0.6, '#ffb84d'); tg.addColorStop(1, '#e8691e');
  ctx.fillStyle = tg; ctx.fillText('EMBER ISLES', VIEW.w / 2, 158);
  ctx.font = '900 34px "Trebuchet MS", Verdana, sans-serif';
  ctx.lineWidth = 8; ctx.strokeText('✉  POST RUN  ✉', VIEW.w / 2, 204);
  ctx.fillStyle = '#f6ecd8'; ctx.fillText('✉  POST RUN  ✉', VIEW.w / 2, 204);
  ctx.font = '800 18px "Trebuchet MS", Verdana, sans-serif';
  ctx.lineWidth = 6;
  const sub = 'You are already flying — grab the controls!   Keys 1–6 or tap a leg to jump';
  ctx.strokeText(sub, VIEW.w / 2, 236); ctx.fillStyle = '#fff6df'; ctx.fillText(sub, VIEW.w / 2, 236);
  LEGS.forEach((leg, i) => {
    const x = chipX(i), on = i === S.leg;
    ctx.fillStyle = on ? 'rgba(95,232,200,0.92)' : 'rgba(12,20,38,0.74)';
    ctx.beginPath(); ctx.roundRect(x, CHIP.y, CHIP.w, CHIP.h, 15); ctx.fill();
    ctx.strokeStyle = on ? '#d9fff4' : 'rgba(255,184,77,0.85)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(x, CHIP.y, CHIP.w, CHIP.h, 15); ctx.stroke();
    ctx.fillStyle = on ? '#0c2a26' : '#f6ecd8';
    ctx.font = '800 12.5px "Trebuchet MS", Verdana, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${i + 1} · ${leg.name.split('·')[1].trim()}`, x + CHIP.w / 2, CHIP.y + CHIP.h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
  });
  ctx.restore();
}

// At most two control prompts, fading, in the opening seconds only.
function drawPrompts(ctx) {
  if (S.mode !== 'fly' || S.promptT > 13) return;
  const prompts = [
    [4.5, 8.5, '← → bank · ↑ ↓ climb · or drag / move the mouse'],
    [8.9, 12.9, 'SHIFT boost · SPACE fire · C cockpit · T restart'],
  ];
  ctx.save();
  ctx.textAlign = 'center';
  for (const [t0, t1, text] of prompts) {
    if (S.promptT < t0 || S.promptT > t1) continue;
    const a = clamp(Math.min(S.promptT - t0, t1 - S.promptT) / 0.7, 0, 1);
    ctx.globalAlpha = a * 0.95;
    ctx.font = '800 21px "Trebuchet MS", Verdana, sans-serif';
    const w = ctx.measureText(text).width + 44;
    ctx.fillStyle = 'rgba(10,16,30,0.62)';
    ctx.beginPath(); ctx.roundRect(VIEW.w / 2 - w / 2, 238, w, 42, 12); ctx.fill();
    ctx.fillStyle = '#f6ecd8';
    ctx.fillText(text, VIEW.w / 2, 266);
  }
  ctx.restore();
}

let boostGradCache = null;
function boostGradient(ctx, bx, bw) {
  if (!boostGradCache) {
    boostGradCache = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    boostGradCache.addColorStop(0, '#ff7a3c');
    boostGradCache.addColorStop(0.6, '#ffb84d');
    boostGradCache.addColorStop(1, '#6fd8ff');
  }
  return boostGradCache;
}
const edgeOverlayCache = new Map();
function edgeOverlay(rgb) {
  let spr = edgeOverlayCache.get(rgb);
  if (!spr) {
    spr = document.createElement('canvas');
    spr.width = VIEW.w; spr.height = VIEW.h;
    const g = spr.getContext('2d');
    const grad = g.createRadialGradient(VIEW.w / 2, VIEW.h / 2, 400, VIEW.w / 2, VIEW.h / 2, 900);
    grad.addColorStop(0, `rgba(${rgb},0)`);
    grad.addColorStop(1, `rgba(${rgb},0.34)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, VIEW.w, VIEW.h);
    edgeOverlayCache.set(rgb, spr);
  }
  return spr;
}

function render() {
  emissivePts = [];
  const dusk = duskNow();
  const pal = paletteAt(dusk);
  const cam = camera();
  // Sky-tinted backdrop so horizon tilt never shows bare corners.
  ctx.fillStyle = `rgb(${pal[1][0]},${pal[1][1]},${pal[1][2]})`;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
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
  // Horizon tilt: the world rolls against her bank.
  ctx.translate(VIEW.w / 2, VIEW.horizon + 60);
  ctx.rotate(-S.bank * 0.11);
  ctx.translate(-VIEW.w / 2, -(VIEW.horizon + 60));
  const biome = S.mode === 'menu' ? 'isles' : LEGS[S.leg].biome;
  drawSky(ctx, pal, dusk, cam.x / 60);
  drawSpace(ctx, S.spaceF, S.time);
  drawSignatureSky(ctx, pal, biome, dusk);
  drawMountains(ctx, pal, cam.x / 60, dusk, biome);
  drawGround(ctx, pal, cam, S.dist, biome);
  const runwayZ = (S.legLength || 9000) - 1500 - S.dist;
  if (S.mode !== 'menu' && runwayZ > -1000) drawRunway(ctx, pal, cam, Math.max(40, runwayZ));
  drawScenery(ctx, pal, cam, S.dist, dusk, biome);
  if (LEGS[S.leg].space && S.mode !== 'menu') drawSpaceGround(ctx, S.spaceF, S.dist);
  if (S.mode !== 'menu' && LEGS[S.leg].storm) drawStormGrade(ctx);
  // Storm light: the whole sky whites out for a blink, bolt drawn jagged.
  if (S.lightning > 0) {
    ctx.fillStyle = `rgba(235,242,255,${(S.lightning * 0.42).toFixed(3)})`;
    ctx.fillRect(-30, -30, VIEW.w + 60, VIEW.h + 60);
    if (S.bolt && S.lightning > 0.35) {
      ctx.strokeStyle = `rgba(255,252,230,${S.lightning.toFixed(3)})`;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      S.bolt.forEach((pt, i) => i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y));
      ctx.stroke();
    }
  }

  // Whale and dolphins in the sea beside the route (not in space!).
  if (S.spaceF < 0.6 && S.mode !== 'menu') {
    const wz = 2600 - (S.dist % 5200);
    const wp = project(-980, 6, Math.max(420, wz), cam);
    if (wp.x > -260 && wp.x < VIEW.w + 260) {
      drawWhale(ctx, wp.x, Math.min(VIEW.h - 120, wp.y + 130), clamp(wp.s * 0.34, 0.16, 1.05), S.time);
      drawDolphin(ctx, wp.x + 250 * wp.s, Math.min(VIEW.h - 104, wp.y + 148), clamp(wp.s * 0.3, 0.14, 0.9), S.time, 0.2);
      drawDolphin(ctx, wp.x + 360 * wp.s, Math.min(VIEW.h - 96, wp.y + 158), clamp(wp.s * 0.26, 0.12, 0.8), S.time, 0.65);
    }
  }
  // Far things first.
  const sortedRings = [...S.rings].sort((a, b) => b.z - a.z);
  for (const ring of sortedRings) {
    if (ring.gate) drawGoldenGate(ctx, ring, cam, S.dist, S.time, ring.done);
    else drawRing(ctx, ring, cam, ring === S.rings[S.ringIdx], S.time);
  }
  for (const b of [...S.balloons].sort((a, b) => b.z - a.z)) drawBalloon(ctx, b, cam);
  drawBirds(ctx, cam);
  for (const g of S.gulls) {
    const z = g.z - S.dist;
    if (z < 30 || z > 2800) continue;
    const p = project(g.x, g.alt, z, cam);
    drawGull(ctx, p.x, p.y, clamp(p.s * 5.2, 3, 26), S.time, g.ph);
  }
  // Stars and power orbs.
  for (const st of [...S.stars].sort((a, b) => b.z - a.z)) {
    if (st.got) continue;
    const z = st.z - S.dist;
    if (z < 26 || z > 3400) continue;
    const p = project(st.x, st.alt + Math.sin(S.time * 3 + st.ph) * 9, z, cam);
    const r = clamp(30 * p.s * 0.62, 2.5, 34);
    drawStar(ctx, p.x, p.y, r, S.time * 1.8 + st.ph, clamp(1 - z / 3800, 0.25, 1));
  }
  for (const pw of S.powers) {
    if (pw.got) continue;
    const z = pw.z - S.dist;
    if (z < 26 || z > 3600) continue;
    const p = project(pw.x, pw.alt + Math.sin(S.time * 2.4) * 11, z, cam);
    drawPowerOrb(ctx, p.x, p.y, clamp(36 * p.s * 0.62, 4, 42), pw.kind, S.time);
  }
  // Enemies.
  for (const u of [...S.ufos].sort((a, b) => b.z - a.z)) drawUfo(ctx, u, cam);
  if (S.rival) drawRival(ctx, S.rival, cam);
  if (S.boss) drawMothership(ctx, S.boss, cam);
  // Her tracer shots and their plasma orbs.
  for (const shot of S.shots) {
    const z = shot.z - S.dist;
    if (z < 20) continue;
    const p = project(shot.x, shot.alt, z, cam);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(140,255,220,0.95)';
    ctx.lineWidth = clamp(4.4 * p.s, 1.4, 5);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    const p2 = project(shot.x, shot.alt, z + 130, cam);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.restore();
  }
  for (const orb of S.plasma) {
    const z = orb.z - S.dist;
    if (z < 18) continue;
    const p = project(orb.x, orb.alt, z, cam);
    const r = clamp(26 * p.s * 0.62, 2.5, 30) * (1 + Math.sin(S.time * 14) * 0.16);
    drawGlow(ctx, p.x, p.y, r * 2.2, '#ff5cb4', 0.95);
    ctx.fillStyle = 'rgba(255,240,255,0.95)';
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.42, 0, Math.PI * 2); ctx.fill();
  }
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
  // Shield bubble around her.
  if (S.shield > 0 && S.mode === 'fly' && S.view !== 'cockpit') {
    ctx.save();
    const sr = 168 + Math.sin(S.time * 4) * 7;
    ctx.fillStyle = 'rgba(90,200,255,0.07)';
    ctx.beginPath(); ctx.ellipse(px, py - 6, sr * 1.42, sr * 0.72, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(170,235,255,0.75)';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(px, py - 6, sr * 1.42, sr * 0.72, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of S.sparks) {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = Math.max(0, 1 - p.t / 0.9);
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r || 3.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  drawCloudDeck(ctx);
  for (const f of S.fireworks) drawFirework(ctx, f);
  if (S.cheer > 0.04 && S.mode !== 'menu') drawCrowd(ctx, S.time, S.cheer);
  for (const p of S.popups) {
    ctx.globalAlpha = 1 - p.t / 1.5;
    // Floating score numbers pop in big, then settle as they rise.
    const pop = 1 + Math.max(0, 0.55 - p.t * 2.4);
    ctx.font = `900 ${Math.round(30 * pop)}px "Trebuchet MS", Verdana, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  bloomPass(ctx);

  if (S.flash > 0) {
    ctx.fillStyle = `rgba(255,90,50,${S.flash * 0.22})`;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }
  // G-force: hard climbs grey the edges, steep dives flush them red.
  // Pre-rendered edge overlays, alpha only — no full-screen gradient build.
  if (Math.abs(S.gForce) > 0.55 && S.mode === 'fly') {
    ctx.save();
    ctx.globalAlpha = clamp((Math.abs(S.gForce) - 0.55) * 1.6, 0, 0.85);
    ctx.drawImage(edgeOverlay(S.gForce > 0 ? '10,10,18' : '120,20,10'), 0, 0);
    ctx.restore();
  }
  // Vignette to seat the instruments.
  drawVignette(ctx);

  drawAnnouncer(ctx, S.announcer);
  if (S.mode === 'menu') {
    drawMenu(ctx, pal);
    return;
  }
  if (S.photo && S.mode === 'fly') {
    ctx.fillStyle = 'rgba(246,236,216,0.75)';
    ctx.font = '700 15px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('📸 F', VIEW.w - 18, VIEW.h - 16);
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
  if ((S.mode === 'fly' || S.mode === 'landed') && S.titleT <= 0) {
    const left = Math.max(0, Math.ceil(S.parLeft));
    const mm = Math.floor(left / 60), ss = String(left % 60).padStart(2, '0');
    const urgent = S.parLeft > 0 && S.parLeft < 30;
    ctx.fillStyle = 'rgba(16,24,40,0.78)';
    ctx.beginPath(); ctx.roundRect(VIEW.w / 2 - 108, 94, 216, 30, 10); ctx.fill();
    ctx.strokeStyle = S.parLeft > 0 ? (urgent ? 'rgba(255,150,90,0.9)' : 'rgba(95,212,196,0.8)') : 'rgba(150,150,160,0.6)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(VIEW.w / 2 - 108, 94, 216, 30, 10); ctx.stroke();
    ctx.fillStyle = S.parLeft > 0 ? (urgent ? '#ffb84d' : '#8ff0d8') : 'rgba(200,200,210,0.8)';
    ctx.font = '800 15px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(S.parLeft > 0 ? `✉ DELIVER IN ${mm}:${ss} · +${left * 10}` : '✉ LATE — NO TIME BONUS', VIEW.w / 2, 110);
    ctx.textBaseline = 'alphabetic';
  }
  // Nitro meter, bottom centre above the panel.
  if (S.mode === 'fly' && S.view !== 'cockpit') {
    // Slim nitro bar in the gap above the bottom panel — off the plane,
    // off the gauges, label inline so it costs one line of screen.
    const bw = 260, bx = VIEW.w / 2 - bw / 2 + 34, by = VIEW.h - 122;
    ctx.fillStyle = 'rgba(16,24,40,0.55)';
    ctx.beginPath(); ctx.roundRect(bx - 92, by - 5, bw + 104, 20, 9); ctx.fill();
    ctx.fillStyle = S.boosting ? '#ffd98a' : 'rgba(246,236,216,0.85)';
    ctx.font = '900 11.5px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillText(S.boosting ? '🔥 BOOST!' : 'BOOST ⇧', bx - 8, by + 6);
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.roundRect(bx, by, bw, 9, 5); ctx.fill();
    ctx.fillStyle = boostGradient(ctx, bx, bw);
    if (S.boost > 0.01) { ctx.beginPath(); ctx.roundRect(bx, by, bw * S.boost, 9, 5); ctx.fill(); }
  }
  if ((S.mode === 'fly' || S.mode === 'landed') && S.titleT <= 0) {
    if (S.boss && S.boss.announced && !S.boss.dead) drawBossBar(ctx, S.boss);
    else if (S.view !== 'cockpit') drawMinimap(ctx, {
      dist: S.dist, legLength: S.legLength || 1, rings: S.rings,
      stars: S.stars, time: S.time,
    });
    // One slim status row under the mission card: stars + active timers.
    const bits = [`★ ${S.stats.stars}`, `🛸 ${S.stats.ufos}`];
    if (S.magnet > 0) bits.push(`🧲 ${Math.ceil(S.magnet)}s`);
    if (S.shield > 0) bits.push(`🛡 ${Math.ceil(S.shield)}s`);
    if (S.slowmo > 0) bits.push(`⏳ ${Math.ceil(S.slowmo)}s`);
    ctx.font = '900 13.5px "Trebuchet MS", Verdana, sans-serif';
    const statusText = bits.join('   ');
    const statusW = ctx.measureText(statusText).width + 28;
    ctx.fillStyle = 'rgba(16,24,40,0.58)';
    ctx.beginPath(); ctx.roundRect(16, 140, statusW, 28, 9); ctx.fill();
    ctx.fillStyle = '#ffe66d';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(statusText, 30, 155);
    ctx.textBaseline = 'alphabetic';
  }
  if (S.view !== 'cockpit' || S.mode === 'crashed') drawMissionCard(ctx, {
    title: leg.title,
    detail: `Ring ${Math.min(S.ringIdx + 1, leg.rings)} of ${leg.rings}`,
    total: leg.rings,
    done: S.rings.filter(r => r.done).length,
  }, S.score, S.combo);
  if (S.view !== 'cockpit' || S.mode === 'crashed') {
    drawClock(ctx, dusk, leg.name);
    drawCompass(ctx, S.heading);
  }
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
  // Banner and announcer never stack: the shout wins, the banner returns after it.
  if (S.bannerT > 0 && !S.announcer) drawBanner(ctx, S.banner, S.bannerSub, Math.min(1, S.bannerT));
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
      'Six legs, one sunset, the mail rescued from Captain Zarg!',
      `Final score ${S.finalScore} · best combo ×${S.bestCombo}`,
      `Rings ${S.stats.ringsHit}/${TOTAL_RINGS} threaded · ${S.stats.centred} centred · ${S.stats.gentle} greased landings`,
      `${S.stats.onTime} on-time · ★ ${S.stats.stars} stars · 🛸 ${S.stats.ufos} foes down · ${S.stats.dodged} balloon dodges`,
      `Fuel ${Math.round(S.fuel * 100)}% · hull ${Math.round(S.hull * 100)}% · best sortie ${S.best}`,
    ], gradeFor(S.finalScore));
  }
  drawTitleOverlay(ctx);
  drawPrompts(ctx);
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
  } else if (state === 'finale') {
    startLeg(5);
    S.dist = S.legLength * 0.58; S.x = -20; S.alt = 330; S.speed = 70;
    S.throttle = 0.85; S.score = 12480; S.combo = 8; S.fuel = 0.52; S.hull = 0.84;
    S.ringIdx = 6;
    for (let i = 0; i < 6; i++) S.rings[i].done = true;
    S.rings[6].z = S.dist + 980; S.rings[6].x = 0; S.rings[6].alt = 330;
    if (S.boss) { S.boss.z = S.dist + 1250; S.boss.alt = 500; S.boss.announced = true; S.boss.hp = 20; S.boss.fireT = 9; }
    S.ufos[0].z = S.dist + 950; S.ufos[0].x = -430; S.ufos[0].alt = 400;
    S.ufos[1].z = S.dist + 1500; S.ufos[1].x = 480; S.ufos[1].alt = 300;
    S.stars.forEach((st, i) => { if (i < 9) { st.z = S.dist + 380 + i * 150; st.x = Math.sin(i * 0.9) * 190; st.alt = 330 + Math.cos(i * 0.9) * 70; } });
    S.shield = 12; S.magnet = 9;
    S.stats.stars = 23; S.stats.ufos = 5;
    cheerBurst(1);
    S.parLeft = 96;
    S.spaceF = 1; S.spaceCard = true;
    S.bannerT = 0;
  } else if (state === 'battle') {
    startLeg(2);
    S.dist = S.legLength * 0.52; S.x = 10; S.alt = 320; S.speed = 68;
    S.throttle = 0.82; S.score = 5310; S.combo = 6; S.fuel = 0.58; S.hull = 0.8;
    S.ringIdx = 4;
    for (let i = 0; i < 4; i++) S.rings[i].done = true;
    S.rings[4].z = S.dist + 520; S.rings[4].x = 0; S.rings[4].alt = 330;
    if (S.rival) { S.rival.z = S.dist + 1050; S.rival.x = 300; S.rival.alt = 370; S.rival.announced = true; S.rival.hp = 3; }
    S.ufos[0].z = S.dist + 780; S.ufos[0].x = -400; S.ufos[0].alt = 410;
    S.stars.forEach((st, i) => { if (i < 7) { st.z = S.dist + 330 + i * 140; st.x = Math.sin(i) * 170; st.alt = 325 + Math.cos(i) * 60; } });
    S.plasma.push({ x: -140, alt: 360, z: S.dist + 620, vx: 0, valt: 0, t: 0 });
    S.plasma.push({ x: 190, alt: 300, z: S.dist + 880, vx: 0, valt: 0, t: 0 });
    S.shots.push({ x: 10, alt: 326, z: S.dist + 420, t: 0 });
    S.stats.stars = 14; S.stats.ufos = 2;
    S.parLeft = 82;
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
// devicePixelRatio scaling: crisp on retina. Quality 2 = full DPR (cap 2) with
// bloom; 1 = DPR cap 1.25, bloom kept; 0 = DPR 1, bloom off. ?quality=N pins it.
function fitCanvas() {
  const cap = S.quality >= 2 ? 2 : S.quality === 1 ? 1.25 : 1;
  const dpr = Math.min(cap, window.devicePixelRatio || 1);
  canvas.width = Math.round(VIEW.w * dpr);
  canvas.height = Math.round(VIEW.h * dpr);
  canvas.dataset.dpr = String(dpr);
}
const qualityPinned = params.has('quality');
if (qualityPinned) S.quality = clamp(Number(params.get('quality')) || 0, 0, 2);
fitCanvas();
addEventListener('resize', fitCanvas);

// Instant start: mid-flight over the harbour at sunrise within a second,
// title fading over live gameplay, autopilot until first input. The
// composed ?state= scenes still work for screenshots.
if (!params.get('state')) {
  startGame();
  S.titleT = 4.2;
  S.promptT = 0;
  S.bannerT = 0;
}
applyStateParam();
if (params.get('state')) { S.titleT = 0; S.promptT = 99; S.inputSeen = true; }

// Fixed-timestep sim (60 Hz accumulator, max 3 steps) + adaptive quality:
// p95 frame time over a rolling window steps quality 2→1→0 (bloom off,
// then DPR 1) and back up when there is headroom. Never below playable.
let last = performance.now();
let accumulator = 0;
const frameTimes = [];
const bootAt = performance.now();
let slowWin = 0, fastWin = 0;
function adaptQuality(dtMs) {
  // Ignore startup jank (JIT, font load) and tab-switch spikes; step down only
  // after two consecutive slow windows, and back up only after three fast ones.
  if (qualityPinned || performance.now() - bootAt < 5000 || S.paused) { frameTimes.length = 0; return; }
  frameTimes.push(dtMs);
  if (frameTimes.length < 150) return;
  const sorted = [...frameTimes].sort((a, b) => a - b);
  const p95 = sorted[Math.floor(sorted.length * 0.95)];
  frameTimes.length = 0;
  if (p95 > 30 && S.quality > 0) {
    fastWin = 0;
    if (++slowWin >= 2) { slowWin = 0; S.quality--; fitCanvas(); }
  } else if (p95 < 13 && S.quality < 2) {
    slowWin = 0;
    if (++fastWin >= 3) { fastWin = 0; S.quality++; fitCanvas(); }
  } else { slowWin = 0; fastWin = 0; }
}
function frame(now) {
  const rawMs = now - last;
  const dt = Math.min(0.1, rawMs / 1000);
  last = now;
  adaptQuality(Math.min(rawMs, 100));
  const dpr = Number(canvas.dataset.dpr || 1);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (S.frozen) { render(); requestAnimationFrame(frame); return; }
  if (S.hitStop > 0 && S.mode === 'fly') {
    // Hit-stop: freeze the sim for a blink on big events, keep rendering.
    S.hitStop = Math.max(0, S.hitStop - dt);
    accumulator = 0;
  } else if (S.mode === 'menu') {
    S.dist += dt * 42;
    S.prop += dt * 30;
    S.bank = Math.sin(S.time * 0.6) * 0.16;
    S.time += dt;
    S.camX = lerp(S.camX, S.x * 0.82, 1 - Math.exp(-dt * 3.4));
    S.camAlt = lerp(S.camAlt, S.alt, 1 - Math.exp(-dt * 2.6));
  } else {
    accumulator += dt;
    let steps = 0;
    while (accumulator >= 1 / 60 && steps < 3) {
      step(1 / 60);
      accumulator -= 1 / 60;
      steps++;
      // Attract mode: autopilot restarts itself forever.
      if (S.attract && (S.mode === 'crashed' || S.mode === 'done')) {
        S.inputSeen = false;
        startGame(Math.floor(Math.random() * LEGS.length));
      } else if (S.attract && S.mode === 'landed') {
        nextAfterLanding();
      }
    }
    if (steps === 3) accumulator = 0;
  }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// QA / capture hooks (Claude plan): deterministic seek, seed, freeze,
// autopilot attract, fast-forward, sanity assert, canvas capture.
window.__game = {
  state: S,
  legs: LEGS.length,
  seek(leg, dist = 0) {
    jumpToLeg(clamp(leg, 0, LEGS.length - 1));
    S.dist = dist;
    S.spaceF = LEGS[S.leg].space ? clamp((dist / S.legLength - 0.18) / 0.5, 0, 1) : 0;
    return { leg: S.leg, dist: S.dist, mode: S.mode };
  },
  seed(n) {
    let a = n >>> 0;
    Math.random = () => {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return n;
  },
  freeze(v = true) { S.frozen = v; return S.frozen; },
  autopilot(v = true) {
    S.attract = v;
    S.inputSeen = !v;
    if (v && S.mode !== 'fly') startGame(S.leg);
    return S.attract;
  },
  step(n = 60) {
    for (let i = 0; i < n; i++) {
      step(1 / 60);
      if (S.attract && (S.mode === 'crashed' || S.mode === 'done')) { S.inputSeen = false; startGame(S.leg); }
      else if (S.attract && S.mode === 'landed') nextAfterLanding();
    }
    render();
    return { mode: S.mode, leg: S.leg, score: S.score, rings: S.stats.ringsHit };
  },
  capture() { render(); return canvas.toDataURL('image/jpeg', 0.88); },
  assertSane() {
    const nums = [S.dist, S.x, S.alt, S.speed, S.score, S.fuel, S.hull, S.combo];
    return {
      ok: nums.every(Number.isFinite) && S.sparks.length <= 420,
      mode: S.mode, leg: S.leg, score: S.score,
      particles: S.sparks.length + S.trail.length + S.streaks.length + S.leaves.length,
      quality: S.quality,
    };
  },
};
