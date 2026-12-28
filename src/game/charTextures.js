import * as THREE from 'three';

// Procedural seamless PBR texture generator for semi-realistic 3D characters.
// Cached once and marked userData.shared so disposeGroup() never unloads them across levels.

const cache = new Map();

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function makeCanvas(size = 128) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return { c, ctx: c.getContext('2d') };
}

function finalizeShared(canvas, isColor = true, repeatX = 2, repeatY = 2) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { ...(tex.userData || {}), shared: true };
  return tex;
}

// Woven linen / wool fabric relief (neutral white base so material.color tints it cleanly)
export function getFabricTextureSet() {
  if (cache.has('fabric')) return cache.get('fabric');
  const size = 128;
  const { c: colC, ctx: col } = makeCanvas(size);
  const { c: bmpC, ctx: bmp } = makeCanvas(size);

  col.fillStyle = '#e8e8e8';
  col.fillRect(0, 0, size, size);
  bmp.fillStyle = '#808080';
  bmp.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const warp = ((x + y) / 2) % 2 === 0;
      const n = (hash2(x, y) - 0.5) * 16;
      const cVal = (warp ? 242 : 216) + n;
      const bVal = (warp ? 195 : 110) + n;
      col.fillStyle = `rgb(${cVal},${cVal},${cVal})`;
      col.fillRect(x, y, 2, 2);
      bmp.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bmp.fillRect(x, y, 2, 2);
    }
  }

  const set = {
    map: finalizeShared(colC, true, 3, 3),
    bumpMap: finalizeShared(bmpC, false, 3, 3)
  };
  cache.set('fabric', set);
  return set;
}

// Pebbled stitched leather texture
export function getLeatherTextureSet() {
  if (cache.has('leather')) return cache.get('leather');
  const size = 128;
  const { c: colC, ctx: col } = makeCanvas(size);
  const { c: bmpC, ctx: bmp } = makeCanvas(size);

  col.fillStyle = '#d8d2cc';
  col.fillRect(0, 0, size, size);
  bmp.fillStyle = '#787878';
  bmp.fillRect(0, 0, size, size);

  for (let i = 0; i < 420; i++) {
    const x = hash2(i, 1) * size;
    const y = hash2(i, 2) * size;
    const r = 1.6 + hash2(i, 3) * 2.4;
    const tone = 195 + Math.floor(hash2(i, 4) * 45);
    col.fillStyle = `rgba(${tone},${tone - 4},${tone - 8},0.5)`;
    col.beginPath();
    col.arc(x, y, r, 0, Math.PI * 2);
    col.fill();

    const bv = 135 + Math.floor(hash2(i, 5) * 90);
    bmp.fillStyle = `rgb(${bv},${bv},${bv})`;
    bmp.beginPath();
    bmp.arc(x, y, r * 0.85, 0, Math.PI * 2);
    bmp.fill();
  }

  // Subtle horizontal stitched seam accent
  col.strokeStyle = 'rgba(250,240,220,0.45)';
  col.lineWidth = 1.5;
  col.setLineDash([4, 4]);
  col.beginPath();
  col.moveTo(0, 10);
  col.lineTo(size, 10);
  col.moveTo(0, size - 10);
  col.lineTo(size, size - 10);
  col.stroke();

  const set = {
    map: finalizeShared(colC, true, 2, 2),
    bumpMap: finalizeShared(bmpC, false, 2, 2)
  };
  cache.set('leather', set);
  return set;
}

// Fine directional brushed hair strands for realistic hair sheen
export function getHairTextureSet() {
  if (cache.has('hair')) return cache.get('hair');
  const size = 128;
  const { c: colC, ctx: col } = makeCanvas(size);
  const { c: bmpC, ctx: bmp } = makeCanvas(size);

  col.fillStyle = '#dcdcdc';
  col.fillRect(0, 0, size, size);
  bmp.fillStyle = '#808080';
  bmp.fillRect(0, 0, size, size);

  for (let x = 0; x < size; x++) {
    const n = hash2(x, 7);
    const cv = 180 + Math.floor(n * 70);
    const bv = 90 + Math.floor(n * 150);
    col.fillStyle = `rgb(${cv},${cv},${cv})`;
    col.fillRect(x, 0, 1, size);
    bmp.fillStyle = `rgb(${bv},${bv},${bv})`;
    bmp.fillRect(x, 0, 1, size);
  }

  const set = {
    map: finalizeShared(colC, true, 2, 2),
    bumpMap: finalizeShared(bmpC, false, 2, 2)
  };
  cache.set('hair', set);
  return set;
}

// Soft natural skin micro-grain so faces look organic under warm torchlight
export function getSkinTexture() {
  if (cache.has('skin')) return cache.get('skin');
  const size = 64;
  const { c: colC, ctx: col } = makeCanvas(size);
  const img = col.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const px = (i / 4) % size;
    const py = Math.floor(i / 4 / size);
    const n = (hash2(px, py) - 0.5) * 14;
    img.data[i] = Math.min(255, 250 + n);
    img.data[i + 1] = Math.min(255, 240 + n);
    img.data[i + 2] = Math.min(255, 232 + n);
    img.data[i + 3] = 255;
  }
  col.putImageData(img, 0, 0);
  const tex = finalizeShared(colC, true, 1, 1);
  cache.set('skin', tex);
  return tex;
}
