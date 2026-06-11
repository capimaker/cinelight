// CineLight — planificador de tomas 3D para cineastas.
// Visor principal + biblioteca drag & drop + propiedades + PiP de cámara + tomas.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CATALOG, FOCAL_LENGTHS, SENSORS, ENVIRONMENT_LIST } from './catalog.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createAsset, computeFov, kelvinToColor, updateBeamCone, HELPER_LAYER, CAMERA_GLB, registerGlbAsset, hasBuilder } from './assets.js';
import { applyEnvironment } from './environments.js';

RectAreaLightUniformsLib.init();

const STORAGE_KEY = 'cinelight-scene-v1';

// ── Escena base ─────────────────────────────────────────────

const viewport = document.getElementById('viewport');

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
viewport.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0c0e11);
scene.fog = new THREE.Fog(0x0c0e11, 30, 80);

// Cámara del editor (ve también la capa de helpers).
const editorCam = new THREE.PerspectiveCamera(55, 1, 0.1, 300);
editorCam.position.set(7, 6, 9);
editorCam.layers.enable(HELPER_LAYER);

const orbit = new OrbitControls(editorCam, renderer.domElement);
orbit.target.set(0, 1, 0);
orbit.maxPolarAngle = Math.PI / 2 - 0.02;
orbit.enableDamping = true;
orbit.dampingFactor = 0.08;
orbit.update();

// Entorno PBR sutil: da reflejos y volumen a metales y plásticos.
// Cada renderer (editor y PiP) necesita su propia textura PMREM porque
// los render targets no se comparten entre contextos WebGL.
const envTexMain = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = envTexMain;

// Suelo + rejilla
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 60),
  new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.95 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
ground.userData.isGround = true;
scene.add(ground);

const grid = new THREE.GridHelper(60, 60, 0x3a4048, 0x272c33);
grid.position.y = 0.001;
grid.layers.set(HELPER_LAYER);
grid.raycast = () => {};
scene.add(grid);

// Luz ambiente tenue de trabajo (para que el set nunca quede negro).
const hemi = new THREE.HemisphereLight(0x9db4d4, 0x30281f, 0.25);
scene.add(hemi);

// ── Entorno ─────────────────────────────────────────────────

let envGroup = null;
let currentEnv = 'studio';
const envSelect = document.getElementById('env-select');
for (const e of ENVIRONMENT_LIST) {
  const opt = document.createElement('option');
  opt.value = e.id;
  opt.textContent = e.name;
  envSelect.appendChild(opt);
}
function setEnvironment(key) {
  currentEnv = key;
  envGroup = applyEnvironment(key, { scene, ground, hemi, oldGroup: envGroup });
  envSelect.value = key;
}
envSelect.addEventListener('change', () => setEnvironment(envSelect.value));

// ── Transform controls ──────────────────────────────────────

const tc = new TransformControls(editorCam, renderer.domElement);
tc.addEventListener('dragging-changed', (e) => { orbit.enabled = !e.value; });
tc.addEventListener('objectChange', () => {
  if (selected?.userData.camera) updateCameraHelper(selected);
});
scene.add(tc);

// ── Estado ──────────────────────────────────────────────────

const assets = [];          // grupos colocados en el set
let selected = null;
let activeCamera = null;    // asset de cámara cuyo PiP se muestra
let camCounter = 0;
const shots = [];

// ── Biblioteca ──────────────────────────────────────────────

const libEl = document.getElementById('library');
const libGrids = new Map(); // categoría → contenedor de items

function makeLibItem(item) {
  const el = document.createElement('div');
  el.className = 'lib-item';
  el.draggable = true;
  el.innerHTML = `<span class="icon">${item.icon}</span><span class="name">${item.name}</span>`;
  el.title = `Arrastra al set o haz doble clic para añadir: ${item.name}`;
  el.addEventListener('dragstart', (e) => {
    e.dataTransfer.setData('text/cinelight', JSON.stringify({ id: item.id, name: item.name }));
    e.dataTransfer.effectAllowed = 'copy';
  });
  el.addEventListener('dblclick', () => addAsset(item.id, item.name, new THREE.Vector3(0, 0, 0)));
  return el;
}

function addLibraryItem(category, item) {
  let gridEl = libGrids.get(category);
  if (!gridEl) {
    const h = document.createElement('h3');
    h.textContent = category;
    libEl.appendChild(h);
    gridEl = document.createElement('div');
    gridEl.className = 'lib-grid';
    libEl.appendChild(gridEl);
    libGrids.set(category, gridEl);
  }
  gridEl.appendChild(makeLibItem(item));
}

for (const cat of CATALOG) {
  for (const item of cat.items) addLibraryItem(cat.category, item);
}

viewport.addEventListener('dragover', (e) => {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'copy';
  viewport.classList.add('dragover');
});
viewport.addEventListener('dragleave', () => viewport.classList.remove('dragover'));
viewport.addEventListener('drop', async (e) => {
  e.preventDefault();
  viewport.classList.remove('dragover');
  const pos = groundPointFromEvent(e) ?? new THREE.Vector3();

  // archivo .glb/.gltf arrastrado desde el escritorio
  const file = [...(e.dataTransfer.files ?? [])].find((f) => /\.(glb|gltf)$/i.test(f.name));
  if (file) {
    try {
      const buf = await file.arrayBuffer();
      const gltf = await new Promise((res, rej) => gltfLoader.parse(buf, '', res, rej));
      const id = `glb:${file.name}`;
      registerGlbAsset(id, gltf.scene);
      addAsset(id, file.name.replace(/\.(glb|gltf)$/i, ''), pos);
      flashTopbar(`Modelo «${file.name}» importado ✓`);
    } catch {
      flashTopbar('No se pudo leer el modelo (usa .glb autocontenido)');
    }
    return;
  }

  const raw = e.dataTransfer.getData('text/cinelight');
  if (!raw) return;
  const { id, name } = JSON.parse(raw);
  addAsset(id, name, pos);
});

// ── Añadir / quitar assets ──────────────────────────────────

function addAsset(id, name, position, params = null) {
  const g = createAsset(id, name);
  g.position.copy(position);
  if (g.userData.camera) {
    camCounter++;
    g.userData.label = `CAM ${String.fromCharCode(64 + Math.min(camCounter, 26))}`;
    scene.add(g.userData.cameraHelper);
  }
  if (params) applyParams(g, params);
  scene.add(g);
  assets.push(g);
  select(g);
  if (g.userData.camera) setActiveCamera(g);
  return g;
}

function removeAsset(g) {
  if (!g) return;
  if (selected === g) deselect();
  if (activeCamera === g) setActiveCamera(assets.find((a) => a !== g && a.userData.camera) ?? null);
  if (g.userData.cameraHelper) scene.remove(g.userData.cameraHelper);
  scene.remove(g);
  const i = assets.indexOf(g);
  if (i >= 0) assets.splice(i, 1);
}

// ── Selección ───────────────────────────────────────────────

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function pointerFromEvent(e) {
  const r = renderer.domElement.getBoundingClientRect();
  pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
}

function groundPointFromEvent(e) {
  pointerFromEvent(e);
  raycaster.setFromCamera(pointer, editorCam);
  const p = new THREE.Vector3();
  return raycaster.ray.intersectPlane(groundPlane, p) ? p : null;
}

let downPos = null;
renderer.domElement.addEventListener('pointerdown', (e) => { downPos = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!downPos) return;
  const moved = Math.hypot(e.clientX - downPos[0], e.clientY - downPos[1]);
  downPos = null;
  if (moved > 4 || tc.dragging || tc.axis) return; // arrastre de órbita o de gizmo
  pointerFromEvent(e);
  raycaster.setFromCamera(pointer, editorCam);
  const hits = raycaster.intersectObjects(assets, true);
  if (!hits.length) { deselect(); return; }
  let obj = hits[0].object;
  while (obj && !obj.userData.selectable) obj = obj.parent;
  if (obj) select(obj);
});

function select(g) {
  selected = g;
  tc.attach(g);
  if (g.userData.camera) setActiveCamera(g);
  buildPropsPanel(g);
}

function deselect() {
  selected = null;
  tc.detach();
  buildPropsPanel(null);
}

// ── Panel de propiedades ────────────────────────────────────

const propsEl = document.getElementById('props');

function row(label, inputHtml) {
  return `<div class="prop-group"><label>${label}</label>${inputHtml}</div>`;
}

function sliderRow(id, label, min, max, step, value, unit = '') {
  return `<div class="prop-group"><label>${label}</label>
    <div class="prop-row">
      <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}">
      <span class="val" id="${id}-val">${value}${unit}</span>
    </div></div>`;
}

function buildPropsPanel(g) {
  if (!g) {
    propsEl.innerHTML = `<h3>Propiedades</h3><div class="empty">Selecciona un objeto del set para editar sus propiedades.</div>`;
    return;
  }
  const u = g.userData;
  let html = `<h3>${u.label}</h3>`;

  // Posición / rotación
  html += row('Posición (m)', `<div class="xyz">
    <input type="number" id="pos-x" step="0.1" value="${g.position.x.toFixed(2)}">
    <input type="number" id="pos-y" step="0.1" value="${g.position.y.toFixed(2)}">
    <input type="number" id="pos-z" step="0.1" value="${g.position.z.toFixed(2)}">
  </div>`);
  html += sliderRow('rot-y', 'Rotación Y', -180, 180, 1, Math.round(THREE.MathUtils.radToDeg(g.rotation.y)), '°');

  if (u.light) {
    html += sliderRow('light-int', 'Intensidad', 0, 200, 1, Math.round((u.light.intensity / u.baseIntensity) * 100), '%');
    html += sliderRow('light-kelvin', 'Temperatura de color', 1800, 10000, 50, u.kelvin, 'K');
    if (u.light.isSpotLight) {
      html += sliderRow('light-angle', 'Ángulo del haz', 5, 75, 1, Math.round(THREE.MathUtils.radToDeg(u.light.angle)), '°');
      html += sliderRow('light-pen', 'Difusión (penumbra)', 0, 100, 1, Math.round(u.light.penumbra * 100), '%');
    }
    html += row('Color manual', `<input type="color" id="light-color" value="#${u.light.color.getHexString()}">`);
  }

  if (u.camera) {
    html += row('Modelo', `<div style="font-size:12px;color:var(--text)">${u.modelName}</div>`);
    const focalOpts = FOCAL_LENGTHS.map((f) => `<option value="${f}" ${f === u.focal ? 'selected' : ''}>${f} mm</option>`).join('');
    const sensorOpts = Object.entries(SENSORS).map(([k, s]) => `<option value="${k}" ${k === u.sensor ? 'selected' : ''}>${s.name}</option>`).join('');
    html += row('Objetivo', `<select id="cam-focal">${focalOpts}</select>`);
    html += row('Sensor', `<select id="cam-sensor">${sensorOpts}</select>`);
    html += sliderRow('cam-height', 'Altura de cámara', 0.2, 3.5, 0.05, g.userData.camera.position.y.toFixed(2), ' m');
    html += sliderRow('cam-tilt', 'Inclinación (tilt)', -60, 60, 1, Math.round(-THREE.MathUtils.radToDeg(g.userData.camera.rotation.x)), '°');
  }

  propsEl.innerHTML = html;

  // listeners
  const bind = (id, fn) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', () => {
      fn(parseFloat(el.value));
      const valEl = document.getElementById(`${id}-val`);
      if (valEl) valEl.textContent = el.value + (valEl.textContent.replace(/^[-\d.]+/, '') || '');
    });
  };

  bind('pos-x', (v) => { g.position.x = v; });
  bind('pos-y', (v) => { g.position.y = v; });
  bind('pos-z', (v) => { g.position.z = v; });
  bind('rot-y', (v) => { g.rotation.y = THREE.MathUtils.degToRad(v); });

  if (u.light) {
    bind('light-int', (v) => { u.light.intensity = u.baseIntensity * (v / 100); });
    bind('light-kelvin', (v) => {
      u.kelvin = v;
      u.light.color.copy(kelvinToColor(v));
      u.glowMesh?.material.color?.copy(kelvinToColor(v));
      const colorInput = document.getElementById('light-color');
      if (colorInput) colorInput.value = `#${u.light.color.getHexString()}`;
    });
    bind('light-angle', (v) => { u.light.angle = THREE.MathUtils.degToRad(v); updateBeamCone(g); });
    bind('light-pen', (v) => { u.light.penumbra = v / 100; });
    const colorInput = document.getElementById('light-color');
    colorInput?.addEventListener('input', () => {
      u.light.color.set(colorInput.value);
      u.glowMesh?.material.color?.set(colorInput.value);
    });
  }

  if (u.camera) {
    const focalSel = document.getElementById('cam-focal');
    const sensorSel = document.getElementById('cam-sensor');
    const applyLens = () => {
      u.focal = parseInt(focalSel.value, 10);
      u.sensor = sensorSel.value;
      u.camera.fov = computeFov(u.focal, u.sensor);
      u.camera.updateProjectionMatrix();
      updateCameraHelper(g);
      updatePipLabel();
    };
    focalSel?.addEventListener('change', applyLens);
    sensorSel?.addEventListener('change', applyLens);
    bind('cam-height', (v) => { u.camera.position.y = v; updateCameraHelper(g); });
    bind('cam-tilt', (v) => { u.camera.rotation.x = -THREE.MathUtils.degToRad(v); updateCameraHelper(g); });
  }
}

function updateCameraHelper(g) {
  const u = g.userData;
  if (u.helperCam) {
    u.helperCam.fov = u.camera.fov;
    u.helperCam.position.copy(u.camera.position);
    u.helperCam.rotation.copy(u.camera.rotation);
    u.helperCam.updateProjectionMatrix();
  }
  g.updateMatrixWorld(true);
  u.cameraHelper?.update();
}

// ── PiP de cámara ───────────────────────────────────────────

const pipEl = document.getElementById('pip');
const pipText = document.getElementById('pip-text');
const pipRenderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
pipRenderer.shadowMap.enabled = true;
pipRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
pipRenderer.outputColorSpace = THREE.SRGBColorSpace;
pipRenderer.toneMapping = THREE.ACESFilmicToneMapping;
pipRenderer.setSize(320, 180);
pipRenderer.setPixelRatio(Math.min(devicePixelRatio, 2));
pipEl.appendChild(pipRenderer.domElement);
const envTexPip = new THREE.PMREMGenerator(pipRenderer).fromScene(new RoomEnvironment(), 0.04).texture;

function setActiveCamera(g) {
  activeCamera = g;
  pipEl.classList.toggle('visible', !!g);
  updatePipLabel();
}

function updatePipLabel() {
  if (!activeCamera) return;
  const u = activeCamera.userData;
  pipText.textContent = `${u.label} · ${u.modelName} · ${u.focal}mm · ${SENSORS[u.sensor].name.split(' (')[0]}`;
}

// ── Tomas ───────────────────────────────────────────────────

const shotsEl = document.getElementById('shots');

function captureShot() {
  if (!activeCamera) { flashTopbar('Coloca una cámara en el set para capturar tomas'); return; }
  renderPip(); // asegura frame fresco
  const img = pipRenderer.domElement.toDataURL('image/jpeg', 0.85);
  const u = activeCamera.userData;
  shots.push({
    img,
    label: u.label,
    focal: u.focal,
    sensor: u.sensor,
    position: activeCamera.position.toArray(),
    rotation: [activeCamera.rotation.x, activeCamera.rotation.y, activeCamera.rotation.z],
    camHeight: u.camera.position.y,
    camTilt: u.camera.rotation.x,
  });
  renderShots();
}

function restoreShot(s) {
  let cam = activeCamera ?? assets.find((a) => a.userData.camera);
  if (!cam) cam = addAsset('cam-komodo', 'RED Komodo-X', new THREE.Vector3());
  cam.position.fromArray(s.position);
  cam.rotation.set(...s.rotation);
  cam.userData.focal = s.focal;
  cam.userData.sensor = s.sensor;
  cam.userData.camera.fov = computeFov(s.focal, s.sensor);
  cam.userData.camera.updateProjectionMatrix();
  cam.userData.camera.position.y = s.camHeight;
  cam.userData.camera.rotation.x = s.camTilt;
  updateCameraHelper(cam);
  select(cam);
}

function renderShots() {
  shotsEl.innerHTML = '';
  if (!shots.length) {
    shotsEl.innerHTML = '<span class="shots-empty">Sin tomas capturadas. Selecciona una cámara y pulsa «📸 Capturar toma».</span>';
    return;
  }
  shots.forEach((s, i) => {
    const el = document.createElement('div');
    el.className = 'shot';
    el.innerHTML = `<img src="${s.img}"><span class="num">Toma ${i + 1} · ${s.label} · ${s.focal}mm</span><span class="del">✕</span>`;
    el.addEventListener('click', (e) => {
      if (e.target.classList.contains('del')) { shots.splice(i, 1); renderShots(); }
      else restoreShot(s);
    });
    shotsEl.appendChild(el);
  });
}

function flashTopbar(msg) {
  const hint = document.querySelector('#topbar .hint');
  const prev = hint.textContent;
  hint.textContent = msg;
  hint.style.color = 'var(--accent2)';
  setTimeout(() => { hint.textContent = prev; hint.style.color = ''; }, 2500);
}

// ── Guardar / cargar ────────────────────────────────────────

function applyParams(g, p) {
  const u = g.userData;
  if (p.rotation) g.rotation.set(...p.rotation);
  if (p.scale) g.scale.set(...p.scale);
  if (u.light && p.light) {
    u.light.intensity = u.baseIntensity * (p.light.intensityPct / 100);
    u.kelvin = p.light.kelvin ?? u.kelvin;
    u.light.color.set(p.light.color);
    u.glowMesh?.material.color?.set(p.light.color);
    if (u.light.isSpotLight) {
      u.light.angle = p.light.angle ?? u.light.angle;
      u.light.penumbra = p.light.penumbra ?? u.light.penumbra;
      updateBeamCone(g);
    }
  }
  if (u.camera && p.cam) {
    u.focal = p.cam.focal; u.sensor = p.cam.sensor;
    u.camera.fov = computeFov(u.focal, u.sensor);
    u.camera.updateProjectionMatrix();
    u.camera.position.y = p.cam.height;
    u.camera.rotation.x = p.cam.tilt;
    updateCameraHelper(g);
  }
}

function serializeScene() {
  return {
    version: 2,
    env: currentEnv,
    assets: assets.map((g) => {
      const u = g.userData;
      const entry = {
        id: u.assetId,
        label: u.label,
        position: g.position.toArray(),
        rotation: [g.rotation.x, g.rotation.y, g.rotation.z],
        scale: g.scale.toArray(),
      };
      if (u.light) {
        entry.light = {
          intensityPct: (u.light.intensity / u.baseIntensity) * 100,
          kelvin: u.kelvin,
          color: `#${u.light.color.getHexString()}`,
          angle: u.light.isSpotLight ? u.light.angle : undefined,
          penumbra: u.light.isSpotLight ? u.light.penumbra : undefined,
        };
      }
      if (u.camera) {
        entry.cam = { focal: u.focal, sensor: u.sensor, height: u.camera.position.y, tilt: u.camera.rotation.x };
      }
      return entry;
    }),
    shots,
  };
}

function loadScene(data) {
  clearScene();
  setEnvironment(data.env ?? 'studio');
  let skipped = 0;
  for (const e of data.assets ?? []) {
    if (!hasBuilder(e.id)) { skipped++; continue; } // p. ej. GLB importados en otra sesión
    addAsset(e.id, e.label, new THREE.Vector3().fromArray(e.position), e);
  }
  if (skipped) flashTopbar(`${skipped} modelo(s) GLB importados no se restauran: vuelve a arrastrarlos`);
  shots.length = 0;
  shots.push(...(data.shots ?? []));
  renderShots();
  deselect();
}

function clearScene() {
  [...assets].forEach(removeAsset);
  camCounter = 0;
  shots.length = 0;
  renderShots();
}

document.getElementById('btn-save').addEventListener('click', () => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeScene()));
  flashTopbar('Set guardado en el navegador ✓');
});

document.getElementById('btn-export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(serializeScene(), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'cinelight-set.json';
  a.click();
  URL.revokeObjectURL(a.href);
});

const fileInput = document.getElementById('file-import');
document.getElementById('btn-import').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', async () => {
  const f = fileInput.files[0];
  if (!f) return;
  try { loadScene(JSON.parse(await f.text())); flashTopbar('Set importado ✓'); }
  catch { flashTopbar('Archivo no válido'); }
  fileInput.value = '';
});

document.getElementById('btn-clear').addEventListener('click', () => {
  if (confirm('¿Vaciar todo el set?')) clearScene();
});

// ── Toolbar / atajos ────────────────────────────────────────

const modeButtons = {
  translate: document.getElementById('btn-translate'),
  rotate: document.getElementById('btn-rotate'),
  scale: document.getElementById('btn-scale'),
};
function setMode(mode) {
  tc.setMode(mode);
  for (const [m, btn] of Object.entries(modeButtons)) btn.classList.toggle('active', m === mode);
}
modeButtons.translate.addEventListener('click', () => setMode('translate'));
modeButtons.rotate.addEventListener('click', () => setMode('rotate'));
modeButtons.scale.addEventListener('click', () => setMode('scale'));
setMode('translate');

function duplicateSelected() {
  if (!selected) return;
  const u = selected.userData;
  const entry = serializeScene().assets[assets.indexOf(selected)];
  const pos = selected.position.clone().add(new THREE.Vector3(0.6, 0, 0.6));
  addAsset(u.assetId, u.label, pos, entry);
}

document.getElementById('btn-duplicate').addEventListener('click', duplicateSelected);
document.getElementById('btn-delete').addEventListener('click', () => removeAsset(selected));
document.getElementById('btn-capture').addEventListener('click', captureShot);

window.addEventListener('keydown', (e) => {
  if (e.target.matches('input, select, textarea')) return;
  switch (e.key.toLowerCase()) {
    case 'w': setMode('translate'); break;
    case 'e': setMode('rotate'); break;
    case 'r': setMode('scale'); break;
    case 'delete':
    case 'backspace': removeAsset(selected); break;
    case 'd': if (e.ctrlKey || e.metaKey) { e.preventDefault(); duplicateSelected(); } break;
    case 'escape': deselect(); break;
  }
});

// ── Render loop ─────────────────────────────────────────────

function resize() {
  const w = viewport.clientWidth, h = viewport.clientHeight;
  renderer.setSize(w, h);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  editorCam.aspect = w / h;
  editorCam.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

function renderPip() {
  if (!activeCamera) return;
  // ocultar gizmo y helpers en la vista de cámara (capa 1 ya excluida;
  // el gizmo de TransformControls vive en capa 0, se oculta manualmente)
  const tcWasVisible = tc.visible;
  tc.visible = false;
  scene.environment = envTexPip;
  pipRenderer.render(scene, activeCamera.userData.camera);
  scene.environment = envTexMain;
  tc.visible = tcWasVisible;
}

function animate() {
  requestAnimationFrame(animate);
  orbit.update();
  renderer.render(scene, editorCam);
  renderPip();
}
animate();

// ── Modelos GLB externos ────────────────────────────────────

const gltfLoader = new GLTFLoader();

async function tryLoadModel(url) {
  try { return (await gltfLoader.loadAsync(url)).scene; }
  catch { return null; }
}

// Si existe models/<id-de-cámara>.glb, sustituye el cuerpo procedural.
// Descarga modelos (p. ej. de Sketchfab, con tu cuenta), exporta como .glb
// y guárdalos con estos nombres.
async function loadExternalModels() {
  const camIds = ['cam-komodo', 'cam-alexa', 'cam-pyxis6', 'cam-pyxis12'];
  await Promise.all(camIds.map(async (id) => {
    const sc = await tryLoadModel(`models/${id}.glb`);
    if (sc) CAMERA_GLB.set(id, sc);
  }));
  // réflex CC0 de Poly Haven incluida como atrezo (y demo del pipeline GLB)
  const dslr = await tryLoadModel('models/camera_01/Camera_01.gltf');
  if (dslr) {
    registerGlbAsset('prop-dslr', dslr, { targetMax: 0.32 });
    addLibraryItem('Atrezo', { id: 'prop-dslr', name: 'Cámara réflex (CC0)', icon: '📷' });
  }
}
await loadExternalModels();

// ── Arranque: restaurar sesión o set de ejemplo ─────────────

setEnvironment('studio');
const saved = localStorage.getItem(STORAGE_KEY);
if (saved) {
  try { loadScene(JSON.parse(saved)); } catch { buildDemoSet(); }
} else {
  buildDemoSet();
}

function buildDemoSet() {
  addAsset('wall', 'Pared', new THREE.Vector3(0, 0, -3));
  const wallL = addAsset('wall-window', 'Pared + ventana', new THREE.Vector3(-2, 0, -1));
  wallL.rotation.y = Math.PI / 2;
  addAsset('sofa', 'Sofá', new THREE.Vector3(0.5, 0, -2.2));
  addAsset('table', 'Mesa', new THREE.Vector3(0.5, 0, -0.8));
  addAsset('plant', 'Planta', new THREE.Vector3(1.9, 0, -2.5));
  addAsset('practical', 'Lámpara de pie', new THREE.Vector3(-1.4, 0, -2.4));
  const actor = addAsset('actor-sitting', 'Actor sentado', new THREE.Vector3(0.2, 0, -2.05));
  actor.rotation.y = 0;
  const key = addAsset('softbox', 'Softbox', new THREE.Vector3(2.6, 0, 0.8));
  key.rotation.y = -2.3;
  const cam = addAsset('cam-komodo', 'RED Komodo-X', new THREE.Vector3(1.2, 0, 1.6));
  cam.rotation.y = Math.PI + 0.35;
  deselect();
  select(cam);
}
