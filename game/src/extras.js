// extras.js — the wow layer: collectible stars, power-up orbs, seagulls,
// a whale and her dolphins, the giant golden gate, fireworks, a minimap
// and the crowd that cheers her home. All painterly canvas, no assets.

import { VIEW, clamp, project, hash } from './world.js';

// A spinning golden star, drawn as a proper five-pointer with a glow.
export function drawStar(ctx, x, y, r, rot, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const glow = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 2.4);
  glow.addColorStop(0, 'rgba(255,220,110,0.55)');
  glow.addColorStop(1, 'rgba(255,220,110,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, r * 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 === 0 ? r : r * 0.46;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, '#ffeeb0');
  g.addColorStop(0.55, '#ffc93c');
  g.addColorStop(1, '#e08a1e');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(146,84,10,0.85)';
  ctx.lineWidth = Math.max(1, r * 0.09);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.arc(-r * 0.22, -r * 0.3, r * 0.16, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

const POWER_STYLE = {
  magnet: { col: '#ff5c7a', glyph: '🧲', label: 'MAGNET' },
  shield: { col: '#4dc9ff', glyph: '🛡', label: 'SHIELD' },
  slowmo: { col: '#b98cff', glyph: '⏳', label: 'SLOW-MO' },
  fuel: { col: '#7ee08a', glyph: '⛽', label: 'FUEL' },
};
export function powerStyle(kind) { return POWER_STYLE[kind] || POWER_STYLE.fuel; }

// A bobbing power-up orb in a glass bubble with orbiting sparkles.
export function drawPowerOrb(ctx, x, y, r, kind, t) {
  const st = powerStyle(kind);
  ctx.save();
  const pulse = 1 + Math.sin(t * 4.2) * 0.07;
  const glow = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 2.6 * pulse);
  glow.addColorStop(0, st.col + '88');
  glow.addColorStop(1, st.col + '00');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, r * 2.6 * pulse, 0, Math.PI * 2); ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r * pulse);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.45, st.col);
  g.addColorStop(1, 'rgba(20,26,44,0.9)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(1.2, r * 0.07);
  ctx.beginPath(); ctx.arc(x, y, r * pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.font = `${Math.max(11, r * 0.95)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(st.glyph, x, y + r * 0.06);
  for (let i = 0; i < 5; i++) {
    const a = t * 2.6 + (i / 5) * Math.PI * 2;
    ctx.fillStyle = 'rgba(255,246,210,0.95)';
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r * 0.62, Math.max(1.2, r * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Seagulls: white bodies, grey wingtips, lazy circles near the harbour.
export function drawGull(ctx, x, y, s, t, ph) {
  const flap = Math.sin(t * 6.5 + ph) * s * 0.5;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = 'rgba(250,252,255,0.96)';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.6, s * 0.24);
  ctx.beginPath();
  ctx.moveTo(-s * 1.5, -flap);
  ctx.quadraticCurveTo(-s * 0.6, s * 0.3, 0, 0);
  ctx.quadraticCurveTo(s * 0.6, s * 0.3, s * 1.5, -flap);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120,138,160,0.9)';
  ctx.lineWidth = Math.max(1.2, s * 0.17);
  ctx.beginPath();
  ctx.moveTo(-s * 1.5, -flap); ctx.lineTo(-s * 1.14, -flap * 0.72 + s * 0.1);
  ctx.moveTo(s * 1.5, -flap); ctx.lineTo(s * 1.14, -flap * 0.72 + s * 0.1);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.ellipse(0, s * 0.08, s * 0.42, s * 0.24, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(s * 0.42, -s * 0.1, s * 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f59b23';
  ctx.beginPath();
  ctx.moveTo(s * 0.6, -s * 0.12); ctx.lineTo(s * 0.94, -s * 0.02); ctx.lineTo(s * 0.58, s * 0.04);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

// A whale surfacing in the sea beside the route, spouting, with dolphins
// porpoising alongside. Drawn low on the water, scaled by distance.
export function drawWhale(ctx, x, y, s, t) {
  const bob = Math.sin(t * 0.9) * s * 0.05;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(s, s);
  // wake
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(-10 - i * 26, 16 + i * 5, 46 + i * 30, 7 + i * 3, 0, 0.15, Math.PI - 0.4);
    ctx.stroke();
  }
  // body: a great slate-blue back breaking the surface
  const g = ctx.createLinearGradient(0, -34, 0, 18);
  g.addColorStop(0, '#5b7fa6');
  g.addColorStop(0.6, '#33506e');
  g.addColorStop(1, '#22364c');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-118, 12);
  ctx.quadraticCurveTo(-96, -22, -38, -30);
  ctx.quadraticCurveTo(38, -36, 92, -14);
  ctx.quadraticCurveTo(122, 0, 118, 12);
  ctx.quadraticCurveTo(40, 22, -40, 20);
  ctx.quadraticCurveTo(-96, 18, -118, 12);
  ctx.closePath(); ctx.fill();
  // tail fluke lifting behind
  const lift = Math.sin(t * 0.9 + 1.2) * 10;
  ctx.fillStyle = '#2c4763';
  ctx.beginPath();
  ctx.moveTo(-112, 6);
  ctx.quadraticCurveTo(-142, -16 - lift, -168, -30 - lift);
  ctx.quadraticCurveTo(-150, -2 - lift * 0.5, -128, 4);
  ctx.quadraticCurveTo(-150, 12, -164, 22);
  ctx.quadraticCurveTo(-134, 20, -112, 14);
  ctx.closePath(); ctx.fill();
  // eye and smile line
  ctx.fillStyle = '#101c2a';
  ctx.beginPath(); ctx.arc(88, -4, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(16,28,42,0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(66, 6); ctx.quadraticCurveTo(92, 12, 112, 4);
  ctx.stroke();
  // spout: a fountain of droplets that breathes every few seconds
  const sp = Math.max(0, Math.sin(t * 0.75));
  if (sp > 0.25) {
    ctx.fillStyle = 'rgba(240,250,255,0.9)';
    for (let i = 0; i < 26; i++) {
      const a = -Math.PI / 2 + (hash(i * 7) - 0.5) * 0.85;
      const v = (34 + hash(i * 13) * 46) * sp;
      const px = 52 + Math.cos(a) * v * 0.55;
      const py = -30 + Math.sin(a) * v + v * v * 0.004;
      ctx.beginPath(); ctx.arc(px, py, 1.6 + hash(i * 3) * 2.2, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

export function drawDolphin(ctx, x, y, s, t, ph) {
  // Porpoising arc: rises, rolls, dives, splash at both ends.
  const cyc = ((t * 0.55 + ph) % 1 + 1) % 1;
  const arc = Math.sin(cyc * Math.PI);
  ctx.save();
  ctx.translate(x + (cyc - 0.5) * 90 * s, y - arc * 44 * s);
  ctx.rotate((0.5 - cyc) * 1.15);
  ctx.scale(s, s);
  ctx.fillStyle = '#7fa8c9';
  ctx.beginPath();
  ctx.moveTo(-30, 2);
  ctx.quadraticCurveTo(-12, -13, 14, -11);
  ctx.quadraticCurveTo(30, -8, 36, 0);
  ctx.quadraticCurveTo(18, 7, -8, 7);
  ctx.quadraticCurveTo(-24, 7, -30, 2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#eaf4fb';
  ctx.beginPath();
  ctx.ellipse(6, 3.5, 20, 4.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5d87ab';
  ctx.beginPath(); // dorsal fin
  ctx.moveTo(-4, -11); ctx.quadraticCurveTo(2, -22, 10, -11); ctx.closePath(); ctx.fill();
  ctx.beginPath(); // tail fluke
  ctx.moveTo(-29, 1); ctx.lineTo(-42, -8); ctx.lineTo(-38, 1); ctx.lineTo(-43, 9); ctx.closePath(); ctx.fill();
  ctx.beginPath(); // flipper
  ctx.moveTo(8, 5); ctx.quadraticCurveTo(2, 15, -6, 13); ctx.quadraticCurveTo(2, 8, 8, 5); ctx.fill();
  ctx.fillStyle = '#10202f';
  ctx.beginPath(); ctx.arc(27, -3, 2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (arc < 0.16) {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.arc(x + (hash(i * 9 + ph * 40) - 0.5) * 60 * s, y + 2 - hash(i * 5) * 9 * s, 2.2 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// The Golden Gate finale: a colossal ring of light on two towers, with
// banners, searchlights and a halo — the boss door of the whole run.
export function drawGoldenGate(ctx, ring, cam, dist, t, opened) {
  const z = ring.z - dist;
  if (z < 30 || z > 5200) return;
  const p = project(ring.x, ring.alt, z, cam);
  const r = ring.r * p.s * 0.62;
  if (r < 4) return;
  const fog = clamp(z / 5200, 0, 0.66);
  ctx.save();
  ctx.globalAlpha = 1 - fog * 0.72;
  // searchlight beams sweeping the dusk
  for (const side of [-1, 1]) {
    const bx = p.x + side * r * 1.06, by = p.y + r * 1.5;
    const sway = Math.sin(t * 0.7 + side * 2.1) * 0.5;
    const grad = ctx.createLinearGradient(bx, by, bx + sway * r * 2.4, by - r * 3.4);
    grad.addColorStop(0, 'rgba(255,240,190,0.34)');
    grad.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + sway * r * 2.4 - r * 0.34, by - r * 3.4);
    ctx.lineTo(bx + sway * r * 2.4 + r * 0.34, by - r * 3.4);
    ctx.closePath(); ctx.fill();
  }
  // towers
  for (const side of [-1, 1]) {
    const tx = p.x + side * r * 1.06;
    const tw = Math.max(5, r * 0.17);
    const top = p.y - r * 0.55, bot = p.y + r * 1.62;
    const g = ctx.createLinearGradient(tx - tw, 0, tx + tw, 0);
    g.addColorStop(0, '#7a4a22');
    g.addColorStop(0.5, '#c98a3c');
    g.addColorStop(1, '#6e3f1c');
    ctx.fillStyle = g;
    ctx.fillRect(tx - tw / 2, top, tw, bot - top);
    // lit windows up the tower
    ctx.fillStyle = 'rgba(255,226,150,0.95)';
    const rows = 7;
    for (let i = 0; i < rows; i++) {
      const wy = top + (bot - top) * (0.1 + i * 0.125);
      ctx.fillRect(tx - tw * 0.22, wy, tw * 0.44, Math.max(2, r * 0.05));
    }
    // pennant
    const wave = Math.sin(t * 5 + side) * r * 0.05;
    ctx.fillStyle = side < 0 ? '#d84a3a' : '#2a9d8f';
    ctx.beginPath();
    ctx.moveTo(tx, top - r * 0.2);
    ctx.lineTo(tx - side * r * 0.42, top - r * 0.11 + wave);
    ctx.lineTo(tx, top - r * 0.02);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(60,36,14,0.9)';
    ctx.lineWidth = Math.max(1.4, r * 0.02);
    ctx.beginPath(); ctx.moveTo(tx, top - r * 0.22); ctx.lineTo(tx, top); ctx.stroke();
  }
  // halo + great ring
  const halo = ctx.createRadialGradient(p.x, p.y, r * 0.5, p.x, p.y, r * 1.9);
  halo.addColorStop(0, 'rgba(255,205,90,0)');
  halo.addColorStop(0.72, opened ? 'rgba(140,255,220,0.4)' : 'rgba(255,205,90,0.42)');
  halo.addColorStop(1, 'rgba(255,205,90,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 1.9, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = Math.max(3, r * 0.085);
  ctx.strokeStyle = opened ? '#5fe8c8' : '#ffbe3c';
  // Additive double-stroke glow instead of shadowBlur (perf).
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = opened ? 'rgba(95,232,200,0.35)' : 'rgba(255,190,60,0.38)';
  ctx.lineWidth = Math.max(7, r * 0.2);
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  ctx.lineWidth = Math.max(3, r * 0.085);
  ctx.strokeStyle = opened ? '#5fe8c8' : '#ffbe3c';
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = Math.max(1.6, r * 0.035);
  ctx.strokeStyle = 'rgba(255,248,220,0.95)';
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.9, 0, Math.PI * 2); ctx.stroke();
  // crown of great bulbs chasing around
  const bulbs = 22;
  for (let i = 0; i < bulbs; i++) {
    const a = (i / bulbs) * Math.PI * 2 + t * 0.9;
    const lit = (i + Math.floor(t * 7)) % 2 === 0;
    ctx.fillStyle = lit ? '#fff3c4' : '#d9932c';
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, Math.max(2, r * 0.052), 0, Math.PI * 2);
    ctx.fill();
  }
  // star crest at the top
  drawStar(ctx, p.x, p.y - r * 1.14, Math.max(6, r * 0.2), t * 0.6, 1);
  if (r > 30) {
    ctx.fillStyle = 'rgba(16,24,40,0.78)';
    ctx.font = '900 17px "Trebuchet MS", Verdana, sans-serif';
    const label = `👑 GOLDEN GATE · ${Math.round(z)} m`;
    const tw = ctx.measureText(label).width + 30;
    ctx.beginPath(); ctx.roundRect(p.x - tw / 2, p.y - r * 1.14 - 52, tw, 32, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,190,60,0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(p.x - tw / 2, p.y - r * 1.14 - 52, tw, 32, 10); ctx.stroke();
    ctx.fillStyle = '#ffd98a';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, p.x, p.y - r * 1.14 - 35);
    ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();
}

// Firework shell: rises, bursts into a chrysanthemum, rains sparks.
export function makeFirework(x, y) {
  const hues = [45, 0, 160, 200, 285, 330, 95];
  return {
    x, y, vy: -(330 + Math.random() * 170), t: 0,
    burstAt: 0.75 + Math.random() * 0.45,
    hue: hues[Math.floor(Math.random() * hues.length)],
    parts: null,
  };
}
export function stepFirework(f, dt) {
  f.t += dt;
  if (!f.parts) {
    f.y += f.vy * dt;
    f.vy += 190 * dt;
    if (f.t >= f.burstAt) {
      f.parts = [];
      const n = 64;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.08;
        const v = 120 + Math.random() * 190;
        f.parts.push({ x: f.x, y: f.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0 });
      }
    }
    return f.t < 3;
  }
  for (const p of f.parts) {
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 150 * dt;
    p.vx *= (1 - dt * 0.7);
  }
  return f.t < f.burstAt + 1.7;
}
export function drawFirework(ctx, f) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (!f.parts) {
    ctx.fillStyle = 'rgba(255,230,170,0.95)';
    ctx.beginPath(); ctx.arc(f.x, f.y, 3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,200,120,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(f.x, f.y + 4); ctx.lineTo(f.x, f.y + 30); ctx.stroke();
  } else {
    for (const p of f.parts) {
      const fade = clamp(1 - p.t / 1.6, 0, 1);
      ctx.fillStyle = `hsla(${f.hue} 95% ${62 + fade * 22}% / ${(fade * 0.95).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = `hsla(${f.hue} 95% 65% / ${(fade * 0.4).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.07, p.y - p.vy * 0.07);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// The crowd at the home field: rows of little islanders waving flags,
// bouncing harder the closer she gets. Cheering you can see.
export function drawCrowd(ctx, t, excitement) {
  const baseY = VIEW.h - 8;
  ctx.save();
  for (let row = 0; row < 2; row++) {
    const y = baseY - row * 30;
    const n = 34 - row * 5;
    for (let i = 0; i < n; i++) {
      const x = 26 + (i / (n - 1)) * (VIEW.w - 52) + (row ? 17 : 0);
      const ph = hash(i * 13 + row * 71) * 6.28;
      const bounce = Math.abs(Math.sin(t * (3.2 + excitement * 4.5) + ph)) * (4 + excitement * 13);
      const hue = [8, 42, 160, 205, 275, 330][Math.floor(hash(i * 7 + row) * 6)];
      const s = 1 - row * 0.18;
      ctx.fillStyle = `hsl(${hue} 62% ${46 + row * 7}%)`;
      ctx.beginPath(); // body
      ctx.roundRect(x - 7 * s, y - 24 * s - bounce, 14 * s, 24 * s, 6 * s);
      ctx.fill();
      ctx.fillStyle = ['#f2c79b', '#c98a5e', '#8a5a3b', '#f7d9b8'][Math.floor(hash(i * 11) * 4)];
      ctx.beginPath(); ctx.arc(x, y - 32 * s - bounce, 7.5 * s, 0, Math.PI * 2); ctx.fill();
      // waving arms
      ctx.strokeStyle = `hsl(${hue} 62% 40%)`;
      ctx.lineWidth = 4.4 * s;
      ctx.lineCap = 'round';
      const wave = Math.sin(t * 7 + ph) * 0.55;
      ctx.beginPath();
      ctx.moveTo(x - 6 * s, y - 20 * s - bounce);
      ctx.lineTo(x - 15 * s, y - 34 * s - bounce + wave * 8 * s);
      ctx.moveTo(x + 6 * s, y - 20 * s - bounce);
      ctx.lineTo(x + 15 * s, y - 34 * s - bounce - wave * 8 * s);
      ctx.stroke();
      // every fifth islander waves a pennant
      if (i % 5 === 2) {
        const fx = x + 15 * s, fy = y - 34 * s - bounce - wave * 8 * s;
        ctx.strokeStyle = 'rgba(70,52,36,0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(fx, fy + 8); ctx.lineTo(fx, fy - 22 * s); ctx.stroke();
        ctx.fillStyle = i % 10 === 2 ? '#ffb84d' : '#5fd4c4';
        ctx.beginPath();
        ctx.moveTo(fx, fy - 22 * s);
        ctx.lineTo(fx + 19 * s, fy - 16 * s + Math.sin(t * 8 + ph) * 3);
        ctx.lineTo(fx, fy - 10 * s);
        ctx.closePath(); ctx.fill();
      }
    }
  }
  ctx.restore();
}

let routeStripCache = null;
function routeStripGradient(ctx, x0, x1) {
  if (routeStripCache) return routeStripCache;
  const strip = ctx.createLinearGradient(x0, 0, x1, 0);
  strip.addColorStop(0, 'rgba(52,120,178,0.75)');
  strip.addColorStop(0.5, 'rgba(106,176,84,0.75)');
  strip.addColorStop(1, 'rgba(248,150,90,0.8)');
  routeStripCache = strip;
  return strip;
}

// Minimap: the whole leg as a chart strip — rings, stars, gate, runway,
// and her little plane crawling along it.
export function drawMinimap(ctx, s) {
  const w = 260, h = 46, x = VIEW.w - 274, y = 82;
  ctx.save();
  ctx.fillStyle = 'rgba(13,22,38,0.78)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,184,77,0.5)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.stroke();
  ctx.fillStyle = 'rgba(246,236,216,0.85)';
  ctx.font = '900 11px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('🗺 ROUTE', x + 10, y + 11);
  const x0 = x + 14, x1 = x + w - 14, midY = y + 30;
  const toX = z => x0 + clamp(z / Math.max(1, s.legLength), 0, 1) * (x1 - x0);
  // sea-to-land strip
  const strip = routeStripGradient(ctx, x0, x1);
  ctx.fillStyle = strip;
  ctx.beginPath(); ctx.roundRect(x0, midY - 7, x1 - x0, 14, 7); ctx.fill();
  // stars collected trail
  for (const st of s.stars) {
    if (st.got) continue;
    ctx.fillStyle = 'rgba(255,220,110,0.95)';
    ctx.beginPath(); ctx.arc(toX(st.z), midY - 10, 2.2, 0, Math.PI * 2); ctx.fill();
  }
  for (const r of s.rings) {
    const rx = toX(r.z);
    ctx.strokeStyle = r.done ? '#5fe8c8' : r.missed ? 'rgba(170,170,180,0.8)' : '#ffbe3c';
    ctx.lineWidth = r.gate ? 3 : 2;
    ctx.beginPath(); ctx.arc(rx, midY, r.gate ? 7.5 : 5, 0, Math.PI * 2); ctx.stroke();
    if (r.gate) drawStar(ctx, rx, midY - 13, 5, s.time * 0.8, 1);
  }
  // runway
  const rwX = toX(s.legLength - 1500);
  ctx.fillStyle = '#f6ecd8';
  ctx.fillRect(rwX - 2, midY - 10, 16, 4);
  ctx.font = '11px "Trebuchet MS", sans-serif';
  ctx.fillText('🏁', rwX + 2, midY + 10);
  // her plane
  const px = toX(s.dist);
  ctx.save();
  ctx.translate(px, midY - 2 + Math.sin(s.time * 5) * 1.6);
  ctx.rotate(0.12);
  ctx.font = '17px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('✈', 0, 0);
  ctx.restore();
  ctx.restore();
}

// Big announcer words that slam in, hold, and fade — arcade style.
export function drawAnnouncer(ctx, a) {
  if (!a || a.t > 1.6) return;
  const t = a.t;
  const scale = t < 0.16 ? 0.4 + (t / 0.16) * 0.78 : 1.18 - Math.min(0.18, (t - 0.16) * 0.5);
  const alpha = t > 1.15 ? clamp(1 - (t - 1.15) / 0.45, 0, 1) : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(VIEW.w / 2, 258);
  ctx.rotate(-0.03);
  ctx.scale(scale, scale);
  ctx.font = '900 52px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(14,20,36,0.88)';
  ctx.strokeText(a.text, 0, 0);
  const g = ctx.createLinearGradient(0, -34, 0, 34);
  g.addColorStop(0, '#fff3c4');
  g.addColorStop(0.55, a.color || '#ffb84d');
  g.addColorStop(1, '#e06a1e');
  ctx.fillStyle = g;
  ctx.fillText(a.text, 0, 0);
  if (a.sub) {
    ctx.font = '800 19px "Trebuchet MS", Verdana, sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeText(a.sub, 0, 42);
    ctx.fillStyle = '#f6ecd8';
    ctx.fillText(a.sub, 0, 42);
  }
  ctx.restore();
}
