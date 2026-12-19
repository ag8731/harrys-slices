// Turns raw photos/clips in photos/originals/ (gitignored: may show guests' faces) into
// site-ready, anonymized copies, per photos/manifest.json.
//
// Photo entry  -> src/assets/photos/<out>.jpg  (optimized further by astro:assets)
// {
//   "source": "IMG_1234.HEIC",       // JPG/PNG/WebP/AVIF/HEIC, or a Live Photo .MOV with "frame"
//   "out": "party-oven",
//   "frame": 1.75,                   // video sources only: which moment (seconds) to take as the still
//   "crop": { "left": 0, "top": 0, "width": 3000, "height": 2250 },     // optional
//   "blur": [ { "left": 120, "top": 340, "width": 180, "height": 220 } ], // optional
//   "alt": "Harry sliding a pie into the oven"
// }
//
// Loop entry   -> public/videos/<out>.mp4 (silent H.264) + public/videos/<out>.jpg (poster)
// {
//   "source": "IMG_1234.MOV", "out": "toss-loop", "loop": true,
//   "start": 0.4, "end": 2.6,        // optional trim, seconds
//   "boomerang": true,               // optional: play forward then backward for a seamless loop
//   "crop": {...},                   // optional; the safest way to keep heads out of frame
//   "blur": [ { "left": .., "top": .., "width": .., "height": .., "from": 0, "to": 1.5 } ],
//                                    // optional; from/to (seconds of the original clip) limit when a box applies
//   "alt": "..."
// }
//
// All boxes are pixels of the upright original (for video, the same pixels as the --frames dump).
// Anonymizing = pixelate, then heavy blur, so it can't be reversed. All metadata (EXIF, GPS,
// QuickTime location, audio) is dropped from every output.
//
// Run:  npm run photos                                 process everything in the manifest
//       npm run photos -- --frames IMG_1234.MOV        full-res frame every 0.25s -> photos/originals/frames/
//       Loop outputs also get a frame dump in photos/originals/frames/<out>-output/ for checking.

import { readFile, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import sharp from 'sharp';
import decodeHeic from 'heic-decode';
import ffmpeg from 'ffmpeg-static';

const root = path.resolve(import.meta.dirname, '..');
const srcDir = path.join(root, 'photos/originals');
const framesDir = path.join(srcDir, 'frames');
const photoOut = path.join(root, 'src/assets/photos');
const videoOut = path.join(root, 'public/videos');
const MAX_PHOTO_EDGE = 2400;
const MAX_VIDEO_EDGE = 1280;
const FRAME_STEP = 0.25;

const run = (args) => promisify(execFile)(ffmpeg, ['-hide_banner', '-v', 'error', ...args], { encoding: 'buffer', maxBuffer: 512 * 1024 * 1024 });
const isVideo = (f) => /\.(mov|mp4|m4v)$/i.test(f);

/** iPhone clips are usually HDR (HLG / Dolby Vision); without tone-mapping they look washed out in SDR. */
async function sdrFilter(file) {
  const probe = await promisify(execFile)(ffmpeg, ['-hide_banner', '-i', file]).catch((e) => e); // exits 1 with no output; info is on stderr
  const hdr = /arib-std-b67|smpte2084|bt2020/i.test(String(probe.stderr));
  return hdr
    ? 'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p'
    : 'format=yuv420p';
}

async function videoFrame(file, seconds) {
  const { stdout } = await run(['-ss', String(seconds), '-i', file, '-vf', await sdrFilter(file), '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'png', '-']);
  if (!stdout.length) throw new Error(`${path.basename(file)}: no frame at ${seconds}s`);
  return stdout;
}

async function dumpFrames(file, dir) {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  await run(['-i', file, '-vf', `fps=${1 / FRAME_STEP},${await sdrFilter(file)}`, '-q:v', '3', path.join(dir, 'f%03d.jpg')]);
}

/** Load a photo source as an upright image buffer sharp can read. */
async function loadPhoto(file, entry) {
  if (/\.(heic|heif)$/i.test(file)) {
    // libheif applies the HEIC's own rotation, so the result is already upright.
    const { width, height, data } = await decodeHeic({ buffer: await readFile(file) });
    return sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), { raw: { width, height, channels: 4 } }).png().toBuffer();
  }
  if (isVideo(file)) {
    if (typeof entry.frame !== 'number') throw new Error(`${entry.source}: use "frame": <seconds> (photo) or "loop": true (video)`);
    return videoFrame(file, entry.frame);
  }
  return sharp(file).rotate().toBuffer();
}

function clampBox(b, w, h, label, even = false) {
  let left = Math.max(0, Math.round(b.left));
  let top = Math.max(0, Math.round(b.top));
  let width = Math.min(w - left, Math.round(b.width));
  let height = Math.min(h - top, Math.round(b.height));
  if (even) {
    // yuv420 video needs even offsets/sizes; grow outward rather than shrink so nothing gets uncovered.
    if (left % 2) (left--, width++);
    if (top % 2) (top--, height++);
    width = Math.min(w - left, width + (width % 2)) & ~1;
    height = Math.min(h - top, height + (height % 2)) & ~1;
  }
  if (width <= 0 || height <= 0) throw new Error(`${label}: box ${JSON.stringify(b)} is outside the ${w}x${h} frame`);
  return { left, top, width, height };
}

// Block size in px: ~6 blocks across the box's shorter side, so no facial features survive.
const pixelBlocks = (box) => Math.max(4, Math.round(Math.min(box.width, box.height) / 6));
const blurSigma = (box) => Math.max(8, Math.min(box.width, box.height) / 6);

// Soft blob instead of a hard rectangle: an ellipse whose fully-opaque core passes through the
// box's corners (so every pixel of the box is 100% covered), then a smooth fade outside it.
const FEATHER = 0.3; // fade width, as a fraction of the core ellipse's radius

/** Patch area for a blob (clamped to the frame) plus the ellipse, relative to that area. */
function blobArea(box, W, H, label, even = false) {
  const cx = box.left + box.width / 2;
  const cy = box.top + box.height / 2;
  const A = (box.width / 2) * Math.SQRT2;
  const B = (box.height / 2) * Math.SQRT2;
  const rx = A * (1 + FEATHER);
  const ry = B * (1 + FEATHER);
  const area = clampBox({ left: Math.floor(cx - rx), top: Math.floor(cy - ry), width: Math.ceil(2 * rx) + 1, height: Math.ceil(2 * ry) + 1 }, W, H, label, even);
  return { area, cx: cx - area.left, cy: cy - area.top, A, B };
}

/** Opacity 0..1 at (x, y) inside the patch: 1 within the core ellipse, smoothstep fade to 0. */
function blobAlpha(b, x, y) {
  const r = Math.hypot((x + 0.5 - b.cx) / b.A, (y + 0.5 - b.cy) / b.B);
  const t = Math.min(1, Math.max(0, (r - 1) / FEATHER));
  return 1 - t * t * (3 - 2 * t);
}

/** Same blob as an ffmpeg geq alpha expression (pixel coords relative to the patch). */
const blobAlphaExpr = (b) =>
  `st(0,clip((hypot((X+0.5-${b.cx})/${b.A},(Y+0.5-${b.cy})/${b.B})-1)/${FEATHER},0,1));255*(1-ld(0)*ld(0)*(3-2*ld(0)))`;

async function processPhoto(entry, file, label) {
  const upright = await loadPhoto(file, entry);
  const { width: W, height: H } = await sharp(upright).metadata();

  const patches = [];
  for (const b of entry.blur ?? []) {
    const box = clampBox(b, W, H, label);
    const blob = blobArea(box, W, H, label);
    const { width: w, height: h } = blob.area;
    const n = pixelBlocks(box);
    const tiny = await sharp(upright)
      .extract(blob.area)
      .resize(Math.max(1, Math.round(w / n)), Math.max(1, Math.round(h / n)))
      .toBuffer();
    const rgb = await sharp(tiny).resize(w, h, { kernel: 'nearest' }).blur(blurSigma(box)).removeAlpha().raw().toBuffer();
    const alpha = Buffer.alloc(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) alpha[y * w + x] = Math.round(255 * blobAlpha(blob, x, y));
    const input = await sharp(rgb, { raw: { width: w, height: h, channels: 3 } })
      .joinChannel(alpha, { raw: { width: w, height: h, channels: 1 } })
      .png()
      .toBuffer();
    patches.push({ input, left: blob.area.left, top: blob.area.top });
  }
  let img = sharp(patches.length ? await sharp(upright).composite(patches).toBuffer() : upright);
  if (entry.crop) img = img.extract(clampBox(entry.crop, W, H, label));

  // sharp drops all metadata unless .withMetadata()/.keepExif() is called; we never call them.
  const outFile = path.join(photoOut, `${entry.out}.jpg`);
  const info = await img
    .resize(MAX_PHOTO_EDGE, MAX_PHOTO_EDGE, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 86, mozjpeg: true })
    .toFile(outFile);
  const meta = await sharp(outFile).metadata();
  if (meta.exif || meta.xmp || meta.iptc) throw new Error(`${label}: metadata survived in output`);
  return `${info.width}x${info.height}, ${patches.length} region(s) anonymized`;
}

async function processLoop(entry, file, label) {
  // Upright frame size (ffmpeg auto-rotates, so boxes match the --frames dump).
  const { width: W, height: H } = await sharp(await videoFrame(file, entry.start ?? 0)).metadata();
  const start = entry.start ?? 0;
  const blurs = (entry.blur ?? []).map((b) => {
    const box = clampBox(b, W, H, label, true);
    return { box, blob: blobArea(box, W, H, label, true), from: b.from, to: b.to };
  });
  const crop = entry.crop ? clampBox(entry.crop, W, H, label, true) : { left: 0, top: 0, width: W, height: H };
  const scale = Math.min(1, MAX_VIDEO_EDGE / Math.max(crop.width, crop.height));
  const outW = Math.round((crop.width * scale) / 2) * 2;
  const outH = Math.round((crop.height * scale) / 2) * 2;

  const trim = entry.end != null ? `trim=start=${start}:end=${entry.end},` : start ? `trim=start=${start},` : '';
  const g = [`[0:v]${trim}setpts=PTS-STARTPTS,${await sdrFilter(file)},split=${blurs.length + 1}[v0]${blurs.map((_, i) => `[s${i}]`).join('')}`];
  blurs.forEach(({ box, blob, from, to }, i) => {
    const a = blob.area;
    const n = pixelBlocks(box);
    const tw = Math.max(2, Math.round(a.width / n / 2) * 2);
    const th = Math.max(2, Math.round(a.height / n / 2) * 2);
    g.push(
      `[s${i}]crop=${a.width}:${a.height}:${a.left}:${a.top},scale=${tw}:${th}:flags=area,scale=${a.width}:${a.height}:flags=neighbor,` +
        `gblur=sigma=${blurSigma(box)},format=yuva420p,geq=lum='lum(X,Y)':cb='cb(X,Y)':cr='cr(X,Y)':a='${blobAlphaExpr(blob)}'[p${i}]`,
    );
    const when = from != null || to != null ? `:enable='between(t,${(from ?? 0) - start},${(to ?? 1e6) - start})'` : '';
    g.push(`[v${i}][p${i}]overlay=${a.left}:${a.top}:format=auto${when}[v${i + 1}]`);
  });
  let last = `v${blurs.length}`;
  g.push(`[${last}]crop=${crop.width}:${crop.height}:${crop.left}:${crop.top},scale=${outW}:${outH}:flags=lanczos,format=yuv420p[c]`);
  last = 'c';
  if (entry.boomerang) {
    g.push(`[c]split[fw][bw0];[bw0]reverse,trim=start_frame=1,setpts=PTS-STARTPTS[bw];[fw][bw]concat=n=2:v=1:a=0[out]`);
    last = 'out';
  }

  await mkdir(videoOut, { recursive: true });
  const mp4 = path.join(videoOut, `${entry.out}.mp4`);
  await run([
    '-y', '-i', file, '-filter_complex', g.join(';'), '-map', `[${last}]`,
    '-an', '-sn', '-dn', '-map_metadata', '-1', '-map_chapters', '-1', '-fflags', '+bitexact',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart', mp4,
  ]);

  // Poster = first output frame (already anonymized), metadata-free via sharp.
  const posterPng = (await run(['-i', mp4, '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'png', '-'])).stdout;
  await sharp(posterPng).jpeg({ quality: 82, mozjpeg: true }).toFile(path.join(videoOut, `${entry.out}.jpg`));

  // Frames of the *output* for human review before publishing.
  await dumpFrames(mp4, path.join(framesDir, `${entry.out}-output`));
  return `${outW}x${outH} loop, ${blurs.length} region(s) anonymized; review frames in photos/originals/frames/${entry.out}-output/`;
}

// --frames: dump a source clip to pick moments, crops and blur boxes.
const framesIdx = process.argv.indexOf('--frames');
if (framesIdx !== -1) {
  const name = process.argv[framesIdx + 1];
  if (!name) throw new Error('Usage: npm run photos -- --frames IMG_1234.MOV');
  const dir = path.join(framesDir, path.parse(name).name);
  await dumpFrames(path.join(srcDir, name), dir);
  console.log(`Frames in ${path.relative(root, dir)}: f001 = 0.00s, +${FRAME_STEP}s each`);
  process.exit(0);
}

const manifest = JSON.parse(await readFile(path.join(root, 'photos/manifest.json'), 'utf8'));
if (!manifest.length) {
  console.log('photos/manifest.json is empty, nothing to do.');
  process.exit(0);
}
await mkdir(photoOut, { recursive: true });

const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
for (const entry of manifest) {
  if (only.length && !only.includes(entry.out)) continue;
  const label = `${entry.source} -> ${entry.out}`;
  const file = path.join(srcDir, entry.source);
  if (!existsSync(file)) throw new Error(`${label}: missing ${file}`);
  console.log(`${label}: ${entry.loop ? await processLoop(entry, file, label) : await processPhoto(entry, file, label)}`);
}
