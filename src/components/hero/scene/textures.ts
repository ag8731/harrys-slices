import * as THREE from 'three';
import { mulberry32 } from '../../../lib/random';

/** Procedural canvas textures, so the placeholder scene needs no image downloads. */

function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return [c, c.getContext('2d')!];
}

function toTexture(c: HTMLCanvasElement, repeat = 1, color = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Butcher-block counter: long planks with grain lines. */
export function woodTexture(base = '#6e4b2e', light = '#8a6240', dark = '#4b3020'): THREE.CanvasTexture {
  const size = 1024;
  const [c, g] = canvas(size);
  const rng = mulberry32(11);
  const plank = size / 6;
  for (let p = 0; p < 6; p++) {
    const tint = rng() * 0.25;
    g.fillStyle = base;
    g.fillRect(0, p * plank, size, plank);
    g.fillStyle = `rgba(255,220,170,${tint * 0.25})`;
    g.fillRect(0, p * plank, size, plank);
    for (let l = 0; l < 70; l++) {
      const y0 = p * plank + rng() * plank;
      g.strokeStyle = rng() > 0.5 ? light : dark;
      g.globalAlpha = 0.08 + rng() * 0.18;
      g.lineWidth = 0.6 + rng() * 2.2;
      g.beginPath();
      g.moveTo(0, y0);
      const amp = 2 + rng() * 5;
      const freq = 0.002 + rng() * 0.01;
      const phase = rng() * 10;
      for (let x = 0; x <= size; x += 16) g.lineTo(x, y0 + Math.sin(x * freq + phase) * amp);
      g.stroke();
    }
    g.globalAlpha = 0.55;
    g.fillStyle = dark;
    g.fillRect(0, p * plank, size, 2);
    g.globalAlpha = 1;
  }
  return toTexture(c, 1);
}

/** Old brick for the oven dome and back wall. */
export function brickTexture(): THREE.CanvasTexture {
  const size = 512;
  const [c, g] = canvas(size);
  const rng = mulberry32(21);
  g.fillStyle = '#4a3c34';
  g.fillRect(0, 0, size, size);
  const rows = 12;
  const h = size / rows;
  const w = h * 2.1;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 ? w / 2 : 0;
    for (let x = -w; x < size + w; x += w) {
      const v = rng();
      const red = 112 + v * 48;
      const green = 66 + v * 30;
      const blue = 50 + v * 22;
      g.fillStyle = `rgb(${red},${green},${blue})`;
      g.fillRect(x + offset + 2, r * h + 2, w - 4, h - 4);
      // soot and wear
      g.fillStyle = `rgba(20,10,5,${rng() * 0.35})`;
      g.fillRect(x + offset + 2, r * h + 2, w - 4, h - 4);
    }
  }
  return toTexture(c, 1);
}

/** Soft scattered flour on the counter (transparent PNG-style). */
export function flourTexture(): THREE.CanvasTexture {
  const size = 512;
  const [c, g] = canvas(size);
  const rng = mulberry32(31);
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,250,240,0.55)');
  grad.addColorStop(0.55, 'rgba(255,250,240,0.25)');
  grad.addColorStop(1, 'rgba(255,250,240,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 1800; i++) {
    const a = rng() * Math.PI * 2;
    const r = (size / 2) * Math.sqrt(rng());
    g.fillStyle = `rgba(255,252,245,${0.1 + rng() * 0.3})`;
    const s = 0.5 + rng() * 1.1;
    g.fillRect(size / 2 + Math.cos(a) * r, size / 2 + Math.sin(a) * r, s, s);
  }
  const t = toTexture(c, 1);
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Round soft dot for particles (flour puffs, steam). */
export function softDotTexture(): THREE.CanvasTexture {
  const size = 64;
  const [c, g] = canvas(size);
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.6)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return toTexture(c, 1);
}
