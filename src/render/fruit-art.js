import { TAU } from '../core/geometry.js';

// Procedural fruit art. Each function draws centred on the origin; the caller
// handles translation and rotation.

/** The whole, uncut fruit skin. */
export function drawFruitBody(ctx, def, r, time = 0, glow = true) {
  if (def.glow && glow) drawGlow(ctx, def.glow, r, time);

  const body = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.08, 0, 0, r * 1.05);
  body.addColorStop(0, def.skin[0]);
  body.addColorStop(1, def.skin[1]);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();

  ctx.save();
  ctx.clip();
  if (def.stripes) drawStripes(ctx, r);
  if (def.scales) drawScales(ctx, def, r);
  if (def.pores) drawPores(ctx, r);
  if (def.frost) drawFrost(ctx, r);
  if (def.star) drawStar(ctx, r * 0.55, 'rgba(255,255,255,0.75)');
  ctx.restore();

  // Rim light on the shadow side and a glossy highlight on the lit side.
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = r * 0.06;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.95, 0.15 * Math.PI, 0.75 * Math.PI);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.38)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.36, -r * 0.42, r * 0.26, r * 0.14, -0.6, 0, TAU);
  ctx.fill();

  if (def.stem) drawStem(ctx, r);
  if (def.leaf) drawLeaf(ctx, r);
}

/** The flat face revealed by a cut, seen slightly edge-on. */
export function drawCutFace(ctx, def, r) {
  const rx = r * 0.96;
  const ry = r * 0.3;

  ctx.fillStyle = def.rind;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
  ctx.fill();

  const flesh = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  flesh.addColorStop(0, lighten(def.flesh));
  flesh.addColorStop(1, def.flesh);
  ctx.fillStyle = flesh;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.88, ry * 0.8, 0, 0, TAU);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.88, ry * 0.8, 0, 0, TAU);
  ctx.clip();
  switch (def.detail) {
    case 'segments': {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = Math.max(1, r * 0.03);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * rx, Math.sin(a) * ry);
        ctx.stroke();
      }
      break;
    }
    case 'seeds': {
      ctx.fillStyle = def.id === 'melon' ? '#1b1b1b' : '#5a3510';
      const n = def.id === 'melon' ? 9 : 5;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + 0.3;
        const d = def.id === 'melon' ? 0.55 : 0.3;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * rx * d, Math.sin(a) * ry * d, r * 0.05, r * 0.025, a, 0, TAU);
        ctx.fill();
      }
      break;
    }
    case 'pit':
      ctx.fillStyle = '#8a4b1c';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.3, ry * 0.42, 0, 0, TAU);
      ctx.fill();
      break;
    case 'speckle': {
      ctx.fillStyle = '#1a1a1a';
      for (let i = 0; i < 26; i++) {
        // Deterministic scatter so the seeds do not shimmer between frames.
        const a = i * 2.399;
        const d = Math.sqrt((i + 0.5) / 26) * 0.85;
        ctx.fillRect(Math.cos(a) * rx * d, Math.sin(a) * ry * d, r * 0.035, r * 0.02);
      }
      break;
    }
  }
  ctx.restore();
}

/** Bomb: dark metal sphere, fuse and a flickering spark. */
export function drawBomb(ctx, r, time) {
  const pulse = 0.5 + 0.5 * Math.sin(time * 10);

  // Red danger halo, so bombs read instantly even in peripheral vision.
  const halo = ctx.createRadialGradient(0, 0, r * 0.8, 0, 0, r * 1.6);
  halo.addColorStop(0, `rgba(255,40,70,${0.25 + pulse * 0.25})`);
  halo.addColorStop(1, 'rgba(255,40,70,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.6, 0, TAU);
  ctx.fill();

  const body = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
  body.addColorStop(0, '#5b6178');
  body.addColorStop(1, '#0b0c14');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,60,90,0.85)';
  ctx.lineWidth = r * 0.09;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.6, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-r * 0.3, -r * 0.3);
  ctx.lineTo(r * 0.3, r * 0.3);
  ctx.moveTo(r * 0.3, -r * 0.3);
  ctx.lineTo(-r * 0.3, r * 0.3);
  ctx.stroke();

  ctx.fillStyle = '#3a3f52';
  ctx.fillRect(-r * 0.22, -r * 1.12, r * 0.44, r * 0.25);

  ctx.strokeStyle = '#c9a46a';
  ctx.lineWidth = r * 0.08;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.1);
  ctx.quadraticCurveTo(r * 0.25, -r * 1.5, r * 0.5, -r * 1.4);
  ctx.stroke();

  const sparkR = r * (0.18 + pulse * 0.14);
  const spark = ctx.createRadialGradient(r * 0.5, -r * 1.4, 0, r * 0.5, -r * 1.4, sparkR * 2);
  spark.addColorStop(0, '#fffbe0');
  spark.addColorStop(0.4, '#ffb020');
  spark.addColorStop(1, 'rgba(255,80,0,0)');
  ctx.fillStyle = spark;
  ctx.beginPath();
  ctx.arc(r * 0.5, -r * 1.4, sparkR * 2, 0, TAU);
  ctx.fill();
}

function drawGlow(ctx, color, r, time) {
  const pulse = 0.75 + 0.25 * Math.sin(time * 6);
  const g = ctx.createRadialGradient(0, 0, r * 0.7, 0, 0, r * 1.9 * pulse);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = 0.8;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.9, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawFrost(ctx, r) {
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = r * 0.06;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const ex = Math.cos(a) * r * 0.62;
    const ey = Math.sin(a) * r * 0.62;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(ex, ey);
    // Little side branches make it read as a snowflake.
    for (const side of [-1, 1]) {
      const bx = Math.cos(a) * r * 0.4;
      const by = Math.sin(a) * r * 0.4;
      const ba = a + side * 0.7;
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(ba) * r * 0.18, by + Math.sin(ba) * r * 0.18);
    }
    ctx.stroke();
  }
}

/** Four-point sparkle. Also used by the effects layer. */
export function drawStar(ctx, size, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU - Math.PI / 2;
    const d = i % 2 === 0 ? size : size * 0.28;
    ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  ctx.closePath();
  ctx.fill();
}

function drawStripes(ctx, r) {
  ctx.strokeStyle = 'rgba(8,60,24,0.55)';
  ctx.lineWidth = r * 0.12;
  for (let i = -3; i <= 3; i++) {
    const x = i * r * 0.32;
    ctx.beginPath();
    ctx.moveTo(x, -r);
    ctx.bezierCurveTo(x + r * 0.12, -r * 0.4, x - r * 0.12, r * 0.4, x, r);
    ctx.stroke();
  }
}

function drawScales(ctx, def, r) {
  ctx.fillStyle = 'rgba(120,230,90,0.85)';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    const x = Math.cos(a) * r * 0.62;
    const y = Math.sin(a) * r * 0.62;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(-r * 0.12, 0);
    ctx.quadraticCurveTo(0, -r * 0.32, r * 0.12, 0);
    ctx.fill();
    ctx.restore();
  }
}

function drawPores(ctx, r) {
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let i = 0; i < 30; i++) {
    const a = i * 2.399;
    const d = Math.sqrt((i + 0.5) / 30) * r * 0.9;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * d, Math.sin(a) * d, r * 0.025, 0, TAU);
    ctx.fill();
  }
}

function drawStem(ctx, r) {
  ctx.strokeStyle = '#5b3a1a';
  ctx.lineWidth = r * 0.08;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.85);
  ctx.quadraticCurveTo(r * 0.05, -r * 1.1, r * 0.15, -r * 1.2);
  ctx.stroke();
}

function drawLeaf(ctx, r) {
  ctx.fillStyle = '#3fae49';
  ctx.beginPath();
  ctx.moveTo(r * 0.05, -r * 0.9);
  ctx.quadraticCurveTo(r * 0.45, -r * 1.25, r * 0.6, -r * 0.95);
  ctx.quadraticCurveTo(r * 0.35, -r * 0.8, r * 0.05, -r * 0.9);
  ctx.fill();
}

function lighten(hex) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c) => Math.round(c + (255 - c) * 0.35);
  const r = mix((n >> 16) & 255);
  const g = mix((n >> 8) & 255);
  const b = mix(n & 255);
  return `rgb(${r},${g},${b})`;
}
