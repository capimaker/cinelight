// Entornos: cada uno define la atmósfera (cielo, niebla, suelo, luz ambiente)
// y construye el paisaje alrededor del área de trabajo (radio ~8 m libre).
// El paisaje no es seleccionable; sí aparece en la vista de cámara.

import * as THREE from 'three';
import { kelvinToColor } from './assets.js';

const matte = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: .92, metalness: 0 });

function rng(seed) {
  // generador determinista para que el paisaje sea estable entre sesiones
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

function envSun({ kelvin = 5600, intensity = 2.5, position = [10, 14, 6] } = {}) {
  const sun = new THREE.DirectionalLight(0xffffff, intensity);
  sun.color.copy(kelvinToColor(kelvin));
  sun.position.set(...position);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -16; sun.shadow.camera.right = 16;
  sun.shadow.camera.top = 16;   sun.shadow.camera.bottom = -16;
  sun.shadow.bias = -0.0004;
  return sun;
}

// ── Texturas procedurales de suelo ──────────────────────────

function canvasTexture(draw, size = 512, repeat = 14) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 8;
  return tex;
}

function speckle(ctx, size, rand, colors, count, r = 1.4) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
    ctx.globalAlpha = 0.25 + rand() * 0.5;
    const s = 0.5 + rand() * r;
    ctx.fillRect(rand() * size, rand() * size, s, s);
  }
  ctx.globalAlpha = 1;
}

const GROUND_TEX = {
  concrete: () => canvasTexture((ctx, s) => {
    const rand = rng(11);
    ctx.fillStyle = '#26292e';
    ctx.fillRect(0, 0, s, s);
    speckle(ctx, s, rand, ['#1e2126', '#2e3238', '#33373d', '#1a1c20'], 9000);
    // juntas del suelo de plató
    ctx.strokeStyle = 'rgba(0,0,0,.35)';
    ctx.lineWidth = 2;
    for (const p of [0, s / 2]) { ctx.strokeRect(p - s, p - s, s, s); ctx.strokeRect(p, p, s, s); }
  }, 512, 10),

  asphalt: () => canvasTexture((ctx, s) => {
    const rand = rng(22);
    ctx.fillStyle = '#1f2125';
    ctx.fillRect(0, 0, s, s);
    speckle(ctx, s, rand, ['#17191c', '#26282d', '#2c2f35', '#101113'], 12000);
    // grietas finas
    ctx.strokeStyle = 'rgba(10,10,12,.5)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      let x = rand() * s, y = rand() * s;
      ctx.moveTo(x, y);
      for (let j = 0; j < 6; j++) { x += (rand() - 0.5) * 90; y += (rand() - 0.5) * 90; ctx.lineTo(x, y); }
      ctx.stroke();
    }
  }, 512, 12),

  grass: (seed = 33, base = '#3d6034', hues = ['#34552c', '#47703c', '#52804a', '#2d4a26', '#5a8a3e']) => canvasTexture((ctx, s) => {
    const rand = rng(seed);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    // briznas: trazos cortos verticales con variación de tono
    for (let i = 0; i < 9000; i++) {
      ctx.strokeStyle = hues[Math.floor(rand() * hues.length)];
      ctx.globalAlpha = 0.3 + rand() * 0.5;
      ctx.lineWidth = 1;
      const x = rand() * s, y = rand() * s, len = 2 + rand() * 4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 2, y - len);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }, 512, 16),

  forest: () => GROUND_TEX.grass(44, '#33482b', ['#2b3d24', '#3d5430', '#54663a', '#243520', '#5e5436']),

  sand: () => canvasTexture((ctx, s) => {
    const rand = rng(55);
    ctx.fillStyle = '#d8c294';
    ctx.fillRect(0, 0, s, s);
    speckle(ctx, s, rand, ['#c9b384', '#e3d0a6', '#bfa878', '#efe0bb'], 14000, 1.2);
    // ondulaciones suaves del viento
    ctx.strokeStyle = 'rgba(180,155,110,.25)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      const y0 = rand() * s;
      ctx.moveTo(0, y0);
      for (let x = 0; x <= s; x += 32) ctx.lineTo(x, y0 + Math.sin(x / 50 + i) * 7);
      ctx.stroke();
    }
  }, 512, 12),
};

// ── Vegetación ──────────────────────────────────────────────

// Pino: tronco + 3 niveles de copa cónica.
function pine(rand, scale = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * scale, 0.14 * scale, 1.2 * scale, 10), matte(0x5e4630));
  trunk.position.y = 0.6 * scale;
  g.add(trunk);
  const leafMat = matte(0x2c5e30);
  const leafMat2 = matte(0x356b36);
  for (let i = 0; i < 3; i++) {
    const r = (1 - i * 0.26) * 0.95 * scale;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, 1.25 * scale, 12), i % 2 ? leafMat2 : leafMat);
    cone.position.y = (1.25 + i * 0.75) * scale;
    g.add(cone);
  }
  return g;
}

// Árbol de hoja: tronco con ramas y copa de esferas agrupadas.
function leafyTree(rand, scale = 1) {
  const g = new THREE.Group();
  const trunkMat = matte(0x6b4a2e);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * scale, 0.16 * scale, 1.5 * scale, 10), trunkMat);
  trunk.position.y = 0.75 * scale;
  g.add(trunk);
  const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * scale, 0.07 * scale, 0.8 * scale, 8), trunkMat);
  branch.position.set(0.25 * scale, 1.5 * scale, 0);
  branch.rotation.z = -0.7;
  g.add(branch);
  const hues = [0x3f7038, 0x4a8040, 0x356030];
  const n = 4 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const r = (0.45 + rand() * 0.35) * scale;
    const blob = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), matte(hues[i % 3]));
    blob.position.set(
      (rand() - 0.5) * 1.1 * scale,
      (1.9 + rand() * 0.8) * scale,
      (rand() - 0.5) * 1.1 * scale
    );
    blob.scale.y = 0.85;
    g.add(blob);
  }
  return g;
}

function bush(rand, scale = 1) {
  const g = new THREE.Group();
  const hues = [0x3a5e30, 0x466b38, 0x2f4f28];
  for (let i = 0; i < 3; i++) {
    const r = (0.2 + rand() * 0.2) * scale;
    const blob = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), matte(hues[i % 3]));
    blob.position.set((rand() - 0.5) * 0.4, r * 0.8, (rand() - 0.5) * 0.4);
    g.add(blob);
  }
  return g;
}

function palm(rand) {
  const g = new THREE.Group();
  const lean = (rand() - 0.5) * 0.5;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 3.2, 10), matte(0x9a7a52));
  trunk.position.y = 1.6;
  trunk.rotation.z = lean;
  g.add(trunk);
  const top = new THREE.Vector3(-Math.sin(lean) * 3.2, 1.6 + Math.cos(lean) * 1.6, 0);
  const leafMat = matte(0x3d8a3d);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.9, 6), leafMat);
    leaf.position.set(top.x + Math.sin(a) * 0.72, top.y + 0.15, Math.cos(a) * 0.72);
    leaf.rotation.set(Math.cos(a) * 1.25, 0, -Math.sin(a) * 1.25);
    leaf.scale.z = 0.45;
    g.add(leaf);
  }
  const coco = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), matte(0x6b4a2e));
  coco.position.set(top.x + 0.1, top.y - 0.05, 0.1);
  g.add(coco);
  return g;
}

// Textura de ventanas iluminadas para los edificios nocturnos.
function windowsTexture(rand, w = 6, h = 14) {
  const c = document.createElement('canvas');
  c.width = w * 8; c.height = h * 8;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#14161c';
  ctx.fillRect(0, 0, c.width, c.height);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (rand() < 0.4) {
        ctx.fillStyle = rand() < 0.8 ? '#e8c87a' : '#9fd4ff';
        ctx.globalAlpha = 0.5 + rand() * 0.5;
        ctx.fillRect(x * 8 + 2, y * 8 + 2, 4, 4);
        ctx.globalAlpha = 1;
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

export const ENVIRONMENTS = {
  studio: {
    name: 'Estudio',
    bg: 0x0c0e11, fog: [30, 80], ground: 0x23262b,
    hemi: { sky: 0x9db4d4, ground: 0x30281f, intensity: 0.25 },
    groundTex: GROUND_TEX.concrete,
    build() { return new THREE.Group(); },
  },

  city: {
    name: 'Ciudad (noche)',
    bg: 0x0b0d16, fog: [25, 70], ground: 0x1d1f24,
    hemi: { sky: 0x4a5a8a, ground: 0x1a160f, intensity: 0.18 },
    groundTex: GROUND_TEX.asphalt,
    build() {
      const g = new THREE.Group();
      const rand = rng(1234);
      // anillo de edificios
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2 + rand() * 0.15;
        const dist = 16 + rand() * 14;
        const bw = 3 + rand() * 4, bh = 6 + rand() * 16, bd = 3 + rand() * 4;
        const mat = new THREE.MeshStandardMaterial({
          color: 0x23262e, roughness: .9,
          emissive: 0xffffff, emissiveMap: windowsTexture(rand), emissiveIntensity: 0.9,
        });
        const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
        b.position.set(Math.sin(a) * dist, bh / 2, Math.cos(a) * dist);
        b.rotation.y = rand() * Math.PI;
        g.add(b);
      }
      // farolas lejanas (solo glow, sin coste de luz real)
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.3;
        const glow = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffc878 }));
        glow.position.set(Math.sin(a) * 11, 3.2, Math.cos(a) * 11);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 3.2, 10), matte(0x2a2d33));
        pole.position.set(Math.sin(a) * 11, 1.6, Math.cos(a) * 11);
        g.add(glow, pole);
      }
      // luna fría tenue
      g.add(envSun({ kelvin: 9000, intensity: 0.35, position: [-12, 18, -8] }));
      return g;
    },
  },

  park: {
    name: 'Parque',
    bg: 0x9cc4e8, fog: [35, 95], ground: 0x466b3c,
    hemi: { sky: 0xcfe3ff, ground: 0x3d5232, intensity: 0.85 },
    groundTex: () => GROUND_TEX.grass(),
    build() {
      const g = new THREE.Group();
      const rand = rng(5678);
      for (let i = 0; i < 20; i++) {
        const a = rand() * Math.PI * 2;
        const dist = 9 + rand() * 18;
        const t = (rand() < 0.7 ? leafyTree : pine)(rand, 0.8 + rand() * 1.0);
        t.position.set(Math.sin(a) * dist, 0, Math.cos(a) * dist);
        t.rotation.y = rand() * Math.PI;
        g.add(t);
      }
      for (let i = 0; i < 10; i++) {
        const a = rand() * Math.PI * 2;
        const dist = 8 + rand() * 16;
        const b = bush(rand, 0.8 + rand());
        b.position.set(Math.sin(a) * dist, 0, Math.cos(a) * dist);
        g.add(b);
      }
      // sendero
      const path = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 50), matte(0xb3a07a));
      path.rotation.x = -Math.PI / 2;
      path.position.set(5.5, 0.005, 0);
      g.add(path);
      g.add(envSun({ kelvin: 5600, intensity: 2.6, position: [10, 16, 7] }));
      return g;
    },
  },

  mountain: {
    name: 'Bosque',
    bg: 0x8fae9a, fog: [12, 48], ground: 0x33482b,
    hemi: { sky: 0xb8d4c0, ground: 0x2c3a24, intensity: 0.55 },
    groundTex: GROUND_TEX.forest,
    build() {
      const g = new THREE.Group();
      const rand = rng(9012);
      // bosque denso: pinos y árboles de hoja en varias coronas
      for (let i = 0; i < 46; i++) {
        const a = rand() * Math.PI * 2;
        const dist = 8.5 + Math.pow(rand(), 0.7) * 22;
        const t = (rand() < 0.6 ? pine : leafyTree)(rand, 0.9 + rand() * 1.4);
        t.position.set(Math.sin(a) * dist, 0, Math.cos(a) * dist);
        t.rotation.y = rand() * Math.PI * 2;
        g.add(t);
      }
      // sotobosque: arbustos, rocas y un tronco caído
      for (let i = 0; i < 18; i++) {
        const a = rand() * Math.PI * 2;
        const dist = 7.5 + rand() * 16;
        if (rand() < 0.6) {
          const b = bush(rand, 0.7 + rand());
          b.position.set(Math.sin(a) * dist, 0, Math.cos(a) * dist);
          g.add(b);
        } else {
          const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3 + rand() * 0.5, 1), matte(0x6e7268));
          rock.position.set(Math.sin(a) * dist, 0.2, Math.cos(a) * dist);
          rock.rotation.set(rand() * 3, rand() * 3, rand() * 3);
          rock.scale.y = 0.7;
          g.add(rock);
        }
      }
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 2.6, 12), matte(0x55402c));
      log.rotation.set(Math.PI / 2, 0, 0.4);
      log.position.set(-6, 0.2, 5);
      g.add(log);
      // sol bajo filtrándose entre los árboles
      g.add(envSun({ kelvin: 4600, intensity: 1.9, position: [-14, 9, 6] }));
      return g;
    },
  },

  beach: {
    name: 'Playa',
    bg: 0xaed6ea, fog: [40, 110], ground: 0xd9c391,
    hemi: { sky: 0xd9ecff, ground: 0x9a8a64, intensity: 1.0 },
    groundTex: GROUND_TEX.sand,
    build() {
      const g = new THREE.Group();
      const rand = rng(3456);
      // mar en dos tonos
      const sea = new THREE.Mesh(
        new THREE.PlaneGeometry(80, 50),
        new THREE.MeshStandardMaterial({ color: 0x1f6f9a, roughness: .2, metalness: .15 })
      );
      sea.rotation.x = -Math.PI / 2;
      sea.position.set(0, 0.02, -36);
      const shallow = new THREE.Mesh(
        new THREE.PlaneGeometry(80, 4),
        new THREE.MeshStandardMaterial({ color: 0x4fa8c4, roughness: .25, transparent: true, opacity: .85 })
      );
      shallow.rotation.x = -Math.PI / 2;
      shallow.position.set(0, 0.025, -13);
      g.add(sea, shallow);
      // espuma de la orilla
      const shore = new THREE.Mesh(
        new THREE.PlaneGeometry(80, 1.4),
        new THREE.MeshStandardMaterial({ color: 0xe8f4f4, roughness: .5, transparent: true, opacity: .75 })
      );
      shore.rotation.x = -Math.PI / 2;
      shore.position.set(0, 0.03, -11.2);
      g.add(shore);
      // palmeras y rocas
      for (let i = 0; i < 9; i++) {
        const p = palm(rand);
        const a = rand() * Math.PI - Math.PI / 2; // mitad de tierra
        const dist = 10 + rand() * 14;
        p.position.set(Math.sin(a) * dist, 0, Math.abs(Math.cos(a)) * dist * 0.6 + 2);
        p.rotation.y = rand() * Math.PI * 2;
        g.add(p);
      }
      for (let i = 0; i < 5; i++) {
        const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.25 + rand() * 0.4, 1), matte(0x9a948a));
        rock.position.set(-8 + rand() * 16, 0.15, -9 + rand() * 3);
        rock.scale.y = 0.6;
        g.add(rock);
      }
      g.add(envSun({ kelvin: 5800, intensity: 3.0, position: [8, 18, -10] }));
      return g;
    },
  },
};

// Aplica un entorno a la escena. Devuelve el grupo de paisaje creado.
export function applyEnvironment(key, { scene, ground, hemi, oldGroup }) {
  const env = ENVIRONMENTS[key] ?? ENVIRONMENTS.studio;
  if (oldGroup) {
    oldGroup.traverse((o) => {
      o.geometry?.dispose?.();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose?.());
    });
    scene.remove(oldGroup);
  }
  scene.background = new THREE.Color(env.bg);
  scene.fog.color.set(env.bg);
  scene.fog.near = env.fog[0];
  scene.fog.far = env.fog[1];
  hemi.color.set(env.hemi.sky);
  hemi.groundColor.set(env.hemi.ground);
  hemi.intensity = env.hemi.intensity;

  // suelo: textura procedural si el entorno la define
  ground.material.map?.dispose();
  const tex = env.groundTex ? env.groundTex() : null;
  ground.material.map = tex;
  ground.material.color.set(tex ? 0xffffff : env.ground);
  ground.material.needsUpdate = true;

  const group = env.build();
  group.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.raycast = () => {}; }
  });
  scene.add(group);
  return group;
}
