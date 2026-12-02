import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const assets = join(root, 'assets');

const PAPER = '#F7F4EE';
const INK = '#1C1A17';
const INK_DARK = '#F2EEE7';
const EMBER = '#E4572E';

GlobalFonts.registerFromPath(
  require.resolve('@expo-google-fonts/fraunces/900Black/Fraunces_900Black.ttf'),
  'FrauncesBlack',
);

function glyph(ctx, size, { scale, ink, dot }) {
  const fontSize = size * scale;
  ctx.font = `${fontSize}px FrauncesBlack`;
  ctx.textBaseline = 'alphabetic';
  const metrics = ctx.measureText('d');
  const dotRadius = fontSize * 0.085;
  const gap = fontSize * 0.04;
  const width = metrics.width + gap + dotRadius * 2;
  const ascent = metrics.actualBoundingBoxAscent;
  const descent = metrics.actualBoundingBoxDescent;
  const x = (size - width) / 2;
  const baseline = (size + ascent - descent) / 2;
  ctx.fillStyle = ink;
  ctx.fillText('d', x, baseline);
  ctx.fillStyle = dot;
  ctx.beginPath();
  ctx.arc(x + metrics.width + gap + dotRadius, baseline - dotRadius, dotRadius, 0, Math.PI * 2);
  ctx.fill();
}

function render(file, size, { background, ...options }) {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, size, size);
  }
  if (options.scale) glyph(ctx, size, options);
  writeFileSync(join(assets, file), canvas.toBuffer('image/png'));
  console.log(`wrote assets/${file}`);
}

mkdirSync(assets, { recursive: true });
render('icon.png', 1024, { background: PAPER, scale: 0.78, ink: INK, dot: EMBER });
render('android-icon-background.png', 1024, { background: PAPER });
render('android-icon-foreground.png', 1024, { scale: 0.5, ink: INK, dot: EMBER });
render('android-icon-monochrome.png', 1024, { scale: 0.5, ink: '#FFFFFF', dot: '#FFFFFF' });
render('splash-icon.png', 1024, { scale: 0.8, ink: INK, dot: EMBER });
render('splash-icon-dark.png', 1024, { scale: 0.8, ink: INK_DARK, dot: '#FF7A50' });
render('favicon.png', 48, { background: PAPER, scale: 0.8, ink: INK, dot: EMBER });
