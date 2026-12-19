// plane.js — the mail plane herself, seen from the chase camera: a cream
// and ember-red monoplane with a spinning prop, banking wings, a glass
// canopy with the pilot inside, and a mail sack slung under the fuselage.

function clampAileron(bank) {
  return Math.max(-1, Math.min(1, bank * 1.6));
}

export const LIVERIES = [
  { name: 'Ember Red', main: '#c8402e', dark: '#9c2f21', accent: '#1f6f78' },
  { name: 'Harbour Teal', main: '#177e89', dark: '#0f5a63', accent: '#e8b23c' },
  { name: 'Postal Blue', main: '#2c5f9e', dark: '#1e4472', accent: '#c8402e' },
  { name: 'Meadow Green', main: '#3d8b4f', dark: '#2a6538', accent: '#e8b23c' },
  { name: 'Dusk Violet', main: '#7a4a9e', dark: '#58336f', accent: '#ffb84d' },
  { name: 'Sunbeam Gold', main: '#e0a51f', dark: '#b37f10', accent: '#1f6f78' },
];

export function drawPlane(ctx, x, y, bank, pitch, propAngle, scale = 1, damaged = 0, time = 0, livery = LIVERIES[0]) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(bank);
  ctx.scale(scale, scale * (1 - Math.abs(pitch) * 0.12));

  // Soft shadow of the wings on the air below.
  ctx.fillStyle = 'rgba(20,30,50,0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 118, 190, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  const cream = '#f6ecd8';
  const creamShade = '#e2d2b2';
  const red = livery.main;
  const redDark = livery.dark;
  const teal = livery.accent;

  // Tailplane and fin, behind the fuselage from this angle.
  ctx.fillStyle = redDark;
  ctx.beginPath();
  ctx.moveTo(-86, 26); ctx.lineTo(-18, 8); ctx.lineTo(18, 8); ctx.lineTo(86, 26);
  ctx.lineTo(78, 38); ctx.lineTo(-78, 38);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.moveTo(-7, 22); ctx.quadraticCurveTo(-9, -34, 0, -52);
  ctx.quadraticCurveTo(11, -36, 9, 22);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = cream;
  ctx.beginPath();
  ctx.moveTo(-4, -18); ctx.quadraticCurveTo(0, -40, 4, -18);
  ctx.lineTo(4, 8); ctx.lineTo(-4, 8);
  ctx.closePath(); ctx.fill();

  // Main wing: one long tapered plank with rounded tips and red ends.
  const wingGrad = ctx.createLinearGradient(0, -16, 0, 30);
  wingGrad.addColorStop(0, cream);
  wingGrad.addColorStop(1, creamShade);
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-238, 6);
  ctx.quadraticCurveTo(-244, -12, -222, -14);
  ctx.lineTo(-40, -20);
  ctx.lineTo(40, -20);
  ctx.lineTo(222, -14);
  ctx.quadraticCurveTo(244, -12, 238, 6);
  ctx.quadraticCurveTo(120, 22, 0, 20);
  ctx.quadraticCurveTo(-120, 22, -238, 6);
  ctx.closePath(); ctx.fill();
  // Wing tips and aileron lines.
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.moveTo(-238, 6); ctx.quadraticCurveTo(-244, -12, -222, -14);
  ctx.lineTo(-186, -15); ctx.quadraticCurveTo(-196, 8, -188, 13);
  ctx.quadraticCurveTo(-216, 12, -238, 6);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(238, 6); ctx.quadraticCurveTo(244, -12, 222, -14);
  ctx.lineTo(186, -15); ctx.quadraticCurveTo(196, 8, 188, 13);
  ctx.quadraticCurveTo(216, 12, 238, 6);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(120,96,64,0.55)';
  ctx.lineWidth = 2;
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sx * 120, -17); ctx.quadraticCurveTo(sx * 128, 4, sx * 122, 16);
    ctx.stroke();
    // Ailerons deflect against the bank, the way real ones argue.
    const deflect = clampAileron(bank) * sx;
    ctx.fillStyle = creamShade;
    ctx.beginPath();
    ctx.moveTo(sx * 128, 8 + deflect * 7);
    ctx.lineTo(sx * 184, 6 + deflect * 10);
    ctx.lineTo(sx * 186, 13 + deflect * 10);
    ctx.lineTo(sx * 130, 15 + deflect * 7);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(120,96,64,0.6)';
    ctx.stroke();
    // Roundel on each wing.
    ctx.fillStyle = teal;
    ctx.beginPath(); ctx.arc(sx * 152, 0, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = cream;
    ctx.beginPath(); ctx.arc(sx * 152, 0, 10.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = red;
    ctx.beginPath(); ctx.arc(sx * 152, 0, 5, 0, Math.PI * 2); ctx.fill();
  }

  // Fuselage: a teardrop from tail to engine cowling.
  const bodyGrad = ctx.createLinearGradient(-34, 0, 34, 0);
  bodyGrad.addColorStop(0, creamShade);
  bodyGrad.addColorStop(0.42, cream);
  bodyGrad.addColorStop(1, creamShade);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -96);
  ctx.bezierCurveTo(30, -92, 38, -52, 34, -6);
  ctx.bezierCurveTo(31, 34, 18, 58, 0, 62);
  ctx.bezierCurveTo(-18, 58, -31, 34, -34, -6);
  ctx.bezierCurveTo(-38, -52, -30, -92, 0, -96);
  ctx.closePath(); ctx.fill();
  // Ember cheatline along the spine.
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.moveTo(-6, -94); ctx.quadraticCurveTo(0, -97, 6, -94);
  ctx.quadraticCurveTo(9, -30, 6, 34); ctx.lineTo(-6, 34);
  ctx.quadraticCurveTo(-9, -30, -6, -94);
  ctx.closePath(); ctx.fill();

  // Engine cowling ring at the nose.
  ctx.fillStyle = teal;
  ctx.beginPath(); ctx.ellipse(0, -92, 27, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#174f57';
  ctx.beginPath(); ctx.ellipse(0, -94, 19, 10, 0, 0, Math.PI * 2); ctx.fill();

  // Canopy glass with the pilot's helmet and scarf inside.
  const glass = ctx.createLinearGradient(-20, -70, 20, -18);
  glass.addColorStop(0, 'rgba(190,228,248,0.95)');
  glass.addColorStop(0.55, 'rgba(110,170,214,0.9)');
  glass.addColorStop(1, 'rgba(70,120,170,0.92)');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-21, -16);
  ctx.bezierCurveTo(-23, -52, -12, -72, 0, -73);
  ctx.bezierCurveTo(12, -72, 23, -52, 21, -16);
  ctx.quadraticCurveTo(0, -8, -21, -16);
  ctx.closePath(); ctx.fill();
  // Pilot: brown helmet, goggles strap, cream scarf streaming back.
  ctx.fillStyle = '#7a4a2c';
  ctx.beginPath(); ctx.arc(0, -44, 11.5, Math.PI, 0); ctx.fill();
  ctx.fillRect(-11.5, -44, 23, 5);
  ctx.fillStyle = '#f2c894';
  ctx.beginPath(); ctx.arc(0, -38, 8.5, 0, Math.PI); ctx.fill();
  ctx.strokeStyle = '#3c2c20';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-11, -46); ctx.lineTo(11, -46); ctx.stroke();
  // The scarf streams and flutters in the slipstream.
  const flutter = Math.sin(time * 13) * 4 + Math.sin(time * 23 + 1) * 2;
  ctx.fillStyle = '#f6ecd8';
  ctx.beginPath();
  ctx.moveTo(-6, -30);
  ctx.quadraticCurveTo(-18 + flutter, -12, -12 + flutter * 1.6, 8 + Math.cos(time * 11) * 3);
  ctx.quadraticCurveTo(-3 + flutter * 0.6, -8, 3, -26);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = red;
  ctx.beginPath();
  ctx.moveTo(-13 + flutter * 1.6, 2 + Math.cos(time * 11) * 3);
  ctx.lineTo(-9 + flutter * 1.6, 9 + Math.cos(time * 11) * 3);
  ctx.lineTo(-5 + flutter, 0);
  ctx.closePath(); ctx.fill();
  // Glass shine.
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.moveTo(-15, -58); ctx.quadraticCurveTo(-6, -68, 2, -69);
  ctx.quadraticCurveTo(-6, -52, -10, -34);
  ctx.quadraticCurveTo(-15, -44, -15, -58);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(60,70,84,0.8)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-21, -16);
  ctx.bezierCurveTo(-23, -52, -12, -72, 0, -73);
  ctx.bezierCurveTo(12, -72, 23, -52, 21, -16);
  ctx.stroke();

  // Fixed landing gear with spats, and the mail sack between them.
  for (const sx of [-1, 1]) {
    ctx.strokeStyle = '#5a5148';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(sx * 16, 34); ctx.lineTo(sx * 44, 66); ctx.stroke();
    ctx.fillStyle = red;
    ctx.beginPath(); ctx.ellipse(sx * 47, 72, 13, 19, sx * 0.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2c2c30';
    ctx.beginPath(); ctx.ellipse(sx * 47, 86, 11, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c9c2b2';
    ctx.beginPath(); ctx.arc(sx * 47, 86, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#b98d54';
  ctx.beginPath();
  ctx.moveTo(-17, 40); ctx.quadraticCurveTo(0, 30, 17, 40);
  ctx.quadraticCurveTo(20, 66, 0, 72);
  ctx.quadraticCurveTo(-20, 66, -17, 40);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#8a6538';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-16, 44); ctx.quadraticCurveTo(0, 52, 16, 44); ctx.stroke();
  ctx.fillStyle = '#f6ecd8';
  ctx.fillRect(-9, 50, 18, 12);
  ctx.strokeStyle = '#8a6538'; ctx.lineWidth = 1.4;
  ctx.strokeRect(-9, 50, 18, 12);
  ctx.beginPath(); ctx.moveTo(-9, 50); ctx.lineTo(0, 58); ctx.lineTo(9, 50); ctx.stroke();

  // Propeller: blurred disc plus two blades at the current angle.
  ctx.fillStyle = 'rgba(230,238,244,0.16)';
  ctx.beginPath(); ctx.ellipse(0, -96, 66, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(240,246,250,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, -96, 66, 15, 0, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 2; i++) {
    const a = propAngle + i * Math.PI;
    const bx = Math.cos(a) * 62, by = -96 + Math.sin(a) * 13;
    ctx.strokeStyle = 'rgba(66,48,36,0.88)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -96); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = '#e8b23c';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(bx * 0.86, -96 + (by + 96) * 0.86); ctx.lineTo(bx, by);
    ctx.stroke();
  }
  ctx.fillStyle = red;
  ctx.beginPath(); ctx.ellipse(0, -96, 8, 6, 0, 0, Math.PI * 2); ctx.fill();

  // Navigation lights: red to port, green to starboard, white strobe aft.
  const strobe = (time % 1.4) < 0.09;
  for (const [lx, col] of [[-240, '255,70,60'], [240, '70,255,140']]) {
    const glow = ctx.createRadialGradient(lx, -2, 1, lx, -2, 20);
    glow.addColorStop(0, `rgba(${col},0.95)`);
    glow.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(lx, -2, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgb(${col})`;
    ctx.beginPath(); ctx.arc(lx, -2, 3.6, 0, Math.PI * 2); ctx.fill();
  }
  if (strobe) {
    const glow = ctx.createRadialGradient(0, 40, 1, 0, 40, 26);
    glow.addColorStop(0, 'rgba(255,255,255,0.95)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 40, 26, 0, Math.PI * 2); ctx.fill();
  }

  // Damage: scorch marks and a wisp of smoke when the hull is hurt.
  if (damaged > 0.35) {
    ctx.fillStyle = 'rgba(40,36,34,0.5)';
    ctx.beginPath(); ctx.ellipse(20, -30, 12, 20, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-150, 2, 26, 8, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// Exhaust puffs and wingtip vapour trails, fed by the main loop.
export function drawTrail(ctx, trail) {
  for (const p of trail) {
    ctx.fillStyle = `rgba(248,250,252,${p.a})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
}
