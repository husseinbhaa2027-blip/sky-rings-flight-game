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
const cssCache = new Map();
export function css(c, a = 1) {
  const key = (c[0] << 16) | (c[1] << 8) | c[2];
  if (a === 1) {
    let v = cssCache.get(key);
    if (!v) { v = `rgb(${c[0]},${c[1]},${c[2]})`; cssCache.set(key, v); }
    return v;
  }
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}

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

// Sky gradient strip + sun-glow sprite, cached per quantized dusk step:
// the big translucent sky repaint becomes two blits.
const skyCache = new Map();
function skyStrip(pal, dusk) {
  const key = Math.round(dusk * 24);
  let spr = skyCache.get(key);
  if (!spr) {
    spr = document.createElement('canvas');
    spr.width = 4; spr.height = VIEW.horizon + 24;
    const g = spr.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, VIEW.horizon + 60);
    grad.addColorStop(0, css(pal[0]));
    grad.addColorStop(1, css(pal[1]));
    g.fillStyle = grad;
    g.fillRect(0, 0, 4, VIEW.horizon + 24);
    if (skyCache.size > 30) skyCache.clear();
    skyCache.set(key, spr);
  }
  return spr;
}
const sunGlowCache = new Map();
function sunGlow(pal, dusk) {
  const key = Math.round(dusk * 24);
  let spr = sunGlowCache.get(key);
  if (!spr) {
    spr = document.createElement('canvas');
    spr.width = spr.height = 400;
    const g = spr.getContext('2d');
    const glow = g.createRadialGradient(200, 200, 8, 200, 200, 190);
    glow.addColorStop(0, css(pal[6], 0.95));
    glow.addColorStop(0.25, css(pal[6], 0.45));
    glow.addColorStop(1, css(pal[6], 0));
    g.fillStyle = glow;
    g.fillRect(0, 0, 400, 400);
    if (sunGlowCache.size > 30) sunGlowCache.clear();
    sunGlowCache.set(key, spr);
  }
  return spr;
}

export function drawSky(ctx, pal, dusk, camX) {
  ctx.drawImage(skyStrip(pal, dusk), 0, 0, VIEW.w, VIEW.horizon + 24);

  // Sun, sinking and reddening as dusk deepens.
  const sunX = 980 - camX * 30;
  const sunY = 96 + dusk * 168;
  ctx.drawImage(sunGlow(pal, dusk), sunX - 200, sunY - 200);
  ctx.fillStyle = css(pal[6]);
  ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, Math.PI * 2); ctx.fill();

  // First stars prick through as the light fails.
  if (dusk > 0.55) {
    const starA = clamp((dusk - 0.55) / 0.45, 0, 1);
    for (let i = 0; i < 90; i++) {
      const sx = hash(i * 17 + 3) * VIEW.w;
      const sy = hash(i * 23 + 8) * 210;
      const tw = 0.55 + 0.45 * Math.sin(i * 3.7 + camX * 2);
      ctx.fillStyle = `rgba(255,248,225,${(starA * tw * 0.9).toFixed(3)})`;
      const r = hash(i * 5) > 0.88 ? 1.9 : 1.1;
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
    }
    // A slim moon climbs opposite the sun.
    const mx = 190 - camX * 12, my = 150 - dusk * 62;
    ctx.fillStyle = `rgba(246,240,220,${(starA * 0.95).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(mx, my, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = css(pal[0], starA);
    ctx.beginPath(); ctx.arc(mx + 9, my - 5, 14.5, 0, Math.PI * 2); ctx.fill();
  }

  // Flat-bottomed storybook clouds drifting with parallax, in two decks:
  // high wisps first, then the puffy low deck with shaded bellies.
  for (let i = 0; i < 7; i++) {
    const cx = ((hash(i * 11 + 4) * 1600 - camX * (7 + i * 2)) % 1600 + 1600) % 1600 - 160;
    const cy = 30 + hash(i * 19 + 1) * 74;
    ctx.fillStyle = css(mixColor([255, 255, 255], [255, 186, 158], dusk), 0.5);
    cloud(ctx, cx, cy, 0.42 + hash(i * 3) * 0.4);
  }
  for (let i = 0; i < 9; i++) {
    const cx = ((hash(i * 7 + 1) * 1500 - camX * (14 + i * 3)) % 1500 + 1500) % 1500 - 110;
    const cy = 44 + hash(i * 13 + 2) * 150;
    const s = 0.6 + hash(i * 3 + 5) * 0.9;
    ctx.fillStyle = css(mixColor([196, 214, 232], [214, 138, 122], dusk), 0.85);
    cloud(ctx, cx, cy + 7 * s, s);
    ctx.fillStyle = css(mixColor([255, 255, 255], [255, 190, 160], dusk), 0.94);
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
export function drawMountains(ctx, pal, camX, dusk, biome = 'isles') {
  const snow = biome === 'snow';
  const city = biome === 'city';
  const layers = [
    { base: VIEW.horizon + 6, amp: snow ? 150 : 92, col: snow ? mixColor([120, 150, 190], pal[1], 0.35) : mixColor(pal[5], pal[1], 0.55), par: 18, seed: 41 },
    { base: VIEW.horizon + 16, amp: snow ? 104 : 64, col: snow ? mixColor([96, 128, 172], pal[1], 0.2) : mixColor(pal[5], pal[1], 0.28), par: 34, seed: 97 },
    { base: VIEW.horizon + 30, amp: snow ? 66 : 40, col: snow ? [78, 108, 150] : pal[5], par: 58, seed: 13 },
  ];
  if (city) {
    // A skyline silhouette instead of hills: towers with lit windows.
    for (const [par, base, col, seed] of [[22, VIEW.horizon + 14, mixColor([52, 64, 96], pal[1], 0.4), 7], [46, VIEW.horizon + 30, [38, 48, 76], 19]]) {
      for (let x = -60; x < VIEW.w + 60; x += 34) {
        const wx = Math.floor((x + camX * par) / 34);
        const h = 34 + hash(wx * 13 + seed) * 118;
        const w = 26 + hash(wx * 7 + seed) * 14;
        ctx.fillStyle = css(col);
        ctx.fillRect(x, base - h, w, h);
        if (hash(wx * 3 + seed) > 0.7) ctx.fillRect(x + w * 0.42, base - h - 12, 3, 12);
        ctx.fillStyle = 'rgba(255,205,110,0.9)';
        for (let wy = base - h + 8; wy < base - 8; wy += 11) {
          for (let wxp = x + 4; wxp < x + w - 4; wxp += 8) {
            if (hash(wx * 101 + wy * 3 + wxp) > 0.55) ctx.fillRect(wxp, wy, 3.4, 4.6);
          }
        }
      }
    }
    return;
  }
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
    // Snowy caps catch the light on the far layer; in the snow biome
    // every layer wears white down to its shoulders.
    if (L.seed === 41 || snow) {
      ctx.fillStyle = css(mixColor([255, 255, 255], [255, 200, 170], dusk), 0.85);
      for (let x = 30; x < VIEW.w; x += 148) {
        const wx = x + camX * L.par;
        const h = Math.abs(Math.sin(wx * 0.004 + L.seed)) * L.amp;
        if (h > L.amp * (snow ? 0.42 : 0.72)) {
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
export function drawGround(ctx, pal, cam, dist, biome = 'isles') {
  const snow = biome === 'snow';
  const city = biome === 'city';
  ctx.fillStyle = css(snow ? mixColor([214, 230, 244], pal[1], 0.3) : city ? mixColor([70, 80, 100], pal[1], 0.3) : mixColor(pal[4], pal[1], 0.35));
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
      // Cull strips wholly off-screen (margin covers bank tilt, shake, FOV kick).
      if (Math.max(pFarR.x, pNearR.x) < -180 || Math.min(pFarL.x, pNearL.x) > VIEW.w + 180) continue;
      const pick = hash(segFar * 31 + c * 7);
      let col = (segFar + c) % 2 === 0 ? pal[3] : pal[4];
      if (pick > 0.86) col = mixColor([222, 190, 96], pal[3], 0.25); // wheat
      else if (pick > 0.78) col = mixColor([150, 128, 196], pal[3], 0.35); // lavender
      else if (pick > 0.7) col = mixColor([146, 104, 72], pal[4], 0.3);   // ploughed
      else if (pick < 0.1) col = mixColor(pal[4], [46, 96, 54], 0.5);      // woodland
      if (snow) {
        // Snowfields: blue-shadowed drifts, frozen ponds, dark pine stands.
        col = (segFar + c) % 2 === 0 ? [232, 240, 248] : [206, 222, 240];
        if (pick > 0.84) col = [168, 200, 228];        // frozen pond
        else if (pick < 0.16) col = [70, 104, 96];     // pine stand
        else if (pick > 0.68) col = [244, 248, 252];   // fresh drift
      } else if (city) {
        // City blocks: rooftops and streets in slate, brick and concrete.
        col = [[88, 96, 112], [104, 92, 88], [76, 86, 104], [96, 102, 96]][Math.floor(pick * 4) % 4];
        if (pick > 0.9) col = [60, 110, 84];           // a pocket park
      }
      const shade = clamp(1 - r / (rows * 1.7), 0.55, 1);
      ctx.fillStyle = css(mixColor(col, pal[1], 1 - shade));
      ctx.beginPath();
      ctx.moveTo(pFarL.x, yFar); ctx.lineTo(pFarR.x, yFar);
      ctx.lineTo(pNearR.x, yNear); ctx.lineTo(pNearL.x, yNear);
      ctx.closePath(); ctx.fill();
      // Crop rows on the near fields: faint stripes converging ahead.
      if (r < 9 && pick >= 0.1) {
        ctx.strokeStyle = css(mixColor(col, [30, 60, 34], 0.35), 0.35);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let sLine = 1; sLine < 5; sLine++) {
          const f = sLine / 5;
          ctx.moveTo(lerp(pFarL.x, pFarR.x, f), yFar);
          ctx.lineTo(lerp(pNearL.x, pNearR.x, f), yNear);
        }
        ctx.stroke();
      }
      // Lit windows stipple the near city blocks at dusk.
      if (city && r < 8) {
        ctx.fillStyle = 'rgba(255,205,110,0.85)';
        for (let wi = 0; wi < 7; wi++) {
          const f = hash(segFar * 57 + c * 19 + wi * 3);
          if (f < 0.45) continue;
          const wxp = lerp(pFarL.x, pNearL.x, wi / 7) + f * (pNearR.x - pNearL.x) * 0.7;
          const wyp = lerp(yFar, yNear, (wi % 3) / 3 + 0.2);
          const ws = clamp(160 / zNear, 1, 4.5);
          ctx.fillRect(wxp, wyp, ws, ws * 1.3);
        }
      }
      // Hedgerow along the left edge of each field (a street in the city,
      // a wind-scoured ridge in the snow).
      ctx.strokeStyle = css(mixColor(city ? [46, 52, 66] : snow ? [176, 198, 224] : [40, 92, 52], pal[1], 1 - shade), 0.8);
      ctx.lineWidth = clamp(90 / zNear, 1, 5);
      ctx.beginPath();
      ctx.moveTo(pFarL.x, yFar); ctx.lineTo(pNearL.x, yNear);
      ctx.stroke();
    }

    // The island ends: sea glittering beyond the outer fields.
    for (const side of [-1, 1]) {
      const coastFar = project(side * 2050, 0, zFar, cam);
      const coastNear = project(side * 2050, 0, zNear, cam);
      const edgeX = side < 0 ? -80 : VIEW.w + 80;
      ctx.fillStyle = css(mixColor(pal[2], pal[1], clamp(r / rows, 0, 0.55)));
      ctx.beginPath();
      ctx.moveTo(coastFar.x, yFar); ctx.lineTo(edgeX, yFar);
      ctx.lineTo(edgeX, yNear); ctx.lineTo(coastNear.x, yNear);
      ctx.closePath(); ctx.fill();
      // Foam line where the fields meet the water.
      ctx.strokeStyle = 'rgba(250,252,248,0.75)';
      ctx.lineWidth = clamp(70 / zNear, 1, 4);
      ctx.beginPath();
      ctx.moveTo(coastFar.x, yFar); ctx.lineTo(coastNear.x, yNear);
      ctx.stroke();
    }

    // A country road winds opposite the river, with a pale centreline.
    const roadX = z => Math.sin((dist + z) * 0.0011 + 2.4) * 380 + 430;
    const rdFar = project(roadX(zFar), 0, zFar, cam);
    const rdNear = project(roadX(zNear), 0, zNear, cam);
    const rwFar = 15 * (620 / zFar), rwNear = 15 * (620 / zNear);
    ctx.fillStyle = css(mixColor([112, 106, 100], pal[1], clamp(r / rows, 0, 0.5)));
    ctx.beginPath();
    ctx.moveTo(rdFar.x - rwFar, yFar); ctx.lineTo(rdFar.x + rwFar, yFar);
    ctx.lineTo(rdNear.x + rwNear, yNear); ctx.lineTo(rdNear.x - rwNear, yNear);
    ctx.closePath(); ctx.fill();
    if (Math.floor((dist + zNear) / 90) % 2 === 0) {
      ctx.fillStyle = 'rgba(250,246,230,0.85)';
      ctx.beginPath();
      ctx.moveTo(rdFar.x - rwFar * 0.12, yFar); ctx.lineTo(rdFar.x + rwFar * 0.12, yFar);
      ctx.lineTo(rdNear.x + rwNear * 0.12, yNear); ctx.lineTo(rdNear.x - rwNear * 0.12, yNear);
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
export function drawScenery(ctx, pal, cam, dist, dusk, biome = 'isles') {
  const snow = biome === 'snow';
  const city = biome === 'city';
  const items = [];
  const firstSeg = Math.floor(dist / 160);
  for (let seg = firstSeg; seg < firstSeg + 22; seg++) {
    const z = seg * 160 - dist + 160;
    if (z < 40) continue;
    for (let k = 0; k < 4; k++) {
      const h = hash(seg * 17 + k * 101);
      const x = (h - 0.5) * 2100 + (k - 1.5) * 460;
      if (Math.abs(x) < 190) continue; // keep the flight line clear
      let kind = h > 0.9 ? 'barn' : h > 0.8 ? 'house' : h > 0.68 ? 'oak'
        : h > 0.6 ? 'hay' : 'pine';
      if (city) kind = h > 0.42 ? 'tower' : h > 0.3 ? 'house' : 'pine';
      else if (snow) kind = h > 0.93 ? 'cabin' : 'pine';
      items.push({ z: z + h * 90, x, kind, seed: seg * 3 + k });
    }
    // A little village gathers now and then: houses around a church tower.
    if (seg % 23 === 11) {
      const vx = seg % 46 === 11 ? -980 : 1020;
      items.push({ z, x: vx, kind: 'church', seed: seg });
      for (let k = 0; k < 5; k++) {
        items.push({
          z: z + (hash(seg + k * 7) - 0.5) * 260,
          x: vx + (hash(seg * 3 + k * 13) - 0.5) * 420,
          kind: 'house', seed: seg * 5 + k,
        });
      }
    }
    // A fishing boat works the river, wherever the river currently is.
    if (seg % 11 === 5) {
      const riverAt = Math.sin((seg * 160) * 0.0016) * 420 - 260;
      items.push({ z, x: riverAt + 30, kind: 'boat', seed: seg });
    }
    if (seg % 14 === 6) items.push({ z, x: -760, kind: 'lighthouse', seed: seg });
    if (seg % 9 === 3) items.push({ z, x: 820, kind: 'windmill', seed: seg });
  }
  items.sort((a, b) => b.z - a.z);
  for (const it of items) {
    const p = project(it.x, 0, it.z, cam);
    if (p.x < -160 || p.x > VIEW.w + 160) continue;
    const fog = clamp(it.z / 2600, 0, 0.75);
    if (it.kind === 'tower') drawTower(ctx, p, pal, fog, dusk, it.seed);
    else if (it.kind === 'cabin') drawCabin(ctx, p, pal, fog, dusk);
    else if (it.kind === 'pine') drawPine(ctx, p, pal, fog, it.seed, snow);
    else if (it.kind === 'house') drawHouse(ctx, p, pal, fog, dusk, it.seed);
    else if (it.kind === 'oak') drawOak(ctx, p, pal, fog, it.seed);
    else if (it.kind === 'barn') drawBarn(ctx, p, pal, fog, it.seed);
    else if (it.kind === 'hay') drawHay(ctx, p, pal, fog, it.seed);
    else if (it.kind === 'church') drawChurch(ctx, p, pal, fog, dusk);
    else if (it.kind === 'boat') drawBoat(ctx, p, pal, fog, dist);
    else if (it.kind === 'lighthouse') drawLighthouse(ctx, p, pal, fog, dusk);
    else drawWindmill(ctx, p, pal, fog, dist);
  }
}

function fogged(col, pal, fog) { return css(mixColor(col, pal[1], fog)); }

function drawPine(ctx, p, pal, fog, seed, snow = false) {
  const hgt = (46 + hash(seed) * 30) * p.s * 0.16;
  if (hgt < 3) return;
  ctx.fillStyle = fogged([96, 66, 44], pal, fog);
  ctx.fillRect(p.x - hgt * 0.04, p.y - hgt * 0.18, hgt * 0.08, hgt * 0.18);
  ctx.fillStyle = fogged(snow ? [44, 92, 84] : [38, 102, 58], pal, fog);
  for (let i = 0; i < 3; i++) {
    const w = hgt * (0.52 - i * 0.13);
    const yBase = p.y - hgt * (0.14 + i * 0.26);
    ctx.beginPath();
    ctx.moveTo(p.x - w / 2, yBase);
    ctx.lineTo(p.x, yBase - hgt * 0.42);
    ctx.lineTo(p.x + w / 2, yBase);
    ctx.closePath(); ctx.fill();
    if (snow) {
      // Snow resting on each bough.
      ctx.fillStyle = fogged([240, 246, 252], pal, fog);
      ctx.beginPath();
      ctx.moveTo(p.x - w * 0.3, yBase - hgt * 0.17);
      ctx.lineTo(p.x, yBase - hgt * 0.42);
      ctx.lineTo(p.x + w * 0.3, yBase - hgt * 0.17);
      ctx.quadraticCurveTo(p.x, yBase - hgt * 0.08, p.x - w * 0.3, yBase - hgt * 0.17);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = fogged([44, 92, 84], pal, fog);
    }
  }
}

// A city tower block: flat roof, water tank, windows lit for the evening.
function drawTower(ctx, p, pal, fog, dusk, seed) {
  const w = (56 + hash(seed) * 30) * p.s * 0.16;
  const h = (120 + hash(seed * 3) * 130) * p.s * 0.16;
  if (w < 5) return;
  const body = [[96, 104, 122], [122, 104, 96], [84, 96, 116]][seed % 3];
  ctx.fillStyle = fogged(body, pal, fog);
  ctx.fillRect(p.x - w / 2, p.y - h, w, h);
  ctx.fillStyle = fogged(mixColor(body, [30, 34, 48], 0.45), pal, fog);
  ctx.fillRect(p.x - w / 2, p.y - h, w, Math.max(2, h * 0.035));
  // Rooftop water tank and a blinking beacon.
  ctx.fillStyle = fogged([140, 96, 64], pal, fog);
  ctx.fillRect(p.x + w * 0.14, p.y - h - h * 0.09, w * 0.24, h * 0.09);
  ctx.fillStyle = 'rgba(255,80,70,0.95)';
  ctx.beginPath(); ctx.arc(p.x - w * 0.3, p.y - h - 3, Math.max(1.4, w * 0.035), 0, Math.PI * 2); ctx.fill();
  const cols = Math.max(2, Math.floor(w / 11));
  const rows = Math.max(3, Math.floor(h / 15));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lit = hash(seed * 31 + r * 7 + c * 13) > (dusk > 0.4 ? 0.42 : 0.78);
      ctx.fillStyle = lit ? 'rgba(255,205,110,0.95)' : fogged([52, 64, 84], pal, fog);
      ctx.fillRect(p.x - w / 2 + 4 + c * (w - 8) / cols, p.y - h + 7 + r * (h - 12) / rows,
        Math.max(1.6, w / cols * 0.5), Math.max(2, h / rows * 0.5));
    }
  }
}

// A snowed-in log cabin, chimney smoking, one window glowing.
function drawCabin(ctx, p, pal, fog, dusk) {
  const w = 62 * p.s * 0.16, h = 36 * p.s * 0.16;
  if (w < 5) return;
  ctx.fillStyle = fogged([122, 88, 58], pal, fog);
  ctx.fillRect(p.x - w / 2, p.y - h, w, h);
  ctx.strokeStyle = fogged([92, 64, 40], pal, fog);
  ctx.lineWidth = Math.max(1, h * 0.05);
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(p.x - w / 2, p.y - h * i / 4);
    ctx.lineTo(p.x + w / 2, p.y - h * i / 4);
    ctx.stroke();
  }
  ctx.fillStyle = fogged([240, 246, 252], pal, fog);
  ctx.beginPath();
  ctx.moveTo(p.x - w * 0.64, p.y - h);
  ctx.lineTo(p.x, p.y - h * 1.7);
  ctx.lineTo(p.x + w * 0.64, p.y - h);
  ctx.quadraticCurveTo(p.x, p.y - h * 1.18, p.x - w * 0.64, p.y - h);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = fogged([96, 92, 90], pal, fog);
  ctx.fillRect(p.x + w * 0.24, p.y - h * 1.62, w * 0.13, h * 0.42);
  ctx.fillStyle = 'rgba(248,250,252,0.75)';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(p.x + w * 0.3 + i * w * 0.07, p.y - h * (1.78 + i * 0.3), w * (0.07 + i * 0.035), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = dusk > 0.3 ? 'rgba(255,196,92,0.95)' : fogged([90, 120, 150], pal, fog);
  ctx.fillRect(p.x - w * 0.14, p.y - h * 0.66, w * 0.24, h * 0.34);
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

// A round-crowned oak, trunk first then three puffs of leaf.
function drawOak(ctx, p, pal, fog, seed) {
  const h = (58 + hash(seed * 3) * 26) * p.s * 0.16;
  if (h < 4) return;
  ctx.fillStyle = fogged([104, 74, 48], pal, fog);
  ctx.beginPath();
  ctx.moveTo(p.x - h * 0.05, p.y);
  ctx.quadraticCurveTo(p.x - h * 0.02, p.y - h * 0.4, p.x - h * 0.16, p.y - h * 0.62);
  ctx.lineTo(p.x - h * 0.08, p.y - h * 0.64);
  ctx.quadraticCurveTo(p.x, p.y - h * 0.44, p.x + h * 0.1, p.y - h * 0.66);
  ctx.lineTo(p.x + h * 0.17, p.y - h * 0.6);
  ctx.quadraticCurveTo(p.x + h * 0.04, p.y - h * 0.38, p.x + h * 0.05, p.y);
  ctx.closePath(); ctx.fill();
  const leaf = hash(seed * 7) > 0.82 ? [196, 128, 52] : [62, 128, 62]; // the odd autumn oak
  ctx.fillStyle = fogged(leaf, pal, fog);
  for (const [dx, dy, r] of [[-0.24, -0.72, 0.3], [0.24, -0.74, 0.32], [0, -0.92, 0.38]]) {
    ctx.beginPath();
    ctx.arc(p.x + dx * h, p.y + dy * h, r * h, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = fogged(mixColor(leaf, [255, 240, 200], 0.28), pal, fog);
  ctx.beginPath();
  ctx.arc(p.x - h * 0.12, p.y - h * 0.98, h * 0.2, 0, Math.PI * 2);
  ctx.fill();
}

// A red barn with a gambrel roof and white cross-braced doors.
function drawBarn(ctx, p, pal, fog, seed) {
  const w = 86 * p.s * 0.16, h = 46 * p.s * 0.16;
  if (w < 5) return;
  ctx.fillStyle = fogged([168, 62, 48], pal, fog);
  ctx.fillRect(p.x - w / 2, p.y - h, w, h);
  ctx.fillStyle = fogged([96, 70, 58], pal, fog);
  ctx.beginPath();
  ctx.moveTo(p.x - w * 0.58, p.y - h);
  ctx.lineTo(p.x - w * 0.3, p.y - h * 1.42);
  ctx.lineTo(p.x + w * 0.3, p.y - h * 1.42);
  ctx.lineTo(p.x + w * 0.58, p.y - h);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = fogged([246, 240, 226], pal, fog);
  ctx.lineWidth = Math.max(1, w * 0.025);
  const dw = w * 0.34, dh = h * 0.72;
  ctx.strokeRect(p.x - dw / 2, p.y - dh, dw, dh);
  ctx.beginPath();
  ctx.moveTo(p.x - dw / 2, p.y - dh); ctx.lineTo(p.x + dw / 2, p.y);
  ctx.moveTo(p.x + dw / 2, p.y - dh); ctx.lineTo(p.x - dw / 2, p.y);
  ctx.stroke();
  void seed;
}

// Round hay bales dotted on the stubble, with spiral wrap lines.
function drawHay(ctx, p, pal, fog, seed) {
  const r = (17 + hash(seed) * 7) * p.s * 0.16;
  if (r < 2.5) return;
  ctx.fillStyle = fogged([226, 196, 110], pal, fog);
  ctx.beginPath(); ctx.arc(p.x, p.y - r * 0.85, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = fogged([186, 152, 78], pal, fog);
  ctx.lineWidth = Math.max(1, r * 0.09);
  for (const f of [0.72, 0.46, 0.22]) {
    ctx.beginPath(); ctx.arc(p.x, p.y - r * 0.85, r * f, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(40,50,30,0.25)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 1, r * 1.05, r * 0.22, 0, 0, Math.PI * 2); ctx.fill();
}

// The village church: stone tower, spire, and a clock that catches dusk.
function drawChurch(ctx, p, pal, fog, dusk) {
  const w = 44 * p.s * 0.16, h = 118 * p.s * 0.16;
  if (h < 9) return;
  ctx.fillStyle = fogged([196, 188, 172], pal, fog);
  ctx.fillRect(p.x - w / 2, p.y - h * 0.72, w, h * 0.72);
  ctx.fillRect(p.x + w * 0.4, p.y - h * 0.4, w * 1.5, h * 0.4); // nave
  ctx.fillStyle = fogged([110, 96, 88], pal, fog);
  ctx.beginPath();
  ctx.moveTo(p.x + w * 0.34, p.y - h * 0.4);
  ctx.lineTo(p.x + w * 1.15, p.y - h * 0.58);
  ctx.lineTo(p.x + w * 1.96, p.y - h * 0.4);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = fogged([74, 84, 96], pal, fog);
  ctx.beginPath();
  ctx.moveTo(p.x - w * 0.62, p.y - h * 0.72);
  ctx.lineTo(p.x, p.y - h);
  ctx.lineTo(p.x + w * 0.62, p.y - h * 0.72);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = dusk > 0.3 ? 'rgba(255,214,130,0.95)' : fogged([240, 238, 228], pal, fog);
  ctx.beginPath(); ctx.arc(p.x, p.y - h * 0.6, w * 0.24, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = fogged([60, 56, 50], pal, fog);
  ctx.lineWidth = Math.max(1, w * 0.04);
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - h * 0.6); ctx.lineTo(p.x, p.y - h * 0.6 - w * 0.16);
  ctx.moveTo(p.x, p.y - h * 0.6); ctx.lineTo(p.x + w * 0.12, p.y - h * 0.6 + w * 0.05);
  ctx.stroke();
}

// A fishing boat on the river, sail up, wake trailing.
function drawBoat(ctx, p, pal, fog, dist) {
  const w = 62 * p.s * 0.16, h = 54 * p.s * 0.16;
  if (w < 5) return;
  const bob = Math.sin(dist * 0.02) * h * 0.05;
  ctx.strokeStyle = 'rgba(250,252,248,0.55)';
  ctx.lineWidth = Math.max(1, w * 0.04);
  ctx.beginPath();
  ctx.moveTo(p.x - w * 0.4, p.y + 2);
  ctx.quadraticCurveTo(p.x, p.y + h * 0.16, p.x + w * 0.55, p.y + 2);
  ctx.stroke();
  ctx.fillStyle = fogged([122, 78, 50], pal, fog);
  ctx.beginPath();
  ctx.moveTo(p.x - w * 0.5, p.y - h * 0.22 + bob);
  ctx.lineTo(p.x + w * 0.5, p.y - h * 0.22 + bob);
  ctx.lineTo(p.x + w * 0.32, p.y + bob);
  ctx.lineTo(p.x - w * 0.32, p.y + bob);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = fogged([80, 60, 42], pal, fog);
  ctx.lineWidth = Math.max(1.2, w * 0.035);
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - h * 0.22 + bob); ctx.lineTo(p.x, p.y - h * 1.25 + bob);
  ctx.stroke();
  ctx.fillStyle = fogged([250, 246, 234], pal, fog);
  ctx.beginPath();
  ctx.moveTo(p.x + w * 0.04, p.y - h * 1.22 + bob);
  ctx.quadraticCurveTo(p.x + w * 0.52, p.y - h * 0.72 + bob, p.x + w * 0.04, p.y - h * 0.3 + bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = fogged([200, 72, 52], pal, fog);
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - h * 1.25 + bob);
  ctx.lineTo(p.x - w * 0.3, p.y - h * 1.13 + bob);
  ctx.lineTo(p.x, p.y - h * 1.04 + bob);
  ctx.closePath(); ctx.fill();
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
