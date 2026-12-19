// hud.js — lit instruments around the chase view: compass tape across the
// top, speed and altitude tapes at the sides, a mission card, and a row of
// round gauges (throttle, fuel, hull) along the bottom panel.

import { VIEW, clamp, lerp } from './world.js';

const INK = '#f4ecd9';
const PANEL = 'rgba(16,24,40,0.72)';
const AMBER = '#ffb84d';
const TEAL = '#5fd4c4';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = 'rgba(244,236,217,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill(); ctx.stroke();
}

function label(ctx, text, x, y, size = 13, color = INK, align = 'center', weight = 700) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export function drawCompass(ctx, heading) {
  const w = 430, x = VIEW.w / 2 - w / 2, y = 14;
  panel(ctx, x, y, w, 44);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 4, w - 8, 36, 9); ctx.clip();
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(heading / 5) * 5 + d) % 360 + 360) % 360;
    const px = VIEW.w / 2 + (deg - heading + ((deg - heading + 540) % 360) - 180 - (deg - heading)) * 0
      + ((deg - heading + 540) % 360 - 180) * 3.1;
    if (px < x + 8 || px > x + w - 8) continue;
    const major = deg % 45 === 0;
    ctx.strokeStyle = major ? AMBER : 'rgba(244,236,217,0.55)';
    ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(px, y + 34);
    ctx.lineTo(px, y + (major ? 22 : 28));
    ctx.stroke();
    if (major) label(ctx, CARDINALS[deg / 45], px, y + 14, 15, deg === 0 ? '#ff7a5c' : INK);
    else if (deg % 15 === 0) label(ctx, String(deg), px, y + 14, 11, 'rgba(244,236,217,0.75)', 'center', 600);
  }
  ctx.restore();
  // Lubber line and digital heading.
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(VIEW.w / 2 - 8, y + 44); ctx.lineTo(VIEW.w / 2 + 8, y + 44);
  ctx.lineTo(VIEW.w / 2, y + 54);
  ctx.closePath(); ctx.fill();
  panel(ctx, VIEW.w / 2 - 40, y + 56, 80, 30, 8);
  label(ctx, `${String(Math.round(heading) % 360).padStart(3, '0')}°`, VIEW.w / 2, y + 72, 17, AMBER);
}

// A vertical tape: speed on the left, altitude on the right.
export function drawTape(ctx, side, value, unit, title, step, color) {
  const w = 92, h = 300;
  const x = side === 'left' ? 16 : VIEW.w - 16 - w;
  const y = 170;
  panel(ctx, x, y, w, h);
  label(ctx, title, x + w / 2, y + 20, 12, 'rgba(244,236,217,0.8)');
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 34, w - 8, h - 86, 8); ctx.clip();
  const centreY = y + 34 + (h - 86) / 2;
  const pxPerUnit = (h - 86) / (step * 6);
  const base = Math.round(value / step) * step;
  for (let v = base - step * 4; v <= base + step * 4; v += step) {
    if (v < 0) continue;
    const py = centreY - (v - value) * pxPerUnit;
    ctx.strokeStyle = 'rgba(244,236,217,0.6)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    const tickX = side === 'left' ? x + w - 26 : x + 8;
    ctx.moveTo(tickX, py); ctx.lineTo(tickX + 18, py);
    ctx.stroke();
    label(ctx, String(v), side === 'left' ? x + 30 : x + w - 30, py, 14, INK, 'center', 600);
  }
  ctx.restore();
  // Current value box with a pointer.
  const boxY = y + h - 44;
  ctx.fillStyle = 'rgba(10,16,28,0.9)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x + 8, boxY, w - 16, 34, 8); ctx.fill(); ctx.stroke();
  label(ctx, `${Math.round(value)}`, x + w / 2, boxY + 13, 19, color);
  label(ctx, unit, x + w / 2, boxY + 28, 10, 'rgba(244,236,217,0.75)', 'center', 600);
  ctx.fillStyle = color;
  const midY = y + 34 + (h - 86) / 2;
  ctx.beginPath();
  if (side === 'left') {
    ctx.moveTo(x + w, midY - 9); ctx.lineTo(x + w + 12, midY); ctx.lineTo(x + w, midY + 9);
  } else {
    ctx.moveTo(x, midY - 9); ctx.lineTo(x - 12, midY); ctx.lineTo(x, midY + 9);
  }
  ctx.closePath(); ctx.fill();
}

export function drawMissionCard(ctx, mission, score, combo) {
  const x = 16, y = 14, w = 340, h = 118;
  panel(ctx, x, y, w, h);
  label(ctx, '✉  EMBER ISLES POST RUN', x + 16, y + 22, 14, AMBER, 'left');
  label(ctx, mission.title, x + 16, y + 48, 19, INK, 'left');
  label(ctx, mission.detail, x + 16, y + 72, 13.5, 'rgba(244,236,217,0.85)', 'left', 600);
  // Progress pips for the rings of this leg.
  for (let i = 0; i < mission.total; i++) {
    const px = x + 22 + i * 26;
    ctx.strokeStyle = i < mission.done ? TEAL : 'rgba(244,236,217,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px, y + 98, 8, 0, Math.PI * 2); ctx.stroke();
    if (i < mission.done) {
      ctx.fillStyle = TEAL;
      ctx.beginPath(); ctx.arc(px, y + 98, 3.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  label(ctx, `SCORE ${score}`, x + w - 14, y + 92, 16, INK, 'right');
  if (combo > 1) label(ctx, `COMBO ×${combo}`, x + w - 14, y + 68, 15, AMBER, 'right');
}

export function drawClock(ctx, dusk, legName) {
  const x = VIEW.w - 316, y = 14, w = 300, h = 74;
  panel(ctx, x, y, w, h);
  const mins = Math.round(lerp(16 * 60 + 20, 19 * 60 + 5, dusk));
  const hh = String(Math.floor(mins / 60)).padStart(2, '0');
  const mm = String(mins % 60).padStart(2, '0');
  label(ctx, legName, x + w - 16, y + 24, 15, INK, 'right');
  label(ctx, dusk > 0.75 ? `☾ ${hh}:${mm}  DUSK — LIGHTS ON` : `☀ ${hh}:${mm}`, x + w - 16, y + 52, 15, dusk > 0.75 ? AMBER : TEAL, 'right', 600);
}

// One round gauge with a needle, coloured arc and digital readout.
export function drawGauge(ctx, cx, cy, r, frac, title, readout, color) {
  ctx.fillStyle = 'rgba(12,18,32,0.88)';
  ctx.strokeStyle = 'rgba(244,236,217,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
  ctx.strokeStyle = 'rgba(244,236,217,0.25)';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(cx, cy, r - 9, a0, a1); ctx.stroke();
  const f = clamp(frac, 0, 1);
  ctx.strokeStyle = f < 0.22 ? '#ff6a4d' : color;
  ctx.beginPath(); ctx.arc(cx, cy, r - 9, a0, a0 + (a1 - a0) * f); ctx.stroke();
  for (let i = 0; i <= 4; i++) {
    const a = a0 + (a1 - a0) * (i / 4);
    ctx.strokeStyle = 'rgba(244,236,217,0.7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 17), cy + Math.sin(a) * (r - 17));
    ctx.lineTo(cx + Math.cos(a) * (r - 23), cy + Math.sin(a) * (r - 23));
    ctx.stroke();
  }
  const na = a0 + (a1 - a0) * f;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(na) * (r - 20), cy + Math.sin(na) * (r - 20));
  ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2); ctx.fill();
  label(ctx, title, cx, cy + r * 0.52, 11, 'rgba(244,236,217,0.85)');
  label(ctx, readout, cx, cy - r * 0.42, 14, INK);
}

export function drawBottomPanel(ctx, state) {
  const h = 118, y = VIEW.h - h;
  const g = ctx.createLinearGradient(0, y, 0, VIEW.h);
  g.addColorStop(0, 'rgba(14,20,36,0)');
  g.addColorStop(0.35, 'rgba(14,20,36,0.78)');
  g.addColorStop(1, 'rgba(10,15,28,0.94)');
  ctx.fillStyle = g;
  ctx.fillRect(0, y, VIEW.w, h);
  ctx.strokeStyle = 'rgba(255,184,77,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, y + 34); ctx.lineTo(VIEW.w, y + 34); ctx.stroke();

  drawGauge(ctx, 150, y + 72, 42, state.throttle, 'THROTTLE', `${Math.round(state.throttle * 100)}%`, TEAL);
  drawGauge(ctx, 262, y + 72, 42, state.fuel, 'FUEL', `${Math.round(state.fuel * 100)}%`, AMBER);
  drawGauge(ctx, VIEW.w - 262, y + 72, 42, state.hull, 'HULL', `${Math.round(state.hull * 100)}%`, '#7dd87d');
  drawGauge(ctx, VIEW.w - 150, y + 72, 42, clamp(state.vsi / 2 + 0.5, 0, 1), 'CLIMB',
    `${state.vsi >= 0 ? '+' : ''}${state.vsi.toFixed(1)}`, '#8fc7ff');

  // Artificial horizon in the middle: sky/ground ball that banks with you.
  const cx = VIEW.w / 2, cy = y + 72, r = 46;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-state.bank);
  ctx.translate(0, clamp(state.pitch * 60, -26, 26));
  ctx.fillStyle = '#4a90d9'; ctx.fillRect(-r - 10, -r - 30, (r + 10) * 2, r + 30);
  ctx.fillStyle = '#7a5a38'; ctx.fillRect(-r - 10, 0, (r + 10) * 2, r + 30);
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.stroke();
  ctx.strokeStyle = 'rgba(244,236,217,0.7)';
  for (const dy of [-16, 16]) {
    ctx.beginPath(); ctx.moveTo(-16, dy); ctx.lineTo(16, dy); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(244,236,217,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 30, cy); ctx.lineTo(cx - 10, cy); ctx.lineTo(cx - 10, cy + 7);
  ctx.moveTo(cx + 30, cy); ctx.lineTo(cx + 10, cy); ctx.lineTo(cx + 10, cy + 7);
  ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fill();
  label(ctx, 'ATTITUDE', cx, cy + r + 2, 10, 'rgba(244,236,217,0.0)');

  // Wind readout either side of the horizon ball.
  label(ctx, `WIND ${state.windDir}° ${state.windKt}kt`, cx - 150, y + 58, 14, INK);
  label(ctx, state.windKt > 14 ? 'GUSTY — MIND THE DRIFT' : 'STEADY AIR', cx - 150, y + 82, 11.5, 'rgba(244,236,217,0.75)', 'center', 600);
  label(ctx, `NEXT RING ${Math.max(0, Math.round(state.nextRing))} m`, cx + 150, y + 58, 14, AMBER);
  label(ctx, state.nextRing < 260 ? 'LINE HER UP…' : 'FOLLOW THE GOLD', cx + 150, y + 82, 11.5, 'rgba(244,236,217,0.75)', 'center', 600);
}

// Centre-screen message ribbon (ring threaded, warning, leg complete…).
export function drawBanner(ctx, text, sub, alpha) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  const w = 560, x = VIEW.w / 2 - w / 2, y = 150;
  panel(ctx, x, y, w, sub ? 86 : 58, 16);
  label(ctx, text, VIEW.w / 2, y + 30, 27, AMBER);
  if (sub) label(ctx, sub, VIEW.w / 2, y + 62, 15.5, INK, 'center', 600);
  ctx.restore();
}
