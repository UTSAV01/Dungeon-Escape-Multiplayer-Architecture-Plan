import * as THREE from 'three';

// Procedural seamless PBR texture generator (zero external image downloads!).
// Cached once and reused across all dungeon chambers so GPU memory stays light
// on integrated laptops (Ryzen 5 5500U) and Android phones.

const cache = new Map();

function markShared(tex, repeatX = 1, repeatY = 1) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.userData = { ...(tex.userData || {}), shared: true };
  return tex;
}

// Deterministic pseudo-random helper so stone textures look handcrafted & consistent
function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function addNoise(ctx, size, strength = 18) {
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const px = (i / 4) % size;
    const py = Math.floor(i / 4 / size);
    const n = (hash2(px, py) - 0.5) * strength;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

function makeCanvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return { c, ctx: c.getContext('2d') };
}

export function getFloorTextureSet() {
  if (cache.has('floor')) return cache.get('floor');
  const size = 256;
  const { c: colC, ctx: col } = makeCanvas(size);
  const { c: bmpC, ctx: bmp } = makeCanvas(size);

  // Dark mortar base
  col.fillStyle = '#1f2633';
  col.fillRect(0, 0, size, size);
  bmp.fillStyle = '#181818';
  bmp.fillRect(0, 0, size, size);

  // 4x4 staggered weathered slate flagstones
  const rows = 4;
  const cols = 4;
  const cellH = size / rows;
  const cellW = size / cols;
  const gap = 4;

  for (let r = 0; r < rows; r++) {
    const rowOff = (r % 2) * (cellW * 0.5);
    for (let k = -1; k <= cols; k++) {
      const seed = hash2(k + 10, r + 5);
      const tone = 56 + Math.floor(seed * 24);
      const blue = tone + 12 + Math.floor(hash2(k, r) * 8);
      const green = tone + 4;
      const x = k * cellW + rowOff + gap * 0.5;
      const y = r * cellH + gap * 0.5;
      const w = cellW - gap;
      const h = cellH - gap;

      // Subtle bevel highlight
      col.fillStyle = `rgb(${tone + 10}, ${green + 10}, ${blue + 10})`;
      col.fillRect(x, y, w, h);
      col.fillStyle = `rgb(${tone}, ${green}, ${blue})`;
      col.fillRect(x + 2, y + 2, w - 4, h - 4);

      // Slight moss tint near occasional mortar edges
      if (seed > 0.72) {
        col.fillStyle = 'rgba(46, 98, 72, 0.28)';
        col.fillRect(x, y + h - 6, w * 0.55, 6);
      }

      // Faint hairline crack inside occasional stones
      if (seed < 0.28) {
        col.strokeStyle = 'rgba(20, 26, 36, 0.55)';
        col.lineWidth = 1.5;
        col.beginPath();
        col.moveTo(x + w * 0.2, y + h * 0.15);
        col.lineTo(x + w * 0.45, y + h * 0.52);
        col.lineTo(x + w * 0.72, y + h * 0.8);
        col.stroke();
      }

      const bVal = 175 + Math.floor(seed * 45);
      bmp.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bmp.fillRect(x + 2, y + 2, w - 4, h - 4);
    }
  }

  addNoise(col, size, 16);
  addNoise(bmp, size, 24);

  const map = markShared(new THREE.CanvasTexture(colC));
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = markShared(new THREE.CanvasTexture(bmpC));
  const set = { map, bumpMap };
  cache.set('floor', set);
  return set;
}

export function getWallTextureSet() {
  if (cache.has('wall')) return cache.get('wall');
  const size = 256;
  const { c: colC, ctx: col } = makeCanvas(size);
  const { c: bmpC, ctx: bmp } = makeCanvas(size);

  col.fillStyle = '#232b38';
  col.fillRect(0, 0, size, size);
  bmp.fillStyle = '#141414';
  bmp.fillRect(0, 0, size, size);

  const rows = 6;
  const cellH = size / rows;
  const gap = 3;

  for (let r = 0; r < rows; r++) {
    const blocks = 3;
    const cellW = size / blocks;
    const off = (r % 2) * (cellW * 0.5);
    for (let k = -1; k <= blocks; k++) {
      const seed = hash2(k + 20, r + 9);
      // Slight warm-cool medieval ashlar block variation
      const base = 74 + Math.floor(seed * 26);
      const warm = seed > 0.5 ? 6 : 0;
      const x = k * cellW + off + gap * 0.5;
      const y = r * cellH + gap * 0.5;
      const w = cellW - gap;
      const h = cellH - gap;

      col.fillStyle = `rgb(${base + warm + 10}, ${base + 8}, ${base + 18})`;
      col.fillRect(x, y, w, h);
      col.fillStyle = `rgb(${base + warm}, ${base + 1}, ${base + 11})`;
      col.fillRect(x + 2, y + 2, w - 4, h - 4);

      // Subtle vertical chisel shading
      const grad = col.createLinearGradient(x, y, x, y + h);
      grad.addColorStop(0, 'rgba(255,255,255,0.08)');
      grad.addColorStop(1, 'rgba(0,0,0,0.16)');
      col.fillStyle = grad;
      col.fillRect(x + 2, y + 2, w - 4, h - 4);

      const bVal = 170 + Math.floor(seed * 55);
      bmp.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bmp.fillRect(x + 2, y + 2, w - 4, h - 4);
    }
  }

  // Slight bottom grime/dampness for grounded realism
  const grime = col.createLinearGradient(0, size * 0.65, 0, size);
  grime.addColorStop(0, 'rgba(18, 24, 30, 0)');
  grime.addColorStop(1, 'rgba(15, 22, 20, 0.35)');
  col.fillStyle = grime;
  col.fillRect(0, size * 0.65, size, size * 0.35);

  addNoise(col, size, 18);
  addNoise(bmp, size, 28);

  const map = markShared(new THREE.CanvasTexture(colC));
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = markShared(new THREE.CanvasTexture(bmpC));
  const set = { map, bumpMap };
  cache.set('wall', set);
  return set;
}

export function getWoodTextureSet() {
  if (cache.has('wood')) return cache.get('wood');
  const size = 256;
  const { c: colC, ctx: col } = makeCanvas(size);
  const { c: bmpC, ctx: bmp } = makeCanvas(size);

  col.fillStyle = '#7c4d2e';
  col.fillRect(0, 0, size, size);
  bmp.fillStyle = '#909090';
  bmp.fillRect(0, 0, size, size);

  const planks = 4;
  const ph = size / planks;
  for (let p = 0; p < planks; p++) {
    const y = p * ph;
    const tone = Math.floor(hash2(p, 3) * 20) - 10;
    col.fillStyle = `rgb(${132 + tone}, ${82 + tone * 0.6}, ${50 + tone * 0.4})`;
    col.fillRect(0, y + 2, size, ph - 3);

    // Grain streaks
    for (let g = 0; g < 16; g++) {
      const gy = y + 4 + hash2(p, g) * (ph - 8);
      col.fillStyle = g % 2 === 0 ? 'rgba(65, 36, 18, 0.25)' : 'rgba(212, 163, 115, 0.14)';
      col.fillRect(0, gy, size, 2);
      bmp.fillStyle = g % 2 === 0 ? '#555555' : '#b8b8b8';
      bmp.fillRect(0, gy, size, 2);
    }

    // Plank seam
    col.fillStyle = '#3d2415';
    col.fillRect(0, y, size, 3);
    bmp.fillStyle = '#181818';
    bmp.fillRect(0, y, size, 3);

    // Iron corner nails
    col.fillStyle = '#272a30';
    [14, size - 14].forEach((nx) => {
      col.fillRect(nx - 2, y + 10, 4, 4);
      col.fillRect(nx - 2, y + ph - 14, 4, 4);
    });
  }

  addNoise(col, size, 12);

  const map = markShared(new THREE.CanvasTexture(colC));
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = markShared(new THREE.CanvasTexture(bmpC));
  const set = { map, bumpMap };
  cache.set('wood', set);
  return set;
}

export function getIronTextureSet() {
  if (cache.has('iron')) return cache.get('iron');
  const size = 128;
  const { c: colC, ctx: col } = makeCanvas(size);
  const { c: bmpC, ctx: bmp } = makeCanvas(size);

  col.fillStyle = '#3e4857';
  col.fillRect(0, 0, size, size);
  bmp.fillStyle = '#808080';
  bmp.fillRect(0, 0, size, size);

  // Brushed vertical streaks & forged rivets
  for (let i = 0; i < 40; i++) {
    const x = hash2(i, 1) * size;
    col.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
    col.fillRect(x, 0, 2, size);
  }
  for (let rx = 16; rx < size; rx += 32) {
    col.fillStyle = '#5c697d';
    bmp.fillStyle = '#dddddd';
    [14, size - 14].forEach((ry) => {
      col.beginPath();
      col.arc(rx, ry, 3.2, 0, Math.PI * 2);
      col.fill();
      bmp.beginPath();
      bmp.arc(rx, ry, 3.2, 0, Math.PI * 2);
      bmp.fill();
    });
  }

  addNoise(col, size, 14);
  addNoise(bmp, size, 22);

  const map = markShared(new THREE.CanvasTexture(colC));
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = markShared(new THREE.CanvasTexture(bmpC));
  const set = { map, bumpMap };
  cache.set('iron', set);
  return set;
}

// Helper to clone texture repeat settings cleanly for differently-sized walls/floors
export function withRepeat(texSet, rx, ry) {
  const map = texSet.map.clone();
  map.needsUpdate = true;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(rx, ry);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = texSet.bumpMap.clone();
  bumpMap.needsUpdate = true;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(rx, ry);

  return { map, bumpMap };
}
