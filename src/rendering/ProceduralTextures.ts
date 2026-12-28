import * as THREE from 'three';
import type { ArenaDefinition } from '../types/schema';

export interface ArenaTextureSet {
  groundMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  crimsonSplatter: THREE.CanvasTexture;
  groundCrack: THREE.CanvasTexture;
  auraFlame: THREE.CanvasTexture;
}

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(canvas: HTMLCanvasElement, isColor: boolean, repeat: number, maxAniso: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = Math.min(8, maxAniso || 4);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function makeCrimsonSplatterTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;

  // Mancha orgánica central irregular
  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 62);
  grad.addColorStop(0, 'rgba(120, 8, 18, 0.96)');
  grad.addColorStop(0.55, 'rgba(165, 16, 26, 0.85)');
  grad.addColorStop(1, 'rgba(95, 5, 12, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 58, 0, Math.PI * 2);
  ctx.fill();

  // Salpicaduras radiales estilizadas
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2 + Math.sin(i * 9.3) * 0.25;
    const dist = 22 + ((i * 37) % 68);
    const rx = cx + Math.cos(a) * dist;
    const ry = cy + Math.sin(a) * dist;
    const r = 4 + (i % 13) * 1.1;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(95, 6, 12, 0.88)' : 'rgba(185, 22, 32, 0.78)';
    ctx.beginPath();
    ctx.ellipse(rx, ry, r * 1.45, r * 0.85, a, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gotas finas alejadas
  for (let i = 0; i < 22; i++) {
    const a = i * 2.399;
    const dist = 65 + (i % 5) * 11;
    const r = 2.2 + (i % 4) * 1.1;
    ctx.fillStyle = 'rgba(145, 12, 22, 0.8)';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeGroundCrackTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;

  // Sombra interior del impacto
  const pit = ctx.createRadialGradient(cx, cy, 4, cx, cy, 85);
  pit.addColorStop(0, 'rgba(8, 6, 6, 0.9)');
  pit.addColorStop(0.5, 'rgba(16, 12, 10, 0.5)');
  pit.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = pit;
  ctx.beginPath();
  ctx.arc(cx, cy, 88, 0, Math.PI * 2);
  ctx.fill();

  // Grietas radiales ramificadas
  ctx.lineCap = 'round';
  const branches = 9;
  for (let i = 0; i < branches; i++) {
    let a = (i / branches) * Math.PI * 2 + Math.sin(i * 4.7) * 0.2;
    let x = cx;
    let y = cy;
    ctx.strokeStyle = 'rgba(10, 8, 8, 0.96)';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 1; s <= 5; s++) {
      const len = 18 + ((i * 7 + s * 13) % 14);
      a += Math.sin(i * 3.1 + s * 2.3) * 0.4;
      x += Math.cos(a) * len;
      y += Math.sin(a) * len;
      ctx.lineTo(x, y);

      if (s === 2 || s === 3) {
        const subA = a + (s % 2 === 0 ? 0.55 : -0.55);
        ctx.save();
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(subA) * 24, y + Math.sin(subA) * 24);
        ctx.stroke();
        ctx.restore();
        ctx.beginPath();
        ctx.moveTo(x, y);
      }
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeAuraFlameTexture(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  ctx.clearRect(0, 0, size, size);

  // Franjas verticales de energía estilo anime
  for (let i = 0; i < 18; i++) {
    const x = (i / 18) * size;
    const w = 14 + (i % 4) * 6;
    const grad = ctx.createLinearGradient(x, size, x, 0);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.65)');
    grad.addColorStop(0.75, 'rgba(255, 255, 255, 0.22)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x, size);
    ctx.lineTo(x + w * 0.5, (i % 3) * 26);
    ctx.lineTo(x + w, size);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Genera texturas PBR procedurales para cada una de las 6 arenas y decals de combate.
 */
export function createArenaTextures(theme: ArenaDefinition['theme'], baseColor: string, accentColor: string, maxAniso: number): ArenaTextureSet {
  const size = 512;
  const [albedoCanvas, ctx] = makeCanvas(size);
  const [bumpCanvas, bCtx] = makeCanvas(size);

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  if (theme === 'colosseum') {
    const rows = 8;
    const step = size / rows;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (step * 0.5);
      for (let c = -1; c <= rows; c++) {
        const x = c * step + offset;
        const y = r * step;
        const shade = (Math.sin(r * 13.7 + c * 7.3) * 0.5 + 0.5) * 28 - 14;
        ctx.fillStyle = adjustBrightness(baseColor, shade);
        ctx.fillRect(x + 3, y + 3, step - 6, step - 6);
        ctx.strokeStyle = 'rgba(26,18,12,0.52)';
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 1.5, y + 1.5, step - 3, step - 3);
        bCtx.fillStyle = '#a8a8a8';
        bCtx.fillRect(x + 4, y + 4, step - 8, step - 8);
      }
    }
    // Micro-grietas antiguas
    ctx.strokeStyle = 'rgba(30,22,16,0.28)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 16; i++) {
      const sx = (i * 83) % size;
      const sy = (i * 127) % size;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 28, sy + 14);
      ctx.lineTo(sx + 46, sy - 6);
      ctx.stroke();
    }
  } else if (theme === 'ruined_city') {
    for (let i = 0; i < 420; i++) {
      const x = (Math.sin(i * 19.3) * 0.5 + 0.5) * size;
      const y = (Math.cos(i * 31.7) * 0.5 + 0.5) * size;
      const r = 4 + (i % 14);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(20,20,22,0.22)' : 'rgba(130,128,124,0.16)';
      ctx.fillRect(x, y, r, r * 0.8);
      bCtx.fillStyle = i % 2 === 0 ? '#9e9e9e' : '#5e5e5e';
      bCtx.fillRect(x, y, r, r);
    }
    ctx.strokeStyle = 'rgba(10,10,14,0.62)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      const sx = (i * 97) % size;
      const sy = (i * 53) % size;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 48, sy + 24);
      ctx.lineTo(sx + 82, sy + 5);
      ctx.stroke();
    }
  } else if (theme === 'forest') {
    for (let i = 0; i < 550; i++) {
      const x = (Math.sin(i * 12.9) * 0.5 + 0.5) * size;
      const y = (Math.cos(i * 23.1) * 0.5 + 0.5) * size;
      const rad = 6 + (i % 16);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(25,58,34,0.34)' : i % 3 === 1 ? 'rgba(72,96,52,0.24)' : 'rgba(28,38,24,0.28)';
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
      bCtx.fillStyle = i % 2 === 0 ? '#9f9f9f' : '#656565';
      bCtx.beginPath();
      bCtx.arc(x, y, rad * 0.7, 0, Math.PI * 2);
      bCtx.fill();
    }
  } else if (theme === 'desert') {
    for (let y = 0; y < size; y += 6) {
      const wave = Math.sin(y * 0.085) * 14;
      ctx.strokeStyle = y % 12 === 0 ? 'rgba(255,228,175,0.2)' : 'rgba(110,72,36,0.2)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 32) {
        const yy = y + Math.sin((x + wave) * 0.03) * 5;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
      bCtx.strokeStyle = y % 12 === 0 ? '#a2a2a2' : '#5e5e5e';
      bCtx.lineWidth = 4;
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.lineTo(size, y);
      bCtx.stroke();
    }
  } else if (theme === 'inferno') {
    for (let i = 0; i < 280; i++) {
      const x = (Math.sin(i * 15.1) * 0.5 + 0.5) * size;
      const y = (Math.cos(i * 27.3) * 0.5 + 0.5) * size;
      const s = 12 + (i % 24);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(14,8,10,0.52)' : 'rgba(65,38,34,0.36)';
      ctx.fillRect(x, y, s, s);
      bCtx.fillStyle = i % 2 === 0 ? '#454545' : '#a4a4a4';
      bCtx.fillRect(x, y, s, s);
    }
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 3.5;
    ctx.shadowColor = '#ff5500';
    ctx.shadowBlur = 12;
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      let x = (i * 89) % size;
      let y = (i * 61) % size;
      ctx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += Math.sin(i * 3 + s * 2.1) * 48;
        y += Math.cos(i * 2 + s * 1.7) * 44;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  } else {
    const r = 36;
    const dx = r * 1.5;
    const dy = r * Math.sqrt(3);
    ctx.strokeStyle = accentColor;
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = 2;
    for (let row = -1; row < size / dy + 2; row++) {
      for (let col = -1; col < size / dx + 2; col++) {
        const cx = col * dx;
        const cy = row * dy + (col % 2 === 0 ? 0 : dy / 2);
        drawHex(ctx, cx, cy, r - 2);
        ctx.stroke();
        bCtx.strokeStyle = '#333333';
        bCtx.lineWidth = 4;
        drawHex(bCtx, cx, cy, r - 2);
        bCtx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  // Ruido sutil de grano cinematográfico para profundidad PBR
  for (let i = 0; i < 900; i++) {
    const nx = (Math.sin(i * 78.233) * 0.5 + 0.5) * size;
    const ny = (Math.cos(i * 45.164) * 0.5 + 0.5) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.055)';
    ctx.fillRect(nx, ny, 3, 3);
  }

  // Sombra de contacto radial suave
  const [shadowCanvas, sCtx] = makeCanvas(128);
  const grad = sCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.32)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);

  return {
    groundMap: configureTexture(albedoCanvas, true, 5, maxAniso),
    bumpMap: configureTexture(bumpCanvas, false, 5, maxAniso),
    contactShadow,
    crimsonSplatter: makeCrimsonSplatterTexture(),
    groundCrack: makeGroundCrackTexture(),
    auraFlame: makeAuraFlameTexture(),
  };
}

function drawHex(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function adjustBrightness(hex: string, delta: number): string {
  const c = new THREE.Color(hex);
  const shift = delta / 255;
  c.r = THREE.MathUtils.clamp(c.r + shift, 0, 1);
  c.g = THREE.MathUtils.clamp(c.g + shift, 0, 1);
  c.b = THREE.MathUtils.clamp(c.b + shift, 0, 1);
  return `#${c.getHexString()}`;
}
