// Fábrica de assets: construye los objetos 3D del set a partir de un id del catálogo.
// Cada asset es un THREE.Group con userData = { assetId, label, ...params }.
// Los helpers (conos de luz, frustums) van en la capa 1 para ocultarse en la vista de cámara.

import * as THREE from 'three';
import { SENSORS } from './catalog.js';

export const HELPER_LAYER = 1;

// envMapIntensity moderado: reflejos sutiles del entorno PBR sin lavar la luz del set.
const MAT = {
  metal:  (c = 0x3a3f46) => Object.assign(new THREE.MeshStandardMaterial({ color: c, roughness: .42, metalness: .78 }), { envMapIntensity: .55 }),
  matte:  (c) => Object.assign(new THREE.MeshStandardMaterial({ color: c, roughness: .88, metalness: 0 }), { envMapIntensity: .18 }),
  wood:   () => Object.assign(new THREE.MeshStandardMaterial({ color: 0x8a6240, roughness: .72 }), { envMapIntensity: .25 }),
  fabric: (c) => Object.assign(new THREE.MeshStandardMaterial({ color: c, roughness: 1 }), { envMapIntensity: .1 }),
  glow:   (c = 0xfff2d9) => new THREE.MeshBasicMaterial({ color: c }),
};

// Textura de texto (marcas de cámaras y aparatos de luz).
function labelTexture(text, { bg = '#111214', fg = '#e8e8e8', w = 256, h = 96, size = 38 } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = fg;
  ctx.font = `bold ${size}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function brandPlate(text, w, h, opts = {}) {
  return new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: labelTexture(text, opts) })
  );
}

function setShadows(group) {
  group.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
  });
}

// Conversión Kelvin → color RGB (aproximación de Tanner Helland).
export function kelvinToColor(k) {
  const t = k / 100;
  let r, g, b;
  if (t <= 66) {
    r = 255;
    g = Math.min(255, Math.max(0, 99.47 * Math.log(t) - 161.12));
    b = t <= 19 ? 0 : Math.min(255, Math.max(0, 138.52 * Math.log(t - 10) - 305.04));
  } else {
    r = Math.min(255, Math.max(0, 329.7 * Math.pow(t - 60, -0.1332)));
    g = Math.min(255, Math.max(0, 288.12 * Math.pow(t - 60, -0.0755)));
    b = 255;
  }
  return new THREE.Color(r / 255, g / 255, b / 255);
}

// ── Personajes ──────────────────────────────────────────────

// Actor articulado: esqueleto jerárquico de grupos. Cada articulación es un
// grupo cuya rotación se controla desde el panel (o con poses predefinidas).
// Mira hacia +Z. userData.joints = { nombre: grupo }, userData.rig = raíz posable.

export const JOINT_NAMES = [
  'torso', 'cuello',
  'hombro-izq', 'codo-izq', 'hombro-der', 'codo-der',
  'cadera-izq', 'rodilla-izq', 'cadera-der', 'rodilla-der',
];

// Poses: rotaciones [x,y,z] en radianes por articulación; rig = [rotX, offsetY].
// x− adelanta el miembro, x+ lo atrasa (flexión); z abre lateralmente.
export const POSES = {
  'de-pie': {
    joints: { 'hombro-izq': [0, 0, -0.08], 'hombro-der': [0, 0, 0.08] },
  },
  'caminando': {
    joints: {
      'cadera-izq': [-0.45, 0, 0], 'rodilla-izq': [0.25, 0, 0],
      'cadera-der': [0.35, 0, 0],  'rodilla-der': [0.65, 0, 0],
      'hombro-izq': [0.45, 0, -0.08], 'hombro-der': [-0.45, 0, 0.08],
      'codo-izq': [-0.3, 0, 0], 'codo-der': [-0.5, 0, 0],
      'torso': [0.06, 0, 0],
    },
  },
  'corriendo': {
    joints: {
      'cadera-izq': [-0.9, 0, 0], 'rodilla-izq': [0.5, 0, 0],
      'cadera-der': [0.55, 0, 0], 'rodilla-der': [1.5, 0, 0],
      'hombro-izq': [0.8, 0, -0.1], 'hombro-der': [-0.8, 0, 0.1],
      'codo-izq': [-1.2, 0, 0], 'codo-der': [-1.2, 0, 0],
      'torso': [0.28, 0, 0],
    },
    rig: [0, -0.06],
  },
  'sentado': {
    joints: {
      'cadera-izq': [-1.5, 0, 0.06], 'rodilla-izq': [1.5, 0, 0],
      'cadera-der': [-1.5, 0, -0.06], 'rodilla-der': [1.5, 0, 0],
      'torso': [0.08, 0, 0],
      'hombro-izq': [-0.25, 0, -0.08], 'hombro-der': [-0.25, 0, 0.08],
      'codo-izq': [-0.5, 0, 0], 'codo-der': [-0.5, 0, 0],
    },
    rig: [0, -0.42],
  },
  'tumbado': {
    joints: {
      'hombro-izq': [0, 0, -0.25], 'hombro-der': [0, 0, 0.25],
      'cuello': [0.15, 0, 0],
    },
    rig: [-Math.PI / 2, -0.71],
  },
  'en-bici': {
    joints: {
      'torso': [0.55, 0, 0],
      'cadera-izq': [-1.25, 0, 0.05], 'rodilla-izq': [1.3, 0, 0],
      'cadera-der': [-0.55, 0, -0.05], 'rodilla-der': [0.55, 0, 0],
      'hombro-izq': [-0.95, 0, -0.12], 'hombro-der': [-0.95, 0, 0.12],
      'codo-izq': [-0.3, 0, 0], 'codo-der': [-0.3, 0, 0],
      'cuello': [-0.35, 0, 0],
    },
    rig: [0, -0.04],
  },
  'agachado': {
    joints: {
      'cadera-izq': [-2.1, 0, 0.1], 'rodilla-izq': [2.3, 0, 0],
      'cadera-der': [-2.1, 0, -0.1], 'rodilla-der': [2.3, 0, 0],
      'torso': [0.5, 0, 0],
      'hombro-izq': [-0.7, 0, -0.1], 'hombro-der': [-0.7, 0, 0.1],
      'codo-izq': [-0.8, 0, 0], 'codo-der': [-0.8, 0, 0],
    },
    rig: [0, -0.62],
  },
  'saludando': {
    joints: {
      'hombro-izq': [0, 0, -0.08],
      'hombro-der': [0, 0, 2.55], 'codo-der': [-0.4, 0, 0],
      'cuello': [0, 0, -0.1],
    },
  },
  't-pose': {
    joints: { 'hombro-izq': [0, 0, -1.57], 'hombro-der': [0, 0, 1.57] },
  },
};

export function applyPose(g, poseName) {
  const pose = POSES[poseName];
  if (!pose || !g.userData.joints) return;
  for (const name of JOINT_NAMES) {
    const [x, y, z] = pose.joints?.[name] ?? [0, 0, 0];
    g.userData.joints[name].rotation.set(x, y, z);
  }
  const [rigRot, rigY] = pose.rig ?? [0, 0];
  g.userData.rig.rotation.set(rigRot, 0, 0);
  g.userData.rig.position.y = rigY;
  g.userData.poseName = poseName;
}

function buildMannequin(color, initialPose = 'de-pie') {
  const g = new THREE.Group();
  const shirt = MAT.matte(color);
  const pants = MAT.matte(new THREE.Color(color).multiplyScalar(0.42).getHex());
  const skin = MAT.matte(0xd9b38c);
  const shoes = MAT.matte(0x26282c);
  const hair = MAT.matte(0x4a3526);

  const limb = (r, len, mat) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 8, 20), mat);
    m.position.y = -(len / 2 + r * 0.4);
    return m;
  };
  const joint = (parent, x, y, z) => {
    const j = new THREE.Group();
    j.position.set(x, y, z);
    parent.add(j);
    return j;
  };

  const rig = new THREE.Group();
  g.add(rig);

  // pelvis (raíz del esqueleto, a la altura de la cadera)
  const pelvisJ = joint(rig, 0, 0.88, 0);
  const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.1, 8, 20), pants);
  pelvis.scale.z = 0.78;
  pelvisJ.add(pelvis);

  // torso y cabeza
  const torsoJ = joint(pelvisJ, 0, 0.1, 0);
  const abdomen = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.16, 8, 20), shirt);
  abdomen.position.y = 0.1;
  abdomen.scale.z = 0.75;
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.18, 8, 20), shirt);
  chest.position.y = 0.3;
  chest.scale.z = 0.72;
  torsoJ.add(abdomen, chest);

  const neckJ = joint(torsoJ, 0, 0.44, 0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.05, 0.09, 16), skin);
  neck.position.y = 0.04;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.103, 28, 20), skin);
  head.position.y = 0.16;
  head.scale.set(0.92, 1.05, 0.96);
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.106, 28, 16, 0, Math.PI * 2, 0, Math.PI / 1.9), hair);
  hairCap.position.set(0, 0.175, -0.012);
  hairCap.scale.set(0.94, 1.02, 0.98);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.035, 10), skin);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.155, 0.1);
  neckJ.add(neck, head, hairCap, nose);

  // brazos: hombro → codo → mano
  const arms = {};
  for (const [side, sx] of [['izq', -1], ['der', 1]]) {
    const shoulderJ = joint(torsoJ, sx * 0.205, 0.37, 0);
    const upper = limb(0.046, 0.18, shirt);
    shoulderJ.add(upper);
    const elbowJ = joint(shoulderJ, 0, -0.28, 0);
    const fore = limb(0.039, 0.16, skin);
    elbowJ.add(fore);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), skin);
    hand.position.y = -0.27;
    hand.scale.set(0.8, 1.15, 0.55);
    elbowJ.add(hand);
    arms[`hombro-${side}`] = shoulderJ;
    arms[`codo-${side}`] = elbowJ;
  }

  // piernas: cadera → rodilla → pie
  const legs = {};
  for (const [side, sx] of [['izq', -1], ['der', 1]]) {
    const hipJ = joint(pelvisJ, sx * 0.095, -0.04, 0);
    const thigh = limb(0.062, 0.26, pants);
    hipJ.add(thigh);
    const kneeJ = joint(hipJ, 0, -0.4, 0);
    const shin = limb(0.05, 0.24, pants);
    kneeJ.add(shin);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.05, 0.21), shoes);
    foot.position.set(0, -0.415, 0.045);
    kneeJ.add(foot);
    legs[`cadera-${side}`] = hipJ;
    legs[`rodilla-${side}`] = kneeJ;
  }

  g.userData.rig = rig;
  g.userData.joints = { 'torso': torsoJ, 'cuello': neckJ, ...arms, ...legs };
  g.userData.poseable = true;
  applyPose(g, initialPose);
  return g;
}

// ── Luces ───────────────────────────────────────────────────

function buildLightStand(height = 1.6) {
  const g = new THREE.Group();
  const mat = MAT.metal();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, height, 16), mat);
  pole.position.y = height / 2;
  g.add(pole);
  for (let i = 0; i < 3; i++) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.55, 10), mat);
    const a = (i / 3) * Math.PI * 2;
    leg.position.set(Math.sin(a) * 0.18, 0.12, Math.cos(a) * 0.18);
    leg.rotation.set(Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9);
    g.add(leg);
  }
  return g;
}

function makeSpotRig(g, { y, kelvin, intensity, angle, penumbra, distance = 18 }) {
  const light = new THREE.SpotLight(0xffffff, intensity, distance, angle, penumbra, 1.2);
  light.color.copy(kelvinToColor(kelvin));
  light.position.set(0, y, 0.12);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  const target = new THREE.Object3D();
  target.position.set(0, y, 3);
  g.add(light, target);
  light.target = target;

  // Cono guía (solo visible en el editor, capa de helpers).
  const coneGeo = new THREE.ConeGeometry(1, 1, 18, 1, true);
  coneGeo.rotateX(-Math.PI / 2);          // apunta a +Z
  coneGeo.translate(0, 0, 0.5);           // vértice en el origen
  const cone = new THREE.Mesh(
    coneGeo,
    new THREE.MeshBasicMaterial({ color: 0xffe28a, wireframe: true, transparent: true, opacity: 0.25, depthWrite: false })
  );
  cone.position.copy(light.position);
  cone.layers.set(HELPER_LAYER);
  cone.raycast = () => {};
  g.add(cone);

  g.userData.light = light;
  g.userData.beamCone = cone;
  updateBeamCone(g);
}

// Ajusta el cono guía al ángulo del foco.
export function updateBeamCone(g) {
  const cone = g.userData.beamCone;
  const light = g.userData.light;
  if (!cone || !light || !light.isSpotLight) return;
  const len = 2.5;
  const r = Math.tan(light.angle) * len;
  cone.scale.set(r, r, len);
}

function buildFresnel() {
  const g = new THREE.Group();
  g.add(buildLightStand(1.5));
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.3, 24), MAT.metal(0x23262b));
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 1.55, 0);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.12, 24), MAT.glow());
  lens.position.set(0, 1.55, 0.16);
  g.add(body, lens);
  g.userData.glowMesh = lens;
  makeSpotRig(g, { y: 1.55, kelvin: 3200, intensity: 60, angle: 0.45, penumbra: 0.35 });
  return g;
}

function buildParcan() {
  const g = new THREE.Group();
  g.add(buildLightStand(1.7));
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.34, 22), MAT.metal(0x1d1f23));
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 1.75, 0);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.09, 22), MAT.glow(0xfff7e6));
  lens.position.set(0, 1.75, 0.18);
  g.add(body, lens);
  g.userData.glowMesh = lens;
  makeSpotRig(g, { y: 1.75, kelvin: 5600, intensity: 90, angle: 0.22, penumbra: 0.08 });
  return g;
}

function buildSoftbox() {
  const g = new THREE.Group();
  g.add(buildLightStand(1.6));
  const w = 0.9, h = 0.6;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.18), MAT.matte(0x16181b));
  frame.position.set(0, 1.65, -0.06);
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), MAT.glow());
  panel.position.set(0, 1.65, 0.04);
  g.add(frame, panel);
  g.userData.glowMesh = panel;

  const light = new THREE.RectAreaLight(0xffffff, 12, w, h);
  light.color.copy(kelvinToColor(5600));
  light.position.set(0, 1.65, 0.05);
  g.add(light);
  g.userData.light = light;
  return g;
}

function buildLedTube() {
  const g = new THREE.Group();
  g.add(buildLightStand(1.2));
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 10), MAT.glow(0xe8f0ff));
  tube.position.y = 1.3;
  tube.rotation.z = Math.PI / 2;
  g.add(tube);
  g.userData.glowMesh = tube;

  const light = new THREE.RectAreaLight(0xffffff, 10, 1.1, 0.06);
  light.color.copy(kelvinToColor(6500));
  light.position.set(0, 1.3, 0.03);
  g.add(light);
  g.userData.light = light;
  return g;
}

function buildChinaBall() {
  const g = new THREE.Group();
  g.add(buildLightStand(1.9));
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.22, 28, 20), MAT.glow(0xfff0dd));
  ball.position.y = 1.7;
  g.add(ball);
  g.userData.glowMesh = ball;

  const light = new THREE.PointLight(0xffffff, 25, 14, 1.6);
  light.color.copy(kelvinToColor(3600));
  light.position.y = 1.7;
  light.castShadow = true;
  light.shadow.mapSize.set(512, 512);
  g.add(light);
  g.userData.light = light;
  return g;
}

function buildSun() {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.SphereGeometry(0.25, 24, 18), MAT.glow(0xfff6c9));
  disc.position.y = 4;
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.01, 0.01, 4, 6),
    new THREE.MeshBasicMaterial({ color: 0x555a61, transparent: true, opacity: 0.4 })
  );
  pole.position.y = 2;
  pole.layers.set(HELPER_LAYER);
  g.add(disc, pole);
  g.userData.glowMesh = disc;

  const light = new THREE.DirectionalLight(0xffffff, 3.2);
  light.color.copy(kelvinToColor(5600));
  light.position.set(0, 4, 0);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.camera.left = -12; light.shadow.camera.right = 12;
  light.shadow.camera.top = 12;   light.shadow.camera.bottom = -12;
  const target = new THREE.Object3D();
  target.position.set(2, 0, 2);
  g.add(light, target);
  light.target = target;
  g.userData.light = light;
  return g;
}

function buildPractical() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.04, 16), MAT.metal(0x2b2520));
  base.position.y = 0.02;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.35, 8), MAT.metal(0x55483a));
  pole.position.y = 0.7;
  const shade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.2, 0.26, 24, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xf0dcb8, roughness: 1, side: THREE.DoubleSide, emissive: 0x8a6f3d, emissiveIntensity: .6 })
  );
  shade.position.y = 1.42;
  g.add(base, pole, shade);
  g.userData.glowMesh = shade;

  const light = new THREE.PointLight(0xffffff, 12, 8, 1.8);
  light.color.copy(kelvinToColor(2700));
  light.position.y = 1.4;
  light.castShadow = true;
  light.shadow.mapSize.set(512, 512);
  g.add(light);
  g.userData.light = light;
  return g;
}

// ── Decorado ────────────────────────────────────────────────

const WALL_H = 2.8, WALL_W = 4, WALL_T = 0.12;
const wallMat = () => MAT.matte(0x9aa0a6);

function buildWall() {
  const g = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(WALL_W, WALL_H, WALL_T), wallMat());
  wall.position.y = WALL_H / 2;
  g.add(wall);
  return g;
}

function buildWallDoor() {
  const g = new THREE.Group();
  const mat = wallMat();
  const doorW = 0.95, doorH = 2.1, doorX = 0;
  const sideW = (WALL_W - doorW) / 2;
  const left = new THREE.Mesh(new THREE.BoxGeometry(sideW, WALL_H, WALL_T), mat);
  left.position.set(-(doorW + sideW) / 2, WALL_H / 2, 0);
  const right = left.clone();
  right.position.x = (doorW + sideW) / 2;
  const top = new THREE.Mesh(new THREE.BoxGeometry(doorW, WALL_H - doorH, WALL_T), mat);
  top.position.set(doorX, doorH + (WALL_H - doorH) / 2, 0);
  const door = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.06, doorH - 0.04, 0.05), MAT.wood());
  door.position.set(doorX - doorW / 2 + (doorW - 0.06) / 2 * Math.cos(0.7), doorH / 2, (doorW - 0.06) / 2 * Math.sin(0.7));
  door.rotation.y = -0.7;
  g.add(left, right, top, door);
  return g;
}

function buildWallWindow() {
  const g = new THREE.Group();
  const mat = wallMat();
  const winW = 1.4, winH = 1.2, sillY = 0.95;
  const sideW = (WALL_W - winW) / 2;
  const left = new THREE.Mesh(new THREE.BoxGeometry(sideW, WALL_H, WALL_T), mat);
  left.position.set(-(winW + sideW) / 2, WALL_H / 2, 0);
  const right = left.clone();
  right.position.x = (winW + sideW) / 2;
  const bottom = new THREE.Mesh(new THREE.BoxGeometry(winW, sillY, WALL_T), mat);
  bottom.position.set(0, sillY / 2, 0);
  const top = new THREE.Mesh(new THREE.BoxGeometry(winW, WALL_H - sillY - winH, WALL_T), mat);
  top.position.set(0, sillY + winH + (WALL_H - sillY - winH) / 2, 0);
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(winW - 0.08, winH - 0.08),
    new THREE.MeshStandardMaterial({ color: 0xbfe3ff, transparent: true, opacity: 0.25, roughness: .1, side: THREE.DoubleSide })
  );
  glass.position.set(0, sillY + winH / 2, 0);
  g.add(left, right, bottom, top, glass);
  return g;
}

function buildColumn() {
  const g = new THREE.Group();
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, WALL_H, 14), MAT.matte(0xb9bec4));
  col.position.y = WALL_H / 2;
  g.add(col);
  return g;
}

// ── Atrezo ──────────────────────────────────────────────────

function buildTable() {
  const g = new THREE.Group();
  const mat = MAT.wood();
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 0.8), mat);
  top.position.y = 0.74;
  g.add(top);
  for (const [x, z] of [[-0.62, -0.32], [0.62, -0.32], [-0.62, 0.32], [0.62, 0.32]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.06), mat);
    leg.position.set(x, 0.36, z);
    g.add(leg);
  }
  return g;
}

function buildChair() {
  const g = new THREE.Group();
  const mat = MAT.wood();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 0.45), mat);
  seat.position.y = 0.45;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.5, 0.05), mat);
  back.position.set(0, 0.72, -0.2);
  g.add(seat, back);
  for (const [x, z] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.43, 0.04), mat);
    leg.position.set(x, 0.215, z);
    g.add(leg);
  }
  return g;
}

function buildSofa() {
  const g = new THREE.Group();
  const mat = MAT.fabric(0x4a5568);
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.45, 0.85), mat);
  base.position.y = 0.28;
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 0.2), mat);
  back.position.set(0, 0.7, -0.33);
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 0.85), mat);
  armL.position.set(-0.8, 0.6, 0);
  const armR = armL.clone();
  armR.position.x = 0.8;
  g.add(base, back, armL, armR);
  return g;
}

function buildAppleBox() {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.3), MAT.wood());
  box.position.y = 0.1;
  g.add(box);
  return g;
}

function buildPlant() {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.28, 12), MAT.matte(0x8a4b32));
  pot.position.y = 0.14;
  g.add(pot);
  const leafMat = MAT.matte(0x3d7a3d);
  for (let i = 0; i < 6; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.6, 6), leafMat);
    const a = (i / 6) * Math.PI * 2;
    leaf.position.set(Math.sin(a) * 0.08, 0.55, Math.cos(a) * 0.08);
    leaf.rotation.set(Math.cos(a) * 0.45, 0, -Math.sin(a) * 0.45);
    g.add(leaf);
  }
  return g;
}

function buildCStand() {
  const g = new THREE.Group();
  g.add(buildLightStand(1.6));
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.8, 6), MAT.metal());
  arm.rotation.z = Math.PI / 2;
  arm.position.set(0.3, 1.6, 0);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.45, 0.015), MAT.matte(0x0a0a0a));
  flag.position.set(0.65, 1.45, 0);
  g.add(arm, flag);
  return g;
}

// ── Cámara ──────────────────────────────────────────────────

export function computeFov(focal, sensorKey) {
  const h = SENSORS[sensorKey].height;
  return THREE.MathUtils.radToDeg(2 * Math.atan(h / (2 * focal)));
}

// Modelos de cámara: dimensiones del cuerpo, color, acento y sensor por defecto.
const CAMERA_MODELS = {
  'cam-komodo':  { short: 'Komodo-X',  brand: 'RED',     bodyDim: [0.11, 0.11, 0.13], body: 0x1a1a1d, accent: 0xcc2222, plateBg: '#1a1a1d', plateFg: '#e03c3c', sensor: 's35' },
  'cam-alexa':   { short: 'Alexa 35',  brand: 'ARRI',    bodyDim: [0.19, 0.17, 0.32], body: 0x2e3338, accent: 0x3a6ea5, plateBg: '#2e3338', plateFg: '#cfe0f0', sensor: 's35' },
  'cam-pyxis6':  { short: 'PYXIS 6K',  brand: 'PYXIS',   bodyDim: [0.15, 0.11, 0.18], body: 0x141416, accent: 0xff7a00, plateBg: '#141416', plateFg: '#ff9a3c', sensor: 'ff'  },
  'cam-pyxis12': { short: 'PYXIS 12K', brand: 'PYXIS',   bodyDim: [0.15, 0.11, 0.18], body: 0x141416, accent: 0xff7a00, plateBg: '#141416', plateFg: '#ff9a3c', sensor: 'ff'  },
  'camera':      { short: 'Cine',      brand: 'CINE',    bodyDim: [0.22, 0.20, 0.34], body: 0x16181c, accent: 0x4f8cff, plateBg: '#16181c', plateFg: '#9fc4ff', sensor: 's35' },
};

// Modelos GLB reales para los cuerpos de cámara. app.js lo rellena al arrancar
// si encuentra `models/<id>.glb`; si no, se usa el cuerpo procedural.
export const CAMERA_GLB = new Map();

function buildCamera(modelId = 'camera') {
  const spec = CAMERA_MODELS[modelId] ?? CAMERA_MODELS.camera;
  const g = new THREE.Group();
  const [bw, bh, bd] = spec.bodyDim;
  const headY = 1.5;

  // trípode
  g.add(buildLightStand(headY - bh / 2 - 0.04));

  // cuerpo: GLB real si está disponible, si no el procedural
  const bodyGroup = new THREE.Group();
  g.add(bodyGroup);

  const glb = CAMERA_GLB.get(modelId);
  if (glb) {
    const m = glb.clone(true);
    const box = new THREE.Box3().setFromObject(m);
    const size = box.getSize(new THREE.Vector3());
    const s = (bd * 2.2) / Math.max(size.x, size.y, size.z);
    m.scale.setScalar(s);
    const box2 = new THREE.Box3().setFromObject(m);
    const c = box2.getCenter(new THREE.Vector3());
    m.position.set(-c.x, headY - c.y, -c.z);
    bodyGroup.add(m);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), MAT.metal(spec.body));
    body.position.set(0, headY, 0);
    // óptica: barril + parasol, sin adornos
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.054, 0.17, 28), MAT.metal(0x0c0d0f));
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, headY, bd / 2 + 0.085);
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.05, 0.06, 28, 1, true), MAT.matte(0x0a0a0b));
    hood.rotation.x = -Math.PI / 2;
    hood.position.set(0, headY, bd / 2 + 0.19);
    const glass = new THREE.Mesh(
      new THREE.CircleGeometry(0.044, 24),
      Object.assign(new THREE.MeshStandardMaterial({ color: 0x101822, roughness: .05, metalness: .3 }), { envMapIntensity: 1.2 })
    );
    glass.position.set(0, headY, bd / 2 + 0.171);
    // raíles de soporte bajo el cuerpo
    for (const x of [-0.03, 0.03]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, bd + 0.18, 12), MAT.metal(0x4a4e55));
      rod.rotation.x = Math.PI / 2;
      rod.position.set(x, headY - bh / 2 - 0.03, 0.05);
      bodyGroup.add(rod);
    }
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, bd * 0.8), MAT.metal(0x202327));
    handle.position.set(0, headY + bh / 2 + 0.035, 0);
    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.02), MAT.metal(0x111214));
    monitor.position.set(0, headY + bh / 2 + 0.12, -bd / 4);
    const monitorScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.09), MAT.glow(0x9fd4ff));
    monitorScreen.position.set(0, headY + bh / 2 + 0.12, -bd / 4 - 0.011);
    monitorScreen.rotation.y = Math.PI;
    bodyGroup.add(body, lens, hood, glass, handle, monitor, monitorScreen);

    // placas de marca en ambos laterales
    const plateOpts = { bg: spec.plateBg, fg: spec.plateFg };
    const plateW = Math.min(bd * 0.85, 0.26), plateH = Math.min(bh * 0.55, 0.09);
    const plateL = brandPlate(spec.brand, plateW, plateH, plateOpts);
    plateL.position.set(-bw / 2 - 0.002, headY, 0);
    plateL.rotation.y = -Math.PI / 2;
    const plateR = brandPlate(spec.brand, plateW, plateH, plateOpts);
    plateR.position.set(bw / 2 + 0.002, headY, 0);
    plateR.rotation.y = Math.PI / 2;
    bodyGroup.add(plateL, plateR);

    // detalles por modelo
    if (modelId === 'cam-komodo') {
      // pantalla superior característica del Komodo
      const lcd = new THREE.Mesh(new THREE.PlaneGeometry(bw * 0.7, bd * 0.5), MAT.glow(0x8ab4c8));
      lcd.rotation.x = -Math.PI / 2;
      lcd.position.set(0, headY + bh / 2 + 0.001, 0.01);
      bodyGroup.add(lcd);
      // rejillas de ventilación laterales
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const vent = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.008, bd * 0.6), MAT.matte(0x0a0a0b));
          vent.position.set(sx * (bw / 2 + 0.001), headY - bh / 2 + 0.02 + i * 0.013, 0);
          bodyGroup.add(vent);
        }
      }
    } else if (modelId === 'cam-alexa') {
      // visor con brazo y ocular
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 12), MAT.metal(0x202327));
      arm.rotation.z = Math.PI / 2;
      arm.position.set(-bw / 2 - 0.07, headY + bh / 2 - 0.02, bd / 4);
      const evf = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.16), MAT.metal(0x26292e));
      evf.position.set(-bw / 2 - 0.14, headY + bh / 2 - 0.02, bd / 4 - 0.02);
      const eyecup = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.04, 18), MAT.matte(0x0a0a0b));
      eyecup.rotation.x = Math.PI / 2;
      eyecup.position.set(-bw / 2 - 0.14, headY + bh / 2 - 0.02, bd / 4 - 0.12);
      // empuñadura lateral
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.11, 14), MAT.matte(0x3d3a35));
      grip.position.set(bw / 2 + 0.04, headY - 0.02, bd / 2 - 0.06);
      grip.rotation.z = 0.25;
      bodyGroup.add(arm, evf, eyecup, grip);
    } else if (modelId.startsWith('cam-pyxis')) {
      // pantalla lateral abatible característica del PYXIS
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.015, bh * 0.8, bd * 0.8), MAT.metal(0x101113));
      side.position.set(bw / 2 + 0.01, headY, 0);
      const sideScreen = new THREE.Mesh(new THREE.PlaneGeometry(bd * 0.7, bh * 0.65), MAT.glow(0x9ab8c4));
      sideScreen.position.set(bw / 2 + 0.019, headY, 0);
      sideScreen.rotation.y = Math.PI / 2;
      bodyGroup.add(side, sideScreen);
    }
  }

  // cámara virtual (la que renderiza el PiP)
  const focal = 35, sensor = spec.sensor;
  const cam = new THREE.PerspectiveCamera(computeFov(focal, sensor), 16 / 9, 0.1, 200);
  cam.position.set(0, headY, bd / 2);
  cam.rotation.y = Math.PI; // three cameras miran a -Z; el cuerpo apunta a +Z
  g.add(cam);

  // cámara proxy con plano lejano corto: el helper dibuja una pirámide de
  // visión compacta en lugar de rayos hasta el infinito
  const proxy = new THREE.PerspectiveCamera(cam.fov, 16 / 9, 0.08, 2.2);
  proxy.position.copy(cam.position);
  proxy.rotation.copy(cam.rotation);
  g.add(proxy);
  const helper = new THREE.CameraHelper(proxy);
  helper.layers.set(HELPER_LAYER);
  g.userData.cameraHelper = helper; // se añade a la escena, no al grupo
  g.userData.helperCam = proxy;

  g.userData.camera = cam;
  g.userData.modelName = spec.short;
  g.userData.focal = focal;
  g.userData.sensor = sensor;
  return g;
}

// ── Luces Aputure / amaran ──────────────────────────────────

// COB con montura Bowens y distintos modificadores.
// modifier: 'reflector' | 'dome' | 'lantern' | 'spotlight' | 'panel-frame'
function buildCOB({ brand, plateFg, kelvin, intensity, angle, penumbra, headR = 0.11, modifier = 'reflector', standH = 1.6 }) {
  const g = new THREE.Group();
  g.add(buildLightStand(standH));
  const y = standH + 0.05;

  const head = new THREE.Mesh(new THREE.CylinderGeometry(headR, headR * 1.1, 0.26, 26), MAT.metal(0x1d1f23));
  head.rotation.x = Math.PI / 2;
  head.position.set(0, y, 0);
  g.add(head);

  const plate = brandPlate(brand, 0.18, 0.06, { bg: '#1d1f23', fg: plateFg, size: 30 });
  plate.position.set(0, y + headR * 1.1 + 0.005, 0);
  plate.rotation.x = -Math.PI / 2;
  g.add(plate);

  let glow;
  if (modifier === 'dome') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2),
      MAT.matte(0x111214)
    );
    dome.rotation.x = Math.PI / 2;
    dome.position.set(0, y, 0.28);
    glow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24), MAT.glow());
    glow.position.set(0, y, 0.62);
    g.add(dome, glow);
  } else if (modifier === 'lantern') {
    glow = new THREE.Mesh(new THREE.SphereGeometry(0.32, 28, 20), MAT.glow(0xfff0dd));
    glow.position.set(0, y, 0.32);
    g.add(glow);
  } else if (modifier === 'spotlight') {
    const snoot = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 0.4, 14), MAT.metal(0x101113));
    snoot.rotation.x = Math.PI / 2;
    snoot.position.set(0, y, 0.3);
    glow = new THREE.Mesh(new THREE.CircleGeometry(0.06, 14), MAT.glow());
    glow.position.set(0, y, 0.51);
    g.add(snoot, glow);
  } else {
    const refl = new THREE.Mesh(new THREE.CylinderGeometry(headR * 1.3, headR * 0.8, 0.14, 26, 1, true), MAT.metal(0x33363c));
    refl.rotation.x = Math.PI / 2;
    refl.position.set(0, y, 0.18);
    glow = new THREE.Mesh(new THREE.CircleGeometry(headR * 1.15, 18), MAT.glow());
    glow.position.set(0, y, 0.25);
    g.add(refl, glow);
  }
  g.userData.glowMesh = glow;

  if (modifier === 'dome' || modifier === 'lantern') {
    // fuentes suaves: luz de área (dome) o puntual (lantern)
    if (modifier === 'lantern') {
      const light = new THREE.PointLight(0xffffff, intensity, 16, 1.7);
      light.color.copy(kelvinToColor(kelvin));
      light.position.set(0, y, 0.32);
      light.castShadow = true;
      light.shadow.mapSize.set(512, 512);
      g.add(light);
      g.userData.light = light;
    } else {
      const light = new THREE.RectAreaLight(0xffffff, intensity, 0.84, 0.84);
      light.color.copy(kelvinToColor(kelvin));
      light.position.set(0, y, 0.63);
      g.add(light);
      g.userData.light = light;
    }
  } else {
    makeSpotRig(g, { y, kelvin, intensity, angle, penumbra });
    // reposiciona el foco en la boca del aparato
    g.userData.light.position.set(0, y, 0.2);
    g.userData.beamCone.position.set(0, y, 0.2);
  }
  return g;
}

function buildNova() {
  const g = new THREE.Group();
  g.add(buildLightStand(1.5));
  const w = 0.65, h = 0.4;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, h + 0.06, 0.1), MAT.metal(0x1d1f23));
  frame.position.set(0, 1.58, -0.04);
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), MAT.glow());
  panel.position.set(0, 1.58, 0.02);
  const plate = brandPlate('aputure NOVA', 0.4, 0.05, { bg: '#1d1f23', fg: '#d8dce2', size: 26 });
  plate.position.set(0, 1.58 + h / 2 + 0.06, -0.04);
  g.add(frame, panel, plate);
  g.userData.glowMesh = panel;

  const light = new THREE.RectAreaLight(0xffffff, 14, w, h);
  light.color.copy(kelvinToColor(5600));
  light.position.set(0, 1.58, 0.03);
  g.add(light);
  g.userData.light = light;
  return g;
}

function buildMC() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.065, 0.02), MAT.metal(0x1d1f23));
  body.position.y = 0.035;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.055), MAT.glow());
  panel.position.set(0, 0.035, 0.011);
  g.add(body, panel);
  g.userData.glowMesh = panel;

  const light = new THREE.PointLight(0xffffff, 3, 4, 1.8);
  light.color.copy(kelvinToColor(5600));
  light.position.set(0, 0.04, 0.05);
  g.add(light);
  g.userData.light = light;
  return g;
}

function buildAmaranTube() {
  const g = new THREE.Group();
  g.add(buildLightStand(1.2));
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.2, 10), MAT.glow(0xf2f6ff));
  tube.position.y = 1.32;
  tube.rotation.z = Math.PI / 2;
  const capL = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 10), MAT.metal(0x1d1f23));
  capL.rotation.z = Math.PI / 2;
  capL.position.set(-0.63, 1.32, 0);
  const capR = capL.clone();
  capR.position.x = 0.63;
  g.add(tube, capL, capR);
  g.userData.glowMesh = tube;

  const light = new THREE.RectAreaLight(0xffffff, 11, 1.2, 0.07);
  light.color.copy(kelvinToColor(5600));
  light.position.set(0, 1.32, 0.04);
  g.add(light);
  g.userData.light = light;
  return g;
}

function buildAmaranFlex() {
  const g = new THREE.Group();
  g.add(buildLightStand(1.55));
  const w = 0.6, h = 1.2; // F22c ≈ 2×2 ft… en vertical 1×2 queda más útil
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), MAT.glow(0xfff4e4));
  panel.position.set(0, 1.4, 0.02);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.04, h + 0.04), MAT.matte(0xd84a14));
  back.position.set(0, 1.4, -0.005);
  back.rotation.y = Math.PI;
  g.add(panel, back);
  g.userData.glowMesh = panel;

  const light = new THREE.RectAreaLight(0xffffff, 9, w, h);
  light.color.copy(kelvinToColor(5600));
  light.position.set(0, 1.4, 0.03);
  g.add(light);
  g.userData.light = light;
  return g;
}

// ── Control de luz · Grip ───────────────────────────────────

function gripFrame(w, h, mat, { standH = 1.5, dual = false } = {}) {
  const g = new THREE.Group();
  if (dual) {
    const s1 = buildLightStand(standH); s1.position.x = -w / 2 - 0.1;
    const s2 = buildLightStand(standH); s2.position.x = w / 2 + 0.1;
    g.add(s1, s2);
  } else {
    g.add(buildLightStand(standH));
  }
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  panel.position.y = standH + h / 2 - 0.2;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, h + 0.05, 0.02), MAT.metal(0x2a2d33));
  frame.position.set(0, standH + h / 2 - 0.2, -0.015);
  g.add(frame, panel);
  return g;
}

const blackFabric = () => new THREE.MeshStandardMaterial({ color: 0x070708, roughness: 1, side: THREE.DoubleSide });
const diffFabric = () => new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 1, transparent: true, opacity: 0.55, side: THREE.DoubleSide });

function buildFlag()     { return gripFrame(0.6, 0.9, blackFabric()); }
function buildFloppy()   { return gripFrame(1.2, 1.2, blackFabric()); }
function buildDiffFrame(){ return gripFrame(1.2, 1.2, diffFabric()); }
function buildButterfly(){ return gripFrame(1.8, 1.8, diffFabric(), { dual: true, standH: 2.0 }); }

// Superficies que rebotan: llevan una luz de área tenue y editable para
// simular el rebote (apúntala como una luz más).
function bounceSurface(w, h, color, kelvin, standH = 1.5) {
  const g = gripFrame(w, h, new THREE.MeshStandardMaterial({ color, roughness: .4, metalness: color === 0xd9d9d9 ? .6 : 0, side: THREE.DoubleSide }), { standH });
  const light = new THREE.RectAreaLight(0xffffff, 2.5, w, h);
  light.color.copy(kelvinToColor(kelvin));
  light.position.set(0, standH + h / 2 - 0.2, 0.02);
  g.add(light);
  g.userData.light = light;
  return g;
}

function buildReflector5() {
  const g = new THREE.Group();
  g.add(buildLightStand(1.3));
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 28),
    new THREE.MeshStandardMaterial({ color: 0xd9d9d9, roughness: .25, metalness: .7, side: THREE.DoubleSide })
  );
  disc.position.set(0, 1.45, 0.02);
  g.add(disc);
  const light = new THREE.RectAreaLight(0xffffff, 2.5, 0.9, 0.9);
  light.color.copy(kelvinToColor(5600));
  light.position.set(0, 1.45, 0.04);
  g.add(light);
  g.userData.light = light;
  g.userData.glowMesh = disc;
  return g;
}

function buildPolyboard() { return bounceSurface(1.2, 1.2, 0xf5f5f0, 5600); }

function buildSandbag() {
  const g = new THREE.Group();
  const mat = MAT.fabric(0x14161a);
  const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.2, 4, 8), mat);
  a.rotation.z = Math.PI / 2;
  a.rotation.y = 0.5;
  a.position.y = 0.09;
  const b = a.clone();
  b.rotation.y = -0.5;
  b.position.set(0.05, 0.09, 0.12);
  g.add(a, b);
  return g;
}

// ── Set de rodaje ───────────────────────────────────────────

function buildDirectorChair() {
  const g = new THREE.Group();
  const wood = MAT.wood();
  const canvas = MAT.fabric(0x16181c);
  for (const s of [-1, 1]) {
    const legA = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.15, 0.04), wood);
    legA.position.set(s * 0.25, 0.45, 0.2);
    legA.rotation.x = 0.35;
    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.15, 0.04), wood);
    legB.position.set(s * 0.25, 0.45, -0.2);
    legB.rotation.x = -0.35;
    g.add(legA, legB);
  }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.02, 0.42), canvas);
  seat.position.y = 0.62;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.25, 0.02), canvas);
  back.position.set(0, 1.05, -0.21);
  g.add(seat, back);
  return g;
}

function buildVideoVillage() {
  const g = new THREE.Group();
  const cart = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.5), MAT.metal(0x202327));
  cart.position.y = 0.85;
  const lower = cart.clone(); lower.position.y = 0.35;
  for (const [x, z] of [[-0.32, -0.22], [0.32, -0.22], [-0.32, 0.22], [0.32, 0.22]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.85, 8), MAT.metal());
    leg.position.set(x, 0.43, z);
    g.add(leg);
  }
  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.03), MAT.metal(0x0c0d0f));
  screen.position.set(0, 1.15, -0.05);
  screen.rotation.x = -0.12;
  const display = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.32), MAT.glow(0x6fa8d4));
  display.position.set(0, 1.15, -0.032);
  display.rotation.x = -0.12;
  g.add(cart, lower, screen, display);
  return g;
}

function buildDolly() {
  const g = new THREE.Group();
  const railMat = MAT.metal(0x55585e);
  for (const x of [-0.32, 0.32]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.2, 10), railMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(x, 0.08, 0);
    g.add(rail);
  }
  for (const z of [-1.4, -0.45, 0.45, 1.4]) {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.04, 0.1), MAT.wood());
    tie.position.set(0, 0.045, z);
    g.add(tie);
  }
  const platform = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 0.75), MAT.metal(0x2a2d33));
  platform.position.set(0, 0.16, 0);
  g.add(platform);
  return g;
}

function buildBoomMic() {
  const g = new THREE.Group();
  g.add(buildLightStand(1.7));
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.6, 6), MAT.metal());
  arm.position.set(0.55, 1.95, 0);
  arm.rotation.z = Math.PI / 2 - 0.35;
  const mic = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.18, 4, 8), MAT.fabric(0x3a3d44));
  mic.position.set(1.25, 2.2, 0);
  mic.rotation.z = 1.1;
  g.add(arm, mic);
  return g;
}

// ── Decorado exterior ───────────────────────────────────────

function buildStreetlamp() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 3.6, 10), MAT.metal(0x2a2d33));
  pole.position.y = 1.8;
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.8, 8), MAT.metal(0x2a2d33));
  arm.rotation.z = Math.PI / 2;
  arm.position.set(0.4, 3.55, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.1, 0.18), MAT.metal(0x202327));
  head.position.set(0.75, 3.52, 0);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.14), MAT.glow(0xffc878));
  glow.rotation.x = Math.PI / 2;
  glow.position.set(0.75, 3.46, 0);
  g.add(pole, arm, head, glow);
  g.userData.glowMesh = glow;

  const light = new THREE.SpotLight(0xffffff, 40, 14, 0.7, 0.5, 1.3);
  light.color.copy(kelvinToColor(2200));
  light.position.set(0.75, 3.45, 0);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  const target = new THREE.Object3D();
  target.position.set(0.75, 0, 0);
  g.add(light, target);
  light.target = target;
  g.userData.light = light;
  return g;
}

function buildBench() {
  const g = new THREE.Group();
  const wood = MAT.wood();
  for (let i = 0; i < 4; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.035, 0.09), wood);
    slat.position.set(0, 0.45, -0.16 + i * 0.105);
    g.add(slat);
  }
  for (let i = 0; i < 3; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 0.035), wood);
    slat.position.set(0, 0.62 + i * 0.12, -0.24);
    slat.rotation.x = -0.15;
    g.add(slat);
  }
  const legMat = MAT.metal(0x2a2d33);
  for (const x of [-0.65, 0.65]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.45, 0.4), legMat);
    leg.position.set(x, 0.22, 0);
    g.add(leg);
  }
  return g;
}

function buildCar() {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: 0x8a1f1f, roughness: .35, metalness: .5 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.5, 4.1), paint);
  body.position.y = 0.55;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.45, 2.0), new THREE.MeshStandardMaterial({ color: 0x202830, roughness: .15, metalness: .4 }));
  cabin.position.set(0, 1.0, -0.2);
  g.add(body, cabin);
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 16);
  const wheelMat = MAT.matte(0x0c0d0f);
  for (const [x, z] of [[-0.8, 1.3], [0.8, 1.3], [-0.8, -1.3], [0.8, -1.3]]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(x, 0.32, z);
    g.add(w);
  }
  return g;
}

// ── Atrezo nuevo ────────────────────────────────────────────

function buildBed() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.25, 2.0), MAT.wood());
  base.position.y = 0.2;
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.2, 1.9), MAT.fabric(0xe8e2d4));
  mattress.position.y = 0.42;
  const pillow1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 0.35), MAT.fabric(0xf5f2ea));
  pillow1.position.set(-0.35, 0.56, -0.7);
  const pillow2 = pillow1.clone(); pillow2.position.x = 0.35;
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.7, 0.08), MAT.wood());
  head.position.set(0, 0.65, -1.0);
  g.add(base, mattress, pillow1, pillow2, head);
  return g;
}

function buildShelf() {
  const g = new THREE.Group();
  const wood = MAT.wood();
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.8, 0.3), wood);
  sideL.position.set(-0.48, 0.9, 0);
  const sideR = sideL.clone(); sideR.position.x = 0.48;
  g.add(sideL, sideR);
  for (let i = 0; i < 5; i++) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.03, 0.3), wood);
    board.position.set(0, 0.1 + i * 0.42, 0);
    g.add(board);
    if (i < 4) {
      // libros
      const bookColors = [0x6b3030, 0x2f4a6b, 0x4a6b30, 0x6b5a2f];
      for (let b = 0; b < 6; b++) {
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(0.05, 0.22 + (b % 3) * 0.04, 0.18),
          MAT.matte(bookColors[(i + b) % 4])
        );
        book.position.set(-0.38 + b * 0.09, 0.1 + i * 0.42 + 0.13, 0);
        g.add(book);
      }
    }
  }
  return g;
}

function buildRug() {
  const g = new THREE.Group();
  const rug = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.015, 28), MAT.fabric(0x6b3030));
  rug.position.y = 0.008;
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.016, 28), MAT.fabric(0x8a4a3a));
  inner.position.y = 0.009;
  g.add(rug, inner);
  return g;
}

function buildTV() {
  const g = new THREE.Group();
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.4, 0.4), MAT.wood());
  cabinet.position.y = 0.2;
  const screen = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.72, 0.05), MAT.metal(0x0c0d0f));
  screen.position.y = 0.85;
  const display = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.65), MAT.glow(0x4a6b8a));
  display.position.set(0, 0.85, 0.026);
  g.add(cabinet, screen, display);
  g.userData.glowMesh = display;
  return g;
}

// ── Registro ────────────────────────────────────────────────

const BUILDERS = {
  // cámaras
  'camera': () => buildCamera('camera'),
  'cam-komodo': () => buildCamera('cam-komodo'),
  'cam-alexa': () => buildCamera('cam-alexa'),
  'cam-pyxis6': () => buildCamera('cam-pyxis6'),
  'cam-pyxis12': () => buildCamera('cam-pyxis12'),
  // Aputure
  'ap-1200d': () => buildCOB({ brand: 'aputure', plateFg: '#e8e8e8', kelvin: 5600, intensity: 140, angle: 0.4, penumbra: 0.25, headR: 0.14, standH: 1.8 }),
  'ap-600d': () => buildCOB({ brand: 'aputure', plateFg: '#e8e8e8', kelvin: 5600, intensity: 90, angle: 0.42, penumbra: 0.25 }),
  'ap-300x': () => buildCOB({ brand: 'aputure', plateFg: '#e8e8e8', kelvin: 4300, intensity: 55, angle: 0.45, penumbra: 0.3 }),
  'ap-nova': buildNova,
  'ap-dome': () => buildCOB({ brand: 'aputure', plateFg: '#e8e8e8', kelvin: 5600, intensity: 16, modifier: 'dome' }),
  'ap-lantern': () => buildCOB({ brand: 'aputure', plateFg: '#e8e8e8', kelvin: 4500, intensity: 30, modifier: 'lantern', standH: 1.9 }),
  'ap-spotlight': () => buildCOB({ brand: 'aputure', plateFg: '#e8e8e8', kelvin: 5600, intensity: 110, angle: 0.14, penumbra: 0.05, modifier: 'spotlight', standH: 1.7 }),
  'ap-mc': buildMC,
  // amaran
  'am-200x': () => buildCOB({ brand: 'amaran', plateFg: '#ff9a3c', kelvin: 4300, intensity: 45, angle: 0.45, penumbra: 0.3, headR: 0.09, standH: 1.5 }),
  'am-t4c': buildAmaranTube,
  'am-f22c': buildAmaranFlex,
  // grip
  'flag': buildFlag,
  'floppy': buildFloppy,
  'diff-frame': buildDiffFrame,
  'butterfly': buildButterfly,
  'reflector5': buildReflector5,
  'polyboard': buildPolyboard,
  'sandbag': buildSandbag,
  // set de rodaje
  'director-chair': buildDirectorChair,
  'video-village': buildVideoVillage,
  'dolly': buildDolly,
  'boom-mic': buildBoomMic,
  // decorado exterior
  'streetlamp': buildStreetlamp,
  'bench': buildBench,
  'car': buildCar,
  // atrezo nuevo
  'bed': buildBed,
  'shelf': buildShelf,
  'rug': buildRug,
  'tv': buildTV,
  // luces clásicas
  'fresnel': buildFresnel,
  'parcan': buildParcan,
  'softbox': buildSoftbox,
  'ledtube': buildLedTube,
  'chinaball': buildChinaBall,
  'sun': buildSun,
  'practical': buildPractical,
  'actor-a': () => buildMannequin(0x4f8cff),
  'actor-b': () => buildMannequin(0xff7a4f),
  'actor-c': () => buildMannequin(0x6fd66f),
  'actor-sitting': () => buildMannequin(0xc77aff, true),
  'wall': buildWall,
  'wall-door': buildWallDoor,
  'wall-window': buildWallWindow,
  'column': buildColumn,
  'table': buildTable,
  'chair': buildChair,
  'sofa': buildSofa,
  'applebox': buildAppleBox,
  'plant': buildPlant,
  'cstand': buildCStand,
};

const DEFAULT_KELVIN = {
  fresnel: 3200, parcan: 5600, softbox: 5600, ledtube: 6500,
  chinaball: 3600, sun: 5600, practical: 2700,
  'ap-1200d': 5600, 'ap-600d': 5600, 'ap-300x': 4300, 'ap-nova': 5600,
  'ap-dome': 5600, 'ap-lantern': 4500, 'ap-spotlight': 5600, 'ap-mc': 5600,
  'am-200x': 4300, 'am-t4c': 5600, 'am-f22c': 5600,
  'reflector5': 5600, 'polyboard': 5600, 'streetlamp': 2200,
};

// Registra un modelo GLB/glTF como asset de la biblioteca. Lo escala si su
// tamaño es absurdo (unidades de exportación raras) y lo apoya en el suelo.
export function registerGlbAsset(id, object3D, { targetMax = null } = {}) {
  BUILDERS[id] = () => {
    const g = new THREE.Group();
    const m = object3D.clone(true);
    const box = new THREE.Box3().setFromObject(m);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    let s = 1;
    if (targetMax) s = targetMax / maxDim;
    else if (maxDim > 8 || maxDim < 0.05) s = 2 / maxDim;
    m.scale.setScalar(s);
    const box2 = new THREE.Box3().setFromObject(m);
    const c = box2.getCenter(new THREE.Vector3());
    m.position.set(-c.x, -box2.min.y, -c.z);
    g.add(m);
    return g;
  };
}

export function hasBuilder(id) { return !!BUILDERS[id]; }

export function createAsset(id, label) {
  const builder = BUILDERS[id];
  if (!builder) throw new Error(`Asset desconocido: ${id}`);
  const g = builder();
  g.userData.assetId = id;
  g.userData.label = label || id;
  g.userData.selectable = true;
  if (g.userData.light) {
    g.userData.kelvin = DEFAULT_KELVIN[id] ?? 5600;
    g.userData.baseIntensity = g.userData.light.intensity;
  }
  setShadows(g);
  return g;
}
