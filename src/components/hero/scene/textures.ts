import * as THREE from 'three';
import { mulberry32, type Rng } from '../../../lib/random';

/**
 * Procedural canvas textures, painted in a flat illustrated style (few colors,
 * bold strokes, no photographic noise) to match the cel-shaded scene.
 */

function canvas(width: number, height = width): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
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

/** A wobbly hand-drawn line across the canvas width. */
function grainStroke(g: CanvasRenderingContext2D, rng: Rng, y0: number, width: number, amp: number) {
  const freq = 0.004 + rng() * 0.008;
  const phase = rng() * 10;
  const start = rng() * width * 0.4 - width * 0.2;
  const end = start + width * (0.5 + rng() * 0.8);
  g.beginPath();
  for (let x = start; x <= end; x += 12) {
    const y = y0 + Math.sin(x * freq + phase) * amp;
    if (x === start) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
}

/** Butcher-block counter: flat planks with a few bold grain strokes and the odd knot. */
export function woodTexture(base = '#9a6a40', light = '#b4824f', dark = '#6e4626'): THREE.CanvasTexture {
  const size = 1024;
  const [c, g] = canvas(size);
  const rng = mulberry32(11);
  const planks = 6;
  const plank = size / planks;
  g.lineCap = 'round';
  for (let p = 0; p < planks; p++) {
    const y = p * plank;
    g.fillStyle = p % 2 ? base : light;
    g.globalAlpha = 1;
    g.fillRect(0, y, size, plank);
    // a lighter band, as if catching the light
    g.fillStyle = light;
    g.globalAlpha = 0.35;
    g.fillRect(0, y + plank * 0.15, size, plank * 0.18);
    // bold grain strokes
    g.strokeStyle = dark;
    for (let l = 0; l < 7; l++) {
      g.globalAlpha = 0.35 + rng() * 0.3;
      g.lineWidth = 2 + rng() * 3;
      grainStroke(g, rng, y + plank * (0.15 + rng() * 0.7), size, 3 + rng() * 6);
    }
    // a knot now and then
    if (rng() > 0.45) {
      const kx = rng() * size;
      const ky = y + plank * (0.3 + rng() * 0.4);
      g.globalAlpha = 0.6;
      g.lineWidth = 3;
      for (let r = 1; r <= 3; r++) {
        g.beginPath();
        g.ellipse(kx, ky, 10 * r, 4 * r, 0, 0, Math.PI * 2);
        g.stroke();
      }
    }
    // the seam between planks
    g.globalAlpha = 0.9;
    g.fillStyle = dark;
    g.fillRect(0, y, size, 4);
  }
  g.globalAlpha = 1;
  return toTexture(c, 1);
}

/** Flat-colored old brick for the oven: three shades, dark mortar, a few lit edges. */
export function brickTexture(): THREE.CanvasTexture {
  const size = 512;
  const [c, g] = canvas(size);
  const rng = mulberry32(21);
  const shades = ['#a34f33', '#b85e3c', '#8f432c', '#c26a45'];
  g.fillStyle = '#3a2620';
  g.fillRect(0, 0, size, size);
  const rows = 12;
  const h = size / rows;
  const w = h * 2.1;
  const gap = 3;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 ? w / 2 : 0;
    for (let x = -w; x < size + w; x += w) {
      const bx = x + offset + gap;
      const by = r * h + gap;
      const bw = w - gap * 2;
      const bh = h - gap * 2;
      g.fillStyle = shades[Math.floor(rng() * shades.length)];
      g.beginPath();
      g.roundRect(bx, by, bw, bh, 3);
      g.fill();
      // painted highlight along the top edge
      g.fillStyle = 'rgba(255,214,170,0.22)';
      g.fillRect(bx + 3, by + 2, bw - 6, 3);
      // the odd sooty or chipped brick
      const roll = rng();
      if (roll < 0.18) {
        g.fillStyle = 'rgba(30,15,10,0.35)';
        g.fillRect(bx, by, bw, bh);
      } else if (roll > 0.9) {
        g.fillStyle = '#3a2620';
        g.beginPath();
        g.arc(bx + bw * rng(), by + bh, 4 + rng() * 4, Math.PI, 0);
        g.fill();
      }
    }
  }
  return toTexture(c, 1);
}

/**
 * The flour dusting where the dough is worked: a fine powdery film, densest
 * under the dough with a ragged edge, plus swept smears, small clumps and
 * scattered specks further out.
 */
export function flourTexture(): THREE.CanvasTexture {
  const size = 1024;
  const mid = size / 2;
  const [c, g] = canvas(size);
  const rng = mulberry32(31);

  // A lumpy outline, so the dusting doesn't read as a perfect circle.
  const lobes = [3, 5, 9].map((k, i) => ({ k, phase: rng() * Math.PI * 2, amp: [0.22, 0.12, 0.05][i] }));
  const reach = (angle: number) => 1 + lobes.reduce((sum, l) => sum + l.amp * Math.sin(l.k * angle + l.phase), 0);
  /** 1 at the centre, falling to 0 at the ragged edge. */
  const density = (x: number, y: number) => {
    const dx = x - mid;
    const dy = y - mid;
    const r = Math.hypot(dx, dy) / (mid * 0.62 * reach(Math.atan2(dy, dx)));
    return Math.max(0, 1 - r) ** 1.3;
  };
  /** A random point, more likely where the dusting is dense. */
  const sample = (): [number, number, number] => {
    for (;;) {
      const x = rng() * size;
      const y = rng() * size;
      const d = density(x, y);
      if (rng() < d) return [x, y, d];
    }
  };
  const flour = (alpha: number) => `rgba(255,252,246,${alpha.toFixed(3)})`;

  // 1. A thin film right under the dough.
  const film = g.createRadialGradient(mid, mid, 0, mid, mid, mid * 0.42);
  film.addColorStop(0, flour(0.3));
  film.addColorStop(0.55, flour(0.17));
  film.addColorStop(1, flour(0));
  g.fillStyle = film;
  g.fillRect(0, 0, size, size);

  // 2. Cloudy patches that give the film an uneven, powdery thickness.
  for (let i = 0; i < 320; i++) {
    const [x, y, d] = sample();
    const r = 18 + rng() * 60;
    const blob = g.createRadialGradient(x, y, 0, x, y, r);
    blob.addColorStop(0, flour(0.04 + 0.07 * d));
    blob.addColorStop(1, flour(0));
    g.fillStyle = blob;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // 3. Swept smears, as if a hand or rolling pin pushed the flour aside.
  for (let i = 0; i < 12; i++) {
    const radius = mid * (0.18 + rng() * 0.36);
    const start = rng() * Math.PI * 2;
    const length = 0.4 + rng() * 0.9;
    const width = 5 + rng() * 10;
    for (let j = 0; j < 260; j++) {
      const a = start + rng() * length;
      const off = (rng() + rng() + rng() - 1.5) * width;
      const x = mid + Math.cos(a) * (radius + off);
      const y = mid + Math.sin(a) * (radius + off);
      g.fillStyle = flour(0.18 + rng() * 0.3);
      g.fillRect(x, y, 1 + rng() * 1.6, 1 + rng() * 1.6);
    }
  }

  // 4. Fine powder grain, the bulk of the texture.
  for (let i = 0; i < 80000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const d = density(x, y);
    if (rng() > d ** 0.6) continue;
    g.fillStyle = flour(0.25 + rng() * 0.5);
    const s = 0.6 + rng() * 1.1;
    g.fillRect(x, y, s, s);
  }

  // 5. Small clumps of flour.
  for (let i = 0; i < 55; i++) {
    const [cx, cy] = sample();
    const spread = 3 + rng() * 7;
    const dots = 8 + Math.floor(rng() * 22);
    for (let j = 0; j < dots; j++) {
      g.fillStyle = flour(0.65 + rng() * 0.3);
      g.beginPath();
      g.arc(cx + (rng() - 0.5) * spread * 2, cy + (rng() - 0.5) * spread * 2, 0.8 + rng() * 1.8, 0, Math.PI * 2);
      g.fill();
    }
  }

  // 6. Bold specks scattered well past the dusted area.
  for (let i = 0; i < 150; i++) {
    const a = rng() * Math.PI * 2;
    const r = mid * Math.sqrt(rng()) * 0.95;
    g.fillStyle = flour(0.5 + rng() * 0.4);
    g.beginPath();
    g.arc(mid + Math.cos(a) * r, mid + Math.sin(a) * r, 2.4 + rng() * 4.4, 0, Math.PI * 2);
    g.fill();
  }

  const t = toTexture(c, 1);
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Round soft dot (used for the contact shadow under the pie). */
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

/** Warm radial glow for the scene background. */
export function backdropTexture(): THREE.CanvasTexture {
  const size = 512;
  const [c, g] = canvas(size);
  const grad = g.createRadialGradient(size * 0.5, size * 0.42, 0, size * 0.5, size * 0.5, size * 0.75);
  grad.addColorStop(0, '#4d3121');
  grad.addColorStop(0.45, '#2a1c14');
  grad.addColorStop(1, '#100b08');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
