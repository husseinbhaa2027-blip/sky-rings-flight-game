// cockpit.js — the inside view: a riveted instrument panel with six round
// dials, a yoke that moves with your hands, a throttle quadrant, and the
// windshield frame leaning into every turn. Press C to sit in here.

import { VIEW, clamp, lerp } from './world.js';
import { drawGauge } from './hud.js';

const INK = '#f4ecd9';
const AMBER = '#ffb84d';
const TEAL = '#5fd4c4';

function label(ctx, text, x, y, size = 13, color = INK, align = 'center', weight = 700) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

// The whole cockpit, drawn over the world. `s` carries the flight state:
// bank, pitch, steer, speed, alt, heading, throttle, fuel, hull, vsi,
// wind, nextRing, dusk and time for the little animations.
export function drawCockpit(ctx, s) {
  const lean = s.bank * 26;
  const bob = Math.sin(s.time * 2.3) * 2.4 + s.pitch * -12;

  drawWindshield(ctx, lean, bob, s);
  drawPanel(ctx, lean, bob, s);
  drawYoke(ctx, lean, bob, s);
  drawThrottleQuadrant(ctx, lean, bob, s);
  drawPlacard(ctx, lean, bob, s);
}

// Windshield: two glass panes in a painted frame, with a centre pillar,
// sun visor, and a rear-view mirror that shows a smear of sunset.
function drawWindshield(ctx, lean, bob, s) {
  ctx.save();
  ctx.translate(lean * 0.4, bob * 0.5);

  // Glass tint and the long diagonal shine.
  const glass = ctx.createLinearGradient(0, 0, VIEW.w, 470);
  glass.addColorStop(0, 'rgba(190,226,250,0.10)');
  glass.addColorStop(0.45, 'rgba(190,226,250,0.02)');
  glass.addColorStop(0.62, 'rgba(255,240,210,0.13)');
  glass.addColorStop(1, 'rgba(190,226,250,0.05)');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(70, 470);
  ctx.quadraticCurveTo(120, 120, 330, 56);
  ctx.lineTo(950, 56);
  ctx.quadraticCurveTo(1160, 120, 1210, 470);
  ctx.closePath(); ctx.fill();

  // Frame: outer arch, side pillars and the centre post.
  ctx.strokeStyle = '#274b52';
  ctx.lineWidth = 30;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(58, 486);
  ctx.quadraticCurveTo(108, 104, 330, 44);
  ctx.lineTo(950, 44);
  ctx.quadraticCurveTo(1172, 104, 1222, 486);
  ctx.stroke();
  ctx.strokeStyle = '#1f6f78';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.moveTo(58, 486);
  ctx.quadraticCurveTo(108, 104, 330, 44);
  ctx.lineTo(950, 44);
  ctx.quadraticCurveTo(1172, 104, 1222, 486);
  ctx.stroke();
  ctx.strokeStyle = '#274b52';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(VIEW.w / 2, 48);
  ctx.lineTo(VIEW.w / 2, 150);
  ctx.stroke();

  // Rivets along the arch.
  ctx.fillStyle = 'rgba(240,246,248,0.75)';
  for (let i = 0; i <= 16; i++) {
    const f = i / 16;
    const x = lerp(120, 1160, f);
    const y = 52 + Math.pow(Math.abs(f - 0.5) * 2, 2.4) * 120;
    ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill();
  }

  // Sun visor, half down on the bright side.
  ctx.save();
  ctx.translate(918, 62);
  ctx.rotate(0.05);
  ctx.fillStyle = 'rgba(38,52,66,0.88)';
  ctx.beginPath(); ctx.roundRect(-112, 0, 224, 50, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(244,236,217,0.4)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Rear-view mirror: a strip of dusk and the tail fin behind you.
  ctx.fillStyle = '#1c2733';
  ctx.beginPath(); ctx.roundRect(VIEW.w / 2 - 92, 62, 184, 52, 12); ctx.fill();
  const mirror = ctx.createLinearGradient(0, 66, 0, 110);
  mirror.addColorStop(0, s.dusk > 0.6 ? '#7a4a72' : '#8fc3e8');
  mirror.addColorStop(1, s.dusk > 0.6 ? '#f08a52' : '#dceef8');
  ctx.fillStyle = mirror;
  ctx.beginPath(); ctx.roundRect(VIEW.w / 2 - 84, 69, 168, 38, 8); ctx.fill();
  ctx.fillStyle = '#c8402e';
  ctx.beginPath();
  ctx.moveTo(VIEW.w / 2 - 7, 107);
  ctx.quadraticCurveTo(VIEW.w / 2 - 5, 82, VIEW.w / 2, 78);
  ctx.quadraticCurveTo(VIEW.w / 2 + 6, 84, VIEW.w / 2 + 7, 107);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

// The instrument panel: a curved coaming over six dials, warning lamps,
// and the little brass plate that says whose aeroplane this is.
function drawPanel(ctx, lean, bob, s) {
  ctx.save();
  ctx.translate(lean, bob);

  // Panel body with a padded coaming lip.
  const body = ctx.createLinearGradient(0, 452, 0, VIEW.h);
  body.addColorStop(0, '#2c3a48');
  body.addColorStop(0.24, '#22303e');
  body.addColorStop(1, '#141e29');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-40, VIEW.h + 20);
  ctx.lineTo(-40, 520);
  ctx.quadraticCurveTo(VIEW.w / 2, 438, VIEW.w + 40, 520);
  ctx.lineTo(VIEW.w + 40, VIEW.h + 20);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#10161f';
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.moveTo(-40, 522);
  ctx.quadraticCurveTo(VIEW.w / 2, 440, VIEW.w + 40, 522);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(95,212,196,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-40, 512);
  ctx.quadraticCurveTo(VIEW.w / 2, 430, VIEW.w + 40, 512);
  ctx.stroke();

  // Screws in the panel corners.
  ctx.fillStyle = 'rgba(220,228,234,0.65)';
  for (const [sx, sy] of [[36, 556], [1244, 556], [36, 692], [1244, 692]]) {
    ctx.beginPath(); ctx.arc(sx, sy, 4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(20,28,38,0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx - 3, sy); ctx.lineTo(sx + 3, sy);
    ctx.stroke();
  }

  // Six dials: speed, horizon, altitude over throttle, fuel, climb.
  const dialY = 578, dialR = 54;
  drawGauge(ctx, 300, dialY, dialR, clamp(s.speed * 3.6 / 320, 0, 1),
    'AIRSPEED', `${Math.round(s.speed * 3.6)}`, TEAL);
  drawHorizonDial(ctx, VIEW.w / 2, dialY, dialR + 4, s);
  drawGauge(ctx, 980, dialY, dialR, clamp(s.alt / 650, 0, 1),
    'ALTITUDE', `${Math.round(s.alt)}m`, AMBER);
  drawGauge(ctx, 452, dialY + 62, 40, s.fuel, 'FUEL',
    `${Math.round(s.fuel * 100)}%`, AMBER);
  drawGauge(ctx, 828, dialY + 62, 40, s.hull, 'HULL',
    `${Math.round(s.hull * 100)}%`, '#7dd87d');

  // Heading drum beside the horizon ball, clear of the yoke.
  ctx.fillStyle = 'rgba(10,16,28,0.92)';
  ctx.strokeStyle = 'rgba(255,184,77,0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(VIEW.w / 2 - 58, dialY - 104, 116, 34, 9); ctx.fill(); ctx.stroke();
  label(ctx, `HDG ${String(Math.round(s.heading) % 360).padStart(3, '0')}°`,
    VIEW.w / 2, dialY - 87, 19, AMBER);

  // Warning lamps: low fuel, hull hurt, ring close. They blink, rudely.
  const lamps = [
    { text: 'FUEL LOW', on: s.fuel < 0.24, x: 198 },
    { text: 'HULL', on: s.hull < 0.45, x: 198 },
    { text: 'RING NEAR', on: s.nextRing < 320, x: 1060 },
    { text: 'DUSK', on: s.dusk > 0.78, x: 1060 },
  ];
  lamps.forEach((lamp, i) => {
    const y = 566 + (i % 2) * 52;
    const blink = !lamp.on || Math.sin(s.time * 7 + i) > -0.2;
    ctx.fillStyle = lamp.on && blink ? 'rgba(255,106,77,0.92)' : 'rgba(52,64,78,0.9)';
    ctx.strokeStyle = 'rgba(244,236,217,0.35)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(lamp.x - 54, y - 18, 108, 36, 9); ctx.fill(); ctx.stroke();
    label(ctx, lamp.text, lamp.x, y, 14,
      lamp.on && blink ? '#fff4e0' : 'rgba(244,236,217,0.45)');
  });

  // Brass maker's plate.
  ctx.fillStyle = '#8a6a34';
  ctx.beginPath(); ctx.roundRect(VIEW.w / 2 - 118, 690, 236, 24, 6); ctx.fill();
  label(ctx, 'EMBER ISLES POSTAL SERVICE · No 3',
    VIEW.w / 2, 702, 12.5, '#2c2110', 'center', 800);

  ctx.restore();
}

// The artificial horizon as a proper round dial, banking with the world.
function drawHorizonDial(ctx, cx, cy, r, s) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-s.bank);
  ctx.translate(0, clamp(s.pitch * 64, -30, 30));
  const sky = ctx.createLinearGradient(0, -r, 0, 0);
  sky.addColorStop(0, '#5aa2de');
  sky.addColorStop(1, '#a8d2f0');
  ctx.fillStyle = sky;
  ctx.fillRect(-r - 14, -r - 34, (r + 14) * 2, r + 34);
  ctx.fillStyle = '#8a6538';
  ctx.fillRect(-r - 14, 0, (r + 14) * 2, r + 34);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.stroke();
  ctx.strokeStyle = 'rgba(244,236,217,0.75)';
  ctx.lineWidth = 1.8;
  for (const dy of [-18, -34, 18, 34]) {
    const w = Math.abs(dy) === 18 ? 20 : 12;
    ctx.beginPath(); ctx.moveTo(-w, dy); ctx.lineTo(w, dy); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(244,236,217,0.55)';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  // Fixed aircraft symbol and bank pointer.
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 36, cy); ctx.lineTo(cx - 12, cy); ctx.lineTo(cx - 12, cy + 8);
  ctx.moveTo(cx + 36, cy); ctx.lineTo(cx + 12, cy); ctx.lineTo(cx + 12, cy + 8);
  ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.arc(cx, cy, 3.6, 0, Math.PI * 2); ctx.fill();
  const pa = -Math.PI / 2 - s.bank;
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(pa) * (r - 4), cy + Math.sin(pa) * (r - 4));
  ctx.lineTo(cx + Math.cos(pa + 0.09) * (r - 16), cy + Math.sin(pa + 0.09) * (r - 16));
  ctx.lineTo(cx + Math.cos(pa - 0.09) * (r - 16), cy + Math.sin(pa - 0.09) * (r - 16));
  ctx.closePath(); ctx.fill();
  label(ctx, 'ATTITUDE', cx, cy + r * 0.62, 11, 'rgba(244,236,217,0.85)');
}

// The yoke: a ram's-horn wheel on a column, turning and pushing with you.
function drawYoke(ctx, lean, bob, s) {
  const cx = VIEW.w / 2 + lean * 1.15;
  const cy = 722 + bob - s.pitch * 22;
  ctx.save();
  ctx.translate(cx, cy);
  // Column.
  ctx.strokeStyle = '#1a242f';
  ctx.lineWidth = 30;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 60); ctx.lineTo(0, -34);
  ctx.stroke();
  ctx.strokeStyle = '#31424f';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.moveTo(0, 60); ctx.lineTo(0, -34);
  ctx.stroke();
  // Wheel, rotated by the steer input.
  ctx.translate(0, -46);
  ctx.rotate(s.steer * 0.55);
  ctx.strokeStyle = '#141c26';
  ctx.lineWidth = 19;
  ctx.beginPath();
  ctx.arc(0, 0, 70, Math.PI * 0.82, Math.PI * 2.18);
  ctx.stroke();
  ctx.strokeStyle = '#3c4c5a';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.arc(0, 0, 70, Math.PI * 0.82, Math.PI * 2.18);
  ctx.stroke();
  // Grips and spokes.
  for (const sx of [-1, 1]) {
    const gx = sx * 67, gy = 22;
    ctx.fillStyle = '#141c26';
    ctx.beginPath(); ctx.ellipse(gx, gy, 17, 26, sx * 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#31424f';
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(0, 6); ctx.lineTo(gx * 0.92, gy - 4);
    ctx.stroke();
  }
  // Hub with the postal crest.
  ctx.fillStyle = '#22303e';
  ctx.beginPath(); ctx.arc(0, 4, 30, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,184,77,0.7)';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(0, 4, 30, 0, Math.PI * 2); ctx.stroke();
  label(ctx, '✉', 0, 5, 27, AMBER);
  ctx.restore();
}

// Throttle quadrant on the left: a lever in a slotted gate, knob forward
// for full chat, with the mixture knob beside it for company.
function drawThrottleQuadrant(ctx, lean, bob, s) {
  const x = 82 + lean, y = 668 + bob;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#1a242f';
  ctx.strokeStyle = 'rgba(244,236,217,0.3)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(-58, -64, 116, 96, 12); ctx.fill(); ctx.stroke();
  label(ctx, 'THROTTLE', 0, -48, 11.5, 'rgba(244,236,217,0.85)');
  // Slot and tick marks.
  ctx.strokeStyle = '#0c1219';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-22, 18); ctx.lineTo(-22, -34); ctx.stroke();
  ctx.strokeStyle = 'rgba(244,236,217,0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    const ty = 18 - i * 13;
    ctx.beginPath(); ctx.moveTo(-38, ty); ctx.lineTo(-30, ty); ctx.stroke();
  }
  const leverY = lerp(18, -34, s.throttle);
  ctx.strokeStyle = '#c9d4dc';
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(-22, 24); ctx.lineTo(-22, leverY); ctx.stroke();
  ctx.fillStyle = '#c8402e';
  ctx.beginPath(); ctx.arc(-22, leverY - 6, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.beginPath(); ctx.arc(-26, leverY - 10, 4.5, 0, Math.PI * 2); ctx.fill();
  // Mixture knob, set rich and left alone.
  ctx.strokeStyle = '#0c1219';
  ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(26, 18); ctx.lineTo(26, -34); ctx.stroke();
  ctx.fillStyle = '#2c6e8a';
  ctx.beginPath(); ctx.arc(26, -40, 11, 0, Math.PI * 2); ctx.fill();
  label(ctx, 'MIX', 26, 30, 10.5, 'rgba(244,236,217,0.7)');
  ctx.restore();
}

// A clipboard placard on the right with the leg's numbers, pencil-scrawled.
function drawPlacard(ctx, lean, bob, s) {
  const x = 1184 + lean, y = 664 + bob;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(0.03);
  ctx.fillStyle = '#e9dfc4';
  ctx.strokeStyle = '#8a6538';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(-64, -58, 128, 104, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#8a6538';
  ctx.beginPath(); ctx.roundRect(-26, -68, 52, 18, 6); ctx.fill();
  label(ctx, s.legName, 0, -36, 12.5, '#4a3a24', 'center', 800);
  label(ctx, `rings ${s.ringsDone}/${s.ringsTotal}`, 0, -14, 13, '#4a3a24', 'center', 600);
  label(ctx, `score ${s.score}`, 0, 6, 13, '#4a3a24', 'center', 600);
  label(ctx, `wind ${s.windKt}kt`, 0, 26, 13, '#4a3a24', 'center', 600);
  ctx.restore();
}
