import * as THREE from 'three';

// Lightweight low-poly particle bursts, co-op ping beacons, and floating player badges.
// Cleans up geometries/materials immediately when an effect finishes to avoid leaks.

export function createNameplateSprite(text, colorHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 56;
  const ctx = canvas.getContext('2d');

  const label = String(text || '').slice(0, 14);
  const hex = `#${colorHex.toString(16).padStart(6, '0')}`;

  ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  const textW = Math.min(210, Math.max(72, ctx.measureText(label).width));
  const pillW = textW + 34;
  const pillX = (canvas.width - pillW) * 0.5;

  // Rounded dark pill background sized to the nickname
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.strokeStyle = hex;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(pillX, 8, pillW, 40, 20);
  ctx.fill();
  ctx.stroke();

  // Crisp label text
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, canvas.width * 0.5, 29);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.6, 0.35, 1);
  sprite.position.set(0, 2.28, 0);
  sprite.renderOrder = 10;
  return sprite;
}

export function createEffectsManager(scene) {
  const particles = [];
  const pings = [];
  const sparkGeo = new THREE.OctahedronGeometry(0.11, 0);
  const ringGeo = new THREE.RingGeometry(0.28, 0.42, 18);
  const beamGeo = new THREE.CylinderGeometry(0.06, 0.14, 2.6, 6);

  function spawnBurst(x, y, z, colorHex, count = 12) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 1
      });
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.position.set(x, y, z);

      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 1.6 + Math.random() * 2.6;
      const vy = 2.0 + Math.random() * 2.8;

      scene.add(mesh);
      particles.push({
        mesh,
        mat,
        vx: Math.cos(angle) * speed,
        vy,
        vz: Math.sin(angle) * speed,
        age: 0,
        life: 0.55 + Math.random() * 0.25
      });
    }
  }

  function spawnPing(x, z, colorHex = 0x5eead4) {
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.09, z);
    scene.add(ring);

    const beamMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.55
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(x, 1.35, z);
    scene.add(beam);

    pings.push({ ring, ringMat, beam, beamMat, age: 0, life: 2.2 });
    spawnBurst(x, 0.3, z, colorHex, 8);
  }

  function update(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        scene.remove(p.mesh);
        p.mat.dispose();
        particles.splice(i, 1);
        continue;
      }
      p.vy -= 9.2 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.08, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 5;
      const t = 1 - p.age / p.life;
      p.mat.opacity = t;
      p.mesh.scale.setScalar(0.5 + t * 0.7);
    }

    for (let i = pings.length - 1; i >= 0; i--) {
      const g = pings[i];
      g.age += dt;
      if (g.age >= g.life) {
        scene.remove(g.ring);
        scene.remove(g.beam);
        g.ringMat.dispose();
        g.beamMat.dispose();
        pings.splice(i, 1);
        continue;
      }
      const progress = g.age / g.life;
      const pulse = 1 + (progress * 3.8) % 2.4;
      g.ring.scale.setScalar(pulse);
      g.ringMat.opacity = Math.max(0, 1 - progress);
      g.beamMat.opacity = Math.max(0, 0.55 * (1 - progress));
      g.beam.scale.set(1 - progress * 0.4, 1 + progress * 0.25, 1 - progress * 0.4);
    }
  }

  function clear() {
    particles.forEach((p) => {
      scene.remove(p.mesh);
      p.mat.dispose();
    });
    particles.length = 0;
    pings.forEach((g) => {
      scene.remove(g.ring);
      scene.remove(g.beam);
      g.ringMat.dispose();
      g.beamMat.dispose();
    });
    pings.length = 0;
  }

  return { spawnBurst, spawnPing, update, clear };
}
