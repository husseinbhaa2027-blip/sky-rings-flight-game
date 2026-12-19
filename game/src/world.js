// world.js — the Ember Isles themselves: sky, sun, sea, patchwork fields,
// a winding river, pine woods, harbour town and the runway strip.
// Everything is drawn in a painterly pseudo-3D chase view: the horizon sits
// high, ground rows rush toward the camera, and distant things shrink.

export const VIEW = { w: 1280, h: 720, horizon: 300 };

export function lerp(a, b, t) { return a + (b - a) * t; }
export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
export function mixColor(c1, c2, t) {
  return [0, 1, 2].map(i => Math.round(lerp(c1[i], c2[i], t)));
}
export function css(c, a = 1) { return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }

// Deterministic pseudo-random from an integer seed, so the islands are the
// same every sortie and screenshots are reproducible.
export function hash(n) {
  let x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// Day palettes: [skyTop, skyLow, sea, fieldA, fieldB, hill, sun]
const PALETTES = [
  [[74, 144, 217], [196, 228, 245], [52, 120, 178], [106, 176, 84], [84, 152, 70], [70, 128, 92], [255, 244, 190]],
  [[70, 116, 196], [250, 196, 130], [44, 96, 158], [112, 168, 80], [88, 140, 66], [64, 112, 84], [255, 214, 140]],
  [[44, 52, 110], [248, 128, 84], [36, 62, 116], [84, 128, 70], [64, 106, 58], [46, 82, 70], [255, 150, 80]],
];

export function paletteAt(dusk) {
  const t = clamp(dusk, 0, 1) * (PALETTES.length - 1);
  const i = Math.min(PALETTES.length - 2, Math.floor(t));
  const f = t - i;
  return PALETTES[i].map((c, k) => mixColor(c, PALETTES[i + 1][k], f));
}

export function drawSky(ctx, pal, dusk, camX) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.horizon + 60);
  g.addColorStop(0, css(pal[0]));
  g.addColorStop(1, css(pal[1]));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, VIEW.horizon + 24);

  // Sun, sinking and reddening as dusk deepens.
  const sunX = 980 - camX * 30;
  const sunY = 96 + dusk * 168;
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
  glow.addColorStop(0, css(pal[6], 0.95));
  glow.addColorStop(0.25, css(pal[6], 0.45));
  glow.addColorStop(1, css(pal[6], 0));
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = css(pal[6]);
  ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, Math.PI * 2); ctx.fill();

  // Flat-bottomed storybook clouds drifting with parallax.
  ctx.fillStyle = css(mixColor([255, 255, 255], [255, 190, 160], dusk), 0.92);
  for (let i = 0; i < 9; i++) {
    const cx = ((hash(i * 7 + 1) * 1500 - camX * (14 + i * 3)) % 1500 + 1500) % 1500 - 110;
    const cy = 44 + hash(i * 13 + 2) * 150;
    const s = 0.6 + hash(i * 3 + 5) * 0.9;
    cloud(ctx, cx, cy, s);
  }
}

function cloud(ctx, x, y, s) {
  ctx.beginPath();
  ctx.ellipse(x, y, 62 * s, 20 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x - 38 * s, y + 6 * s, 40 * s, 15 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 42 * s, y + 5 * s, 44 * s, 16 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 2 * s, y - 14 * s, 38 * s, 17 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

// Layered mountain silhouettes on the horizon.
export function drawMountains(ctx, pal, camX, dusk) {
  const layers = [
    { base: VIEW.horizon + 6, amp: 92, col: mixColor(pal[5], pal[1], 0.55), par: 18, seed: 41 },
    { base: VIEW.horizon + 16, amp: 64, col: mixColor(pal[5], pal[1], 0.28), par: 34, seed: 97 },
    { base: VIEW.horizon + 30, amp: 40, col: pal[5], par: 58, seed: 13 },
  ];
  for (const L of layers) {
    ctx.fillStyle = css(L.col);
    ctx.beginPath();
    ctx.moveTo(-20, L.base);
    for (let x = -20; x <= VIEW.w + 20; x += 16) {
      const wx = x + camX * L.par;
      const h = Math.abs(Math.sin(wx * 0.004 + L.seed)) * L.amp
              + Math.sin(wx * 0.013 + L.seed * 2) * L.amp * 0.28;
      ctx.lineTo(x, L.base - h);
    }
    ctx.lineTo(VIEW.w + 20, L.base);
    ctx.closePath();
    ctx.fill();
    // Snowy caps catch the light on the far layer.
    if (L.seed === 41) {
      ctx.fillStyle = css(mixColor([255, 255, 255], [255, 200, 170], dusk), 0.85);
      for (let x = 30; x < VIEW.w; x += 148) {
        const wx = x + camX * L.par;
        const h = Math.abs(Math.sin(wx * 0.004 + L.seed)) * L.amp;
        if (h > L.amp * 0.72) {
          ctx.beginPath();
          ctx.moveTo(x - 15, L.base - h + 17);
          ctx.lineTo(x, L.base - h - 2);
          ctx.lineTo(x + 15, L.base - h + 17);
          ctx.lineTo(x + 5, L.base - h + 11);
          ctx.lineTo(x - 4, L.base - h + 14);
          ctx.closePath(); ctx.fill();
        }
      }
    }
  }
}

// Project a world point to screen. z is metres ahead of the camera,
// x is metres right of the flight line, y is metres above the ground.
export function project(x, y, z, cam) {
  const scale = 620 / Math.max(6, z);
  return {
    x: VIEW.w / 2 + (x - cam.x) * scale,
    y: VIEW.horizon + (cam.alt - y) * scale * 0.62 + 90,
    s: scale,
  };
}

// The ground: perspective rows of patchwork fields with a river and road
// winding through, drawn far-to-near so nearer rows overlap correctly.
export function drawGround(ctx, pal, cam, dist) {
  ctx.fillStyle = css(mixColor(pal[4], pal[1], 0.35));
  ctx.fillRect(0, VIEW.horizon + 18, VIEW.w, VIEW.h - VIEW.horizon);
  const rows = 26;
  for (let r = rows - 1; r >= 0; r--) {
    const zFar = 60 + Math.pow(r + 1, 2.05) * 14;
    const zNear = 60 + Math.pow(r, 2.05) * 14;
    const segFar = Math.floor((dist + zFar) / 220);
    const segNear = Math.floor((dist + zNear) / 220);
    const yFar = VIEW.horizon + 90 + (cam.alt) * (620 / zFar) * 0.62;
    const yNear = VIEW.horizon + 90 + (cam.alt) * (620 / zNear) * 0.62;
    if (yNear < VIEW.horizon) continue;

    // Field strips across the width, alternating greens and gold.
    const cols = 15;
    for (let c = 0; c < cols; c++) {
      const wx = (c - (cols - 1) / 2) * 260;
      const pFarL = project(wx - 130, 0, zFar, cam);
      const pFarR = project(wx + 130, 0, zFar, cam);
      const pNearL = project(wx - 130, 0, zNear, cam);
      const pNearR = project(wx + 130, 0, zNear, cam);
      const pick = hash(segFar * 31 + c * 7);
      let col = (segFar + c) % 2 === 0 ? pal[3] : pal[4];
      if (pick > 0.82) col = mixColor([222, 190, 96], pal[3], 0.25); // wheat
      if (pick < 0.1) col = mixColor(pal[4], [46, 96, 54], 0.5);      // woodland
      const shade = clamp(1 - r / (rows * 1.7), 0.55, 1);
      ctx.fillStyle = css(mixColor(col, pal[1], 1 - shade));
      ctx.beginPath();
      ctx.moveTo(pFarL.x, yFar); ctx.lineTo(pFarR.x, yFar);
      ctx.lineTo(pNearR.x, yNear); ctx.lineTo(pNearL.x, yNear);
      ctx.closePath(); ctx.fill();
    }

    // River: a blue ribbon whose centre meanders with distance.
    const riverX = z => Math.sin((dist + z) * 0.0016) * 420 - 260;
    const rFar = project(riverX(zFar), 0, zFar, cam);
    const rNear = project(riverX(zNear), 0, zNear, cam);
    const wFar = 46 * (620 / zFar), wNear = 46 * (620 / zNear);
    ctx.fillStyle = css(mixColor(pal[2], pal[1], clamp(r / rows, 0, 0.5)));
    ctx.beginPath();
    ctx.moveTo(rFar.x - wFar, yFar); ctx.lineTo(rFar.x + wFar, yFar);
    ctx.lineTo(rNear.x + wNear, yNear); ctx.lineTo(rNear.x - wNear, yNear);
    ctx.closePath(); ctx.fill();
    // Sun glitter on the water.
    ctx.fillStyle = css(pal[6], 0.35);
    ctx.beginPath();
    ctx.moveTo(rFar.x - wFar * 0.25, yFar); ctx.lineTo(rFar.x + wFar * 0.1, yFar);
    ctx.lineTo(rNear.x + wNear * 0.1, yNear); ctx.lineTo(rNear.x - wNear * 0.25, yNear);
    ctx.closePath(); ctx.fill();
    void segNear;
  }

}

// Pine trees, harbour houses and the lighthouse, placed by world segment so
// they stream past at the right speed and scale.
export function drawScenery(ctx, pal, cam, dist, dusk) {
  const items = [];
  const firstSeg = Math.floor(dist / 160);
  for (let seg = firstSeg; seg < firstSeg + 22; seg++) {
    const z = seg * 160 - dist + 160;
    if (z < 40) continue;
    for (let k = 0; k < 3; k++) {
      const h = hash(seg * 17 + k * 101);
      const x = (h - 0.5) * 1900 + (k - 1) * 500;
      if (Math.abs(x) < 190) continue; // keep the flight line clear
      items.push({ z: z + h * 90, x, kind: h > 0.86 ? 'house' : 'pine', seed: seg * 3 + k });
    }
    if (seg % 14 === 6) items.push({ z, x: -760, kind: 'lighthouse', seed: seg });
    if (seg % 9 === 3) items.push({ z, x: 820, kind: 'windmill', seed: seg });
  }
  items.sort((a, b) => b.z - a.z);
  for (const it of items) {
    const p = project(it.x, 0, it.z, cam);
    if (p.x < -160 || p.x > VIEW.w + 160) continue;
    const fog = clamp(it.z / 2600, 0, 0.75);
    if (it.kind === 'pine') drawPine(ctx, p, pal, fog, it.seed);
    else if (it.kind === 'house') drawHouse(ctx, p, pal, fog, dusk, it.seed);
    else if (it.kind === 'lighthouse') drawLighthouse(ctx, p, pal, fog, dusk);
    else drawWindmill(ctx, p, pal, fog, dist);
  }
}

function fogged(col, pal, fog) { return css(mixColor(col, pal[1], fog)); }

function drawPine(ctx, p, pal, fog, seed) {
  const hgt = (46 + hash(seed) * 30) * p.s * 0.16;
  if (hgt < 3) return;
  ctx.fillStyle = fogged([96, 66, 44], pal, fog);
  ctx.fillRect(p.x - hgt * 0.04, p.y - hgt * 0.18, hgt * 0.08, hgt * 0.18);
  ctx.fillStyle = fogged([38, 102, 58], pal, fog);
  for (let i = 0; i < 3; i++) {
    const w = hgt * (0.52 - i * 0.13);
    const yBase = p.y - hgt * (0.14 + i * 0.26);
    ctx.beginPath();
    ctx.moveTo(p.x - w / 2, yBase);
    ctx.lineTo(p.x, yBase - hgt * 0.42);
    ctx.lineTo(p.x + w / 2, yBase);
    ctx.closePath(); ctx.fill();
  }
}

function drawHouse(ctx, p, pal, fog, dusk, seed) {
  const w = 54 * p.s * 0.16, h = 34 * p.s * 0.16;
  if (w < 4) return;
  const walls = [[245, 238, 220], [250, 220, 190], [225, 235, 245]][seed % 3];
  ctx.fillStyle = fogged(walls, pal, fog);
  ctx.fillRect(p.x - w / 2, p.y - h, w, h);
  ctx.fillStyle = fogged([176, 72, 56], pal, fog);
  ctx.beginPath();
  ctx.moveTo(p.x - w * 0.62, p.y - h);
  ctx.lineTo(p.x, p.y - h * 1.65);
  ctx.lineTo(p.x + w * 0.62, p.y - h);
  ctx.closePath(); ctx.fill();
  // Windows light up as dusk falls.
  ctx.fillStyle = dusk > 0.35 ? 'rgba(255,196,92,0.95)' : fogged([90, 120, 150], pal, fog);
  ctx.fillRect(p.x - w * 0.3, p.y - h * 0.68, w * 0.18, h * 0.3);
  ctx.fillRect(p.x + w * 0.12, p.y - h * 0.68, w * 0.18, h * 0.3);
}

function drawLighthouse(ctx, p, pal, fog, dusk) {
  const h = 150 * p.s * 0.16, w = 30 * p.s * 0.16;
  if (h < 8) return;
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = fogged(i % 2 ? [214, 64, 52] : [248, 246, 240], pal, fog);
    const y0 = p.y - (h / 4) * (i + 1), y1 = p.y - (h / 4) * i;
    const w0 = w * (1 - i * 0.13), w1 = w * (1 - (i - 1) * 0.13);
    ctx.beginPath();
    ctx.moveTo(p.x - w1 / 2, y1); ctx.lineTo(p.x + w1 / 2, y1);
    ctx.lineTo(p.x + w0 / 2, y0); ctx.lineTo(p.x - w0 / 2, y0);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = fogged([40, 44, 58], pal, fog);
  ctx.fillRect(p.x - w * 0.34, p.y - h - h * 0.1, w * 0.68, h * 0.1);
  if (dusk > 0.25) {
    const beam = ctx.createLinearGradient(p.x, p.y - h, p.x + h * 2.4, p.y - h);
    beam.addColorStop(0, 'rgba(255,230,160,0.5)');
    beam.addColorStop(1, 'rgba(255,230,160,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - h - 2);
    ctx.lineTo(p.x + h * 2.4, p.y - h - h * 0.34);
    ctx.lineTo(p.x + h * 2.4, p.y - h + h * 0.3);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,226,150,0.95)';
  ctx.beginPath(); ctx.arc(p.x, p.y - h - h * 0.05, Math.max(2, w * 0.16), 0, Math.PI * 2); ctx.fill();
}

function drawWindmill(ctx, p, pal, fog, dist) {
  const h = 96 * p.s * 0.16;
  if (h < 8) return;
  ctx.fillStyle = fogged([238, 230, 214], pal, fog);
  ctx.beginPath();
  ctx.moveTo(p.x - h * 0.17, p.y); ctx.lineTo(p.x - h * 0.1, p.y - h);
  ctx.lineTo(p.x + h * 0.1, p.y - h); ctx.lineTo(p.x + h * 0.17, p.y);
  ctx.closePath(); ctx.fill();
  const hubY = p.y - h * 1.04;
  const ang = dist * 0.004;
  ctx.strokeStyle = fogged([250, 248, 242], pal, fog);
  ctx.lineWidth = Math.max(1.5, h * 0.045);
  for (let i = 0; i < 4; i++) {
    const a = ang + i * Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(p.x, hubY);
    ctx.lineTo(p.x + Math.cos(a) * h * 0.52, hubY + Math.sin(a) * h * 0.52);
    ctx.stroke();
  }
  ctx.fillStyle = fogged([176, 72, 56], pal, fog);
  ctx.beginPath(); ctx.arc(p.x, hubY, Math.max(2, h * 0.05), 0, Math.PI * 2); ctx.fill();
}

// The home runway, drawn when the sortie nears its end (or at the start).
export function drawRunway(ctx, pal, cam, zStart) {
  const zEnd = zStart + 900;
  if (zEnd < 30) return;
  const corners = [
    project(-46, 0, Math.max(30, zStart), cam),
    project(46, 0, Math.max(30, zStart), cam),
    project(46, 0, zEnd, cam),
    project(-46, 0, zEnd, cam),
  ];
  ctx.fillStyle = '#4a4f58';
  ctx.beginPath();
  corners.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath(); ctx.fill();
  // Threshold stripes and centreline dashes.
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = -3; i <= 3; i++) {
    const a = project(i * 12 - 3, 0, zStart + 26, cam);
    const b = project(i * 12 + 3, 0, zStart + 26, cam);
    const c = project(i * 12 + 3, 0, zStart + 86, cam);
    const d = project(i * 12 - 3, 0, zStart + 86, cam);
    ctx.beginPath();
    [a, b, c, d].forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath(); ctx.fill();
  }
  for (let z = zStart + 130; z < zEnd - 60; z += 110) {
    const a = project(-2.4, 0, z, cam), b = project(2.4, 0, z, cam);
    const c = project(2.4, 0, z + 56, cam), d = project(-2.4, 0, z + 56, cam);
    ctx.beginPath();
    [a, b, c, d].forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath(); ctx.fill();
  }
  // Edge lights, amber and lit.
  for (let z = zStart; z <= zEnd; z += 90) {
    for (const sx of [-52, 52]) {
      const p = project(sx, 0, z, cam);
      ctx.fillStyle = 'rgba(255,190,80,0.95)';
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.s * 0.55, 1.2, 5), 0, Math.PI * 2); ctx.fill();
    }
  }
  void pal;
}
